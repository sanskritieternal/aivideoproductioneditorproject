import test from 'node:test';
import assert from 'node:assert/strict';

import { momentEditServices } from './momentEditTools.ts';
import type { MomentRequest } from '../../momentEdit/momentRun.ts';
import type { MediaItem, TimelineClip } from '../../types';
import { createMcpHarness, createTestContext } from '../mcpHarness.ts';

test('one change in a part of a clip: price first, confirm, the question about people, one undo step', async () => {
  const media = { id: 'm', name: 'street.mp4', type: 'video', url: 'blob:m', source: 'upload', duration: 8 } as MediaItem;
  const { ctx, state } = createTestContext({ mediaItems: [media], timelineClips: [{ id: 'c', mediaId: 'm', trackId: 'v1', start: 0, end: 8, speed: 1, duration: 8, sourceIn: 0, sourceOut: 8, effect: null } as TimelineClip] });
  const runs: MomentRequest[] = [];
  let fits = true;
  momentEditServices.override({ seconds: async () => 8, run: async (request) => { runs.push(request); return { fits, note: fits ? '' : 'Another length.', item: { ...media, id: `new${runs.length}`, name: 'new' } }; } });
  const mcp = await createMcpHarness(ctx);
  const text = async (name: string, args: Record<string, unknown>) => JSON.stringify(await mcp.call(name, args));
  try {
    assert.match(await text('moment_edit_price', { clipId: 'c', from: 3, to: 5 }), /about \$2\.22/);
    const job = { clipId: 'c', from: 3, to: 5, kind: 'light', instruction: 'Warm evening light' };
    assert.match(await text('moment_edit_run', job), /confirm/);
    assert.match(await text('moment_edit_run', { ...job, kind: 'remove-person', instruction: 'the man behind', confirm: true }), /who is in the video/);
    assert.match(await text('moment_edit_run', { ...job, kind: 'remove-person', instruction: 'the man behind', likeness: 'not-agreed', confirm: true }), /agreement/);
    assert.match(await text('moment_edit_run', { ...job, kind: 'remove-object', instruction: 'the watermark', confirm: true }), /not removed/);
    assert.equal(runs.length, 0);
    assert.match(await text('moment_edit_run', { ...job, confirm: true }), /"inTimeline":true/);
    assert.deepEqual(state.timelineClips.map((entry) => [entry.mediaId, entry.start, entry.end]), [['m', 0, 3], ['new1', 3, 5], ['m', 5, 8]]);
    fits = false;
    const before = state.timelineClips;
    assert.match(await text('moment_edit_run', { ...job, from: 1, to: 2, confirm: true }), /Another length/);
    assert.equal(state.timelineClips, before);
    assert.equal(state.mediaItems.length, 3);
  } finally { mcp.dispose(); momentEditServices.override(null); }
});
