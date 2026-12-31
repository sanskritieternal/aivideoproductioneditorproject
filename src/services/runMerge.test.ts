// Plan 109: a run's results reach their own shot, never overwrite newer work and are applied once.
import test from 'node:test';
import assert from 'node:assert/strict';
import { appendNew, mergeRun } from './runMerge.ts';

type Shot = { shotId: string; description: string; imageUrl?: string; videoUrl?: string; videoVersions?: string[]; selectedVideoIndex?: number; motionPrompt?: string; isFilming?: boolean };
const id = (shot: Shot) => shot.shotId;
const label = (shot: Shot) => shot.shotId;
const a: Shot = { shotId: 'a', description: 'a boy' };
const b: Shot = { shotId: 'b', description: 'a dog' };
const made: Shot = { ...a, videoUrl: 'file:///p/a.mp4', videoVersions: ['file:///p/a.mp4'], selectedVideoIndex: 0, motionPrompt: 'he runs', isFilming: false };

test('an untouched shot gets the clip, and applying again changes nothing', () => {
  const first = mergeRun([a, b], [made, b], [a, b], id, label);
  assert.equal(first.records[0].videoUrl, 'file:///p/a.mp4');
  assert.equal(first.records[0].motionPrompt, 'he runs');
  assert.deepEqual(first.records[1], b);
  assert.deepEqual(first.conflicts, []);
  assert.deepEqual(mergeRun([a, b], [made, b], first.records, id, label).records, first.records);
});

test('words changed during the run: the clip is only a take and is shown for review', () => {
  const result = mergeRun([a], [made], [{ ...a, description: 'a girl' }], id, label);
  assert.equal(result.records[0].videoUrl, undefined);
  assert.deepEqual(result.records[0].videoVersions, ['file:///p/a.mp4']);
  assert.equal(result.records[0].description, 'a girl');
  assert.match(result.conflicts[0].reason, /description changed/);
});

test('a clip chosen by hand meanwhile stays chosen', () => {
  const result = mergeRun([a], [made], [{ ...a, videoUrl: 'file:///p/mine.mp4' }], id, label);
  assert.equal(result.records[0].videoUrl, 'file:///p/mine.mp4');
  assert.deepEqual(result.records[0].videoVersions, ['file:///p/mine.mp4', 'file:///p/a.mp4']);
  assert.equal(result.records[0].selectedVideoIndex, 0);
});

test('a reordered list is matched by id; a deleted shot keeps its result aside', () => {
  const moved = mergeRun([a, b], [made, b], [b, a], id, label);
  assert.equal(moved.records[1].videoUrl, 'file:///p/a.mp4');
  assert.equal(moved.records[0].videoUrl, undefined);
  const gone = mergeRun([a, b], [made, b], [b], id, label);
  assert.deepEqual(gone.records, [b]);
  assert.equal(gone.orphaned[0].record.videoUrl, 'file:///p/a.mp4');
});

test('new media and cost lines are added once', () => {
  const added = appendNew([{ id: '1' }], [{ id: '1' }, { id: '2' }], [{ id: '1' }]);
  assert.deepEqual(added.map((entry) => entry.id), ['1', '2']);
  assert.equal(appendNew([{ id: '1' }], [{ id: '1' }, { id: '2' }], added), added);
});
