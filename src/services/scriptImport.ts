// Script import from DOCX, PDF and EPUB (research F4, the part that is useful in an editor: a book or a script on disk becomes text for ScriptFlow
// and the Voice page). The rules live here, with no browser in them, so they run under node's test runner: HTML to paragraphs and headings,
// chapters found from headings or from lines like "Chapter 3", a PDF's positioned lines reflowed into paragraphs, and a small ZIP and EPUB
// reader that needs no library (the popular EPUB libraries are AGPL; an EPUB is a ZIP of XHTML files, and a browser can inflate one).
// Reading the files themselves (mammoth, pdf.js, the file picker) is in scriptFileImport.ts.

import { takeFootnotes, type PdfLine } from './pdfLayout.ts';

export type { PdfLine };

export type ScriptBlock = { kind: 'heading' | 'paragraph'; level?: number; text: string };
export type ScriptChapter = { title: string; text: string; words: number };
export type ScriptFileKind = 'docx' | 'pdf' | 'epub' | 'text';
export type ImportedScript = { name: string; kind: ScriptFileKind; title?: string; author?: string; chapters: ScriptChapter[]; words: number; notes: string[] };

/** The limits of an import: a file's size, and the text it may become. */
export const IMPORT_LIMITS = { fileBytes: 40 * 1024 * 1024, textChars: 1_500_000, zipEntries: 4000, zipEntryBytes: 20 * 1024 * 1024 } as const;
/** A document of at most this many words is loaded straight away; a longer one with several chapters asks which to load. */
export const ASK_ABOVE_WORDS = 4000;

export const countWords = (text: string): number => (String(text || '').trim().match(/\S+/gu) || []).length;

// ---- HTML to blocks ------------------------------------------------------------------------------------------------------------

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”',
  laquo: '«', raquo: '»', copy: '©', reg: '®', trade: '™', deg: '°', middot: '·', bull: '•', times: '×', eacute: 'é', egrave: 'è', agrave: 'à', uuml: 'ü', ouml: 'ö', auml: 'ä',
};

export const decodeEntities = (text: string): string => String(text).replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (whole, body: string) => {
  if (body[0] === '#') {
    const code = body[1].toLowerCase() === 'x' ? Number.parseInt(body.slice(2), 16) : Number.parseInt(body.slice(1), 10);
    return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : '';
  }
  return NAMED_ENTITIES[body.toLowerCase()] ?? whole;
});

const BLOCK_TAGS = new Set(['p', 'div', 'section', 'article', 'aside', 'li', 'ul', 'ol', 'blockquote', 'tr', 'table', 'pre', 'figure', 'figcaption', 'dd', 'dt', 'dl', 'header', 'footer', 'hr', 'caption']);
const DROP_ELEMENTS = ['script', 'style', 'head', 'svg', 'nav', 'math', 'template'];

/** A line break the document asked for (a br element) is kept as this mark through the clean-up: the line breaks of the source are only spaces. */
const BREAK = '\u0001';
const tidyInline = (text: string): string => decodeEntities(text)
  .replace(/[\s ]+/g, (run) => (run.includes(BREAK) ? run : ' '))
  // One break is a new line; two or more are the gap between two stanzas.
  .replace(/ ?\u0001[ \u0001]*/g, (run) => (run.indexOf('\u0001') === run.lastIndexOf('\u0001') ? '\n' : '\n\n'))
  .replace(/ +/g, ' ')
  .trim();

/** A line of verse set as a box of its own: the lines of one stanza stay together. */
const VERSE_LINE = /<(div|p)\b[^>]*\bclass\s*=\s*"(?:[^"]*\s)?(line|verse-line|verse|i\d{1,2})(?:\s[^"]*)?"[^>]*>((?:(?!<\1\b|<br\b)[\s\S])*?)<\/\1>/gi;

// ---- notes and what is not part of the book --------------------------------------------------------------------------------------

/** Takes whole elements out of a document: every one whose opening tag `wanted` accepts, with what it holds. */
const takeElements = (html: string, wanted: (tag: string, name: string) => boolean): { html: string; taken: string[] } => {
  const open = /<([a-zA-Z][a-zA-Z0-9:-]*)\b[^>]*>/g;
  const taken: string[] = [];
  let kept = '';
  let from = 0;
  let match: RegExpExecArray | null;
  while ((match = open.exec(html)) !== null) {
    if (match[0].endsWith('/>') || !wanted(match[0], match[1].toLowerCase())) continue;
    // The matching end: elements of the same name inside it are counted.
    const pair = new RegExp(`<(/?)${match[1]}\\b[^>]*>`, 'gi');
    pair.lastIndex = open.lastIndex;
    let depth = 1;
    let end: RegExpExecArray | null = null;
    while (depth && (end = pair.exec(html)) !== null) { if (end[1]) depth -= 1; else if (!end[0].endsWith('/>')) depth += 1; }
    if (depth || !end) continue;
    kept += html.slice(from, match.index);
    taken.push(html.slice(open.lastIndex, end.index));
    from = pair.lastIndex;
    open.lastIndex = pair.lastIndex;
  }
  return { html: kept + html.slice(from), taken };
};

/** A footnote or endnote, as EPUB, Project Gutenberg and the Word converter mark them. */
const isNote = (tag: string, name: string): boolean => ['aside', 'div', 'p', 'li', 'section', 'dd'].includes(name) && (
  /\b(?:epub:type|role)\s*=\s*"(?:[^"]*\s)?(?:doc-)?(?:footnote|endnote|rearnote)(?:\s[^"]*)?"/i.test(tag)
  || /\bclass\s*=\s*"(?:[^"]*\s)?footnote(?:\s[^"]*)?"/i.test(tag)
  || /\bid\s*=\s*"(?:footnote|endnote)-\d+"/i.test(tag));
/** Project Gutenberg's own header and licence, which are not the book. */
const isBoilerplate = (tag: string): boolean => /\bclass\s*=\s*"[^"]*\bpg-?(?:boilerplate|header|footer)\b/i.test(tag);

/** A link that is only a footnote's number or sign. */
const noteReference = /(<sup\b[^>]*>\s*)?<a\b([^>]*?)(?<!\/)>((?:(?!<\/?a\b)[\s\S]){0,80})<\/a>(\s*<\/sup>)?/gi;
const withoutNoteMarks = (html: string): string => html.replace(noteReference, (whole: string, sup: string | undefined, attributes: string, inside: string) => {
  const mark = inside.replace(/<[^>]*>/g, '').trim();
  if (!/\bhref\s*=\s*["'][^"']*#/i.test(attributes) || !/^(?:\[\s*(?:\d{1,4}|[a-z]|[*†‡§])\s*\]|\d{1,4}|[*†‡§]{1,3})$/i.test(mark)) return whole;
  const marked = mark.startsWith('[') || Boolean(sup) || /<sup\b/i.test(inside) || /noteref|footnote|endnote|#(?:fn|ftn|note)/i.test(attributes);
  return marked ? '' : whole;
});

/** The heading of a notes section ("Footnotes", "ENDNOTES:", "Notes" is not one, "Footnotes to Chapter 2"), not a part that only talks about footnotes. */
const NOTES_HEADING = /<h[1-6]\b[^>]*>(?:\s|<[^>]*>)*(?:foot|end)notes?(?:\s+(?:to|for|on)\s[^<]{0,60})?[\s:.\d[\]]*(?=<)/i;

/**
 * A book's HTML without Gutenberg's pages and note numbers, and the notes taken out of it as lines of their own. `inNotes` says that this file goes
 * on with a notes section begun in the file before; `ownNotes` in the answer says that such a section is open at the end of this one.
 */
export const separateNotes = (html: string, inNotes = false): { html: string; notes: string[]; ownNotes: boolean } => {
  let book = takeElements(String(html || ''), isBoilerplate).html;
  // A book that has its notes under a heading of their own already keeps them there, whole: a long note runs over paragraphs that carry no mark.
  // A file with no heading of its own after such a section goes on with it.
  const own = inNotes && !/<h[1-6]\b/i.test(book) ? 0 : book.search(NOTES_HEADING);
  const ownNotes = own >= 0 ? book.slice(own) : '';
  if (ownNotes) book = book.slice(0, own);
  const separated = takeElements(book, isNote);
  const notes = separated.taken
    // The arrow that leads back to the text is not part of the note.
    .map((inner) => htmlToBlocks(inner.replace(/<a\b[^>]*>\s*(?:↑|↩︎?|&#8593;|&#x2191;)\s*<\/a>/gi, '')).map((block) => block.text).join(' ').trim())
    .filter(Boolean);
  return { html: withoutNoteMarks(separated.html) + ownNotes, notes, ownNotes: own >= 0 };
};

/** The paragraphs and headings of an HTML or XHTML document, in order. Scripts, styles, the head and navigation are left out; a line break inside a paragraph is kept. */
export const htmlToBlocks = (html: string): ScriptBlock[] => {
  // Comments, CDATA, the XML declaration and the document type are not text.
  let source = String(html || '').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, ' ').replace(/<\?[\s\S]*?\?>/g, ' ').replace(/<!DOCTYPE[^>]*>/gi, ' ');
  for (const tag of DROP_ELEMENTS) source = source.replace(new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?</${tag}\\s*>`, 'gi'), ' ');
  source = source.replace(VERSE_LINE, '$3<br/>');
  const blocks: ScriptBlock[] = [];
  let buffer = '';
  let heading = 0;
  // Inside a table row the paragraphs of a cell do not end the line: the row is one line, its cells apart.
  let cells: string[] | null = null;
  const flush = () => {
    const text = tidyInline(buffer);
    buffer = '';
    if (!text) return;
    blocks.push(heading ? { kind: 'heading', level: heading, text: text.replace(/\s*\n\s*/g, ' ') } : { kind: 'paragraph', text });
  };
  const token = /<\/?([a-zA-Z][a-zA-Z0-9:-]*)\b[^>]*?(\/?)>|([^<]+)|</g;
  let match: RegExpExecArray | null;
  while ((match = token.exec(source)) !== null) {
    if (match[3] !== undefined) { buffer += match[3]; continue; }
    const whole = match[0];
    if (!match[1]) { buffer += '<'; continue; }
    const name = match[1].toLowerCase().replace(/^[a-z]+:/, '');
    const closing = whole.startsWith('</');
    const level = /^h([1-6])$/.exec(name);
    if (name === 'tr') {
      if (!closing) { flush(); cells = []; continue; }
      if (cells) {
        const row = [...cells, tidyInline(buffer)].map((cell) => cell.replace(/\s*\n\s*/g, ' ')).filter(Boolean).join('; ');
        buffer = '';
        cells = null;
        if (row) blocks.push({ kind: 'paragraph', text: row });
        continue;
      }
    }
    if (cells) {
      if (name === 'td' || name === 'th') { if (closing) { cells.push(tidyInline(buffer)); buffer = ''; } continue; }
      if (name === 'br' || BLOCK_TAGS.has(name) || level) { buffer += ' '; continue; }
    }
    if (level) {
      flush();
      heading = closing ? 0 : Number(level[1]);
    } else if (name === 'br') {
      buffer += BREAK;
    } else if (BLOCK_TAGS.has(name)) {
      flush();
    }
  }
  flush();
  return blocks;
};

// ---- chapters ------------------------------------------------------------------------------------------------------------------

const KEYWORDS = new Set(['chapter', 'part', 'book', 'act', 'scene', 'section', 'canto']);
const NUMBER_WORDS = new Set('one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty first second third fourth fifth sixth seventh eighth ninth tenth'.split(' '));
const ROMAN = /^M{0,3}(?:CM|CD|D?C{0,3})(?:XC|XL|L?X{0,3})(?:IX|IV|V?I{0,3})$/;
const CHAPTER_NAME = /^(prologue|epilogue|preface|foreword|introduction|afterword|interlude|acknowledg(?:e)?ments|dedication)\b[\s.:–—-]*(.{0,60})$/iu;
const CHAPTER_HINDI = /^(अध्याय|भाग|खंड|खण्ड|प्रस्तावना|प्रकरण|પ્રકરણ|અધ્યાય|ભાગ|ખંડ|પ્રસ્તાવના)\s*[०-९૦-૯0-9]*[\s.:–—-]*(.{0,60})$/u;

/**
 * A line that opens a chapter ("Chapter 3", "CHAPTER XII: The Harbour", "Part One", "Prologue", "अध्याय 2"): short and on its own. A Roman numeral
 * must be in capitals (so "Part did not matter" is a sentence), and a line that ends like a sentence is not a heading unless it is only the
 * keyword and its number.
 */
export const isChapterLine = (line: string): boolean => {
  const text = String(line || '').replace(/\s+/g, ' ').trim();
  if (!text || text.length > 90) return false;
  const words = /^(\S+)\s+([^\s.:–—-]+)(.*)$/u.exec(text);
  if (words && KEYWORDS.has(words[1].toLowerCase())) {
    const token = words[2];
    const number = /^\d+$/.test(token) || NUMBER_WORDS.has(token.toLowerCase()) || (token.length > 0 && ROMAN.test(token));
    if (number) return !/[.!?]$/.test(text) || /^\S+\s+\S+\.?$/.test(text);
  }
  if (/[.!?]$/.test(text)) return false;
  return CHAPTER_NAME.test(text) || CHAPTER_HINDI.test(text);
};

/** A heading all in capitals, in capitals only at the start of each word; a Roman numeral keeps them all ("BOOK XIV" is "Book XIV", not "Book Xiv"). */
const titleCase = (text: string): string => {
  if (text !== text.toUpperCase() || !/[A-Z]{3,}/.test(text)) return text;
  const titled = text.toLowerCase().replace(/(^|[\s"“‘(-]|(?<![a-z])')([a-z])/g, (_all, lead: string, letter: string) => lead + letter.toUpperCase());
  return titled.replace(/(?<![\p{L}'’])[A-Za-z]+(?![\p{L}'’])/gu, (word: string, at: number) => {
    const upper = word.toUpperCase();
    if (!ROMAN.test(upper)) return word;
    // Letters that only a numeral is made of, or any numeral after "Book", "Chapter" and the like ("Mix" on its own is a word).
    const before = (titled.slice(0, at).trim().split(/\s+/).pop() || '').toLowerCase();
    return /^[IVX]+$/.test(upper) || KEYWORDS.has(before) ? upper : word;
  });
};

/** The fewest numbered parts that are taken for chapters, and the fewest words each of them holds (a numbered list holds less). */
const NUMBERED_MIN = 3;
const NUMBERED_MIN_WORDS = 50;
const ROMAN_VALUE: Record<string, number> = { I: 1, V: 5, X: 10, L: 50 };
const romanValue = (text: string): number => [...text].reduce((sum, letter, i) => sum + (ROMAN_VALUE[letter] < (ROMAN_VALUE[text[i + 1]] || 0) ? -ROMAN_VALUE[letter] : ROMAN_VALUE[letter]), 0);

/**
 * Where a book that only numbers its parts begins them: lines that are a number alone ("I", "II." or "1", "2"), counting up from one in one style,
 * with a part's worth of text under each. Returns the positions in `texts`, or none when the numbers do not do that.
 */
export const numberedStarts = (texts: string[]): number[] => {
  for (const pattern of [/^[IVXL]+\.?$/, /^\d{1,3}\.?$/]) {
    const starts: number[] = [];
    texts.forEach((raw, index) => {
      const text = raw.trim();
      if (!pattern.test(text)) return;
      const bare = text.replace(/\.$/, '');
      if ((/^\d/.test(bare) ? Number(bare) : romanValue(bare)) === starts.length + 1) starts.push(index);
    });
    const long = starts.every((start, i) => countWords(texts.slice(start + 1, i + 1 < starts.length ? starts[i + 1] : texts.length).join(' ')) >= NUMBERED_MIN_WORDS);
    if (starts.length >= NUMBERED_MIN && long) return starts;
  }
  return [];
};

/** Text paragraphs of a plain document, with a short line that opens a chapter as a heading. */
export const textToBlocks = (text: string): ScriptBlock[] => {
  const paragraphs = String(text || '').replace(/\r\n?/g, '\n').split(/\n[ \t]*\n+/).map((part) => part.trim()).filter(Boolean);
  return paragraphs.map((part): ScriptBlock => (isChapterLine(part.replace(/\s*\n\s*/g, ' ')) ? { kind: 'heading', level: 1, text: part.replace(/\s*\n\s*/g, ' ') } : { kind: 'paragraph', text: part }));
};

/** A chapter from its title and the blocks under it; the text starts with the title when there is one. */
const chapterOf = (title: string, blocks: ScriptBlock[]): ScriptChapter => {
  const body = blocks.map((block) => block.text).join('\n\n').trim();
  return { title, text: title ? `${title}\n\n${body}`.trim() : body, words: countWords(body) };
};

/**
 * Cuts blocks into chapters. A chapter opens at a heading of the document's chapter level (the highest level that more than one heading has,
 * else the highest present); deeper headings stay inside as lines of their own. A document with no headings at all is cut at lines like
 * "Chapter 3". Text before the first chapter becomes a chapter of its own when it is long enough to be more than a title page.
 */
export const blocksToChapters = (blocks: ScriptBlock[], options: { fallbackTitle?: string } = {}): ScriptChapter[] => {
  const asHeading = (block: ScriptBlock): ScriptBlock => ({ kind: 'heading', level: 1, text: block.text.replace(/\s*\n\s*/g, ' ') });
  let usable = blocks;
  if (!blocks.some((block) => block.kind === 'heading')) usable = blocks.map((block) => (block.kind === 'paragraph' && isChapterLine(block.text) ? asHeading(block) : block));
  // No headings and no "Chapter" lines: a book may still number its parts.
  if (!usable.some((block) => block.kind === 'heading')) {
    const starts = new Set(numberedStarts(usable.map((block) => block.text)));
    if (starts.size) usable = usable.map((block, index) => (starts.has(index) ? asHeading(block) : block));
  }
  const levels = usable.filter((block) => block.kind === 'heading').map((block) => block.level ?? 1);
  const counts = new Map<number, number>();
  for (const level of levels) counts.set(level, (counts.get(level) || 0) + 1);
  const repeated = [...counts.entries()].filter(([, n]) => n > 1).map(([level]) => level);
  const chapterLevel = repeated.length ? Math.min(...repeated) : levels.length ? Math.min(...levels) : 0;
  const chapters: ScriptChapter[] = [];
  let title = '';
  let current: ScriptBlock[] = [];
  let opened = false;
  const close = () => {
    const chapter = chapterOf(title, current);
    // What comes before the first heading is kept only when it is more than a title page; a chapter with a title is kept when it has any words.
    if (chapter.words >= (opened ? 1 : 30)) chapters.push(chapter);
    current = [];
  };
  for (const block of usable) {
    if (chapterLevel && block.kind === 'heading' && (block.level ?? 1) <= chapterLevel) {
      if (opened || current.length) close();
      title = titleCase(block.text);
      opened = true;
    } else {
      current.push(block);
    }
  }
  if (opened || current.length) close();
  if (!chapters.length) {
    const all = chapterOf('', usable.filter((block) => block.kind === 'paragraph' || (block.level ?? 1) > 0));
    return all.words ? [{ ...all, title: options.fallbackTitle || 'Text' }] : [];
  }
  return chapters.map((chapter, index) => (chapter.title ? chapter : { ...chapter, title: index === 0 ? (options.fallbackTitle || 'Opening') : `Part ${index + 1}` }));
};

/** The text to load: the chapters chosen (all when none are named), each as its title and paragraphs, separated by a blank line. */
export const chaptersToText = (chapters: ScriptChapter[], selected?: number[] | null): string => {
  const chosen = selected && selected.length ? chapters.filter((_chapter, index) => selected.includes(index)) : chapters;
  return chosen.map((chapter) => chapter.text.trim()).filter(Boolean).join('\n\n\n').trim();
};

/** A text shortened to `limit` characters at a paragraph end, with how much was cut. */
export const limitScriptText = (text: string, limit: number = IMPORT_LIMITS.textChars): { text: string; cut: number } => {
  if (text.length <= limit) return { text, cut: 0 };
  const head = text.slice(0, limit);
  const end = head.lastIndexOf('\n\n');
  const kept = end > limit * 0.6 ? head.slice(0, end) : head;
  return { text: kept.trim(), cut: text.length - kept.length };
};

/** The whole result of an import from blocks, ready for the page. */
export const importedFromBlocks = (name: string, kind: ScriptFileKind, blocks: ScriptBlock[], extra: { title?: string; author?: string; notes?: string[] } = {}): ImportedScript => {
  const chapters = blocksToChapters(blocks, { fallbackTitle: extra.title });
  return { name, kind, ...(extra.title ? { title: extra.title } : {}), ...(extra.author ? { author: extra.author } : {}), chapters, words: chapters.reduce((sum, chapter) => sum + chapter.words, 0), notes: extra.notes || [] };
};

/** The notes as a last chapter of their own (nothing is thrown away), with a sentence that says so. */
const withFootnotes = (script: ImportedScript, footnotes: string[]): ImportedScript => {
  if (!footnotes.length || !script.words) return script;
  const text = footnotes.join('\n\n');
  const words = countWords(text);
  script.chapters = [...script.chapters, { title: 'Footnotes', text: `Footnotes\n\n${text}`, words }];
  script.words += words;
  script.notes.push(`${footnotes.length} footnote${footnotes.length === 1 ? ' was' : 's were'} taken out of the text into a last chapter, "Footnotes": leave it out if you do not want ${footnotes.length === 1 ? 'it' : 'them'} read.`);
  return script;
};

/** A contents page or a list of pictures is not something to read aloud. */
const LISTING = /^(?:table of contents|contents|(?:list of )?illustrations)\.?$/i;
const withoutListings = (script: ImportedScript): ImportedScript => {
  const kept = script.chapters.filter((chapter) => !LISTING.test(chapter.title.trim()));
  if (!kept.length || kept.length === script.chapters.length) return script;
  const left = script.chapters.filter((chapter) => !kept.includes(chapter));
  return { ...script, chapters: kept, words: kept.reduce((sum, chapter) => sum + chapter.words, 0), notes: [...script.notes, `Left out as not part of the text: ${left.map((chapter) => `"${chapter.title}"`).join(', ')}.`] };
};

/** A line of a Word contents list: a link to a heading that ends in a tab and a page number. */
const WORD_CONTENTS_LINE = /<p>(?:\s|<(?!a\b|\/p>)[^>]*>)*<a\b[^>]*href="#_Toc[^"]*"[^>]*>(?:(?!<\/p>)[\s\S])*?\t\s*(?:<[^>]*>)*(?:\d{1,4}|[ivxl]{1,7})(?:\s|<(?!\/p>)[^>]*>)*<\/p>/gi;
/** A drop cap comes through as a paragraph of one letter before the rest of its word. A space at the start of the rest is kept ("A long time"). */
const DROP_CAP = /<p>([“"‘']?[A-Z])<\/p>\s*<p>(?=\s?[a-z])/g;

/** A Word file, as the HTML the converter makes of it. */
export const importedFromHtml = (name: string, kind: ScriptFileKind, html: string): ImportedScript => {
  const { html: body, notes } = separateNotes(String(html || '').replace(WORD_CONTENTS_LINE, '').replace(DROP_CAP, '<p>$1'));
  return withFootnotes(withoutListings(importedFromBlocks(name, kind, htmlToBlocks(body))), notes);
};

/** A plain text file: unchanged unless it has chapter lines, in which case it is cut at them (its own line breaks are kept: a script is not reflowed). */
export const importedFromPlainText = (name: string, text: string): ImportedScript => {
  const clean = String(text || '').replace(/^﻿/, '').replace(/\r\n?/g, '\n').trim();
  const lines = clean.split('\n');
  let starts = lines.map((line, index) => (isChapterLine(line) ? index : -1)).filter((index) => index >= 0);
  if (!starts.length) starts = numberedStarts(lines);
  if (starts.length < 2) {
    return { name, kind: 'text', chapters: clean ? [{ title: 'Text', text: clean, words: countWords(clean) }] : [], words: countWords(clean), notes: [] };
  }
  const chapters: ScriptChapter[] = [];
  if (starts[0] > 0) {
    const lead = lines.slice(0, starts[0]).join('\n').trim();
    if (countWords(lead) >= 30) chapters.push({ title: 'Opening', text: lead, words: countWords(lead) });
  }
  starts.forEach((start, index) => {
    const body = lines.slice(start, index + 1 < starts.length ? starts[index + 1] : lines.length).join('\n').trim();
    chapters.push({ title: titleCase(lines[start].trim()), text: body, words: countWords(lines.slice(start + 1, index + 1 < starts.length ? starts[index + 1] : lines.length).join(' ')) });
  });
  return { name, kind: 'text', chapters: chapters.filter((chapter) => chapter.words > 0), words: countWords(clean), notes: [] };
};

// ---- PDF lines to paragraphs -----------------------------------------------------------------------------------------------------

const SENTENCE_END = /[.!?…।॥"”’')\]]$/u;
const PAGE_NUMBER = /^\s*(?:page\s+)?[-–—]?\s*(?:\d{1,4}|[ivxlc]{1,6})\s*[-–—]?\s*(?:of\s+\d{1,4})?\s*$/i;
const quantile = (values: number[], q: number): number => { const s = [...values].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * q))] : 0; };
const median = (values: number[]): number => quantile(values, 0.5);
const shape = (text: string) => text.toLowerCase().replace(/\d+/g, '#').replace(/\s+/g, ' ').trim();

/** The lines at the very top and the very bottom of a page, by where they sit (on a page of two columns that need not be the first and last read). */
const edgeLines = (page: PdfLine[]): Set<PdfLine> => {
  const top = Math.max(...page.map((line) => line.y));
  const bottom = Math.min(...page.map((line) => line.y));
  return new Set(page.filter((line) => line.y >= top - 2 || line.y <= bottom + 2));
};

/** Letter pairs of a short line, for comparing two lines that a scan read a little differently on each page. */
const letterPairs = (text: string): Map<string, number> => {
  const letters = text.toLowerCase().replace(/[^\p{L}]/gu, '');
  const pairs = new Map<string, number>();
  for (let i = 0; i + 1 < letters.length; i += 1) { const pair = letters.slice(i, i + 2); pairs.set(pair, (pairs.get(pair) || 0) + 1); }
  return pairs;
};
/** 0 to 1: how much of the letter pairs two lines share (Dice). */
const likeness = (a: Map<string, number>, b: Map<string, number>): number => {
  let shared = 0; let total = 0;
  for (const n of a.values()) total += n;
  for (const n of b.values()) total += n;
  if (total === 0) return 0;
  for (const [pair, n] of a) shared += Math.min(n, b.get(pair) || 0);
  return (2 * shared) / total;
};
const MAX_HEADER_CHARS = 90;

/**
 * The pages with their text tidied, and what counts as page furniture: a page number, or a header or footer on at least a third of the pages
 * (digits ignored). A scan reads the same running header a little differently on each page ("SRI SANKARA'S COMMENTARY" and
 * "SHI SANKARA'S rOMMp:XTAHY"), so short lines at the top or bottom are also counted as the same header when their letters are alike.
 */
const preparePages = (pages: PdfLine[][]) => {
  const clean = pages.map((page) => page.filter((line) => line && String(line.text || '').trim()).map((line) => ({ ...line, text: String(line.text).replace(/\s+/g, ' ').trim() })));
  const edges = new Map<string, number>();
  for (const page of clean) for (const key of new Set([...edgeLines(page)].map((line) => shape(line.text)))) edges.set(key, (edges.get(key) || 0) + 1);
  const needed = Math.max(3, clean.length / 3);
  const repeated = new Set([...edges.entries()].filter(([, n]) => clean.length >= 3 && n >= needed).map(([key]) => key));
  if (clean.length >= 6 && clean.length <= 800) {
    const candidates: Array<{ page: number; key: string; pairs: Map<string, number> }> = [];
    clean.forEach((page, index) => { for (const line of edgeLines(page)) if (line.text.length <= MAX_HEADER_CHARS && !PAGE_NUMBER.test(line.text)) candidates.push({ page: index, key: shape(line.text), pairs: letterPairs(line.text) }); });
    for (const candidate of candidates) {
      if (repeated.has(candidate.key) || candidate.pairs.size < 4) continue;
      const pagesLike = new Set<number>([candidate.page]);
      for (const other of candidates) if (other.page !== candidate.page && likeness(candidate.pairs, other.pairs) >= 0.6) pagesLike.add(other.page);
      if (pagesLike.size >= needed) repeated.add(candidate.key);
    }
  }
  // Capital Roman numerals counting up from I head the parts of a book; they are not page numbers.
  const numerals = new Set(clean.flatMap((page) => page.map((line) => line.text)).filter((text) => /^[IVXL]+\.?$/.test(text)).map((text) => text.replace(/\.$/, '')));
  const parts = ['I', 'II', 'III'].every((numeral) => numerals.has(numeral));
  return { clean, isFurniture: (text: string) => !(parts && /^[IVXL]+\.?$/.test(text)) && (repeated.has(shape(text)) || PAGE_NUMBER.test(text)) };
};

/**
 * The paragraphs of a PDF of prose: lines are joined, a hyphen at the end of a line is closed up when the next line goes on in lower case,
 * page numbers and a header or footer that repeats on most pages are dropped, and a paragraph that runs across a page or a column is one
 * paragraph. A new paragraph starts at a gap larger than the usual one between lines, or at an indented line after a sentence end.
 */
export const pdfPagesToBlocks = (pages: PdfLine[][]): ScriptBlock[] => {
  const { clean, isFurniture } = preparePages(pages);
  const kept = clean.map((page) => { const edges = edgeLines(page); return page.filter((line) => !(edges.has(line) && isFurniture(line.text))); });
  const gaps: number[] = [];
  for (const page of kept) for (let i = 1; i < page.length; i += 1) { const gap = page[i - 1].y - page[i].y; if (gap > 0 && page[i - 1].flow === page[i].flow) gaps.push(gap); }
  // The usual gap is the line spacing: a low quantile, so that the larger gaps between paragraphs and after headings do not raise it.
  const usual = quantile(gaps, 0.25) || 14;
  const all = kept.flat();
  const plain = all.filter((line) => line.margin === undefined);
  const margin = median((plain.length ? plain : all).map((line) => Math.round(line.x)));
  const sizes = all.map((line) => line.size).filter((size) => size > 0);
  const body = median(sizes) || 11;
  const blocks: ScriptBlock[] = [];
  let paragraph = '';
  const push = () => { const text = paragraph.trim(); paragraph = ''; if (text) blocks.push({ kind: 'paragraph', text }); };
  const join = (a: string, b: string) => (/[A-Za-z]-$/.test(a) && /^[a-z]/.test(b) ? a.slice(0, -1) + b : `${a} ${b}`);
  for (const page of kept) {
    page.forEach((line, index) => {
      const previous = index > 0 && page[index - 1].flow === line.flow ? page[index - 1] : null;
      const bigGap = previous ? previous.y - line.y > usual * 1.45 : false;
      const lineIndent = line.x - (line.margin ?? margin);
      const indented = lineIndent > body * 0.8 && SENTENCE_END.test(paragraph.trim());
      // Outline / notes PDFs put short headings at the margin with indented notes underneath (no blank gap or period; APP-1298).
      // Use the relative step between adjacent lines so a page with more indented lines than headings still detects the break.
      const stepRight = previous ? line.x - previous.x : 0;
      const noteIndent = Boolean(previous) && stepRight > body * 0.8 && previous!.text.length < 70;
      const noteDedent = Boolean(previous) && stepRight < -body * 0.8 && line.text.length < 70 && !/^[a-z]/.test(line.text);
      // A row of a table is not joined to the lines around it.
      if (line.table) {
        push();
        blocks.push({ kind: 'paragraph', text: line.text });
        return;
      }
      const heading = line.size > body * 1.25 && line.text.length < 90;
      if (heading) {
        push();
        blocks.push({ kind: 'heading', level: 1, text: line.text });
        return;
      }
      // At the start of a page or column the paragraph goes on when the last one did not end a sentence; otherwise a gap or an indent starts a new one.
      if (!previous ? (paragraph && SENTENCE_END.test(paragraph.trim()) && !/^[a-z]/.test(line.text)) : (bigGap || indented || noteIndent || noteDedent)) push();
      paragraph = paragraph ? join(paragraph, line.text) : line.text;
    });
  }
  push();
  return blocks.map((block) => (block.kind === 'paragraph' && isChapterLine(block.text) ? { kind: 'heading', level: 1, text: block.text } : block));
};

/**
 * The import of a PDF's pages: footnotes are moved out of the text into a last chapter of their own (nothing is thrown away), and the notes say
 * when that happened or when pages were read in two columns, so the person can check.
 */
export const importedFromPdfPages = (name: string, pages: PdfLine[][], notes: string[] = []): ImportedScript => {
  const { clean, isFurniture } = preparePages(pages);
  const { pages: body, footnotes } = takeFootnotes(clean, isFurniture);
  const columns = pages.filter((page) => page.some((line) => line.margin !== undefined)).length;
  const script = importedFromBlocks(name, 'pdf', pdfPagesToBlocks(body), { notes: [...notes] });
  if (columns) script.notes.push(`${columns} page${columns === 1 ? ' was' : 's were'} read as two columns, the left one first: check the order of the text.`);
  return withFootnotes(script, footnotes);
};

// ---- ZIP and EPUB --------------------------------------------------------------------------------------------------------------

export type ZipEntry = { name: string; method: number; compressedSize: number; size: number; offset: number };

const view = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/** The entries of a ZIP file (its central directory), or a sentence that says why it cannot be read. */
export const listZipEntries = (bytes: Uint8Array): ZipEntry[] => {
  const dv = view(bytes);
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65535); i -= 1) { if (dv.getUint32(i, true) === 0x06054b50) { end = i; break; } }
  if (end < 0) throw new Error('This is not a ZIP-based file (no end-of-archive record). An EPUB or DOCX should open as one.');
  const count = dv.getUint16(end + 10, true);
  const directory = dv.getUint32(end + 16, true);
  if (count === 0xffff || directory === 0xffffffff) throw new Error('This ZIP file uses a format (ZIP64) that this importer does not read.');
  if (count > IMPORT_LIMITS.zipEntries) throw new Error(`The archive has ${count} files; at most ${IMPORT_LIMITS.zipEntries} are read.`);
  const decoder = new TextDecoder('utf-8');
  const entries: ZipEntry[] = [];
  let at = directory;
  for (let n = 0; n < count; n += 1) {
    if (at + 46 > bytes.length || dv.getUint32(at, true) !== 0x02014b50) throw new Error('The ZIP file is damaged (its directory cannot be read).');
    const flags = dv.getUint16(at + 8, true);
    if (flags & 1) throw new Error('The file is encrypted.');
    const nameLength = dv.getUint16(at + 28, true);
    const extraLength = dv.getUint16(at + 30, true);
    const commentLength = dv.getUint16(at + 32, true);
    entries.push({
      method: dv.getUint16(at + 10, true), compressedSize: dv.getUint32(at + 20, true), size: dv.getUint32(at + 24, true), offset: dv.getUint32(at + 42, true),
      name: decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength)),
    });
    at += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
};

/** The bytes of one ZIP entry, inflated with the platform's own deflate (stored entries are returned as they are). */
export const readZipEntry = async (bytes: Uint8Array, entry: ZipEntry): Promise<Uint8Array> => {
  if (entry.size > IMPORT_LIMITS.zipEntryBytes) throw new Error(`"${entry.name}" is larger than ${Math.round(IMPORT_LIMITS.zipEntryBytes / 1048576)} MB inside the archive.`);
  const dv = view(bytes);
  if (entry.offset + 30 > bytes.length || dv.getUint32(entry.offset, true) !== 0x04034b50) throw new Error(`"${entry.name}" is damaged inside the archive.`);
  const start = entry.offset + 30 + dv.getUint16(entry.offset + 26, true) + dv.getUint16(entry.offset + 28, true);
  const raw = bytes.subarray(start, start + entry.compressedSize);
  if (entry.method === 0) return raw.slice();
  if (entry.method !== 8) throw new Error(`"${entry.name}" uses a compression method (${entry.method}) that this importer does not read.`);
  if (typeof DecompressionStream === 'undefined') throw new Error('This computer cannot open ZIP files here.');
  const stream = new Blob([raw.slice().buffer as ArrayBuffer]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const inflated = new Uint8Array(await new Response(stream).arrayBuffer());
  // The size in the directory is only a claim: what came out is checked too.
  if (inflated.length > IMPORT_LIMITS.zipEntryBytes) throw new Error(`"${entry.name}" is larger than ${Math.round(IMPORT_LIMITS.zipEntryBytes / 1048576)} MB inside the archive.`);
  return inflated;
};

const text = (bytes: Uint8Array) => new TextDecoder('utf-8').decode(bytes).replace(/^﻿/, '');

const attribute = (tag: string, name: string): string => {
  const found = new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i').exec(tag);
  return found ? decodeEntities(found[2] ?? found[3] ?? '') : '';
};

/** A path inside the archive from a link in a file next to it ("../text/ch1.xhtml#a" from "OEBPS/content.opf"), percent-decoded and without a fragment. */
export const resolveZipPath = (base: string, href: string): string => {
  const bare = href.split('#')[0].split('?')[0];
  let clean = bare;
  try { clean = decodeURIComponent(bare); } catch { /* a stray percent sign: the link is used as written */ }
  const parts = (clean.startsWith('/') ? clean.slice(1) : `${base.includes('/') ? base.slice(0, base.lastIndexOf('/') + 1) : ''}${clean}`).split('/');
  const out: string[] = [];
  for (const part of parts) { if (part === '..') out.pop(); else if (part && part !== '.') out.push(part); }
  return out.join('/');
};

export type EpubSection = { path: string; blocks: ScriptBlock[]; notes?: string[] };

/** The book of an EPUB: its title and author, and the text of its reading order (navigation files and sections marked not linear are left out). */
export const readEpub = async (bytes: Uint8Array): Promise<{ title?: string; author?: string; sections: EpubSection[] }> => {
  const entries = listZipEntries(bytes);
  const byName = new Map(entries.map((entry) => [entry.name, entry]));
  const read = async (name: string) => { const entry = byName.get(name); if (!entry) throw new Error(`The EPUB is missing "${name}".`); return text(await readZipEntry(bytes, entry)); };
  const container = await read('META-INF/container.xml');
  const rootTag = /<rootfile\b[^>]*>/i.exec(container);
  const opfPath = rootTag ? attribute(rootTag[0], 'full-path') : '';
  if (!opfPath) throw new Error('This EPUB has no package file (META-INF/container.xml names none).');
  const opf = await read(opfPath);
  const manifest = new Map<string, { href: string; type: string; properties: string }>();
  for (const tag of opf.match(/<item\b[^>]*>/gi) || []) manifest.set(attribute(tag, 'id'), { href: attribute(tag, 'href'), type: attribute(tag, 'media-type'), properties: attribute(tag, 'properties') });
  const spine = (opf.match(/<itemref\b[^>]*>/gi) || []).map((tag) => ({ id: attribute(tag, 'idref'), linear: attribute(tag, 'linear') }));
  const title = decodeEntities((/<dc:title\b[^>]*>([\s\S]*?)<\/dc:title>/i.exec(opf)?.[1] || '').replace(/<[^>]+>/g, '')).trim();
  const author = decodeEntities((/<dc:creator\b[^>]*>([\s\S]*?)<\/dc:creator>/i.exec(opf)?.[1] || '').replace(/<[^>]+>/g, '')).trim();
  const sections: EpubSection[] = [];
  let inNotes = false;
  for (const item of spine) {
    const found = manifest.get(item.id);
    if (!found || item.linear.toLowerCase() === 'no' || /\bnav\b/.test(found.properties) || !/x?html/i.test(found.type)) continue;
    const path = resolveZipPath(opfPath, found.href);
    if (!byName.has(path)) continue;
    const { html, notes, ownNotes } = separateNotes(await read(path), inNotes);
    inNotes = ownNotes;
    const blocks = htmlToBlocks(html);
    if (blocks.length || notes.length) sections.push({ path, blocks, notes });
  }
  if (!sections.length) throw new Error('No text was found in this EPUB (its pages may be pictures).');
  return { ...(title ? { title } : {}), ...(author ? { author } : {}), sections };
};

/** The chapters of an EPUB: from its headings; a book whose sections carry no headings gets one chapter for each section. */
export const importedFromEpub = (name: string, book: { title?: string; author?: string; sections: EpubSection[] }): ImportedScript => {
  const all = book.sections.flatMap((section) => section.blocks);
  const footnotes = book.sections.flatMap((section) => section.notes || []);
  const hasHeadings = all.some((block) => block.kind === 'heading');
  if (hasHeadings || book.sections.length < 2) return withFootnotes(withoutListings(importedFromBlocks(name, 'epub', all, { title: book.title, author: book.author })), footnotes);
  const chapters = book.sections.map((section, index): ScriptChapter => chapterOf(`Section ${index + 1}`, section.blocks)).filter((chapter) => chapter.words >= 10);
  return withFootnotes({ name, kind: 'epub', ...(book.title ? { title: book.title } : {}), ...(book.author ? { author: book.author } : {}), chapters, words: chapters.reduce((sum, chapter) => sum + chapter.words, 0), notes: ['The book has no chapter headings, so each section of the file is a chapter.'] }, footnotes);
};

/** A sentence for what the import found. */
export const describeImport = (script: ImportedScript): string => {
  const what = script.title ? `"${script.title}"${script.author ? ` by ${script.author}` : ''}` : script.name;
  const chapters = script.chapters.length;
  return `${what}: ${script.words.toLocaleString('en-US')} words${chapters > 1 ? ` in ${chapters} chapters` : ''}.`;
};
