import assert from 'node:assert/strict';
import test from 'node:test';
import {
  autoFillCuesFromReviews,
  createCue,
  deleteCue,
  exportCuesJson,
  findActiveCue,
  importCuesJson,
  reorderCues,
  updateCue,
} from './cueTimelineService.ts';
import { EMPTY_CUE_TIMELINE_STATE, type CueTimelineState } from './types.ts';
import type { ShotPrompt } from '../types.ts';

const freshState = (): CueTimelineState => ({ ...EMPTY_CUE_TIMELINE_STATE, cues: [] });

test('createCue adds a cue with a generated id', () => {
  const state = createCue(freshState(), { label: 'Opening line', startSec: 2, endSec: 5 });
  assert.equal(state.cues.length, 1);
  assert.ok(state.cues[0].id.startsWith('cue-'));
  assert.equal(state.cues[0].startSec, 2);
  assert.equal(state.cues[0].endSec, 5);
});

test('createCue clamps endSec below startSec instead of throwing', () => {
  const state = createCue(freshState(), { label: 'Bad window', startSec: 10, endSec: 3 });
  assert.equal(state.cues.length, 1);
  assert.equal(state.cues[0].startSec, 10);
  assert.equal(state.cues[0].endSec, 10);
});

test('createCue clamps negative times to zero', () => {
  const state = createCue(freshState(), { label: 'Negative', startSec: -5, endSec: -1 });
  assert.equal(state.cues[0].startSec, 0);
  assert.equal(state.cues[0].endSec, 0);
});

test('updateCue patches the matching cue and re-clamps times', () => {
  let state = createCue(freshState(), { label: 'A', startSec: 0, endSec: 2 });
  const id = state.cues[0].id;
  state = updateCue(state, id, { label: 'A updated', endSec: 1, startSec: 5 });
  assert.equal(state.cues[0].label, 'A updated');
  assert.equal(state.cues[0].startSec, 5);
  assert.equal(state.cues[0].endSec, 5);
});

test('updateCue leaves other cues untouched', () => {
  let state = createCue(freshState(), { label: 'A', startSec: 0, endSec: 2 });
  state = createCue(state, { label: 'B', startSec: 3, endSec: 4 });
  const idB = state.cues[1].id;
  state = updateCue(state, idB, { label: 'B updated' });
  assert.equal(state.cues[0].label, 'A');
  assert.equal(state.cues[1].label, 'B updated');
});

test('deleteCue removes only the matching cue', () => {
  let state = createCue(freshState(), { label: 'A', startSec: 0, endSec: 2 });
  state = createCue(state, { label: 'B', startSec: 3, endSec: 4 });
  const idA = state.cues[0].id;
  state = deleteCue(state, idA);
  assert.equal(state.cues.length, 1);
  assert.equal(state.cues[0].label, 'B');
});

test('reorderCues sorts cues ascending by startSec, stably', () => {
  let state = createCue(freshState(), { label: 'Late', startSec: 10, endSec: 12 });
  state = createCue(state, { label: 'Early', startSec: 1, endSec: 2 });
  state = createCue(state, { label: 'Mid', startSec: 5, endSec: 6 });
  state = reorderCues(state);
  assert.deepEqual(state.cues.map((c) => c.label), ['Early', 'Mid', 'Late']);
});

test('findActiveCue returns the cue whose window contains the time', () => {
  const state = createCue(freshState(), { label: 'A', startSec: 0, endSec: 5 });
  const cue = findActiveCue(state.cues, 3);
  assert.equal(cue?.label, 'A');
});

test('findActiveCue returns null when no cue covers the time', () => {
  const state = createCue(freshState(), { label: 'A', startSec: 0, endSec: 5 });
  assert.equal(findActiveCue(state.cues, 10), null);
});

test('findActiveCue returns the cue with the smaller startSec when cues overlap', () => {
  let state = createCue(freshState(), { label: 'Later-start', startSec: 2, endSec: 8 });
  state = createCue(state, { label: 'Earlier-start', startSec: 0, endSec: 6 });
  const cue = findActiveCue(state.cues, 4);
  assert.equal(cue?.label, 'Earlier-start');
});

test('findActiveCue treats the end as exclusive', () => {
  const state = createCue(freshState(), { label: 'A', startSec: 0, endSec: 5 });
  assert.equal(findActiveCue(state.cues, 5), null);
});

test('exportCuesJson then importCuesJson round-trips the cues', () => {
  let state = createCue(freshState(), { label: 'A', startSec: 0, endSec: 2, note: 'hello', autoScore: 7.5 });
  state = createCue(state, { label: 'B', startSec: 3, endSec: 4 });
  const json = exportCuesJson(state);
  const imported = importCuesJson(json);
  assert.equal(imported.length, 2);
  assert.equal(imported[0].label, 'A');
  assert.equal(imported[0].note, 'hello');
  assert.equal(imported[0].autoScore, 7.5);
  assert.equal(imported[1].label, 'B');
});

test('importCuesJson returns [] for garbage input without throwing', () => {
  assert.deepEqual(importCuesJson('not json at all {{{'), []);
  assert.deepEqual(importCuesJson('null'), []);
  assert.deepEqual(importCuesJson('{"version":1}'), []);
  assert.deepEqual(importCuesJson('{"version":1,"cues":"nope"}'), []);
  assert.deepEqual(importCuesJson('{"version":1,"cues":[{"id":"x"}]}'), []);
});

test('importCuesJson drops invalid entries but keeps valid ones', () => {
  const json = JSON.stringify({
    version: 1,
    cues: [
      { id: 'good-1', label: 'Good', startSec: 0, endSec: 1 },
      { id: 'bad-1', label: 'Missing times' },
      { notAnId: true },
      42,
      null,
    ],
  });
  const imported = importCuesJson(json);
  assert.equal(imported.length, 1);
  assert.equal(imported[0].id, 'good-1');
});

const baseShot = (overrides: Partial<ShotPrompt> = {}): ShotPrompt => ({
  shot: 1,
  prompt: '',
  ...overrides,
} as unknown as ShotPrompt);

test('autoFillCuesFromReviews seeds a cue for a shot with reviews, with a derived score', () => {
  const shots: ShotPrompt[] = [
    baseShot({
      shot: 3,
      shotId: 'shot-3',
      shotLabel: 'Hero enters',
      videoReviews: [
        { videoUrl: 'a.mp4', score: 8, verdict: 'keep', scores: {} as any, frozenBackground: false, summary: '', issues: [], reviewedAt: '2026-01-01' } as any,
        { videoUrl: 'b.mp4', score: 6, verdict: 'usable', scores: {} as any, frozenBackground: false, summary: '', issues: [], reviewedAt: '2026-01-01' } as any,
      ],
    }),
  ];
  const cues = autoFillCuesFromReviews(shots);
  assert.equal(cues.length, 1);
  assert.equal(cues[0].label, 'Hero enters');
  assert.equal(cues[0].shotId, 'shot-3');
  assert.equal(cues[0].startSec, 0);
  assert.equal(cues[0].endSec, 0);
  assert.equal(cues[0].autoScore, 7);
});

test('autoFillCuesFromReviews skips a shot with no reviews or comparison', () => {
  const shots: ShotPrompt[] = [baseShot({ shot: 1, shotLabel: 'No reviews yet' })];
  const cues = autoFillCuesFromReviews(shots);
  assert.equal(cues.length, 0);
});

test('autoFillCuesFromReviews falls back to "Shot N" label and does not throw on malformed reviews', () => {
  const shots: ShotPrompt[] = [
    baseShot({ shot: 7, videoReviews: [{} as any, { score: 'nope' } as any] }),
    baseShot({ shot: 8, videoTakeComparison: { bestVideoUrl: 'x.mp4' } as any }),
  ];
  const cues = autoFillCuesFromReviews(shots);
  assert.equal(cues.length, 2);
  assert.equal(cues[0].label, 'Shot 7');
  assert.equal(cues[0].autoScore, undefined);
  assert.equal(cues[1].label, 'Shot 8');
});

test('autoFillCuesFromReviews handles an empty or malformed shotPrompts list', () => {
  assert.deepEqual(autoFillCuesFromReviews([]), []);
  assert.deepEqual(autoFillCuesFromReviews(undefined as unknown as ShotPrompt[]), []);
  assert.deepEqual(autoFillCuesFromReviews([null as unknown as ShotPrompt]), []);
});
