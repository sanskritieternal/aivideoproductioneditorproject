// Audit WP-41: with Local only on, the window refuses an online step and says why.
import test from 'node:test';
import assert from 'node:assert/strict';
import { installLocalOnlyFetch, onlineStepRefusal, setLocalOnly } from './localOnly.ts';

test('off: nothing is refused; on: another computer is, this one is not', async () => {
  let saved = false;
  const sent: string[] = [];
  (globalThis as any).window = { location: { href: 'file:///app/studio.html' }, fetch: async (url: string) => { sent.push(url); return 'ok'; }, electron: { localOnly: { get: async () => saved, set: async (value: boolean) => (saved = value) } } };
  try {
    installLocalOnlyFetch();
    assert.equal(onlineStepRefusal('https://api.fal.ai/x'), null);
    await setLocalOnly(true);
    await assert.rejects((globalThis as any).window.fetch('https://api.fal.ai/x'), /Local only is on.*api\.fal\.ai/);
    await (globalThis as any).window.fetch('http://127.0.0.1:11434/v1');
    await (globalThis as any).window.fetch('assets/a.png');
    assert.deepEqual(sent, ['http://127.0.0.1:11434/v1', 'assets/a.png']);
  } finally {
    await setLocalOnly(false);
    delete (globalThis as any).window;
  }
});
