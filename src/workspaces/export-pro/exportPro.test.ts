import test from 'node:test';
import assert from 'node:assert/strict';

import {
    DEFAULT_DELIVERY_SETTINGS,
    DELIVERY_PRESETS,
    applyPreset,
    buildRenderPayload,
    constrainVideo,
    estimateOutputBytes,
    formatBytes,
    formatTimecode,
    outputFileName,
    parseTimecode,
    resolveRange,
    type DeliverySettings,
} from './deliveryModel.ts';
import {
    createDefaultExportState,
    deserializeExportState,
    nextRunnableJob,
    queueSummary,
    serializeExportState,
    updateJob,
} from './exportState.ts';
import { EXPORT_COMMANDS, listExportCommands, runExportCommand } from './commands.ts';

const clone = (): DeliverySettings => JSON.parse(JSON.stringify(DEFAULT_DELIVERY_SETTINGS));
let seq = 0;
const ctx = { timelineDuration: 10, stillTime: 2, timelineName: 'Sequenz 01', now: 1, makeId: () => `j${++seq}` };

test('presets map onto codec settings', () => {
    const ids = DELIVERY_PRESETS.map((preset) => preset.id);
    for (const id of ['hq-1080-h264', 'match-source-high', 'prores-422-hq', 'prores-4444', 'h265-10bit', 'youtube-1080', 'youtube-4k', 'instagram-916', 'draft-720', 'quick-browser']) {
        assert.ok(ids.includes(id), id);
    }
    const yt4k = applyPreset(clone(), 'youtube-4k');
    assert.equal(yt4k.video.width, 3840);
    assert.equal(yt4k.video.bitrateKbps, 45000);
    const match = applyPreset(clone(), 'match-source-high', { width: 2048, height: 857, fps: 24 });
    assert.deepEqual([match.video.width, match.video.height, match.video.fps], [2048, 858, 24]);
    const p4444 = applyPreset(clone(), 'prores-4444');
    assert.equal(p4444.video.codec, 'prores');
    assert.equal(p4444.video.proresProfile, '4444');
    assert.equal(p4444.audio.codec, 'pcm_s24le');
    const insta = applyPreset(clone(), 'instagram-916');
    assert.equal(insta.video.scaleMode, 'fill');
    assert.equal(applyPreset(clone(), 'quick-browser').engine, 'browser');
    assert.equal(applyPreset(clone(), 'audio-only').audioOnly.codec, 'pcm_s24le');
    assert.equal(applyPreset(clone(), 'nope').presetId, 'custom');
});

test('constrainVideo enforces codec rules', () => {
    const v = constrainVideo({ ...DEFAULT_DELIVERY_SETTINGS.video, codec: 'prores', container: 'mp4', bitDepth: 8 });
    assert.equal(v.container, 'mov');
    assert.equal(v.bitDepth, 10);
    const h = constrainVideo({ ...DEFAULT_DELIVERY_SETTINGS.video, codec: 'hevc', bitDepth: 10, width: 1919 });
    assert.equal(h.profile, 'main10');
    assert.equal(h.width, 1920);
    assert.equal(constrainVideo({ ...DEFAULT_DELIVERY_SETTINGS.video, codec: 'h264', bitDepth: 10 }).profile, 'high10');
});

test('file size estimate uses bitrate × duration', () => {
    const s = clone();
    // 20 Mbit/s video + 320 kbit/s audio for 60 s, +1 % container overhead
    assert.equal(estimateOutputBytes('media', s, 60), Math.round(((20_000_000 + 320_000) * 60 / 8) * 1.01));
    const prores = applyPreset(clone(), 'prores-422-hq', { width: 1920, height: 1080, fps: 30 });
    const bytes = estimateOutputBytes('media', prores, 10) || 0;
    assert.ok(bytes > 270e6 && bytes < 290e6, String(bytes));
    assert.equal(estimateOutputBytes('audio', s, 10), 48000 * 2 * 24 * 10 / 8);
    assert.equal(estimateOutputBytes('interchange', s, 10), null);
    assert.equal(estimateOutputBytes('sequence', { ...s, sequence: { format: 'exr' } }, 1), 1920 * 1080 * 12 * 30);
    assert.equal(formatBytes(151_500_000), '152 MB');
    assert.equal(formatBytes(1_234_000), '1.2 MB');
    assert.equal(formatBytes(null), '< 1 MB');
});

test('range and timecode helpers', () => {
    assert.deepEqual(resolveRange({ mode: 'full', inPoint: 2, outPoint: 3 }, 10), { start: 0, end: 10, duration: 10 });
    assert.deepEqual(resolveRange({ mode: 'inout', inPoint: 2, outPoint: 5 }, 10), { start: 2, end: 5, duration: 3 });
    assert.deepEqual(resolveRange({ mode: 'custom', inPoint: 4, outPoint: 40 }, 10), { start: 4, end: 10, duration: 6 });
    assert.equal(resolveRange({ mode: 'workarea', inPoint: 1, outPoint: 2 }, 10).duration, 10);
    assert.equal(formatTimecode(61.5, 24), '00:01:01:12');
    assert.equal(parseTimecode('00:01:01:12', 24), 61.5);
    assert.equal(parseTimecode('2,5', 25), 2.5);
    assert.equal(parseTimecode('1:30', 25), 90);
    assert.equal(parseTimecode('x', 25), null);
});

test('render payload carries classic fields and the delivery block', () => {
    const s = applyPreset(clone(), 'prores-4444');
    s.filename = 'Opener v3';
    s.effects.timecode.enabled = true;
    const payload = buildRenderPayload('media', s, { start: 1, end: 4, duration: 3 }, 'job1');
    assert.equal(payload.videoCodec, 'prores');
    assert.equal(payload.container, 'mov');
    assert.equal(payload.filename, 'Opener v3.mov');
    assert.equal(payload.delivery.outputKind, 'video');
    assert.deepEqual(payload.delivery.range, { start: 1, end: 4 });
    assert.equal(payload.delivery.proresProfile, '4444');
    assert.equal(payload.delivery.profile, null);
    assert.equal(payload.delivery.overlays.timecode.enabled, true);
    const still = buildRenderPayload('still', s, { start: 0, end: 10, duration: 10 }, 'job2', 2.5);
    assert.deepEqual(still.delivery.range, { start: 2.5, end: null });
    const audio = buildRenderPayload('audio', s, { start: 0, end: 10, duration: 10 }, 'job3');
    assert.equal(audio.delivery.audio.enabled, true);
    assert.equal(audio.delivery.audio.codec, 'pcm_s24le');
    assert.equal(outputFileName('sequence', s), 'Opener v3/Opener v3_00000.png');
    assert.equal(outputFileName('interchange', s, 'nuke'), 'Opener v3.nk');
});

test('commands: queue add / export / render scope / cancel', () => {
    let state = createDefaultExportState();
    state = runExportCommand(state, 'export.destination.toggle', { kind: 'audio', enabled: true }, ctx);
    state = runExportCommand(state, 'export.destination.toggle', { kind: 'interchange' }, ctx);
    state = runExportCommand(state, 'export.queue.add', {}, ctx);
    // media + audio + 2 interchange formats (fcpxml, otio)
    assert.deepEqual(state.queue.map((job) => job.kind), ['media', 'audio', 'interchange', 'interchange']);
    assert.equal(state.queue[0].timelineName, 'Sequenz 01');
    assert.equal(state.runner.active, false);

    state = runExportCommand(state, 'export.export', {}, { ...ctx });
    assert.equal(state.queue.length, 8);
    assert.deepEqual(state.runner.jobIds, state.queue.slice(4).map((job) => job.id));
    assert.equal(nextRunnableJob(state)?.id, state.queue[4].id, 'only the newly exported jobs run');

    state = updateJob(state, state.queue[4].id, { status: 'running', progress: 50 });
    assert.equal(nextRunnableJob(state), null, 'one job at a time');
    state = runExportCommand(state, 'export.queue.cancel', {});
    assert.equal(state.runner.cancelRequested, true);
    assert.equal(state.runner.active, false);

    state = updateJob(state, state.queue[4].id, { status: 'done', progress: 100 });
    state = runExportCommand(state, 'export.queue.renderJob', { jobId: state.queue[4].id });
    assert.equal(state.queue[4].status, 'pending', 'finished job is reset when rendered again');
    state = runExportCommand(state, 'export.queue.renderAll', {});
    assert.equal(state.runner.jobIds, null);
    assert.equal(queueSummary(state.queue).pending, 8);

    state = runExportCommand(state, 'export.queue.remove', { jobId: state.queue[0].id });
    assert.equal(state.queue.length, 7);
    const still = runExportCommand(createDefaultExportState(), 'export.queue.add', { kinds: ['still'] }, ctx);
    assert.equal(still.queue[0].stillTime, 2);
});

test('commands: settings patch detaches from preset; view + davinci', () => {
    let state = createDefaultExportState();
    state = runExportCommand(state, 'export.preset.apply', { presetId: 'youtube-1080' });
    assert.equal(state.settings.presetId, 'youtube-1080');
    state = runExportCommand(state, 'export.settings.patch', { section: 'video', patch: { bitrateKbps: 12000 } });
    assert.equal(state.settings.presetId, 'custom');
    assert.equal(state.settings.video.bitrateKbps, 12000);
    state = runExportCommand(state, 'export.settings.patch', { section: 'root', patch: { filename: 'final', presetId: 'hack' } });
    assert.equal(state.settings.filename, 'final');
    assert.equal(state.settings.presetId, 'custom');
    state = runExportCommand(state, 'export.view.set', { view: 'davinci' });
    state = runExportCommand(state, 'export.davinci.kind', { kind: 'audio' });
    state = runExportCommand(state, 'export.davinci.tab', { tab: 'file' });
    assert.deepEqual([state.view, state.davinciKind, state.davinciTab], ['davinci', 'audio', 'file']);
    state = runExportCommand(state, 'export.range.set', { mode: 'inout', inPoint: 1, outPoint: 2 });
    assert.deepEqual(state.settings.range, { mode: 'inout', inPoint: 1, outPoint: 2 });
    const ids = listExportCommands().map((entry) => entry.id);
    assert.ok(ids.includes('export.queue.renderAll'));
    assert.equal(ids.length, Object.keys(EXPORT_COMMANDS).length);
});

test('persistence round-trips and survives garbage', () => {
    let state = createDefaultExportState();
    state = runExportCommand(state, 'export.view.set', { view: 'davinci' });
    state = runExportCommand(state, 'export.queue.add', { kinds: ['media'] }, ctx);
    state = updateJob(state, state.queue[0].id, { status: 'running' });
    const restored = deserializeExportState(serializeExportState(state));
    assert.equal(restored.view, 'davinci');
    assert.equal(restored.queue[0].status, 'error');
    assert.equal(restored.runner.active, false);
    assert.equal(deserializeExportState('{oops').view, 'premiere');
    const partial = deserializeExportState(JSON.stringify({ version: 1, settings: { video: { width: 1280 } } }));
    assert.equal(partial.settings.video.width, 1280);
    assert.equal(partial.settings.video.codec, 'h264');
    assert.equal(partial.settings.audio.sampleRate, 48000);
});

test('ffmpeg preflight mirrors the renderer checks', async () => {
    const { ffmpegPreflight } = await import('./preflight.ts');
    const media = [{ id: 'm1', name: 'Shot', type: 'video' as const, url: '', source: 'upload' as const }];
    const base = { id: 'c1', mediaId: 'm1', trackId: 'v1', start: 0, end: 2, duration: 2, speed: 1, effect: null };
    assert.deepEqual(ffmpegPreflight([base], media, []), []);
    // Known blend modes are rendered now; an unknown one is reported.
    assert.deepEqual(ffmpegPreflight([{ ...base, blendMode: 'screen' }, { ...base, id: 'c2', blendMode: 'multiply' }], media, []), []);
    const issues = ffmpegPreflight([{ ...base, blendMode: 'wobble' as never }], media, []);
    assert.equal(issues.length, 1);
    assert.match(issues[0].message, /Blend mode/);
    assert.equal(ffmpegPreflight([{ ...base, blendMode: 'screen' }], media, [{ id: 'v1', name: 'V1', type: 'video', isLocked: false, isMuted: true }]).length, 0);
});

test('opening a different project resets the export range, folder and file name', async () => {
    const { resetForProject, projectChanged, safeExportName } = await import('./projectReset.ts');
    const { deserializeExportState } = await import('./exportState.ts');
    const state = deserializeExportState(null);
    const old = { ...state, settings: { ...state.settings, filename: 'other-film', outputDirectory: 'D:\out', range: { mode: 'custom' as const, inPoint: 0, outPoint: 25 } } };
    const next = resetForProject(old, 'Pip: and the "Lantern" Night');
    assert.equal(next.settings.filename, 'Pip and the Lantern Night');
    assert.equal(next.settings.outputDirectory, null);
    assert.deepEqual(next.settings.range, { mode: 'full', inPoint: null, outPoint: null });
    assert.equal(safeExportName(''), 'sequence-01');
    assert.equal(projectChanged(null, 'F:/a'), true);
    assert.equal(projectChanged('F:/a', 'F:/a'), false);
    assert.equal(projectChanged('F:/a', null), false);
});

test('a file name that is still the folder name takes the project title, and one the user typed stays', async () => {
    const { titleForFolderName } = await import('./projectReset.ts');
    const { deserializeExportState } = await import('./exportState.ts');
    const state = deserializeExportState(null);
    const withName = (filename: string) => ({ ...state, settings: { ...state.settings, filename } });
    assert.equal(titleForFolderName(withName('qa-juno-bell'), 'qa-juno-bell', 'Juno and the Silent Bell').settings.filename, 'Juno and the Silent Bell');
    assert.equal(titleForFolderName(withName('my-cut'), 'qa-juno-bell', 'Juno and the Silent Bell').settings.filename, 'my-cut');
    assert.equal(titleForFolderName(withName('qa-juno-bell'), 'qa-juno-bell', '').settings.filename, 'qa-juno-bell');
    assert.equal(titleForFolderName(withName('qa-juno-bell'), 'qa-juno-bell', null).settings.filename, 'qa-juno-bell');
});

test('after a project change the file is named after the folder, never the title still in hand from the previous project (APP-1141)', async () => {
    const { resetForProject, titleForFolderName } = await import('./projectReset.ts');
    const { deserializeExportState } = await import('./exportState.ts');
    const state = deserializeExportState(null);
    // Episode 1's folder opens while the title of Episode 2 is still the one in hand: the name is the folder's, not Episode 2's.
    const reset = resetForProject(state, 'QA Realm');
    assert.equal(reset.settings.filename, 'QA Realm');
    // Once Episode 1's own title has settled, it replaces the folder name.
    assert.equal(titleForFolderName(reset, 'QA Realm', 'QA Realm Test - Episode 1').settings.filename, 'QA Realm Test - Episode 1');
    // A name already taken from a title that is not this project's cannot be swapped by accident: only the folder's name is replaced.
    const stale = resetForProject(state, 'QA Realm Test - Episode 2');
    assert.equal(titleForFolderName(stale, 'QA Realm', 'QA Realm Test - Episode 1').settings.filename, 'QA Realm Test - Episode 2');
});

test('a caption look chosen on the Export page reaches only a video file; no look, a still, a sequence or a sound file send none', () => {
  const s = clone();
  assert.deepEqual(DEFAULT_DELIVERY_SETTINGS.effects.captions, { styleId: null, overrides: {} });
  assert.deepEqual(buildRenderPayload('media', s, { start: 0, end: 10, duration: 10 }, 'j1').delivery.captions, { styleId: null, overrides: {} });
  s.effects.captions = { styleId: 'plain-yellow', overrides: { highlight: '#FF0000', size: 6 } };
  assert.deepEqual(buildRenderPayload('media', s, { start: 0, end: 10, duration: 10 }, 'j2').delivery.captions, { styleId: 'plain-yellow', overrides: { highlight: '#FF0000', size: 6 } });
  for (const kind of ['still', 'sequence', 'audio'] as const) assert.deepEqual(buildRenderPayload(kind, s, { start: 0, end: 10, duration: 10 }, `j-${kind}`).delivery.captions, { styleId: null, overrides: {} }, kind);
  // Settings saved before this existed have no captions entry: that counts as no look.
  const old = clone();
  delete old.effects.captions;
  assert.deepEqual(buildRenderPayload('media', old, { start: 0, end: 10, duration: 10 }, 'j3').delivery.captions, { styleId: null, overrides: {} });
});

test('the Premiere / Final Cut 7 XML has the sequence rate, one track per timeline track and the cut points (audit E-008)', async () => {
    const { buildXmeml } = await import('../../utils/xmemlExport.ts');
    const media = [
        { id: 'v', name: 'Shot A.mp4', type: 'video' as const, url: 'file:///media/Shot%20A.mp4', source: 'upload' as const, duration: 10 },
        { id: 'a', name: 'Music.wav', type: 'audio' as const, url: 'file:///media/Music.wav', source: 'upload' as const, duration: 30 },
    ];
    const clips = [
        { id: 'c1', mediaId: 'v', trackId: 'v1', start: 0, end: 2, duration: 2, speed: 1, effect: null, sourceIn: 1, sourceOut: 3 },
        { id: 'c2', mediaId: 'v', trackId: 'v1', start: 2, end: 4, duration: 2, speed: 1, effect: null, sourceIn: 5, sourceOut: 7 },
        { id: 'c3', mediaId: 'a', trackId: 'a1', start: 0, end: 4, duration: 4, speed: 1, effect: null, sourceIn: 0, sourceOut: 4 },
    ];
    const tracks = [
        { id: 'v1', name: 'V1', type: 'video' as const, isLocked: false, isMuted: false },
        { id: 'a1', name: 'A1', type: 'audio' as const, isLocked: false, isMuted: false },
    ];
    const xml = buildXmeml({ projectName: 'Cut & Co', fps: 25, width: 1280, height: 720, mediaItems: media as never, timelineClips: clips as never, timelineTracks: tracks });
    assert.match(xml, /<xmeml version="4">/);
    assert.match(xml, /<name>Cut &amp; Co<\/name>/);
    assert.match(xml, /<timebase>25<\/timebase><ntsc>FALSE<\/ntsc>/);
    assert.match(xml, /<start>0<\/start><end>50<\/end><in>25<\/in><out>75<\/out>/);
    assert.match(xml, /<start>50<\/start><end>100<\/end><in>125<\/in><out>175<\/out>/);
    assert.match(xml, /<pathurl>file:\/\/localhost\/media\/Shot%20A\.mp4<\/pathurl>/);
    // the second use of the same file refers to it by id
    assert.equal((xml.match(/<file id="file-1">/g) || []).length, 1);
    assert.match(xml, /<file id="file-1"\/>/);
    assert.match(xml, /<sourcetrack><mediatype>audio<\/mediatype><trackindex>1<\/trackindex>/);
    assert.match(xml, /<duration>100<\/duration>/);
    const ntsc = buildXmeml({ fps: 29.97, dropFrame: true, mediaItems: media as never, timelineClips: clips as never, timelineTracks: tracks });
    assert.match(ntsc, /<timebase>30<\/timebase><ntsc>TRUE<\/ntsc>/);
    assert.match(ntsc, /<displayformat>DF<\/displayformat>/);
    assert.match(ntsc, /<string>01:00:00;00<\/string>/);
    assert.throws(() => buildXmeml({ mediaItems: [], timelineClips: [], timelineTracks: [] }), /No exportable clips/);
});

test('corner mark: off by default, reaches a picture render payload only when chosen, never a sound file, bad values fall back', () => {
  const range = { start: 0, end: 10, duration: 10 };
  assert.equal(DEFAULT_DELIVERY_SETTINGS.effects.hideCornerMark, 'off');
  assert.equal(buildRenderPayload('media', clone(), range, 'c1').delivery.hideCornerMark, 'off');
  const s = clone();
  s.effects.hideCornerMark = 'blur';
  assert.equal(buildRenderPayload('media', s, range, 'c2').delivery.hideCornerMark, 'blur');
  assert.equal(buildRenderPayload('still', s, range, 'c3').delivery.hideCornerMark, 'blur');
  assert.equal(buildRenderPayload('sequence', s, range, 'c4').delivery.hideCornerMark, 'blur');
  assert.equal(buildRenderPayload('audio', s, range, 'c5').delivery.hideCornerMark, 'off');
  s.effects.hideCornerMark = 'zoom' as never;
  assert.equal(buildRenderPayload('media', s, range, 'c6').delivery.hideCornerMark, 'off');
  // Settings saved before this existed have no entry: that counts as off.
  const old = clone();
  delete old.effects.hideCornerMark;
  assert.equal(buildRenderPayload('media', old, range, 'c7').delivery.hideCornerMark, 'off');
});

test('corner mark: the settings command keeps only a known choice, and saved settings round-trip', () => {
  let state = createDefaultExportState();
  state = runExportCommand(state, 'export.settings.patch', { section: 'effects', patch: { hideCornerMark: 'crop' } });
  assert.equal(state.settings.effects.hideCornerMark, 'crop');
  state = runExportCommand(state, 'export.settings.patch', { section: 'effects', patch: { hideCornerMark: 'sparkle' } });
  assert.equal(state.settings.effects.hideCornerMark, 'crop', 'an unknown choice leaves the current one');
  assert.equal(deserializeExportState(serializeExportState(state)).settings.effects.hideCornerMark, 'crop');
  const queued = runExportCommand(state, 'export.queue.add', {}, { timelineDuration: 10, stillTime: 0, timelineName: 'T' });
  assert.equal(queued.queue[0].settings.effects.hideCornerMark, 'crop', 'a queued job carries its own copy');
});

test('a project starts its export from its own title, or its folder name when it has no title, and the whole sequence (APP-1151)', async () => {
  const { projectExportName, projectStartPatch } = await import('./projectReset.ts');
  assert.equal(projectExportName('Lantern Quay - Episode 2', 'S01E02 - The Brass Bell'), 'Lantern Quay - Episode 2');
  assert.equal(projectExportName('  ', 'S01E02 - The Brass Bell'), 'S01E02 - The Brass Bell');
  assert.equal(projectExportName('Who: me?', null), 'Who me');
  assert.deepEqual(projectStartPatch('Film', 'f'), { filename: 'Film', outputDirectory: null });
});
