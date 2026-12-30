import { screenOrder } from '../utils/shotOrder.ts';
// Upload details for the finished film (title, description, tags, thumbnail, pinned comment,
// platform settings). Read from the script package's YouTube metadata file, edited on the Marketing
// page, and copied out when publishing.

export type PublishDetails = {
  /** The title options, in the file's order. */
  titles: string[];
  /** The title chosen to upload (one of the options, or typed by hand). */
  chosenTitle?: string;
  titleReason?: string;
  description: string;
  tags: string[];
  thumbnailText?: string;
  thumbnailPrompt?: string;
  thumbnailBasedOnShot?: number;
  pinnedComment?: string;
  settings: Record<string, string>;
  /** Things the file says to decide by hand. */
  toDecide?: string[];
};

export const emptyPublishDetails = (): PublishDetails => ({ titles: [], description: '', tags: [], settings: {} });

const sectionsOf = (text: string): Map<string, string[]> => {
  const sections = new Map<string, string[]>();
  let current = '';
  for (const line of text.replace(/^﻿/, '').split(/\r?\n/)) {
    const heading = /^##\s+(.+?)\s*$/.exec(line);
    if (heading) { current = heading[1].trim().toLowerCase(); sections.set(current, []); continue; }
    if (current) sections.get(current)!.push(line);
  }
  return sections;
};

const fenced = (lines: string[] | undefined): string[] => {
  if (!lines) return [];
  const out: string[] = [];
  let inside = false;
  let seen = false;
  for (const line of lines) {
    if (/^```/.test(line.trim())) { if (inside) { seen = true; inside = false; } else if (!seen) inside = true; continue; }
    if (inside) out.push(line);
  }
  return out;
};

const keyValues = (lines: string[]): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const line of lines) {
    const match = /^([A-Za-z][A-Za-z0-9 _-]*?):\s*(.*)$/.exec(line.trim());
    if (match && !(match[1] in out)) out[match[1]] = match[2].trim();
  }
  return out;
};

/** True for a file that is a YouTube metadata sheet (by its title line or sections). */
export const looksLikePublishFile = (name: string, text: string): boolean => {
  const heading = (/^#\s+(.+)$/m.exec(text.replace(/^﻿/, ''))?.[1] || '').toLowerCase();
  return /youtube|metadata/i.test(name) || heading.startsWith('youtube metadata');
};

export const parsePublishDetails = (text: string): PublishDetails | null => {
  const sections = sectionsOf(text);
  if (sections.size === 0) return null;
  const details = emptyPublishDetails();

  const titleLines = fenced(sections.get('titles'));
  details.titles = titleLines.map((line) => line.replace(/^\s*\d+[.)]\s*/, '').trim()).filter(Boolean);
  const titleNotes = keyValues((sections.get('titles') || []).filter((line) => !/^```/.test(line.trim())));
  const recommended = Number.parseInt(titleNotes.recommended || '', 10);
  if (Number.isFinite(recommended) && details.titles[recommended - 1]) details.chosenTitle = details.titles[recommended - 1];
  if (titleNotes.reason) details.titleReason = titleNotes.reason;

  details.description = fenced(sections.get('description')).join('\n').trim();
  details.tags = fenced(sections.get('tags')).join(' ').split(',').map((tag) => tag.trim()).filter(Boolean);

  const thumbnail = keyValues(fenced(sections.get('thumbnail')));
  if (thumbnail.thumbnailText) details.thumbnailText = thumbnail.thumbnailText;
  if (thumbnail.thumbnailPrompt) details.thumbnailPrompt = thumbnail.thumbnailPrompt;
  const basedOn = Number.parseInt(thumbnail.basedOnShot || '', 10);
  if (Number.isFinite(basedOn)) details.thumbnailBasedOnShot = basedOn;

  const pinned = fenced(sections.get('pinned comment')).join('\n').trim();
  if (pinned) details.pinnedComment = pinned;

  details.settings = keyValues(fenced(sections.get('upload settings')));

  const decide = (sections.get('to decide by hand') || []).map((line) => line.replace(/^\s*[-*]\s*/, '').trim()).filter(Boolean);
  if (decide.length) details.toDecide = decide;

  const hasContent = details.titles.length || details.description || details.tags.length || Object.keys(details.settings).length || details.pinnedComment;
  return hasContent ? details : null;
};

const clock = (seconds: number): string => {
  const total = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
};

export type ChapterInput = { name: string; sceneStart: number };
export type ChapterShot = { shot: number; sceneNumber?: number; sceneShotNumber?: number; durationSeconds?: number };

/**
 * "00:00 Title" lines: each chapter starts where its first scene's first shot starts. A shot's length is
 * its own duration when known, otherwise `defaultSeconds` (the planned seconds per shot).
 */
export const chapterTimestamps = (chapters: ChapterInput[], shots: ChapterShot[], defaultSeconds = 8): string[] => {
  const ordered = screenOrder(shots);
  let cursor = 0;
  const starts = new Map<number, number>();
  for (const shot of ordered) {
    if (typeof shot.sceneNumber === 'number' && !starts.has(shot.sceneNumber)) starts.set(shot.sceneNumber, cursor);
    cursor += shot.durationSeconds && shot.durationSeconds > 0 ? shot.durationSeconds : defaultSeconds;
  }
  return [...chapters]
    .sort((a, b) => a.sceneStart - b.sceneStart)
    .filter((chapter) => starts.has(chapter.sceneStart))
    .map((chapter) => `${clock(starts.get(chapter.sceneStart)!)} ${chapter.name}`);
};

/** Replaces the "Chapters:" block of a description with fresh lines (or adds one before the first blank-separated closing note). */
export const withChapters = (description: string, lines: string[]): string => {
  if (lines.length === 0) return description;
  const rows = description.split('\n');
  const start = rows.findIndex((row) => /^chapters:\s*$/i.test(row.trim()));
  if (start < 0) return `${description.trim()}\n\nChapters:\n${lines.join('\n')}`.trim();
  let end = start + 1;
  while (end < rows.length && /^\d{1,2}:\d{2}(?::\d{2})?\s/.test(rows[end].trim())) end += 1;
  return [...rows.slice(0, start + 1), ...lines, ...rows.slice(end)].join('\n');
};

/** Everything as plain text to paste into an upload form. */
export const publishDetailsAsText = (details: PublishDetails): string => {
  const parts = [
    `TITLE\n${details.chosenTitle || details.titles[0] || ''}`,
    `DESCRIPTION\n${details.description}`,
    `TAGS\n${details.tags.join(', ')}`,
  ];
  if (details.pinnedComment) parts.push(`PINNED COMMENT\n${details.pinnedComment}`);
  if (details.thumbnailText) parts.push(`THUMBNAIL TEXT\n${details.thumbnailText}`);
  const settings = Object.entries(details.settings);
  if (settings.length) parts.push(`UPLOAD SETTINGS\n${settings.map(([key, value]) => `${key}: ${value}`).join('\n')}`);
  return parts.join('\n\n');
};
