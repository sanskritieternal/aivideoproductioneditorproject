import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultBrief } from './brief.ts';
import { AI_BRIEF_KEYS, buildBriefPrompt, briefJsonSchema, fillBriefWithAi, keysToAsk, mergeAiBrief, parseAiJson, type BriefAiContext } from './briefAi.ts';
import type { Niche, StyleVariation } from './types.ts';

const variations: StyleVariation[] = [
  { id: 'dawn-pastel', name: 'Dawn Pastel', changes: 'Colours', words: 'pale dawn palette' },
  { id: 'monsoon-rain', name: 'Monsoon Rain', changes: 'Weather', words: 'monsoon rain' },
];
const styles = [
  { id: 'VS-01', name: 'Indian Miniature', group: 'Indian traditional', line: 'classical miniature look', variationIds: ['dawn-pastel'], suitsNiches: ['Sanatan'] },
  { id: 'VS-02', name: 'Pixar-like', group: 'Animation', line: 'polished 3D look', variationIds: [], suitsNiches: [] },
];
const niche: Niche = {
  id: 'Sanatan', name: 'Sanatan', origin: 'import', edited: false, createdAt: '', updatedAt: '', defaultStructureId: 'Story_Arc',
  sections: { useWhen: ['The topic is Sanatan Dharma.'], must: ['Treat every deity with reverence.'], never: ['No mockery.'], research: [], bible: [], scriptAndShots: ['Default structure: `Story_Arc`', 'Open on the question.'], disclaimers: [], stopAndAsk: ['A topic that is a dispute.'], checklist: [] },
};
const context: BriefAiContext = {
  niche,
  structure: { name: 'Story arc', beats: [{ name: 'Hook', shareMin: 4, shareMax: 5, chapters: '1', card: 'none', mustDo: '' }, { name: 'Close', shareMin: 5, shareMax: 6, chapters: '1', card: 'end', mustDo: '' }] },
  styles, variations,
};
const lib = { styles, variations };

test('which keys are asked for: empty or default ones, or all of them', () => {
  const { brief, defaulted } = defaultBrief('Why kites fly', niche);
  brief.tone = 'warm, curious';
  const fill = keysToAsk(brief, defaulted, 'fill');
  assert.ok(fill.includes('promise') && fill.includes('narrationLanguage'), 'empty and default values are asked for');
  assert.ok(!fill.includes('tone'), 'a value you typed is kept');
  assert.deepEqual(keysToAsk(brief, defaulted, 'redo'), AI_BRIEF_KEYS);
  assert.ok(!AI_BRIEF_KEYS.includes('topic') && !AI_BRIEF_KEYS.includes('structure') && !AI_BRIEF_KEYS.includes('niche'));
});

test('the prompt carries the topic, the niche rules, the structure, the allowed values and the looks', () => {
  const { brief } = defaultBrief('Why kites fly on Makar Sankranti', niche);
  brief.tone = 'warm';
  const prompt = buildBriefPrompt(brief, ['promise', 'audience', 'tone'], context);
  assert.match(prompt, /Topic: Why kites fly on Makar Sankranti/);
  assert.match(prompt, /Treat every deity with reverence/);
  assert.match(prompt, /No mockery/);
  assert.match(prompt, /Open on the question/);
  assert.doesNotMatch(prompt, /Default structure:/);
  assert.match(prompt, /Structure: Story arc, 2 beats: Hook, Close/);
  assert.match(prompt, /VS-01 Indian Miniature \(Indian traditional; suits Sanatan\)/);
  assert.match(prompt, /dawn-pastel: Dawn Pastel/);
  assert.match(prompt, /Fill these fields: promise, audience, tone\./);
  assert.match(prompt, /productionFormat: one of feature, short/);
  assert.match(prompt, /Already decided by the user[^]*niche: Sanatan/);
  const general = buildBriefPrompt(brief, ['promise'], { ...context, niche: null, structure: null });
  assert.match(general, /Niche: General/);
});

test('the JSON shape lists the asked keys as required strings', () => {
  const schema = briefJsonSchema(['promise', 'tone']) as any;
  assert.equal(schema.type, 'OBJECT');
  assert.deepEqual(schema.properties.fields.required, ['promise', 'tone']);
  assert.equal(schema.properties.fields.properties.tone.type, 'STRING');
  assert.deepEqual(schema.required, ['fields', 'styleId', 'variationId']);
});

test('a good answer fills the form; the look line is the style with its variation', () => {
  const { brief, defaulted } = defaultBrief('Why kites fly', niche);
  const keys = ['promise', 'productionFormat', 'aspectRatio', 'lengthSeconds', 'narratorVoice'];
  const answer = { fields: { promise: ' The viewer knows why.\n', productionFormat: 'SHORT', aspectRatio: '9:16', lengthSeconds: '60.4', narratorVoice: 'Woman', topic: 'hacked', structure: 'x' }, styleId: 'VS-01', variationId: 'dawn-pastel' };
  const merged = mergeAiBrief(brief, defaulted, '', '', answer, keys, lib);
  assert.equal(merged.brief.promise, 'The viewer knows why.');
  assert.equal(merged.brief.productionFormat, 'short');
  assert.equal(merged.brief.aspectRatio, '9:16');
  assert.equal(merged.brief.lengthSeconds, '60');
  assert.equal(merged.brief.narratorVoice, 'woman');
  assert.equal(merged.brief.topic, 'Why kites fly', 'a key that was not asked for is never written');
  assert.equal(merged.brief.structure, 'Story_Arc');
  assert.equal(merged.brief.visualStyle, 'classical miniature look, pale dawn palette');
  assert.equal(merged.styleId, 'VS-01');
  assert.equal(merged.variationId, 'dawn-pastel');
  assert.ok(!merged.defaulted.includes('productionFormat') && !merged.defaulted.includes('visualStyle'));
  assert.ok(merged.defaulted.includes('secondsPerShot'));
});

test('values that are not allowed are ignored and reported, and the rest still applies', () => {
  const { brief, defaulted } = defaultBrief('x', niche);
  const answer = { fields: { productionFormat: 'film', aspectRatio: '3:2', lengthSeconds: 'soon', promise: 'ok', narratorVoice: 'robot' }, styleId: 'VS-99', variationId: '' };
  const merged = mergeAiBrief(brief, defaulted, 'VS-02', '', answer, ['productionFormat', 'aspectRatio', 'lengthSeconds', 'promise', 'narratorVoice'], lib);
  assert.deepEqual(merged.applied, ['promise']);
  assert.equal(merged.brief.productionFormat, 'explainer');
  assert.equal(merged.brief.lengthSeconds, '600');
  assert.equal(merged.styleId, 'VS-02', 'an unknown style leaves the current one');
  assert.equal(merged.ignored.length, 5);
  const wrongVariation = mergeAiBrief(brief, defaulted, '', '', { fields: {}, styleId: 'VS-02', variationId: 'dawn-pastel' }, [], lib);
  assert.equal(wrongVariation.variationId, '');
  assert.ok(wrongVariation.ignored.some((line) => line.includes('not offered by VS-02')));
  assert.equal(wrongVariation.brief.visualStyle, 'polished 3D look');
  const nonsense = mergeAiBrief(brief, defaulted, '', '', 'text', ['promise'], lib);
  assert.deepEqual(nonsense.applied, []);
});

test('the answer may come wrapped in a code fence', () => {
  assert.deepEqual(parseAiJson('```json\n{"a":1}\n```'), { a: 1 });
  assert.equal(parseAiJson('not json'), null);
});

test('one round trip asks, reads and merges; unusable answers change nothing and say why', async () => {
  const { brief, defaulted } = defaultBrief('Why kites fly', niche);
  let seen = '';
  const good = async (prompt: string) => { seen = prompt; return JSON.stringify({ fields: { promise: 'A promise', audience: 'Families' }, styleId: '', variationId: '' }); };
  const result = await fillBriefWithAi(good, brief, defaulted, '', '', 'fill', context, lib);
  assert.equal(result.brief.promise, 'A promise');
  assert.match(seen, /Fill these fields: promise, audience/);
  await assert.rejects(() => fillBriefWithAi(async () => 'oops', brief, defaulted, '', '', 'fill', context, lib), /did not return JSON/);
  await assert.rejects(() => fillBriefWithAi(async () => '{"fields":{"productionFormat":"film"},"styleId":"","variationId":""}', brief, defaulted, '', '', 'redo', context, lib), /nothing usable/);
  await assert.rejects(() => fillBriefWithAi(good, { ...brief, topic: '  ' }, defaulted, '', '', 'fill', context, lib), /Write the topic first/);
});

// Audit F-0097: "Fill empty fields" must keep the look you or your channel chose.
test('fill keeps a chosen look: none is asked for, and one named anyway is not taken', async () => {
  const { brief, defaulted } = defaultBrief('Why kites fly', niche);
  brief.visualStyle = 'classical miniature look; hand painted watercolour, soft peach light';
  let seen = '';
  let shape: any;
  const ask = async (prompt: string, schema: Record<string, unknown>) => { seen = prompt; shape = schema; return JSON.stringify({ fields: { promise: 'A promise' }, styleId: 'VS-02', variationId: '' }); };
  const result = await fillBriefWithAi(ask, brief, defaulted, 'VS-01', '', 'fill', context, lib);
  assert.equal(result.brief.visualStyle, brief.visualStyle);
  assert.equal(result.styleId, 'VS-01');
  assert.ok(!result.applied.includes('visualStyle'));
  assert.doesNotMatch(seen, /styleId|Looks:/);
  assert.match(seen, /Already decided by the user[^]*hand painted watercolour/);
  assert.ok(!('styleId' in shape.properties) && !shape.required.includes('styleId'));
  const redone = await fillBriefWithAi(ask, brief, defaulted, 'VS-01', '', 'redo', context, lib);
  assert.equal(redone.styleId, 'VS-02', '"Redo all" still rewrites the look');
});

test('fill still chooses a look when there is none, or only a default', async () => {
  const { brief, defaulted } = defaultBrief('Why kites fly', niche);
  const ask = async () => JSON.stringify({ fields: {}, styleId: 'VS-02', variationId: '' });
  assert.equal((await fillBriefWithAi(ask, brief, defaulted, '', '', 'fill', context, lib)).brief.visualStyle, 'polished 3D look');
  const stock = { ...brief, visualStyle: 'a stock look' };
  assert.equal((await fillBriefWithAi(ask, stock, [...defaulted, 'visualStyle'], '', '', 'fill', context, lib)).brief.visualStyle, 'polished 3D look');
});
