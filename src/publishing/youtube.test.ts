import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyPublishDetails } from '../services/publishDetails.ts';
import { entryFor, updateEntry } from '../services/publishPlan.ts';
import { clearUploaded } from '../services/publishRevision.ts';
import { draftFromProject, draftProblems, emptyDraft, recordUpload, tagsFromText, uploadOfProject, uploadPercent } from './youtubeDraft.ts';
import type { YouTubeUpload } from './youtubeTypes.ts';
import '../mcp/modules/publishTools.ts';
import { createMcpHarness, createTestContext } from '../mcp/mcpHarness.ts';

const upload = (change: Partial<YouTubeUpload> = {}): YouTubeUpload => ({ id: 'u1', status: 'done', filePath: 'C:/a.mp4', fileName: 'a.mp4', bytes: 200, sent: 200, title: 'T', privacy: 'private', account: 'A', projectPath: 'C:/p', createdAt: '2026-12-23T10:00:00.000Z', finishedAt: '2026-12-23T10:05:00.000Z', videoId: 'vid_1', url: 'https://youtu.be/vid_1', error: '', errorCode: '', note: '', ...change });

test('the form is filled from the project, and what the project does not say stays open', () => {
  const plan = updateEntry(undefined, 'youtube', { chosen: true, videoPath: 'C:/film.mp4' });
  const draft = draftFromProject({ ...emptyPublishDetails(), titles: ['One', 'Two'], chosenTitle: 'Two', description: 'D', tags: ['a'], settings: { madeForKids: 'yes', aiDisclosure: 'not required' } }, plan);
  assert.deepEqual(draft, { filePath: 'C:/film.mp4', title: 'Two', description: 'D', tags: ['a'], madeForKids: true, syntheticMedia: false, thumbnailPath: '' });
  assert.deepEqual(draftProblems(draft), []);
  const open = draftFromProject({ ...emptyPublishDetails(), settings: { aiDisclosure: 'decide at upload' } }, undefined);
  assert.equal(open.madeForKids, null); assert.equal(open.syntheticMedia, null);
  assert.equal(draftProblems(emptyDraft()).length, 4);
});

test('limits are said before the upload', () => {
  const ok = { ...emptyDraft(), filePath: 'a.mp4', title: 'T', madeForKids: false, syntheticMedia: true };
  assert.match(draftProblems({ ...ok, title: 'x'.repeat(101) })[0], /101/);
  assert.match(draftProblems({ ...ok, title: '<b>' })[0], /signs/);
  assert.match(draftProblems({ ...ok, tags: ['x'.repeat(501)] })[0], /500/);
  assert.deepEqual(tagsFromText('#fox, fox, red fox,,'), ['fox', 'red fox']);
  assert.equal(uploadPercent({ bytes: 300, sent: 299 }), 99);
});

test('a finished upload is marked in the project once, and the user can take the mark away', () => {
  const plan = recordUpload(undefined, undefined, upload());
  const entry = entryFor(plan, 'youtube');
  assert.equal(entry.uploadedAt, '2026-12-23T10:05:00.000Z');
  assert.equal(entry.post?.url, 'https://youtu.be/vid_1');
  assert.equal(recordUpload(plan, undefined, upload()), plan);
  const cleared = clearUploaded(plan, 'youtube');
  assert.equal(recordUpload(cleared, undefined, upload()), cleared);
  assert.equal(recordUpload(plan, undefined, upload({ id: 'u0', finishedAt: '2026-12-22T10:00:00.000Z' })), plan);
  assert.equal(recordUpload(undefined, undefined, upload({ status: 'failed' })), undefined);
  assert.equal(uploadOfProject([upload({ projectPath: '' }), upload({ id: 'n', finishedAt: '2026-12-24T00:00:00.000Z' }), upload()], 'C:/p')?.id, 'n');
});

test('an agent can fill in the form, and no tool uploads', async () => {
  const { ctx } = createTestContext({});
  const mcp = await createMcpHarness(ctx);
  try {
    const names = mcp.list().filter((tool) => tool.name.startsWith('publish_')).map((tool) => tool.name).sort();
    assert.deepEqual(names, ['publish_youtube_get_state', 'publish_youtube_prepare_draft']);
    const made = JSON.stringify(await mcp.call('publish_youtube_prepare_draft', { title: 'Hello', privacy: 'public' }));
    assert.match(made, /Nothing was uploaded/); assert.match(made, /"privacy":"private"/); assert.doesNotMatch(made, /"public"/);
    assert.match(JSON.stringify(await mcp.call('publish_youtube_get_state', {})), /Hello/);
    // The agent connection sends a file address; the upload needs the plain path.
    const filled = JSON.stringify(await mcp.call('publish_youtube_prepare_draft', { videoPath: 'file:///F:/Film%20%231/a.mp4' }));
    assert.ok(filled.includes(JSON.stringify('F:\\Film #1\\a.mp4')), filled);
  } finally { mcp.dispose(); }
});
