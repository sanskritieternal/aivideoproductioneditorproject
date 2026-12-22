/**
 * Auteur Script Studio — the "five lenses" audit over an already-parsed Auteur Script.
 *
 * Pure and framework-free, informational only (findings are 'info' or 'warn', never 'error' —
 * unlike the linter, the audit never blocks anything). Never throws.
 */

import type { AuteurParsedScript, MacroState } from './types.ts';

export interface AuditFinding {
  lensNumber: 1 | 2 | 3 | 4 | 5;
  lensName: string;
  severity: 'info' | 'warn';
  line?: number;
  message: string;
}

const LENS_NAMES: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: 'Spatial Optics',
  2: 'Temporal Pacing',
  3: 'Props',
  4: 'Acoustics & Voice',
  5: 'Blocks & Grammar',
};

const allLinesOf = (state: MacroState): { rawLine: string; lineNumber: number; tags: MacroState['firstLine']['tags'] }[] => [
  state.firstLine,
  ...state.subStates,
];

/** Lens 1 — Spatial Optics: a macro-state that references 3+ different camera slots. */
function lensSpatialOptics(parsed: AuteurParsedScript): AuditFinding[] {
  const findings: AuditFinding[] = [];
  parsed.executionStates.forEach((state) => {
    const slots = new Set<string>();
    allLinesOf(state).forEach((line) => {
      line.tags.forEach((tag) => {
        if (tag.kind === 'camera' && tag.cameraSlot) slots.add(tag.cameraSlot);
      });
    });
    if (slots.size >= 3) {
      findings.push({
        lensNumber: 1,
        lensName: LENS_NAMES[1],
        severity: 'warn',
        line: state.firstLine.lineNumber,
        message: `Macro-state S${state.index} switches between ${slots.size} different camera slots (${Array.from(slots).join(', ')}) — a lot of camera switching for one beat, worth a second look.`,
      });
    }
  });
  return findings;
}

/**
 * Lens 2 — Temporal Pacing: an EXECUTION block with more than 12 macro-states and no sub-states
 * anywhere — a long block with no internal beats, likely under-paced.
 */
function lensTemporalPacing(parsed: AuteurParsedScript): AuditFinding[] {
  const findings: AuditFinding[] = [];
  const stateCount = parsed.executionStates.length;
  const hasAnySubState = parsed.executionStates.some((state) => state.subStates.length > 0);
  if (stateCount > 12 && !hasAnySubState) {
    findings.push({
      lensNumber: 2,
      lensName: LENS_NAMES[2],
      severity: 'warn',
      line: parsed.executionStates[0]?.firstLine.lineNumber,
      message: `This EXECUTION block has ${stateCount} macro-states and none of them have any "->" sub-states — likely under-paced; consider breaking some states into beats.`,
    });
  }
  return findings;
}

/**
 * Lens 3 — Props: a <sound>/foley tag whose inner text mentions a word also appearing in a [PROP]
 * block's body — an info-level note that the sound may relate to a tracked prop.
 */
function lensProps(parsed: AuteurParsedScript): AuditFinding[] {
  const findings: AuditFinding[] = [];
  const propWords = new Set<string>();
  parsed.blocks
    .filter((b) => b.kind === 'PROP')
    .forEach((b) => {
      b.bodyText
        .toLowerCase()
        .split(/[^a-z0-9]+/i)
        .filter((w) => w.length > 3)
        .forEach((w) => propWords.add(w));
    });

  if (propWords.size === 0) return findings;

  parsed.executionStates.forEach((state) => {
    allLinesOf(state).forEach((line) => {
      line.tags.forEach((tag) => {
        if (tag.kind !== 'foley' || !tag.text) return;
        const words = tag.text.toLowerCase().split(/[^a-z0-9]+/i).filter((w) => w.length > 3);
        const matchedWord = words.find((w) => propWords.has(w));
        if (matchedWord) {
          findings.push({
            lensNumber: 3,
            lensName: LENS_NAMES[3],
            severity: 'info',
            line: line.lineNumber,
            message: `The sound "${tag.text}" mentions "${matchedWord}", which also appears in a [PROP] block — this sound may relate to a tracked prop.`,
          });
        }
      });
    });
  });

  return findings;
}

/**
 * Lens 4 — Acoustics & Voice: two dialogue lines in a row (consecutive sub-states, or a first
 * line immediately followed by a sub-state) from the same speaker with no sub-state from anyone
 * else between them.
 */
function lensAcousticsAndVoice(parsed: AuteurParsedScript): AuditFinding[] {
  const findings: AuditFinding[] = [];

  parsed.executionStates.forEach((state) => {
    const lines = allLinesOf(state);
    const speakerOf = (line: (typeof lines)[number]): string | undefined => {
      const dialogueTag = line.tags.find((t) => t.kind === 'dialogue' && t.speaker);
      return dialogueTag?.speaker?.trim().toLowerCase();
    };

    for (let i = 1; i < lines.length; i += 1) {
      const prevSpeaker = speakerOf(lines[i - 1]);
      const currSpeaker = speakerOf(lines[i]);
      if (prevSpeaker && currSpeaker && prevSpeaker === currSpeaker) {
        findings.push({
          lensNumber: 4,
          lensName: LENS_NAMES[4],
          severity: 'info',
          line: lines[i].lineNumber,
          message: `"${currSpeaker}" speaks two beats in a row in macro-state S${state.index} with no one else between — consider a reaction beat.`,
        });
      }
    }
  });

  return findings;
}

/**
 * Lens 5 — Blocks & Grammar: passes through every AuteurParseError as a warn-severity finding,
 * plus flags a CUSTOM block whose name isn't one of the 7 known kinds.
 */
function lensBlocksAndGrammar(parsed: AuteurParsedScript): AuditFinding[] {
  const findings: AuditFinding[] = [];

  // Direct passthrough of parse errors.
  parsed.errors.forEach((error) => {
    findings.push({
      lensNumber: 5,
      lensName: LENS_NAMES[5],
      severity: 'warn',
      line: error.line,
      message: `Parse error: ${error.message}`,
    });
  });

  parsed.blocks.forEach((block) => {
    if (block.kind === 'CUSTOM') {
      findings.push({
        lensNumber: 5,
        lensName: LENS_NAMES[5],
        severity: 'info',
        line: undefined,
        message: `[${block.customName ?? '?'}] is a non-standard block name.`,
      });
    }
  });

  return findings;
}

export function auditAuteurScript(parsed: AuteurParsedScript, scriptText: string): AuditFinding[] {
  try {
    const safeParsed: AuteurParsedScript = parsed && Array.isArray(parsed.blocks) && Array.isArray(parsed.executionStates) && Array.isArray(parsed.errors)
      ? parsed
      : { blocks: [], executionStates: [], errors: [] };
    void scriptText; // the audit works entirely off the already-parsed structure

    return [
      ...lensSpatialOptics(safeParsed),
      ...lensTemporalPacing(safeParsed),
      ...lensProps(safeParsed),
      ...lensAcousticsAndVoice(safeParsed),
      ...lensBlocksAndGrammar(safeParsed),
    ];
  } catch {
    return [];
  }
}
