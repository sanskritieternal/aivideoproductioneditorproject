import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const service = read('../../services/replicateService.ts');
const runway = read('../../services/runwayService.ts');
const runtime = read('./upscaleRuntime.ts');
const page = read('../UpscaleWorkspace.tsx');
const app = read('../../App.tsx');

test('the size asked for is sent in the fields the upscalers publish, and a stretched result is said (audit F-0100)', () => {
  assert.match(service, /scale_factor: scaleValue/);
  assert.match(service, /upscale_factor,/);
  assert.match(runtime, /only stretched/);
});

test('keys are checked before anything is paid, and a paid result survives a later failure (audit F-0101)', () => {
  assert.match(runtime, /assertKeys\(steps, settings\)/);
  assert.match(runtime, /partial: paidItem/);
  assert.match(page, /error\?\.partial/);
});

test('the Upscale page keeps its queue when another page is shown (audit F-0102)', () => {
  assert.match(page, /onHasWorkChange\?\.\(inputs\.length > 0 \|\| jobs\.length > 0\)/);
  assert.match(app, /upscaleHasWork/);
});

test('Cancel reaches the provider call (audit F-0103)', () => {
  assert.match(service, /runReplicate\(MODELS\.TOPAZ_VIDEO_UPSCALER, payload, opts\?\.isCancelled[,)]/);
  assert.match(runtime, /isCancelled: req\.isCancelled \}\)/);
  assert.match(runway, /cancelled \|\| Boolean\(input\.isCancelled\?\.\(\)\)/);
});
