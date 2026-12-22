import assert from 'node:assert/strict';
import test from 'node:test';
import type { StoryBible } from '../types';
import { EMPTY_PARTS, pageParts, partsToScript, replacesOtherScript, scriptToParts, putAsProjectScript } from './microdramaScript.ts';

const parts = { hook: 'SLAP!', escalation: 'She laughs.\n\nRain.', freeze: 'He turns.' };
const film = 'INT. HOUSE - DAY\n'.repeat(200);
const bible = (over: Partial<StoryBible> = {}): StoryBible => ({ logline: '', characters: [], plotBeats: '', script: '', productionGuidelines: '', ...over });

test('a long script from elsewhere is never cut into the three boxes', () => {
  assert.equal(scriptToParts(film), null);
  assert.deepEqual(pageParts(bible({ script: film })), EMPTY_PARTS);
});

test('a script this page wrote comes back in its three parts, and the page\'s own text comes first', () => {
  assert.deepEqual(scriptToParts(partsToScript(parts)), parts);
  assert.deepEqual(scriptToParts(partsToScript(parts).replace(/\n/g, '\r\n')), parts);
  assert.deepEqual(pageParts(bible({ script: film, microdrama: parts })), parts);
});

test('replacing another script is asked about and keeps it as a version, once', () => {
  assert.equal(replacesOtherScript(film, parts), true);
  assert.equal(replacesOtherScript('', parts), false);
  assert.equal(replacesOtherScript(partsToScript(parts), parts), false);
  const once = putAsProjectScript(bible({ script: film }), parts, new Date('2026-12-23T10:00:00Z'));
  assert.equal(once.script, partsToScript(parts));
  assert.deepEqual(once.scriptRevisions?.map((revision) => [revision.label, revision.script]), [['Before Microdrama', film]]);
  const again = putAsProjectScript({ ...once, script: film }, parts);
  assert.equal(again.scriptRevisions?.length, 1, 'the same text is not kept twice');
  assert.equal(putAsProjectScript(bible(), parts).scriptRevisions, undefined);
});
