/**
 * Auteur Script Studio — linter over an already-parsed Auteur Script.
 *
 * Pure and framework-free. Never throws: any unexpected shape is tolerated defensively and simply
 * produces fewer findings rather than an exception.
 */

import type { AuteurParsedScript, MacroState } from './types.ts';

export interface LintIssue {
  ruleId: string;
  ruleName: string;
  severity: 'warn' | 'error';
  line: number;
  message: string;
}

const allLinesOf = (state: MacroState): { rawLine: string; lineNumber: number; tags: MacroState['firstLine']['tags'] }[] => [
  state.firstLine,
  ...state.subStates,
];

/** Rule 1: the same [CAM NN] slot used in two non-adjacent macro-states — worth a second look. */
function ruleCameraSlotReused(parsed: AuteurParsedScript): LintIssue[] {
  const issues: LintIssue[] = [];
  const slotToStateIndices = new Map<string, number[]>();

  parsed.executionStates.forEach((state) => {
    const slotsInThisState = new Set<string>();
    allLinesOf(state).forEach((line) => {
      line.tags.forEach((tag) => {
        if (tag.kind === 'camera' && tag.cameraSlot) slotsInThisState.add(tag.cameraSlot);
      });
    });
    slotsInThisState.forEach((slot) => {
      const list = slotToStateIndices.get(slot) || [];
      list.push(state.index);
      slotToStateIndices.set(slot, list);
    });
  });

  slotToStateIndices.forEach((stateIndices, slot) => {
    for (let i = 1; i < stateIndices.length; i += 1) {
      const prev = stateIndices[i - 1];
      const curr = stateIndices[i];
      if (curr - prev > 1) {
        const state = parsed.executionStates.find((s) => s.index === curr);
        issues.push({
          ruleId: 'camera-slot-reused',
          ruleName: 'Camera slot reused',
          severity: 'warn',
          line: state ? state.firstLine.lineNumber : 1,
          message: `[CAM ${slot}] is reused in macro-state S${curr} without an intervening re-establishing shot (previously used in S${prev}).`,
        });
      }
    }
  });

  return issues;
}

/** Rule 2: a macro-state whose first line AND every sub-state line are blank/whitespace-only. */
function ruleMacroStateHasNoContent(parsed: AuteurParsedScript): LintIssue[] {
  const issues: LintIssue[] = [];
  parsed.executionStates.forEach((state) => {
    const lines = allLinesOf(state);
    const allBlank = lines.every((line) => !line.rawLine || !line.rawLine.trim());
    if (allBlank) {
      issues.push({
        ruleId: 'macro-state-has-no-content',
        ruleName: 'Macro-state has no content',
        severity: 'error',
        line: state.firstLine.lineNumber,
        message: `Macro-state S${state.index} has no content in its first line or any of its sub-states.`,
      });
    }
  });
  return issues;
}

/**
 * Rule 3: a dialogue speaker who is never mentioned anywhere outside the EXECUTION block's own
 * dialogue lines — a cheap existence-check consistency signal, not a real character registry.
 */
function ruleDialogueWithoutSpeakerConsistency(parsed: AuteurParsedScript, scriptText: string): LintIssue[] {
  const issues: LintIssue[] = [];
  const nonExecutionBlocks = parsed.blocks.filter((b) => b.kind !== 'EXECUTION' && (b.kind === 'PROP' || b.kind === 'INTENT'));
  const haystack = nonExecutionBlocks.map((b) => b.bodyText).join('\n').toLowerCase();

  const seenSpeakers = new Set<string>();
  parsed.executionStates.forEach((state) => {
    allLinesOf(state).forEach((line) => {
      line.tags.forEach((tag) => {
        if (tag.kind !== 'dialogue' || !tag.speaker) return;
        const speaker = tag.speaker.trim();
        const key = speaker.toLowerCase();
        if (seenSpeakers.has(key)) return;
        seenSpeakers.add(key);
        if (!haystack.includes(key)) {
          issues.push({
            ruleId: 'dialogue-without-speaker-consistency',
            ruleName: 'Dialogue without speaker consistency',
            severity: 'warn',
            line: line.lineNumber,
            message: `"${speaker}" speaks a dialogue line but is never mentioned in an [INTENT] or [PROP] block.`,
          });
        }
      });
    });
  });

  void scriptText; // not needed beyond parsed.blocks, kept in the signature for symmetry with other rules
  return issues;
}

/** Rule 4: [INTENT] and [EXECUTION] are required blocks. */
function ruleEmptyRequiredBlockMissing(parsed: AuteurParsedScript): LintIssue[] {
  const issues: LintIssue[] = [];
  const kinds = new Set(parsed.blocks.map((b) => b.kind));
  if (!kinds.has('INTENT')) {
    issues.push({
      ruleId: 'empty-required-block-missing',
      ruleName: 'Required block missing',
      severity: 'error',
      line: 1,
      message: 'An [INTENT] block is required but is missing from this script.',
    });
  }
  if (!kinds.has('EXECUTION')) {
    issues.push({
      ruleId: 'empty-required-block-missing',
      ruleName: 'Required block missing',
      severity: 'error',
      line: 1,
      message: 'An [EXECUTION] block is required but is missing from this script.',
    });
  }
  return issues;
}

/** Rule 5: a line with a `[` and no matching `]` before end-of-line, or vice versa. */
function ruleUnclosedBracketTag(scriptText: string): LintIssue[] {
  const issues: LintIssue[] = [];
  const safeText = typeof scriptText === 'string' ? scriptText : '';
  const lines = safeText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  lines.forEach((line, i) => {
    const opens = (line.match(/\[/g) || []).length;
    const closes = (line.match(/\]/g) || []).length;
    if (opens !== closes) {
      issues.push({
        ruleId: 'unclosed-bracket-tag',
        ruleName: 'Unclosed bracket tag',
        severity: 'warn',
        line: i + 1,
        message: opens > closes
          ? 'This line has a "[" with no matching "]" before the end of the line.'
          : 'This line has a "]" with no matching "[" earlier on the line.',
      });
    }
  });
  return issues;
}

export function lintAuteurScript(parsed: AuteurParsedScript, scriptText: string): LintIssue[] {
  try {
    const safeParsed: AuteurParsedScript = parsed && Array.isArray(parsed.blocks) && Array.isArray(parsed.executionStates)
      ? parsed
      : { blocks: [], executionStates: [], errors: [] };
    const safeText = typeof scriptText === 'string' ? scriptText : '';

    return [
      ...ruleCameraSlotReused(safeParsed),
      ...ruleMacroStateHasNoContent(safeParsed),
      ...ruleDialogueWithoutSpeakerConsistency(safeParsed, safeText),
      ...ruleEmptyRequiredBlockMissing(safeParsed),
      ...ruleUnclosedBracketTag(safeText),
    ];
  } catch {
    return [];
  }
}
