/**
 * Parts of an episode script (plan 108, stage 4). A part is a chapter or a storyline inside one episode, marked in the plain script by a line
 * `=== PART: Name ===`. A script with no marker has no parts, and nothing is cut by length. The same title twice is one storyline. Pure.
 */
import { isSceneHeading } from '../utils/directorScenes.ts';
import { parseAuteurScript } from '../auteurScript/grammarParser.ts';
import { findEpisode, newEpisode } from './series.ts';
import { plainName, textMark } from './textMatch.ts';
import type { AuteurPartAnchor, Series, SeriesEpisode, SeriesEpisodeLink, SeriesPart } from './types.ts';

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

/** The parts of an episode as they stand in its script: part lines in a plain script, anchors beside an Auteur Script. */
const partsOfEpisode = (episode: SeriesEpisode): ParsedPart[] => (episode.auteurParts?.length ? parseAuteurParts(episode) : parseParts(episode.script));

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
export const resolvedParts = (episode: SeriesEpisode): ParsedPart[] => partsOfEpisode(episode).map((part) => {
  const own = episode.parts?.find((entry) => plainName(entry.title) === plainName(part.title));
  return own ? { ...part, id: own.id, kind: part.kind === 'storyline' ? 'storyline' : own.kind } : part;
});

/** Makes `episode.parts` agree with the markers: new markers add a part, removed markers take it away, and the owner's colour and note stay. */
export const syncParts = (episode: SeriesEpisode): SeriesEpisode => {
  if (episode.auteurParts?.length) episode = { ...episode, auteurParts: resolveAuteurAnchors(episode.script, episode.auteurParts) };
  const parsed = partsOfEpisode(episode);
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
  if (episode.auteurParts?.length) return fail(series, 'An Auteur Script cannot be cut into episodes by part. The part markers only name the stretches of beats.');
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


// ---- parts of an episode that is an Auteur Script ------------------------------------------------------------------------------------
// A `[[part: x]]` line inside [EXECUTION] is read as a beat of its own, so it would shift every S number and trigger a camera warning. So an
// Auteur Script is never given a marker line. The part is kept beside the script as an anchor (the number and first line of the beat it stands
// in front of), the script text stays exactly as the model wrote it, and the beat numbers and the linter do not change. Pure.

const beatLine = (state: { firstLine: { rawLine: string } }): string => state.firstLine.rawLine.trim();
const auteurBeats = (script: string) => parseAuteurScript(String(script ?? '')).executionStates;

/** The offset in the original text for an offset in the text the Auteur parser reads (which has every line end turned into one character). */
const originalOffset = (script: string, normalized: number): number => {
  if (!script.includes('\r')) return normalized;
  let seen = 0;
  for (let at = 0; at < script.length; at += 1) {
    if (seen >= normalized) return at;
    seen += 1;
    if (script[at] === '\r' && script[at + 1] === '\n') at += 1;
  }
  return script.length;
};

/** The beats of an Auteur Script as places for a part marker: in front of each beat, and the end. `index` counts from 0. */
export const auteurBeatSpots = (script: string): Array<{ label: string; index: number }> => {
  const states = auteurBeats(script);
  const clip = (text: string) => (text.length > 48 ? `${text.slice(0, 48)}...` : text);
  return [...states.map((state, index) => ({ label: `Before beat ${index + 1}: ${clip(beatLine(state))}`, index })), { label: 'At the end', index: states.length }];
};

/**
 * Finds every anchor again in the script as it is now. A beat that still has the same first line at the same number stays; when beats were
 * added or taken out, the anchor follows the nearest beat with the same first line; when that line is gone it stays at its number (cut to the
 * script). An anchor without a beat stays at the end. The result is in script order.
 */
export const resolveAuteurAnchors = (script: string, anchors: AuteurPartAnchor[]): AuteurPartAnchor[] => {
  const states = auteurBeats(script);
  const lines = states.map(beatLine);
  const resolved = anchors.map((anchor, order) => {
    const wanted = Math.max(0, Math.trunc(anchor.beforeState) || 0);
    if (anchor.beat === undefined || !states.length) return { anchor: { title: anchor.title, beforeState: states.length } as AuteurPartAnchor, order };
    let at = Math.min(wanted, states.length - 1);
    if (lines[at] !== anchor.beat) {
      const same = lines.map((line, index) => (line === anchor.beat ? index : -1)).filter((index) => index >= 0);
      if (same.length) at = same.reduce((best, index) => (Math.abs(index - wanted) < Math.abs(best - wanted) ? index : best), same[0]);
    }
    return { anchor: { title: anchor.title, beforeState: at, beat: lines[at] } as AuteurPartAnchor, order };
  });
  return resolved.sort((a, b) => a.anchor.beforeState - b.anchor.beforeState || a.order - b.order).map((entry) => entry.anchor);
};

/** The parts of an Auteur Script episode. The ranges are offsets into the script, the "scenes" are the beat numbers (S1, S2, ...) of the part. */
export const parseAuteurParts = (episode: Pick<SeriesEpisode, 'script' | 'auteurParts'>): ParsedPart[] => {
  const script = String(episode.script ?? '');
  const states = auteurBeats(script);
  const anchors = resolveAuteurAnchors(script, episode.auteurParts ?? []);
  const offset = (index: number) => (index < states.length ? originalOffset(script, states[index].startIndex) : script.length);
  const byTitle = new Map<string, ParsedPart>();
  anchors.forEach((anchor, index) => {
    const next = anchors[index + 1];
    const range: PartRange = { from: offset(anchor.beforeState), bodyFrom: offset(anchor.beforeState), to: next ? offset(next.beforeState) : script.length };
    const scenes = Array.from({ length: Math.max(0, (next ? next.beforeState : states.length) - anchor.beforeState) }, (_, step) => anchor.beforeState + step + 1);
    const key = plainName(anchor.title);
    const known = byTitle.get(key);
    if (known) {
      known.ranges.push(range);
      known.scenes = [...new Set([...known.scenes, ...scenes])].sort((a, b) => a - b);
      known.kind = 'storyline';
    } else byTitle.set(key, { id: partId(anchor.title), title: anchor.title, kind: 'chapter', ranges: [range], scenes });
  });
  return [...byTitle.values()];
};

/** Puts a part marker in front of beat `beforeBeat` (counted from 0; a number past the last beat means the end). The script text is not touched. */
export const insertAuteurPart = (episode: SeriesEpisode, beforeBeat: number, title: string): SeriesEpisode => {
  const clean = cleanTitle(title);
  if (!clean) throw new Error('Give the part a name.');
  const states = auteurBeats(episode.script);
  const at = Math.min(Math.max(0, Math.trunc(beforeBeat) || 0), states.length);
  const anchor: AuteurPartAnchor = { title: clean, beforeState: at, ...(states[at] ? { beat: beatLine(states[at]) } : {}) };
  return syncParts({ ...episode, auteurParts: [...resolveAuteurAnchors(episode.script, episode.auteurParts ?? []), anchor] });
};

/** Gives every marker of a part a new title. A title that already exists makes the two parts one storyline. */
export const renameAuteurPart = (episode: SeriesEpisode, id: string, title: string): SeriesEpisode => {
  const clean = cleanTitle(title);
  if (!clean) throw new Error('Give the part a name.');
  const old = resolvedParts(episode).find((part) => part.id === id || partId(part.title) === id);
  if (!old) return episode;
  const key = plainName(old.title);
  const renamed = (episode.auteurParts ?? []).map((anchor) => (plainName(anchor.title) === key ? { ...anchor, title: clean } : anchor));
  const own = episode.parts?.map((part) => (plainName(part.title) === key ? { ...part, title: clean } : part));
  return syncParts({ ...episode, auteurParts: renamed, ...(own ? { parts: own } : {}) });
};

/** Takes every marker of a part away. The part's colour and note go too; the script is not touched. */
export const removeAuteurPart = (episode: SeriesEpisode, id: string): SeriesEpisode => {
  const old = resolvedParts(episode).find((part) => part.id === id || partId(part.title) === id);
  if (!old) return episode;
  const key = plainName(old.title);
  const kept = (episode.auteurParts ?? []).filter((anchor) => plainName(anchor.title) !== key);
  const parts = episode.parts?.filter((part) => plainName(part.title) !== key);
  return syncParts({ ...episode, auteurParts: kept.length ? kept : undefined, parts: parts?.length ? parts : undefined });
};

/** The Auteur Script with its markers as `[[part: x]]` lines, only to read or to copy. Do not run the linter on it: the lines count as beats. */
export const auteurWithMarkers = (episode: Pick<SeriesEpisode, 'script' | 'auteurParts'>): string => attachAuteurMarkers(episode.script, resolveAuteurAnchors(episode.script, episode.auteurParts ?? []));

/**
 * The parts a plain script had, placed in the Auteur Script made from it: a part that began at scene n of N scenes now begins at the same share of
 * the beats. This is an estimate, so the owner can rename or take a marker out.
 */
export const estimateAuteurParts = (plainScript: string, auteurScript: string): AuteurPartAnchor[] => {
  const states = auteurBeats(auteurScript);
  const sceneCount = Math.max(1, sceneStarts(plainScript).length);
  const anchors: AuteurPartAnchor[] = [];
  for (const part of parseParts(plainScript)) {
    if (part.movedTo !== undefined || !part.scenes.length || !states.length) continue;
    const at = Math.min(states.length - 1, Math.round(((Math.min(...part.scenes) - 1) / sceneCount) * states.length));
    anchors.push({ title: part.title, beforeState: at, beat: beatLine(states[at]) });
  }
  return resolveAuteurAnchors(auteurScript, anchors);
};
