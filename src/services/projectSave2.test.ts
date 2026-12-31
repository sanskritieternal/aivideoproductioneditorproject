// Audit WP-35: ScriptFlow work travels with the project.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readScriptFlowSaved, scriptFlowToSaved } from './scriptFlowSaved.ts';
import { createMusicVideoStore } from '../musicVideo/musicVideoStore.ts';

test('the saved scenes leave out data addresses and find the clip again in the Media Bin', () => {
  const scene = { id: 's', text: 'a', prompt: 'p', status: 'done', videoUrl: 'data:video/mp4;base64,AAAA', videoMediaId: 'm1' };
  const saved = scriptFlowToSaved('script', [scene as never], { parallel: 3 });
  assert.equal(JSON.stringify(saved).includes('data:'), false);
  assert.equal(readScriptFlowSaved(saved, [{ id: 'm1', url: 'file:///p/clip.mp4' }])!.scenes![0].videoUrl, 'file:///p/clip.mp4');
  assert.equal(readScriptFlowSaved(undefined), null);
});

test('a music video plan is kept per project and does not show in the next one (F-0232)', () => {
  const kept = new Map<string, string>();
  let project = 'a';
  const store = createMusicVideoStore({ drafts: { read: (key: string) => kept.get(key) ?? null, write: (text: string, key: string) => { kept.set(key, text); } }, project: () => project } as never);
  const studio = { context: { getState: () => ({ mediaItems: [{ id: 'song' }], extras: {} }) } } as never;
  kept.set('a', JSON.stringify({ songId: 'song', shots: [], sections: [], lines: [] }));
  store.actions.restore(studio);
  assert.equal(store.getState().songId, 'song');
  project = 'b';
  store.actions.restore(studio);
  assert.ok(!store.getState().songId);
});
