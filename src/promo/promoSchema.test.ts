import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isColour, validatePromoTemplate } from './promoSchema.ts';
import { describeProblems, exampleValues, loadPromoTemplates } from './promoLoader.ts';

const valid = () => ({
  id: 'product-drop', name: 'Product Drop', category: 'ecommerce', aspect: '9:16', durationSec: 6, background: '#102030',
  fields: [
    { id: 'headline', kind: 'text', label: 'Headline', example: 'Big summer sale' },
    { id: 'brand', kind: 'color', label: 'Brand colour', example: '#FF3366' },
    { id: 'photo', kind: 'image', label: 'Product photo' },
  ],
  scenes: [
    { start: 0, end: 3, layers: [
      { kind: 'shape', x: 10, y: 10, w: 80, h: 20, radius: 3, color: '{{brand}}', animation: { type: 'fade', enter: 0.5, exit: 0.5 } },
      { kind: 'text', x: 10, y: 40, w: 80, h: 30, text: '{{headline}}', size: 9, color: '#FFFFFF', align: 'center', valign: 'middle', weight: 800, lineHeight: 1.1 },
    ] },
    { start: 3, end: 6, background: '#304050', layers: [{ kind: 'shape', x: 0, y: 80, w: 100, h: 10, color: '#FFCC00' }] },
  ],
});
type Loose = Record<string, any>;
const problemsOf = (change: (t: Loose) => void): string[] => {
  const t: Loose = valid();
  change(t);
  const result = validatePromoTemplate(t);
  return result.ok ? [] : result.problems.map((p) => `${p.path}: ${p.message}`);
};

test('a good template passes and comes back as it was', () => {
  const result = validatePromoTemplate(valid());
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.template.id, 'product-drop');
});

test('colours are #rgb, #rrggbb or #rrggbbaa; names and functions are not accepted', () => {
  for (const good of ['#fff', '#FFCC00', '#ffcc0080']) assert.ok(isColour(good), good);
  for (const bad of ['red', 'rgb(1,2,3)', '#ff', '#ggg', '', 12, null]) assert.ok(!isColour(bad), String(bad));
});

test('what is not an object, and the top-level fields, are checked', () => {
  assert.deepEqual(validatePromoTemplate(null), { ok: false, problems: [{ path: '', message: 'a template must be a JSON object' }] });
  assert.deepEqual(validatePromoTemplate([]).ok, false);
  assert.match(problemsOf((t) => { t.id = 'Product Drop'; }).join('|'), /id: id must be lower-case/);
  assert.match(problemsOf((t) => { t.name = ' '; }).join('|'), /name: name is required/);
  assert.match(problemsOf((t) => { t.category = 'games'; }).join('|'), /category: category must be one of/);
  assert.match(problemsOf((t) => { t.aspect = '1:1'; }).join('|'), /aspect: aspect must be one of/);
  assert.match(problemsOf((t) => { t.durationSec = 0; }).join('|'), /durationSec/);
  assert.match(problemsOf((t) => { t.durationSec = 500; }).join('|'), /durationSec must be at most 90/);
  assert.match(problemsOf((t) => { t.background = 'navy'; }).join('|'), /background: "navy" is not a colour/);
  assert.match(problemsOf((t) => { t.scenes = []; }).join('|'), /scenes: a template needs at least one scene/);
  assert.match(problemsOf((t) => { delete t.fields; }).join('|'), /fields: fields must be a list/);
});

test('fields: unique ids, a known kind, a label, and a colour example that is a colour', () => {
  assert.match(problemsOf((t) => { t.fields.push({ id: 'brand', kind: 'text', label: 'Again' }); }).join('|'), /fields\[3\]\.id: two fields are called "brand"/);
  assert.match(problemsOf((t) => { t.fields[0].kind = 'video'; }).join('|'), /fields\[0\]\.kind: kind must be one of/);
  assert.match(problemsOf((t) => { t.fields[0].label = ''; }).join('|'), /fields\[0\]\.label: label is required/);
  assert.match(problemsOf((t) => { t.fields[1].example = 'pink'; }).join('|'), /fields\[1\]\.example: "pink" is not a colour/);
  assert.match(problemsOf((t) => { t.fields[0].id = 'has space'; }).join('|'), /fields\[0\]\.id: id may hold/);
});

test('scenes: times in order, inside the video, and every moment is covered', () => {
  assert.match(problemsOf((t) => { t.scenes[0].end = 0; }).join('|'), /scenes\[0\]\.end: end must be after start/);
  assert.match(problemsOf((t) => { t.scenes[1].end = 9; }).join('|'), /scenes\[1\]\.end: the scene ends after the template does \(6 s\)/);
  assert.match(problemsOf((t) => { t.scenes[0].start = -1; }).join('|'), /scenes\[0\]\.start/);
  assert.match(problemsOf((t) => { t.scenes[1].end = 5; }).join('|'), /scenes: no scene covers 5\.0 s to 6\.0 s/);
  assert.match(problemsOf((t) => { t.scenes[0].end = 2; }).join('|'), /scenes: no scene covers 2\.0 s to 3\.0 s/);
  assert.equal(problemsOf((t) => { t.scenes[0].end = 4; }).length, 0, 'overlapping scenes are fine');
  assert.match(problemsOf((t) => { t.scenes[0].layers = 'none'; }).join('|'), /scenes\[0\]\.layers: layers must be a list/);
});

test('layers: kind, place inside the picture, size, and the text options', () => {
  assert.match(problemsOf((t) => { t.scenes[0].layers[0].kind = 'video'; }).join('|'), /layers\[0\]\.kind: kind must be one of text, shape, image, counter, chart/);
  assert.match(problemsOf((t) => { t.scenes[0].layers[0].x = 120; }).join('|'), /layers\[0\]\.x/);
  assert.match(problemsOf((t) => { t.scenes[0].layers[0].w = 0; }).join('|'), /layers\[0\]\.w: .*more than 0/);
  assert.match(problemsOf((t) => { t.scenes[0].layers[0].x = 40; t.scenes[0].layers[0].w = 80; }).join('|'), /runs past the right edge/);
  assert.match(problemsOf((t) => { t.scenes[0].layers[0].y = 90; t.scenes[0].layers[0].h = 20; }).join('|'), /runs past the bottom edge/);
  assert.match(problemsOf((t) => { t.scenes[0].layers[0].radius = 80; }).join('|'), /radius must be at most 50/);
  assert.match(problemsOf((t) => { t.scenes[0].layers[1].text = ''; }).join('|'), /a text layer needs text/);
  assert.match(problemsOf((t) => { t.scenes[0].layers[1].size = 0; }).join('|'), /size/);
  assert.match(problemsOf((t) => { t.scenes[0].layers[1].weight = 300; }).join('|'), /weight must be one of/);
  assert.match(problemsOf((t) => { t.scenes[0].layers[1].align = 'justify'; }).join('|'), /align must be one of/);
  assert.match(problemsOf((t) => { t.scenes[0].layers[1].valign = 'centre'; }).join('|'), /valign must be one of/);
  assert.match(problemsOf((t) => { t.scenes[0].layers[1].lineHeight = 5; }).join('|'), /lineHeight/);
});

test('animation: only the fade, with times that fit the scene', () => {
  assert.match(problemsOf((t) => { t.scenes[0].layers[0].animation = { type: 'spin' }; }).join('|'), /animation: the only animation so far is/);
  assert.match(problemsOf((t) => { t.scenes[0].layers[0].animation = { type: 'fade', enter: -1 }; }).join('|'), /animation\.enter: enter must be a number of seconds/);
  assert.match(problemsOf((t) => { t.scenes[0].layers[0].animation = { type: 'fade', exit: 10 }; }).join('|'), /animation\.exit: exit is longer than the scene \(3 s\)/);
});

test('{{field}} must name a field, a colour needs a colour field, text needs a text-like field', () => {
  assert.match(problemsOf((t) => { t.scenes[0].layers[1].text = 'Hi {{nobody}}'; }).join('|'), /text: uses \{\{nobody\}\} but the template has no field "nobody"/);
  assert.match(problemsOf((t) => { t.scenes[0].layers[1].text = '{{brand}}'; }).join('|'), /text: uses \{\{brand\}\}, which is a color field/);
  assert.match(problemsOf((t) => { t.scenes[0].layers[1].text = '{{photo}}'; }).join('|'), /which is a image field/);
  assert.match(problemsOf((t) => { t.scenes[0].layers[0].color = '{{headline}}'; }).join('|'), /color: uses \{\{headline\}\}, which is a text field, not a colour field/);
  assert.match(problemsOf((t) => { t.scenes[0].layers[0].color = '{{nobody}}'; }).join('|'), /color: uses \{\{nobody\}\} but/);
  assert.match(problemsOf((t) => { t.scenes[0].layers[0].color = '#fff {{brand}}'; }).join('|'), /one colour or one \{\{field\}\}, not a mix/);
  assert.equal(problemsOf((t) => { t.background = '{{brand}}'; }).length, 0, 'a colour field is a good background');
  assert.match(problemsOf((t) => { t.background = '{{headline}}'; }).join('|'), /background: uses \{\{headline\}\}/);
});

test('every mistake is reported at once, each with its place', () => {
  const found = problemsOf((t) => { t.name = ''; t.scenes[0].layers[0].x = -5; t.scenes[0].layers[1].text = '{{nobody}}'; t.scenes[1].background = 'x'; });
  assert.ok(found.length >= 4, found.join(' || '));
  for (const place of ['name:', 'scenes[0].layers[0].x:', 'scenes[0].layers[1].text:', 'scenes[1].background:']) assert.ok(found.some((line) => line.startsWith(place)), place);
});

test('the loader keeps good templates sorted by category then name, and reports the others without losing the good ones', () => {
  const a = { ...valid(), id: 'zeta', name: 'Zeta', category: 'saas' };
  const b = { ...valid(), id: 'alpha', name: 'Alpha', category: 'ecommerce' };
  const c = { ...valid(), id: 'beta', name: 'Beta', category: 'ecommerce' };
  const broken = { ...valid(), id: 'broken', aspect: 'square' };
  const dup = { ...valid(), id: 'alpha', name: 'Alpha again' };
  const loaded = loadPromoTemplates([{ source: 'zeta.json', data: a }, { source: 'beta.json', data: c }, { source: 'broken.json', data: broken }, { source: 'alpha.json', data: b }, { source: 'dup.json', data: dup }, { source: 'notjson.json', data: 'text' }]);
  assert.deepEqual(loaded.templates.map((t) => t.id), ['alpha', 'beta', 'zeta']);
  assert.deepEqual(loaded.problems.map((p) => p.source), ['broken.json', 'dup.json', 'notjson.json']);
  const lines = describeProblems(loaded.problems);
  assert.ok(lines.some((line) => line.startsWith('broken.json: aspect: aspect must be one of')));
  assert.ok(lines.some((line) => line === 'dup.json: id: the id "alpha" is already used by alpha.json'));
  assert.ok(lines.some((line) => line === 'notjson.json: a template must be a JSON object'));
});

test("the preview values are each field's example, or nothing", () => {
  const result = validatePromoTemplate(valid());
  assert.ok(result.ok);
  if (result.ok) assert.deepEqual(exampleValues(result.template), { headline: 'Big summer sale', brand: '#FF3366', photo: '' });
});

test('every template file that ships passes (a wrong file would be left out of the app, so this is the guard)', () => {
  const folder = path.join(path.dirname(fileURLToPath(import.meta.url)), 'templates');
  const files = fs.readdirSync(folder).filter((name) => name.endsWith('.json'));
  const raws = files.map((name) => ({ source: name, data: JSON.parse(fs.readFileSync(path.join(folder, name), 'utf8')) }));
  const loaded = loadPromoTemplates(raws);
  assert.deepEqual(describeProblems(loaded.problems), []);
  assert.equal(loaded.templates.length, files.length);
});
