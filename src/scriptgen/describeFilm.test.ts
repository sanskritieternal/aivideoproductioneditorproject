import test from 'node:test';
import assert from 'node:assert/strict';
import { askDescription, choicesOf, describePrompt, describeSchema, readDescription, runFromDescription, DESCRIBE_FIELDS, type LibraryChoices } from './describeFilm.ts';
import { BRIEF_KEYS } from './brief.ts';
import { lib } from './testRun.ts';
import type { StyleVariation, VisualStyle } from './types.ts';

const choices: LibraryChoices = {
  niches: [{ id: 'Cartoon', name: 'Cartoon' }, { id: 'Sanatan', name: 'Sanatan' }],
  styles: [{ id: 'VS-07', name: '3D Family Animation (Pixar-like)', group: '3D' }, { id: 'VS-08', name: 'Hand-painted Anime', group: '2D' }],
  extras: [{ id: 'youtube', name: 'YouTube metadata' }, { id: 'tiktok', name: 'TikTok post' }, { id: 'youtube-shorts', name: 'YouTube Shorts' }],
};
const styleLib = { styles: [{ id: 'VS-07', line: 'polished 3D family animation look', variationIds: [] as string[] }], variations: [] as StyleVariation[] };
const answer = (extra: Record<string, unknown> = {}) => JSON.stringify({ topic: 'A shy hedgehog hosts a party', niche: 'Cartoon', fields: {}, ...extra });

test('every box the model may fill is a real brief box', () => {
  for (const field of DESCRIBE_FIELDS) assert.ok(BRIEF_KEYS.includes(field.key), field.key);
  assert.equal(new Set(DESCRIBE_FIELDS.map((field) => field.key)).size, DESCRIBE_FIELDS.length);
  const schema = describeSchema() as any;
  assert.deepEqual(Object.keys(schema.properties.fields.properties).sort(), DESCRIBE_FIELDS.map((field) => field.key).sort());
});

test('the prompt names the niches, styles and extras of the Library and every box', () => {
  const prompt = describePrompt('A two minute cartoon', choices);
  for (const word of ['Cartoon (Cartoon)', 'VS-07 3D Family Animation', 'tiktok (TikTok post)', 'lengthSeconds', 'videoResolution', 'chainLongShots', 'imageSize', 'titleCardSeconds', 'cardNarration', 'Never invent a value']) assert.ok(prompt.includes(word), word);
});

test('only checked values are taken; the rest is listed as not understood', () => {
  const d = readDescription(answer({ fields: { lengthSeconds: '120', aspectRatio: '9:16', videoResolution: '1080p', chainLongShots: 'Yes', imageSize: '8K', narratorVoice: 'girl', secondsPerShot: 'long', endCardSeconds: '40', tone: 'warm, playful', productionFormat: 'cartoon-series' }, styleId: 'VS-07', rules: 'skip', approval: 'run-all', research: 'none', extras: ['tiktok', 'YouTube Shorts', 'nothing-like-it', 'tiktok'] }), choices, styleLib);
  assert.deepEqual(d.brief, { lengthSeconds: '120', aspectRatio: '9:16', videoResolution: '1080p', chainLongShots: 'yes', narratorVoice: 'girl', tone: 'warm, playful' });
  assert.equal(d.styleId, 'VS-07');
  assert.equal(d.rules, 'skip');
  assert.equal(d.approval, 'run-all');
  assert.equal(d.research, 'none');
  assert.deepEqual(d.extras, ['tiktok', 'youtube-shorts']);
  assert.equal(d.niche, 'Cartoon');
  assert.ok(d.understood.includes('Length: 120 s') && d.understood.includes('Look: 3D Family Animation (Pixar-like)') && d.understood.includes('No niche rules'));
  assert.equal(d.ignored.length, 5);
  for (const word of ['8K', 'long', '40', 'cartoon-series', 'nothing-like-it']) assert.ok(d.ignored.some((line) => line.includes(word)), word);
});

test('a niche that is not in the Library falls back to General and is reported; the topic is required', () => {
  const d = readDescription(answer({ niche: 'Space opera' }), choices, styleLib);
  assert.equal(d.niche, 'General');
  assert.ok(d.ignored.some((line) => /Space opera/.test(line)));
  assert.equal(readDescription(answer({ niche: 'general' }), choices, styleLib).ignored.length, 0);
  assert.throws(() => readDescription(JSON.stringify({ niche: 'Cartoon' }), choices, styleLib), /what the film is about/);
  assert.throws(() => readDescription('not json', choices, styleLib), /did not answer in the form asked/);
  assert.deepEqual(readDescription('```json\n' + answer() + '\n```', choices, styleLib).brief, {});
});

test('a look written in words is kept when no style fits, and a style wins when one does', () => {
  assert.equal(readDescription(answer({ look: 'soft watercolour with warm light' }), choices, styleLib).look, 'soft watercolour with warm light');
  const both = readDescription(answer({ styleId: 'VS-07', look: 'ignored words' }), choices, styleLib);
  assert.equal(both.look, '');
  assert.equal(both.styleId, 'VS-07');
  assert.ok(readDescription(answer({ styleId: 'VS-99' }), choices, styleLib).ignored.some((line) => /VS-99/.test(line)));
});

const runLib = { ...lib, styles: [{ ...styleLib.styles[0], name: '3D', group: '3D', suitsNiches: [], variationLines: {} }] as unknown as VisualStyle[], variations: [] as StyleVariation[] };

test('a run from a description: the words on top of the niche setup, and a record of which is which', () => {
  const d = readDescription(answer({ fields: { lengthSeconds: '90', aspectRatio: '9:16', narratorVoice: 'girl', titleCardSeconds: '4', cardNarration: 'off', mustAvoid: 'scary moments' }, styleId: 'VS-07', rules: 'skip', approval: 'run-all', extras: ['tiktok'] }), choices, styleLib);
  const run = runFromDescription('A 90 second vertical cartoon for children, girl voice, no scary moments, no rules, TikTok extra, run it all', d, runLib, {}, { approvalMode: 'step-by-step', researchMode: 'none' });
  assert.equal(run.brief.topic, 'A shy hedgehog hosts a party');
  assert.equal(run.brief.lengthSeconds, '90');
  assert.equal(run.brief.aspectRatio, '9:16');
  assert.equal(run.brief.narratorVoice, 'girl');
  assert.equal(run.brief.titleCardSeconds, '4');
  assert.equal(run.brief.cardNarration, 'off');
  assert.equal(run.brief.mustAvoid, 'scary moments');
  assert.equal(run.brief.extras, 'tiktok');
  assert.equal(run.brief.visualStyle, 'polished 3D family animation look');
  assert.equal(run.styleId, 'VS-07');
  assert.equal(run.approvalMode, 'run-all');
  assert.equal(run.rules?.mode, 'none');
  // what the words did not name comes from the Cartoon setup
  assert.equal(run.brief.productionFormat, 'animated-series');
  assert.equal(run.brief.narratorSetup, 'narrator plus speaking characters');
  assert.equal(run.researchMode, 'none');
  assert.ok(run.defaulted.includes('productionFormat') && !run.defaulted.includes('lengthSeconds') && !run.defaulted.includes('aspectRatio'));
  const record = run.fromDescription!;
  assert.ok(record.text.startsWith('A 90 second'));
  assert.ok(record.fromDefault.includes('Format') && record.fromDefault.includes('Narrator setup') && !record.fromDefault.includes('Length') && !record.fromDefault.includes('Narrator voice'));
  assert.ok(record.understood.includes('Length: 90 s'));
});

test('a short description is enough: with only a topic the niche setup fills the rest', () => {
  const run = runFromDescription('a hedgehog party', readDescription(answer(), choices, styleLib), runLib, {}, { approvalMode: 'step-by-step', researchMode: 'none' });
  assert.equal(run.brief.lengthSeconds, '180');
  assert.equal(run.approvalMode, 'step-by-step');
  assert.equal(run.rules, undefined);
  assert.equal(run.fromDescription!.fromDefault.length, 9);
});

test('asking the model reads its answer through the same checks, and the editor sees the library as choices', async () => {
  const d = await askDescription(async () => answer({ fields: { lengthSeconds: '45' } }), 'a short film', choices, styleLib);
  assert.equal(d.brief.lengthSeconds, '45');
  const c = choicesOf({ niches: [{ id: 'Cartoon', name: 'Cartoon' }], styles: [], extras: [{ id: 'tiktok', name: 'TikTok post' }] });
  assert.deepEqual(c.extras.map((extra) => extra.id), ['youtube', 'tiktok']);
});
