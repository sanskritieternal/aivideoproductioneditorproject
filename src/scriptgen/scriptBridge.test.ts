import assert from 'node:assert/strict';
import test from 'node:test';
import {
  scriptsMatchCanonically,
  summarizeScriptText,
  toPlainScriptText,
  toProjectHubScriptText,
} from './scriptBridge.ts';

const PLAIN = [
  'INT. STUDIO - DAY',
  'Mina checks the camera.',
  '',
  'MINA',
  'Rolling.',
  '',
  'RAVI',
  'Action.',
].join('\n');

test('toProjectHubScriptText and toPlainScriptText round-trip canonically', () => {
  const hub = toProjectHubScriptText(PLAIN, { title: 'Take One', source: 'auteur' });
  assert.match(hub.text, /\[SCENE\] INT\. STUDIO - DAY/);
  assert.match(hub.text, /\[CHARACTER\] MINA\n\[DIALOGUE\] Rolling\./);
  assert.equal(hub.summary.sceneCount, 1);
  assert.equal(hub.summary.speakerCount, 2);
  assert.deepEqual(hub.summary.speakers, ['MINA', 'RAVI']);
  assert.equal(hub.summary.dialogueLineCount, 2);

  const plainAgain = toPlainScriptText(hub.text);
  assert.equal(scriptsMatchCanonically(PLAIN, hub.text), true);
  assert.equal(scriptsMatchCanonically(PLAIN, plainAgain), true);
});

test('summarizeScriptText distinguishes changed script content', () => {
  const a = summarizeScriptText(PLAIN);
  const b = summarizeScriptText(PLAIN.replace('Action.', 'Cut!'));
  assert.notEqual(a.versionHash, b.versionHash);
  assert.equal(scriptsMatchCanonically(PLAIN, PLAIN.replace('Action.', 'Cut!')), false);
});
