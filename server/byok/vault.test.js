const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const test = require('node:test');
const { decryptSecret, encryptSecret } = require('./vault');

const TEST_SECRET = 'unit-test-vault-secret-do-not-use-in-prod';

test('encryptSecret produces versioned v2 scrypt ciphertexts with unique salts', () => {
  const prev = process.env.BYOK_VAULT_SECRET;
  process.env.BYOK_VAULT_SECRET = TEST_SECRET;
  try {
    const a = encryptSecret('sk-example-1234567890');
    const b = encryptSecret('sk-example-1234567890');
    assert.ok(a.startsWith('v2.'));
    assert.equal(a.split('.').length, 5);
    assert.notEqual(a, b);
    assert.equal(decryptSecret(a), 'sk-example-1234567890');
    assert.equal(decryptSecret(b), 'sk-example-1234567890');
  } finally {
    if (prev === undefined) delete process.env.BYOK_VAULT_SECRET;
    else process.env.BYOK_VAULT_SECRET = prev;
  }
});

test('decryptSecret still reads legacy v1 3-part SHA-256 ciphertexts', () => {
  const prev = process.env.BYOK_VAULT_SECRET;
  process.env.BYOK_VAULT_SECRET = TEST_SECRET;
  try {
    const iv = crypto.randomBytes(12);
    const key = crypto.createHash('sha256').update(TEST_SECRET).digest();
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update('legacy-key-value', 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    const legacy = `${iv.toString('base64')}.${tag.toString('base64')}.${encrypted.toString('base64')}`;
    assert.equal(decryptSecret(legacy), 'legacy-key-value');
  } finally {
    if (prev === undefined) delete process.env.BYOK_VAULT_SECRET;
    else process.env.BYOK_VAULT_SECRET = prev;
  }
});

test('decryptSecret rejects malformed or tampered ciphertexts', () => {
  const prev = process.env.BYOK_VAULT_SECRET;
  process.env.BYOK_VAULT_SECRET = TEST_SECRET;
  try {
    assert.throws(() => decryptSecret('bad'));
    assert.throws(() => decryptSecret('v3.a.b.c.d'));
    const valid = encryptSecret('secret-value');
    const parts = valid.split('.');
    parts[4] = Buffer.from('tampered-data').toString('base64');
    assert.throws(() => decryptSecret(parts.join('.')));
  } finally {
    if (prev === undefined) delete process.env.BYOK_VAULT_SECRET;
    else process.env.BYOK_VAULT_SECRET = prev;
  }
});
