#!/usr/bin/env node
/**
 * Edit and recovery diagnostic (tracker APP-808). One offline command over a tiny synthetic project: a colour-bar picture whose lower half
 * counts the frame number, with a click every half second as its sound. For each frame rate it
 *   1. saves the project through projectService and the project-file-recovery writer, and reopens it,
 *   2. renders the untouched cut as the reference,
 *   3. does a one-frame ripple trim of the clip's start through the timeline (cut_trim) tool, saves and reopens,
 *   4. renders and checks the cut frame (first picture is frame 1, the last frame is kept), the exact output rate (frame times from
 *      the render itself) and the audio timing (every click moves earlier by exactly one frame against the reference),
 *   5. does it again after a save that was interrupted (the old primary removed and the rename failing, or a torn primary file):
 *      the project must reopen from its backup, the trim is done again, and the same checks pass.
 * It also prints the timecode labels the editor would show for the cut frame and for minute one and minute ten, drop-frame included,
 * and checks that typing a label back and the EDL export agree with them.
 *
 * It needs no network, no real project and no paid generation: only the FFmpeg that ships with the app (ffmpeg-static).
 *
 *   node scripts/edit-recovery-diagnostic.mjs [--rates 24,25,30,23.976,29.97df,59.94df] [--scenarios normal,rename-fails,torn-primary] [--keep] [--json]
 */
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const ALL_RATES = ['24', '25', '30', '23.976', '29.97df', '59.94df'];
export const ALL_SCENARIOS = ['normal', 'rename-fails', 'torn-primary'];

const SIZE = 64;
const SAMPLE_RATE = 48000;
const CLICK_EVERY = 0.5;
const CLICK_LENGTH = 0.02;
/** How far a click may be from where one frame earlier puts it, compared with the untouched render (the same encoder on both sides). */
const CLICK_TOLERANCE = 0.004;

const parseRate = (text) => {
  const drop = /df$/i.test(text);
  return { text, id: text.replace(/df$/i, ''), drop };
};

const fractionOf = (rate) => {
  const ntsc = Math.abs(rate.fps * 1.001 - rate.nominal) < 1e-9;
  return ntsc ? `${rate.nominal * 1000}/1001` : `${rate.nominal}/1`;
};

const ffmpegPath = () => {
  const bundled = require('ffmpeg-static');
  if (!bundled || !fs.existsSync(bundled)) throw new Error('The FFmpeg that ships with the app (ffmpeg-static) was not found. Run npm ci first.');
  return bundled;
};

const runFfmpeg = (args, { binary = false } = {}) => {
  const result = spawnSync(ffmpegPath(), ['-hide_banner', '-y', ...args], { encoding: binary ? 'buffer' : 'utf8', maxBuffer: 1 << 29 });
  if (result.status !== 0) throw new Error(`ffmpeg failed (${result.status}): ${String(result.stderr).slice(-400)}`);
  return result;
};

/** Colour bars on top, the frame number in the lower half (3 bits of 32 levels per channel, which survives lossy encoding), a click track as sound. */
const makeSourceMedia = (file, rate, frames) => {
  const geq = "r='if(lt(Y,H/2),255*lt(mod(floor(X*7/W),4),2),mod(N,8)*32+16)':g='if(lt(Y,H/2),255*lt(floor(X*7/W),4),mod(floor(N/8),8)*32+16)':b='if(lt(Y,H/2),255*eq(mod(floor(X*7/W),2),0),floor(N/64)*32+16)'";
  const seconds = frames / rate.fps + 0.1;
  runFfmpeg([
    '-f', 'lavfi', '-i', `color=s=${SIZE}x${SIZE}:r=${fractionOf(rate)},format=gbrp,geq=${geq}`,
    '-f', 'lavfi', '-i', `aevalsrc='0.8*sin(2*PI*1000*t)*lt(mod(t,${CLICK_EVERY}),${CLICK_LENGTH})':s=${SAMPLE_RATE}:d=${seconds.toFixed(4)}`,
    '-frames:v', String(frames), '-c:v', 'ffv1', '-c:a', 'pcm_s16le', file,
  ]);
};

/** The frame numbers in a rendered file, read back from the picture. */
const readFrameNumbers = (file) => {
  const { stdout } = runFfmpeg(['-v', 'error', '-i', file, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { binary: true });
  const size = SIZE * SIZE * 3;
  const count = Math.floor(stdout.length / size);
  const numbers = [];
  for (let frame = 0; frame < count; frame += 1) {
    const sum = [0, 0, 0];
    let samples = 0;
    for (let y = Math.floor(SIZE * 0.65); y < SIZE - 4; y += 1) {
      for (let x = 8; x < SIZE - 8; x += 1) {
        const offset = frame * size + (y * SIZE + x) * 3;
        sum[0] += stdout[offset]; sum[1] += stdout[offset + 1]; sum[2] += stdout[offset + 2]; samples += 1;
      }
    }
    const level = (value) => Math.round((value / samples - 16) / 32);
    numbers.push(level(sum[0]) + 8 * level(sum[1]) + 64 * level(sum[2]));
  }
  return numbers;
};

/** The presentation time of every frame, from the render itself (this is what shows an exact 30000/1001 against a plain 30). */
const readFrameTimes = (file) => {
  const result = spawnSync(ffmpegPath(), ['-hide_banner', '-i', file, '-map', '0:v:0', '-vf', 'showinfo', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 28 });
  return [...String(result.stderr).matchAll(/pts_time:([0-9.]+)/g)].map((match) => Number(match[1]));
};

/** The start time of every click in the sound of a file. */
const readClickTimes = (file) => {
  const { stdout } = runFfmpeg(['-v', 'error', '-i', file, '-vn', '-f', 's16le', '-ac', '1', '-ar', String(SAMPLE_RATE), '-'], { binary: true });
  const samples = new Int16Array(stdout.buffer, stdout.byteOffset, Math.floor(stdout.length / 2));
  const clicks = [];
  let last = -1e9;
  for (let i = 0; i < samples.length; i += 1) {
    if (Math.abs(samples[i]) > 3000) {
      if (i - last > SAMPLE_RATE / 10) clicks.push(i / SAMPLE_RATE);
      last = i;
    }
  }
  return clicks;
};

const plain = (value) => JSON.parse(JSON.stringify(value));

export async function runDiagnostic(options = {}) {
  const rates = (options.rates ?? ALL_RATES).map(parseRate);
  const scenarios = options.scenarios ?? ALL_SCENARIOS;
  const log = options.log ?? (() => undefined);
  const workRoot = await fsp.mkdtemp(path.join(options.tempRoot ?? os.tmpdir(), 'edit-recovery-diagnostic-'));

  const { loadProjectFromFolder, saveProjectToFolder } = await import(pathToFileURL(path.join(root, 'src/services/projectService.ts')).href);
  const { getFrameRate, framesToTimecode } = await import(pathToFileURL(path.join(root, 'src/utils/frameRate.ts')).href);
  const { parseTimecodeInput } = await import(pathToFileURL(path.join(root, 'src/workspaces/edit-pro/timecodeInput.ts')).href);
  const { buildEdl } = await import(pathToFileURL(path.join(root, 'src/utils/edlExport.ts')).href);
  const { createMcpHarness, createTestContext } = await import(pathToFileURL(path.join(root, 'src/mcp/mcpHarness.ts')).href);
  await import(pathToFileURL(path.join(root, 'src/mcp/modules/cutTools.ts')).href);
  const { writeProjectJsonAtomic, loadProjectJsonWithRecovery } = require('../electron/project-file-recovery.js');
  const { shutdownJsonWorker } = require('../electron/json-worker-pool.js');
  const { renderTimeline } = require('../electron/ffmpeg-handler.js');
  const electronPaths = require('../electron/projectPaths.js');
  const { writeProjectAssetIfChanged } = require('../electron/project-asset-writer.js');

  const results = [];
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const fsPromises = require('node:fs/promises');
  const realRename = fsPromises.rename;

  // The same two calls the editor makes over IPC (electron/main.js project:save and project:load), without a window.
  const installProjectApi = () => {
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      writable: true,
      value: {
        electron: {
          project: {
            saveProject: async ({ folderPath, project, assets }) => {
              await fsp.mkdir(folderPath, { recursive: true });
              for (const asset of assets ?? []) await writeProjectAssetIfChanged(path.join(folderPath, asset.relativePath), asset.data, asset.encoding || 'utf8');
              await writeProjectJsonAtomic(folderPath, project);
              return { ok: true };
            },
            readFile: async ({ filePath }) => fsp.readFile(filePath),
            loadProject: async ({ folderPath }) => {
              const { project, recovery } = await loadProjectJsonWithRecovery(folderPath);
              const mediaItems = (project.mediaItems || []).map((item) => ({ ...item, url: item.path ? electronPaths.toFileUrl(folderPath, item.path) : '' }));
              return { project: { ...project, mediaItems }, recoveredFromBackup: Boolean(recovery), recovery };
            },
            statProjectPath: async ({ folderPath, relativePath }) => ({ exists: fs.existsSync(path.join(folderPath, relativePath)) }),
          },
        },
      },
    });
  };
  const restoreWindow = () => {
    if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow);
    else delete globalThis.window;
  };

  try {
    for (const rateText of rates) {
      const rate = getFrameRate(rateText.id);
      const drop = rateText.drop && rate.canDropFrame;
      const frames = Math.round(rate.fps * 2.5);
      const rateDir = path.join(workRoot, rateText.text.replace(/[^a-z0-9.]/gi, '_'));
      await fsp.mkdir(path.join(rateDir, 'media'), { recursive: true });
      makeSourceMedia(path.join(rateDir, 'media', 'bars.mkv'), rate, frames);
      const clipLength = frames / rate.fps;
      const oneFrame = 1 / rate.fps;

      const renderFrom = async (folderPath, project, name) => renderTimeline(folderPath, project, {
        width: SIZE, height: SIZE, fps: rate.fps, bitrateKbps: 1500, gpuAcceleration: 'off', videoCodec: 'h264', container: 'mp4', bitDepth: 8, colorProfile: 'rec709', filename: name,
        delivery: { outputKind: 'video', scaleMode: 'fill', bitrateMode: 'cbr', audio: { enabled: true, codec: 'aac', sampleRate: SAMPLE_RATE, channels: 2, bitrateKbps: 192 } },
      });
      const projectForRender = (loaded) => ({
        mediaItems: loaded.mediaItems.map((item) => ({ ...item, url: '' })),
        timelineTracks: loaded.timelineTracks,
        timelineClips: loaded.timelineClips,
      });
      const snapshotOf = (loaded, folderPath) => ({
        storyBible: { title: 'Edit recovery diagnostic', logline: '', characters: [], plotBeats: '', script: '', productionGuidelines: '' },
        references: [],
        avatars: [],
        mediaItems: loaded.mediaItems.map((item) => ({ ...item, url: electronPaths.toFileUrl(folderPath, item.path) })),
        timelineClips: loaded.timelineClips,
        timelineTracks: loaded.timelineTracks,
        waveformCache: {},
        moduleExtras: loaded.moduleExtras,
      });

      const checks = [];
      const check = (scenario, name, ok, detail = '') => { checks.push({ rate: rateText.text, scenario, name, ok: Boolean(ok), detail }); };

      // The untouched cut is rendered once per rate: the reference for the cut frame and for the click times.
      installProjectApi();
      const refDir = path.join(rateDir, 'reference');
      await fsp.mkdir(path.join(refDir, 'media'), { recursive: true });
      await fsp.copyFile(path.join(rateDir, 'media', 'bars.mkv'), path.join(refDir, 'media', 'bars.mkv'));
      const baseline = {
        mediaItems: [{ id: 'bars', name: 'Colour bars and clicks', type: 'video', source: 'upload', path: 'media/bars.mkv', url: '', duration: clipLength }],
        timelineTracks: [{ id: 'tv', name: 'V1', type: 'video', isLocked: false, isMuted: false, isTargeted: true }, { id: 'ta', name: 'A1', type: 'audio', isLocked: false, isMuted: false, isTargeted: false }],
        timelineClips: [{ id: 'c1', mediaId: 'bars', trackId: 'tv', start: 0, end: clipLength, duration: clipLength, speed: 1, sourceIn: 0, sourceOut: clipLength, effect: null }],
        moduleExtras: { timelineFrameRate: rate.id, timelineDropFrame: drop },
      };
      const refFile = await renderFrom(refDir, projectForRender(baseline), 'reference.mp4');
      const refNumbers = readFrameNumbers(refFile);
      const refClicks = readClickTimes(refFile);
      check('reference', 'untouched cut renders every frame in order', refNumbers.length === frames && refNumbers.every((value, index) => value === index), `${refNumbers.length} of ${frames} frames`);
      check('reference', 'the render has the exact frame rate', (() => {
        const times = readFrameTimes(refFile);
        return times.length === frames && Math.abs(times[times.length - 1] - (frames - 1) / rate.fps) < 0.0005;
      })(), `${rate.fps.toFixed(5)} fps (${fractionOf(rate)})`);

      for (const scenario of scenarios) {
        const folder = path.join(rateDir, scenario);
        await fsp.mkdir(path.join(folder, 'media'), { recursive: true });
        await fsp.copyFile(path.join(rateDir, 'media', 'bars.mkv'), path.join(folder, 'media', 'bars.mkv'));
        installProjectApi();

        // 1. Save and reopen.
        await saveProjectToFolder(folder, snapshotOf(baseline, folder), 'Edit recovery diagnostic');
        let opened = await loadProjectFromFolder(folder);
        check(scenario, 'saved and reopened with the project rate', opened.moduleExtras?.timelineFrameRate === rate.id && (opened.moduleExtras?.timelineDropFrame === true) === drop, `${rate.id}${drop ? ' drop-frame' : ''}`);
        check(scenario, 'reopened without recovery', !opened.recovery && opened.timelineClips.length === 1);

        // 2. One-frame ripple trim of the start through the timeline tool, using the rate saved in the project.
        const trimOnce = async (project) => {
          const { ctx, state } = createTestContext({
            timelineClips: plain(project.timelineClips), timelineTracks: plain(project.timelineTracks), mediaItems: plain(project.mediaItems),
            extras: { ...plain(project.moduleExtras ?? {}) },
          });
          const mcp = await createMcpHarness(ctx);
          let outcome;
          try { outcome = await mcp.call('cut_trim', { mode: 'ripple', clipId: 'c1', edge: 'in', frames: 1 }); } finally { mcp.dispose(); }
          installProjectApi();
          return { outcome, clips: state.timelineClips };
        };
        let trimmed = await trimOnce(opened);
        check(scenario, 'one-frame trim applied exactly one frame', trimmed.outcome.appliedFrames === 1 && Math.abs(trimmed.clips[0].sourceIn - oneFrame) < 1e-9, `source in ${trimmed.clips[0].sourceIn.toFixed(6)} s = frame 1`);

        // 3. Save the trim: cleanly, or interrupted.
        const trimmedSnapshot = () => snapshotOf({ ...opened, timelineClips: trimmed.clips }, folder);
        if (scenario === 'normal') {
          await saveProjectToFolder(folder, trimmedSnapshot(), 'Edit recovery diagnostic');
        } else if (scenario === 'rename-fails') {
          fsPromises.rename = async (from, to) => {
            // Only a refusal from Windows removes the old file before renaming (audit F-0439), so that is what is simulated.
            if (String(to).endsWith('project.json')) throw Object.assign(new Error('simulated: the save was interrupted after the old project file was removed'), { code: 'EPERM' });
            return realRename(from, to);
          };
          let interrupted = false;
          try { await saveProjectToFolder(folder, trimmedSnapshot(), 'Edit recovery diagnostic'); } catch { interrupted = true; } finally { fsPromises.rename = realRename; }
          check(scenario, 'the interrupted save was reported as failed', interrupted);
        } else if (scenario === 'torn-primary') {
          await saveProjectToFolder(folder, trimmedSnapshot(), 'Edit recovery diagnostic');
          const primary = path.join(folder, 'project.json');
          const bytes = await fsp.readFile(primary);
          await fsp.writeFile(primary, bytes.subarray(0, Math.floor(bytes.length * 0.6)));
        }

        // 4. Reopen. After a clean save the trim is there; after an interruption the last good generation opens from its backup, unchanged.
        opened = await loadProjectFromFolder(folder);
        if (scenario === 'normal') {
          check(scenario, 'the trim survived save and reopen', !opened.recovery && Math.abs(opened.timelineClips[0].sourceIn - oneFrame) < 1e-9);
        } else {
          check(scenario, 'reopened from the backup, read-only until an explicit save', opened.recovery?.readOnlyUntilExplicitSave === true && opened.recovery?.source === 'project.backup.json');
          check(scenario, 'the last good generation came back, without the interrupted trim', Math.abs(opened.timelineClips[0].sourceIn) < 1e-9 && opened.moduleExtras?.timelineFrameRate === rate.id);
          trimmed = await trimOnce(opened);
          check(scenario, 'the trim done again after recovery applied exactly one frame', trimmed.outcome.appliedFrames === 1 && Math.abs(trimmed.clips[0].sourceIn - oneFrame) < 1e-9);
          await saveProjectToFolder(folder, snapshotOf({ ...opened, timelineClips: trimmed.clips }, folder), 'Edit recovery diagnostic');
          opened = await loadProjectFromFolder(folder);
          check(scenario, 'the explicit save after recovery reopens cleanly with the trim', !opened.recovery && Math.abs(opened.timelineClips[0].sourceIn - oneFrame) < 1e-9);
        }

        // 5. Render the reopened project and check the cut frame, the rate and the sound.
        const file = await renderFrom(folder, projectForRender(opened), `${scenario}.mp4`);
        const numbers = readFrameNumbers(file);
        const times = readFrameTimes(file);
        check(scenario, 'cut frame: the first picture is frame 1 and the last frame is kept', numbers.length === frames - 1 && numbers[0] === 1 && numbers[numbers.length - 1] === frames - 1 && numbers.every((value, index) => value === index + 1), `${numbers.length} frames, ${numbers[0]}..${numbers[numbers.length - 1]}`);
        const step = times.length > 1 ? times[1] - times[0] : 0;
        check(scenario, 'frame times follow the exact rate', times.length === frames - 1 && Math.abs(step - oneFrame) < 0.0006 && Math.abs(times[times.length - 1] - (frames - 2) / rate.fps) < 0.0006, `frame step ${(step * 1000).toFixed(3)} ms, exact ${(oneFrame * 1000).toFixed(3)} ms`);
        const clicks = readClickTimes(file);
        const comparable = refClicks.filter((time) => time >= 0.4);
        const moved = clicks.filter((time) => time >= 0.3);
        const shifts = comparable.map((time, index) => (moved[index] === undefined ? Number.NaN : time - moved[index]));
        check(scenario, 'audio timing: every click moved earlier by exactly one frame', comparable.length >= 3 && moved.length === comparable.length && shifts.every((shift) => Math.abs(shift - oneFrame) <= CLICK_TOLERANCE), `shifts ${shifts.map((shift) => (shift * 1000).toFixed(1)).join(', ')} ms, one frame = ${(oneFrame * 1000).toFixed(2)} ms`);
      }

      // Labels: the cut frame, minute one and minute ten, as the editor shows, types back and writes into an EDL.
      const base = { rate, dropFrame: drop };
      const tracks = [{ id: 'v1', name: 'V1', type: 'video', isLocked: false, isMuted: false }];
      const labelFrames = [1, Math.round(rate.fps * 60), Math.round(rate.fps * 600)];
      const labels = labelFrames.map((frame) => ({ frame, label: framesToTimecode(frame, rate, drop) }));
      for (const { frame, label } of labels) {
        const typed = parseTimecodeInput(label, base);
        check('labels', `frame ${frame} is ${label} and typing it back gives the same frame`, typed !== null && Math.abs(typed * rate.fps - frame) < 1e-6, label);
        const edl = buildEdl({
          fps: rate.fps, dropFrame: drop, mediaItems: [{ id: 'm', name: 'A.mp4', type: 'video', url: '', source: 'upload' }], timelineTracks: tracks,
          timelineClips: [{ id: 'c', mediaId: 'm', trackId: 'v1', start: 0, end: 1, duration: 1, speed: 1, effect: null, sourceIn: frame / rate.fps, sourceOut: frame / rate.fps + 1 }],
        }).text;
        check('labels', `the EDL edit point at frame ${frame} is ${label}`, edl.includes(` ${label} `), label);
      }
      check('labels', 'the drop-frame mark follows the project mode', labels.every(({ label }) => label.includes(';') === drop));
      results.push({ rate: rateText.text, exactRate: fractionOf(rate), dropFrame: drop, labels, checks });
      log(rateText.text, checks);
    }
  } finally {
    fsPromises.rename = realRename;
    restoreWindow();
    await shutdownJsonWorker();
    if (!options.keep) await fsp.rm(workRoot, { recursive: true, force: true, maxRetries: 8, retryDelay: 50 });
  }
  const failures = results.flatMap((entry) => entry.checks.filter((item) => !item.ok));
  return { ok: failures.length === 0, results, failures, workRoot: options.keep ? workRoot : null };
}

const main = async () => {
  const args = process.argv.slice(2);
  const valueOf = (flag) => { const index = args.indexOf(flag); return index >= 0 ? args[index + 1] : undefined; };
  const rates = valueOf('--rates')?.split(',').map((text) => text.trim()).filter(Boolean);
  const scenarios = valueOf('--scenarios')?.split(',').map((text) => text.trim()).filter(Boolean);
  const asJson = args.includes('--json');
  const outcome = await runDiagnostic({
    rates, scenarios, keep: args.includes('--keep'),
    log: asJson ? undefined : (rate, checks) => {
      console.log(`\n== ${rate} ==`);
      for (const item of checks) console.log(`${item.ok ? 'ok  ' : 'FAIL'} [${item.scenario}] ${item.name}${item.detail ? ` (${item.detail})` : ''}`);
    },
  });
  if (asJson) console.log(JSON.stringify(outcome, null, 2));
  else {
    console.log(`\n${outcome.ok ? 'PASS' : 'FAIL'}: ${outcome.results.length} rate(s), ${outcome.failures.length} failed check(s).`);
    if (outcome.workRoot) console.log(`Files kept in ${outcome.workRoot}`);
  }
  process.exit(outcome.ok ? 0 : 1);
};

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => { console.error(error); process.exit(2); });
}
