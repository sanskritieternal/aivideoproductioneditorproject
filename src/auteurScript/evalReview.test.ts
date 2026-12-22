import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateClipAgainstScript, type CallVideoReview } from './evalReview.ts';

const SCRIPT = 'S1 [CAM 01] Mara climbs the stairs. <wind howling>';

const fenced = (obj: unknown) => '```json\n' + JSON.stringify(obj) + '\n```';

test('a clean response is accepted and passed through', async () => {
  const answer = {
    overallMatch: 'strong',
    scorecards: [
      { label: 'Camera direction followed', score: 3, note: 'Matches the prompt.' },
      { label: 'Dialogue delivered', score: 2 },
    ],
    primaryIssue: 'Background extras are static.',
  };
  const call: CallVideoReview = async () => answer;
  const result = await evaluateClipAgainstScript('blob://clip1', SCRIPT, call);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.overallMatch, 'strong');
    assert.equal(result.scorecards.length, 2);
    assert.equal(result.scorecards[0].note, 'Matches the prompt.');
    assert.equal(result.primaryIssue, 'Background extras are static.');
  }
});

test('a clean response given as a JSON string (not pre-parsed) is accepted', async () => {
  const call: CallVideoReview = async () => JSON.stringify({ overallMatch: 'partial', scorecards: [{ label: 'Pacing', score: 2 }] });
  const result = await evaluateClipAgainstScript('blob://clip1', SCRIPT, call);
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.overallMatch, 'partial');
});

test('a ```json-fenced string response is accepted', async () => {
  const call: CallVideoReview = async () => fenced({ overallMatch: 'weak', scorecards: [{ label: 'Prop continuity', score: 1 }] });
  const result = await evaluateClipAgainstScript('blob://clip1', SCRIPT, call);
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.overallMatch, 'weak');
});

test('a prose-wrapped JSON string response is accepted', async () => {
  const call: CallVideoReview = async () => `Here is my review:\n${JSON.stringify({ overallMatch: 'strong', scorecards: [{ label: 'Pacing', score: 3 }] })}\nLet me know if you need more.`;
  const result = await evaluateClipAgainstScript('blob://clip1', SCRIPT, call);
  assert.equal(result.ok, true);
});

test('scores are clamped to 0-3 (above the max, below zero, and decimals)', async () => {
  const call: CallVideoReview = async () => ({
    overallMatch: 'strong',
    scorecards: [
      { label: 'A', score: 10 },
      { label: 'B', score: -5 },
      { label: 'C', score: 1.78 },
    ],
  });
  const result = await evaluateClipAgainstScript('blob://clip1', SCRIPT, call);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.scorecards[0].score, 3);
    assert.equal(result.scorecards[1].score, 0);
    assert.equal(result.scorecards[2].score, 1.8);
  }
});

test('scorecards are capped at 6, extras dropped', async () => {
  const scorecards = Array.from({ length: 10 }, (_, index) => ({ label: `Aspect ${index}`, score: 2 }));
  const call: CallVideoReview = async () => ({ overallMatch: 'partial', scorecards });
  const result = await evaluateClipAgainstScript('blob://clip1', SCRIPT, call);
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.scorecards.length, 6);
});

test('missing fields are defaulted: no overallMatch falls back to the weakest scorecard, no note is omitted', async () => {
  const call: CallVideoReview = async () => ({ scorecards: [{ label: 'Dialogue delivered', score: 0.4 }] });
  const result = await evaluateClipAgainstScript('blob://clip1', SCRIPT, call);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.overallMatch, 'off-script');
    assert.equal('note' in result.scorecards[0], false);
    assert.equal('primaryIssue' in result, false);
  }
});

test('an invalid overallMatch string falls back to the scorecard-derived value', async () => {
  const call: CallVideoReview = async () => ({ overallMatch: 'amazing!', scorecards: [{ label: 'A', score: 3 }] });
  const result = await evaluateClipAgainstScript('blob://clip1', SCRIPT, call);
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.overallMatch, 'strong');
});

test('malformed scorecard items (missing label, missing score, non-numeric score) are skipped', async () => {
  const call: CallVideoReview = async () => ({
    overallMatch: 'strong',
    scorecards: [
      { label: '', score: 2 },
      { score: 2 },
      { label: 'Good one', score: 'not a number' },
      { label: 'Also good', score: 1 },
      null,
      'nonsense',
    ],
  });
  const result = await evaluateClipAgainstScript('blob://clip1', SCRIPT, call);
  assert.equal(result.ok, true);
  if (result.ok) assert.deepEqual(result.scorecards.map((card) => card.label), ['Also good']);
});

test('no usable scorecards at all gives ok:false, not a thrown error', async () => {
  const call: CallVideoReview = async () => ({ overallMatch: 'strong', scorecards: [] });
  const result = await evaluateClipAgainstScript('blob://clip1', SCRIPT, call);
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.error, /no usable scorecards/i);
});

test('a completely unparseable answer gives ok:false, not a thrown error', async () => {
  const call: CallVideoReview = async () => 'not json at all, just prose with no braces';
  const result = await evaluateClipAgainstScript('blob://clip1', SCRIPT, call);
  assert.equal(result.ok, false);
});

test('a thrown/rejected call is reported as ok:false with the same message, never thrown further', async () => {
  const call: CallVideoReview = async () => { throw new Error('boom'); };
  await assert.doesNotReject(async () => {
    const result = await evaluateClipAgainstScript('blob://clip1', SCRIPT, call);
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.error, 'boom');
  });
});

test('the existing video-review feature\'s own "no key configured" error message is passed through unchanged', async () => {
  const call: CallVideoReview = async () => { throw new Error('Video review needs the Gemini API (Settings → Google models → Gemini).'); };
  const result = await evaluateClipAgainstScript('blob://clip1', SCRIPT, call);
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.error, 'Video review needs the Gemini API (Settings → Google models → Gemini).');
});

test('a non-Error throw is still reported as a string', async () => {
  const call: CallVideoReview = async () => { throw 'strange failure'; };
  const result = await evaluateClipAgainstScript('blob://clip1', SCRIPT, call);
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.error, 'strange failure');
});

test('the videoUrl and a prompt mentioning the relevant script text are passed to callVideoReview', async () => {
  let seenPayload: { video: string; videoUrl: string; prompt: string } | null = null;
  const call: CallVideoReview = async (payload) => { seenPayload = payload; return { overallMatch: 'strong', scorecards: [{ label: 'A', score: 3 }] }; };
  await evaluateClipAgainstScript('blob://clip42', SCRIPT, call);
  assert.equal(seenPayload?.videoUrl, 'blob://clip42');
  assert.equal(seenPayload?.video, 'blob://clip42');
  assert.match(seenPayload?.prompt ?? '', /Mara climbs the stairs/);
});
