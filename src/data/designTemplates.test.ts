import test from 'node:test';
import assert from 'node:assert/strict';
import { DESIGN_TEMPLATES, buildDesignFromTemplate, fitTextSize, designLineHeight } from './designTemplates.ts';
import { bannedWordsIn, brandHex, brandPictureRules, cleanBrandIdentity, contrastRatio, readableOn } from '../services/brandIdentity.ts';
import { cleanBrandKits, createBrandKit, setBrandIdentity } from '../services/brandKits.ts';
import { designToSvg, placePicture } from '../services/designRender.ts';

const BRANDS = [undefined, { colours: { main: '#FFD400', accent: '#FFFFFF', background: '#FFFFFF', text: '#FFFFAA' }, headingFont: 'strong' }, { colours: { main: '#101010', second: '#333333', background: '#000000', text: '#111111' } }];

test('there are 15 to 20 templates with their own ids, Hindi ones among them, and every box is on the canvas', () => {
  assert.ok(DESIGN_TEMPLATES.length >= 15 && DESIGN_TEMPLATES.length <= 20, String(DESIGN_TEMPLATES.length));
  assert.equal(new Set(DESIGN_TEMPLATES.map((t) => t.id)).size, DESIGN_TEMPLATES.length);
  assert.ok(DESIGN_TEMPLATES.filter((t) => /[\u0900-\u097F]/.test(t.sample.headline)).length >= 4);
  for (const template of DESIGN_TEMPLATES) for (const layer of template.layers) if (layer.kind === 'text') assert.ok(layer.x >= 0 && layer.y >= 0 && layer.x + layer.w <= 100 && layer.y + layer.h <= 100, template.id);
});

test('every text of every template can be read on what is behind it, with any brand colours, and fits its box', () => {
  for (const identity of BRANDS) for (const template of DESIGN_TEMPLATES) {
    const design = buildDesignFromTemplate(template, { identity, picture: { url: 'x.png' }, logo: { url: 'l.png' } });
    template.layers.filter((l) => l.kind === 'text').forEach((layer) => {
      if (layer.kind !== 'text' || !template.sample[layer.slot]) return;
      const made = design.elements.find((e) => e.type === 'text' && e.text === template.sample[layer.slot]);
      assert.ok(made, `${template.id} ${layer.slot}`);
      const panel = layer.on === 'background' ? design.background : design.elements.filter((e) => e.type === 'shape' && e.zIndex < made!.zIndex && e.x <= made!.x && e.x + e.width >= made!.x + made!.width).pop()?.fill;
      assert.ok(panel && contrastRatio(panel, made!.color!) >= 4.5, `${template.id} ${layer.slot} ${panel} ${made!.color}`);
      assert.ok(made!.fontSize! * designLineHeight(made!.text!) <= made!.height + 1, `${template.id} ${layer.slot} is higher than its box`);
    });
  }
});

test('long words make the text smaller instead of running out of the box; a missing picture or logo leaves no hole', () => {
  assert.ok(fitTextSize('Short', 800, 200, 160, 'Arial') > fitTextSize('A much longer headline that needs several lines to be read', 800, 200, 160, 'Arial'));
  assert.ok(fitTextSize('Donaudampfschifffahrtsgesellschaft', 400, 400, 160, 'Arial') < 25);
  const design = buildDesignFromTemplate(DESIGN_TEMPLATES.find((t) => t.id === 'post-product')!, { words: { button: '' } });
  assert.equal(design.elements.some((e) => e.type === 'image' || e.name === 'Button'), false);
});

test('a brand kit keeps its identity, drops what is wrong, and old kits open unchanged', () => {
  const kit = createBrandKit('Asha Foods', [], 'kit-aaa');
  assert.equal('identity' in cleanBrandKits([kit])[0], false);
  const changed = setBrandIdentity(kit, { colours: { main: 'f80' as string, text: 'red' }, headingFont: 'nope', tone: ' warm ', bannedWords: ['Cheap', 'cheap', ''] });
  assert.deepEqual(cleanBrandKits([changed])[0].identity, { colours: { main: '#FF8800' }, tone: 'warm', bannedWords: ['Cheap'] });
  assert.equal('identity' in setBrandIdentity(changed, { colours: {}, tone: '', bannedWords: [] }), false);
  assert.equal(cleanBrandIdentity([]), undefined);
  assert.equal(brandHex('#12345'), undefined);
});

test('banned words are found as whole words, in Hindi too', () => {
  assert.deepEqual(bannedWordsIn('A Cheap price. Freedom!', ['cheap', 'free', 'best ever']), ['cheap']);
  assert.deepEqual(bannedWordsIn('यह सबसे सस्ता है', ['सस्ता', 'सस्']), ['सस्ता']);
  assert.match(brandPictureRules({ colours: { main: '#FF8800' } }), /#FF8800 \(main\).*No text/);
  assert.equal(readableOn('#FFFFFF', '#FFFF00'), '#111111');
});

test('the SVG holds real text and shapes, and escapes what the user typed', () => {
  const design = buildDesignFromTemplate(DESIGN_TEMPLATES.find((t) => t.id === 'post-offer')!, { words: { headline: 'Tea & <b>cake</b>' } });
  const svg = designToSvg(design, {}, (_e, text) => text.length * 10);
  assert.match(svg, /Tea &amp; &lt;b&gt;cake/);
  assert.match(svg, /<ellipse/);
  assert.doesNotMatch(svg, /<b>/);
  assert.deepEqual(placePicture({ width: 100, height: 100 }, { width: 200, height: 100 }, 'contain'), { width: 100, height: 50 });
  assert.deepEqual(placePicture({ width: 100, height: 100 }, { width: 200, height: 100 }, undefined), { width: 200, height: 100 });
});
