import test from 'node:test';
import assert from 'node:assert/strict';

import { buildExportMarkdownReport, buildShotOrderClipboardText, planShotExport } from './shotManagerExport.ts';
import type { ShotExportOptions } from './shotManagerExport.ts';
import type { ShotPrompt } from '../types.ts';

const baseShot = (overrides: Partial<ShotPrompt> = {}): ShotPrompt => ({
  shot: 1,
  shotId: 'shot-1',
  prompt: 'A test shot',
  description: 'desc',
  characters: [],
  environment: null,
  ...overrides,
});

const allKinds = (): ShotExportOptions => ({
  includeImages: true,
  includeVideos: true,
  includeAudio: true,
  includeDisplayNamesInFilenames: false,
  includeMarkdownReport: true,
});

// ---- planShotExport ----

test('planShotExport on an empty shot list returns no items', () => {
  assert.deepEqual(planShotExport([], allKinds()), []);
});

test('planShotExport with no kinds requested returns no items, even with shots present', () => {
  const shots = [baseShot({ imageUrl: 'a.png' })];
  const options: ShotExportOptions = { ...allKinds(), includeImages: false, includeVideos: false, includeAudio: false };
  assert.deepEqual(planShotExport(shots, options), []);
});

test('planShotExport skips a kind cleanly when a shot has no URL for it, instead of erroring', () => {
  const shots = [baseShot({ shot: 1, imageUrl: 'a.png' })]; // no video/audio url
  const items = planShotExport(shots, allKinds());
  assert.equal(items.length, 1);
  assert.equal(items[0].kind, 'image');
});

test('planShotExport builds one item per kind the shot has, in order, zero-padded and prefixed', () => {
  const shots = [baseShot({ shot: 1, imageUrl: 'pic.png', videoUrl: 'clip.mp4', voiceoverUrl: 'line.mp3' })];
  const items = planShotExport(shots, allKinds());
  assert.equal(items.length, 3);
  assert.equal(items[0].exportFileName, '01_SH001.png');
  assert.equal(items[1].exportFileName, '02_SH001_video.mp4');
  assert.equal(items[2].exportFileName, '03_SH001_audio.mp3');
});

test('planShotExport respects array (custom) order across multiple shots', () => {
  const shots = [
    baseShot({ shot: 5, imageUrl: 'five.png' }),
    baseShot({ shot: 2, imageUrl: 'two.png' }),
  ];
  const items = planShotExport(shots, allKinds());
  assert.equal(items.length, 2);
  assert.equal(items[0].exportFileName, '01_SH005.png');
  assert.equal(items[1].exportFileName, '02_SH002.png');
});

test('planShotExport includes the sanitized display name when includeDisplayNamesInFilenames is on', () => {
  const shots = [baseShot({ shot: 1, imageUrl: 'pic.png', shotLabel: 'Opening Scene!! (final)' })];
  const options: ShotExportOptions = { ...allKinds(), includeDisplayNamesInFilenames: true };
  const items = planShotExport(shots, options);
  assert.equal(items[0].exportFileName, '01_SH001_Opening_Scene_final.png');
});

test('planShotExport omits the display name segment when the shot has no shotLabel, even with the option on', () => {
  const shots = [baseShot({ shot: 1, imageUrl: 'pic.png' })];
  const options: ShotExportOptions = { ...allKinds(), includeDisplayNamesInFilenames: true };
  const items = planShotExport(shots, options);
  assert.equal(items[0].exportFileName, '01_SH001.png');
});

test('planShotExport infers the extension from the source URL when recognizable', () => {
  const shots = [baseShot({ shot: 1, videoUrl: 'https://example.com/path/clip.webm?token=abc' })];
  const options: ShotExportOptions = { ...allKinds(), includeImages: false, includeAudio: false };
  const items = planShotExport(shots, options);
  assert.equal(items[0].exportFileName, '01_SH001_video.webm');
});

test('planShotExport falls back to the default extension when the source URL has none', () => {
  const shots = [baseShot({ shot: 1, videoUrl: 'https://example.com/blob/abcdef' })];
  const options: ShotExportOptions = { ...allKinds(), includeImages: false, includeAudio: false };
  const items = planShotExport(shots, options);
  assert.equal(items[0].exportFileName, '01_SH001_video.mp4');
});

test('planShotExport never throws on a null/missing shot in the array', () => {
  const shots = [baseShot({ shot: 1, imageUrl: 'a.png' }), null as unknown as ShotPrompt];
  assert.doesNotThrow(() => planShotExport(shots, allKinds()));
});

test('padding width for the ordinal prefix grows past 99 (focused check of the padding behavior)', () => {
  const shots = Array.from({ length: 101 }, (_, i) => baseShot({ shot: i + 1, imageUrl: `img${i}.png` }));
  const options: ShotExportOptions = { ...allKinds(), includeVideos: false, includeAudio: false };
  const items = planShotExport(shots, options);
  assert.equal(items[98].exportFileName.split('_')[0], '99');
  assert.equal(items[99].exportFileName.split('_')[0], '100');
  assert.equal(items[100].exportFileName.split('_')[0], '101');
});

test('shot numbers beyond 999 still produce a usable (wider) SH segment', () => {
  const shots = [baseShot({ shot: 1234, imageUrl: 'a.png' })];
  const options: ShotExportOptions = { ...allKinds(), includeVideos: false, includeAudio: false };
  const items = planShotExport(shots, options);
  assert.equal(items[0].exportFileName, '01_SH1234.png');
});

// ---- buildExportMarkdownReport ----

test('buildExportMarkdownReport on no shots returns a well-formed empty report', () => {
  const report = buildExportMarkdownReport([], allKinds(), []);
  assert.ok(report.startsWith('# Shot Export Report'));
});

test('buildExportMarkdownReport only includes shots that have at least one exported item', () => {
  const shots = [
    baseShot({ shot: 1, imageUrl: 'a.png' }),
    baseShot({ shot: 2 }), // nothing exported
  ];
  const items = planShotExport(shots, allKinds());
  const report = buildExportMarkdownReport(shots, allKinds(), items);
  assert.ok(report.includes('| 1 |'));
  assert.ok(!report.includes('| 2 |'));
});

test('buildExportMarkdownReport has a header row and separator row with a column per included kind', () => {
  const shots = [baseShot({ shot: 1, imageUrl: 'a.png', videoUrl: 'b.mp4' })];
  const options: ShotExportOptions = { ...allKinds(), includeAudio: false };
  const items = planShotExport(shots, options);
  const report = buildExportMarkdownReport(shots, options, items);
  const lines = report.split('\n');
  const headerLine = lines.find((l) => l.startsWith('| #'));
  assert.ok(headerLine);
  assert.ok(headerLine!.includes('Image'));
  assert.ok(headerLine!.includes('Video'));
  assert.ok(!headerLine!.includes('Audio'));
  const separatorIndex = lines.indexOf(headerLine!) + 1;
  assert.ok(lines[separatorIndex].includes('---'));
});

test('buildExportMarkdownReport adds a Display name column only when the option is on', () => {
  const shots = [baseShot({ shot: 1, imageUrl: 'a.png', shotLabel: 'Intro' })];
  const withNames: ShotExportOptions = { ...allKinds(), includeDisplayNamesInFilenames: true };
  const items = planShotExport(shots, withNames);
  const reportWith = buildExportMarkdownReport(shots, withNames, items);
  assert.ok(reportWith.includes('Display name'));

  const withoutNames: ShotExportOptions = { ...allKinds(), includeDisplayNamesInFilenames: false };
  const itemsWithout = planShotExport(shots, withoutNames);
  const reportWithout = buildExportMarkdownReport(shots, withoutNames, itemsWithout);
  assert.ok(!reportWithout.includes('Display name'));
});

test('buildExportMarkdownReport escapes a literal pipe in a display name', () => {
  const shots = [baseShot({ shot: 1, imageUrl: 'a.png', shotLabel: 'Good | Evil' })];
  const options: ShotExportOptions = { ...allKinds(), includeDisplayNamesInFilenames: true };
  const items = planShotExport(shots, options);
  const report = buildExportMarkdownReport(shots, options, items);
  assert.ok(report.includes('Good \\| Evil'));
});

test('buildExportMarkdownReport never throws on a null/missing shot in the array', () => {
  const shots = [baseShot({ shot: 1, imageUrl: 'a.png' }), null as unknown as ShotPrompt];
  const items = planShotExport(shots, allKinds());
  assert.doesNotThrow(() => buildExportMarkdownReport(shots, allKinds(), items));
});

// ---- buildShotOrderClipboardText ----

test('buildShotOrderClipboardText on an empty list returns an empty string', () => {
  assert.equal(buildShotOrderClipboardText([]), '');
});

test('buildShotOrderClipboardText matches the documented format exactly for one shot with a label', () => {
  const shots = [baseShot({ shot: 1, shotLabel: 'Opening Scene' })];
  assert.equal(buildShotOrderClipboardText(shots), '01. SH001 — Opening Scene');
});

test('buildShotOrderClipboardText falls back to "Shot <n>" when shotLabel is missing', () => {
  const shots = [baseShot({ shot: 3 })];
  assert.equal(buildShotOrderClipboardText(shots), '01. SH003 — Shot 3');
});

test('buildShotOrderClipboardText lists multiple shots in array order, one per line', () => {
  const shots = [
    baseShot({ shot: 5, shotLabel: 'Five' }),
    baseShot({ shot: 2, shotLabel: 'Two' }),
  ];
  assert.equal(buildShotOrderClipboardText(shots), '01. SH005 — Five\n02. SH002 — Two');
});

test('buildShotOrderClipboardText never throws on a null/missing shot in the array', () => {
  const shots = [baseShot({ shot: 1 }), null as unknown as ShotPrompt];
  assert.doesNotThrow(() => buildShotOrderClipboardText(shots));
});
