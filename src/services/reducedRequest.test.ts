import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ReplicateHttpError, keepingRequest, keepsRequest, sameRequest } from './replicateJob.ts';

const full = { prompt: 'a kite', aspect_ratio: '9:16', duration: 6, image_input: ['a', 'b'], generate_audio: false };

test('only a request that keeps the pictures, shape, length and sound is sent again (audit F-0395)', () => {
  assert.equal(keepsRequest(full, { prompt: 'a kite', width: 576, height: 1024, seconds: 6, image_urls: ['a', 'b'], generate_audio: false }), true);
  assert.equal(keepsRequest(full, { prompt: 'a kite' }), false);
  assert.equal(keepsRequest(full, { ...full, image_input: undefined, image: 'a' }), false);
  assert.deepEqual(keepingRequest([full, { prompt: 'a kite' }, full]), [full, full]);
  const refused = new ReplicateHttpError('duration must be 4 or 8', 422);
  assert.throws(() => sameRequest(refused, full, { prompt: 'a kite' }), /duration must be 4 or 8/);
});

test('a Gemini answer without a picture is not replaced by one made without the references (audit F-0394)', () => {
  const gemini = readFileSync(new URL('./geminiService.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(gemini, /\(fallback\)_/);
  assert.match(gemini, /Nothing was sent without your references/);
});
