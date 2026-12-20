import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CONVERT_MODELS,
  DETAILED_LIMITS,
  DEFAULT_DETAILED_LIMIT,
  buildRequest,
  checkPicture,
  convertToSvg,
  detailedActualCost,
  detailedMaxCost,
  formatDollars,
  isSvgPicture,
  type ConvertDeps,
} from './convertToSvg.ts';

const svgText = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1"/></svg>';

test('the three Detailed limits show the most each can cost', () => {
  assert.deepEqual(DETAILED_LIMITS, [4000, 10000, 30720]);
  assert.equal(DEFAULT_DETAILED_LIMIT, 10000);
  assert.equal(formatDollars(detailedMaxCost(4000)), '$0.40');
  assert.equal(formatDollars(detailedMaxCost(10000)), '$1.00');
  assert.equal(formatDollars(detailedMaxCost(30720)), '$3.07');
});

test('the actual Detailed cost comes from output_tokens', () => {
  assert.equal(formatDollars(detailedActualCost(2500) as number), '$0.25');
  assert.equal(detailedActualCost(0), 0);
  assert.equal(detailedActualCost(undefined), undefined);
});

test('the request bodies: Standard takes only the picture, Detailed always carries max_tokens', () => {
  assert.deepEqual(buildRequest('standard', 'data:image/png;base64,AA', {}), { image_url: 'data:image/png;base64,AA' });
  const detailed = buildRequest('detailed', 'data:image/png;base64,AA', {});
  assert.equal(detailed.max_tokens, 10000);
  assert.equal(detailed.image_url, 'data:image/png;base64,AA');
  assert.equal(buildRequest('detailed', 'u', { tokenLimit: 4000 }).max_tokens, 4000);
  // an odd limit is never passed through: it falls to an allowed one
  assert.equal(buildRequest('detailed', 'u', { tokenLimit: 999999 }).max_tokens, 30720);
  assert.equal(buildRequest('detailed', 'u', { tokenLimit: NaN }).max_tokens, 10000);
  assert.equal(buildRequest('detailed', 'u', { temperature: 0.2 }).temperature, 0.2);
  assert.ok(!('enable_safety_checker' in buildRequest('standard', 'u', {})));
});

test('the models are the two the plan names', () => {
  assert.equal(CONVERT_MODELS.standard.endpoint, 'fal-ai/recraft/vectorize');
  assert.equal(CONVERT_MODELS.detailed.endpoint, 'baidu/unlimited-svg');
});

test('picture limits: too small is refused, too big is shrunk, fine is used as is', () => {
  const fine = checkPicture({ width: 1024, height: 768, bytes: 200_000, mimeType: 'image/png' });
  assert.deepEqual(fine, { ok: true, action: 'use' });
  const small = checkPicture({ width: 200, height: 900, bytes: 1000, mimeType: 'image/png' });
  assert.equal(small.ok, false);
  const huge = checkPicture({ width: 6000, height: 4000, bytes: 1_000_000, mimeType: 'image/png' });
  assert.ok(huge.ok && huge.action === 'shrink' && huge.maxSide <= 4095);
  const heavy = checkPicture({ width: 2000, height: 2000, bytes: 9_000_000, mimeType: 'image/jpeg' });
  assert.ok(heavy.ok && heavy.action === 'shrink');
  const megapixels = checkPicture({ width: 4000, height: 4000, bytes: 1_000_000, mimeType: 'image/png' });
  assert.ok(megapixels.ok && megapixels.action === 'shrink' && megapixels.maxSide * megapixels.maxSide < 16_000_000);
});

test('a picture that is not PNG, JPEG or WebP is re-encoded; an SVG source is refused with a reason', () => {
  const bmp = checkPicture({ width: 800, height: 800, bytes: 1000, mimeType: 'image/bmp' });
  assert.ok(bmp.ok && bmp.action === 'shrink');
  const svg = checkPicture({ width: 800, height: 800, bytes: 1000, mimeType: 'image/svg+xml' });
  assert.equal(svg.ok, false);
});

const deps = (over: Partial<ConvertDeps> = {}): ConvertDeps & { calls: Array<{ model: string; input: Record<string, any> }> } => {
  const calls: Array<{ model: string; input: Record<string, any> }> = [];
  return {
    calls,
    run: async (model, input) => { calls.push({ model, input }); return { image: { url: 'https://v3.fal.media/files/x/out.svg', content_type: 'image/png' }, output_tokens: 3000 }; },
    download: async () => svgText,
    ...over,
  };
};

test('Standard: one call to Recraft, the result is downloaded and checked by its content, not its content_type', async () => {
  const d = deps();
  const result = await convertToSvg({ imageUrl: 'data:image/png;base64,AA', choice: 'standard' }, d);
  assert.equal(d.calls.length, 1);
  assert.equal(d.calls[0].model, 'fal-ai/recraft/vectorize');
  assert.match(result.svg, /<rect/);
  assert.equal(result.incomplete, false);
  assert.equal(result.costUsd, 0.01);
  assert.equal(result.model, 'fal-ai/recraft/vectorize');
});

test('Detailed: max_tokens is sent, the cost comes from output_tokens, a run that reached the limit is flagged incomplete', async () => {
  const d = deps();
  const result = await convertToSvg({ imageUrl: 'u', choice: 'detailed', tokenLimit: 4000 }, d);
  assert.equal(d.calls[0].input.max_tokens, 4000);
  assert.equal(result.costUsd, 0.3);
  assert.equal(result.incomplete, false);
  const capped = await convertToSvg({ imageUrl: 'u', choice: 'detailed', tokenLimit: 4000 }, deps({ run: async () => ({ image: { url: 'https://x.test/o.svg' }, output_tokens: 4000 }) }));
  assert.equal(capped.incomplete, true);
});

test('a hostile result is cleaned before it is returned; a result that is not SVG fails with a sentence', async () => {
  const hostile = await convertToSvg({ imageUrl: 'u', choice: 'standard' }, deps({ download: async () => '<svg xmlns="http://www.w3.org/2000/svg" onload="x()"><script>1</script><rect width="1" height="1"/></svg>' }));
  assert.doesNotMatch(hostile.svg, /script|onload/);
  await assert.rejects(convertToSvg({ imageUrl: 'u', choice: 'standard' }, deps({ download: async () => '\u0089PNG....' })), /not an SVG/i);
});

test('no answer from fal is a clear error and nothing is downloaded', async () => {
  let downloaded = false;
  await assert.rejects(
    convertToSvg({ imageUrl: 'u', choice: 'standard' }, deps({ run: async () => ({}), download: async () => { downloaded = true; return ''; } })),
    /no picture/i,
  );
  assert.equal(downloaded, false);
});

test('only an https result address is downloaded', async () => {
  await assert.rejects(
    convertToSvg({ imageUrl: 'u', choice: 'standard' }, deps({ run: async () => ({ image: { url: 'file:///C:/secret' } }) })),
    /address/i,
  );
});

test('isSvgPicture tells an SVG result apart from a raster picture, by its data URL or its saved file name', () => {
  assert.equal(isSvgPicture({ url: 'data:image/svg+xml;base64,AAAA' }), true);
  assert.equal(isSvgPicture({ url: 'data:image/svg+xml;charset=utf-8,<svg/>' }), true);
  assert.equal(isSvgPicture({ name: 'poster.svg' }), true);
  assert.equal(isSvgPicture({ name: 'poster.SVG' }), true);
  assert.equal(isSvgPicture({ url: 'data:image/png;base64,AAAA' }), false);
  assert.equal(isSvgPicture({ url: 'blob:http://localhost/abc', name: 'poster.png' }), false);
  assert.equal(isSvgPicture(null), false);
  assert.equal(isSvgPicture(undefined), false);
  assert.equal(isSvgPicture({}), false);
});
