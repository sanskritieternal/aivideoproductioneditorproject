// Audit WP-40 (F-0384): splitting on the Sound page cuts the linked picture too.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('the Sound split takes the linked partner with it, never one on a locked track', () => {
  const source = readFileSync(new URL('./commands.ts', import.meta.url), 'utf8');
  const split = source.slice(source.indexOf("id: 'clip.split'"), source.indexOf("id: 'clip.split'") + 2200);
  assert.match(split, /linkedPartners\(clips, clip\)\.filter\(\(c\) => !lockedTrackIds\.has\(c\.trackId\)\)/);
  assert.match(split, /for \(const part of \[clip, \.\.\.partners\]\)/);
});
