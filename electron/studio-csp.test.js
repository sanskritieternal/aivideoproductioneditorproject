// Audit F-015 (the part that can be held without a live check): the editor page's content security policy keeps its strict parts.
// frame-src is narrowed to the World Labs viewer (the only frame the editor shows). Not changed: the wide https img/media sources (provider CDNs and custom endpoints cannot be listed), any localhost port;
// each needs a list of the hosts the app really uses and a live check before it can be narrowed or widened.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'studio.html'), 'utf8');
const policy = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html)?.[1] || '';
const directive = (name) => policy.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${name} `)) || '';

// 'wasm-unsafe-eval' only lets WebAssembly modules compile (the local depth model runs through onnxruntime-web); it does not allow eval() or inline scripts.
test('scripts run only from the app itself, with no inline or eval allowance (WebAssembly is the one addition)', () => {
  assert.equal(directive('script-src'), "script-src 'self' 'wasm-unsafe-eval'");
});

test('no plug-in objects, no other base address, forms go only to the app', () => {
  assert.equal(directive('object-src'), "object-src 'none'");
  assert.equal(directive('base-uri'), "base-uri 'self'");
  assert.equal(directive('form-action'), "form-action 'self'");
});

// Hugging Face (and its download hosts) is allowed for the one-time download of the depth model (Depth Anything V2 Small, about 99 MB).
const MODEL_HOSTS = ['https://huggingface.co', 'https://*.huggingface.co', 'https://hf.co', 'https://*.hf.co'];

test('the page may only call out to itself, to this computer and to the model download hosts', () => {
  const sources = directive('connect-src').split(/\s+/).slice(1);
  assert.ok(sources.includes("'self'"));
  for (const source of sources) {
    assert.ok(source === "'self'" || MODEL_HOSTS.includes(source) || /^(http|ws):\/\/(127\.0\.0\.1|localhost):\*$/.test(source), `connect-src opens to ${source}`);
  }
  for (const host of MODEL_HOSTS) assert.ok(sources.includes(host), `connect-src lacks ${host}`);
});

test('frames may show only the World Labs viewer, and nothing else over https', () => {
  const sources = directive('frame-src').split(/\s+/).slice(1);
  assert.deepEqual(sources, ["'self'", 'https://worldlabs.ai', 'https://*.worldlabs.ai']);
});
