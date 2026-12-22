import test from 'node:test';
import assert from 'node:assert/strict';
import type { AiChangeRecord, MediaItem, ShotPrompt, TimelineClip } from '../types';
import { LIP_SYNC_MODELS, buildLipSyncInput, checkResultLength, isSilent, layOnTrack, lipSyncLengthNote, lipSyncModel, lipSyncProblem } from './lipSync.ts';
import { AI_LABEL_TEXT, aiChangeComment, aiChangesInFilm, aiLabelIsOn, checkLikeness, withAiComment } from './aiChange.ts';
import { withLipSyncTake } from './shotTakes.ts';
import { priceText } from './priceLine.ts';

const tone = (seconds: number, rate: number, value = 0.5) => new Float32Array(Math.round(seconds * rate)).fill(value);

test('the recording is laid on a track of exactly the length of the clip', () => {
  const short = layOnTrack([{ samples: tone(1, 8000), rate: 8000, at: 0.5 }], 3, 1000);
  assert.equal(short.length, 3000);
  assert.equal(short[499], 0);
  assert.equal(short[500], 0.5);
  assert.equal(short[1499], 0.5);
  assert.equal(short[1501], 0);
  assert.equal(layOnTrack([{ samples: tone(10, 8000), rate: 8000, at: 0 }], 2.5, 1000).length, 2500);
});

test('a recording that began before the clip is heard from the right place', () => {
  const ramp = Float32Array.from({ length: 4000 }, (_, i) => i / 4000);
  const track = layOnTrack([{ samples: ramp, rate: 1000, at: -1 }], 2, 1000);
  assert.ok(Math.abs(track[0] - 0.25) < 0.001, 'one second of the recording was already over');
  const trimmed = layOnTrack([{ samples: ramp, rate: 1000, at: 0, sourceIn: 2, sourceSeconds: 0.5 }], 2, 1000);
  assert.ok(Math.abs(trimmed[0] - 0.5) < 0.001);
  assert.equal(trimmed[600], 0, 'what the clip cut away is not heard');
});

test('an empty recording is found before anything is sent', () => {
  assert.equal(isSilent(layOnTrack([], 1, 1000)), true);
  assert.equal(isSilent(layOnTrack([{ samples: tone(1, 1000), rate: 1000, at: 0 }], 1, 1000)), false);
});

test('each model gets its own fields and none may change the length', () => {
  assert.deepEqual(buildLipSyncInput('latentsync', 'v', 'a'), { video_url: 'v', audio_url: 'a' });
  assert.equal(buildLipSyncInput('heygen-precision', 'v', 'a').enable_dynamic_duration, false);
  assert.equal(buildLipSyncInput('sync-3', 'v', 'a').sync_mode, 'cut_off');
  assert.throws(() => lipSyncModel('wav2lip'), /no lip sync model/);
});

test('every model has a price for a 10 and an 80 second clip', () => {
  const price = (id: string, seconds: number) => { const model = lipSyncModel(id); return priceText({ provider: 'fal', kind: 'video', model: model.endpoint, units: model.units(seconds) }); };
  assert.match(price('latentsync', 10), /\$0\.20/);
  assert.match(price('latentsync', 80), /\$0\.40/);
  assert.match(price('heygen-precision', 10), /\$1\.00/);
  assert.match(price('sync-3', 60), /\$8\.00/);
  for (const model of LIP_SYNC_MODELS) assert.doesNotMatch(price(model.id, 10), /not in the price list/);
});

test('what cannot work is said before paying', () => {
  assert.match(lipSyncProblem({ seconds: 5, speed: 1.5, hasVoice: true })!, /speed/);
  assert.match(lipSyncProblem({ seconds: 5, ramped: true, hasVoice: true })!, /speed/);
  assert.match(lipSyncProblem({ seconds: 700, hasVoice: true })!, /10 minutes/);
  assert.match(lipSyncProblem({ seconds: 5, hasVoice: false })!, /recording/);
  assert.equal(lipSyncProblem({ seconds: 5, speed: 1, hasVoice: true }), null);
  assert.match(lipSyncLengthNote(5, 6.2)!, /1\.2 s longer/);
  assert.match(lipSyncLengthNote(5, 3)!, /2\.0 s before/);
  assert.equal(lipSyncLengthNote(5, 5.05), null);
});

test('the length of the result is checked to one frame', () => {
  assert.deepEqual(checkResultLength(8, 8.03, 30), { ok: true, note: '' });
  assert.match(checkResultLength(8, 8.4).note, /trimmed/);
  assert.equal(checkResultLength(8, 7.5).ok, false);
  assert.equal(checkResultLength(8, 0).ok, false);
});

test('no answer, no agreement or no name stops the job', () => {
  assert.equal(checkLikeness('', '').ok, false);
  assert.equal(checkLikeness('not-agreed', 'Asha').ok, false);
  assert.equal(checkLikeness('agreed', ' ').ok, false);
  assert.deepEqual(checkLikeness('agreed', '  Asha   Rao ', 'now'), { ok: true, consent: { basis: 'agreed', person: 'Asha Rao', at: 'now' } });
  assert.deepEqual(checkLikeness('synthetic', 'typed before', 'now'), { ok: true, consent: { basis: 'synthetic', at: 'now' } });
});

const change: AiChangeRecord = { kind: 'lip-sync', provider: 'fal', model: 'LatentSync', at: 'now', consent: { basis: 'agreed', person: 'Asha Rao', at: 'now' } };
const media = [{ id: 'a', type: 'video', aiChange: change }, { id: 'b', type: 'video' }] as MediaItem[];
const clip = (id: string, mediaId: string, start: number, end: number, extra = {}) => ({ id, mediaId, start, end, ...extra }) as TimelineClip;

test('only clips that are in the exported part count, once each', () => {
  const clips = [clip('1', 'a', 0, 5), clip('2', 'b', 5, 10), clip('3', 'a', 10, 15)];
  assert.equal(aiChangesInFilm(clips, media).length, 1);
  assert.equal(aiChangesInFilm(clips, media, { start: 5, end: 10 }).length, 0);
  assert.equal(aiChangesInFilm(clips, media, { start: 5, end: null }).length, 1);
  assert.equal(aiChangesInFilm([clip('1', 'a', 0, 5, { disabled: true })], media).length, 0);
});

test('the file says what was changed, without the name of the person', () => {
  const text = withAiComment('My film.', [change]);
  assert.equal(text, 'My film. AI-generated content: mouth movement changed by AI (LatentSync) in 1 clip.');
  assert.doesNotMatch(text, /Asha/);
  assert.equal(aiChangeComment([]), '');
  assert.equal(withAiComment('My film.', []), 'My film.');
  assert.ok(AI_LABEL_TEXT.length < 80);
});

test('the label is automatic and the user has the last word', () => {
  assert.equal(aiLabelIsOn(undefined, [change]), true);
  assert.equal(aiLabelIsOn('auto', []), false);
  assert.equal(aiLabelIsOn('off', [change]), false);
  assert.equal(aiLabelIsOn('on', []), true);
});

test('a lip sync take is added to the shot and the earlier takes stay', () => {
  const next = withLipSyncTake({ shot: 1, videoUrl: 'one' } as ShotPrompt, { url: 'two', aiChange: change });
  assert.deepEqual([next.videoUrl, next.videoVersions, next.selectedVideoIndex], ['two', ['one', 'two'], 1]);
  assert.equal(next.aiChange?.model, 'LatentSync');
});
