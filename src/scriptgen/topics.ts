/**
 * The Topics page: types and topics for each niche, a default setup for each niche, and the step that turns a chosen topic into a run.
 * The built-in lists (topicSeed.ts) are copied into the settings the first time they are needed, so every type and topic can be changed.
 */
import { createRun, setRunRules, withBrief, type RunLibrary } from './brief.ts';
import { exampleFamilyOf, type ExampleFamily } from './briefExamples.ts';
import { defaultResearchMode, type ResearchMode } from './research.ts';
import { TOPIC_SEED } from './topicSeed.ts';
import type { Run, ScriptGenSettings } from './types.ts';

/** What a topic can carry beyond its sentence. Every part is optional; a topic without details starts with the niche's setup alone. */
export type TopicDetails = {
  /** Who the film is for; replaces the niche's audience. */
  audience?: string;
  /** short (a 60 second film), standard (the niche's length), long (20 minutes) or custom (your own seconds, in `lengthSeconds`). */
  length?: LengthPreset;
  /** More than one: the topic is a series, and starting it makes one run for each episode. */
  episodes?: number;
  /** How many main characters the film has. When `characters` is filled in, the count is the length of that list. */
  cast?: number;
  /** The main characters, one line each (a name and a short role). The AI proposes them from the topic; you can change them. */
  characters?: string[];
  /** The length in seconds when `length` is custom. */
  lengthSeconds?: number;
  /** The lesson or takeaway; it becomes the promise of the brief. */
  moral?: string;
  mustInclude?: string;
  mustAvoid?: string;
  /** Where the topic came from: an idea (the model), a trending topic or an upcoming one (found in a web search). */
  kind?: 'idea' | 'trending' | 'upcoming';
  /** The page a trending or upcoming topic was found on. */
  source?: string;
  /** Why it is timely (a trending or upcoming topic). */
  note?: string;
  /** When you added the topic (an ISO date and time). A topic that came with the app has none. */
  addedAt?: string;
};

export type LengthPreset = 'short' | 'standard' | 'long' | 'custom';
export const LENGTH_PRESETS: Array<{ id: LengthPreset; label: string }> = [
  { id: 'short', label: 'Short (60 seconds)' },
  { id: 'standard', label: "Standard (the niche's length)" },
  { id: 'long', label: 'Long (20 minutes)' },
  { id: 'custom', label: 'Custom (your own seconds)' },
];
export const MIN_CUSTOM_SECONDS = 10;
export const MAX_CUSTOM_SECONDS = 3600;
export const MAX_EPISODES = 12;

export type TopicType = { id: string; niche: string; name: string; topics: string[]; /** Details by topic sentence. Older saves have none. */ details?: Record<string, TopicDetails> };

/** The film choices a niche starts with (the Setup of the Topics page). Brief keys are text, as in the brief. */
export type NicheSetup = {
  lengthSeconds: string;
  secondsPerShot: string;
  productionFormat: string;
  aspectRatio: string;
  onScreenText: string;
  narratorSetup: string;
  narratorVoice: string;
  tone: string;
  audience: string;
  researchMode: ResearchMode;
};

export const SETUP_BRIEF_FIELDS: Array<keyof Omit<NicheSetup, 'researchMode'>> = ['lengthSeconds', 'secondsPerShot', 'productionFormat', 'aspectRatio', 'onScreenText', 'narratorSetup', 'narratorVoice', 'tone', 'audience'];

// ---- types and topics ---------------------------------------------------------------------------------------------------------

const idOf = (niche: string, name: string): string => `${niche}:${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')}`;

export const seedTopicTypes = (): TopicType[] =>
  Object.entries(TOPIC_SEED).flatMap(([niche, types]) => types.map(([name, topics]) => ({ id: idOf(niche, name), niche, name, topics: [...topics] })));

/** Goes up when the built-in list gains types (2: about thirty types a niche). A saved list below it gets the new types added once. */
export const TOPIC_SEED_VERSION = 2;

/** The saved list plus every built-in type it does not have yet (same niche and name). Nothing the person wrote or edited is changed. */
export const addNewBuiltIns = (list: TopicType[]): TopicType[] => {
  const have = new Set(list.map((type) => `${type.niche.toLowerCase()}|${type.name.toLowerCase()}`));
  const ids = new Set(list.map((type) => type.id));
  const fresh = seedTopicTypes().filter((type) => !have.has(`${type.niche.toLowerCase()}|${type.name.toLowerCase()}`) && !ids.has(type.id));
  return fresh.length ? [...list, ...fresh] : list;
};

/** The saved list, or the built-in one when nothing has been saved. */
export const topicTypesOf = (settings: Pick<ScriptGenSettings, 'topicTypes'>): TopicType[] => settings.topicTypes ?? seedTopicTypes();

export const typesForNiche = (list: TopicType[], niche: string): TopicType[] => list.filter((type) => type.niche.toLowerCase() === niche.toLowerCase());

export type TopicRow = { niche: string; typeId: string; type: string; topic: string; details: TopicDetails };

/** The topics of one niche (or of every niche), narrowed by type and by the words typed in the search box. */
export const findTopics = (list: TopicType[], filter: { niche?: string; typeId?: string; query?: string }): TopicRow[] => {
  const words = (filter.query ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  const rows: TopicRow[] = [];
  for (const type of list) {
    if (filter.niche && filter.niche !== 'all' && type.niche.toLowerCase() !== filter.niche.toLowerCase()) continue;
    if (filter.typeId && filter.typeId !== 'all' && type.id !== filter.typeId) continue;
    for (const topic of type.topics) {
      const hay = `${topic} ${type.name} ${type.niche}`.toLowerCase();
      if (words.every((word) => hay.includes(word))) rows.push({ niche: type.niche, typeId: type.id, type: type.name, topic, details: type.details?.[topic] ?? {} });
    }
  }
  return rows;
};

const uniqueId = (list: TopicType[], niche: string, name: string): string => {
  const base = idOf(niche, name);
  let id = base;
  for (let n = 2; list.some((type) => type.id === id); n += 1) id = `${base}-${n}`;
  return id;
};

export const addType = (list: TopicType[], niche: string, name: string): TopicType[] => {
  const clean = name.trim();
  if (!clean || list.some((type) => type.niche === niche && type.name.toLowerCase() === clean.toLowerCase())) return list;
  return [...list, { id: uniqueId(list, niche, clean), niche, name: clean, topics: [] }];
};
export const renameType = (list: TopicType[], typeId: string, name: string): TopicType[] => {
  const clean = name.trim();
  return clean ? list.map((type) => (type.id === typeId ? { ...type, name: clean } : type)) : list;
};
export const removeType = (list: TopicType[], typeId: string): TopicType[] => list.filter((type) => type.id !== typeId);
/** Details with nothing in them are not kept. */
const cleanDetails = (details: TopicDetails | undefined): TopicDetails | undefined => {
  if (!details) return undefined;
  const out: TopicDetails = {};
  for (const key of ['audience', 'moral', 'mustInclude', 'mustAvoid', 'source', 'note'] as const) { const value = (details[key] ?? '').trim(); if (value) out[key] = value; }
  if (details.length === 'custom') {
    const seconds = Math.round(Number(details.lengthSeconds));
    if (seconds >= MIN_CUSTOM_SECONDS) { out.length = 'custom'; out.lengthSeconds = Math.min(MAX_CUSTOM_SECONDS, seconds); }
  } else if (details.length && details.length !== 'standard') out.length = details.length;
  const characters = (details.characters ?? []).map((line) => line.replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 12);
  if (characters.length) out.characters = characters;
  if (details.episodes && details.episodes > 1) out.episodes = Math.min(MAX_EPISODES, Math.floor(details.episodes));
  if (details.cast && details.cast > 0) out.cast = Math.min(12, Math.floor(details.cast));
  if (details.kind && details.kind !== 'idea') out.kind = details.kind;
  if (details.addedAt && !Number.isNaN(Date.parse(details.addedAt))) out.addedAt = details.addedAt;
  return Object.keys(out).length ? out : undefined;
};
const withDetails = (type: TopicType, topic: string, details: TopicDetails | undefined): TopicType => {
  const rest = { ...(type.details ?? {}) };
  const clean = cleanDetails(details);
  if (clean) rest[topic] = clean; else delete rest[topic];
  return { ...type, details: Object.keys(rest).length ? rest : undefined };
};
/** Adds a topic and notes the day it was added, so the table can show what is new. */
export const addTopic = (list: TopicType[], typeId: string, topic: string, details?: TopicDetails, now: Date = new Date()): TopicType[] => {
  const clean = topic.trim();
  const stamped: TopicDetails = { ...(details ?? {}), addedAt: details?.addedAt ?? now.toISOString() };
  return clean ? list.map((type) => (type.id === typeId && !type.topics.includes(clean) ? withDetails({ ...type, topics: [...type.topics, clean] }, clean, stamped) : type)) : list;
};

/** The date the built-in topics came with the app (the release that gave the list its types). Topics you added carry their own date and time. */
export const BUILT_IN_ADDED_AT = '2026-12-22T00:00:00.000Z';

/** The date and time a topic was added, as text for the table; a topic that came with the app has none (use builtInLabel). */
export const addedLabel = (addedAt: string | undefined, locale?: string): string => {
  const time = addedAt ? Date.parse(addedAt) : NaN;
  return Number.isNaN(time) ? '' : new Date(time).toLocaleString(locale, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
};
/** The date a built-in topic came with the app (a date only: the time of day is not known). */
export const builtInLabel = (locale?: string): string => new Date(BUILT_IN_ADDED_AT).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
/** The moment a topic counts as added, for sorting: its own, or the built-in date. */
export const addedAtOf = (details: TopicDetails | undefined): string => (details?.addedAt && !Number.isNaN(Date.parse(details.addedAt)) ? details.addedAt : BUILT_IN_ADDED_AT);
export const editTopic = (list: TopicType[], typeId: string, from: string, to: string): TopicType[] => {
  const clean = to.trim();
  return clean ? list.map((type) => {
    if (type.id !== typeId) return type;
    const kept = type.details?.[from];
    const next = { ...type, topics: type.topics.map((topic) => (topic === from ? clean : topic)) };
    return clean === from ? next : withDetails(withDetails(next, from, undefined), clean, kept);
  }) : list;
};
export const removeTopic = (list: TopicType[], typeId: string, topic: string): TopicType[] =>
  list.map((type) => (type.id === typeId ? withDetails({ ...type, topics: type.topics.filter((entry) => entry !== topic) }, topic, undefined) : type));
export const setTopicDetails = (list: TopicType[], typeId: string, topic: string, details: TopicDetails): TopicType[] =>
  list.map((type) => (type.id === typeId && type.topics.includes(topic) ? withDetails(type, topic, details) : type));
export const detailsOf = (list: TopicType[], typeId: string, topic: string): TopicDetails => list.find((type) => type.id === typeId)?.details?.[topic] ?? {};
/** Brings one niche back to the built-in types and topics. */
export const resetNicheTopics = (list: TopicType[], niche: string): TopicType[] => [...list.filter((type) => type.niche.toLowerCase() !== niche.toLowerCase()), ...seedTopicTypes().filter((type) => type.niche.toLowerCase() === niche.toLowerCase())];

// ---- the default setup of a niche ---------------------------------------------------------------------------------------------

const FAMILY_SETUP: Record<ExampleFamily, Omit<NicheSetup, 'researchMode'>> = {
  kids: { lengthSeconds: '180', secondsPerShot: '8', productionFormat: 'animated-series', aspectRatio: '16:9', onScreenText: 'none', narratorSetup: 'narrator plus speaking characters', narratorVoice: 'woman', tone: 'warm, playful, gentle', audience: 'Children 4 to 8 and the grown-ups who watch with them.' },
  dark: { lengthSeconds: '300', secondsPerShot: '8', productionFormat: 'short', aspectRatio: '16:9', onScreenText: 'none', narratorSetup: 'one narrator', narratorVoice: 'man', tone: 'tense, eerie, restrained', audience: 'Adults and older teens who enjoy slow-building suspense.' },
  light: { lengthSeconds: '240', secondsPerShot: '8', productionFormat: 'short', aspectRatio: '16:9', onScreenText: 'none', narratorSetup: 'narrator plus speaking characters', narratorVoice: 'woman', tone: 'funny, warm, quick', audience: 'Families and young adults who like light, feel-good stories.' },
  music: { lengthSeconds: '180', secondsPerShot: '6', productionFormat: 'music-video', aspectRatio: '16:9', onScreenText: 'none', narratorSetup: 'characters only', narratorVoice: 'woman', tone: 'moody, energetic, stylish', audience: 'Fans of the song and of short music films, 16 to 35.' },
  calm: { lengthSeconds: '600', secondsPerShot: '8', productionFormat: 'explainer', aspectRatio: '16:9', onScreenText: 'none', narratorSetup: 'one narrator', narratorVoice: 'woman', tone: 'calm, kind, steady', audience: 'Adults of any age who want a quiet, clear guide. No experience needed.' },
  factual: { lengthSeconds: '600', secondsPerShot: '8', productionFormat: 'explainer', aspectRatio: '16:9', onScreenText: 'key terms', narratorSetup: 'one narrator', narratorVoice: 'man', tone: 'clear, curious, steady', audience: 'Curious adults who know little about the subject.' },
};

/** A niche that differs from its family: the format, and the research it starts with. */
const NICHE_TWEAKS: Record<string, Partial<NicheSetup>> = {
  history_archaeology: { productionFormat: 'documentary' },
  nature_earth_environment: { productionFormat: 'documentary' },
  security_crime: { productionFormat: 'documentary' },
  travel_geography: { productionFormat: 'travel' },
  sanatan: { productionFormat: 'devotional', narratorVoice: 'man' },
  meditation: { productionFormat: 'short', researchMode: 'light', lengthSeconds: '600' },
  ayurveda: { researchMode: 'full' },
  pets: { tone: 'friendly, practical, warm', audience: 'Pet owners and families thinking of a pet.' },
  sports_games: { tone: 'energetic, encouraging, clear' },
  education_careers: { tone: 'encouraging, clear, practical', audience: 'Students and young professionals.' },
  film_media: { productionFormat: 'explainer' },
};

export const defaultNicheSetup = (niche: string): NicheSetup => {
  const key = niche.trim().toLowerCase();
  return { ...FAMILY_SETUP[exampleFamilyOf(niche)], researchMode: defaultResearchMode(niche), ...(NICHE_TWEAKS[key] ?? {}) };
};

/** The setup saved for a niche, filled in from the built-in one for anything the save does not have. */
export const nicheSetupOf = (settings: Pick<ScriptGenSettings, 'nicheSetups'>, niche: string): NicheSetup => ({ ...defaultNicheSetup(niche), ...(settings.nicheSetups?.[niche] ?? {}) });

// ---- which topics have a film ---------------------------------------------------------------------------------------------------

export type TopicState = 'unused' | 'progress' | 'done';

/** The runs started from a topic (a series has one run for each episode). */
export const runsOfTopic = (topic: string, runs: Run[]): Run[] => runs.filter((run) => (run.topicText ?? '') === topic);

/** Unused: no film yet. In progress: a film is started. Done: every episode's package is imported into a project. */
export const topicState = (topic: string, details: TopicDetails | undefined, runs: Run[]): { state: TopicState; runs: Run[] } => {
  const mine = runsOfTopic(topic, runs);
  if (!mine.length) return { state: 'unused', runs: mine };
  const needed = Math.max(1, details?.episodes ?? 1);
  return { state: mine.filter((run) => run.projectImport).length >= needed ? 'done' : 'progress', runs: mine };
};

export const LOW_TOPICS = 3;
export const unusedCount = (type: TopicType, runs: Run[]): number => type.topics.filter((topic) => topicState(topic, type.details?.[topic], runs).state === 'unused').length;
export const isRunningLow = (type: TopicType, runs: Run[]): boolean => unusedCount(type, runs) < LOW_TOPICS;

// ---- starting a run from a topic ----------------------------------------------------------------------------------------------

export type StartOptions = {
  /** follow: the niche's own rules. skip: the film follows no niche rules. */
  rules: 'follow' | 'skip';
  researchMode: ResearchMode;
  approvalMode: Run['approvalMode'];
};

const LENGTH_SECONDS: Record<'short' | 'long', string> = { short: '60', long: '1200' };

/** The words that go into the brief's must-include box: the cast, the topic's own list and, for a series, the episode. */
const mustIncludeFor = (details: TopicDetails, episode: { n: number; of: number } | null): string => [
  details.characters?.length
    ? `${details.characters.length} main character${details.characters.length === 1 ? '' : 's'}: ${details.characters.join('; ')}.`
    : details.cast ? `${details.cast} main character${details.cast === 1 ? '' : 's'}.` : '',
  (details.mustInclude ?? '').trim(),
  episode ? `Episode ${episode.n} of ${episode.of} of a series: the episodes share their characters, and each ends with a hook for the next${episode.n === episode.of ? ' (the last one ends the story)' : ''}.` : '',
].filter(Boolean).join(' ');

/** A new run for the chosen topic with the niche's setup in its brief: the brief is open for review, and a run set to Run all goes on from there. */
export const runFromTopic = (
  topic: string, typeName: string, niche: string, setup: NicheSetup, options: StartOptions, library: RunLibrary, now: Date = new Date(),
  details: TopicDetails = {}, episode: { n: number; of: number } | null = null,
): Run => {
  const title = episode ? `${topic} (Episode ${episode.n} of ${episode.of})` : topic;
  let run = createRun(title, niche, options.approvalMode, library, now);
  const brief = { ...run.brief };
  const defaulted = new Set(run.defaulted);
  for (const key of SETUP_BRIEF_FIELDS) {
    if (setup[key] === undefined || setup[key] === '') continue;
    brief[key] = setup[key];
    defaulted.add(key);
  }
  // What the topic itself asks for replaces the niche's choice, and is no longer a default.
  const own = (key: string, value: string) => { brief[key] = value; defaulted.delete(key); };
  if (details.audience?.trim()) own('audience', details.audience.trim());
  if (details.length === 'custom' && details.lengthSeconds) own('lengthSeconds', String(details.lengthSeconds));
  else if (details.length === 'short' || details.length === 'long') own('lengthSeconds', LENGTH_SECONDS[details.length]);
  if (details.moral?.trim()) own('promise', `Viewers take away this lesson: ${details.moral.trim()}`);
  const include = mustIncludeFor(details, episode);
  if (include) own('mustInclude', include);
  if (details.mustAvoid?.trim()) own('mustAvoid', details.mustAvoid.trim());
  run = withBrief(run, { brief, defaulted: [...defaulted] }, library, now.toISOString());
  run = { ...run, researchMode: options.researchMode, topicText: topic, ...(typeName ? { topicType: typeName } : {}) };
  if (options.rules === 'skip') run = setRunRules(run, { mode: 'none', off: {}, added: {} }, library, now.toISOString());
  return run;
};

/** One run, or one for each episode of a series (the first is the one to open). */
export const runsFromTopic = (
  topic: string, typeName: string, niche: string, setup: NicheSetup, options: StartOptions, library: RunLibrary, details: TopicDetails = {}, now: Date = new Date(),
): Run[] => {
  const count = Math.max(1, Math.min(MAX_EPISODES, details.episodes ?? 1));
  if (count === 1) return [runFromTopic(topic, typeName, niche, setup, options, library, now, details, null)];
  // Each run gets its own time, so the ids differ and the list keeps the episodes in order.
  return Array.from({ length: count }, (_, index) => runFromTopic(topic, typeName, niche, setup, options, library, new Date(now.getTime() + (count - index) * 1000), details, { n: index + 1, of: count }));
};

// ---- ideas from the model -----------------------------------------------------------------------------------------------------

export type AskStructured = (prompt: string, schema: Record<string, unknown>) => Promise<string>;

export const IDEAS_COUNT = 8;

export const ideasPrompt = (nicheName: string, typeName: string, existing: string[], channelText = ''): string => [
  `Suggest ${IDEAS_COUNT} new film topics for the niche "${nicheName}", type "${typeName}".`,
  channelText,
  'Each topic is one sentence a person could start a film from: specific, original, and not a title of an existing film or book.',
  existing.length ? `Do not repeat these:\n${existing.slice(0, 20).map((topic) => `- ${topic}`).join('\n')}` : '',
  'Answer with JSON: {"topics": ["...", "..."]}.',
].filter(Boolean).join('\n');

/** Reads the model's answer: the topics it gave, without repeats of what is already there. Throws a readable message when there is nothing to use. */
export const readIdeas = (answer: string, existing: string[]): string[] => {
  let raw: unknown;
  try { raw = JSON.parse(answer.replace(/^```(?:json)?\s*|\s*```$/g, '')); } catch { throw new Error('The model did not answer with topics. Try again.'); }
  const list = Array.isArray((raw as { topics?: unknown })?.topics) ? ((raw as { topics: unknown[] }).topics) : [];
  const seen = new Set(existing.map((topic) => topic.toLowerCase()));
  const topics: string[] = [];
  for (const item of list) {
    const text = typeof item === 'string' ? item.replace(/\s+/g, ' ').trim().slice(0, 200) : '';
    if (!text || seen.has(text.toLowerCase())) continue;
    seen.add(text.toLowerCase());
    topics.push(text);
  }
  if (!topics.length) throw new Error('The model gave no new topics. Try again.');
  return topics.slice(0, IDEAS_COUNT);
};

export const askForIdeas = async (ask: AskStructured, nicheName: string, typeName: string, existing: string[], /** What the topics are for, when a channel is chosen (channelForIdeas). */ channelText = ''): Promise<string[]> => {
  const schema = { type: 'OBJECT', properties: { topics: { type: 'ARRAY', items: { type: 'STRING' } } }, required: ['topics'] };
  return readIdeas(await ask(ideasPrompt(nicheName, typeName, existing, channelText), schema), existing);
};

// ---- trending and upcoming topics, from a web search ----------------------------------------------------------------------------

export type SearchHit = { url: string; title: string; snippet?: string; /** The trend source it came from (GDELT, Reddit ...). */ from?: string };
/** Searches the trend sources the owner switched on (Settings, Trend sources) and returns the merged pages. */
export type SearchFn = (query: string, kind: 'trending' | 'upcoming') => Promise<{ ok: boolean; hits: SearchHit[]; error?: string }>;
export type FoundTopic = { topic: string; source: string; note: string };

/** The words to search for: the type and the niche as plain words. Each source adds its own way of asking for what is rising or coming up. */
export const searchQueryFor = (nicheName: string, typeName: string): string => `${typeName} ${nicheName}`.replace(/[&"|()]/g, ' ').replace(/\s+/g, ' ').trim();

export const foundPrompt = (nicheName: string, typeName: string, kind: 'trending' | 'upcoming', hits: SearchHit[], existing: string[], now: Date = new Date()): string => [
  `Today is ${now.toISOString().slice(0, 10)}. Suggest up to ${IDEAS_COUNT} film topics for the niche "${nicheName}", type "${typeName}", based ONLY on these web search results about ${kind === 'trending' ? 'what is trending now' : 'what is coming up soon'}.`,
  hits.map((hit, index) => `${index + 1}. ${hit.title}${hit.snippet ? ` - ${hit.snippet.slice(0, 220)}` : ''} (${hit.from ? `${hit.from}, ` : ''}${hit.url})`).join('\n'),
  'Each topic is one sentence a film can start from. For every topic give sourceNumber (the number of the result it is based on) and note (one short line on why it is timely).',
  kind === 'upcoming' ? 'Name a date or season only when the result says it. Do not invent dates.' : '',
  existing.length ? `Do not repeat these:\n${existing.slice(0, 20).map((topic) => `- ${topic}`).join('\n')}` : '',
  'Answer with JSON: {"topics": [{"topic": "...", "sourceNumber": 1, "note": "..."}]}.',
].filter(Boolean).join('\n');

/** Reads the answer. A topic that does not name one of the results it came from is left out: a trending topic must come from a page you can open. */
export const readFound = (answer: string, hits: SearchHit[], existing: string[]): FoundTopic[] => {
  let raw: unknown;
  try { raw = JSON.parse(answer.replace(/^```(?:json)?\s*|\s*```$/g, '')); } catch { throw new Error('The model did not answer with topics. Try again.'); }
  const list = Array.isArray((raw as { topics?: unknown })?.topics) ? ((raw as { topics: unknown[] }).topics) : [];
  const seen = new Set(existing.map((topic) => topic.toLowerCase()));
  const found: FoundTopic[] = [];
  for (const item of list) {
    const entry = item as { topic?: unknown; sourceNumber?: unknown; note?: unknown };
    const topic = typeof entry?.topic === 'string' ? entry.topic.replace(/\s+/g, ' ').trim().slice(0, 200) : '';
    const hit = typeof entry?.sourceNumber === 'number' ? hits[entry.sourceNumber - 1] : undefined;
    if (!topic || !hit || seen.has(topic.toLowerCase())) continue;
    seen.add(topic.toLowerCase());
    found.push({ topic, source: hit.url, note: typeof entry.note === 'string' ? entry.note.replace(/\s+/g, ' ').trim().slice(0, 160) : '' });
  }
  if (!found.length) throw new Error('The results gave no new topics that point to a page. Try again later or search another type.');
  return found.slice(0, IDEAS_COUNT);
};

/** Searches the web for what is trending or coming up in a type, and has the model turn the results into topics that cite them. */
export const askForFound = async (ask: AskStructured, search: SearchFn, nicheName: string, typeName: string, kind: 'trending' | 'upcoming', existing: string[], now: Date = new Date()): Promise<FoundTopic[]> => {
  const result = await search(searchQueryFor(nicheName, typeName), kind);
  if (!result.ok) throw new Error(result.error || 'The search did not work.');
  const hits = result.hits.filter((hit) => hit.url && hit.title).slice(0, 10);
  if (!hits.length) throw new Error('The search found nothing. Try another type.');
  const schema = { type: 'OBJECT', properties: { topics: { type: 'ARRAY', items: { type: 'OBJECT', properties: { topic: { type: 'STRING' }, sourceNumber: { type: 'NUMBER' }, note: { type: 'STRING' } }, required: ['topic', 'sourceNumber'] } } }, required: ['topics'] };
  return readFound(await ask(foundPrompt(nicheName, typeName, kind, hits, existing, now), schema), hits, existing);
};

// ---- the details of one topic, proposed by the model --------------------------------------------------------------------------

export type ProposedDetails = { characters: string[]; moral: string; mustInclude: string; mustAvoid: string; episodes: number };

export const detailsPrompt = (nicheName: string, typeName: string, topic: string, setup: NicheSetup): string => [
  `A film starts from this topic. Niche: "${nicheName}". Type: "${typeName}". Topic: "${topic}".`,
  `The film is about ${Math.round(Number(setup.lengthSeconds) / 60 * 10) / 10 || 'a few'} minutes long, tone: ${setup.tone}. Audience: ${setup.audience}`,
  'Propose the details the person would otherwise have to write:',
  '- characters: the main characters the story needs, as short lines "Name, role" (none for an explainer or documentary that has only a narrator; at most 5).',
  '- moral: the lesson or takeaway in one sentence.',
  '- mustInclude: one or two things the film must show or say, as plain words.',
  '- mustAvoid: one or two things to keep out.',
  `- episodes: 1 for a single film. More than 1 (up to ${MAX_EPISODES}) only when the topic is clearly a series.`,
  'Answer with JSON: {"characters": ["..."], "moral": "...", "mustInclude": "...", "mustAvoid": "...", "episodes": 1}.',
].join('\n');

/** Reads the model's answer. Anything missing is left empty; nothing here throws except an answer that is not JSON. */
export const readDetails = (answer: string): ProposedDetails => {
  let raw: unknown;
  try { raw = JSON.parse(answer.replace(/^```(?:json)?\s*|\s*```$/g, '')); } catch { throw new Error('The model did not answer with details. Try again.'); }
  const o = (raw ?? {}) as Record<string, unknown>;
  const text = (value: unknown, max: number): string => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '');
  const characters = (Array.isArray(o.characters) ? o.characters : []).map((line) => text(line, 120)).filter(Boolean).slice(0, 12);
  const episodes = Math.max(1, Math.min(MAX_EPISODES, Math.floor(Number(o.episodes)) || 1));
  return { characters, moral: text(o.moral, 200), mustInclude: text(o.mustInclude, 300), mustAvoid: text(o.mustAvoid, 300), episodes };
};

export const askForDetails = async (ask: AskStructured, nicheName: string, typeName: string, topic: string, setup: NicheSetup): Promise<ProposedDetails> => {
  const schema = { type: 'OBJECT', properties: { characters: { type: 'ARRAY', items: { type: 'STRING' } }, moral: { type: 'STRING' }, mustInclude: { type: 'STRING' }, mustAvoid: { type: 'STRING' }, episodes: { type: 'NUMBER' } }, required: ['characters', 'moral'] };
  return readDetails(await ask(detailsPrompt(nicheName, typeName, topic, setup), schema));
};
