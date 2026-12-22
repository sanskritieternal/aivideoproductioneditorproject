// Topics for words the lists do not have yet (the Topics page: "Find topics about ..."), and more types for a niche.
// Pure apart from the functions it is given, so node's test runner reads it.
import type { AskStructured, FoundTopic, SearchFn, SearchHit } from './topics.ts';

export const ABOUT_COUNT = 8;
export const TYPES_COUNT = 15;

const clean = (value: unknown, max: number): string => (typeof value === 'string' ? value.split(/\s+/).filter(Boolean).join(' ').slice(0, max) : '');
const parseObject = (answer: string, failure: string): Record<string, unknown> => {
  try {
    const raw = JSON.parse(answer.replace(/^```(?:json)?\s*|\s*```$/g, ''));
    if (raw && typeof raw === 'object') return raw as Record<string, unknown>;
  } catch { /* fall through */ }
  throw new Error(failure);
};

// ---- topics about the words that were searched for --------------------------------------------------------------------------------

export type AboutResult = { typeName: string; topics: FoundTopic[]; /** How many web pages the topics could lean on. */ pages: number; /** Why the search gave no pages (a source failed, none is switched on); empty when it did. */ searchNote: string; /** Which source gave how many of the pages, for example "Brave Search 8, GDELT 2"; empty when no page named its source. */ sources: string };

/** The words as a plain search: no quotes or operators. */
export const aboutQuery = (phrase: string): string => phrase.replace(/["|()&]/g, ' ').split(/\s+/).filter(Boolean).join(' ').slice(0, 120);

export const aboutPrompt = (phrase: string, nicheName: string, hits: SearchHit[], existing: string[], now: Date = new Date()): string => [
  `Today is ${now.toISOString().slice(0, 10)}. A person searching topics for the niche "${nicheName}" typed "${phrase}" and nothing in their list matched.`,
  `Suggest up to ${ABOUT_COUNT} film topics about "${phrase}" that fit the niche "${nicheName}", and a short name (two to four words, Title Case) for the type to file them under.`,
  'Each topic is one sentence a film can start from: specific, true to the subject, and not the title of an existing film or book. Do not invent facts about real people or events; for a real person or event stay with what is well known.',
  hits.length
    ? `Web search results (use them where they help; for a topic that leans on one give sourceNumber, otherwise leave sourceNumber 0):\n${hits.map((hit, index) => `${index + 1}. ${hit.title}${hit.snippet ? ` - ${hit.snippet.slice(0, 200)}` : ''} (${hit.from ? `${hit.from}, ` : ''}${hit.url})`).join('\n')}`
    : 'There are no web results; use only what you know well, and give sourceNumber 0.',
  existing.length ? `Do not repeat these:\n${existing.slice(0, 20).map((topic) => `- ${topic}`).join('\n')}` : '',
  'Answer with JSON: {"typeName": "...", "topics": [{"topic": "...", "sourceNumber": 0, "note": "..."}]}. note is one short line on the angle of the film.',
].filter(Boolean).join('\n');

export const readAbout = (answer: string, hits: SearchHit[], existing: string[], phrase: string, searchNote = ''): AboutResult => {
  const raw = parseObject(answer, 'The model did not answer with topics. Try again.');
  const list = Array.isArray(raw.topics) ? raw.topics : [];
  const seen = new Set(existing.map((topic) => topic.toLowerCase()));
  const topics: FoundTopic[] = [];
  for (const item of list) {
    const entry = item as { topic?: unknown; sourceNumber?: unknown; note?: unknown };
    const topic = clean(entry?.topic, 200);
    if (!topic || seen.has(topic.toLowerCase())) continue;
    seen.add(topic.toLowerCase());
    const hit = typeof entry.sourceNumber === 'number' && entry.sourceNumber >= 1 ? hits[entry.sourceNumber - 1] : undefined;
    topics.push({ topic, source: hit?.url ?? '', note: clean(entry.note, 160) });
  }
  if (!topics.length) throw new Error(`The model gave no new topics about "${phrase}". Try other words.`);
  const typeName = clean(raw.typeName, 60) || clean(phrase, 60);
  const counts = new Map<string, number>();
  for (const hit of hits) if (hit.from) counts.set(hit.from, (counts.get(hit.from) ?? 0) + 1);
  const sources = [...counts].map(([name, count]) => `${name} ${count}`).join(', ');
  return { typeName, topics: topics.slice(0, ABOUT_COUNT), pages: hits.length, searchNote: hits.length ? '' : searchNote, sources };
};

/** Searches the trend sources for the words (when any are ready and the search works) and has the model write topics about them. A failed search is not an error: the model then answers from what it knows. */
export const askAboutWords = async (ask: AskStructured, search: SearchFn | null, phrase: string, nicheName: string, existing: string[], now: Date = new Date()): Promise<AboutResult> => {
  const words = aboutQuery(phrase);
  if (!words) throw new Error('Type some words to search for.');
  let hits: SearchHit[] = [];
  let searchNote = '';
  if (search) {
    try {
      const result = await search(words, 'trending');
      if (result.ok) hits = result.hits.filter((hit) => hit.url && hit.title).slice(0, 10);
      if (!hits.length) searchNote = clean(result.error, 200) || 'the search found nothing';
    } catch (error) { searchNote = clean(error instanceof Error ? error.message : String(error), 200) || 'the search did not work'; /* the model answers on its own */ }
  }
  const schema = { type: 'OBJECT', properties: { typeName: { type: 'STRING' }, topics: { type: 'ARRAY', items: { type: 'OBJECT', properties: { topic: { type: 'STRING' }, sourceNumber: { type: 'NUMBER' }, note: { type: 'STRING' } }, required: ['topic'] } } }, required: ['typeName', 'topics'] };
  return readAbout(await ask(aboutPrompt(words, nicheName, hits, existing, now), schema), hits, existing, words, searchNote);
};

// ---- more types for a niche -------------------------------------------------------------------------------------------------------

export type SuggestedType = { name: string; topics: string[] };

export const typesPrompt = (nicheName: string, existingTypes: string[]): string => [
  `Suggest ${TYPES_COUNT} new topic types for the film niche "${nicheName}". A type is a sub-genre or subject a creator would look for (two to four words, Title Case), and each has three starter film topics of one sentence each.`,
  `Do not repeat or nearly repeat these types:\n${existingTypes.map((name) => `- ${name}`).join('\n')}`,
  'Answer with JSON: {"types": [{"name": "...", "topics": ["...", "...", "..."]}]}.',
].filter(Boolean).join('\n');

export const readTypes = (answer: string, existingTypes: string[]): SuggestedType[] => {
  const raw = parseObject(answer, 'The model did not answer with types. Try again.');
  const list = Array.isArray(raw.types) ? raw.types : [];
  const seen = new Set(existingTypes.map((name) => name.toLowerCase()));
  const types: SuggestedType[] = [];
  for (const item of list) {
    const entry = item as { name?: unknown; topics?: unknown };
    const name = clean(entry?.name, 60);
    if (!name || seen.has(name.toLowerCase())) continue;
    const topics = (Array.isArray(entry.topics) ? entry.topics : []).map((topic) => clean(topic, 200)).filter(Boolean).slice(0, 3);
    if (topics.length === 0) continue;
    seen.add(name.toLowerCase());
    types.push({ name, topics });
  }
  if (!types.length) throw new Error('The model gave no new types. Try again.');
  return types.slice(0, TYPES_COUNT);
};

export const askForTypes = async (ask: AskStructured, nicheName: string, existingTypes: string[]): Promise<SuggestedType[]> => {
  const schema = { type: 'OBJECT', properties: { types: { type: 'ARRAY', items: { type: 'OBJECT', properties: { name: { type: 'STRING' }, topics: { type: 'ARRAY', items: { type: 'STRING' } } }, required: ['name', 'topics'] } } }, required: ['types'] };
  return readTypes(await ask(typesPrompt(nicheName, existingTypes), schema), existingTypes);
};
