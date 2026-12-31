import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildDubScript } from './voiceDub.ts';
import { splitIntoClips } from './voiceClipSplit.ts';

const page = readFileSync(new URL('../workspaces/VoiceStudioWorkspace.tsx', import.meta.url), 'utf8');

test('a one-speaker dub gives one clip for each line, so it can be placed (audit F-0108)', () => {
  const script = buildDubScript([
    { speakerId: 'a', text: 'Hello and welcome.', start: 0, end: 2 },
    { speakerId: 'a', text: 'Today we visit the farm.', start: 2, end: 4 },
  ]);
  assert.deepEqual(splitIntoClips(script.text, 'lines'), script.slots.map((slot) => slot.source));
  assert.match(page, /setText\(script\); setSplit\('lines'\)/);
});

test('the script, the clips and a running batch stay when the page is closed (audit F-0107)', () => {
  for (const name of ['text', 'split', 'clips', 'busy', 'dub']) assert.match(page, new RegExp(`useKept[^\\n]*\\('voice', '${name}'`), name);
  for (const name of ['cancel', 'batch', 'historySaved']) assert.match(page, new RegExp(`useKeptRef[^\\n]*\\('voice', '${name}'`), name);
  // History is written when the clips change, not by an effect of the page.
  assert.match(page, /const setClips =[\s\S]{0,200}saveHistory\(value\)/);
});
