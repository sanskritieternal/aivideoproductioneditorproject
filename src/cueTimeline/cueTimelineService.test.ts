import assert from 'node:assert/strict';
import test from 'node:test';
import {
  autoFillCuesFromReviews,
  createCue,
  createCueFromSelection,
  deleteCue,
  exportCuesJson,
  findActiveCue,
  findActiveCues,
  findActiveCuesWithBuffers,
  getVisibilityWindow,
  groupCuesByCategory,
  importCuesJson,
  realignCues,
  reorderCues,
  updateCue,
} from './cueTimelineService.ts';
import {
  DEFAULT_TIMING_BUFFERS,
  EMPTY_CUE_TIMELINE_STATE,
  type CueTimelineState,
  type CueTimingBuffers,
  type ScriptCue,
} from './types.ts';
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

// NOTE: this assertion was deliberately changed (plan 102) from 'Earlier-start' to
// 'Later-start' to match the new documented tie-break rule: among cues active at
// timeSec, the one that STARTS latest wins.
test('findActiveCue returns the cue with the later startSec when cues overlap', () => {
  let state = createCue(freshState(), { label: 'Later-start', startSec: 2, endSec: 8 });
  state = createCue(state, { label: 'Earlier-start', startSec: 0, endSec: 6 });
  const cue = findActiveCue(state.cues, 4);
  assert.equal(cue?.label, 'Later-start');
});

test('findActiveCue picks the array-earlier cue when two share the exact same startSec', () => {
  let state = createCue(freshState(), { label: 'First', startSec: 2, endSec: 8 });
  state = createCue(state, { label: 'Second', startSec: 2, endSec: 8 });
  const cue = findActiveCue(state.cues, 4);
  assert.equal(cue?.label, 'First');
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

// ---- Categories ----

test('createCue allows a cue with no category (uncategorized)', () => {
  const state = createCue(freshState(), { label: 'A', startSec: 0, endSec: 2 });
  assert.equal(state.cues[0].category, undefined);
});

test('createCue accepts an explicit category', () => {
  const state = createCue(freshState(), { label: 'A', startSec: 0, endSec: 2, category: 'dialogue' });
  assert.equal(state.cues[0].category, 'dialogue');
});

test('updateCue can change a cue category', () => {
  let state = createCue(freshState(), { label: 'A', startSec: 0, endSec: 2, category: 'dialogue' });
  const id = state.cues[0].id;
  state = updateCue(state, id, { category: 'vfx' });
  assert.equal(state.cues[0].category, 'vfx');
});

// ---- createCueFromSelection ----

test('createCueFromSelection creates a cue anchored to the selection', () => {
  const state = createCueFromSelection(
    freshState(),
    { text: 'INT. KITCHEN - DAY', startIndex: 10, endIndex: 29 },
    5,
  );
  assert.equal(state.cues.length, 1);
  const cue = state.cues[0];
  assert.ok(cue.id.startsWith('cue-'));
  assert.equal(cue.label, 'INT. KITCHEN - DAY');
  assert.equal(cue.startSec, 5);
  assert.equal(cue.endSec, 8);
  assert.equal(cue.startIndex, 10);
  assert.equal(cue.endIndex, 29);
  assert.equal(cue.quote, 'INT. KITCHEN - DAY');
});

test('createCueFromSelection uses the given windowSec instead of the default 3', () => {
  const state = createCueFromSelection(
    freshState(),
    { text: 'Hello there', startIndex: 0, endIndex: 11 },
    10,
    20,
  );
  assert.equal(state.cues[0].startSec, 10);
  assert.equal(state.cues[0].endSec, 30);
});

test('createCueFromSelection truncates a long selection to ~60 chars for the label', () => {
  const longText = 'x'.repeat(100);
  const state = createCueFromSelection(
    freshState(),
    { text: longText, startIndex: 0, endIndex: 100 },
    0,
  );
  assert.ok(state.cues[0].label.length <= 61);
  assert.equal(state.cues[0].quote, longText);
});

test('createCueFromSelection trims whitespace from the label but keeps the full quote', () => {
  const state = createCueFromSelection(
    freshState(),
    { text: '   padded text   ', startIndex: 0, endIndex: 18 },
    0,
  );
  assert.equal(state.cues[0].label, 'padded text');
  assert.equal(state.cues[0].quote, '   padded text   ');
});

test('createCueFromSelection does not throw on malformed selection input', () => {
  const state = createCueFromSelection(
    freshState(),
    { text: undefined as unknown as string, startIndex: NaN, endIndex: NaN },
    0,
  );
  assert.equal(state.cues.length, 1);
  assert.equal(state.cues[0].quote, undefined);
  assert.equal(state.cues[0].startIndex, undefined);
});

// ---- realignCues ----

test('realignCues leaves a cue unchanged when the quote is still at the same position', () => {
  const cues: ScriptCue[] = [
    { id: 'c1', label: 'L', startSec: 0, endSec: 1, startIndex: 5, endIndex: 10, quote: 'hello' },
  ];
  const text = 'xxxxxhelloxxxx';
  const result = realignCues(cues, text, text);
  assert.equal(result[0].startIndex, 5);
  assert.equal(result[0].endIndex, 10);
  assert.equal(result[0].quote, 'hello');
});

test('realignCues finds the quote nearby when the text shifted a little', () => {
  const cues: ScriptCue[] = [
    { id: 'c1', label: 'L', startSec: 0, endSec: 1, startIndex: 5, endIndex: 10, quote: 'hello' },
  ];
  const oldText = 'xxxxxhelloxxxx';
  const newText = 'xxxxxxxxhelloxxxx'; // shifted right by 3
  const result = realignCues(cues, oldText, newText);
  assert.equal(result[0].startIndex, 8);
  assert.equal(result[0].endIndex, 13);
  assert.equal(result[0].quote, 'hello');
});

test('realignCues finds the quote far from the old position via the full sweep', () => {
  const cues: ScriptCue[] = [
    { id: 'c1', label: 'L', startSec: 0, endSec: 1, startIndex: 2, endIndex: 7, quote: 'hello' },
  ];
  const oldText = 'xxhelloxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx';
  const newText = 'x'.repeat(2000) + 'hello' + 'y'.repeat(2000);
  const result = realignCues(cues, oldText, newText);
  assert.equal(result[0].startIndex, 2000);
  assert.equal(result[0].endIndex, 2005);
  assert.equal(result[0].quote, 'hello');
});

test('realignCues falls back to a short prefix match when the full quote is gone', () => {
  const cues: ScriptCue[] = [
    {
      id: 'c1',
      label: 'L',
      startSec: 0,
      endSec: 1,
      startIndex: 5,
      endIndex: 30,
      quote: 'the quick brown fox jumps',
    },
  ];
  const oldText = 'xxxxxthe quick brown fox jumpsxxxx';
  const newText = 'yyyyythe quick brown somethingelseyyyy';
  const result = realignCues(cues, oldText, newText);
  assert.equal(result[0].startIndex, 5);
  assert.equal(result[0].endIndex, 20); // length of the 15-char prefix 'the quick brown'
  assert.equal(result[0].quote, 'the quick brown fox jumps'); // quote text itself unchanged
});

test('realignCues leaves startIndex/quote untouched when nothing is found at all', () => {
  const cues: ScriptCue[] = [
    { id: 'c1', label: 'L', startSec: 0, endSec: 1, startIndex: 5, endIndex: 10, quote: 'hello' },
  ];
  const oldText = 'xxxxxhelloxxxx';
  const newText = 'completely different text with nothing matching';
  const result = realignCues(cues, oldText, newText);
  assert.equal(result[0].startIndex, 5);
  assert.equal(result[0].endIndex, 10);
  assert.equal(result[0].quote, 'hello');
});

test('realignCues passes through a cue with no quote/startIndex completely unchanged', () => {
  const cues: ScriptCue[] = [{ id: 'c1', label: 'L', startSec: 0, endSec: 1 }];
  const result = realignCues(cues, 'old text', 'new text');
  assert.deepEqual(result[0], cues[0]);
});

test('realignCues handles multiple cues at once, independently', () => {
  const cues: ScriptCue[] = [
    { id: 'c1', label: 'A', startSec: 0, endSec: 1, startIndex: 0, endIndex: 5, quote: 'alpha' },
    { id: 'c2', label: 'B', startSec: 1, endSec: 2, startIndex: 10, endIndex: 15, quote: 'omega' },
  ];
  const oldText = 'alphaxxxxxomega';
  const newText = 'xxalphaxxxxxxxxomega'; // alpha shifted +2, omega shifted +5
  const result = realignCues(cues, oldText, newText);
  assert.equal(result[0].startIndex, 2);
  assert.equal(result[1].startIndex, 15);
});

test('realignCues never throws on empty/garbage input', () => {
  assert.deepEqual(realignCues([], 'a', 'b'), []);
  assert.deepEqual(realignCues(null as unknown as ScriptCue[], 'a', 'b'), []);
  assert.doesNotThrow(() => realignCues([{ id: 'x' } as unknown as ScriptCue], '', ''));
});

// ---- findActiveCues (overlap handling) ----

test('findActiveCues returns all cues whose window contains timeSec, sorted by startSec', () => {
  let state = createCue(freshState(), { label: 'B', startSec: 2, endSec: 8 });
  state = createCue(state, { label: 'A', startSec: 0, endSec: 6 });
  state = createCue(state, { label: 'C', startSec: 5, endSec: 9 });
  const result = findActiveCues(state.cues, 5);
  assert.deepEqual(result.map((c) => c.label), ['A', 'B', 'C']);
});

test('findActiveCues returns an empty array when nothing is active', () => {
  const state = createCue(freshState(), { label: 'A', startSec: 0, endSec: 2 });
  assert.deepEqual(findActiveCues(state.cues, 5), []);
});

test('findActiveCues treats the end as exclusive', () => {
  const state = createCue(freshState(), { label: 'A', startSec: 0, endSec: 5 });
  assert.deepEqual(findActiveCues(state.cues, 5), []);
});

// ---- getVisibilityWindow ----

test('getVisibilityWindow returns the raw cue window when buffers are undefined', () => {
  const cue: ScriptCue = { id: 'c1', label: 'A', startSec: 5, endSec: 10 };
  assert.deepEqual(getVisibilityWindow(cue, undefined), { startSec: 5, endSec: 10 });
});

test('getVisibilityWindow applies global buffers', () => {
  const cue: ScriptCue = { id: 'c1', label: 'A', startSec: 5, endSec: 10 };
  const buffers: CueTimingBuffers = { globalBeforeSec: 2, globalAfterSec: 3 };
  assert.deepEqual(getVisibilityWindow(cue, buffers), { startSec: 3, endSec: 13 });
});

test('getVisibilityWindow adds per-category buffer on top of the global one', () => {
  const cue: ScriptCue = { id: 'c1', label: 'A', startSec: 5, endSec: 10, category: 'dialogue' };
  const buffers: CueTimingBuffers = {
    globalBeforeSec: 1,
    globalAfterSec: 1,
    perCategory: { dialogue: { beforeSec: 4, afterSec: 2 } },
  };
  assert.deepEqual(getVisibilityWindow(cue, buffers), { startSec: 0, endSec: 13 });
});

test('getVisibilityWindow never lets startSec go below zero', () => {
  const cue: ScriptCue = { id: 'c1', label: 'A', startSec: 1, endSec: 10 };
  const buffers: CueTimingBuffers = { globalBeforeSec: 50, globalAfterSec: 0 };
  assert.deepEqual(getVisibilityWindow(cue, buffers), { startSec: 0, endSec: 10 });
});

test('getVisibilityWindow ignores a per-category entry for a different category than the cue has', () => {
  const cue: ScriptCue = { id: 'c1', label: 'A', startSec: 5, endSec: 10, category: 'camera' };
  const buffers: CueTimingBuffers = {
    globalBeforeSec: 0,
    globalAfterSec: 0,
    perCategory: { dialogue: { beforeSec: 100, afterSec: 100 } },
  };
  assert.deepEqual(getVisibilityWindow(cue, buffers), { startSec: 5, endSec: 10 });
});

test('getVisibilityWindow treats DEFAULT_TIMING_BUFFERS as a no-op', () => {
  const cue: ScriptCue = { id: 'c1', label: 'A', startSec: 5, endSec: 10 };
  assert.deepEqual(getVisibilityWindow(cue, DEFAULT_TIMING_BUFFERS), { startSec: 5, endSec: 10 });
});

// ---- findActiveCuesWithBuffers ----

test('findActiveCuesWithBuffers finds a cue only visible because of its buffer', () => {
  const state = createCue(freshState(), { label: 'A', startSec: 10, endSec: 15 });
  const buffers: CueTimingBuffers = { globalBeforeSec: 5, globalAfterSec: 0 };
  assert.deepEqual(findActiveCuesWithBuffers(state.cues, 7, buffers).map((c) => c.label), ['A']);
  assert.deepEqual(findActiveCues(state.cues, 7), []);
});

test('findActiveCuesWithBuffers with undefined buffers behaves like findActiveCues', () => {
  const state = createCue(freshState(), { label: 'A', startSec: 10, endSec: 15 });
  assert.deepEqual(
    findActiveCuesWithBuffers(state.cues, 7, undefined).map((c) => c.label),
    findActiveCues(state.cues, 7).map((c) => c.label),
  );
});

test('findActiveCuesWithBuffers sorts multiple results by startSec', () => {
  let state = createCue(freshState(), { label: 'B', startSec: 4, endSec: 6 });
  state = createCue(state, { label: 'A', startSec: 1, endSec: 3, category: 'audio' });
  const buffers: CueTimingBuffers = { globalBeforeSec: 2, globalAfterSec: 2 };
  const result = findActiveCuesWithBuffers(state.cues, 4, buffers);
  assert.deepEqual(result.map((c) => c.label), ['A', 'B']);
});

// ---- groupCuesByCategory ----

test('groupCuesByCategory buckets cues by category, sorted by startSec, uncategorized separate', () => {
  let state = createCue(freshState(), { label: 'D2', startSec: 5, endSec: 6, category: 'dialogue' });
  state = createCue(state, { label: 'D1', startSec: 1, endSec: 2, category: 'dialogue' });
  state = createCue(state, { label: 'Cam', startSec: 3, endSec: 4, category: 'camera' });
  state = createCue(state, { label: 'None', startSec: 0, endSec: 1 });
  const grouped = groupCuesByCategory(state.cues);
  assert.deepEqual(grouped.dialogue?.map((c) => c.label), ['D1', 'D2']);
  assert.deepEqual(grouped.camera?.map((c) => c.label), ['Cam']);
  assert.deepEqual(grouped.uncategorized?.map((c) => c.label), ['None']);
  assert.equal(grouped.vfx, undefined);
});

test('groupCuesByCategory handles an empty list', () => {
  assert.deepEqual(groupCuesByCategory([]), {});
});

// ---- export/import round-trip of new fields ----

test('exportCuesJson/importCuesJson round-trips category, startIndex, endIndex, and quote', () => {
  let state = createCue(freshState(), {
    label: 'A',
    startSec: 0,
    endSec: 2,
    category: 'vfx',
    startIndex: 10,
    endIndex: 20,
    quote: 'some text',
  });
  state = createCue(state, { label: 'B', startSec: 3, endSec: 4 });
  const json = exportCuesJson(state);
  const imported = importCuesJson(json);
  assert.equal(imported.length, 2);
  assert.equal(imported[0].category, 'vfx');
  assert.equal(imported[0].startIndex, 10);
  assert.equal(imported[0].endIndex, 20);
  assert.equal(imported[0].quote, 'some text');
  assert.equal(imported[1].category, undefined);
  assert.equal(imported[1].startIndex, undefined);
});

test('importCuesJson rejects a cue with an invalid category value', () => {
  const json = JSON.stringify({
    version: 1,
    cues: [
      { id: 'bad', label: 'Bad', startSec: 0, endSec: 1, category: 'not-a-real-category' },
      { id: 'good', label: 'Good', startSec: 0, endSec: 1, category: 'dialogue' },
    ],
  });
  const imported = importCuesJson(json);
  assert.equal(imported.length, 1);
  assert.equal(imported[0].id, 'good');
});
