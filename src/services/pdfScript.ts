// The one reading of a script PDF (audit WP-40), used by Project work and by Script Flow and Voice: is it a screenplay
// or running text, and, for a screenplay, which line is what. Pure code, so it runs under node's test runner.
import type { PdfLine } from './pdfLayout.ts';

const SCENE_HEADING_REGEX = /^\s*(?:\d{1,4}[A-Z]?(?:[.)-])?\s+)?(INT\.?|EXT\.?|INT\/EXT\.?|EXT\/INT\.?|I\/E\.?|E\/I\.?)(?=\s|$)/i;
const IGNORED_SECTIONS = /^(REFERENCES \/\/|OUTFITS \/\/|CAST LIST)/i;
const PAGE_NUMBER = /^(?:page\s+)?\d{1,4}\.?$/i;

export const dropPageNumbers = (pages: PdfLine[][]): PdfLine[][] => pages.map((page) => {
  const top = Math.max(...page.map((line) => line.y));
  const bottom = Math.min(...page.map((line) => line.y));
  return page.filter((line) => !((line.y >= top - 2 || line.y <= bottom + 2) && PAGE_NUMBER.test(line.text.trim())));
});

/** The margins of a screenplay, from where most lines start. */
const margins = (lines: PdfLine[]) => {
  const counts = new Map<number, number>();
  for (const line of lines) counts.set(Math.round(line.x), (counts.get(Math.round(line.x)) || 0) + 1);
  // Equally common columns: the one further left comes first, so a name column is not taken for the speech column.
  const sorted = [...counts].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([x]) => x);
  const action = sorted[0] || 50;
  const dialogue = sorted.find((x) => x > action + 20) || action * 2.5;
  const character = sorted.find((x) => x > dialogue + 20) || action * 3.5;
  return { action, dialogue, character };
};

const isCapitals = (text: string) => text === text.toUpperCase() && /[A-Z]/.test(text);

/** Scene headings, or names set well in from the margin with lines under them: a screenplay. */
export const isScreenplay = (pages: PdfLine[][]): boolean => {
  const lines = pages.flat();
  if (!lines.length) return false;
  const { action } = margins(lines);
  const headings = lines.filter((line) => SCENE_HEADING_REGEX.test(line.text) && line.x <= action + 45).length;
  const cues = lines.filter((line) => line.x > action + 60 && line.text.length < 35 && isCapitals(line.text) && !line.text.endsWith(':')).length;
  return headings >= 2 || (headings >= 1 && cues >= 1) || cues >= 3;
};

type Kind = 'scene' | 'character' | 'dialogue' | 'action' | 'other';

/** `skipLists`: an appendix (references, outfits, cast list) is left out, up to the next scene heading. */
const classify = (lines: PdfLine[], skipLists: boolean): Array<{ kind: Kind; text: string; x: number; y: number; size: number }> => {
  const { action, dialogue, character } = margins(lines);
  const out: Array<{ kind: Kind; text: string; x: number; y: number; size: number }> = [];
  let speaking = false;
  let ignored = false;
  for (const { text, x, y, size } of lines) {
    if (skipLists && IGNORED_SECTIONS.test(text)) { ignored = true; continue; }
    if (ignored && !SCENE_HEADING_REGEX.test(text)) continue;
    ignored = false;
    const at = (margin: number) => Math.abs(x - margin) < 25;
    const heading = text.replace(/\s+/g, ' ').trim();
    if (SCENE_HEADING_REGEX.test(heading) && x <= action + 45) {
      const clean = heading.replace(/^\s*\d{1,4}[A-Z]?(?:[.)-])?\s+/, '').replace(/\s+\d{1,4}[A-Z]?\s*$/, '')
        .replace(/^\s*INT\s*\/\s*EXT\.?/i, 'INT/EXT.').replace(/^\s*EXT\s*\/\s*INT\.?/i, 'EXT/INT.').trim().toUpperCase();
      out.push({ kind: 'scene', text: clean, x, y, size });
      speaking = false;
    } else if (isCapitals(text) && at(character) && !text.endsWith(':') && text.length < 35) {
      out.push({ kind: 'character', text, x, y, size });
      speaking = true;
    } else if (speaking && at(dialogue)) out.push({ kind: 'dialogue', text, x, y, size });
    else if (at(action)) { out.push({ kind: 'action', text, x, y, size }); speaking = false; }
    else {
      // A wrapped dialogue line or a direction in brackets stays with its speaker.
      const stays = speaking && x > action + 25 && x < character + 25;
      out.push({ kind: stays ? 'dialogue' : 'other', text, x, y, size });
      speaking = stays;
    }
  }
  return out;
};

/**
 * A screenplay with every character name and line of speech on its own line. With `tags`, the lines carry the
 * [SCENE]/[CHARACTER] marks Project work reads; without, a blank line separates the blocks.
 */
export const screenplayText = (pages: PdfLine[][], options: { tags: boolean }): string => {
  const lines = classify(pages.flat(), options.tags);
  const sure = lines.filter((line) => line.kind === 'scene' || line.kind === 'character' || line.kind === 'dialogue').length;
  // Too little to tell the parts apart: the lines as they are.
  if (options.tags && sure < 5) return pages.flat().map((line) => line.text).filter((text) => !IGNORED_SECTIONS.test(text)).join('\n');
  if (options.tags) {
    return lines.map((line, index) => {
      if (line.kind === 'scene') return `\n[SCENE] ${line.text}`;
      if (line.kind === 'character') return `\n[CHARACTER] ${line.text}`;
      // A bracketed direction keeps no mark of its own.
      if (line.kind === 'dialogue') return /^\(/.test(line.text) || lines[index - 1]?.kind === 'dialogue' ? line.text : `[DIALOGUE] ${line.text}`;
      return line.kind === 'action' ? `[ACTION] ${line.text}` : line.text;
    }).join('\n');
  }
  const out: string[] = [];
  lines.forEach((line, index) => {
    const before = lines[index - 1]?.kind;
    const joined = line.kind === 'dialogue' ? before === 'character' || before === 'dialogue' : line.kind === 'action' && before === 'action';
    // A speech or a paragraph wrapped over several lines is one line again; a direction in brackets stays by itself.
    const previous = lines[index - 1];
    const nextLine = previous && previous.y > line.y && previous.y - line.y <= line.size * 1.5;
    const wrapped = nextLine && before === line.kind && !/^\(/.test(line.text) && !/\)$/.test(previous.text);
    if (wrapped) { out[out.length - 1] += ` ${line.text}`; return; }
    if (index && !(joined && (line.kind === 'dialogue' || nextLine))) out.push('');
    out.push(line.text);
  });
  return out.join('\n').trim();
};
