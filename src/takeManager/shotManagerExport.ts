// Pure planning logic for the Shot & Take Manager's export folder (plan
// 102). Builds the list of files to write and the markdown report/clipboard
// text; the actual file I/O and Electron plumbing belong to the UI layer.

import type { ShotPrompt } from '../types.ts';

export interface ShotExportOptions {
  includeImages: boolean;
  includeVideos: boolean;
  includeAudio: boolean;
  includeDisplayNamesInFilenames: boolean;
  includeMarkdownReport: boolean;
}

export type ShotExportKind = 'image' | 'video' | 'audio';

export interface ShotExportPlanItem {
  sourceUrl: string;
  exportFileName: string;
  kind: ShotExportKind;
  shotNumber: number;
}

const DEFAULT_EXTENSION: Record<ShotExportKind, string> = {
  image: '.png',
  video: '.mp4',
  audio: '.mp3',
};

const KIND_SUFFIX: Record<ShotExportKind, string> = {
  image: '',
  video: '_video',
  audio: '_audio',
};

const shotDisplayName = (shot: ShotPrompt): string => {
  const label = shot.shotLabel;
  if (typeof label === 'string' && label.trim().length > 0) return label;
  return `Shot ${shot.shot}`;
};

/** Alphanumeric/dash/underscore only; spaces become underscores, everything else is stripped. */
const sanitizeForFilename = (value: string): string => {
  return value
    .trim()
    .replace(/\s+/g, '_')
    .replace(/[^A-Za-z0-9_-]/g, '');
};

/** Zero-pads a 1-based position to at least `width` digits, growing past that width as needed. */
const padOrdinal = (position: number, width = 2): string => {
  const safePosition = Number.isFinite(position) && position > 0 ? Math.floor(position) : 1;
  return String(safePosition).padStart(width, '0');
};

/** Zero-pads a shot number to at least 3 digits, growing past that width as needed. */
const padShotNumber = (shotNumber: number): string => {
  const safeNumber = Number.isFinite(shotNumber) ? Math.max(0, Math.floor(shotNumber)) : 0;
  return String(safeNumber).padStart(3, '0');
};

const sourceUrlOf = (shot: ShotPrompt, kind: ShotExportKind): string | undefined => {
  if (kind === 'image') return shot.imageUrl;
  if (kind === 'video') return shot.videoUrl;
  return shot.voiceoverUrl;
};

const extensionFromUrl = (url: string, kind: ShotExportKind): string => {
  try {
    // Strip any query string / hash before looking for an extension.
    const withoutQuery = url.split(/[?#]/)[0] ?? url;
    const match = /\.([A-Za-z0-9]{1,8})$/.exec(withoutQuery);
    if (match) return `.${match[1].toLowerCase()}`;
  } catch {
    // fall through to default
  }
  return DEFAULT_EXTENSION[kind];
};

/**
 * Builds the export plan: one item per shot per requested kind that has an
 * in-use URL, in the array's own (custom/current) order. Never throws; a
 * shot missing a kind's URL is skipped cleanly for that kind.
 */
export const planShotExport = (shotPrompts: ShotPrompt[], options: ShotExportOptions): ShotExportPlanItem[] => {
  if (!Array.isArray(shotPrompts) || shotPrompts.length === 0) return [];

  const kinds: ShotExportKind[] = [];
  if (options?.includeImages) kinds.push('image');
  if (options?.includeVideos) kinds.push('video');
  if (options?.includeAudio) kinds.push('audio');
  if (kinds.length === 0) return [];

  const items: ShotExportPlanItem[] = [];
  let position = 0;

  for (const shot of shotPrompts) {
    if (!shot) continue;
    for (const kind of kinds) {
      const sourceUrl = sourceUrlOf(shot, kind);
      if (typeof sourceUrl !== 'string' || sourceUrl.length === 0) continue;

      position += 1;
      const prefix = `${padOrdinal(position)}_`;
      const shotPart = `SH${padShotNumber(shot.shot)}`;
      const namePart =
        options?.includeDisplayNamesInFilenames && typeof shot.shotLabel === 'string' && shot.shotLabel.trim().length > 0
          ? `_${sanitizeForFilename(shot.shotLabel)}`
          : '';
      const kindSuffix = KIND_SUFFIX[kind];
      const extension = extensionFromUrl(sourceUrl, kind);
      const exportFileName = `${prefix}${shotPart}${namePart}${kindSuffix}${extension}`;

      items.push({ sourceUrl, exportFileName, kind, shotNumber: shot.shot });
    }
  }

  return items;
};

const escapeMarkdownCell = (value: string): string => value.replace(/\|/g, '\\|');

/** Markdown report: a title, then a table with one row per shot that has at least one exported item. */
export const buildExportMarkdownReport = (
  shotPrompts: ShotPrompt[],
  options: ShotExportOptions,
  planItems: ShotExportPlanItem[],
): string => {
  if (!Array.isArray(shotPrompts) || shotPrompts.length === 0) {
    return '# Shot Export Report\n\nNo shots were exported.\n';
  }

  const kinds: ShotExportKind[] = [];
  if (options?.includeImages) kinds.push('image');
  if (options?.includeVideos) kinds.push('video');
  if (options?.includeAudio) kinds.push('audio');

  const kindLabel: Record<ShotExportKind, string> = { image: 'Image', video: 'Video', audio: 'Audio' };

  const byShotAndKind = new Map<string, Map<ShotExportKind, string>>();
  for (const item of Array.isArray(planItems) ? planItems : []) {
    const key = String(item.shotNumber);
    if (!byShotAndKind.has(key)) byShotAndKind.set(key, new Map());
    byShotAndKind.get(key)!.set(item.kind, item.exportFileName);
  }

  const includeDisplayNames = Boolean(options?.includeDisplayNamesInFilenames);
  const headerCells = ['#', ...(includeDisplayNames ? ['Display name'] : []), ...kinds.map((k) => kindLabel[k])];
  const lines: string[] = [];
  lines.push('# Shot Export Report');
  lines.push('');
  lines.push(`| ${headerCells.join(' | ')} |`);
  lines.push(`| ${headerCells.map(() => '---').join(' | ')} |`);

  for (const shot of shotPrompts) {
    if (!shot) continue;
    const key = String(shot.shot);
    const exported = byShotAndKind.get(key);
    if (!exported || exported.size === 0) continue;

    const cells: string[] = [String(shot.shot)];
    if (includeDisplayNames) {
      cells.push(escapeMarkdownCell(shotDisplayName(shot)));
    }
    for (const kind of kinds) {
      const fileName = exported.get(kind);
      cells.push(fileName ? escapeMarkdownCell(fileName) : '');
    }
    lines.push(`| ${cells.join(' | ')} |`);
  }

  return `${lines.join('\n')}\n`;
};

/** One line per shot, in array order: "NN. SHxxx — <display name>". */
export const buildShotOrderClipboardText = (shotPrompts: ShotPrompt[]): string => {
  if (!Array.isArray(shotPrompts) || shotPrompts.length === 0) return '';

  return shotPrompts
    .filter((shot): shot is ShotPrompt => Boolean(shot))
    .map((shot, index) => {
      const ordinal = padOrdinal(index + 1);
      const shotPart = `SH${padShotNumber(shot.shot)}`;
      return `${ordinal}. ${shotPart} — ${shotDisplayName(shot)}`;
    })
    .join('\n');
};
