import test from 'node:test';
import assert from 'node:assert/strict';
import type { ShotPrompt } from '../types';
import { addChangeRequest, normalizeReviewData } from '../services/reviewLogic.ts';
import { confirmAllTimes, confirmPartTime, cueForPart, makeMatchReport, markRequested, matchCounts, partCue, readMatchAnswer, requestForParts, setPartResult, shotParts, splitScriptParts, waitingForRequest } from './matchReport.ts';
import type { CueTimelineState } from './types.ts';

const SCRIPT = `INT. KITCHEN - NIGHT

Mira opens the fridge. It is empty.

MIRA
(quietly)
Someone was here.

A plate falls.
`;
const empty: CueTimelineState = { videoSource: { kind: 'url', url: 'https://example.com/a.mp4' }, cues: [] };
const answer = { parts: [
  { number: 1, status: 'shown', startSec: 0.5, endSec: 3, seen: 'A hand opens a fridge.' },
  { number: 2, status: 'partly', startSec: 3, endSec: 99 },
  { number: 3, status: 'missing', startSec: 1, endSec: 2, seen: 'No plate.' },
], extra: [{ startSec: 6, endSec: 7, what: 'A cat walks in.' }, { startSec: 50, what: 'outside the clip' }] };
const report = async (state = empty) => ({ ...state, matchReport: await makeMatchReport({ parts: splitScriptParts(SCRIPT), durationSec: 8, videoName: 'a.mp4', model: 'm' }, async () => answer) });

test('a script is split into seen and spoken parts that point at their place', () => {
  const parts = splitScriptParts(SCRIPT);
  assert.deepEqual(parts.map((p) => [p.category, p.quote]), [['action', 'Mira opens the fridge. It is empty.'], ['dialogue', 'Someone was here.'], ['action', 'A plate falls.']]);
  for (const p of parts) assert.equal(SCRIPT.slice(p.startIndex, p.endIndex), p.quote);
  assert.equal(splitScriptParts(SCRIPT.replace(/\n/g, '\r\n')).length, 3);
  assert.deepEqual(splitScriptParts(''), []);
});

test('suggested times stay out of the cues until confirmed', async () => {
  const state = await report();
  assert.deepEqual(matchCounts(state.matchReport), { shown: 1, partly: 1, missing: 1, unchecked: 0 });
  assert.equal(state.cues.length, 0);
  assert.equal(state.matchReport.parts.some((p) => p.checked), false);
  assert.equal(state.matchReport.parts[1].endSec, 8, 'cut to the clip');
  assert.equal(state.matchReport.parts[2].startSec, undefined, 'a missing part has no time');
  assert.equal(state.matchReport.extra.length, 1);
  const next = confirmPartTime(state, 'part-1');
  assert.equal(next.cues.length, 1);
  assert.deepEqual([next.cues[0].startSec, next.cues[0].endSec, next.cues[0].startIndex], [0.5, 3, SCRIPT.indexOf('Mira opens')]);
  assert.equal(next.matchReport!.parts[0].checked, true);
  assert.equal(confirmPartTime(next, 'part-1').cues.length, 1, 'confirming twice adds nothing');
});

test('a cue with a time is never changed, one without a time is filled', async () => {
  const timed = { id: 'mine', label: 'My cue', quote: 'Mira opens the fridge. It is empty.', startSec: 5, endSec: 6 };
  const untimed = { id: 'ai', label: 'Line', quote: 'Someone was here.', startSec: 0, endSec: 0 };
  const state = await report({ ...empty, cues: [timed, untimed] });
  assert.deepEqual(state.cues, [timed, untimed]);
  assert.equal(partCue(state, state.matchReport.parts[0])!.id, 'mine');
  const next = confirmAllTimes(state);
  assert.deepEqual(next.cues[0], timed);
  assert.deepEqual([next.cues[1].id, next.cues[1].startSec, next.cues[1].endSec], ['ai', 3, 8]);
  assert.equal(next.cues.length, 2);
  const again = await report(next);
  assert.deepEqual(again.cues, next.cues, 'a second check leaves the cues alone');
});

test('the same words twice in a script are two parts', () => {
  const cue = { id: 'a', label: '', quote: 'She waits by the door.', startIndex: 0, endIndex: 22, startSec: 1, endSec: 2 };
  assert.equal(cueForPart([cue], { quote: 'She waits by the door.', startIndex: 100, endIndex: 122 }), undefined);
  assert.equal(cueForPart([cue], { quote: 'She waits by the door.' }), cue);
});

test('a bad answer is an error, and a skipped part is not called missing', async () => {
  const parts = splitScriptParts(SCRIPT);
  assert.equal(readMatchAnswer(null, parts, 8), null);
  assert.equal(readMatchAnswer({ parts: [] }, parts, 8), null);
  const part = readMatchAnswer({ parts: [{ number: 1, status: 'shown', startSec: 20, endSec: 22 }] }, parts, 8)!.parts;
  assert.deepEqual(part.map((p) => p.status), ['shown', 'unchecked', 'unchecked']);
  assert.equal(part[0].startSec, undefined, 'a time after the end is dropped');
  await assert.rejects(makeMatchReport({ parts, durationSec: 8, videoName: '', model: '' }, async () => 'no'), /Nothing was changed/);
  let asked = 0;
  await assert.rejects(makeMatchReport({ parts, durationSec: 0, videoName: '', model: '' }, async () => { asked += 1; }), /length/);
  await assert.rejects(makeMatchReport({ parts: Array(200).fill(parts[0]), durationSec: 8, videoName: '', model: '' }, async () => { asked += 1; }), /at most/);
  assert.equal(asked, 0, 'nothing paid is sent for a check that cannot work');
});

test('confirmed missing parts become one request for the shot, through the existing function', async () => {
  const shots = [{ shot: 1, shotId: 's1', prompt: '', description: 'Mira in the kitchen. A plate falls.', characters: ['Mira'], environment: 'Kitchen' }, { shot: 2, shotId: 's2', prompt: '', description: '', characters: ['Mira'], environment: 'Kitchen' }] as ShotPrompt[];
  let state: CueTimelineState = await report();
  assert.equal(waitingForRequest(state.matchReport).length, 0, 'nothing is sent before the user confirms');
  state = setPartResult(state, 'part-3', 'missing');
  const waiting = waitingForRequest(state.matchReport);
  const made = addChangeRequest(normalizeReviewData(null), requestForParts(waiting, shots[0]), [shots[0]]);
  assert.deepEqual(made.tasks.map((t) => t.shotNumber), [1]);
  assert.match(made.request.note, /Missing: "A plate falls\."/);
  state = markRequested(state, waiting.map((p) => p.id), made.request.id);
  assert.equal(waitingForRequest(state.matchReport).length, 0, 'it is not sent twice');
  const bare = { ...shots[0], characters: [], environment: null } as ShotPrompt;
  assert.equal(addChangeRequest(normalizeReviewData(null), requestForParts(waiting, bare), [bare]).tasks.length, 1);
  assert.throws(() => requestForParts(waiting, { ...bare, description: '' } as ShotPrompt), /Shot 1/);
  assert.deepEqual(shotParts(shots[0]).map((p) => p.quote), ['Mira in the kitchen.', 'A plate falls.']);
});
