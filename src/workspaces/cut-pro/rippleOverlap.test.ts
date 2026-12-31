// Audit WP-40 (F-0477): Ripple Overwrite with a shorter shot never lays one sound over another.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rippleOverwrite } from './editOps.ts';

const clip = (id: string, trackId: string, start: number, end: number) => ({ id, mediaId: id, trackId, start, end, duration: end - start, sourceIn: 0, sourceOut: end - start });
const tracks = [{ id: 'v1', type: 'video' as const, isLocked: false }, { id: 'a1', type: 'audio' as const, isLocked: false }];
const run = (audio: ReturnType<typeof clip>[]) => {
  const result = rippleOverwrite([clip('v-one', 'v1', 0, 5), clip('v-two', 'v1', 5, 10), ...audio], tracks, 'v1', { mediaId: 'new', mediaType: 'video', sourceIn: 0, sourceOut: 1 } as never, 6, () => 'n');
  assert.ok(result.ok);
  return result as Extract<typeof result, { ok: true }>;
};
const where = (result: ReturnType<typeof run>, id: string) => [result.clips.find((c) => c.id === id)!.start, result.clips.find((c) => c.id === id)!.end];

test('a long clip that stays is not covered: the later one stops at its end, and the edit says so', () => {
  const result = run([clip('music', 'a1', 0, 12), clip('effect', 'a1', 12, 20)]);
  assert.deepEqual(where(result, 'music'), [0, 12]);
  assert.deepEqual(where(result, 'effect'), [12, 20]);
  assert.match(result.note || '', /nothing overlaps/);
});

test('with room, the other track ripples by the whole difference as before', () => {
  const result = run([clip('effect', 'a1', 12, 20)]);
  assert.deepEqual(where(result, 'effect'), [8, 16]);
  assert.equal(result.note, undefined);
});
