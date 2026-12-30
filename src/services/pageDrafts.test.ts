import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { draftProjectKey, keptValue } from './pageDrafts.ts';

test('a value stays per project, takes late results, and saves text but not pictures', () => {
  const saved = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => saved.set(k, v), removeItem: (k: string) => saved.delete(k) } });
  const film = keptValue('images', draftProjectKey('F:/Film '), 'prompt', '', true);
  film.set('a red door');
  assert.equal(keptValue('images', 'f:/film', 'prompt', '', true).get(), 'a red door');
  assert.equal(keptValue('images', 'f:/other', 'prompt', '', true).get(), '');
  assert.equal(saved.get('pageDraft:v1:images:f:/film:prompt'), '"a red door"');
  const refs = keptValue<string[]>('images', 'f:/film', 'refs', [], true);
  refs.set((list) => [...list, 'data:image/png;base64,AAAA']);
  assert.equal(refs.get().length, 1);
  assert.equal(saved.has('pageDraft:v1:images:f:/film:refs'), false);
  delete (globalThis as { localStorage?: unknown }).localStorage;
});

test('the pages that lost work now keep it outside the page', () => {
  const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
  assert.match(read('workspaces/ImageGenerationWorkspace.tsx'), /useKept\('images', 'prompt'/);
  assert.match(read('reel/ReelMakerWorkspace.tsx'), /useKept\('reel', 'scriptText'/);
  assert.match(read('workspaces/ScriptFlowWorkspace.tsx'), /useKept<ScriptFlowScene\[\]>\('scriptflow', 'scenes'/);
  assert.match(read('App.tsx'), /setDraftProject\(draftProjectKey\(/);
});
