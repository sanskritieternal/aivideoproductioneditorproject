import test from 'node:test';
import assert from 'node:assert/strict';
import { validatePromoTemplate, MOTION_MAX_SECONDS } from '../promo/promoSchema.ts';
import { checkContrast } from '../promo/promoContrast.ts';
import { applyChanges, changeByWords, describeChange, type SceneData } from './change.ts';
import { boundsOf, cutOut } from './cutOut.ts';
import { cleanFilm, filmProblems, filmSeconds, filmTemplate, filmTrack, newFilm, pictureKey, sceneLayers, scenesToDraw, scenesToSpeak } from './film.ts';
import { MOTION_LOOKS } from './looks.ts';
import { buildPlanPrompt, parsePlan, parseTalkPlan, unknownFigures } from './plan.ts';
import type { Beat, MotionFilm } from './motionTypes.ts';

const beat = (more: Partial<Beat> = {}): Beat => ({ show: 'words', heading: 'Sales doubled this year', detail: 'More shops, more towns', say: 'Our sales doubled.', picture: '', values: [], labels: [], prefix: '', suffix: '', ...more });
const BEATS: Beat[] = [
  beat(), beat({ show: 'list', detail: 'Plan the route\nPack the boxes\nDrive at night' }), beat({ show: 'picture', picture: 'a red van' }), beat({ show: 'number', values: [48.5], suffix: '%' }),
  beat({ show: 'bars', values: [12, 24, 48], labels: ['2024', '2025', '2026'], prefix: '₹', heading: 'बिक्री हर साल दोगुनी हुई' }), beat({ show: 'line', values: [3, 9, 4, 12] }), beat({ show: 'pie', values: [60, 30, 10], labels: ['Road', 'Rail', 'Air'], suffix: '%' }),
];
const film = (more: Partial<MotionFilm> = {}): MotionFilm => ({ ...newFilm('f'), approved: true, text: 'Sales doubled', scenes: BEATS.map((entry, i) => ({ id: `s${i}`, seconds: 4, beat: entry })), pictures: { 's2:own': { name: 'van', url: 'data:' } }, ...more });

test('every kind of beat in every look and shape is a valid, readable scene', () => {
  for (const look of MOTION_LOOKS) for (const aspect of ['16:9', '9:16'] as const) {
    const template = filmTemplate(film({ look: look.id, aspect }));
    const checked = validatePromoTemplate(template, MOTION_MAX_SECONDS);
    assert.deepEqual(checked.ok ? [] : checked.problems, [], `${look.id} ${aspect}`);
    assert.deepEqual(checkContrast(template, {}), [], `${look.id} ${aspect}`);
    // Nothing is laid where captions go, except the background.
    for (const scene of template.scenes) for (const layer of scene.layers) assert.ok(layer.y + layer.h <= 86, `${look.id} ${aspect} ${layer.id}`);
    for (const scene of template.scenes) assert.equal(new Set(scene.layers.map((layer) => layer.id)).size, scene.layers.length);
  }
  assert.deepEqual(filmProblems(film()), []);
});

test('a scene is as long as its voice, and the voice stays with its scene when scenes move', () => {
  const spoken = film();
  spoken.scenes[1].voice = { url: 'b', duration: 6, words: [], text: spoken.scenes[1].beat.say };
  spoken.scenes[0].voice = { url: 'a', duration: 2, words: [], text: spoken.scenes[0].beat.say };
  assert.equal(filmSeconds(spoken), 2.7 + 6.7 + 5 * 4);
  assert.deepEqual(filmTrack(spoken)?.clips.map((clip) => [clip.url, clip.offset]), [['a', 0.25], ['b', 2.95]]);
  spoken.scenes.reverse();
  assert.deepEqual(filmTrack(spoken)?.clips.map((clip) => [clip.url, clip.offset]), [['b', 20.25], ['a', 26.95]]);
  const last = spoken.scenes[6];
  last.beat = { ...last.beat, say: 'Other words' };
  assert.equal(filmTrack(spoken)?.clips.length, 1, 'a changed text drops its old voice');
  assert.ok(scenesToSpeak(spoken).includes(last));
});

test('a picture drawn for one look is drawn again for the other, but shows until then', () => {
  const one = film({ pictures: { 's2:clean': { name: '', url: 'u' } }, look: 'collage' });
  assert.equal(pictureKey(one, one.scenes[2]), 's2:clean');
  assert.deepEqual(scenesToDraw(one).map((scene) => scene.id), ['s2']);
  assert.deepEqual(scenesToDraw({ ...one, look: 'clean' }), []);
  one.scenes[2].beat.useProduct = true; one.pictures.product = { name: 'p', url: 'v' };
  assert.equal(pictureKey(one, one.scenes[2]), 'product');
});

test('the plan is read, and a chart without figures becomes words', () => {
  const plan = parsePlan('Here you are:\n```json\n{"title":"T","beats":[{"show":"bars","heading":"A","values":["1,200",3]},{"show":"pie","heading":"B"},{"nothing":1},{"show":"dance","say":"C","seconds":900}]}\n```');
  assert.deepEqual(plan.scenes.map((scene) => [scene.beat.show, scene.beat.values, scene.seconds]), [['bars', [1200, 3], 4], ['words', [], 4], ['words', [], 60]]);
  assert.throws(() => parsePlan('Sorry, no.'), /Try again/);
  assert.match(buildPlanPrompt({ from: 'product', text: 'Lamp', language: 'Hindi', count: 5, seconds: 30 }), /useProduct/);
});

test('figures the material does not hold are named until the user confirms them', () => {
  const claimed = beat({ show: 'bars', values: [12, 24], labels: ['2024', '2025'], say: 'It grew by 1,200 units.' });
  assert.deepEqual(unknownFigures(claimed, 'In 2024 we sold 12, in 2025 २४.'), ['1200']);
  assert.deepEqual(unknownFigures({ ...claimed, confirmed: ['1200'] }, 'In 2024 we sold 12, in 2025 २४.'), []);
});

test('the beats of a talking video follow its sentences, without gaps, to its end', () => {
  const words = 'One two. Three four. Five six. Seven eight.'.split(' ').map((text, i) => ({ text, start: i + 0.5, end: i + 1.2 }));
  const plan = parseTalkPlan('{"beats":[{"heading":"A","from":1,"to":1},{"heading":"B","from":3,"to":3},{"heading":"C","from":3,"to":4}]}', words, 9);
  assert.deepEqual(plan.scenes.map((scene) => [scene.beat.heading, scene.seconds, scene.beat.say]), [['A', 4.4, 'One two. Three four.'], ['B', 2, 'Five six.'], ['C', 2.6, 'Seven eight.']]);
  const talk = film({ scenes: plan.scenes, pictures: {}, talk: { name: 'v', url: 'x', duration: 9, words } });
  assert.equal(filmSeconds(talk), 9);
  assert.equal(filmTrack(talk)?.lines.length, 4);
});

const data = (): SceneData => ({ seconds: 4, background: '#F8FAFC', layers: sceneLayers(film(), film().scenes[4]) });
const frame = { aspect: '16:9' as const, fields: [] };
test('"make the bars gold" changes the bars only, and says so', async () => {
  const prompts: string[] = [];
  const done = await changeByWords(data(), frame, 'make the bars gold', async (prompt) => { prompts.push(prompt); return '{"changes":[{"layer":"chart","set":{"color":"#D4AF37"}}]}'; });
  assert.deepEqual(done.changed, ['Bars: colour #1D4ED8 to #D4AF37']);
  assert.deepEqual(done.scene.layers.filter((layer) => layer.id !== 'chart'), data().layers.filter((layer) => layer.id !== 'chart'));
  assert.match(prompts[0], /make the bars gold/);
});

test('a wrong answer is asked again with its mistakes, and never reaches the scene', async () => {
  const replies = ['{"changes":[{"layer":"chart","set":{"enter":{"move":"explode","seconds":1}}}]}', '{"changes":[{"layer":"chart","set":{"enter":{"move":"pop","seconds":1}}},{"add":{"kind":"shape","x":1,"y":1,"w":5,"h":5,"color":"#111111","id":"chart","name":"Dot"},"before":"chart"},{"layer":"heading","remove":true},{"scene":{"seconds":6}}]}'];
  const prompts: string[] = [];
  const done = await changeByWords(data(), frame, 'x', async (prompt) => { prompts.push(prompt); return replies[prompts.length - 1]; });
  assert.match(prompts[1], /explode|must be one of/);
  assert.deepEqual(done.changed, ['Scene: 4 s to 6 s', 'Title: removed', 'Dot: added', 'Bars: way in nothing to pop, 1 s']);
  await assert.rejects(changeByWords(data(), frame, 'x', async () => replies[0]), /as it was/);
  await assert.rejects(changeByWords(data(), frame, 'x', async () => '{"changes":[],"reason":"A scene has no smell."}'), /no smell/);
  assert.ok(applyChanges(data(), { ...frame, fixedSeconds: true }, '{"changes":[{"scene":{"seconds":9}}]}').faults.length);
  assert.deepEqual(describeChange(data(), data()), []);
});

test('a plain background is cut away from the edges; white inside the subject stays', () => {
  const w = 20, h = 20;
  const pixels = new Uint8ClampedArray(w * h * 4).fill(255);
  for (let y = 5; y < 15; y += 1) for (let x = 5; x < 15; x += 1) if (y < 7 || y > 12 || x < 7 || x > 12) pixels.set([200, 0, 0], (y * w + x) * 4);
  assert.equal(cutOut(pixels, w, h), 0.75);
  assert.deepEqual([pixels[3], pixels[(10 * w + 10) * 4 + 3], pixels[(6 * w + 6) * 4 + 3]], [0, 255, 255]);
  assert.deepEqual(boundsOf(pixels, w, h), { x: 5, y: 5, w: 10, h: 10 });
  const busy = new Uint8ClampedArray(w * h * 4).map((_, i) => (i % 4 === 3 ? 255 : (i * 37) % 255));
  assert.equal(cutOut(busy, w, h), 0);
});

test('a saved film comes back; a damaged one loses only what is damaged', () => {
  const saved = JSON.parse(JSON.stringify(film({ name: 'N', look: 'night', updatedAt: 5 })));
  assert.deepEqual(cleanFilm(saved), film({ name: 'N', look: 'night', updatedAt: 5 }));
  saved.scenes[1] = null; saved.look = 'gone'; saved.pictures.bad = 4;
  assert.deepEqual([cleanFilm(saved)?.scenes.length, cleanFilm(saved)?.look, Object.keys(cleanFilm(saved)?.pictures ?? {})], [6, 'clean', ['s2:own']]);
  assert.equal(cleanFilm({}), null);
});
