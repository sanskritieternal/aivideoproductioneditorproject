const test = require('node:test');
const assert = require('node:assert/strict');
const { redactSecrets } = require('./redactSecrets');

test('redacts a key query parameter embedded in a logged URL, keeping the rest readable', () => {
  const input = 'Failed: https://generativelanguage.googleapis.com/upload/v1beta/files?key=AIzaSyABC123XYZ failed with 403';
  assert.equal(
    redactSecrets(input),
    'Failed: https://generativelanguage.googleapis.com/upload/v1beta/files?key=[redacted] failed with 403',
  );
});

test('redacts token/access_token/api_key/apikey/auth too, case-insensitively, among other params', () => {
  assert.equal(redactSecrets('https://x/y?foo=bar&access_token=secret123&other=1'), 'https://x/y?foo=bar&access_token=[redacted]&other=1');
  assert.equal(redactSecrets('https://x/y?TOKEN=abc'), 'https://x/y?TOKEN=[redacted]');
  assert.equal(redactSecrets('https://x/y?api_key=abc&apikey=def&auth=ghi'), 'https://x/y?api_key=[redacted]&apikey=[redacted]&auth=[redacted]');
});

test('leaves ordinary text with no key-like parameter unchanged', () => {
  assert.equal(redactSecrets('no secrets here'), 'no secrets here');
  assert.equal(redactSecrets('https://x/y?name=key&id=1'), 'https://x/y?name=key&id=1');
});

test('tolerates non-string input (e.g. an Error object) without throwing', () => {
  assert.doesNotThrow(() => redactSecrets(new Error('https://x/y?key=abc')));
});

test('redacts Bearer/Key headers and prefixed provider API keys', () => {
  assert.equal(redactSecrets('Authorization: Bearer supersecretvalue123'), 'Authorization: Bearer [redacted]');
  assert.equal(redactSecrets('Authorization: Key fal_secret_key_123456'), 'Authorization: Key [redacted]');
  assert.equal(redactSecrets('err sk-1234567890abcdef'), 'err [redacted]');
  assert.equal(redactSecrets('err AIzaSyDummyKey12345678901234'), 'err [redacted]');
  assert.equal(redactSecrets('err r8_dummyToken12345678'), 'err [redacted]');
});
