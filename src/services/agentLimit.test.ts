// Audit WP-38 (journey "limit with an agent"): a run no person pressed for stops at the limit and asks nobody to go over it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getSessionSpend, resetSessionSpend, setSpendAsker, setSpendSettings, takeSpend } from './spendGuard.ts';

test('an agent run stops at the session limit without a question', async () => {
  const data = new Map<string, string>();
  const store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); } };
  resetSessionSpend();
  setSpendSettings({ maxItemsPerSession: 1 }, store);
  let asked = 0;
  setSpendAsker(async () => { asked += 1; return true; });
  await takeSpend('fal', { unattended: true }, store);
  await assert.rejects(takeSpend('fal', { unattended: true }, store), /limit/);
  assert.equal(asked, 0);
  assert.equal(getSessionSpend().items, 1);
  setSpendAsker(null);
  resetSessionSpend();
});
