import test from 'node:test';
import assert from 'node:assert/strict';
import { makeCampaignItem, runCampaign } from './campaignRun.ts';
import { newCampaignItem, type CampaignItem } from './campaign.ts';
import type { MediaItem } from '../types';

const media = (id: string): MediaItem => ({ id, name: id, type: 'image', url: `file:///${id}.png` }) as MediaItem;
const run = async (item: CampaignItem, bin: MediaItem[] = [], video: MediaItem | null = null, fail = false) => {
  const paid: string[] = []; const kept: string[] = []; let now = item;
  await makeCampaignItem(item, { name: 'Asha' }, bin, {
    drawPicture: async ({ prompt }) => { paid.push(prompt); if (fail) throw new Error('No credit'); return media('new'); },
    keep: (entry) => { kept.push(entry.id); }, renderVideo: async () => video,
  }, (patch) => { now = { ...now, ...patch }; });
  return { paid, kept, now };
};

test('a picture is paid once, kept in the bin and named in the design, not copied', async () => {
  const first = await run(newCampaignItem('poster', { headline: 'Hi' }, { picture: 'A cup' }));
  assert.equal(first.paid.length, 1); assert.match(first.paid[0], /^A cup\. .*No text/); assert.deepEqual(first.kept, ['new']);
  const picture = first.now.designs![0].elements.find((e) => e.mediaId === 'new')!;
  assert.ok(picture); assert.equal(picture.imageUrl, undefined);
  assert.equal((await run({ ...first.now, designs: undefined }, [media('new')])).paid.length, 0);
});
test("the user's own picture costs nothing, and a missing one is said", async () => {
  assert.equal((await run(newCampaignItem('post', { headline: 'Hi' }, { ownMediaId: 'mine' }), [media('mine')])).paid.length, 0);
  const gone = await run(newCampaignItem('post', { headline: 'Hi' }, { ownMediaId: 'mine' }));
  assert.match(gone.now.error!, /no longer in the Media Bin/); assert.equal(gone.paid.length, 0);
});
test('a failed picture says why; a cancelled video keeps the picture and is not made', async () => {
  assert.equal((await run(newCampaignItem('poster', { headline: 'Hi' }), [], null, true)).now.error, 'No credit');
  const video = await run(newCampaignItem('video', { headline: 'Hi' }));
  assert.equal(video.now.mediaId, 'new'); assert.equal(video.now.videoPath, undefined); assert.equal(video.now.error, undefined);
});
test('a run makes the videos last and stops when asked', async () => {
  const order: string[] = []; let stop = false;
  const items = [newCampaignItem('video'), newCampaignItem('poster'), newCampaignItem('post')];
  await runCampaign(items, async (item) => { order.push(item.format); }, () => false);
  assert.equal(order.at(-1), 'video'); assert.equal(order.length, 3);
  await runCampaign(items, async () => { order.push('x'); stop = true; }, () => stop);
  assert.ok(order.filter((entry) => entry === 'x').length <= 2);
});
