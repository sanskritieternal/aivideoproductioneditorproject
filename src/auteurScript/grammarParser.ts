/**
 * Auteur Script Studio — grammar parser for the "Auteur Script" plain-text format.
 *
 * Pure and framework-free. Never throws: an unparseable line becomes an `AuteurParseError`
 * (1-based line number, human-readable message) and parsing continues with the rest of the text.
 * This mirrors the defensive, skip-and-continue style used by `src/choreography/scoreParser.ts`
 * for a different, line-based DSL in this same codebase (read there for the STYLE only — the
 * grammar itself is unrelated).
 *
 * See `types.ts` for the full format description and data model.
 */

import type { AuteurParsedScript, InlineTag, MacroBlock, MacroBlockKind, MacroState, SubState } from './types.ts';

/** Known macro-block names, matched case-insensitively with whitespace collapsed to one space. */
const BLOCK_NAME_MAP: Record<string, MacroBlockKind> = {
  INTENT: 'INTENT',
  LOGIC: 'LOGIC',
  AESTHETIC: 'AESTHETIC',
  OPENING: 'OPENING',
  EXECUTION: 'EXECUTION',
  'CONTINUITY PROTOCOL': 'CONTINUITY_PROTOCOL',
  PROP: 'PROP',
};

/** A line that is exactly `[WORD]` or `[WORD WORD2]` — letters and spaces only inside the brackets. */
const BLOCK_LINE_RE = /^\[([A-Za-z]+(?:\s+[A-Za-z]+)*)\]$/;

/** True when this line starts a new section, such as `[INTENT]`. */
export const isBlockLine = (line: string): boolean => BLOCK_LINE_RE.test(line.trim());

/**
 * Parses the inline tags out of a single macro-state line (its first line, or a "->" sub-state
 * line, with the "->" already stripped). Never requires any tag to be present — a plain line with
 * no recognizable tag returns an empty array, which is not an error.
 */
export function parseInlineTags(line: string): InlineTag[] {
  const tags: InlineTag[] = [];
  if (typeof line !== 'string' || !line) return tags;

  const trimmed = line.trim();
  if (!trimmed) return tags;

  try {
    // [CAM 01] — a camera slot reference.
    const cameraRe = /\[CAM\s*(\d+)\]/gi;
    let m: RegExpExecArray | null;
    while ((m = cameraRe.exec(trimmed))) {
      tags.push({ kind: 'camera', raw: m[0], cameraSlot: m[1] });
    }

    // "Name says (tone) {the line}" — dialogue at the start of the line, after an optional "S2" label and camera tag.
    // Letters, marks and digits of every script count, so a name in Hindi is a name too.
    const lead = /^(?:S\d+[.:]?\s+)?(?:\[CAM\s*\d+\]\s*)*/i.exec(trimmed)![0].length;
    const dialogueRe = /^([\p{L}\p{N}_][\p{L}\p{M}\p{N}_\s.'’-]*?)\s+says\s+\(([^)]*)\)\s+\{([^}]*)\}/u;
    const dialogueMatch = dialogueRe.exec(trimmed.slice(lead));
    let maskedForMusic = trimmed;
    if (dialogueMatch) {
      tags.push({
        kind: 'dialogue',
        raw: dialogueMatch[0],
        speaker: dialogueMatch[1].trim(),
        tone: dialogueMatch[2].trim(),
        text: dialogueMatch[3].trim(),
      });
      // Blank out the matched span so its tone parenthetical is not also picked up as a
      // music cue below.
      const start = lead;
      const end = start + dialogueMatch[0].length;
      maskedForMusic = trimmed.slice(0, start) + ' '.repeat(end - start) + trimmed.slice(end);
    }

    // <sound> — a foley/sfx cue.
    const foleyRe = /<([^>]+)>/g;
    while ((m = foleyRe.exec(trimmed))) {
      tags.push({ kind: 'foley', raw: m[0], text: m[1].trim() });
    }

    // (music cue) — a plain-parens note not already consumed as the dialogue tone above.
    const musicRe = /\(([^)]+)\)/g;
    while ((m = musicRe.exec(maskedForMusic))) {
      tags.push({ kind: 'music', raw: m[0], text: m[1].trim() });
    }

    // 【on-screen text】 and its ASCII fallback [[on-screen: ...]].
    const onScreenFullWidthRe = /【([^】]*)】/g;
    while ((m = onScreenFullWidthRe.exec(trimmed))) {
      tags.push({ kind: 'onScreenText', raw: m[0], text: m[1].trim() });
    }
    const onScreenAsciiRe = /\[\[on-screen:\s*([^\]]*)\]\]/gi;
    while ((m = onScreenAsciiRe.exec(trimmed))) {
      tags.push({ kind: 'onScreenText', raw: m[0], text: m[1].trim() });
    }
  } catch {
    // Defensive: never let a malformed line throw out of tag parsing.
    return tags;
  }

  return tags;
}

export function parseAuteurScript(text: string): AuteurParsedScript {
  const blocks: MacroBlock[] = [];
  const executionStates: MacroState[] = [];
  const errors: { line: number; message: string }[] = [];

  try {
    const safeText = typeof text === 'string' ? text : '';
    const normalized = safeText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const lines = normalized.split('\n');

    let currentBlock: { kind: MacroBlockKind; customName?: string; startIndex: number; bodyLines: string[] } | null = null;
    let currentState: MacroState | null = null;
    let stateCounter = 0;
    let offset = 0;

    const closeBlock = (endIndex: number) => {
      if (!currentBlock) return;
      blocks.push({
        kind: currentBlock.kind,
        customName: currentBlock.customName,
        bodyText: currentBlock.bodyLines.join('\n').trim(),
        startIndex: currentBlock.startIndex,
        endIndex,
      });
      currentBlock = null;
    };

    const closeState = (endIndex: number) => {
      if (!currentState) return;
      currentState.endIndex = endIndex;
      executionStates.push(currentState);
      currentState = null;
    };

    lines.forEach((rawLine, i) => {
      const lineNo = i + 1;
      const lineStart = offset;
      offset = lineStart + rawLine.length + 1; // +1 for the '\n' removed by split

      const trimmed = rawLine.trim();

      const blockMatch = BLOCK_LINE_RE.exec(trimmed);
      if (blockMatch) {
        // A new block line closes whatever macro-state / block was open before it.
        closeState(lineStart);
        closeBlock(lineStart);
        const nameRaw = blockMatch[1];
        const normalizedName = nameRaw.toUpperCase().replace(/\s+/g, ' ').trim();
        const mapped = BLOCK_NAME_MAP[normalizedName];
        currentBlock = {
          kind: mapped || 'CUSTOM',
          customName: mapped ? undefined : nameRaw,
          startIndex: lineStart,
          bodyLines: [],
        };
        return;
      }

      if (!currentBlock) {
        // Text before any block line has nowhere to go; it is not an error (only content inside
        // EXECUTION needs the macro-state/sub-state structure), it is simply not part of any block.
        return;
      }

      if (currentBlock.kind !== 'EXECUTION') {
        // Outside EXECUTION, a "->" line is just ordinary body text of whatever block it is in,
        // never a sub-state — the sub-state rule only applies inside EXECUTION.
        currentBlock.bodyLines.push(rawLine);
        return;
      }

      // Inside EXECUTION: blank lines are skippable separators between macro-states, not errors.
      currentBlock.bodyLines.push(rawLine);
      if (!trimmed) return;

      if (trimmed.startsWith('->')) {
        if (!currentState) {
          errors.push({ line: lineNo, message: 'Sub-state with no macro-state line above it; this line is skipped.' });
          return;
        }
        const stripped = trimmed.replace(/^->\s*/, '');
        currentState.subStates.push({ rawLine: stripped, tags: parseInlineTags(stripped), lineNumber: lineNo });
        return;
      }

      // A non-blank, non "->" line inside EXECUTION starts a new macro-state.
      closeState(lineStart);
      stateCounter += 1;
      currentState = {
        index: stateCounter,
        firstLine: { rawLine: trimmed, tags: parseInlineTags(trimmed), lineNumber: lineNo } as SubState,
        subStates: [],
        startIndex: lineStart,
        endIndex: lineStart,
      };
    });

    closeState(normalized.length);
    closeBlock(normalized.length);
  } catch (err) {
    // Defensive: never let a malformed script throw out of the parser. Record what we can and
    // return whatever was built so far.
    errors.push({ line: 1, message: `Unexpected parser error: ${err instanceof Error ? err.message : String(err)}` });
  }

  return { blocks, executionStates, errors };
}
