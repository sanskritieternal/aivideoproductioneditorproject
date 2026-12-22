// Plan 103, ADD-05: the review fields of a change request, and older requests that have none of them.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { ShotPrompt } from '../types';
import { addChangeRequest, buildRequestsReportHtml, getAffectedShotNumbers, normalizeReviewData, requestDetailRows } from './reviewLogic.ts';

const shots = [{ shot: 1, prompt: 'a', description: '', characters: ['Meera'] }, { shot: 2, prompt: 'b', description: '', characters: ['Raj'] }] as ShotPrompt[];
const old = { id: 'r1', type: 'character', targetName: 'Meera', action: 'redo', note: 'Too dark', createdAt: '2026-01-01', updatedAt: '2026-01-01' } as const;

test('an older request opens as before', () => {
  const data = normalizeReviewData({ changeRequests: [structuredClone(old)] } as never);
  assert.deepEqual(data.changeRequests![0], old);
  assert.deepEqual(requestDetailRows(old), []);
  assert.deepEqual(getAffectedShotNumbers(old, shots), [1]);
});

test('a request with review fields keeps them, names its own shots and is in the report', () => {
  const { data } = addChangeRequest(normalizeReviewData(undefined as never), { type: 'character', targetName: 'Meera', action: 'redo', level: 'must', place: ' Shot 2 ', evidence: 'Blue <saree>', effect: '', fix: 'Red saree', shots: [2] }, shots);
  const request = data.changeRequests![0];
  assert.equal(request.place, 'Shot 2');
  assert.ok(!('effect' in request));
  assert.deepEqual(requestDetailRows(request).map((row) => row.label), ['Level', 'Place', 'Evidence', 'Fix']);
  assert.deepEqual(data.shotTasks!.map((task) => task.shotNumber), [2]);
  const html = buildRequestsReportHtml('P', [{ ...request, affectedShots: [2] }]);
  assert.ok(html.includes('Must fix') && html.includes('Blue &lt;saree&gt;'));
});
