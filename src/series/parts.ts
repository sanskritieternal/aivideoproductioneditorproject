/**
 * Parts of an episode script (plan 108, stage 4). A part is a chapter or a storyline inside one episode, marked in the plain script by a line
 * `=== PART: Name ===`. A script with no marker has no parts, and nothing is cut by length. The same title twice is one storyline. Pure.
 */
import { isSceneHeading } from '../utils/directorScenes.ts';
import { parseAuteurScript } from '../auteurScript/grammarParser.ts';
import { findEpisode, newEpisode } from './series.ts';
import { plainName, textMark } from './textMatch.ts';
import type { Series, SeriesEpisode, SeriesEpisodeLink, SeriesPart } from './types.ts';

const MARKER = /^[ \t]*===[ \t]*PART:[ \t]*(.+?)[ \t]*===[ \t]*$/;
const MOVED = /^(.*?)[ \t]*->[ \t]*Episode[ \t]+(\d+)$/i;
const AUTEUR_MARKER = /^[ \t]*\[\[part:[ \t]*(.+?)[ \t]*\]\][ \t]*$/i;

export type PartRange = {
  /** Start of the marker line. */
  from: number;
  /** First character after the marker line and its line end. */
  bodyFrom: number;
  /** The start of the next marker line, or the end of the script. */
  to: number;
  /** Set when this marker only points to the episode the part was moved to. */
  movedTo?: number;
};
export type ParsedPart = { id: string; title: string; kind: 'chapter' | 'storyline'; ranges: PartRange[]; scenes: number[]; movedTo?: number };

export const partId = (title: string): string => `part-${textMark(plainName(title))}`;

type Line = { text: string; start: number; end: number; next: number };
const linesOf = (script: string): Line[] => {
  const lines: Line[] = [];
  const eol = /\r\n|\r|\n/g;
  let start = 0;
  for (let match = eol.exec(script); match; match = eol.exec(script)) {
    lines.push({ text: script.slice(start, match.index), start, end: match.index, next: match.index + match[0].length });
    start = match.index + match[0].length;
  }
  lines.push({ text: script.slice(start), start, end: script.length, next: script.length });
  return lines;
};

const quoteMarks = (text: string): number => (text.match(/["\u201C\u201D\u201E]/g) || []).length;

type Marker = { line: Line; title: string; movedTo?: number; inner: string };

/** The marker lines. A line inside a quote (a quote opened earlier in the same paragraph and not closed) is not a marker. */
const markersOf = (script: string): Marker[] => {
  const found: Marker[] = [];
  let open = false;
  for (const line of linesOf(script)) {
    if (!line.text.trim()) { open = false; continue; }
    const match = !open ? MARKER.exec(line.text) : null;
    if (match) {
      const inner = match[1].trim();
      const moved = MOVED.exec(inner);
      const title = (moved ? moved[1] : inner).trim();
      if (title) found.push({ line, title, inner, ...(moved ? { movedTo: Number(moved[2]) } : {}) });
      continue;
    }
    if (quoteMarks(line.text) % 2 === 1) open = !open;
  }
  return found;
};

/** The script without its marker lines, as a model should read it. */
export const withoutMarkers = (script: string): string => {
  const text = String(script ?? '');
  let out = text;
  for (const marker of markersOf(text).reverse()) out = `${out.slice(0, marker.line.start)}${out.slice(marker.line.next)}`;
  return out;
};

export const hasParts = (script: string): boolean => markersOf(script).length > 0;

/** The start offset of every scene heading. Scene n starts at the n-th one. */
export const sceneStarts = (script: string): number[] => linesOf(script).filter((line) => isSceneHeading(line.text.trim())).map((line) => line.start);

/** The scene numbers (as the app counts them) that the text from `from` to `to` touches. */
const scenesIn = (script: string, heads: number[], from: number, to: number): number[] => {
  if (!script.trim()) return [];
  if (!heads.length) return script.slice(from, to).trim() ? [1] : [];
  const scenes: number[] = [];
  const active = heads.filter((start) => start < from).length;
  const firstInside = heads.find((start) => start >= from && start < to);
  const ownEnd = firstInside ?? to;
  if (active > 0 && script.slice(from, ownEnd).trim()) scenes.push(active);
  heads.forEach((start, index) => { if (start >= from && start < to) scenes.push(index + 1); });
  return scenes;
};

export const parseParts = (script: string): ParsedPart[] => {
  const text = String(script ?? '');
  const markers = markersOf(text);
  if (!markers.length) return [];
  const heads = sceneStarts(text);
  const byTitle = new Map<string, ParsedPart>();
  markers.forEach((marker, index) => {
    const range: PartRange = { from: marker.line.start, bodyFrom: marker.line.next, to: markers[index + 1]?.line.start ?? text.length, ...(marker.movedTo !== undefined ? { movedTo: marker.movedTo } : {}) };
    const key = plainName(marker.title);
    const known = byTitle.get(key);
    const scenes = range.movedTo !== undefined ? [] : scenesIn(text, heads, range.bodyFrom, range.to);
    if (known) {
      known.ranges.push(range);
      known.scenes = [...new Set([...known.scenes, ...scenes])].sort((a, b) => a - b);
    } else byTitle.set(key, { id: partId(marker.title), title: marker.title, kind: 'chapter', ranges: [range], scenes, ...(range.movedTo !== undefined ? { movedTo: range.movedTo } : {}) });
  });
  return [...byTitle.values()].map((part) => {
    const real = part.ranges.filter((range) => range.movedTo === undefined);
    return { ...part, kind: real.length > 1 ? 'storyline' as const : 'chapter' as const, ...(real.length ? { movedTo: undefined } : {}) };
  });
};

const eolOf = (script: string): string => /\r\n/.test(script) ? '\r\n' : /\n/.test(script) ? '\n' : /\r/.test(script) ? '\r' : '\n';
export const cleanTitle = (title: string): string => String(title ?? '').replace(/[\r\n]+/g, ' ').replace(/={2,}/g, ' ').replace(/\[\[|\]\]/g, ' ').replace(/\s+/g, ' ').trim();

/** Puts a marker line before the line that holds `offset`. A marker never cuts a line in two. */
export const insertMarker = (script: string, offset: number, title: string): string => {
  const clean = cleanTitle(title);
  if (!clean) throw new Error('Give the part a name.');
  const text = String(script ?? '');
  const at = Math.min(Math.max(0, Math.trunc(offset) || 0), text.length);
  const line = linesOf(text).find((entry) => at >= entry.start && at <= entry.end) ?? { start: text.length };
  return `${text.slice(0, line.start)}=== PART: ${clean} ===${eolOf(text)}${text.slice(line.start)}`;
};

/** Gives every marker of a part a new title. A title that already exists makes the two parts one storyline. */
export const renamePart = (script: string, id: string, title: string): string => {
  const clean = cleanTitle(title);
  if (!clean) throw new Error('Give the part a name.');
  const text = String(script ?? '');
  let out = text;
  for (const marker of markersOf(text).filter((entry) => partId(entry.title) === id).reverse()) {
    const suffix = marker.movedTo !== undefined ? ` -> Episode ${marker.movedTo}` : '';
    out = `${out.slice(0, marker.line.start)}=== PART: ${clean}${suffix} ===${out.slice(marker.line.end)}`;
  }
  return out;
};

/** The parts as the episode knows them: the id and kind the owner chose win over the ones read from the markers. */
export const resolvedParts = (episode: SeriesEpisode): ParsedPart[] => parseParts(episode.script).map((part) => {
  const own = episode.parts?.find((entry) => plainName(entry.title) === plainName(part.title));
  return own ? { ...part, id: own.id, kind: part.kind === 'storyline' ? 'storyline' : own.kind } : part;
});

/** Makes `episode.parts` agree with the markers: new markers add a part, removed markers take it away, and the owner's colour and note stay. */
export const syncParts = (episode: SeriesEpisode): SeriesEpisode => {
  const parsed = parseParts(episode.script);
  if (!parsed.length && !episode.parts?.length) return episode;
  const parts: SeriesPart[] = parsed.map((part) => {
    const own = episode.parts?.find((entry) => plainName(entry.title) === plainName(part.title));
    return own ? { ...own, title: part.title, kind: part.kind === 'storyline' ? 'storyline' : own.kind } : { id: part.id, title: part.title, kind: part.kind };
  });
  return { ...episode, parts: parts.length ? parts : undefined };
};

/** The `parts` of the link a project keeps. Parts that were moved to another episode have no scenes here and are left out. */
export const partsForLink = (_series: Series, episode: SeriesEpisode): NonNullable<SeriesEpisodeLink['parts']> =>
  resolvedParts(episode).filter((part) => part.movedTo === undefined).map((part) => ({ id: part.id, title: part.title, kind: part.kind, scenes: part.scenes }));

export type PartChange = { series: Series; ok: boolean; error?: string; episodeId?: string };
const fail = (series: Series, error: string): PartChange => ({ series, ok: false, error });
const stubFor = (title: string, number: number): string => `=== PART: ${title} -> Episode ${number} ===`;

/** Cuts one part out into a new episode that comes right after this one. The old script keeps a marker that says where the part went. */
export const splitPartToEpisode = (series: Series, episodeId: string, id: string): PartChange => {
  const found = findEpisode(series, episodeId);
  if (!found) return fail(series, 'This episode is not in the series any more.');
  const { episode, season } = found;
  const part = resolvedParts(episode).find((entry) => entry.id === id || partId(entry.title) === id);
  if (!part) return fail(series, 'This part is not in the script any more.');
  const real = part.ranges.filter((range) => range.movedTo === undefined);
  if (!real.length) return fail(series, 'This part was already moved to another episode.');
  if (real.length > 1) return fail(series, 'This storyline has more than one piece in the script. Make it one piece first, then move it.');
  const range = real[0];
  const text = episode.script.slice(range.from, range.to);
  const body = text.replace(/\s+$/, '');
  const tail = text.slice(body.length);
  const at = season.episodes.findIndex((entry) => entry.id === episodeId) + 1;
  const number = found.number + 1;
  const stub = stubFor(part.title, number);
  const own = episode.parts?.find((entry) => plainName(entry.title) === plainName(part.title));
  const ownPart: SeriesPart = own ?? { id: part.id, title: part.title, kind: part.kind };
  const made = newEpisode({
    title: part.title, script: body, looks: episode.looks.map((look) => ({ ...look })), uses: episode.uses ? JSON.parse(JSON.stringify(episode.uses)) : undefined,
    setupOverride: episode.setupOverride ? { ...episode.setupOverride } : undefined,
    partOf: { episodeId, partId: ownPart.id }, parts: [{ ...ownPart, splitInto: undefined }],
  });
  const next: Series = {
    ...series,
    seasons: series.seasons.map((entry) => {
      if (entry.id !== season.id) return entry;
      const episodes = entry.episodes.map((old) => (old.id === episodeId
        ? syncSplit({ ...old, script: `${old.script.slice(0, range.from)}${stub}${tail}${old.script.slice(range.to)}` }, ownPart, made.id)
        : old));
      episodes.splice(at, 0, made);
      return { ...entry, episodes };
    }),
  };
  return { series: next, ok: true, episodeId: made.id };
};

/** After a split the old episode keeps the part in its list, marked with the episode it went to. */
const syncSplit = (episode: SeriesEpisode, part: SeriesPart, to: string): SeriesEpisode => {
  const others = (episode.parts ?? []).filter((entry) => plainName(entry.title) !== plainName(part.title));
  return { ...episode, parts: [...others, { ...part, splitInto: to }] };
};

/** Puts a moved part back. Allowed only while neither episode was sent to Project work; the text is the same as before the split when it was not edited. */
export const joinPartBack = (series: Series, episodeId: string): PartChange => {
  const found = findEpisode(series, episodeId);
  const link = found?.episode.partOf;
  if (!found || !link) return fail(series, 'This episode was not made from a part of another episode.');
  const origin = findEpisode(series, link.episodeId);
  if (!origin) return fail(series, 'The episode this part came from is gone, so it cannot be put back.');
  if (found.episode.sends.length || origin.episode.sends.length) return fail(series, 'One of the two episodes was already sent to Project work. Put the part back by hand, so no project is left out of date.');
  const stub = markersOf(origin.episode.script).find((marker) => marker.movedTo !== undefined && partId(marker.title) === partId(origin.episode.parts?.find((entry) => entry.id === link.partId)?.title ?? found.episode.title));
  if (!stub) return fail(series, 'The marker that shows where the part went was taken out of the first episode.');
  const script = `${origin.episode.script.slice(0, stub.line.start)}${found.episode.script}${origin.episode.script.slice(stub.line.end)}`;
  const next: Series = {
    ...series,
    seasons: series.seasons.map((season) => ({
      ...season,
      episodes: season.episodes.filter((entry) => entry.id !== episodeId).map((entry) => (entry.id === origin.episode.id
        ? { ...entry, script, parts: entry.parts?.map((part) => (part.id === link.partId ? { ...part, splitInto: undefined } : part)) }
        : entry)),
    })),
  };
  return { series: next, ok: true, episodeId: origin.episode.id };
};

// ---- the form that is safe in an Auteur Script -----------------------------------------------------------------------------------

/** `=== PART: x ===` becomes `[[part: x]]`, line by line. */
export const toAuteurMarker = (script: string): string => {
  let out = String(script ?? '');
  for (const marker of markersOf(out).reverse()) out = `${out.slice(0, marker.line.start)}[[part: ${marker.inner}]]${out.slice(marker.line.end)}`;
  return out;
};
export const fromAuteurMarker = (text: string): string => linesOf(String(text ?? '')).reverse().reduce((out, line) => {
  const match = AUTEUR_MARKER.exec(line.text);
  return match ? `${out.slice(0, line.start)}=== PART: ${match[1].trim()} ===${out.slice(line.end)}` : out;
}, String(text ?? ''));

export type AuteurAnchor = { title: string; /** How many macro-states stand before the marker. */ beforeState: number };

/**
 * The fallback: a `[[part: x]]` line stands in the [EXECUTION] block as a macro-state of its own and shifts every S number after it. So the blueprint
 * can be kept clean: the markers are taken out and remembered by beat position, and put back only when the owner wants to see them.
 */
export const stripAuteurMarkers = (text: string): { text: string; anchors: AuteurAnchor[] } => {
  const normalized = String(text ?? '').replace(/\r\n?/g, '\n');
  const anchors: AuteurAnchor[] = [];
  const kept: string[] = [];
  let inExecution = false;
  let states = 0;
  for (const line of normalized.split('\n')) {
    const trimmed = line.trim();
    if (/^\[[A-Za-z]+(?:\s+[A-Za-z]+)*\]$/.test(trimmed)) inExecution = trimmed.toUpperCase() === '[EXECUTION]';
    const marker = AUTEUR_MARKER.exec(line);
    if (marker) { anchors.push({ title: marker[1].trim(), beforeState: states }); continue; }
    if (inExecution && trimmed && !trimmed.startsWith('->') && trimmed.toUpperCase() !== '[EXECUTION]') states += 1;
    kept.push(line);
  }
  return { text: kept.join('\n'), anchors };
};

/** Puts the markers back before the macro-state they stood in front of. */
export const attachAuteurMarkers = (text: string, anchors: AuteurAnchor[]): string => {
  const normalized = String(text ?? '').replace(/\r\n?/g, '\n');
  if (!anchors.length) return normalized;
  const states = parseAuteurScript(normalized).executionStates;
  let out = normalized;
  [...anchors].sort((a, b) => b.beforeState - a.beforeState).forEach((anchor) => {
    const state = states[anchor.beforeState];
    const at = state ? state.startIndex : (states.length ? states[states.length - 1].endIndex : normalized.length);
    const lead = !state && at > 0 && !out.slice(0, at).endsWith('\n') ? '\n' : '';
    out = `${out.slice(0, at)}${lead}[[part: ${anchor.title}]]\n${out.slice(at)}`;
  });
  return out;
};

