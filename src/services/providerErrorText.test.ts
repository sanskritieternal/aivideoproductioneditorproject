import test from 'node:test';
import assert from 'node:assert/strict';
import { explainFailure, readableProviderError, shotFailureMessage, READABLE_ERROR_MAX , chargeNote } from './providerErrorText.ts';

test("a child-safety refusal says what it is and drops the advice about references and sketches", () => {
  const raw = 'The prompt or image involves a minor (a child or teenager). (PUBLIC_ERROR_MINOR)';
  const banner = shotFailureMessage(raw);
  assert.match(banner, /child-safety rule/);
  assert.ok(!/sketching/.test(banner));
  assert.equal(readableProviderError(banner).message, banner, 'the banner is shown whole');
  const card = readableProviderError(new Error(raw));
  assert.match(card.message, /^The model's child-safety rule/);
  assert.equal(card.detail, 'Child safety');
  assert.equal(shotFailureMessage('Something odd happened..'), 'Failed to generate shot: Something odd happened.');
});

test('a JSON error body becomes its message, with the code and status as detail', () => {
  const out = readableProviderError('{"error":{"code":400,"message":"stand-in: simulated provider error","status":"INVALID_ARGUMENT"}}');
  assert.equal(out.message, 'stand-in: simulated provider error');
  assert.equal(out.detail, 'HTTP 400 · INVALID_ARGUMENT');
});

test('words before the JSON are kept as detail and an Error object is read', () => {
  const out = readableProviderError(new Error('Gemini API error: {"error":{"code":429,"message":"Quota exceeded for this project.","status":"RESOURCE_EXHAUSTED"}}'));
  assert.equal(out.message, 'Quota exceeded for this project.');
  assert.equal(out.detail, 'Gemini API error · HTTP 429 · RESOURCE_EXHAUSTED');
});

test('a body wrapped inside another message is unwrapped', () => {
  const inner = JSON.stringify({ error: { code: 503, message: 'The model is overloaded.', status: 'UNAVAILABLE' } });
  const out = readableProviderError(JSON.stringify({ error: { code: 500, message: inner } }));
  assert.equal(out.message, 'The model is overloaded.');
  assert.match(out.detail, /503/);
});

test('plain text is kept, flattened and shortened', () => {
  assert.deepEqual(readableProviderError('  Not   enough\ncredits '), { message: 'Not enough credits', detail: '' });
  const long = readableProviderError('x'.repeat(500));
  assert.equal(long.message.length, READABLE_ERROR_MAX);
  assert.ok(long.message.endsWith('…'));
});

test('a long JSON message is shortened and broken JSON falls back to the text', () => {
  const out = readableProviderError(JSON.stringify({ error: { message: 'y'.repeat(400) } }));
  assert.equal(out.message.length, READABLE_ERROR_MAX);
  assert.equal(readableProviderError('oops {not json').message, 'oops {not json');
  assert.deepEqual(readableProviderError(''), { message: '', detail: '' });
  assert.deepEqual(readableProviderError(null), { message: '', detail: '' });
});

test('a program on this computer that is not running is said in plain words, with the VEO Studio engine named (APP-921)', () => {
  const veo = readableProviderError('Failed to generate: connect ECONNREFUSED 127.0.0.1:38108');
  assert.match(veo.message, /VEO Studio's local engine is not running/);
  assert.match(veo.message, /hosted VEO Studio model/);
  assert.equal(veo.detail, 'connection refused · port 38108');
  const other = readableProviderError(new Error('fetch failed: connect ECONNREFUSED ::1:8188'));
  assert.match(other.message, /Nothing is listening on port 8188/);
  assert.equal(readableProviderError('connect ECONNREFUSED 10.0.0.5:80').message, 'connect ECONNREFUSED 10.0.0.5:80', 'another machine is left as the provider said it');
});

test('a web page where text was expected is shown by its title (a 502 from a hosted service)', () => {
  const page = '<html> <head><title>502 Bad Gateway</title></head> <body><center><h1>502 Bad Gateway</h1></center><hr></body></html>';
  const shown = readableProviderError(`Failed to generate shot: VEO Studio images (hosted) returned HTTP 502: ${page}`);
  assert.match(shown.message, /502 Bad Gateway/);
  assert.ok(!/<html|<center/i.test(shown.message));
  assert.equal(shown.detail, 'HTTP 502');
});

test('a full queue and a polling limit are explained, without the advice about references', () => {
  for (const [raw, expected] of [
    ['VEO Studio images (hosted) returned HTTP 429: You already have 4 images in progress. Wait for one to finish.', /as many at once as it allows/],
    ['The custom video server did not finish before the polling limit.', /stopped waiting/],
  ] as const) {
    const banner = shotFailureMessage(raw);
    assert.match(banner, expected);
    assert.ok(!/sketching/.test(banner));
    assert.ok(banner.length <= READABLE_ERROR_MAX);
    assert.equal(readableProviderError(banner).message, banner);
  }
  assert.match(shotFailureMessage('Blocked by the safety filter'), /Try removing complex references/);
});

test('a missing key is named as such, not as an unknown cause', () => {
  const advice = explainFailure('API Key is missing. Please enter your Google Gemini API Key in the settings.');
  assert.equal(advice.title, 'Key missing');
  assert.match(advice.nextStep, /Settings/);
});

test('a failure says whether it cost money only as far as that is known (audit WP-42)', () => {
  assert.equal(chargeNote('The fal.ai API key is missing.'), 'Nothing was charged.');
  assert.equal(chargeNote('HTTP 401 unauthorized'), 'Nothing was charged.');
  assert.match(chargeNote('The video did not finish before the polling limit was reached.'), /may have been charged/);
  assert.match(chargeNote('something odd happened'), /may have been charged/);
});
