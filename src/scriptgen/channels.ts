import { currentCartoonAvoid } from './cartoonDefaults.ts';
/**
 * Channel presets (ADD-13): what stays the same from film to film of one channel (look, voice, characters, music, length, captions, language),
 * kept once and used by every new film. Also the channel's next topics: the topics of its niche and types that it has not used yet.
 * Channels are kept in the Script Generator settings, next to the topics. An empty text means "follow the niche's default setup".
 * Pure functions only, so node's test runner reads them.
 */
import { isNarratorVoice, type NarratorVoice } from '../services/narratorVoice.ts';
import { ASPECT_RATIOS, NARRATOR_VOICES, PRODUCTION_FORMATS, lookLineFor, parseNumber, withBrief, type RunLibrary } from './brief.ts';
import { extrasValue, wantedExtraIds } from './extraIds.ts';
import type { ScriptGenStore } from './store.ts';
import { addTopic, addType, addedAtOf, typesForNiche, type NicheSetup, type TopicRow, type TopicType } from './topics.ts';
import type { Run, RunChannel } from './types.ts';

export type ChannelCharacter = { name: string; /** What they look like and how they behave, in a few words. */ description: string; /** A small reference picture (a data URL, long side at most 640 px). */ picture?: string };

/** The parts of a channel that replace the niche's setup in the brief. */
export type ChannelBriefKey = 'lengthSeconds' | 'secondsPerShot' | 'productionFormat' | 'aspectRatio' | 'onScreenText' | 'narratorSetup' | 'narratorVoice' | 'tone' | 'audience';
export const CHANNEL_BRIEF_KEYS: ChannelBriefKey[] = ['lengthSeconds', 'secondsPerShot', 'productionFormat', 'aspectRatio', 'onScreenText', 'narratorSetup', 'narratorVoice', 'tone', 'audience'];
export const ON_SCREEN_TEXT = ['none', 'key terms', 'full quotes'];
export const NARRATOR_SETUPS = ['one narrator', 'narrator plus speaking characters', 'characters only'];

export type Channel = Record<ChannelBriefKey, string> & {
  id: string;
  name: string;
  /** What the channel is about, in plain words. The text model reads it when it is asked for new topics. */
  about: string;
  /** The niche its topics and rules come from. */
  niche: string;
  /** The topic types it makes films of. Empty: every type of the niche. */
  typeIds: string[];
  /** The narration language as the brief writes it ("Hindi in Devanagari"). */
  language: string;
  /** A style of the Library, or empty when the look is written by hand (or left to each film). */
  styleId: string;
  look: string;
  /** The exact voice that reads every film. Without one only the kind of voice (man, woman, boy, girl) is set. */
  narrator?: NarratorVoice;
  /** The words of the music style, used as the start of the music cues. */
  music: string;
  captionsOn: boolean;
  /** A caption look, or empty for the page's own default. */
  captionStyleId: string;
  characters: ChannelCharacter[];
  mustAvoid: string;
  preferredSources: string;
  /** The YouTube audience setting of its films. */
  madeForKids: boolean;
  /** Ask for the YouTube title, description and tags with every film. */
  youtube: boolean;
  /** Topics that already have a film of this channel. Kept here, so deleting a film does not bring its topic back. */
  usedTopics: string[];
  /** Topics the person does not want for this channel. */
  hiddenTopics: string[];
  createdAt: string;
  updatedAt: string;
};

export const MAX_CHANNEL_CHARACTERS = 8;

// ---- making, reading and changing the list --------------------------------------------------------------------------------------

export const emptyChannel = (id: string, name: string, niche: string, now: string = new Date().toISOString()): Channel => ({
  id, name, about: '', niche, typeIds: [], language: 'English',
  lengthSeconds: '', secondsPerShot: '', productionFormat: '', aspectRatio: '', onScreenText: '', narratorSetup: '', narratorVoice: '', tone: '', audience: '',
  styleId: '', look: '', music: '', captionsOn: true, captionStyleId: '', characters: [], mustAvoid: '', preferredSources: '',
  madeForKids: false, youtube: true, usedTopics: [], hiddenTopics: [], createdAt: now, updatedAt: now,
});

const text = (value: unknown, max = 600): string => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const oneOf = (value: unknown, options: string[]): string => (typeof value === 'string' && options.includes(value) ? value : '');
const texts = (value: unknown): string[] => (Array.isArray(value) ? [...new Set(value.map((entry) => text(entry, 400)).filter(Boolean))] : []);
const seconds = (value: unknown, max: number): string => {
  const number = parseNumber(String(value ?? ''));
  return number && number > 0 && number <= max ? String(number) : '';
};

/** A saved (or restored) channel made safe to use: unknown choices become empty, nameless characters go. Null when it is not a channel. */
export const normaliseChannel = (value: unknown): Channel | null => {
  const raw = (value && typeof value === 'object' ? value : {}) as Partial<Record<keyof Channel, unknown>>;
  const id = text(raw.id, 120);
  const name = text(raw.name, 80);
  if (!id || !name) return null;
  const base = emptyChannel(id, name, text(raw.niche, 80) || 'General_Knowledge', text(raw.createdAt, 40) || new Date(0).toISOString());
  const characters = (Array.isArray(raw.characters) ? raw.characters : []).map((entry) => {
    const item = (entry ?? {}) as Partial<ChannelCharacter>;
    const picture = typeof item.picture === 'string' && item.picture.startsWith('data:image/') ? item.picture : '';
    return { name: text(item.name, 80), description: text(item.description), ...(picture ? { picture } : {}) };
  }).filter((entry) => entry.name).slice(0, MAX_CHANNEL_CHARACTERS);
  return {
    ...base,
    about: text(raw.about, 1000), typeIds: texts(raw.typeIds), language: text(raw.language, 80) || 'English',
    lengthSeconds: seconds(raw.lengthSeconds, 3600), secondsPerShot: seconds(raw.secondsPerShot, 60),
    productionFormat: oneOf(raw.productionFormat, PRODUCTION_FORMATS), aspectRatio: oneOf(raw.aspectRatio, ASPECT_RATIOS),
    onScreenText: oneOf(raw.onScreenText, ON_SCREEN_TEXT), narratorSetup: oneOf(raw.narratorSetup, NARRATOR_SETUPS), narratorVoice: oneOf(raw.narratorVoice, NARRATOR_VOICES),
    tone: text(raw.tone, 120), audience: text(raw.audience), styleId: text(raw.styleId, 80), look: text(raw.look),
    ...(isNarratorVoice(raw.narrator) ? { narrator: raw.narrator } : {}),
    music: text(raw.music, 300), captionsOn: raw.captionsOn !== false, captionStyleId: text(raw.captionStyleId, 60), characters,
    mustAvoid: base.niche === 'Cartoon' ? currentCartoonAvoid(text(raw.mustAvoid)) : text(raw.mustAvoid), preferredSources: text(raw.preferredSources), madeForKids: raw.madeForKids === true, youtube: raw.youtube !== false,
    usedTopics: texts(raw.usedTopics), hiddenTopics: texts(raw.hiddenTopics), updatedAt: text(raw.updatedAt, 40) || base.createdAt,
  };
};

export const channelsOf = (settings: { channels?: unknown }): Channel[] =>
  (Array.isArray(settings.channels) ? settings.channels : []).map(normaliseChannel).filter((channel): channel is Channel => Boolean(channel))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));

export const newChannelId = (now: Date = new Date()): string => `channel-${now.getTime().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;

/** What stops a channel from being saved, in plain words. */
export const channelProblems = (channel: Channel, all: Channel[]): string[] => {
  const problems: string[] = [];
  const name = channel.name.trim();
  if (!name) problems.push('Give the channel a name.');
  if (name && all.some((entry) => entry.id !== channel.id && entry.name.toLowerCase() === name.toLowerCase())) problems.push(`You already have a channel called "${name}".`);
  if (channel.lengthSeconds.trim() && !seconds(channel.lengthSeconds, 3600)) problems.push('Length must be a number of seconds from 1 to 3600.');
  if (channel.secondsPerShot.trim() && !seconds(channel.secondsPerShot, 60)) problems.push('Seconds per shot must be a number from 1 to 60.');
  if (channel.characters.some((entry) => !entry.name.trim() && (entry.description.trim() || entry.picture))) problems.push('Give every character a name.');
  return problems;
};

/** Adds the channel, or replaces the one with its id. */
export const putChannel = (list: Channel[], channel: Channel, now: string = new Date().toISOString()): Channel[] => {
  const clean = normaliseChannel({ ...channel, updatedAt: now });
  if (!clean) return list;
  return list.some((entry) => entry.id === clean.id) ? list.map((entry) => (entry.id === clean.id ? clean : entry)) : [...list, clean];
};
export const removeChannel = (list: Channel[], id: string): Channel[] => list.filter((channel) => channel.id !== id);

/** Changes the saved channels, starting from what is saved now, so a page that was open for a while does not write old settings back. */
export const saveChannels = async (store: Pick<ScriptGenStore, 'getSettings' | 'saveSettings'>, change: (list: Channel[]) => Channel[]): Promise<Channel[]> => {
  const settings = await store.getSettings();
  const channels = change(channelsOf(settings));
  await store.saveSettings({ ...settings, channels });
  return channels;
};

// ---- the next topics ----------------------------------------------------------------------------------------------------------------

const keyOf = (topic: string): string => topic.replace(/\s+/g, ' ').trim().toLowerCase();
const withTopic = (list: string[], topic: string): string[] => (list.some((entry) => keyOf(entry) === keyOf(topic)) ? list : [...list, topic.trim()]);

export const markTopicUsed = (list: Channel[], id: string, topic: string): Channel[] =>
  (topic.trim() ? list.map((channel) => (channel.id === id ? { ...channel, usedTopics: withTopic(channel.usedTopics, topic) } : channel)) : list);
export const hideTopic = (list: Channel[], id: string, topic: string): Channel[] =>
  (topic.trim() ? list.map((channel) => (channel.id === id ? { ...channel, hiddenTopics: withTopic(channel.hiddenTopics, topic) } : channel)) : list);

/** The types a channel makes films of: the chosen ones that still exist, or every type of its niche. */
export const channelTypes = (list: TopicType[], channel: Pick<Channel, 'niche' | 'typeIds'>): TopicType[] => {
  const all = typesForNiche(list, channel.niche);
  const chosen = all.filter((type) => channel.typeIds.includes(type.id));
  return chosen.length ? chosen : all;
};

/**
 * The topics the channel has not used or hidden: the ones added last come first in each type, and the types take turns, so the list is mixed.
 * A topic used by another channel (or by a film without a channel) is still offered.
 */
export const nextTopics = (list: TopicType[], channel: Channel): TopicRow[] => {
  const gone = new Set([...channel.usedTopics, ...channel.hiddenTopics].map(keyOf));
  const lanes = channelTypes(list, channel).map((type) => type.topics
    .map((topic): TopicRow => ({ niche: type.niche, typeId: type.id, type: type.name, topic, details: type.details?.[topic] ?? {} }))
    .sort((a, b) => addedAtOf(b.details).localeCompare(addedAtOf(a.details))));
  const rows: TopicRow[] = [];
  for (let at = 0; lanes.some((lane) => at < lane.length); at += 1) {
    for (const lane of lanes) {
      const row = lane[at];
      if (!row || gone.has(keyOf(row.topic))) continue;
      gone.add(keyOf(row.topic));
      rows.push(row);
    }
  }
  return rows;
};

/** What the text model is told about the channel when it is asked for new topics. */
export const channelForIdeas = (channel: Channel): string => [
  `The topics are for the channel "${channel.name}".`,
  channel.about ? `About the channel: ${channel.about}` : '',
  channel.audience ? `Audience: ${channel.audience}` : '',
  channel.tone ? `Tone: ${channel.tone}.` : '',
  channel.lengthSeconds ? `Each film is about ${channel.lengthSeconds} seconds long.` : '',
  channel.characters.length ? `Characters that return in every film: ${characterLines(channel).join('; ')}.` : '',
  channel.mustAvoid ? `Keep out: ${channel.mustAvoid}` : '',
  channel.madeForKids ? (channel.niche === 'Cartoon' ? 'The films are for children.' : 'The films are for children: nothing frightening, violent or unsafe to copy.') : '',
].filter(Boolean).join('\n');

// ---- a new film of the channel ------------------------------------------------------------------------------------------------------

/** One line for each character, as the topic page and the brief write them. */
export const characterLines = (channel: Pick<Channel, 'characters'>): string[] =>
  channel.characters.filter((entry) => entry.name.trim()).map((entry) => [entry.name.trim(), entry.description.replace(/\s+/g, ' ').trim()].filter(Boolean).join(', '));

/** The niche's setup with the channel's own choices on top. */
export const channelSetup = (setup: NicheSetup, channel: Channel | null): NicheSetup => {
  if (!channel) return setup;
  const next = { ...setup };
  for (const key of CHANNEL_BRIEF_KEYS) if (channel[key]) next[key] = channel[key];
  return next;
};

/**
 * Puts the rest of the channel on a run made from a topic: language, look, sources, things to avoid and the YouTube extra go into the brief.
 * Everything the channel decides stops being a "default", so "Fill in with AI" leaves it alone.
 */
export const applyChannelToRun = (run: Run, channel: Channel, library: RunLibrary, now: string = new Date().toISOString()): Run => {
  const brief = { ...run.brief };
  const own = new Set<string>(CHANNEL_BRIEF_KEYS.filter((key) => channel[key]));
  const set = (key: string, value: string) => { if (value) { brief[key] = value; own.add(key); } };
  set('narrationLanguage', channel.language);
  const style = library.styles.find((entry) => entry.id === channel.styleId) ?? null;
  set('visualStyle', [lookLineFor(style, null), channel.look].filter(Boolean).join('; '));
  set('preferredSources', channel.preferredSources);
  // What the topic itself wants kept out stays; the channel's words are added to it.
  if (channel.mustAvoid && !brief.mustAvoid?.includes(channel.mustAvoid)) set('mustAvoid', [brief.mustAvoid?.trim(), channel.mustAvoid].filter(Boolean).join('; '));
  if (channel.youtube) set('extras', extrasValue([...new Set([...wantedExtraIds(brief.extras), 'youtube'])]));
  const snapshot: RunChannel = { id: channel.id, name: channel.name, ...(channel.music ? { music: channel.music } : {}), ...(channel.madeForKids ? { madeForKids: true } : {}) };
  const next = withBrief(run, { brief, defaulted: run.defaulted.filter((key) => !own.has(key)), ...(style ? { styleId: style.id, variationId: '' } : {}) }, library, now);
  return { ...next, channel: snapshot };
};

// ---- the import into a project ------------------------------------------------------------------------------------------------------

type ProjectPart = {
  storyBible: { narratorVoice?: NarratorVoice };
  references: Array<{ type: string; name: string; imageUrl: string | null; imageVersions?: string[]; selectedVersionIndex?: number }>;
};

const sameCharacter = (a: string, b: string): boolean => {
  const [one, two] = [keyOf(a), keyOf(b)];
  return Boolean(one && two) && (one === two || one.startsWith(`${two} `) || two.startsWith(`${one} `));
};

/**
 * After a film's package is written into a project: the channel's narrator voice (when the project has none) and the reference pictures of its
 * characters (matched by name, only where there is no picture yet). Nothing the project already has is replaced.
 */
export const applyChannelToProject = <T extends ProjectPart>(state: T, channel: Channel | null | undefined): { state: T; voice: boolean; pictures: string[] } => {
  if (!channel) return { state, voice: false, pictures: [] };
  const voice = Boolean(channel.narrator) && !isNarratorVoice(state.storyBible.narratorVoice);
  const pictures: string[] = [];
  const references = state.references.map((reference) => {
    if (reference.type !== 'character' || reference.imageUrl) return reference;
    const match = channel.characters.find((entry) => entry.picture && keyOf(entry.name) === keyOf(reference.name))
      ?? channel.characters.find((entry) => entry.picture && sameCharacter(entry.name, reference.name));
    if (!match?.picture) return reference;
    pictures.push(reference.name);
    const versions = [...(reference.imageVersions ?? []), match.picture];
    return { ...reference, imageUrl: match.picture, imageVersions: versions, selectedVersionIndex: versions.length - 1 };
  });
  if (!voice && !pictures.length) return { state, voice, pictures };
  return { state: { ...state, storyBible: voice ? { ...state.storyBible, narratorVoice: channel.narrator } : state.storyBible, references }, voice, pictures };
};

// ---- starting points ----------------------------------------------------------------------------------------------------------------

export type ChannelStart = {
  id: string;
  title: string;
  /** What it is good for, one sentence. */
  summary: string;
  /** Something to keep in mind; shown on the card and while editing. */
  note?: string;
  channel: Partial<Omit<Channel, 'id' | 'typeIds' | 'createdAt' | 'updatedAt'>> & { niche: string };
  /** Type names of the niche's built-in list. */
  types: string[];
  /** A type of its own with topics, added to the niche when the start is used (the built-in list has nothing that fits). */
  ownType?: { name: string; topics: string[] };
};

/** Four starting points. They are copied into your own channel, so changing the copy never changes them. */
export const CHANNEL_STARTS: ChannelStart[] = [
  {
    id: 'kids-stories', title: "Kids' stories", summary: 'Short cartoon stories with a gentle lesson, for young children.',
    note: 'Set as "made for kids". YouTube turns off comments and personal ads on such videos. Check this setting when you upload.',
    channel: {
      name: "My kids' stories", niche: 'Cartoon', about: 'Short, cheerful stories in which small animals and children solve an everyday problem and learn one kind thing.',
      lengthSeconds: '180', productionFormat: 'animated-series', aspectRatio: '16:9', onScreenText: 'none', narratorSetup: 'narrator plus speaking characters', narratorVoice: 'woman',
      tone: 'warm, playful, gentle', audience: 'Children 3 to 7 and the grown-ups who watch with them.', styleId: 'VS-10', music: 'light acoustic guitar, steady and friendly, medium tempo, no vocals',
      captionStyleId: 'milk-card', mustAvoid: 'real brands', madeForKids: true,
    },
    types: ['Moral & Life Lesson', 'Animal Stories', 'Kindness & Helping', 'Bedtime Stories'],
  },
  {
    id: 'devotional-stories', title: 'Devotional stories', summary: 'Calm, respectful tellings of sacred stories, festivals and the lives of saints.',
    note: 'Tellings differ between traditions and texts. Check every story, name and verse in a source you trust before you publish. Never publish a quote the app wrote unless you found it in the text itself.',
    channel: {
      name: 'My devotional stories', niche: 'Sanatan', about: 'Respectful retellings of sacred stories and festivals for families. Each film says which text or tradition the story comes from.', language: 'Hindi in Devanagari',
      lengthSeconds: '300', productionFormat: 'devotional', aspectRatio: '16:9', onScreenText: 'key terms', narratorSetup: 'one narrator', narratorVoice: 'man',
      tone: 'calm, reverent, warm', audience: 'Families and older viewers who want to hear these stories told with care.', styleId: 'VS-06', music: 'soft bamboo flute, slow, warm, no vocals',
      captionStyleId: 'lantern', mustAvoid: 'invented verses or quotes; claims without a source; jokes about any faith; comparing traditions as better or worse',
      preferredSources: 'The original text in a known translation, named with chapter and verse; publications of the temple or tradition itself.',
    },
    types: ['Epics & Stories', 'Festivals', 'Saints & Teachers', 'Dharma & Values'],
  },
  {
    id: 'jingles', title: 'Jingles', summary: 'Very short, catchy songs that are easy to remember.',
    note: 'Write your own words and tune. Do not copy a known song.',
    channel: {
      name: 'My jingles', niche: 'Music_Video', about: 'Very short songs with one simple idea, a line that repeats and a bright picture for every line.',
      lengthSeconds: '30', secondsPerShot: '5', productionFormat: 'music-video', aspectRatio: '9:16', onScreenText: 'key terms', narratorSetup: 'characters only', narratorVoice: 'girl',
      tone: 'bright, catchy, happy', audience: 'Families who like a short song they can sing along to.', styleId: 'VS-11', music: 'bright ukulele and hand claps, quick, simple tune that repeats',
      captionStyleId: 'karaoke-rose', mustAvoid: 'words or tunes of an existing song; real brands without permission', youtube: false,
    },
    types: [],
    ownType: {
      name: 'Short Jingles',
      topics: [
        'A morning song that makes brushing your teeth fun', 'A rainy day song about boots, puddles and an umbrella', 'A tidy-up song where every toy finds its home',
        'A song that counts the vegetables going into the soup', 'A bus stop song about waiting for your turn', 'A birthday song for someone who turns a year older today',
        'A song about washing hands before lunch', 'A good night song that says goodbye to the sun',
      ],
    },
  },
  {
    id: 'explainers', title: 'Explainers', summary: 'One question, answered clearly with simple pictures.',
    note: 'Keep research on, and check the facts before you publish.',
    channel: {
      name: 'My explainers', niche: 'General_Knowledge', about: 'Each film answers one everyday question in plain words, with one clear example and pictures that show how it works.',
      lengthSeconds: '240', productionFormat: 'explainer', aspectRatio: '16:9', onScreenText: 'key terms', narratorSetup: 'one narrator', narratorVoice: 'woman',
      tone: 'clear, curious, friendly', audience: 'Curious people from 12 up who are new to the subject.', styleId: 'VS-19', music: 'soft lo-fi beat, mellow keys, steady, relaxed, no vocals',
      captionStyleId: 'clean-white', mustAvoid: 'numbers without a source; difficult words that are not explained',
    },
    types: ['Everyday Science', 'Human Body', 'Inventions', 'Myths vs Facts'],
  },
];

/** A new channel copied from a starting point, and the topic list with the start's own type added when it brings one. */
export const channelFromStart = (start: ChannelStart, list: TopicType[], existing: Channel[], now: Date = new Date()): { channel: Channel; topicTypes: TopicType[] } => {
  let topicTypes = list;
  const names = new Set(start.types.map((name) => name.toLowerCase()));
  if (start.ownType) {
    const { name, topics } = start.ownType;
    names.add(name.toLowerCase());
    if (!typesForNiche(list, start.channel.niche).some((type) => type.name.toLowerCase() === name.toLowerCase())) {
      topicTypes = addType(list, start.channel.niche, name);
      const id = topicTypes[topicTypes.length - 1].id;
      for (const topic of topics) topicTypes = addTopic(topicTypes, id, topic, undefined, now);
    }
  }
  const base = start.channel.name ?? start.title;
  let name = base;
  for (let n = 2; existing.some((channel) => channel.name.toLowerCase() === name.toLowerCase()); n += 1) name = `${base} ${n}`;
  return {
    topicTypes,
    channel: { ...emptyChannel(newChannelId(now), name, start.channel.niche, now.toISOString()), ...start.channel, name, typeIds: typesForNiche(topicTypes, start.channel.niche).filter((type) => names.has(type.name.toLowerCase())).map((type) => type.id) },
  };
};

// ---- small texts for the page -------------------------------------------------------------------------------------------------------

const LANGUAGE_CODES: Array<[string, string]> = [
  ['english', 'en'], ['hindi', 'hi'], ['gujarati', 'gu'], ['marathi', 'mr'], ['bengali', 'bn'], ['bangla', 'bn'], ['tamil', 'ta'], ['telugu', 'te'], ['kannada', 'kn'], ['malayalam', 'ml'], ['punjabi', 'pa'],
  ['urdu', 'ur'], ['nepali', 'ne'], ['arabic', 'ar'], ['spanish', 'es'], ['french', 'fr'], ['german', 'de'], ['portuguese', 'pt'], ['indonesian', 'id'], ['turkish', 'tr'], ['russian', 'ru'], ['italian', 'it'],
];
/** "Hindi in Devanagari" is "hi"; empty when the language is not one the app knows by name. The first name in the text counts. */
export const languageCode = (language: string): string => {
  const words = language.toLowerCase();
  const found = LANGUAGE_CODES.map(([name, code]) => ({ code, at: words.indexOf(name) })).filter((entry) => entry.at >= 0).sort((a, b) => a.at - b.at);
  return found[0]?.code ?? '';
};
