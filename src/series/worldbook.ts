/** The world book of a series (plan 108, stages 1 and 3): entries, map pins, the season filter, the slice a project receives and the prompt text. Pure. */
import { createDefaultWorldbuildingState } from '../data/worldbuildingTypes.ts';
import type { WorldbuildingState } from '../types';
import type { EpisodeUses, MapPin, Series, SeriesEpisode, SeriesSeason, SeriesWorld } from './types.ts';
import { hasName } from './textMatch.ts';

export const emptyUses = (): EpisodeUses => ({ regions: [], factions: [], environments: [], glossary: [] });
export const USE_KEYS = ['regions', 'factions', 'environments', 'glossary'] as const;
export type UseKey = (typeof USE_KEYS)[number];

export const emptyWorldbook = (notes = ''): SeriesWorld => ({ ...createDefaultWorldbuildingState(), mapPins: [], notes });

const isText = (value: unknown): value is string => typeof value === 'string';
const array = <T>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);

/** A world book from a stored value. Missing fields get their defaults; the old `world` text of a version 1 series becomes the notes. */
export const readWorldbook = (value: unknown, oldWorldText = ''): SeriesWorld => {
  const base = emptyWorldbook();
  const data = (value && typeof value === 'object' ? value : {}) as Partial<SeriesWorld>;
  const merged: SeriesWorld = {
    ...base, ...data,
    mapRegions: array(data.mapRegions), factions: array(data.factions), environments: array(data.environments), glossary: array(data.glossary),
    mapPins: array<MapPin>(data.mapPins).filter((pin) => pin && isText(pin.id) && Number.isFinite(pin.x) && Number.isFinite(pin.y)),
    notes: isText(data.notes) && data.notes !== '' ? data.notes : oldWorldText,
  };
  return merged;
};

/** Counts of every entry kind, for the tabs and the list page. */
export const worldCounts = (world: SeriesWorld) => ({ regions: world.mapRegions.length, factions: world.factions.length, environments: world.environments.length, glossary: world.glossary.length });
export const worldIsEmpty = (world: SeriesWorld): boolean => !world.notes.trim() && !world.universeName.trim() && USE_KEYS.every((key) => entriesOf(world, key).length === 0);

type Entry = { id: string; name: string; summary: string };
export const entriesOf = (world: SeriesWorld, key: UseKey): Entry[] => {
  if (key === 'regions') return world.mapRegions.map((entry) => ({ id: entry.id, name: entry.name, summary: [entry.summary, entry.terrain, entry.climate].filter(Boolean).join('; ') }));
  if (key === 'factions') return world.factions.map((entry) => ({ id: entry.id, name: entry.name, summary: [entry.archetype, entry.agenda, entry.beliefs].filter(Boolean).join('; ') }));
  if (key === 'environments') return world.environments.map((entry) => ({ id: entry.id, name: entry.name, summary: [entry.description, entry.mood, entry.biome].filter(Boolean).join('; ') }));
  return world.glossary.map((entry) => ({ id: entry.id, name: entry.term, summary: [entry.meaning, entry.visualCue].filter(Boolean).join('; ') }));
};

// ---- map pins ------------------------------------------------------------------------------------------------------------------

const clampPercent = (value: number): number => Math.min(100, Math.max(0, Math.round(value * 10) / 10));
export const newPinId = (): string => `pin-${Date.now().toString(36)}-${Math.random().toString(16).slice(2, 7)}`;
export const addPin = (world: SeriesWorld, pin: Omit<MapPin, 'id'> & { id?: string }): SeriesWorld => ({
  ...world, mapPins: [...world.mapPins.filter((known) => !(known.entryKind === pin.entryKind && known.entryId === pin.entryId)), { ...pin, id: pin.id ?? newPinId(), x: clampPercent(pin.x), y: clampPercent(pin.y) }],
});
export const movePin = (world: SeriesWorld, pinId: string, x: number, y: number): SeriesWorld => ({ ...world, mapPins: world.mapPins.map((pin) => (pin.id === pinId ? { ...pin, x: clampPercent(x), y: clampPercent(y) } : pin)) });
export const removePin = (world: SeriesWorld, pinId: string): SeriesWorld => ({ ...world, mapPins: world.mapPins.filter((pin) => pin.id !== pinId) });
/** Percent of the picture from a click inside a box of this size. */
export const pinFromClick = (box: { left: number; top: number; width: number; height: number }, clientX: number, clientY: number) => ({
  x: clampPercent(((clientX - box.left) / Math.max(1, box.width)) * 100), y: clampPercent(((clientY - box.top) / Math.max(1, box.height)) * 100),
});
/** The size a map picture is scaled to: at most `max` pixels on the long side, never larger than it is. */
export const mapScale = (width: number, height: number, max = 2048): { width: number; height: number; scaled: boolean } => {
  const long = Math.max(width, height);
  if (long <= max || long <= 0) return { width, height, scaled: false };
  const f = max / long;
  return { width: Math.max(1, Math.round(width * f)), height: Math.max(1, Math.round(height * f)), scaled: true };
};

// ---- the season filter ---------------------------------------------------------------------------------------------------------

const seasonIndex = (series: Series, seasonId: string): number => series.seasons.findIndex((season) => season.id === seasonId);
const firstSeasonOf = (series: Series, key: UseKey, id: string): number => {
  const at = series.seasons.findIndex((season) => season.world?.added?.[key]?.includes(id));
  return at;
};
/** Can this season use the entry? An entry listed as "added" in a season exists only from that season on; a hidden one is not offered in the season. */
export const entryVisible = (series: Series, seasonId: string, key: UseKey, id: string): boolean => {
  const at = seasonIndex(series, seasonId);
  if (at < 0) return true;
  if (series.seasons[at].world?.hidden?.[key]?.includes(id)) return false;
  const first = firstSeasonOf(series, key, id);
  return first < 0 || at >= first;
};
export const visibleEntries = (series: Series, seasonId: string): Record<UseKey, Entry[]> => Object.fromEntries(USE_KEYS.map((key) => [key, entriesOf(series.worldbook, key).filter((entry) => entryVisible(series, seasonId, key, entry.id))])) as Record<UseKey, Entry[]>;

const setSeasonWorld = (series: Series, seasonId: string, change: (current: NonNullable<SeriesSeason['world']>) => NonNullable<SeriesSeason['world']>): Series => ({
  ...series, seasons: series.seasons.map((season) => (season.id === seasonId ? { ...season, world: change(season.world ?? { hidden: emptyUses() }) } : season)),
});
const toggle = (list: string[], id: string, on: boolean): string[] => (on ? [...new Set([...list, id])] : list.filter((entry) => entry !== id));
export const setHidden = (series: Series, seasonId: string, key: UseKey, id: string, hidden: boolean): Series =>
  setSeasonWorld(series, seasonId, (world) => ({ ...world, hidden: { ...world.hidden, [key]: toggle(world.hidden[key] ?? [], id, hidden) } }));
export const setAddedFrom = (series: Series, seasonId: string, key: UseKey, id: string): Series => {
  const cleared = { ...series, seasons: series.seasons.map((season) => (season.world?.added?.[key]?.includes(id) ? { ...season, world: { ...season.world!, added: { ...season.world!.added!, [key]: season.world!.added![key].filter((entry) => entry !== id) } } } : season)) };
  return setSeasonWorld(cleared, seasonId, (world) => ({ ...world, added: { ...(world.added ?? emptyUses()), [key]: toggle(world.added?.[key] ?? [], id, true) } }));
};
/** Episodes of a season that use an entry. Hiding such an entry asks first. */
export const episodesUsing = (season: SeriesSeason, key: UseKey, id: string): SeriesEpisode[] => season.episodes.filter((episode) => episode.uses?.[key]?.includes(id));

export const usesCount = (uses: EpisodeUses | undefined): number => (uses ? USE_KEYS.reduce((sum, key) => sum + (uses[key]?.length ?? 0), 0) : 0);
export const setUse = (episode: SeriesEpisode, key: UseKey, id: string, on: boolean): SeriesEpisode => ({ ...episode, uses: { ...emptyUses(), ...(episode.uses ?? {}), [key]: toggle(episode.uses?.[key] ?? [], id, on) } });
/** Drops entries the season does not allow (for example after a filter change). */
export const allowedUses = (series: Series, seasonId: string, uses: EpisodeUses | undefined): EpisodeUses => {
  const out = emptyUses();
  for (const key of USE_KEYS) out[key] = (uses?.[key] ?? []).filter((id) => entryVisible(series, seasonId, key, id));
  return out;
};

/** Entries whose names appear in the script: a free suggestion for "World for this episode". */
export const suggestUses = (series: Series, seasonId: string, script: string): EpisodeUses => {
  const out = emptyUses();
  const visible = visibleEntries(series, seasonId);
  for (const key of USE_KEYS) out[key] = visible[key].filter((entry) => entry.name.trim() && hasName(script, entry.name)).map((entry) => entry.id);
  return out;
};

// ---- what a project receives -----------------------------------------------------------------------------------------------------

export const sliceId = (id: string): string => (id.startsWith('series-') ? id : `series-${id}`);
export const isSliceId = (id: string): boolean => id.startsWith('series-');

/** The world of one episode, in the project's own shape: only the used entries, with stable ids `series-<id>`. */
export const worldSlice = (series: Series, episode: SeriesEpisode): WorldbuildingState => {
  const world = series.worldbook;
  const uses = episode.uses ?? emptyUses();
  const pinOf = (id: string) => world.mapPins.find((pin) => pin.entryKind === 'region' && pin.entryId === id);
  const factionIds = new Set(uses.factions);
  const { mapPins: _pins, notes: _notes, lookPrompt: _look, stages: _stages, mapImageUrl: _image, ...rest } = world;
  return {
    ...rest,
    universeName: world.universeName || series.title,
    history: [world.history, world.notes].filter((part) => part && part.trim()).join('\n\n'),
    lookNotes: [world.lookNotes, world.lookPrompt].filter((part) => part && part.trim()).join('\n'),
    mapRegions: world.mapRegions.filter((entry) => uses.regions.includes(entry.id)).map((entry) => {
      const pin = pinOf(entry.id);
      return { ...entry, id: sliceId(entry.id), ...(pin ? { x: pin.x, y: pin.y } : {}), factionIds: entry.factionIds.filter((id) => factionIds.has(id)).map(sliceId) };
    }),
    factions: world.factions.filter((entry) => factionIds.has(entry.id)).map((entry) => ({ ...entry, id: sliceId(entry.id), baseRegionId: entry.baseRegionId && uses.regions.includes(entry.baseRegionId) ? sliceId(entry.baseRegionId) : undefined })),
    environments: world.environments.filter((entry) => uses.environments.includes(entry.id)).map((entry) => ({ ...entry, id: sliceId(entry.id), linkedRegionId: entry.linkedRegionId && uses.regions.includes(entry.linkedRegionId) ? sliceId(entry.linkedRegionId) : undefined })),
    glossary: world.glossary.filter((entry) => uses.glossary.includes(entry.id)).map((entry) => ({ ...entry, id: sliceId(entry.id) })),
  };
};

/**
 * Brings a changed series entry into a project world without touching what the owner edited there. `kept` is the slice the project received
 * (from the link); an entry of the project that differs from it was edited and stays. New slice entries are added; removed ones stay.
 */
export const mergeSlice = (project: WorldbuildingState, kept: WorldbuildingState | undefined, next: WorldbuildingState): WorldbuildingState => {
  const merge = <T extends { id: string }>(own: T[], was: T[] | undefined, now: T[]): T[] => {
    const result = own.map((entry) => {
      if (!isSliceId(entry.id)) return entry;
      const before = was?.find((item) => item.id === entry.id);
      const after = now.find((item) => item.id === entry.id);
      if (!after) return entry;
      const edited = before ? JSON.stringify(before) !== JSON.stringify(entry) : false;
      return edited ? entry : after;
    });
    return [...result, ...now.filter((entry) => !own.some((item) => item.id === entry.id))];
  };
  return {
    ...project,
    universeName: project.universeName || next.universeName,
    mapRegions: merge(project.mapRegions, kept?.mapRegions, next.mapRegions),
    factions: merge(project.factions, kept?.factions, next.factions),
    environments: merge(project.environments, kept?.environments, next.environments),
    glossary: merge(project.glossary, kept?.glossary, next.glossary),
  };
};

// ---- the prompt text ---------------------------------------------------------------------------------------------------------------

export const DEFAULT_WORLD_LIMIT = 6000;
const cutAtSentence = (text: string, max: number): string => {
  if (text.length <= max) return text;
  const head = text.slice(0, max);
  const at = Math.max(head.lastIndexOf('. '), head.lastIndexOf('; '), head.lastIndexOf('\n'));
  return (at > max * 0.4 ? head.slice(0, at + 1) : head).trim();
};
/** What the text model sees of the world for one episode: the universe in a line and only the used entries. */
export const worldPromptText = (series: Series, episode: SeriesEpisode, limit = DEFAULT_WORLD_LIMIT): { text: string; cut: boolean; cutEntries: number } => {
  const world = series.worldbook;
  const uses = episode.uses ?? emptyUses();
  const head = [world.universeName && `World: ${world.universeName}`, world.genre && `Genre: ${world.genre}`, world.tone && `Tone: ${world.tone}`, world.era && `Era: ${world.era}`, world.coreConflict && `Core conflict: ${world.coreConflict}`, world.rules && `Rules: ${world.rules}`].filter(Boolean).join('. ');
  const label: Record<UseKey, string> = { regions: 'Place', factions: 'Faction', environments: 'Setting', glossary: 'Term' };
  const lines: string[] = [];
  for (const key of USE_KEYS) for (const entry of entriesOf(world, key)) if (uses[key]?.includes(entry.id)) lines.push(`${label[key]} ${entry.name}${entry.summary ? `: ${entry.summary}` : ''}`);
  let used = head.length;
  const kept: string[] = [];
  let cutEntries = 0;
  for (const line of lines.sort((a, b) => a.length - b.length)) {
    if (used + line.length + 1 > limit) { cutEntries += 1; continue; }
    kept.push(line); used += line.length + 1;
  }
  const order = (line: string) => lines.indexOf(line);
  const text = [head, ...kept.sort((a, b) => order(a) - order(b))].filter(Boolean).join('\n');
  return { text: cutAtSentence(text, limit), cut: cutEntries > 0 || text.length > limit, cutEntries };
};

/** A mark of what an episode takes from the world book. Empty for a series without world data, so an old fingerprint stays the same. */
export const worldMark = (series: Series, episode: SeriesEpisode): unknown[] | null => {
  if (!usesCount(episode.uses)) return null;
  const slice = worldSlice(series, episode);
  return [slice.universeName, slice.mapRegions, slice.factions, slice.environments, slice.glossary, series.worldbook.lookPrompt ?? ''];
};
