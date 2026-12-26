import test from 'node:test';
import assert from 'node:assert/strict';

import { csvCell, safeFileStem, toCsv, withByteOrderMark } from './csv.ts';
import { parseCsv } from '../services/bulkQueue.ts';
import { countStates, describeError, isFatalAnalysisError, isPermanentAnalysisError, runBatch } from './batchRunner.ts';
import { LIMITS, describeCost, flagLikelyNames, needsConfirmation } from './guards.ts';
import {
  IMAGE_PROMPT_INSTRUCTION, cleanPromptReply, imageRowsToCsv, localDate, makePictureRows, mimeFromName, runnable,
  type PictureRow,
} from './imageToPrompt.ts';
import { clampFrameCount, formatClock, formatTimecode, planBreakdownRun, planFrameTimes, planMasterRun } from './framePlanner.ts';
import {
  FRAME_CAPTION_INSTRUCTION, buildMergeInstruction, formatMasterPrompt, lookFromMaster, masterPromptOneLine, newLookId, parseMasterPrompt,
} from './masterPrompt.ts';
import {
  SHOT_SIZE_CHOICES, applyReadings, batchShots, buildShotBatchInstruction, buildShotsFile, cutsToShots, normalizeShotSize, parseShotReadings, shotsToCsv,
} from './shotTable.ts';
import { SHOT_TYPE_PRESET_OPTIONS } from '../data/shotPresetIds.ts';
import { parseProjectPackage, summarizeProjectPackage, applyProjectPackage } from '../services/projectPackage.ts';
import { planImageRoute, requestRetries, retryNote } from './routes.ts';
import { nextNumbers } from './projectLink.ts';
import type { AnalysisRouteState } from '../services/analysisRouting.ts';

// ---------------------------------------------------------------------------
// CSV

test('a cell with a comma, a quote or a line break is quoted and its quotes are doubled', () => {
  assert.equal(csvCell('plain'), 'plain');
  assert.equal(csvCell('a, b'), '"a, b"');
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(csvCell('line\nbreak'), '"line\nbreak"');
});

test('a cell a spreadsheet would run as a formula gets an apostrophe; plain numbers stay', () => {
  assert.equal(csvCell('=SUM(A1:A9)'), "'=SUM(A1:A9)");
  assert.equal(csvCell('@cmd'), "'@cmd");
  assert.equal(csvCell('+1 camera'), "'+1 camera");
  assert.equal(csvCell('-3'), '-3');
  assert.equal(csvCell(4.5), '4.5');
  assert.equal(csvCell(null), '');
});

test('toCsv writes a header, one row per record and reads back with the queue importer', () => {
  const csv = toCsv([{ key: 'a', header: 'file_name' }, { key: 'b', header: 'prompt' }], [{ a: 'one.png', b: 'A red fox, "sly"\nat dawn' }, { a: 'दो.jpg', b: 'हिंदी prompt' }]);
  assert.ok(csv.startsWith('file_name,prompt\r\n'));
  const rows = parseCsv(csv);
  assert.deepEqual(rows, [['file_name', 'prompt'], ['one.png', 'A red fox, "sly"\nat dawn'], ['दो.jpg', 'हिंदी prompt']]);
  assert.ok(withByteOrderMark(csv).startsWith('﻿'));
  assert.equal(withByteOrderMark(withByteOrderMark(csv)).indexOf('﻿', 1), -1);
});

test('safeFileStem drops the extension and characters Windows refuses', () => {
  assert.equal(safeFileStem('My: clip?.mp4'), 'My-clip');
  assert.equal(safeFileStem('', 'fallback'), 'fallback');
});

// ---------------------------------------------------------------------------
// Batch runner

const noSleep = async () => undefined;

test('one failing job never stops the others, and each job is retried up to the limit', async () => {
  const calls: Record<number, number> = {};
  const states = await runBatch([0, 1, 2, 3], {
    concurrency: 2, retries: 2, backoffMs: 0, sleep: noSleep,
    worker: async (item) => {
      calls[item] = (calls[item] || 0) + 1;
      if (item === 1) throw new Error('model is busy');
      if (item === 2 && calls[item] < 3) throw new Error('timeout');
      return `ok-${item}`;
    },
  });
  assert.deepEqual(states.map((state) => state.status), ['done', 'error', 'done', 'done']);
  assert.deepEqual(states.map((state) => state.attempts), [1, 3, 3, 1]);
  assert.equal(states[1].error, 'model is busy');
  assert.equal(states[2].result, 'ok-2');
  assert.deepEqual(countStates(states), { total: 4, done: 3, error: 1, stopped: 0, running: 0, queued: 0 });
});

test('a permanent error (no key) is not retried', async () => {
  let calls = 0;
  const states = await runBatch([1], {
    retries: 3, backoffMs: 0, sleep: noSleep,
    worker: async () => { calls += 1; throw new Error('Add a Gemini API key in Settings.'); },
  });
  assert.equal(calls, 1);
  assert.equal(states[0].status, 'error');
  assert.ok(isPermanentAnalysisError(new Error('Choose Gemini under Settings: Checking pictures with Claude Code works in the desktop app only.')));
  assert.ok(isPermanentAnalysisError(new Error('429 You exceeded your current quota'))); // the daily limit: a second try meets the same answer
  assert.ok(!isPermanentAnalysisError(new Error('503 the model is overloaded')));
  assert.ok(!isPermanentAnalysisError(new Error('timeout')));
});

test('a sign-in that ran out stops the whole run once, with the reason, instead of failing every picture three times', async () => {
  let calls = 0;
  const fatal: string[] = [];
  const states = await runBatch([1, 2, 3, 4, 5, 6], {
    concurrency: 2, retries: 2, backoffMs: 0, sleep: noSleep,
    onFatal: (message) => fatal.push(message),
    worker: async () => { calls += 1; throw new Error('Claude Code text request failed: Failed to authenticate: OAuth session expired and could not be refreshed'); },
  });
  assert.ok(calls <= 2, `the model was called ${calls} times`);
  assert.equal(fatal.length, 1);
  assert.match(fatal[0], /OAuth session expired/);
  assert.equal(states.filter((state) => state.status === 'error').length, calls);
  assert.equal(states.filter((state) => state.status === 'stopped').length, 6 - calls);
  assert.ok(isFatalAnalysisError(new Error('You exceeded your current quota, please check your plan and billing details')));
  assert.ok(!isFatalAnalysisError(new Error('the model refused this picture')));
  assert.ok(!isFatalAnalysisError(new Error('timeout')));
});

test('a picture-specific failure is not fatal: the rest are still read', async () => {
  const fatal: string[] = [];
  const states = await runBatch([1, 2, 3], {
    concurrency: 1, retries: 0, sleep: noSleep, onFatal: (message) => fatal.push(message),
    worker: async (item) => { if (item === 2) throw new Error('The picture could not be read.'); return item; },
  });
  assert.deepEqual(states.map((state) => state.status), ['done', 'error', 'done']);
  assert.equal(fatal.length, 0);
});

test('stop: jobs not yet started are marked stopped, running ones finish', async () => {
  const signal = { aborted: false };
  const started: number[] = [];
  const states = await runBatch([0, 1, 2, 3, 4], {
    concurrency: 1, retries: 0, signal, sleep: noSleep,
    worker: async (item) => { started.push(item); if (item === 1) signal.aborted = true; return item; },
  });
  assert.deepEqual(started, [0, 1]);
  assert.deepEqual(states.map((state) => state.status), ['done', 'done', 'stopped', 'stopped', 'stopped']);
});

test('onUpdate sees every change and a broken listener does not stop the run', async () => {
  let updates = 0;
  const states = await runBatch([1, 2], {
    retries: 0, sleep: noSleep,
    onUpdate: () => { updates += 1; throw new Error('listener broke'); },
    worker: async (item) => item,
  });
  assert.ok(updates >= 4);
  assert.equal(states.filter((state) => state.status === 'done').length, 2);
});

test('describeError shows the sentence inside a provider JSON error', () => {
  assert.equal(describeError(new Error('{"error":{"code":400,"message":"The model refused this picture.","status":"INVALID_ARGUMENT"}}')), 'The model refused this picture. (error 400)');
  assert.equal(describeError(new Error('got status: 503 . {"error":{"code":503,"message":"The model is overloaded.","status":"UNAVAILABLE"}}')), 'The model is overloaded. (error 503)');
  assert.equal(describeError(new Error('plain { text')), 'plain { text');
});

test('describeError strips the Electron prefix and caps the length', () => {
  assert.equal(describeError(new Error("Error invoking remote method 'localAgents:generateText': Error: Claude Code is not signed in.")), 'Claude Code is not signed in.');
  assert.ok(describeError('x'.repeat(1000)).length <= 300);
});

// ---------------------------------------------------------------------------
// Guards: limits, cost note, names

test('the cost note names the pictures, the requests and who bills them, and asks for a yes above the threshold', () => {
  const small = describeCost({ requests: 6, pictures: 8, routeLabel: 'Claude Code', routeKind: 'claude-code' });
  assert.match(small, /8 pictures in 6 requests to Claude Code/);
  assert.match(small, /Claude Code sign-in/);
  assert.doesNotMatch(small, /confirm/);
  const big = describeCost({ requests: 60, pictures: 60, routeLabel: 'Gemini · gemini-3.8-flash', routeKind: 'gemini' });
  assert.match(big, /more than 20 requests, so you will be asked to confirm/);
  assert.match(big, /Gemini key/);
  assert.equal(needsConfirmation(LIMITS.confirmAboveRequests), false);
  assert.equal(needsConfirmation(LIMITS.confirmAboveRequests + 1), true);
  assert.match(describeCost({ requests: 1, pictures: 1, routeLabel: 'Local model · qwen', routeKind: 'local' }), /1 picture in 1 request.*nothing is billed/);
});

test('flagLikelyNames hints at a person name but not at sentence starts or style words', () => {
  assert.deepEqual(flagLikelyNames('Subject: A woman walks. Style: Golden Hour, Film Noir, soft grain'), []);
  assert.deepEqual(flagLikelyNames('A portrait that looks like Tom Hanks in a cafe'), ['Tom Hanks']);
  assert.deepEqual(flagLikelyNames('shot in the style of Wes Anderson, symmetrical'), ['Wes Anderson']);
});

// ---------------------------------------------------------------------------
// Image to prompt

test('picture file types are PNG, JPEG and WebP only', () => {
  assert.equal(mimeFromName('a.PNG'), 'image/png');
  assert.equal(mimeFromName('a.jpeg'), 'image/jpeg');
  assert.equal(mimeFromName('a.webp'), 'image/webp');
  assert.equal(mimeFromName('a.gif'), null);
});

test('the image instruction carries the style rules', () => {
  assert.match(IMAGE_PROMPT_INSTRUCTION, /Never write the name of a real person/);
  assert.match(IMAGE_PROMPT_INSTRUCTION, /Return only the prompt/);
});

test('cleanPromptReply removes fences, labels, quotes and line breaks, and refuses an empty reply', () => {
  assert.equal(cleanPromptReply('```\nA red fox, in snow\n```'), 'A red fox, in snow');
  assert.equal(cleanPromptReply('Prompt: "A red fox,\nin snow"'), 'A red fox, in snow');
  assert.equal(cleanPromptReply("Here's the prompt: A red fox"), 'A red fox');
  assert.equal(cleanPromptReply('<think>hmm</think>A red fox'), 'A red fox');
  assert.throws(() => cleanPromptReply('   '), /no prompt/);
  assert.ok(cleanPromptReply(`word, `.repeat(600)).length <= 1503);
});

test('makePictureRows refuses damaged, oversized and surplus files with a reason and queues the rest', () => {
  const files = [
    { id: 'a', name: 'ok.png', size: 1000, verdict: { name: 'ok.png', ok: true } },
    { id: 'b', name: 'cut.png', size: 60, verdict: { name: 'cut.png', ok: false, reason: 'it is cut short' } },
    { id: 'c', name: 'huge.jpg', size: LIMITS.maxImageBytes + 1, verdict: { name: 'huge.jpg', ok: true } },
  ];
  const rows = makePictureRows(files);
  assert.deepEqual(rows.map((row) => row.status), ['queued', 'error', 'error']);
  assert.match(rows[1].refusal!, /cut short/);
  assert.match(rows[2].refusal!, /larger than 40 MB/);
  assert.deepEqual(runnable(rows).map((row) => row.id), ['a']);
  const many = makePictureRows(Array.from({ length: LIMITS.maxImagesPerRun + 3 }, (_, i) => ({ id: String(i), name: `${i}.png`, size: 10, verdict: { name: `${i}.png`, ok: true } })));
  assert.equal(runnable(many).length, LIMITS.maxImagesPerRun);
  assert.match(many[LIMITS.maxImagesPerRun].refusal!, /first 200/);
});

test('the CSV has one row per prompt with file name, prompt, model and date, and leaves failed pictures out', () => {
  const rows: PictureRow[] = [
    { id: '1', fileName: 'fox.png', size: 1, status: 'done', attempts: 1, prompt: 'A red fox, "sly", at dawn' },
    { id: '2', fileName: 'bad.png', size: 1, status: 'error', attempts: 3, error: 'quota' },
    { id: '3', fileName: 'दादी.jpg', size: 1, status: 'done', attempts: 1, prompt: '=HYPERLINK("x")' },
  ];
  const csv = imageRowsToCsv(rows, { model: 'Claude Code', date: '2026-12-03' });
  const parsed = parseCsv(csv);
  assert.deepEqual(parsed[0], ['file_name', 'prompt', 'model', 'date']);
  assert.equal(parsed.length, 3);
  assert.deepEqual(parsed[1], ['fox.png', 'A red fox, "sly", at dawn', 'Claude Code', '2026-12-03']);
  assert.equal(parsed[2][1], `'=HYPERLINK("x")`);
  assert.equal(localDate(new Date(2026, 11, 3)), '2026-12-03');
});

test('bulk image to prompt with a fake model: the failed picture is reported, the rest get prompts', async () => {
  const rows = makePictureRows(['a', 'b', 'c', 'd'].map((id) => ({ id, name: `${id}.png`, size: 5, verdict: { name: `${id}.png`, ok: true } })));
  const asked: string[] = [];
  const states = await runBatch(rows, {
    concurrency: 2, retries: 1, backoffMs: 0, sleep: noSleep,
    worker: async (row) => {
      asked.push(row.id);
      if (row.id === 'c') throw new Error('the model refused this picture');
      return cleanPromptReply(`"A picture called ${row.id}"`);
    },
  });
  const merged: PictureRow[] = rows.map((row, i) => ({ ...row, status: states[i].status === 'done' ? 'done' : 'error', attempts: states[i].attempts, prompt: states[i].result, error: states[i].error }));
  assert.deepEqual(merged.map((row) => row.status), ['done', 'done', 'error', 'done']);
  assert.equal(asked.filter((id) => id === 'c').length, 2);
  assert.equal(parseCsv(imageRowsToCsv(merged, { model: 'fake', date: '2026-12-03' })).length, 4);
});

// ---------------------------------------------------------------------------
// Frame planner

test('frame times are the middles of equal parts, inside the video, and capped', () => {
  assert.deepEqual(planFrameTimes(100, 5), [10, 30, 50, 70, 90]);
  assert.deepEqual(planFrameTimes(8, 1), [4]);
  assert.equal(planFrameTimes(3600, 99).length, LIMITS.maxFrames);
  assert.deepEqual(planFrameTimes(0, 5), []);
  assert.deepEqual(planFrameTimes(NaN, 5), []);
  const times = planFrameTimes(0.2, 12);
  assert.ok(times.every((time) => time >= 0 && time < 0.2));
  assert.equal(clampFrameCount(0), 1);
  assert.equal(clampFrameCount(undefined), LIMITS.defaultFrames);
});

test('a long video costs the same as a short one: the request count follows the frame count', () => {
  assert.equal(planMasterRun(30, 5).requests, 6);
  assert.equal(planMasterRun(7200, 5).requests, 6);
  assert.equal(planMasterRun(7200, 50).requests, LIMITS.maxFrames + 1);
  assert.equal(planBreakdownRun(10, true).requests, 2);
  assert.deepEqual(planBreakdownRun(500, true), { analysed: 40, requests: 7, pictures: 40, capped: true });
  assert.deepEqual(planBreakdownRun(500, false), { analysed: 0, requests: 0, pictures: 0, capped: false });
});

test('clock and timecode formats', () => {
  assert.equal(formatClock(65.9), '1:05');
  assert.equal(formatTimecode(65.46), '1:05.5');
  assert.equal(formatTimecode(-3), '0:00.0');
});

// ---------------------------------------------------------------------------
// Master prompt

const REPLY = [
  'Subject: A young cyclist, in their twenties, riding through a market.',
  'Setting: A busy morning street market in a warm climate.',
  'Camera: Mostly medium and wide shots at eye level, handheld, shallow depth of field.',
  'Lighting: Soft low sun from camera left, warm and golden, long shadows.',
  '**Style:** Warm saturated colour, light film grain, documentary look.',
  'Pacing: Seems to cut every two to three seconds (a guess from still frames).',
  'Avoid: text overlays, logos, crowds facing the camera',
].join('\n');

test('the merge reply is read into the six sections and the avoid list', () => {
  const prompt = parseMasterPrompt(REPLY);
  assert.match(prompt.subject, /cyclist/);
  assert.match(prompt.style, /^Warm saturated colour/);
  assert.equal(prompt.avoid, 'text overlays, logos, crowds facing the camera');
  const text = formatMasterPrompt(prompt);
  assert.equal(text.split('\n').length, 7);
  assert.ok(text.startsWith('Subject: '));
  assert.match(masterPromptOneLine(prompt), /^A young cyclist.*\. Avoid: text overlays/);
});

test('a label may carry on over the next lines; a reply with no label is refused', () => {
  const prompt = parseMasterPrompt('Subject: A cyclist\nriding fast\nSetting: A street');
  assert.equal(prompt.subject, 'A cyclist riding fast');
  assert.throws(() => parseMasterPrompt('The video shows a cyclist riding through a market.'), /not in the lines/);
});

test('every request carries the style rules and the caption and merge requests name the frames', () => {
  assert.match(FRAME_CAPTION_INSTRUCTION(2, 5, 30), /frame 2 of 5, taken at 0:30/);
  assert.match(FRAME_CAPTION_INSTRUCTION(2, 5, 30), /Never write the name of a real person/);
  const merge = buildMergeInstruction([{ time: 10, text: 'Subject: a\nSetting: b' }, { time: 30, text: 'Subject: c' }], 60);
  assert.match(merge, /2 frames taken at even intervals from a 1:00 video/);
  assert.match(merge, /Frame 1 \(0:10\): Subject: a \/ Setting: b/);
  assert.match(merge, /Pacing:.*guess from still frames/);
  assert.match(merge, /Never write the name of a real person/);
});

test('a look made from a master prompt carries camera, light and style and never the subject or the setting', () => {
  const prompt = parseMasterPrompt(REPLY);
  const look = lookFromMaster(prompt, { id: 'custom:abc', label: 'Market morning', imageUrl: 'data:image/jpeg;base64,AAAA' })!;
  assert.equal(look.id, 'custom:abc');
  assert.match(look.prompt, /Warm saturated colour/);
  assert.match(look.prompt, /low sun/);
  assert.match(look.prompt, /handheld/);
  assert.doesNotMatch(look.prompt, /cyclist|market/i);
  assert.equal(look.avoid, 'text overlays, logos, crowds facing the camera');
  assert.equal(look.imageUrl, 'data:image/jpeg;base64,AAAA');
  assert.equal(lookFromMaster({ ...prompt, style: '', lighting: '', camera: '' }, { id: 'x', label: 'x' }), null);
  assert.match(newLookId(1000, () => 0.5), /^custom:[0-9a-z]+/);
});

test('video master prompt with a fake model: five frames are captioned, one merge, one structured prompt', async () => {
  const times = planFrameTimes(40, 5);
  const captionCalls: string[] = [];
  const caption = async (time: number, index: number) => {
    captionCalls.push(FRAME_CAPTION_INSTRUCTION(index + 1, times.length, time));
    if (index === 3) throw new Error('overloaded'); // fails once, retried
    return `Subject: frame ${index + 1}`;
  };
  let failedOnce = false;
  const states = await runBatch(times, {
    concurrency: 2, retries: 1, backoffMs: 0, sleep: noSleep,
    worker: async (time, index) => { if (index === 3 && !failedOnce) { failedOnce = true; return caption(time, index).catch(() => `Subject: frame ${index + 1}`); } return caption(time, index); },
  });
  const captions = states.map((state, i) => ({ time: times[i], text: state.result! }));
  assert.equal(states.every((state) => state.status === 'done'), true);
  const merge = buildMergeInstruction(captions, 40);
  assert.equal((merge.match(/^Frame \d/gm) || []).length, 5);
  assert.equal(parseMasterPrompt(REPLY).avoid.length > 0, true);
});

// ---------------------------------------------------------------------------
// Shot table

test('cut points become shots with durations; a flicker is not a cut and the list is capped', () => {
  const { shots, truncated } = cutsToShots([3.2, 3.4, 7.9, 12.5], 15);
  assert.equal(truncated, false);
  assert.deepEqual(shots.map((shot) => [shot.start, shot.end, shot.duration]), [[0, 3.2, 3.2], [3.2, 7.9, 4.7], [7.9, 12.5, 4.6], [12.5, 15, 2.5]]);
  assert.deepEqual(shots.map((shot) => shot.index), [1, 2, 3, 4]);
  assert.equal(cutsToShots([0.2, 14.9], 15).shots.length, 1);
  assert.equal(cutsToShots([], 0).shots.length, 0);
  const many = cutsToShots(Array.from({ length: 300 }, (_, i) => (i + 1) * 1), 400, 0.5, 200);
  assert.equal(many.shots.length, 200);
  assert.equal(many.truncated, true);
});

test('every shot size the model may name is one of the app\'s own shot type ids', () => {
  const ids = new Set(SHOT_TYPE_PRESET_OPTIONS.map((option) => option.id));
  for (const size of SHOT_SIZE_CHOICES) assert.ok(ids.has(size), size);
});

test('shot sizes are understood in several spellings', () => {
  assert.equal(normalizeShotSize('Close-up'), 'closeup');
  assert.equal(normalizeShotSize('medium close up'), 'medium_closeup');
  assert.equal(normalizeShotSize('WS'), 'wide');
  assert.equal(normalizeShotSize('extreme_wide'), 'extreme_wide');
  assert.equal(normalizeShotSize('over the shoulder'), 'ots');
  assert.equal(normalizeShotSize('medium shot'), 'medium');
  assert.equal(normalizeShotSize('Wide Shot'), 'wide');
  assert.equal(normalizeShotSize('extreme close-up shot'), 'extreme_closeup');
  assert.equal(normalizeShotSize('Over-the-shoulder shot'), 'ots');
  assert.equal(normalizeShotSize('point of view'), 'pov');
  assert.equal(normalizeShotSize('banana'), undefined);
});

test('the shot request names the shots and the answer is matched back, even with a wrong number', () => {
  const shots = cutsToShots([2, 5, 9], 12).shots;
  const instruction = buildShotBatchInstruction(shots.map((shot) => ({ number: shot.index, start: shot.start, end: shot.end })));
  assert.match(instruction, /picture 1 = shot 1 \(0:00\.0 to 0:02\.0\)/);
  assert.match(instruction, /never guess a word/);
  assert.match(instruction, /do not name real people/);
  const readings = parseShotReadings('Sure:\n```json\n[{"n":1,"size":"Wide","angle":"low","text":"","description":"a street at dusk."},{"n":9,"size":"close-up","text":"OPEN 24H","description":"a shop sign"},{"n":3,"size":"banana","text":"none","description":""}]\n```', shots.map((shot) => shot.index));
  assert.deepEqual(readings.map((reading) => reading.n), [1, 2, 3]);
  assert.equal(readings[0].sizeId, 'wide');
  assert.equal(readings[1].sizeId, 'closeup');
  assert.equal(readings[1].onScreenText, 'OPEN 24H');
  assert.equal(readings[2].sizeId, undefined);
  assert.equal(readings[2].onScreenText, undefined);
  const merged = applyReadings(shots, readings);
  assert.equal(merged[0].reading, 'read');
  assert.equal(merged[3].reading, undefined);
  assert.throws(() => parseShotReadings('I cannot do that.', [1]), /did not return/);
  assert.throws(() => parseShotReadings('[]', [1]), /no usable entry/);
});

test('a title card is answered with no size and no angle, and stays without a size into the shots file', () => {
  const shots = cutsToShots([3, 6], 9).shots;
  const instruction = buildShotBatchInstruction(shots.map((shot) => ({ number: shot.index, start: shot.start, end: shot.end })));
  assert.match(instruction, /A title card, a flat graphic, a plain colour, a logo card or a black frame was not filmed with a camera/);
  assert.match(instruction, /give "" \(an empty string\) as both "size" and "angle"/);
  assert.match(instruction, /still read the words on a card into "text"/);
  assert.match(instruction, /or an empty string when there is no camera shot/);
  // Each way a model may say "no camera": an empty string, none, n/a, a dash. A filmed shot keeps its size and angle.
  const readings = parseShotReadings('[{"n":1,"size":"medium_long","angle":"eye level","text":"","description":"a woman on a wet street"},{"n":2,"size":"","angle":"","text":"GRAND OPENING","description":"a plain navy title card"},{"n":3,"size":"none","angle":"n/a","text":"","description":"a black frame"}]', shots.map((shot) => shot.index));
  assert.equal(readings[0].sizeId, 'medium_long');
  assert.equal(readings[0].angle, 'eye level');
  assert.equal(readings[1].sizeId, undefined);
  assert.equal(readings[1].angle, undefined);
  assert.equal(readings[1].onScreenText, 'GRAND OPENING');
  assert.equal(readings[2].sizeId, undefined);
  assert.equal(readings[2].angle, undefined);
  const merged = applyReadings(shots, readings);
  assert.deepEqual(merged.map((shot) => shot.reading), ['read', 'read', 'read']);
  const pkg = parseProjectPackage([{ name: '5_Shots.md', text: buildShotsFile(merged, { name: 'card.mp4', durationSeconds: 9 }) }]);
  assert.equal(pkg.shots.length, 3);
  assert.equal(pkg.shots[0].shotTypePresetId, 'medium_long');
  assert.equal(pkg.shots[1].shotTypePresetId, undefined);
  assert.equal(pkg.shots[1].prompt, 'a plain navy title card');
  assert.match(String(pkg.shots[1].description), /ON-SCREEN TEXT: GRAND OPENING/);
  assert.doesNotMatch(String(pkg.shots[1].description), /\| (MLS|MS|WS|CU|ECU)/);
  assert.equal(pkg.shots[2].shotTypePresetId, undefined);
});

test('shots go to the model in batches and never past the cap', () => {
  const shots = cutsToShots(Array.from({ length: 99 }, (_, i) => (i + 1) * 2), 200).shots;
  const batches = batchShots(shots);
  assert.equal(batches.length, 7);
  assert.equal(batches.flat().length, LIMITS.maxShotsAnalysed);
  assert.equal(batches[0].length, LIMITS.shotsPerRequest);
});

test('the shot table CSV has a row per shot with times, size and text', () => {
  const shots = applyReadings(cutsToShots([4], 9).shots, [{ n: 1, sizeId: 'wide', angle: 'eye level', onScreenText: 'Hello, "world"', description: 'a hall' }]);
  const rows = parseCsv(shotsToCsv(shots));
  assert.deepEqual(rows[0], ['shot', 'start', 'end', 'duration_seconds', 'shot_size', 'angle', 'on_screen_text', 'description']);
  assert.deepEqual(rows[1], ['1', '0:00.0', '0:04.0', '4', 'Wide Shot', 'eye level', 'Hello, "world"', 'a hall']);
  assert.deepEqual(rows[2], ['2', '0:04.0', '0:09.0', '5', '', '', '', '']);
});

test('the shots file is read by the real package importer with the right count and sizes', () => {
  const shots = applyReadings(cutsToShots([4, 7.5], 12).shots, [
    { n: 1, sizeId: 'wide', angle: 'eye level', description: 'a quiet street at dusk' },
    { n: 2, sizeId: 'closeup', angle: 'low', onScreenText: 'OPEN', description: 'a lit shop sign' },
  ]);
  const text = buildShotsFile(shots, { name: 'street.mp4', durationSeconds: 12 });
  assert.match(text, /^# Shots — Breakdown of street\n\n3 shots in 1 scene/);
  const pkg = parseProjectPackage([{ name: '5_Shots.md', text }]);
  // The only note is the importer's own: a shots file alone has no bible to link characters and places to (the file names none).
  assert.deepEqual(pkg.warnings, ['Shots were found but no bible, so shots are not linked to characters or places.']);
  assert.deepEqual(pkg.files, { shots: '5_Shots.md' });
  assert.equal(pkg.shots.length, 3);
  assert.equal(pkg.shots[0].shotTypePresetId, 'wide');
  assert.equal(pkg.shots[1].shotTypePresetId, 'closeup');
  assert.equal(pkg.shots[2].shotTypePresetId, undefined);
  assert.equal(pkg.shots[1].sceneNumber, 1);
  assert.equal(pkg.shots[1].sceneShotNumber, 2);
  assert.equal(pkg.shots[1].shotLabel, 'S01-02');
  assert.match(String(pkg.shots[1].description), /ON-SCREEN TEXT: OPEN/);
  assert.match(String(pkg.shots[1].description), /SOURCE: 0:04\.0 to 0:07\.5 of street\.mp4/);
  assert.doesNotMatch(String(pkg.shots[1].description), /STATUS: Planned/);
  assert.equal(pkg.shots[0].prompt, 'wide shot, a quiet street at dusk');
  // The preview and the apply used by "Send to a project" work on an empty project.
  const state = { storyBible: { title: '', script: '' } as never, references: [], shotPrompts: [], sceneWall: null };
  const summary = summarizeProjectPackage(pkg, state);
  assert.equal(summary.shots, 3);
  const applied = applyProjectPackage(state, pkg);
  assert.equal(applied.state.shotPrompts.length, 3);
  assert.equal(applied.state.shotPrompts[0].shotTypePresetId, 'wide');
});

// ---------------------------------------------------------------------------
// Route: the tools follow the app's own picture check setting

const state = (over: Partial<AnalysisRouteState> = {}): AnalysisRouteState => ({
  hasGeminiKey: false, hasReplicateKey: false, googleViaReplicate: false,
  local: { ready: false, model: '', textProvider: 'gemini', vision: 'unknown' },
  text: { providerId: 'gemini-api', available: true, reason: '' },
  ...over,
});

test('Picture checks set to Claude Code: ready in the desktop app with no Gemini key, refused without the bridge', () => {
  const ready = planImageRoute({ provider: 'claude-code', state: state(), hasClaudeBridge: true });
  assert.deepEqual([ready.ready, ready.kind, ready.label], [true, 'claude-code', 'Claude Code']);
  const web = planImageRoute({ provider: 'claude-code', state: state(), hasClaudeBridge: false });
  assert.equal(web.ready, false);
  assert.match(web.reason, /desktop app only/);
});

test('Picture checks set to Gemini: Gemini with a key, a local vision model when that is the image route, otherwise a plain refusal that names the fix', () => {
  const gemini = planImageRoute({ provider: 'gemini', state: state({ hasGeminiKey: true }), hasClaudeBridge: true });
  assert.deepEqual([gemini.ready, gemini.kind], [true, 'gemini']);
  assert.match(gemini.label, /gemini-3\.8-flash/);
  const local = planImageRoute({ provider: 'gemini', state: state({ local: { ready: true, model: 'qwen3.5', textProvider: 'local', vision: 'yes' } }), hasClaudeBridge: true });
  assert.deepEqual([local.ready, local.kind], [true, 'local']);
  const none = planImageRoute({ provider: 'gemini', state: state(), hasClaudeBridge: true });
  assert.equal(none.ready, false);
  assert.match(none.reason, /Settings, AI providers, Models, choose Claude Code/);
  assert.match(none.reason, /Gemini API key/);
});

// ---------------------------------------------------------------------------
// Sending shots to a project that already has shots

test('a project with shots takes the breakdown after its last shot in a new scene, and nothing it has is replaced', () => {
  assert.deepEqual(nextNumbers([]), { firstShotNumber: 1, sceneNumber: 1 });
  assert.deepEqual(nextNumbers([{ shot: 1, sceneNumber: 1 }, { shot: 7, sceneNumber: 3 }]), { firstShotNumber: 8, sceneNumber: 4 });
  const base = { storyBible: { title: '', script: '' } as never, references: [], shotPrompts: [], sceneWall: null };
  const first = applyProjectPackage(base, parseProjectPackage([{ name: '5_Shots.md', text: buildShotsFile(cutsToShots([3], 6).shots, { name: 'a.mp4', durationSeconds: 6 }) }]));
  assert.equal(first.state.shotPrompts.length, 2);
  const numbers = nextNumbers(first.state.shotPrompts);
  assert.deepEqual(numbers, { firstShotNumber: 3, sceneNumber: 2 });
  const file = buildShotsFile(cutsToShots([2, 4], 6).shots, { name: 'b.mp4', durationSeconds: 6 }, numbers);
  assert.match(file, /### Shot S02-01 — Scene 2/);
  assert.match(file, /^shot: 3$/m);
  assert.match(file, /^sceneShotNumber: 3$/m);
  const pkg = parseProjectPackage([{ name: '5_Shots.md', text: file }]);
  const summary = summarizeProjectPackage(pkg, { ...base, shotPrompts: first.state.shotPrompts });
  assert.equal(summary.newShots, 3);
  assert.equal(summary.updatedShots, 0);
  const second = applyProjectPackage({ ...base, shotPrompts: first.state.shotPrompts }, pkg);
  assert.deepEqual(second.state.shotPrompts.map((shot) => shot.shot), [1, 2, 3, 4, 5]);
  assert.equal(second.state.shotPrompts[0].sceneNumber, 1);
  assert.equal(second.state.shotPrompts[4].sceneNumber, 2);
});

test('retries are added only where nothing retries underneath: the Claude Code route', () => {
  assert.equal(requestRetries({ kind: 'claude-code' }), 2);
  assert.equal(requestRetries({ kind: 'gemini' }), 0);
  assert.equal(requestRetries({ kind: 'local' }), 0);
  assert.match(retryNote({ kind: 'claude-code' }), /up to 3 times/);
  assert.match(retryNote({ kind: 'gemini' }), /already retries a failing request several times/);
});
