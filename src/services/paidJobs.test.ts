import test from 'node:test';
import assert from 'node:assert/strict';
import { checkKeptJob, keepJob, listUnfinishedJobs, retryCheck } from './paidJobs.ts';
import { listPendingJobs } from './providerJobLedger.ts';

const memory = () => { const map = new Map<string, string>(); return { getItem: (key: string) => map.get(key) ?? null, setItem: (key: string, value: string) => { map.set(key, value); } }; };
const sleep = async () => {};
const reply = (status: number, body: unknown) => ({ status, ok: status < 300, json: async () => body }) as unknown as Response;

test('a passing fault does not end the wait; a refusal and a cancel do (audit F-0396, F-0382)', async () => {
  const answers: Array<() => Response> = [() => { throw new TypeError('fetch failed'); }, () => reply(502, {}), () => reply(200, {})];
  let calls = 0;
  assert.equal((await retryCheck(async () => answers[calls++](), { sleep })).status, 200);
  assert.equal(calls, 3);
  calls = 0;
  assert.equal((await retryCheck(async () => { calls += 1; return reply(401, {}); }, { sleep })).status, 401);
  assert.equal(calls, 1);
  calls = 0;
  await assert.rejects(retryCheck(async () => { calls += 1; throw new Error('Cancelled.'); }, { sleep }));
  assert.equal(calls, 1);
});

test('a job the app stopped waiting for is listed and can be fetched (audit WP-32)', async () => {
  const store = memory();
  const kept = keepJob({ provider: 'machgen', id: 't1', model: 'm', media: 'video', statusUrl: 'https://api.x.ai/tasks/t1' }, store);
  assert.equal(listUnfinishedJobs(store).length, 0, 'not listed while the app is waiting');
  kept.stop();
  const [job] = listUnfinishedJobs(store);
  assert.equal(job.requestId, 't1');
  const auth = () => ({ Authorization: 'k' });
  assert.equal((await checkKeptJob(job, auth, (async () => reply(200, { status: 'RUNNING' })) as typeof fetch, store)).state, 'running');
  const own = await checkKeptJob(job, auth, (async () => reply(200, { status: 'COMPLETED', task_output: { video: '/assets/t1.mp4' } })) as typeof fetch, store);
  assert.deepEqual(own, { state: 'done', url: 'https://api.x.ai/assets/t1.mp4', headers: { Authorization: 'k' } });
  const other = await checkKeptJob(job, auth, (async () => reply(200, { status: 'completed', output: ['https://cdn.y.com/a.mp4'] })) as typeof fetch, store);
  assert.deepEqual(other, { state: 'done', url: 'https://cdn.y.com/a.mp4' }, 'the key never goes to another host');
  assert.equal((await checkKeptJob(job, auth, (async () => reply(200, { status: 'FAILED', error_msg: 'no' })) as typeof fetch, store)).state, 'failed');
  assert.equal(listPendingJobs(store).length, 0);
});
