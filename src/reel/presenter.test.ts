import test from 'node:test';
import assert from 'node:assert/strict';
import { REEL_FORMATS } from './reelTypes.ts';
import { buildPresenterRequest, checkPresenter, getPresenterMode, presenterAudioPlan, presenterAudioSeconds, presenterBox, presenterCost, PRESENTER_MODES, PRESENTER_NOTICE, DEFAULT_PRESENTER_MODE } from './presenter.ts';

const clip = (index: number, offset: number, duration: number) => ({ index, url: '', offset, duration, timing: 'voice' as const });
const track = (...ends: number[]) => ({ clips: ends.map((end, i) => clip(i, i === 0 ? 0.35 : ends[i - 1] + 0.2, end - (i === 0 ? 0.35 : ends[i - 1] + 0.2))) });

test('the speech length runs to the end of the last clip, without the silent tail', () => {
  assert.equal(presenterAudioSeconds({ clips: [] }), 0);
  assert.equal(presenterAudioSeconds({ clips: [clip(0, 0.35, 2), clip(1, 2.55, 3.1)] }), 5.65);
  assert.deepEqual(presenterAudioPlan({ clips: [clip(0, 0.35, 2), clip(1, 2.55, 3.1)] }), {
    segments: [{ index: 0, offsetSeconds: 0.35, durationSeconds: 2 }, { index: 1, offsetSeconds: 2.55, durationSeconds: 3.1 }], totalSeconds: 5.65,
  });
});

test('the cost is the provider rate plus the app margin, rounded up to the cent, and says what it is for', () => {
  assert.equal(presenterCost(30, 'aurora-fal').dollars, 4.29); // 30 * 0.14 * 1.02 = 4.284
  assert.equal(presenterCost(30, 'omni-human').dollars, 4.9); // 30 * 0.16 * 1.02 = 4.896
  assert.equal(presenterCost(10, 'aurora-fal').label, 'about $1.43 for 10 s of presenter video');
  assert.equal(presenterCost(0, 'aurora-fal').dollars, 0);
  assert.equal(presenterCost(30, 'h3-lipsync-fal').dollars, 1.53); // 30 * 0.05 * 1.02
  assert.equal(DEFAULT_PRESENTER_MODE, 'h3-lipsync-fal', 'Aurora stops on 3 January 2027');
  assert.equal(getPresenterMode('nonsense').id, DEFAULT_PRESENTER_MODE);
});

test('nothing is sent without a voice track, a picture, or a length the mode accepts', () => {
  const ok = track(10);
  assert.match(checkPresenter({ track: null, hasImage: true, mode: 'aurora-fal' }).refusal ?? '', /Record the voice first/);
  assert.match(checkPresenter({ track: { clips: [] }, hasImage: true, mode: 'aurora-fal' }).refusal ?? '', /Record the voice first/);
  assert.match(checkPresenter({ track: ok, hasImage: false, mode: 'aurora-fal' }).refusal ?? '', /picture of the presenter/);
  const good = checkPresenter({ track: ok, hasImage: true, mode: 'aurora-fal' });
  assert.equal(good.ok, true);
  assert.equal(good.warning, undefined);
  assert.equal(good.cost.dollars, presenterCost(10, 'aurora-fal').dollars);
});

test('a voice that is shorter than the mode takes is refused before anything is sent', () => {
  const short = checkPresenter({ track: track(4), hasImage: true, mode: 'h3-lipsync-fal' });
  assert.equal(short.ok, false);
  assert.match(short.refusal ?? '', /4 seconds of speech and MiniMax H3 Max Lip Sync \(fal\) needs at least 5/);
  assert.equal(checkPresenter({ track: track(5), hasImage: true, mode: 'h3-lipsync-fal' }).ok, true);
  assert.equal(checkPresenter({ track: track(4), hasImage: true, mode: 'omni-human' }).ok, true);
});

test('a long reel is refused for a mode that cannot take it, and warned about where quality drops', () => {
  const long = track(40);
  const omni = checkPresenter({ track: long, hasImage: true, mode: 'omni-human' });
  assert.equal(omni.ok, false);
  assert.match(omni.refusal ?? '', /40 seconds of speech and OmniHuman \(Replicate\) takes at most 35/);
  const aurora = checkPresenter({ track: long, hasImage: true, mode: 'aurora-fal' });
  assert.equal(aurora.ok, true);
  assert.equal(aurora.warning, undefined);
  const edge = checkPresenter({ track: track(50), hasImage: true, mode: 'aurora-fal' });
  assert.match(edge.warning ?? '', /less reliable after 45 seconds/);
  assert.match(checkPresenter({ track: track(20), hasImage: true, mode: 'omni-human' }).warning ?? '', /15 seconds/);
  assert.equal(checkPresenter({ track: track(61), hasImage: true, mode: 'aurora-fal' }).ok, false);
});

test('the picture is square, inside the frame, clear of the platform bands on a tall frame, and never overlaps itself across corners', () => {
  for (const format of Object.keys(REEL_FORMATS) as Array<keyof typeof REEL_FORMATS>) {
    const { width, height } = REEL_FORMATS[format];
    for (const corner of ['top-left', 'top-right', 'bottom-left', 'bottom-right'] as const) {
      for (const size of ['small', 'medium', 'large'] as const) {
        const box = presenterBox(format, size, corner);
        assert.equal(box.width, box.height);
        assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height, `${format} ${corner} ${size} inside the frame`);
        if (height > width) {
          assert.ok(box.y >= height * 0.12, 'below the top band');
          assert.ok(box.y + box.height <= height * 0.75, 'above the bottom band and the captions');
        }
      }
    }
  }
  const vertical = presenterBox('9:16', 'medium', 'bottom-right');
  assert.deepEqual({ x: vertical.x, y: vertical.y, w: vertical.width }, { x: 1080 - 43 - 324, y: 1920 - 43 - 538 - 324, w: 324 });
  assert.equal(presenterBox('9:16', 'small', 'top-left', 'circle').cornerRadius, presenterBox('9:16', 'small', 'top-left').width / 2);
  assert.ok(presenterBox('1:1', 'large', 'top-left', 'rounded').cornerRadius < presenterBox('1:1', 'large', 'top-left').width / 4);
  const left = presenterBox('16:9', 'medium', 'top-left');
  const right = presenterBox('16:9', 'medium', 'top-right');
  assert.ok(left.x + left.width < right.x);
});

test('the request uses the mode’s own input check and smaller Aurora video by default', () => {
  const image = { base64: 'aW1n', mimeType: 'image/png' };
  const audio = { base64: 'YXVk', mimeType: 'audio/wav' };
  const aurora = buildPresenterRequest({ mode: 'aurora-fal', image, audio });
  assert.deepEqual(aurora.settings, { auroraResolution: '480p' });
  assert.equal(aurora.mode, 'aurora-fal');
  assert.equal(buildPresenterRequest({ mode: 'omni-human', image, audio }).settings, undefined);
  assert.equal(buildPresenterRequest({ mode: 'aurora-fal', image, audio, resolution: '720p' }).settings?.auroraResolution, '720p');
  assert.throws(() => buildPresenterRequest({ mode: 'omni-human', image, audio: null as never }), /audio/i);
});

test('the modes are talking-avatar modes the avatar workspace already has, and the notice names rights and labelling', () => {
  assert.deepEqual(PRESENTER_MODES.map((m) => m.id), ['h3-lipsync-fal', 'aurora-fal', 'omni-human']);
  assert.ok(PRESENTER_MODES.every((m) => m.warnAfterSeconds < m.maxSeconds && m.dollarsPerSecond > 0 && m.limitNote));
  assert.match(PRESENTER_NOTICE, /right to use/);
  assert.match(PRESENTER_NOTICE, /label/);
});
