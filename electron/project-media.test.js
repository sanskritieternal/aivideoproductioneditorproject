const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const media = require('./project-media');

const make = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'avpe-media-'));
  const put = (rel, content) => { const p = path.join(dir, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, content); };
  return { dir, put, done: () => fs.rmSync(dir, { recursive: true, force: true }) };
};
const project = {
  references: [{ id: 'r', imageUrl: 'media/references/mira.png' }],
  projectHub: { shotPrompts: [{ shot: 1, imageUrl: `file://${'/tmp/x'}/media/images/storyboards/s1.png`, imageVersions: ['media/images/storyboards/s1.png', 'media/images/storyboards/s1_v2.png'], videoUrl: 'media/videos/gone.mp4' }] },
  note: 'media/not-a-file-just-text',
};

test('every media path a project mentions is found, in any field and as a file URL', () => {
  const refs = media.referencedMediaPaths(project);
  assert.deepEqual([...refs].sort(), ['media/images/storyboards/s1.png', 'media/images/storyboards/s1_v2.png', 'media/not-a-file-just-text', 'media/references/mira.png', 'media/videos/gone.mp4']);
});

test('a file with # in its name is in use, so cleanup leaves it; a version mark behind a name is dropped', () => {
  const refs = media.referencedMediaPaths({ a: 'media/audio/take #2.mp3', b: 'file:///F:/Film%20%231/media/videos/b%20%233.mp4?v=2', c: 'media/videos/c.mp4?v=5', d: 'media/videos/d.mp4#t=1' });
  assert.deepEqual([...refs].sort(), ['media/audio/take #2.mp3', 'media/videos/b #3.mp4', 'media/videos/c.mp4', 'media/videos/d.mp4']);
});

test('the scan lists unused files, references with no file and copies of the same file', async () => {
  const t = make();
  try {
    t.put('media/references/mira.png', 'MIRA');
    t.put('media/images/storyboards/s1.png', 'SAME-BYTES');
    t.put('media/images/storyboards/s1_v2.png', 'SAME-BYTES');
    t.put('media/images/storyboards/old.png', 'UNUSED');
    t.put('media/images/storyboards/old_copy.png', 'UNUSED');
    const report = await media.scanProjectMedia(t.dir, project);
    assert.deepEqual(report.orphans.map((o) => o.path).sort(), ['media/images/storyboards/old.png', 'media/images/storyboards/old_copy.png']);
    assert.deepEqual(report.missing, ['media/not-a-file-just-text', 'media/videos/gone.mp4']);
    assert.equal(report.files, 5);
    const groups = report.duplicates.map((g) => g.copies.length + 1);
    assert.deepEqual(groups.sort(), [2, 2]);
    const unusedGroup = report.duplicates.find((g) => g.size === 'UNUSED'.length);
    assert.ok(unusedGroup.copies.every((c) => c.referenced === false));
    // the two referenced copies are listed but never counted as reclaimable
    const sameGroup = report.duplicates.find((g) => g.size === 'SAME-BYTES'.length);
    assert.ok(sameGroup.copies.every((c) => c.referenced === true));
    assert.equal(report.reclaimableDuplicateBytes, 'UNUSED'.length);
  } finally { t.done(); }
});

test('cleanup moves only unused files into .trash, never a used one, never anything outside media, and nothing is deleted', async (context) => {
  const t = make();
  try {
    t.put('media/references/mira.png', 'MIRA');
    t.put('media/old.png', 'UNUSED');
    t.put('notes.txt', 'keep');
    // Windows lets only some accounts create symlinks; without it, link.txt is simply a missing file and the link case is not covered.
    try { fs.symlinkSync('/etc/hostname', path.join(t.dir, 'media', 'link.txt')); } catch (error) { if (error.code !== 'EPERM') throw error; context.diagnostic('symlink not permitted here: the link case was not covered'); }
    const result = await media.moveMediaToTrash(t.dir, ['media/old.png', 'media/references/mira.png', 'notes.txt', '../etc/passwd', 'media/link.txt', 'media/nope.png'], project, new Date('2026-12-04T10:00:00.000Z'));
    assert.deepEqual(result.moved, ['media/old.png']);
    assert.deepEqual(result.skipped.map((s) => s.reason).sort(), ['not a file inside media/', 'not a file inside media/', 'not a file inside media/', 'not a file inside media/', 'the project still uses it']);
    assert.ok(fs.existsSync(path.join(t.dir, 'media/references/mira.png')));
    assert.ok(fs.existsSync(path.join(t.dir, 'notes.txt')));
    assert.ok(!fs.existsSync(path.join(t.dir, 'media/old.png')));
    assert.equal(fs.readFileSync(path.join(t.dir, '.trash', result.stamp, 'media/old.png'), 'utf8'), 'UNUSED');
    const batches = await media.listTrash(t.dir);
    assert.deepEqual(batches.map((b) => b.files), [['media/old.png']]);
  } finally { t.done(); }
});

test('a cleanup batch can be put back, and a place that is taken again is left alone', async () => {
  const t = make();
  try {
    t.put('media/a.png', 'A'); t.put('media/b.png', 'B');
    const moved = await media.moveMediaToTrash(t.dir, ['media/a.png', 'media/b.png'], { references: [] }, new Date('2026-12-04T10:00:00.000Z'));
    t.put('media/b.png', 'NEW B');
    const back = await media.restoreFromTrash(t.dir, moved.stamp);
    assert.deepEqual(back.restored, ['media/a.png']);
    assert.deepEqual(back.kept.map((k) => k.path), ['media/b.png']);
    assert.equal(fs.readFileSync(path.join(t.dir, 'media/b.png'), 'utf8'), 'NEW B');
    assert.ok(fs.existsSync(path.join(t.dir, '.trash', moved.stamp, 'media/b.png')), 'the older b.png stays in the trash');
    await assert.rejects(media.restoreFromTrash(t.dir, '../../etc'), /Not a trash batch/);
  } finally { t.done(); }
});

test('relink finds a file by name (and size) in another folder and copies it to the place the project expects, without overwriting', async () => {
  const t = make(); const other = make();
  try {
    other.put('backup/deep/gone.mp4', 'CLIP-BYTES');
    other.put('backup/deep/other/gone.mp4', 'DIFFERENT SIZE');
    other.put('backup/unrelated.txt', 'x');
    const found = await media.findRelinkCandidates(other.dir, ['media/videos/gone.mp4', 'media/nothing.png'], { 'media/videos/gone.mp4': 'CLIP-BYTES'.length });
    assert.equal(found[0].found.length, 1);
    assert.equal(found[1].found.length, 0);
    const done = await media.relinkFile(t.dir, 'media/videos/gone.mp4', found[0].found[0]);
    assert.equal(done.path, 'media/videos/gone.mp4');
    assert.equal(fs.readFileSync(path.join(t.dir, 'media/videos/gone.mp4'), 'utf8'), 'CLIP-BYTES');
    await assert.rejects(media.relinkFile(t.dir, 'media/videos/gone.mp4', found[0].found[0]), /already a file/);
    await assert.rejects(media.relinkFile(t.dir, '../evil.mp4', found[0].found[0]), /inside media/);
    await assert.rejects(media.relinkFile(t.dir, 'other/evil.mp4', found[0].found[0]), /inside media/);
  } finally { t.done(); other.done(); }
});
