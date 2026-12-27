import test from 'node:test';
import assert from 'node:assert/strict';
import { acceptCurrentMedia, imageInputsHash, isShotStale, reconcileShotTracking, shotStaleness, staleShots, videoInputsHash } from './shotIdentity.ts';
import type { ShotPrompt } from '../types.ts';

const shot = (n: number, over: Partial<ShotPrompt> = {}): ShotPrompt => ({ shot: n, prompt: `prompt ${n}`, description: 'd', characters: ['Elias'], environment: 'Harbor', ...over }) as ShotPrompt;
let counter = 0;
const id = () => `id-${(counter += 1)}`;

test('every shot gets an id once, and keeps it when the shot is renumbered or moved', () => {
  const once = reconcileShotTracking([shot(1), shot(2)], id);
  assert.deepEqual(once.map((s) => s.shotId), ['id-1', 'id-2']);
  const renumbered = reconcileShotTracking([{ ...once[1], shot: 1 }, { ...once[0], shot: 2 }], id);
  assert.deepEqual(renumbered.map((s) => [s.shot, s.shotId]), [[1, 'id-2'], [2, 'id-1']]);
});

test('nothing changed returns the same array (safe to run on every state change)', () => {
  const once = reconcileShotTracking([shot(1, { imageUrl: 'file:///a.png' })], id);
  assert.equal(reconcileShotTracking(once, id), once);
});

test('a picture made from the current inputs is up to date; changing the prompt afterwards marks it out of date', () => {
  let shots = reconcileShotTracking([shot(1, { imageUrl: 'file:///a.png' })], id);
  assert.equal(isShotStale(shots[0]), false);
  shots = reconcileShotTracking([{ ...shots[0], prompt: 'a different prompt' }], id);
  assert.deepEqual(shotStaleness(shots[0]), { image: true, video: false });
  assert.deepEqual(staleShots(shots).map((s) => [s.shot, s.image, s.video]), [[1, true, false]]);
});

test('making the picture again (a new picture) clears the mark', () => {
  let shots = reconcileShotTracking([shot(1, { imageUrl: 'file:///a.png' })], id);
  shots = reconcileShotTracking([{ ...shots[0], prompt: 'changed' }], id);
  assert.equal(isShotStale(shots[0]), true);
  shots = reconcileShotTracking([{ ...shots[0], imageUrl: 'file:///b.png' }], id);
  assert.equal(isShotStale(shots[0]), false);
});

test('notes and non-input fields do not mark anything', () => {
  let shots = reconcileShotTracking([shot(1, { imageUrl: 'file:///a.png' })], id);
  shots = reconcileShotTracking([{ ...shots[0], description: 'just a note', isGenerating: false, analysisNotes: ['x'] }], id);
  assert.equal(isShotStale(shots[0]), false);
});

test('a camera, lens, character or location change marks the picture; the field order of nested values does not', () => {
  const base = reconcileShotTracking([shot(1, { imageUrl: 'file:///a.png', outfitSelections: { a: '1', b: '2' } })], id)[0];
  assert.equal(isShotStale({ ...base, outfitSelections: { b: '2', a: '1' } }), false, 'same values, other key order');
  for (const change of [{ lensPresetId: 'wide-24' }, { characters: ['Mara'] }, { environment: 'Cliff' }, { lightingPresetId: 'golden' }, { cameraYaw: 30 }]) {
    assert.equal(isShotStale({ ...base, ...change } as ShotPrompt), true, JSON.stringify(change));
  }
});

test('a clip goes out of date when the motion changes or its starting picture is replaced, but not when only the prompt wording of notes changes', () => {
  let shots = reconcileShotTracking([shot(1, { imageUrl: 'file:///a.png', videoUrl: 'file:///a.mp4' })], id);
  assert.equal(isShotStale(shots[0]), false);
  const motion = { ...shots[0], cameraMovementPreset: 'dolly-in' } as ShotPrompt;
  assert.deepEqual(shotStaleness(motion), { image: false, video: true }, 'the picture is fine, the clip is not');
  const newPicture = reconcileShotTracking([{ ...shots[0], imageUrl: 'file:///b.png' }], id)[0];
  assert.deepEqual(shotStaleness(newPicture), { image: false, video: true }, 'a new starting picture leaves the old clip behind');
  assert.equal(videoInputsHash(shots[0]) === videoInputsHash(newPicture), true, 'the picture is tracked beside the hash, so a save that renames it does not change the hash');
});

test('a legacy project\'s first look counts as up to date; removed media drops its baseline', () => {
  const legacy = reconcileShotTracking([shot(1, { imageUrl: 'file:///a.png', prompt: 'edited long ago' })], id);
  assert.equal(isShotStale(legacy[0]), false);
  const gone = reconcileShotTracking([{ ...legacy[0], imageUrl: undefined }], id)[0];
  assert.equal(gone.mediaBaseline, undefined);
});

test('keeping the current media on purpose clears the mark', () => {
  let shots = reconcileShotTracking([shot(1, { imageUrl: 'file:///a.png' })], id);
  const edited = { ...shots[0], prompt: 'changed my mind' } as ShotPrompt;
  assert.equal(isShotStale(edited), true);
  assert.equal(isShotStale(acceptCurrentMedia(edited)), false);
});

test('a shot with no media is never out of date', () => {
  const shots = reconcileShotTracking([shot(1), shot(2, { prompt: 'x' })], id);
  assert.equal(staleShots(shots).length, 0);
  assert.equal(imageInputsHash(shots[0]) === imageInputsHash(shots[1]), false);
});

test('the same file has the same key as a file:// address, a relative path and in another folder, so the mark survives a save and reload', async () => {
  const { mediaKeyOf, baselineForSavedPaths } = await import('./shotIdentity.ts');
  const a = mediaKeyOf('file:///home/me/Projects/Film/media/images/storyboards/shot_01_image_v1.png');
  assert.equal(a, mediaKeyOf('media/images/storyboards/shot_01_image_v1.png'));
  assert.equal(a, mediaKeyOf('file:///D:/Other%20Folder/Film/media/images/storyboards/shot_01_image_v1.png'), 'moved project folder, spaces encoded');
  assert.notEqual(a, mediaKeyOf('media/images/storyboards/shot_02_image_v1.png'));
  assert.equal(mediaKeyOf(''), '');
  assert.equal(mediaKeyOf('blob:abc') === mediaKeyOf('blob:abd'), false);
  // The saver names the file itself: the baseline written to disk uses the saved path.
  const baseline = { image: { hash: 'h', media: mediaKeyOf('file:///x/media/images/storyboards/shot_001.png') } };
  const saved = baselineForSavedPaths(baseline, { imagePath: 'media/images/storyboards/shot_01_image_v1.png' });
  assert.equal(saved?.image?.media, mediaKeyOf('file:///other/media/images/storyboards/shot_01_image_v1.png'));
  assert.equal(saved?.image?.hash, 'h');
  assert.equal(baselineForSavedPaths(baseline, {}), undefined, 'no saved picture, nothing to keep');
  assert.equal(baselineForSavedPaths(undefined, { imagePath: 'media/a.png' }), undefined);
});

// A new picture is held as a data: address of several megabytes; keying it used to cost about 50 ms each, per shot, per redraw, and froze the
// Project Hub for 10 to 15 seconds while a 44-shot storyboard was being made (APP-937).
const fakePicture = (seed: number, length: number): string => `data:image/jpeg;base64,${Buffer.alloc(Math.floor((length * 3) / 4), seed).toString('base64')}`;

test('a long data: picture gets a stable key that tells different pictures apart, and keying 44 of them is instant', async () => {
  const { mediaKeyOf } = await import('./shotIdentity.ts');
  const pictures = Array.from({ length: 44 }, (_, i) => fakePicture(i + 1, 3_000_000));
  const started = Date.now();
  const keys = pictures.map((picture) => mediaKeyOf(picture));
  const elapsed = Date.now() - started;
  assert.equal(new Set(keys).size, 44, 'every different picture has its own key');
  assert.deepEqual(pictures.map((picture) => mediaKeyOf(picture)), keys, 'the same picture always has the same key');
  assert.ok(elapsed < 250, `44 pictures of 3 MB took ${elapsed} ms; the whole-address hash took about 2,000 ms`);
  // The same length with a different ending or a different middle part is a different picture.
  const a = fakePicture(7, 500_000);
  assert.notEqual(mediaKeyOf(a), mediaKeyOf(`${a.slice(0, -10)}ZZZZZZZZZZ`));
  assert.notEqual(mediaKeyOf(a), mediaKeyOf(fakePicture(8, 500_000)));
});

test('a short data: address and a path are keyed as before', async () => {
  const { mediaKeyOf } = await import('./shotIdentity.ts');
  const small = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
  assert.notEqual(mediaKeyOf(small), mediaKeyOf(small.replace('iVBOR', 'iVBOS')));
  assert.equal(mediaKeyOf(small), mediaKeyOf(small));
  assert.equal(mediaKeyOf('file:///home/me/Film/media/images/storyboards/shot_01_image_v1.png'), mediaKeyOf('media/images/storyboards/shot_01_image_v1.png'));
});

// A clip made while its starting picture was still a data: address must not turn "out of date" once the project is saved and reopened, when the picture has its project path.
test('a clip stays up to date after save and reload, although its starting picture changed address when it was saved', async () => {
  const { baselineForSavedPaths } = await import('./shotIdentity.ts');
  const live = reconcileShotTracking([shot(1, { imageUrl: 'data:image/png;base64,AAAA', videoUrl: 'blob:clip-1' })], id)[0];
  assert.equal(isShotStale(live), false);
  const saved = baselineForSavedPaths(live.mediaBaseline as never, { imagePath: 'media/images/storyboards/shot_01_image_v1.png', videoPath: 'media/videos/storyboards/shot_01_video.mp4' });
  const reloaded = { ...live, imageUrl: 'file:///F:/Film/media/images/storyboards/shot_01_image_v1.png', videoUrl: 'file:///F:/Film/media/videos/storyboards/shot_01_video.mp4', mediaBaseline: saved } as ShotPrompt;
  assert.equal(shotStaleness(reloaded).video, false, 'the clip is the same, only the picture address changed');
  assert.equal(shotStaleness(reloaded).image, false);
  // A truly new picture still leaves the clip behind.
  const replaced = { ...reloaded, imageUrl: 'file:///F:/Film/media/images/storyboards/shot_01_image_v2.png' } as ShotPrompt;
  assert.equal(shotStaleness(replaced).video, true);
});

test('a clip fingerprint an older build wrote is taken up to date once on open, and a later edit is still caught (APP-1097)', () => {
  const base = reconcileShotTracking([shot(1, { imageUrl: 'file:///a.png', videoUrl: 'file:///v.mp4' })], id)[0];
  // What a project saved by an older build holds: a clip fingerprint with no start-picture key, made from an address that no longer exists.
  const legacy = { ...base, mediaBaseline: { ...base.mediaBaseline, video: { hash: 'made-from-a-temporary-address', media: (base.mediaBaseline as any).video.media } } } as ShotPrompt;
  assert.equal(shotStaleness(legacy).video, true, 'before the upgrade it reads out of date for no real reason');
  const opened = reconcileShotTracking([legacy], id)[0];
  assert.equal(shotStaleness(opened).video, false);
  assert.equal((opened.mediaBaseline as any).video.image !== undefined, true, 'the upgraded fingerprint has the start-picture key');
  assert.equal(reconcileShotTracking([opened], id)[0], opened, 'and it is stable on the next change');
  const edited = reconcileShotTracking([{ ...opened, prompt: 'a different prompt' }], id)[0];
  assert.equal(shotStaleness(edited).video, true, 'an edit made after the upgrade is caught');
});
