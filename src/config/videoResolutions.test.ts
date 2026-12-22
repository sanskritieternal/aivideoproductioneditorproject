import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FAL_VIDEO_CATALOG } from '../services/falVideoCatalog.ts';
import { VIDEO_RESOLUTION_LADDER, fitResolution, getVideoResolutionSpec, providerResolutionToRung, resolutionChoices, resolveWantedResolution, veoStudioEngineResolutionSpec, veoStudioOnlineResolutionSpec } from './videoResolutions.ts';
import { readHubSource } from '../workspaces/project-hub/hubSource.ts';

const spec = (id: string) => {
  const found = getVideoResolutionSpec(id);
  assert.ok(found, `${id} has no resolution spec`);
  return found;
};

test('a wanted size the engine has is used as it is', () => {
  const fit = fitResolution(spec('seedance-25-t2v-fal'), '1080p');
  assert.deepEqual([fit.resolution, fit.api, fit.changed], ['1080p', '1080p', false]);
});

test('no wish means the engine default, unchanged', () => {
  const fit = fitResolution(spec('flux-3-t2v-fal'), null);
  assert.deepEqual([fit.resolution, fit.changed], ['1080p', false]);
});

test('a size the engine cannot do falls to the nearest one and says so', () => {
  const up = fitResolution(spec('grok-video'), '2160p');
  assert.deepEqual([up.resolution, up.changed], ['720p', true]);
  assert.match(up.note || '', /2160p.*720p/);
  const down = fitResolution(spec('flux-3-t2v-fal'), '480p');
  assert.equal(down.resolution, '720p');
});

test('a tie between two sizes goes to the lower one', () => {
  // 1440p sits between 1080p and 2160p on the ladder, 360 away from 1080p and 720 from 2160p: not a tie.
  // 480p between a spec that offers 720p only and 360p would tie; use an artificial spec.
  const fit = fitResolution({ options: ['720p', '2160p'], default: '720p' }, '1440p');
  assert.equal(fit.resolution, '720p', '1440p is 720 from 720p and 720 from 2160p');
});

test('the provider spelling is sent, not the rung name', () => {
  assert.equal(fitResolution(spec('ltx-23-pro'), '1440p').api, '2k');
  assert.equal(fitResolution(spec('ltx-23-pro'), '2160p').api, '4k');
  assert.equal(fitResolution(spec('minimax-h3-reference-fal'), '720p').api, '768P');
  assert.equal(fitResolution(spec('minimax-h3-reference-fal'), '2160p').api, '4K');
});

test('catalog models read their sizes from the catalog entry', () => {
  const h3 = spec('minimax-h3-fal');
  assert.deepEqual(h3.options, ['720p', '1440p', '2160p']);
  assert.equal(h3.default, '1440p', 'the catalog default 2K stays the default');
  assert.equal(fitResolution(h3, '2160p').api, '4K');
  const pixverse = spec('pixverse-v6-fal');
  assert.equal(pixverse.api?.['480p'], '540p', '540p is the nearest rung 480p');
  assert.equal(fitResolution(pixverse, null).api, '1080p');
});

test('every catalog entry with sizes has a spec whose api strings are the catalog strings', () => {
  for (const entry of FAL_VIDEO_CATALOG) {
    if (!entry.resolutions?.length) continue;
    const found = spec(entry.id);
    for (const rung of found.options) assert.ok(entry.resolutions.includes(found.api?.[rung] || ''), `${entry.id} ${rung}`);
    assert.ok(found.options.includes(found.default), `${entry.id} default`);
  }
});

test('every spec has its default among its options and only ladder rungs', () => {
  for (const id of ['grok-video', 'seedance-2-fal', 'seedance-25-i2v-fal', 'minimax-h3-reference-fal', 'wan-v27-i2v-fal', 'happy-horse-i2v-fal', 'flux-3-i2v-fal', 'pixverse-c1-ref-fal', 'ltx', 'ltx-23-fast', 'p-video', 'aurora-fal', 'h3-lipsync-fal', 'gemini-omni', 'grok-imagine-i2v-fal', 'veo', 'veo-fast']) {
    const found = spec(id);
    assert.ok(found.options.includes(found.default), id);
    for (const rung of found.options) assert.ok((VIDEO_RESOLUTION_LADDER as readonly string[]).includes(rung), `${id} ${rung}`);
  }
});

test('engines with a fixed size have no spec', () => {
  for (const id of ['kling-26', 'seedance', 'wan-i2v', 'ltx-audio', 'wan-22-5b-local', 'machgen-ltx-23-pro', 'custom-video', 'auto']) {
    assert.equal(getVideoResolutionSpec(id), null, id);
  }
});

test('provider spellings land on the right rung', () => {
  assert.equal(providerResolutionToRung('2K'), '1440p');
  assert.equal(providerResolutionToRung('4k'), '2160p');
  assert.equal(providerResolutionToRung('768P'), '720p');
  assert.equal(providerResolutionToRung('540p'), '480p');
  assert.equal(providerResolutionToRung('auto'), null);
});

test('Create Videos sends no hard-coded resolution literal', () => {
  const source = readFileSync(new URL('../workspaces/VideoGenerationWorkspace.tsx', import.meta.url), 'utf8');
  assert.equal(/resolution: '\d+[pP]'/.test(source), false, 'a literal resolution is back in the dispatch');
});

test('Veo 3.1 through Replicate keeps 720p as its default and offers 1080p', () => {
  for (const id of ['veo', 'veo-fast']) {
    assert.deepEqual([spec(id).options, spec(id).default], [['720p', '1080p'], '720p']);
    assert.equal(fitResolution(spec(id), '2160p').resolution, '1080p');
  }
});

test('VEO Studio online: only Veo 3.1 Lite has a choice, and the saved quality is its default', () => {
  assert.deepEqual(veoStudioOnlineResolutionSpec('veo-3.1-lite'), { options: ['720p', '1080p'], default: '720p' });
  assert.equal(veoStudioOnlineResolutionSpec('veo-3.1-lite', '1080p')?.default, '1080p');
  assert.equal(veoStudioOnlineResolutionSpec('omni-10', '1080p'), null, 'Omni 10 is 720p only');
});

test('VEO Studio API Engine: 1080 unless Settings says 720', () => {
  assert.equal(veoStudioEngineResolutionSpec().default, '1080p');
  assert.equal(veoStudioEngineResolutionSpec('720').default, '720p');
  assert.equal(fitResolution(veoStudioEngineResolutionSpec(), '2160p').resolution, '1080p');
});

test('a shot own size wins over the project size, and a bad value is ignored', () => {
  assert.equal(resolveWantedResolution({ videoResolution: '1080p' }, { videoResolution: '720p' }), '1080p');
  assert.equal(resolveWantedResolution({}, { videoResolution: '720p' }), '720p');
  assert.equal(resolveWantedResolution(undefined, undefined), null);
  assert.equal(resolveWantedResolution({ videoResolution: '8K' }, { videoResolution: '720p' }), '720p', 'an unknown size falls back to the project');
  assert.equal(resolveWantedResolution({ videoResolution: '8K' }, { videoResolution: 'big' }), null);
});

test('the Project Hub sends no hard-coded resolution literal when it films a shot', () => {
  const source = readHubSource();
  const from = source.indexOf('const renderVideoAttempt = async');
  const to = source.indexOf('const reviewVideoAttempt = async');
  assert.ok(from > 0 && to > from, 'the filming dispatch moved; update this test');
  assert.equal(/resolution: '\d+[pP]'/.test(source.slice(from, to)), false, 'a literal resolution is back in the Project Hub dispatch');
});

test('the picker list names what an unsupported size will use', () => {
  const labels = resolutionChoices(spec('grok-video')).map((choice) => choice.label);
  assert.deepEqual(labels, ['480p', '720p', '1080p (uses 720p)', '1440p (uses 720p)', '2160p (uses 720p)']);
  assert.deepEqual(resolutionChoices(spec('flux-3-t2v-fal')).filter((choice) => !choice.supported).map((choice) => choice.label), ['480p (uses 720p)']);
});
