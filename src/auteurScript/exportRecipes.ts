/**
 * Auteur Script Studio — recipe-based plain-text export of a parsed script, inspired by the
 * reference app ScriftFlow's "Prompt Export Studio" idea (export for reference only; this is a
 * native, simpler re-implementation — no code or exact layout copied from it).
 *
 * Takes an already-parsed script (`AuteurParsedScript`, produced by the grammar/parser teammate's
 * `grammarParser.ts`) plus the raw `scriptText`, so this module never needs to parse anything
 * itself and has no dependency on the parser's implementation.
 */
import type { AuteurParsedScript, InlineTag, MacroState, SubState } from './types.ts';

export type ExportRecipe = 'split-by-type' | 'shot-list' | 'chronological';

const NOTHING_TO_EXPORT = 'Nothing to export.';

const TAG_SECTION_LABEL: Record<InlineTag['kind'], string> = {
  camera: 'CAMERA CUES',
  dialogue: 'DIALOGUE',
  foley: 'FOLEY',
  music: 'MUSIC',
  onScreenText: 'ON-SCREEN TEXT',
};

const TAG_ORDER: InlineTag['kind'][] = ['camera', 'dialogue', 'foley', 'music', 'onScreenText'];

/** What to print for one tag: the parsed plain text when there is one, else the raw matched text. */
const tagDisplay = (tag: InlineTag): string => {
  const text = tag.text?.trim();
  return text || tag.raw;
};

const allSubStates = (state: MacroState): SubState[] => [state.firstLine, ...state.subStates];

/** Removes the leading "S<n>" macro-state label and strips every inline tag's markup from a line,
 * keeping its plain words: a tag with parsed text (dialogue, on-screen text) is replaced by that
 * text, a tag with none (camera, foley, music — pure cues, no words of their own) is dropped.
 * Whitespace is then collapsed and trimmed. */
const stripToPlainWords = (line: SubState): string => {
  let text = line.rawLine.replace(/^\s*S\d+\s*/, '').replace(/^\s*->\s*/, '');
  for (const tag of line.tags) {
    if (!tag.raw) continue;
    text = text.split(tag.raw).join(tag.text?.trim() ? ` ${tag.text.trim()} ` : ' ');
  }
  return text.replace(/\s+/g, ' ').trim();
};

const truncate = (text: string, max = 80): string => (text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`);

// ---- split-by-type ---------------------------------------------------------------------------------------------------------------

const exportSplitByType = (parsed: AuteurParsedScript): string => {
  if (!parsed.executionStates.length) return NOTHING_TO_EXPORT;

  const byKind = new Map<InlineTag['kind'], string[]>();
  for (const state of parsed.executionStates) {
    for (const line of allSubStates(state)) {
      for (const tag of line.tags) {
        const bucket = byKind.get(tag.kind) ?? [];
        bucket.push(`S${state.index}: ${tagDisplay(tag)}`);
        byKind.set(tag.kind, bucket);
      }
    }
  }

  const sections: string[] = [];
  for (const kind of TAG_ORDER) {
    const lines = byKind.get(kind);
    if (!lines?.length) continue;
    sections.push([TAG_SECTION_LABEL[kind], ...lines].join('\n'));
  }
  return sections.length ? sections.join('\n\n') : NOTHING_TO_EXPORT;
};

// ---- shot-list --------------------------------------------------------------------------------------------------------------------

const exportShotList = (parsed: AuteurParsedScript): string => {
  if (!parsed.executionStates.length) return NOTHING_TO_EXPORT;

  return parsed.executionStates.map((state) => {
    const slots: string[] = [];
    for (const line of allSubStates(state)) {
      for (const tag of line.tags) {
        if (tag.kind !== 'camera') continue;
        const slot = tag.cameraSlot?.trim() || tag.raw;
        if (!slots.includes(slot)) slots.push(slot);
      }
    }
    const cameras = slots.length ? slots.join(', ') : '—';
    const summary = truncate(stripToPlainWords(state.firstLine));
    return `S${state.index}: ${cameras} — ${summary}`;
  }).join('\n');
};

// ---- chronological ----------------------------------------------------------------------------------------------------------------

const exportChronological = (parsed: AuteurParsedScript): string => {
  if (!parsed.executionStates.length) return NOTHING_TO_EXPORT;

  return parsed.executionStates
    .map((state) => [state.firstLine, ...state.subStates].map((line) => line.rawLine).join('\n'))
    .join('\n\n');
};

/** Exports `parsed` (and, where a recipe needs the raw text, `scriptText`) as plain text per
 * `recipe`. Never throws; an empty or parse-error-only script yields a short placeholder string. */
export const exportAuteurScript = (parsed: AuteurParsedScript, scriptText: string, recipe: ExportRecipe): string => {
  try {
    if (!parsed || !Array.isArray(parsed.executionStates)) return NOTHING_TO_EXPORT;
    if (recipe === 'split-by-type') return exportSplitByType(parsed);
    if (recipe === 'shot-list') return exportShotList(parsed);
    if (recipe === 'chronological') return exportChronological(parsed);
    void scriptText; // kept in the signature for recipes that may want the raw text later
    return NOTHING_TO_EXPORT;
  } catch {
    return NOTHING_TO_EXPORT;
  }
};
