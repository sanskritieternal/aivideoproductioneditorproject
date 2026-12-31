// Audit WP-33: the limit counts once per item, a button press asks at the limit, and every paid route has a gate.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { picturesToPay, type CampaignItem } from '../brand/campaign.ts';
import { NO_LIMIT, getSessionSpend, resetSessionSpend, setSpendAsker, spendExceeded, takeHandSpend, takeSpend, SPEND_SETTINGS_KEY } from './spendGuard.ts';

const store = (maxItemsPerSession: number) => {
  const data = new Map([[SPEND_SETTINGS_KEY, JSON.stringify({ ...NO_LIMIT, maxItemsPerSession })]]);
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); } };
};

test('the last item within a limit is not refused by the layer under the button', async () => {
  resetSessionSpend();
  const limit = store(1);
  await takeSpend('fal', {}, limit);
  assert.equal(spendExceeded(limit).ok, true);
  await assert.rejects(takeSpend('fal', {}, limit), /limit is 1/);
});

test('a press at the limit asks; a yes counts it and lets it through, a no stops it', async () => {
  resetSessionSpend();
  const limit = store(1);
  await takeHandSpend('fal', 1, limit);
  setSpendAsker(async () => false);
  await assert.rejects(takeHandSpend('fal', 1, limit), /limit/);
  assert.equal(getSessionSpend().items, 1);
  setSpendAsker(async () => true);
  await takeHandSpend('fal', 1, limit);
  assert.equal(getSessionSpend().items, 2);
  assert.equal(spendExceeded(limit).ok, true);
  setSpendAsker(null);
  resetSessionSpend();
});

test('a remembered picture that left the Media Bin is priced again', () => {
  const items = [{ id: 'a', format: 'poster', mediaId: 'gone', picture: 'x' }] as unknown as CampaignItem[];
  assert.equal(picturesToPay(items), 0);
  assert.equal(picturesToPay(items, () => false), 1);
});

test('every paid route calls the spending gate', () => {
  const routes: Record<string, number> = {
    'explainer/ExplainerWorkspace.tsx': 3, 'components/NarratorPanel.tsx': 1, 'components/DialogueRoutePanel.tsx': 1,
    'services/voiceBatch.ts': 1, 'services/voiceConvertClip.ts': 1, 'services/lookAgentService.ts': 1,
    'workspaces/VoiceStudioWorkspace.tsx': 1, 'workspaces/ScriptFlowWorkspace.tsx': 1, 'workspaces/sound-pro/SoundBrowser.tsx': 3,
    'workspaces/ImageGenerationWorkspace.tsx': 2, 'workspaces/VideoGenerationWorkspace.tsx': 1, 'workspaces/ProjectHubWorkspace.tsx': 3,
    'workspaces/project-hub/useShotImageGeneration.ts': 2, 'workspaces/project-hub/useShotVideoGeneration.ts': 1,
    'workspaces/project-hub/ShotInpaintModal.tsx': 1, 'components/ShotLipSyncButton.tsx': 1, 'components/useClipLipSync.tsx': 1,
    'components/useClipTools.tsx': 1, 'workspaces/avatar/LipSyncTab.tsx': 1, 'workspaces/avatar/SwapTab.tsx': 1,
  };
  for (const [file, least] of Object.entries(routes)) {
    const source = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    const calls = (source.match(/\btake(Hand)?Spend\(/g) || []).length;
    assert.ok(calls >= least, `${file}: ${calls} gate calls, expected at least ${least}`);
  }
});
