/**
 * Agent tools for the series universe (plan 108): world book, setup, story so far and parts. They are added to the `series` module of
 * seriesTools.ts, so the MCP page lists them from the app and no list is written by hand anywhere else.
 */
import { createWorldbuildingEnvironment, createWorldbuildingFaction, createWorldbuildingGlossaryEntry, createWorldbuildingRegion } from '../../data/worldbuildingTypes.ts';
import { changeEpisode, findEpisode, newId } from '../../series/series.ts';
import type { SeriesStore } from '../../series/store.ts';
import type { EpisodeAfter, Series, SeriesEpisode, SeriesSetup, StateFact, StateFactKind } from '../../series/types.ts';
import { SCRIPT_MODES, SETUP_KEYS, type ScriptMode } from '../../series/typesExtra.ts';
import { str, type JsonSchema, type StudioTool } from '../toolModules.ts';

export type UniverseHost = { store: SeriesStore; changed: () => void };
const ID = { type: 'string', description: 'The seriesId of series_list.' } as const;
const EPISODE = { type: 'string', description: 'The episodeId of series_get.' } as const;
const FACT_KINDS: readonly StateFactKind[] = ['status', 'injury', 'location', 'relationship', 'secret', 'object', 'world', 'cliffhanger'];
const ENTRY_KINDS = ['region', 'faction', 'environment', 'glossary'] as const;
type EntryKind = (typeof ENTRY_KINDS)[number];

const oneOf = <T extends string>(value: unknown, allowed: readonly T[], key: string): T => {
  if (allowed.includes(value as T)) return value as T;
  throw new Error(`Parameter "${key}" must be one of: ${allowed.join(', ')}.`);
};
const load = async (host: UniverseHost, args: Record<string, unknown>): Promise<Series> => {
  const id = str(args, 'seriesId');
  const series = await host.store.get(id);
  if (!series) throw new Error(`There is no series "${id}". Use series_list.`);
  return series;
};
const episodeOf = (series: Series, args: Record<string, unknown>): SeriesEpisode => {
  const id = str(args, 'episodeId');
  const found = findEpisode(series, id);
  if (!found) throw new Error(`There is no episode "${id}" in this series. Use series_get.`);
  return found.episode;
};
const commit = async (host: UniverseHost, series: Series, work: (series: Series) => Series): Promise<Series> => {
  const saved = await host.store.update(series.id, work);
  host.changed();
  return saved;
};

/** The world book as an agent reads it: the map picture is a flag, stages are summaries. */
const worldView = (series: Series) => {
  const world = series.worldbook;
  return {
    universeName: world.universeName, genre: world.genre, tone: world.tone, era: world.era, notes: world.notes, lookPrompt: world.lookPrompt ?? '',
    hasMapPicture: Boolean(world.mapImageUrl), pins: world.mapPins,
    regions: world.mapRegions.map((entry) => ({ id: entry.id, name: entry.name, summary: entry.summary, terrain: entry.terrain, climate: entry.climate })),
    factions: world.factions.map((entry) => ({ id: entry.id, name: entry.name, summary: entry.agenda, archetype: entry.archetype, leader: entry.leader })),
    environments: world.environments.map((entry) => ({ id: entry.id, name: entry.name, summary: entry.description, mood: entry.mood })),
    glossary: world.glossary.map((entry) => ({ id: entry.id, name: entry.term, summary: entry.meaning })),
    stages: Object.entries(world.stages ?? {}).map(([entryId, stage]) => ({ entryId, bytes: stage.bytes ?? null, models: stage.models.length, scores: stage.scores.map((score) => score.name), updatedAt: stage.updatedAt })),
  };
};

const SETUP_TYPES: Record<(typeof SETUP_KEYS)[number], 'string' | 'number' | 'boolean'> = {
  language: 'string', episodeMinutes: 'number', format: 'string', filmLook: 'string', imageModel: 'string', imageResolution: 'string', videoModel: 'string', videoResolution: 'string', clipSeconds: 'string',
  frameChaining: 'boolean', voiceMode: 'string', narrator: 'string', oneVoicePerCharacter: 'boolean', music: 'string', quality: 'string', exportTarget: 'string', contextMemory: 'boolean',
  autoFixContinuity: 'boolean', limitSpending: 'boolean', amountPerEpisode: 'number', autonomous: 'boolean', pauseRule: 'string',
};
const PAUSE_RULES = ['never', 'each-step', 'before-spending'] as const;

const readFacts = (value: unknown): StateFact[] => {
  if (!Array.isArray(value)) throw new Error('Parameter "facts" must be a list.');
  return value.map((raw, at) => {
    const item = (raw ?? {}) as Record<string, unknown>;
    const label = typeof item.subject === 'string' ? item.subject.trim() : '';
    const text = typeof item.text === 'string' ? item.text.trim() : '';
    if (!label || !text) throw new Error(`Fact ${at + 1} needs a "subject" (a name) and a "text".`);
    return {
      id: newId('fact'), subject: { label, ...(typeof item.castId === 'string' && item.castId ? { castId: item.castId } : {}), ...(typeof item.entryId === 'string' && item.entryId ? { entryId: item.entryId } : {}) },
      kind: oneOf(item.kind ?? 'status', FACT_KINDS, 'facts.kind'), text, ...(item.ends === true ? { ends: true } : {}),
      ...(typeof item.quote === 'string' && item.quote.trim() ? { quote: item.quote.trim() } : {}), ...(typeof item.storyTime === 'string' && item.storyTime.trim() ? { storyTime: item.storyTime.trim() } : {}),
      verified: 'unchecked' as const,
    };
  });
};

export const makeUniverseTools = (host: () => Promise<UniverseHost>): StudioTool[] => [
  { name: 'series_world_get', description: 'Read the world book of a series: universe, notes, map pins, places, factions, environments, glossary and which places have a 3D stage. The map picture is not returned, only whether there is one.',
    parameters: { type: 'object', properties: { seriesId: ID }, required: ['seriesId'] },
    handler: async (args) => worldView(await load(await host(), args)) },
  { name: 'series_world_save', description: 'Change the world book: the notes, the universe name, the art direction words, or add / change / remove one entry (place, faction, environment, glossary term). An entry is found by entryId, or by name when entryId is left out; a new name adds one.', writes: true,
    parameters: { type: 'object', properties: { seriesId: ID, notes: { type: 'string' }, universeName: { type: 'string' }, lookPrompt: { type: 'string', description: 'Words about how the world looks, added to picture prompts.' }, entryKind: { type: 'string', enum: [...ENTRY_KINDS] }, entryId: { type: 'string' }, name: { type: 'string', description: 'The name of the entry (the term for a glossary entry).' }, summary: { type: 'string', description: 'Place: summary. Faction: agenda. Environment: description. Glossary: meaning.' }, remove: { type: 'boolean', description: 'Remove the entry. Needs entryId.' } }, required: ['seriesId'] },
    handler: async (args) => {
      const h = await host();
      const series = await load(h, args);
      const text = (key: string) => (typeof args[key] === 'string' ? (args[key] as string) : undefined);
      const kind = args.entryKind === undefined ? null : oneOf<EntryKind>(args.entryKind, ENTRY_KINDS, 'entryKind');
      if (args.remove === true && (!kind || !args.entryId)) throw new Error('To remove an entry give entryKind and entryId.');
      if (kind && args.remove !== true && !str(args, 'name', args.entryId ? '-' : '')) throw new Error('Give the name of the entry.');
      const saved = await commit(h, series, (entry) => {
        let world = { ...entry.worldbook };
        if (text('notes') !== undefined) world.notes = text('notes')!;
        if (text('universeName') !== undefined) world.universeName = text('universeName')!;
        if (text('lookPrompt') !== undefined) world.lookPrompt = text('lookPrompt')!;
        if (kind) {
          const key = ({ region: 'mapRegions', faction: 'factions', environment: 'environments', glossary: 'glossary' } as const)[kind];
          const nameKey = kind === 'glossary' ? 'term' : 'name';
          const list = world[key] as Array<Record<string, string>>;
          const known = list.find((item) => (args.entryId ? item.id === args.entryId : String(item[nameKey]).trim().toLowerCase() === String(args.name ?? '').trim().toLowerCase()));
          if (args.remove === true) { world = { ...world, [key]: list.filter((item) => item.id !== args.entryId), mapPins: world.mapPins.filter((pin) => pin.entryId !== args.entryId), stages: Object.fromEntries(Object.entries(world.stages ?? {}).filter(([id]) => id !== args.entryId)) } as typeof world; return { ...entry, worldbook: world }; }
          if (args.entryId && !known) throw new Error(`There is no ${kind} "${args.entryId}" in this world book. Use series_world_get.`);
          const made = known ?? ({ region: createWorldbuildingRegion, faction: createWorldbuildingFaction, environment: createWorldbuildingEnvironment, glossary: createWorldbuildingGlossaryEntry } as const)[kind]() as unknown as Record<string, string>;
          const summaryKey = ({ region: 'summary', faction: 'agenda', environment: 'description', glossary: 'meaning' } as const)[kind];
          const next = { ...made, ...(text('name') !== undefined ? { [nameKey]: text('name')!.trim() } : {}), ...(text('summary') !== undefined ? { [summaryKey]: text('summary')! } : {}) };
          world = { ...world, [key]: known ? list.map((item) => (item.id === known.id ? next : item)) : [...list, next] } as typeof world;
        }
        return { ...entry, worldbook: world, world: world.notes };
      });
      return worldView(saved);
    } },
  { name: 'series_setup_get', description: 'Read the defaults every episode project of the series starts with (language, minutes, models, voice, spending limit, pause rule) and how episodes are written.',
    parameters: { type: 'object', properties: { seriesId: ID }, required: ['seriesId'] },
    handler: async (args) => { const series = await load(await host(), args); return { setup: series.setup ?? {}, keys: SETUP_KEYS, scriptMode: series.scriptMode, scriptModes: SCRIPT_MODES.map((mode) => ({ id: mode.id, name: mode.name })), budget: series.budget ?? null }; } },
  { name: 'series_setup_save', description: 'Change some defaults of the series setup. Only the keys given change; a key set to null goes back to "follow the app". Unknown keys are refused.', writes: true,
    parameters: { type: 'object', properties: { seriesId: ID, setup: { type: 'object', description: `Keys: ${SETUP_KEYS.join(', ')}. pauseRule is never, each-step or before-spending.` } as JsonSchema, scriptMode: { type: 'string', enum: SCRIPT_MODES.map((mode) => mode.id) } }, required: ['seriesId'] },
    handler: async (args) => {
      const h = await host();
      const series = await load(h, args);
      const given = args.setup === undefined ? {} : (args.setup as Record<string, unknown>);
      if (!given || typeof given !== 'object' || Array.isArray(given)) throw new Error('Parameter "setup" must be an object.');
      const patch: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(given)) {
        if (!(SETUP_KEYS as readonly string[]).includes(key)) throw new Error(`"${key}" is not a setup key. Keys: ${SETUP_KEYS.join(', ')}.`);
        const type = SETUP_TYPES[key as (typeof SETUP_KEYS)[number]];
        if (value !== null && typeof value !== type) throw new Error(`Setup "${key}" must be a ${type}.`);
        if (key === 'pauseRule' && value !== null) oneOf(value, PAUSE_RULES, 'setup.pauseRule');
        if (type === 'number' && value !== null && !(Number(value) >= 0)) throw new Error(`Setup "${key}" must be 0 or more.`);
        patch[key] = value;
      }
      const mode = args.scriptMode === undefined ? undefined : oneOf<ScriptMode>(args.scriptMode, SCRIPT_MODES.map((entry) => entry.id), 'scriptMode');
      const saved = await commit(h, series, (entry) => {
        const setup: Record<string, unknown> = { ...(entry.setup ?? {}) };
        for (const [key, value] of Object.entries(patch)) { if (value === null) delete setup[key]; else setup[key] = value; }
        return { ...entry, setup: setup as SeriesSetup, ...(mode ? { scriptMode: mode } : {}) };
      });
      return { setup: saved.setup ?? {}, scriptMode: saved.scriptMode };
    } },
  { name: 'series_state_get', description: 'Read the story so far: the facts kept after each episode (who is where, who is hurt, what is secret). With episodeId only that episode; without it a short line per episode and the open cliffhangers.',
    parameters: { type: 'object', properties: { seriesId: ID, episodeId: EPISODE }, required: ['seriesId'] },
    handler: async (args) => {
      const series = await load(await host(), args);
      if (args.episodeId) { const episode = episodeOf(series, args); return { episodeId: episode.id, after: episode.after ?? null }; }
      return { episodes: series.seasons.flatMap((season) => season.episodes).map((episode, at) => ({ episodeId: episode.id, number: at + 1, title: episode.title, facts: episode.after?.facts.length ?? 0, checked: episode.after?.checked ?? false, by: episode.after?.by ?? null, cliffhanger: episode.cliffhanger, openSecrets: episode.openSecrets })) };
    } },
  { name: 'series_state_save', description: 'Write the facts that are true after an episode (replaces the facts of that episode). Each fact: subject (a name), kind, text, and optionally ends, quote and storyTime. They are marked as written by an agent and unchecked.', writes: true,
    parameters: { type: 'object', properties: { seriesId: ID, episodeId: EPISODE, facts: { type: 'array', items: { type: 'object', description: `subject, kind (${FACT_KINDS.join(', ')}), text; optional ends, quote, storyTime, castId, entryId.` } as JsonSchema } }, required: ['seriesId', 'episodeId', 'facts'] },
    handler: async (args) => {
      const h = await host();
      const series = await load(h, args);
      const episode = episodeOf(series, args);
      const facts = readFacts(args.facts);
      const after: EpisodeAfter = { at: new Date().toISOString(), by: 'model', facts, endLooks: episode.after?.endLooks ?? [], checked: false };
      await commit(h, series, (entry) => changeEpisode(entry, episode.id, { after }));
      return { episodeId: episode.id, facts: facts.length };
    } },
  { name: 'series_parts_get', description: 'Read the parts (chapters and storylines) of an episode, or of every episode when episodeId is left out.',
    parameters: { type: 'object', properties: { seriesId: ID, episodeId: EPISODE }, required: ['seriesId'] },
    handler: async (args) => {
      const series = await load(await host(), args);
      if (args.episodeId) { const episode = episodeOf(series, args); return { episodeId: episode.id, parts: episode.parts ?? [] }; }
      return { episodes: series.seasons.flatMap((season) => season.episodes).map((episode, at) => ({ episodeId: episode.id, number: at + 1, title: episode.title, parts: episode.parts ?? [] })) };
    } },
];

