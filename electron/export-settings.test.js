const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const ds = require('./export-settings');

test('normalizeDeliveryOptions defaults reproduce the classic HQ export', () => {
    const o = ds.normalizeDeliveryOptions({});
    assert.equal(o.outputKind, 'video');
    assert.equal(o.scaleMode, 'fit');
    assert.equal(o.bitrateMode, 'vbr');
    assert.equal(o.audio.enabled, false);
    assert.deepEqual(o.range, { start: 0, end: null });
    assert.equal(o.outputDirectory, null);
    assert.equal(o.overlays.timecode.enabled, false);
});

test('normalizeDeliveryOptions validates paths, ids and enums', () => {
    const o = ds.normalizeDeliveryOptions({
        outputKind: 'audio',
        scaleMode: 'zoom',
        jobId: '../../etc',
        outputDirectory: 'relative/dir',
        outputLut: { enabled: true, path: 'look.png' },
        overlays: { name: { enabled: true, text: '   ' }, image: { enabled: true, path: '' } },
        audio: { codec: 'opus', sampleRate: 22050, channels: 6 },
    });
    assert.equal(o.outputKind, 'audio');
    assert.equal(o.audio.enabled, true, 'audio-only always renders audio');
    assert.equal(o.audio.codec, 'aac');
    assert.equal(o.audio.sampleRate, 48000);
    assert.equal(o.audio.channels, 2);
    assert.equal(o.scaleMode, 'fit');
    assert.equal(o.jobId, null);
    assert.equal(o.outputDirectory, null);
    assert.equal(o.outputLut.enabled, false);
    assert.equal(o.overlays.name.enabled, false);
    assert.equal(o.overlays.image.enabled, false);
    assert.equal(ds.normalizeDeliveryOptions({ outputKind: 'still', audio: { enabled: true } }).audio.enabled, false);
});

test('buildClipFitFilter maps Einpassen / Füllen / Strecken', () => {
    assert.equal(ds.buildClipFitFilter('fit', 1920, 1080), 'scale=1920:1080:force_original_aspect_ratio=decrease,setsar=1');
    assert.equal(ds.buildClipFitFilter('fill', 1080, 1920), 'scale=1080:1920:force_original_aspect_ratio=increase,setsar=1');
    assert.equal(ds.buildClipFitFilter('stretch', 640, 480), 'scale=640:480,setsar=1');
});

test('resolveRenderRange clamps to the timeline and renders one frame for stills', () => {
    assert.deepEqual(ds.resolveRenderRange({ start: 0, end: null }, 10, 25), { start: 0, end: 10, duration: 10 });
    const clamped = ds.resolveRenderRange({ start: 4, end: 50 }, 10, 25);
    assert.equal(clamped.end, 10);
    assert.equal(clamped.duration, 6);
    const still = ds.resolveRenderRange({ start: 3 }, 10, 25, 'still');
    assert.equal(still.start, 3);
    assert.equal(still.duration, 0.04);
    const inverted = ds.resolveRenderRange({ start: 5, end: 2 }, 10, 25);
    assert.ok(inverted.end > inverted.start);
});

test('formatTimecode and escaping', () => {
    assert.equal(ds.formatTimecode(0, 25), '00:00:00:00');
    assert.equal(ds.formatTimecode(61.5, 24), '00:01:01:12');
    assert.equal(ds.formatTimecode(3600 + 0.04, 25), '01:00:00:01');
    assert.equal(ds.escapeDrawtext("Take 3: it's 100%, ok"), 'Take 3\\: it s 100 \\, ok');
    assert.equal(ds.escapeFilterValue('C:\\luts\\a.cube'), 'C\\:/luts/a.cube');
});

test('buildFinalVideoChain orders trim, LUT, style and burn-ins', () => {
    const chain = ds.buildFinalVideoChain({
        range: { start: 1, end: 3, duration: 2 },
        fps: 25,
        height: 1080,
        outputLut: { enabled: true, path: '/luts/show.cube' },
        styleFilter: 'hue=s=0',
        overlays: ds.normalizeDeliveryOptions({ overlays: { timecode: { enabled: true }, name: { enabled: true, text: 'Opener' } } }).overlays,
        fontFile: null,
    });
    assert.deepEqual(chain.slice(0, 4), ['trim=start=1:end=3', 'setpts=PTS-STARTPTS', "lut3d=file='/luts/show.cube'", 'hue=s=0']);
    assert.match(chain[4], /^drawtext=timecode='00\\:00\\:01\\:00':rate=25:fontsize=43:/);
    assert.match(chain[5], /^drawtext=text='Opener':.*x=w\*0\.03:y=h\*0\.03$/);
});

test('buildImageOverlayGraph scales relative to output width and positions with margins', () => {
    const image = ds.normalizeDeliveryOptions({ overlays: { image: { enabled: true, path: '/a.png', position: 'bottom-right', scalePercent: 10, opacity: 0.5 } } }).overlays.image;
    const [scale, overlay] = ds.buildImageOverlayGraph({ baseLabel: 'prog', inputIndex: 3, outLabel: 'out', image, width: 1920 });
    assert.equal(scale, '[3:v]format=rgba,scale=192:-2,colorchannelmixer=aa=0.5[out_img]');
    assert.equal(overlay, "[prog][out_img]overlay=x='main_w-overlay_w-main_w*0.03':y='main_h-overlay_h-main_h*0.03':shortest=1:format=auto[out]");
});

test('brand logos: one per corner, images only, values kept in range', () => {
    const logos = ds.normalizeDeliveryOptions({ overlays: { brandLogos: [
        { path: '/kits/a/logo-top-left.png', corner: 'top-left', scalePercent: 12, marginFraction: 0.0926, opacity: 0.9 },
        { path: '/kits/a/second.png', corner: 'top-left' },
        { path: '/kits/a/clip.mp4', corner: 'top-right' },
        { path: '/kits/a/logo.png', corner: 'middle' },
        { path: '/kits/a/logo-bottom-right.webp', corner: 'bottom-right', scalePercent: 900, marginFraction: 9, opacity: -1 },
    ] } }).overlays.brandLogos;
    assert.deepEqual(logos, [
        { path: '/kits/a/logo-top-left.png', corner: 'top-left', scalePercent: 12, marginFraction: 0.0926, opacity: 0.9 },
        { path: '/kits/a/logo-bottom-right.webp', corner: 'bottom-right', scalePercent: 100, marginFraction: 0.5, opacity: 0 },
    ]);
    assert.deepEqual(ds.normalizeDeliveryOptions({}).overlays.brandLogos, []);
});

test('buildBrandLogoGraph chains one overlay per logo from its own corner', () => {
    const logos = ds.normalizeBrandLogos([
        { path: '/a.png', corner: 'top-left', scalePercent: 12, marginFraction: 0.0926, opacity: 1 },
        { path: '/b.png', corner: 'bottom-right', scalePercent: 20, marginFraction: 0.05, opacity: 0.5 },
    ]);
    const { filters, outLabel } = ds.buildBrandLogoGraph({ baseLabel: 'prog', firstInputIndex: 4, logos, width: 1920 });
    assert.deepEqual(filters, [
        '[4:v]format=rgba,scale=230:-2,colorchannelmixer=aa=1[brand0_img]',
        "[prog][brand0_img]overlay=x='main_h*0.0926':y='main_h*0.0926':shortest=1:format=auto[brand0]",
        '[5:v]format=rgba,scale=384:-2,colorchannelmixer=aa=0.5[brand1_img]',
        "[brand0][brand1_img]overlay=x='main_w-overlay_w-main_h*0.05':y='main_h-overlay_h-main_h*0.05':shortest=1:format=auto[brand1]",
    ]);
    assert.equal(outLabel, 'brand1');
    assert.deepEqual(ds.buildBrandLogoGraph({ baseLabel: 'prog', firstInputIndex: 4, logos: [], width: 1920 }), { filters: [], outLabel: 'prog' });
});

test('opening and closing clips are accepted for a video export only', () => {
    const video = ds.normalizeDeliveryOptions({ outputKind: 'video', bumpers: { intro: ' /kits/a/intro.1.mp4 ', outro: '/kits/a/outro.1.MOV' } }).bumpers;
    assert.deepEqual(video, { intro: '/kits/a/intro.1.mp4', outro: '/kits/a/outro.1.MOV' });
    assert.deepEqual(ds.normalizeDeliveryOptions({ outputKind: 'still', bumpers: { intro: '/kits/a/intro.1.mp4' } }).bumpers, { intro: null, outro: null });
    assert.deepEqual(ds.normalizeDeliveryOptions({ outputKind: 'video', bumpers: { intro: '/kits/a/logo.png', outro: 5 } }).bumpers, { intro: null, outro: null });
    assert.deepEqual(ds.normalizeDeliveryOptions({}).bumpers, { intro: null, outro: null });
});

test('buildBumperGraph joins opening, program and closing with matching sound', () => {
    const graph = ds.buildBumperGraph({
        videoLabel: 'brand1', audioLabel: 'aout', width: 1920, height: 1080, fps: 24, sampleRate: 48000, channels: 2,
        bumpers: [
            { position: 'outro', inputIndex: 6, hasAudio: false, durationSeconds: 2.5 },
            { position: 'intro', inputIndex: 5, hasAudio: true, durationSeconds: 3 },
        ],
    });
    assert.deepEqual(graph.filters, [
        '[5:v]scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:black,setsar=1,fps=24,setpts=PTS-STARTPTS[bump0v]',
        '[5:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,apad=whole_dur=3,atrim=duration=3,asetpts=PTS-STARTPTS[bump0a]',
        '[6:v]scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:black,setsar=1,fps=24,setpts=PTS-STARTPTS[bump1v]',
        'anullsrc=r=48000:cl=stereo,atrim=duration=2.5[bump1a]',
        '[brand1]setsar=1,fps=24,setpts=PTS-STARTPTS[bumpprogv]',
        '[aout]asetpts=PTS-STARTPTS[bumpproga]',
        '[bump0v][bump0a][bumpprogv][bumpproga][bump1v][bump1a]concat=n=3:v=1:a=1[joinedv][joineda]',
    ]);
    assert.deepEqual([graph.videoLabel, graph.audioLabel], ['joinedv', 'joineda']);
});

test('buildBumperGraph without sound joins video only, and without clips changes nothing', () => {
    const silent = ds.buildBumperGraph({ videoLabel: 'prog', audioLabel: null, width: 1080, height: 1920, fps: 30, bumpers: [{ position: 'intro', inputIndex: 2, hasAudio: true, durationSeconds: 4 }] });
    assert.equal(silent.filters.length, 3);
    assert.equal(silent.filters[2], '[bump0v][bumpprogv]concat=n=2:v=1:a=0[joinedv]');
    assert.equal(silent.audioLabel, null);
    assert.deepEqual(ds.buildBumperGraph({ videoLabel: 'prog', audioLabel: 'aout', bumpers: [], width: 1920, height: 1080, fps: 24 }), { filters: [], videoLabel: 'prog', audioLabel: 'aout' });
});

test('buildAtempoChain splits speeds outside 0.5–2', () => {
    assert.deepEqual(ds.buildAtempoChain(1), []);
    assert.deepEqual(ds.buildAtempoChain(4), ['atempo=2', 'atempo=2']);
    assert.deepEqual(ds.buildAtempoChain(0.25), ['atempo=0.5', 'atempo=0.5']);
    assert.deepEqual(ds.buildAtempoChain(1.5), ['atempo=1.5']);
});

test('buildAudioGraph mixes, delays, trims and pads to the range', () => {
    const range = { start: 1, end: 3, duration: 2 };
    const graph = ds.buildAudioGraph({
        range,
        entries: [
            { inputIndex: 0, start: 0, end: 4, sourceIn: 0, sourceOut: 4, speed: 1, volume: 1 },
            { inputIndex: 2, start: 2.5, end: 3.5, sourceIn: 1, sourceOut: 3, speed: 2, volume: 0.5 },
            { inputIndex: 5, start: 6, end: 7, sourceIn: 0, sourceOut: 1, speed: 1, volume: 1 },
        ],
    });
    assert.equal(graph.sourceCount, 2, 'clip outside the range is dropped');
    assert.match(graph.filters[1], /^\[2:a\]atrim=start=1:end=3,asetpts=PTS-STARTPTS,atempo=2,atrim=duration=1,volume=0\.5,.*adelay=2500:all=1\[a1\]$/);
    assert.equal(graph.filters[2], '[a0][a1]amix=inputs=2:normalize=0:dropout_transition=0,atrim=start=1:end=3,asetpts=PTS-STARTPTS,apad=whole_dur=2,atrim=duration=2[aout]');
    const silent = ds.buildAudioGraph({ range, entries: [], channels: 1 });
    assert.deepEqual(silent.filters, ['anullsrc=r=48000:cl=mono,atrim=duration=2[aout]']);
});

test('buildAudioEncodingOptions keeps PCM out of MP4', () => {
    const audio = { codec: 'pcm_s24le', sampleRate: 48000, channels: 2, bitrateKbps: 320 };
    assert.deepEqual(ds.buildAudioEncodingOptions(audio, 'mov'), ['-c:a', 'pcm_s24le', '-ar', '48000', '-ac', '2']);
    assert.deepEqual(ds.buildAudioEncodingOptions(audio, 'mp4'), ['-c:a', 'aac', '-ar', '48000', '-ac', '2', '-b:a', '320k']);
});

test('applyBitrateMode rewrites rate control for CBR and VBR max', () => {
    const base = ['-c:v libx264', '-b:v 10000k', '-maxrate 13500k', '-bufsize 20000k', '-an'];
    assert.deepEqual(ds.applyBitrateMode(base, { bitrateMode: 'cbr', bitrateKbps: 10000 }),
        ['-c:v libx264', '-b:v 10000k', '-maxrate 10000k', '-minrate 10000k', '-bufsize 10000k', '-an']);
    assert.deepEqual(ds.applyBitrateMode(base, { bitrateMode: 'vbr', bitrateKbps: 10000, maxBitrateKbps: 16000 }),
        ['-c:v libx264', '-b:v 10000k', '-maxrate 16000k', '-bufsize 20000k', '-an']);
    const prores = ['-c:v prores_ks', '-profile:v 3'];
    assert.deepEqual(ds.applyBitrateMode(prores, { bitrateMode: 'cbr', bitrateKbps: 10000 }), prores, 'ProRes has no bitrate');
});

test('applyProfileOverrides handles ProRes variants and x264 profile/level', () => {
    const prores = ['-c:v prores_ks', '-profile:v 3', '-pix_fmt yuv422p10le'];
    assert.deepEqual(ds.applyProfileOverrides(prores, { codec: 'prores_ks', proresProfile: '4444' }), ['-c:v prores_ks', '-profile:v 4', '-pix_fmt yuva444p10le']);
    const x264 = ['-c:v libx264', '-profile:v high', '-level 4.1'];
    assert.deepEqual(ds.applyProfileOverrides(x264, { codec: 'libx264', profile: 'main', level: '5.1' }), ['-c:v libx264', '-profile:v main', '-level 5.1']);
});

test('metadata args and output paths', () => {
    assert.deepEqual(ds.buildMetadataArgs({ title: 'A\nB', author: '', comment: 'c' }), ['-metadata', 'title=A B', '-metadata', 'comment=c']);
    const root = path.join(path.sep, 'proj');
    assert.equal(ds.resolveDeliveryOutputPath({ folderPath: root, filename: 'film.mov', outputKind: 'video', container: 'mov' }).outputPath, path.join(root, 'exports', 'film.mov'));
    assert.equal(ds.resolveDeliveryOutputPath({ folderPath: root, filename: 'film.mov', outputKind: 'audio', audioCodec: 'pcm_s16le' }).outputPath, path.join(root, 'exports', 'film.wav'));
    const seq = ds.resolveDeliveryOutputPath({ folderPath: root, outputDirectory: path.join(root, 'out'), filename: 'shot', outputKind: 'sequence', imageFormat: 'exr' });
    assert.equal(seq.outputPath, path.join(root, 'out', 'shot', 'shot_%05d.exr'));
    assert.equal(seq.resultPath, path.join(root, 'out', 'shot'));
    assert.equal(ds.parseTimemark('00:01:02.50'), 62.5);
    assert.equal(ds.cancelSentinelName('job-1'), '.cancel-job-1');
});

test('buildAudioGraph can put a peak limiter on the mix, and export settings turn it on by default', () => {
    const range = { start: 0, end: 2, duration: 2 };
    const entries = [{ inputIndex: 0, start: 0, end: 2, sourceIn: 0, sourceOut: 2, speed: 1, volume: 1 }, { inputIndex: 1, start: 0, end: 2, sourceIn: 0, sourceOut: 2, speed: 1, volume: 1 }];
    const on = ds.buildAudioGraph({ range, entries, limiter: true });
    assert.match(on.filters[on.filters.length - 1], /amix=inputs=2:normalize=0:dropout_transition=0,alimiter=limit=0\.95:attack=5:release=50:level=false,atrim=/);
    assert.doesNotMatch(ds.buildAudioGraph({ range, entries }).filters.join(' '), /alimiter/);
    assert.equal(ds.normalizeDeliveryOptions({ audio: { enabled: true } }).audio.limiter, true);
    assert.equal(ds.normalizeDeliveryOptions({ audio: { enabled: true, limiter: false } }).audio.limiter, false);
});

test('a loudness target puts loudnorm on the mix and is read from the export settings (audit E-006)', () => {
  const ds = require('./export-settings');
  const range = { start: 0, end: 2, duration: 2 };
  const entries = [{ inputIndex: 0, start: 0, end: 2, sourceIn: 0, sourceOut: 2, speed: 1, volume: 1 }];
  const off = ds.buildAudioGraph({ range, entries });
  assert.doesNotMatch(off.filters.join(';'), /loudnorm/);
  const on = ds.buildAudioGraph({ range, entries, loudnessLufs: -14 });
  assert.match(on.filters.join(';'), /loudnorm=I=-14:TP=-1:LRA=11/);
  assert.equal(ds.normalizeDeliveryOptions({ audio: { loudnessLufs: -23 } }).audio.loudnessLufs, -23);
  assert.equal(ds.normalizeDeliveryOptions({ audio: {} }).audio.loudnessLufs, null);
  assert.equal(ds.normalizeDeliveryOptions({ audio: { loudnessLufs: 'abc' } }).audio.loudnessLufs, null);
  assert.equal(ds.normalizeDeliveryOptions({ audio: { loudnessLufs: -100 } }).audio.loudnessLufs, -40);
});

test('NTSC frame rates are snapped to the exact 1001 fractions before they reach FFmpeg (audit E-014)', () => {
  const { exactFps } = require('./ffmpeg-handler');
  assert.equal(exactFps(29.97), 30000 / 1001);
  assert.equal(exactFps(23.976), 24000 / 1001);
  assert.equal(exactFps(59.94), 60000 / 1001);
  assert.equal(exactFps(30), 30);
  assert.equal(exactFps(25), 25);
  assert.equal(exactFps(undefined), 30);
});

test('one decision picks the audio source and both sources share the final audio stage (audit E-005)', () => {
  const { describeAudioSource } = require('./export-settings');
  assert.equal(describeAudioSource({ mixdownAvailable: true, hasSoundMix: true, fromMixer: false }).source, 'mixer');
  assert.equal(describeAudioSource({ mixdownAvailable: true, hasSoundMix: false, fromMixer: true }).source, 'mixer');
  assert.equal(describeAudioSource({ mixdownAvailable: true, hasSoundMix: false, fromMixer: false }).source, 'clips');
  const missing = describeAudioSource({ mixdownAvailable: false, hasSoundMix: true, fromMixer: true });
  assert.equal(missing.source, 'clips');
  assert.match(missing.why, /not available/);
});

test('buildExportNotices names the video encoder, a fallback and a duck setting the Sound mix ignored', () => {
  const { buildExportNotices } = require('./export-settings');
  assert.deepEqual(buildExportNotices({ encoder: { codec: 'h264_nvenc', label: 'NVIDIA H.264', fallbackReason: null } }), ['Video encoder: NVIDIA H.264 (h264_nvenc).']);
  assert.deepEqual(
    buildExportNotices({ encoder: { codec: 'libx264', label: 'CPU x264', fallbackReason: 'Intel Quick Sync H.264 is not available on this PC. Using CPU x264.' } }),
    ['Intel Quick Sync H.264 is not available on this PC. Using CPU x264. Video encoder: CPU x264 (libx264).'],
  );
  assert.deepEqual(buildExportNotices({ encoder: null, duckNotApplied: true }), ['Lower music under voices was not applied: this project has a Sound mix (use Sound > Duck music).']);
  assert.deepEqual(buildExportNotices({}), []);
  assert.deepEqual(buildExportNotices(), []);
});

test('corner mark: off adds no filter, blur is a delogo box at the bottom-right, crop cuts 5% per edge and scales back', () => {
    assert.equal(ds.buildCornerMarkFilter('off', 1920, 1080), null);
    assert.equal(ds.buildCornerMarkFilter(undefined, 1920, 1080), null);
    assert.equal(ds.buildCornerMarkFilter('wipe', 1920, 1080), null);
    assert.equal(ds.buildCornerMarkFilter('blur', 1920, 1080), 'delogo=x=1623:y=968:w=268:h=96');
    assert.equal(ds.buildCornerMarkFilter('blur', 1280, 720), 'delogo=x=1083:y=645:w=178:h=64');
    assert.equal(ds.buildCornerMarkFilter('blur', 1080, 1920), 'delogo=x=914:y=1719:w=150:h=172');
    assert.equal(ds.buildCornerMarkFilter('crop', 1920, 1080), 'crop=1728:972:96:54,scale=1920:1080:flags=lanczos,setsar=1');
    assert.equal(ds.buildCornerMarkFilter('crop', 1280, 720), 'crop=1152:648:64:36,scale=1280:720:flags=lanczos,setsar=1');
});

test('corner mark: the delogo box stays inside the frame, with even sizes, at any frame size', () => {
    for (const [w, h] of [[16, 16], [24, 18], [100, 60], [641, 361], [642, 362], [1080, 1920], [1920, 1080], [3840, 2160], [7680, 4320]]) {
        const m = /^delogo=x=(\d+):y=(\d+):w=(\d+):h=(\d+)$/.exec(ds.buildCornerMarkFilter('blur', w, h));
        assert.ok(m, `${w}x${h}`);
        const [x, y, bw, bh] = m.slice(1).map(Number);
        const fw = Math.max(16, w);
        const fh = Math.max(16, h);
        assert.ok(x >= 2 && y >= 2, `${w}x${h} starts inside`);
        assert.ok(x + bw <= fw - 2 && y + bh <= fh - 2, `${w}x${h} ends inside`);
        assert.ok(bw % 2 === 0 && bh % 2 === 0 && bw >= 2 && bh >= 2, `${w}x${h} even sizes`);
        // Bottom-right: the box sits in the right and lower part of the frame.
        if (w >= 100) assert.ok(x > fw / 2 && y > fh / 2, `${w}x${h} bottom-right`);
        const c = /^crop=(\d+):(\d+):(\d+):(\d+),scale=(\d+):(\d+):/.exec(ds.buildCornerMarkFilter('crop', w, h));
        const [cw, ch, cx, cy, sw, sh] = c.slice(1).map(Number);
        assert.ok(cw % 2 === 0 && ch % 2 === 0 && cx % 2 === 0 && cy % 2 === 0, `${w}x${h} crop even`);
        assert.ok(cx + cw <= fw && cy + ch <= fh, `${w}x${h} crop inside`);
        assert.deepEqual([sw, sh], [fw, fh]);
    }
});

test('corner mark: normalizeDeliveryOptions defaults to off, keeps blur/crop, rejects anything else and ignores it for audio', () => {
    assert.equal(ds.normalizeDeliveryOptions({}).hideCornerMark, 'off');
    assert.equal(ds.normalizeDeliveryOptions({ hideCornerMark: 'blur' }).hideCornerMark, 'blur');
    assert.equal(ds.normalizeDeliveryOptions({ hideCornerMark: 'crop' }).hideCornerMark, 'crop');
    assert.equal(ds.normalizeDeliveryOptions({ hideCornerMark: 'sharpen' }).hideCornerMark, 'off');
    assert.equal(ds.normalizeDeliveryOptions({ hideCornerMark: true }).hideCornerMark, 'off');
    assert.equal(ds.normalizeDeliveryOptions({ outputKind: 'audio', hideCornerMark: 'blur' }).hideCornerMark, 'off');
    assert.deepEqual(ds.CORNER_MARK_MODES, ['off', 'blur', 'crop']);
});

test('AI label: normalised, drawn last, sized by the shorter side, never on a sound file', () => {
    const raw = { overlays: { aiLabel: { enabled: true, text: 'AI-generated content', position: 'bottom-left' } } };
    const o = ds.normalizeDeliveryOptions(raw);
    assert.equal(o.overlays.aiLabel.enabled, true);
    const tall = ds.buildFinalVideoChain({ range: null, fps: 30, width: 1080, height: 1920, overlays: o.overlays });
    assert.match(tall.at(-1), /drawtext=text='AI-generated content'/);
    assert.match(tall.at(-1), /fontsize=28/);
    assert.equal(ds.normalizeDeliveryOptions({ ...raw, outputKind: 'audio' }).overlays.aiLabel.enabled, false);
    assert.equal(ds.normalizeDeliveryOptions({}).overlays.aiLabel.enabled, false);
});

test('corner mark: the filter comes right after the trim and before the LUT, style and burn-ins', () => {
    const base = { range: { start: 0, end: 2, duration: 2 }, fps: 25, width: 1920, height: 1080, outputLut: { enabled: true, path: '/luts/a.cube' }, styleFilter: 'hue=s=0', overlays: ds.normalizeDeliveryOptions({ overlays: { name: { enabled: true, text: 'A' } } }).overlays, fontFile: null };
    const off = ds.buildFinalVideoChain({ ...base, hideCornerMark: 'off' });
    assert.deepEqual(off, ds.buildFinalVideoChain({ ...base }), 'off is the same as not set');
    assert.ok(!off.some((part) => /delogo|crop=/.test(part)));
    const on = ds.buildFinalVideoChain({ ...base, hideCornerMark: 'blur' });
    assert.equal(on.length, off.length + 1);
    assert.deepEqual(on.slice(0, 4), ['trim=start=0:end=2', 'setpts=PTS-STARTPTS', 'delogo=x=1623:y=968:w=268:h=96', "lut3d=file='/luts/a.cube'"]);
});
