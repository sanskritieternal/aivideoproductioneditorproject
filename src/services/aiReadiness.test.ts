import assert from 'node:assert/strict';
import test from 'node:test';
import { KEY_CARDS } from './providerKeyCards.ts';
import { attentionLines, buildAiReadiness, searchSettings, TASK_ORDER, TASK_PROVIDERS, type ReadinessInput } from './aiReadiness.ts';

const labels = Object.fromEntries(KEY_CARDS.filter((card) => card.providerId).map((card) => [card.providerId!, card.label]));
const base = (over: Partial<ReadinessInput> = {}): ReadinessInput => ({
  configured: new Set<string>(),
  endpoints: [],
  defaults: { image: 'gemini', video: 'fal', voice: 'elevenlabs', music: 'lyria2' },
  transcription: 'gemini',
  text: { available: false, label: 'Gemini API', reason: 'Add a Gemini API key in Settings.' },
  providerLabels: labels,
  ...over,
});
const task = (input: ReadinessInput, id: string) => buildAiReadiness(input).find((entry) => entry.id === id)!;

test('every provider a task lists has a key card, so the tiles never name something that cannot be added', () => {
  const cards = new Set(KEY_CARDS.map((card) => card.providerId));
  for (const id of TASK_ORDER) for (const provider of TASK_PROVIDERS[id]) assert.ok(cards.has(provider), `${id}: ${provider} has no key card`);
});

test('a fresh install has six tasks and every one is missing', () => {
  const tasks = buildAiReadiness(base());
  assert.deepEqual(tasks.map((entry) => entry.id), ['image', 'video', 'voice', 'music', 'subtitles', 'text']);
  assert.ok(tasks.every((entry) => entry.status === 'missing'));
  const lines = attentionLines(tasks);
  assert.equal(lines.length, 1, 'six empty tasks are one line, not six');
  assert.equal(lines[0].task, 'many');
  assert.match(lines[0].text, /images, video, voice, music, subtitles and text/);
});

test('a task is ready when the provider of its default has a key', () => {
  const input = base({ configured: new Set(['gemini', 'fal', 'elevenlabs', 'replicate']), text: { available: true, label: 'Gemini API' } });
  const tasks = buildAiReadiness(input);
  assert.equal(task(input, 'image').status, 'ready');
  assert.equal(task(input, 'video').status, 'ready');
  assert.equal(task(input, 'voice').status, 'ready');
  assert.equal(task(input, 'music').status, 'ready');
  assert.equal(task(input, 'subtitles').status, 'ready');
  assert.equal(task(input, 'text').status, 'ready');
  assert.deepEqual(attentionLines(tasks), []);
});

test('a default whose key is missing is partly ready when another provider could do the task', () => {
  const input = base({ configured: new Set(['gemini']) });
  const video = task(input, 'video');
  assert.equal(video.status, 'partly');
  assert.match(video.attention!, /default is fal\.ai/);
  assert.match(video.attention!, /Gemini/);
  assert.equal(video.fixTab, 'defaults');
});

test('an endpoint of the right kind counts, and one of another kind does not', () => {
  const voiceOnly = base({ endpoints: [{ id: 'ep-v', label: 'My voice', media: 'audio' }] });
  assert.equal(task(voiceOnly, 'voice').status, 'partly');
  assert.equal(task(voiceOnly, 'video').status, 'missing');
  const custom = base({ defaults: { image: 'custom', video: 'custom', voice: 'elevenlabs', music: 'lyria2' }, endpoints: [{ id: 'ep-i', label: 'My images', media: 'image' }] });
  assert.equal(task(custom, 'image').status, 'ready');
  assert.equal(task(custom, 'video').status, 'missing', 'the default is a custom endpoint but there is no video endpoint');
});

test('automatic defaults are ready as soon as anything can make the picture', () => {
  const none = base({ defaults: { image: 'auto', video: 'auto', voice: 'elevenlabs', music: 'lyria2' } });
  assert.equal(task(none, 'image').status, 'missing');
  const some = base({ defaults: none.defaults, configured: new Set(['fal']) });
  assert.equal(task(some, 'image').status, 'ready');
});

test('the voice, music and subtitle defaults ask for the key of the model they name', () => {
  const minimax = base({ defaults: { image: 'gemini', video: 'fal', voice: 'minimax', music: 'sonauto-v3' }, configured: new Set(['replicate']) });
  assert.equal(task(minimax, 'voice').status, 'ready', 'MiniMax voice uses the Replicate key');
  assert.equal(task(minimax, 'music').status, 'partly', 'Sonauto v3 needs a Sonauto key; Replicate can still make music');
  const eleven = { image: 'gemini', video: 'fal', voice: 'elevenlabs', music: 'eleven-music' } as const;
  assert.equal(task(base({ defaults: eleven, configured: new Set(['elevenlabs']) }), 'music').status, 'ready');
  assert.equal(task(base({ defaults: eleven, configured: new Set(['replicate']) }), 'music').status, 'partly');
  const scribe = base({ transcription: 'elevenlabs-scribe-v3', configured: new Set(['gemini']) });
  assert.equal(task(scribe, 'subtitles').status, 'partly');
  const deepgram = base({ transcription: 'deepgram', configured: new Set(['deepgram']) });
  assert.equal(task(deepgram, 'subtitles').status, 'ready');
});

test('choices this page cannot check are ready but say so', () => {
  const input = base({ transcription: 'local-whisper', defaults: { image: 'local', video: 'local', voice: 'elevenlabs', music: 'lyria2' } });
  assert.equal(task(input, 'subtitles').status, 'ready');
  assert.match(task(input, 'subtitles').headline, /not checked/);
  assert.match(task(input, 'image').headline, /not checked/);
});

test('text follows the production pipeline connection and explains why it cannot run', () => {
  const missing = task(base(), 'text');
  assert.equal(missing.status, 'missing');
  const blocked = task(base({ configured: new Set(['anthropic']) }), 'text');
  assert.equal(blocked.status, 'partly');
  assert.match(blocked.attention!, /Add a Gemini API key/);
  const ok = task(base({ text: { available: true, label: 'Codex CLI' } }), 'text');
  assert.equal(ok.status, 'ready');
  assert.equal(ok.headline, 'Codex CLI');
});

test('the attention list shows each missing task by itself when fewer than three are empty, before a wrong default', () => {
  const input = base({ configured: new Set(['gemini', 'elevenlabs', 'replicate']), text: { available: true, label: 'Gemini API' } });
  const tasks = buildAiReadiness(input);
  const lines = attentionLines(tasks);
  assert.deepEqual(lines.map((line) => line.task), ['video']);
  const two = base({ configured: new Set(['gemini']), text: { available: true, label: 'Gemini API' } });
  assert.deepEqual(attentionLines(buildAiReadiness(two)).map((line) => line.task), ['voice', 'music', 'video'], 'two empty tasks are listed one by one, then the wrong default');
  const many = base({ configured: new Set(['xai']), text: { available: true, label: 'Gemini API' } });
  const manyLines = attentionLines(buildAiReadiness(many));
  assert.equal(manyLines[0].task, 'many');
  assert.deepEqual(manyLines.slice(1).map((line) => line.task), ['image', 'video']);
});

test('search finds tasks, key cards and endpoints by any word, and says whether a provider has a key', () => {
  const input = base({ configured: new Set(['fal']), endpoints: [{ id: 'ep-v', label: 'VEO Studio voice', media: 'audio' }] });
  const tasks = buildAiReadiness(input);
  const find = (q: string) => searchSettings(q, tasks, KEY_CARDS, input.endpoints, input.configured);
  assert.deepEqual(find('   '), []);
  assert.ok(find('fal').some((hit) => hit.kind === 'provider' && hit.title === 'fal.ai' && hit.status === 'connected'));
  assert.ok(find('elevenlabs').some((hit) => hit.kind === 'provider' && hit.status === 'no key'));
  assert.ok(find('veo voice').some((hit) => hit.kind === 'endpoint' && hit.tab === 'endpoints'));
  assert.ok(find('subtitles').some((hit) => hit.kind === 'task'));
  assert.deepEqual(find('zzzz-nothing'), []);
});

test('every engine of the Voice page can be the default voice, and a free one needs no key (APP-923)', async () => {
  // voiceStudio.ts needs the browser build to load, so its engine list is read from the source.
  const { readFileSync } = await import('node:fs');
  const studio = readFileSync(new URL('./voiceStudio.ts', import.meta.url), 'utf8');
  const listLine = studio.split('\n').find((line) => line.startsWith('export const VOICE_ENGINES')) || '';
  const VOICE_ENGINES = listLine.slice(listLine.indexOf('= [') + 3, listLine.lastIndexOf(']')).split("'").filter((_, index) => index % 2 === 1);
  assert.ok(VOICE_ENGINES.length >= 8, 'found the engine list in voiceStudio.ts');
  const { VOICE_DEFAULT_CHOICES } = await import('./voiceDefaults.ts');
  assert.deepEqual([...VOICE_DEFAULT_CHOICES.map((choice) => choice.id)].sort(), [...VOICE_ENGINES].sort(), 'the default list and the Voice page list must name the same engines');
  const edge = task(base({ defaults: { image: 'gemini', video: 'fal', voice: 'edge', music: 'lyria2' } }), 'voice');
  assert.equal(edge.status, 'ready');
  assert.match(edge.headline, /Edge neural voices/);
  assert.equal(task(base({ defaults: { image: 'gemini', video: 'fal', voice: 'gemini', music: 'lyria2' } }), 'voice').status, 'missing');
});

test('a task with nothing connected says why it needs a key instead of recommending one (APP-922)', () => {
  const video = task(base(), 'video');
  assert.match(video.attention!, /cannot be made yet/);
  assert.match(video.attention!, /outside AI service/);
  assert.doesNotMatch(video.attention!, /recommend/i);
});
