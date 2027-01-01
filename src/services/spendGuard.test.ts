import test from 'node:test';
import assert from 'node:assert/strict';
import { checkSpend, describeSpendStatus, takeSpend, setSpendAsker, setRunBudget, setSpendProject, projectSpent, getSessionSpend, getSpendSettings, recordSpend, resetSessionSpend, setSpendSettings, seedProjectSpend } from './spendGuard.ts';
import { setPricePerItem } from './batchEstimate.ts';

const makeStore = () => {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); } };
};

test('with no limits set nothing is ever blocked', () => {
  resetSessionSpend();
  const store = makeStore();
  for (let i = 0; i < 500; i += 1) { assert.deepEqual(checkSpend({ runItems: i }, store), { ok: true }); recordSpend({}, store); }
  assert.equal(describeSpendStatus(store).limitsOn, false);
});

test('the per-run item limit stops the run that reached it, with a reason that names the limit', () => {
  resetSessionSpend();
  const store = makeStore();
  setSpendSettings({ maxItemsPerRun: 3 }, store);
  assert.equal(checkSpend({ runItems: 2 }, store).ok, true);
  const blocked = checkSpend({ runItems: 3 }, store);
  assert.equal(blocked.ok, false);
  assert.match((blocked as { reason: string }).reason, /limit of 3 paid items/);
  assert.equal((blocked as { limit: string }).limit, 'run');
});

test('the session limit counts everything since the editor opened, across runs', () => {
  resetSessionSpend();
  const store = makeStore();
  setSpendSettings({ maxItemsPerSession: 2 }, store);
  recordSpend({}, store); recordSpend({}, store);
  const blocked = checkSpend({}, store);
  assert.equal(blocked.ok, false);
  assert.equal((blocked as { limit: string }).limit, 'session');
  resetSessionSpend();
  assert.equal(checkSpend({}, store).ok, true);
});

test('the cost limit uses the price the user typed per item', () => {
  resetSessionSpend();
  const store = makeStore();
  setPricePerItem('fal', 0.5, store);
  setSpendSettings({ maxCost: 1 }, store);
  assert.equal(checkSpend({ provider: 'fal' }, store).ok, true);
  recordSpend({ provider: 'fal' }, store); recordSpend({ provider: 'fal' }, store);
  assert.equal(getSessionSpend().cost, 1);
  const blocked = checkSpend({ provider: 'fal' }, store);
  assert.equal(blocked.ok, false);
  assert.match((blocked as { reason: string }).reason, /over the limit of 1/);
  assert.equal(checkSpend({ provider: 'unpriced' }, store).limit, 'price', 'no price known under a money limit: it stops');
});

test('several items at once are checked together', () => {
  resetSessionSpend();
  const store = makeStore();
  setSpendSettings({ maxItemsPerRun: 5 }, store);
  assert.equal(checkSpend({ items: 5 }, store).ok, true);
  assert.equal(checkSpend({ items: 6 }, store).ok, false);
});

test('settings are cleaned: negatives, text and decimals do not turn into odd limits', () => {
  const store = makeStore();
  const next = setSpendSettings({ maxItemsPerRun: -4, maxItemsPerSession: 7.9, maxCost: Number.NaN as unknown as number }, store);
  assert.deepEqual(next, { maxItemsPerRun: 0, maxItemsPerSession: 7, maxCost: 0 });
  store.setItem('spend_guard_v1', '{broken');
  assert.deepEqual(getSpendSettings(store), { maxItemsPerRun: 0, maxItemsPerSession: 0, maxCost: 0 });
});

test('a limit stops a run at the listed price with nothing typed, under the name or the id (audit F-0010)', () => {
  resetSessionSpend();
  const store = makeStore();
  setSpendSettings({ maxCost: 25 }, store);
  let made = 0;
  while (made < 500 && checkSpend({ provider: 'Veo 3.1 HQ' }, store).ok) { recordSpend({ provider: 'Veo 3.1 HQ' }, store); made += 1; }
  assert.ok(made > 0 && made < 500, `stopped after ${made}`);
  resetSessionSpend();
  setPricePerItem('Veo 3.1 HQ', 30, store);
  assert.equal(checkSpend({ provider: 'veo-3.1-hq' }, store).limit, 'cost');
});

test('the gate inside a render asks about an unknown price, counts what it lets through, and a no stops it', async () => {
  resetSessionSpend();
  const store = makeStore();
  setSpendSettings({ maxCost: 5 }, store);
  await assert.rejects(() => takeSpend('mystery', {}, store), /not known/);
  let asked = 0;
  setSpendAsker(async () => { asked += 1; return false; });
  await assert.rejects(() => takeSpend('mystery', {}, store), /not known/);
  assert.equal(asked, 1, 'asked once, not twice');
  await assert.rejects(() => takeSpend('mystery', { unattended: true }, store), /not known/);
  setSpendAsker(async () => true);
  await takeSpend('mystery', {}, store);
  assert.equal(getSessionSpend().items, 1);
  await takeSpend('Z-Image Turbo (Local)', {}, store);
  assert.equal(getSessionSpend().cost, 0, 'free here');
  assert.equal(checkSpend({}, store).ok, true, 'no model named: item limits only');
  setSpendAsker(null);
});

test('a project limit stops at its amount and is still counted after a restart', () => {
  resetSessionSpend();
  const store = makeStore();
  setPricePerItem('pic', 2, store);
  store.setItem('project_hub_ui_prefs_v1', JSON.stringify({ 'f:/show/ep1': { setup: { spendLimit: 5 } } }));
  setSpendProject('F:/show/ep1');
  recordSpend({ provider: 'pic' }, store); recordSpend({ provider: 'pic' }, store);
  resetSessionSpend();
  assert.equal(projectSpent('F:/show/ep1', store), 4);
  assert.match(checkSpend({ provider: 'pic' }, store).reason || '', /this project to 6/);
  setSpendProject(null);
  assert.equal(checkSpend({ provider: 'pic' }, store).ok, true);
});

test('what a season run has left is held inside an episode', () => {
  resetSessionSpend();
  const store = makeStore();
  setPricePerItem('pic', 2, store);
  setRunBudget(5);
  let made = 0;
  while (made < 9 && checkSpend({ provider: 'pic' }, store).ok) { recordSpend({ provider: 'pic' }, store); made += 1; }
  assert.equal(made, 2);
  setRunBudget(null);
  assert.equal(checkSpend({ provider: 'pic' }, store).ok, true);
});

test('a background run window holds its project to the limit from the editor\'s figure and saves nothing itself', () => {
  resetSessionSpend();
  const store = makeStore();
  store.setItem('project_hub_ui_prefs_v1', JSON.stringify({ '/film': { setup: { spendLimit: 0.0001 } } }));
  setSpendProject('/Film');
  seedProjectSpend('/Film', 5);
  assert.equal(projectSpent('/film', store), 5);
  assert.equal(checkSpend({ provider: 'Veo 3.1 HQ' }, store).limit, 'cost');
  recordSpend({ provider: 'Veo 3.1 HQ' }, store);
  assert.ok(projectSpent('/film', store) > 5);
  seedProjectSpend(null);
  setSpendProject(null);
  assert.equal(projectSpent('/film', store), 0);
});

test('forward slashes, backslashes and trailing slashes share one project spend total and limit (APP-1286)', () => {
  resetSessionSpend();
  const store = makeStore();
  setPricePerItem('pic', 2, store);
  store.setItem('project_hub_ui_prefs_v1', JSON.stringify({ 'f:\\show\\ep1\\': { setup: { spendLimit: 5 } } }));
  store.setItem('studio_spend_project_v1:f:\\show\\ep1', '2');
  setSpendProject('F:/show/ep1/');
  assert.equal(projectSpent('F:\\show\\ep1', store), 2);
  assert.equal(projectSpent('f:/show/ep1/', store), 2);
  recordSpend({ provider: 'pic' }, store);
  assert.equal(projectSpent('F:\\show\\ep1', store), 4);
  assert.equal(projectSpent('F:/show/ep1', store), 4);
  assert.equal(checkSpend({ provider: 'pic', project: 'F:\\show\\ep1\\' }, store).limit, 'cost');
  setSpendProject(null);
});
