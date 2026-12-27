import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultShotSeconds } from './defaultShotSeconds.ts';

const veo = { supported: true, options: [4, 6, 8], fallback: 8 };

test('defaultShotSeconds: project shot length snaps to the model options (APP-933)', () => {
  assert.equal(defaultShotSeconds(veo, 6), 6);
  assert.equal(defaultShotSeconds(veo, 3), 4);
  assert.equal(defaultShotSeconds(veo, 15), 8);
});
test('defaultShotSeconds: model default is used when the project has none', () => {
  assert.equal(defaultShotSeconds(veo, null, 8), 8);
  assert.equal(defaultShotSeconds(veo, undefined, 5), 4);
  assert.equal(defaultShotSeconds(veo), 8);
});
test('defaultShotSeconds: project beats model default', () => {
  assert.equal(defaultShotSeconds(veo, 4, 8), 4);
});
test('defaultShotSeconds: fixed-length model keeps its own length', () => {
  assert.equal(defaultShotSeconds({ supported: false, options: [5], fallback: 5 }, 8, 8), 5);
});
test('defaultShotSeconds: bad project value is ignored', () => {
  assert.equal(defaultShotSeconds(veo, 0, 6), 6);
  assert.equal(defaultShotSeconds(veo, NaN), 8);
});
test('defaultShotSeconds: the user default for the model beats the project and the model default', () => {
  assert.equal(defaultShotSeconds(veo, 8, 8, 4), 4);
  assert.equal(defaultShotSeconds(veo, 8, 8, 5), 4);
  assert.equal(defaultShotSeconds(veo, 4, 8, 0), 4, 'a zero user default is ignored');
  assert.equal(defaultShotSeconds({ supported: false, options: [5], fallback: 5 }, 8, 8, 4), 5, 'fixed models ignore it');
});

test('imported seconds survive the format change that arrives with the import, and a new model resets them (APP-1128)', async () => {
  const { nextImportedSecondsPin } = await import('./defaultShotSeconds.ts');
  const omni = { supported: true, options: [3, 4, 5, 6, 7, 8, 9, 10], fallback: 5 };
  const fixed = { supported: false, options: [], fallback: 8 };
  assert.deepEqual(nextImportedSecondsPin(null, { modelChanged: false, seconds: 8, config: omni }), { keep: false, pin: null });
  // The format changes right after the import: the imported 8 s stays, and stays for a second format run too.
  assert.deepEqual(nextImportedSecondsPin('fresh', { modelChanged: false, seconds: 8, config: omni }), { keep: true, pin: 'held' });
  assert.deepEqual(nextImportedSecondsPin('held', { modelChanged: false, seconds: 8, config: omni }), { keep: true, pin: 'held' });
  // The import also switched the model in the same step and that model makes 8 s: kept.
  assert.deepEqual(nextImportedSecondsPin('fresh', { modelChanged: true, seconds: 8, config: omni }), { keep: true, pin: 'held' });
  // A model change made later by the person starts from the default again.
  assert.deepEqual(nextImportedSecondsPin('held', { modelChanged: true, seconds: 8, config: omni }), { keep: false, pin: null });
  // A model that cannot make the seconds, or has a fixed length, never keeps them.
  assert.deepEqual(nextImportedSecondsPin('fresh', { modelChanged: true, seconds: 12, config: omni }), { keep: false, pin: null });
  assert.deepEqual(nextImportedSecondsPin('fresh', { modelChanged: true, seconds: 8, config: fixed }), { keep: false, pin: null });
});
