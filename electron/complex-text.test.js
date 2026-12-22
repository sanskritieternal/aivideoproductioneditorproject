// Hindi and Gujarati titles and lyric lines through the real export: they are drawn by libass, at the time and place of the clip.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const ffmpegStatic = require('ffmpeg-static');
const { needsShaping, complexTextAss } = require('./complex-text');
const { skipUnlessFilters } = require('./test-support/ffmpeg-capabilities');
const { renderTimeline } = require('./ffmpeg-handler');

test('only scripts whose letters join go this way', () => {
    assert.deepEqual(['प्रेम', 'ગુજરાતી', 'প্রেম', 'Hello', 'Привет', ''].map(needsShaping), [true, true, true, false, false, false]);
    const ass = complexTextAss([{ content: 'प्रेम {\\b1} की', start: 1, end: 3.5, size: 40, color: '#FFCC00', position: 'top-left', background: { enabled: true, color: '#020617', opacity: 0.72, paddingX: 20 } }], { width: 1920, height: 1080, platform: 'win32' });
    assert.match(ass, /Style: T0,Nirmala UI,53,&H0000CCFF,.*,3,20,0,7,96,96,65,1/);
    assert.match(ass, /Dialogue: 0,0:00:01\.00,0:00:03\.50,T0,,0,0,0,,\{\\fad\(400,400\)\}प्रेम \(\/b1\) की/);
});

test('a Hindi and a Gujarati line are in the exported picture, and only while their clips run', { skip: skipUnlessFilters(ffmpegStatic, 'ass'), timeout: 180000 }, async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'complex-text-'));
    try {
        execFileSync(ffmpegStatic, ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=0x202040:s=1280x720:r=25:d=4', '-pix_fmt', 'yuv420p', path.join(dir, 'clip.mp4')]);
        const line = (id, start, content) => ({ id, mediaId: 'tx', trackId: 'tt', start, end: start + 1.5, duration: 1.5, speed: 1, effect: null, textConfig: { content, font: 'Arial', size: 60, color: '#FFFFFF', position: 'bottom-center', background: { enabled: true, color: '#020617', opacity: 0.72, paddingX: 20 } }, subtitleSegment: { groupId: 'g', sourceClipId: 'c', segmentIndex: 0, startOffset: 0, endOffset: 1.5, words: [] } });
        const project = {
            mediaItems: [{ id: 'v', name: 'Clip', type: 'video', url: '', path: 'clip.mp4' }, { id: 'tx', name: 'Titles', type: 'image', url: '', path: 'clip.mp4' }],
            timelineTracks: [{ id: 'tv', type: 'video', name: 'V1' }, { id: 'tt', type: 'video', name: 'V2' }],
            timelineClips: [{ id: 'c', mediaId: 'v', trackId: 'tv', start: 0, end: 4, duration: 4, speed: 1, sourceIn: 0, sourceOut: 4, effect: null }, line('hi', 0.5, 'प्रेम की रोशनी में किताब'), line('gu', 2.2, 'ગુજરાતી ગીત પ્રેમ કિરણ')],
        };
        const result = await renderTimeline(dir, project, { width: 1280, height: 720, fps: 25, bitrateKbps: 3000, gpuAcceleration: 'off', videoCodec: 'h264', container: 'mp4', bitDepth: 8, colorProfile: 'rec709', filename: 'out.mp4', delivery: { outputKind: 'video', audio: { enabled: false }, scaleMode: 'fit' } });
        const white = (at) => {
            const raw = spawnSync(ffmpegStatic, ['-v', 'error', '-ss', String(at), '-i', result, '-frames:v', '1', '-vf', 'crop=iw:ih/3:0:ih*2/3', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 20 * 1024 * 1024 }).stdout;
            return raw.reduce((sum, value) => sum + (value > 215 ? 1 : 0), 0);
        };
        if (process.env.KEEP_COMPLEX_TEXT) for (const at of [1.2, 2.9]) execFileSync(ffmpegStatic, ['-y', '-loglevel', 'error', '-ss', String(at), '-i', result, '-frames:v', '1', path.join(process.env.KEEP_COMPLEX_TEXT, `lyric-${at}.png`)]);
        assert.ok(white(1.2) > 1500, `Hindi: ${white(1.2)}`);
        assert.ok(white(2.9) > 1500, `Gujarati: ${white(2.9)}`);
        assert.equal(white(0.2), 0);
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
