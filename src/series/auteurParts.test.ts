// Plan 108, stage 4 follow-up: parts in an Auteur Script. The markers are kept beside the script, so the real parser and linter see no change.
import assert from 'node:assert/strict';
import test from 'node:test';
import { parseAuteurScript } from '../auteurScript/grammarParser.ts';
import { lintAuteurScript } from '../auteurScript/linter.ts';
import { convertEpisode } from './auteurMode.ts';
import {
  auteurBeatSpots, auteurWithMarkers, estimateAuteurParts, insertAuteurPart, parseAuteurParts, partsForLink, removeAuteurPart, renameAuteurPart, resolvedParts,
  resolveAuteurAnchors, splitPartToEpisode, stripAuteurMarkers, syncParts,
} from './parts.ts';
import { partText } from './partHelpers.ts';
import { newEpisode, newSeason, newSeries } from './series.ts';

const SCRIPT = ['[INTENT]', 'Meera hides the necklace.', '', '[EXECUTION]', 'S1 [CAM 01] Meera counts money.', 'S2 [CAM 02] Meera opens the door.', '-> a small beat', 'S3 [CAM 03] The king waits.', 'S4 [CAM 04] The king leaves.'].join('\n');
const facts = (script: string) => {
  const parsed = parseAuteurScript(script);
  return { states: parsed.executionStates.map((state) => `${state.index}:${state.firstLine.rawLine}`), errors: parsed.errors, issues: lintAuteurScript(parsed, script).map((issue) => `${issue.ruleId}@${issue.line}`) };
};
const episodeOf = (script: string) => newEpisode({ id: 'e', script });
const series = (episode = episodeOf(SCRIPT)) => newSeries('S', { scriptMode: 'auteur', seasons: [newSeason(1, [episode])] }, '2026-12-26T10:00:00.000Z');

test('a part marker leaves the script, the beat numbers and the linter exactly as they were', () => {
  const before = facts(SCRIPT);
  let episode = insertAuteurPart(episodeOf(SCRIPT), 0, 'Shop');
  episode = insertAuteurPart(episode, 2, 'Palace');
  assert.equal(episode.script, SCRIPT);
  assert.deepEqual(facts(episode.script), before);
  assert.deepEqual(episode.auteurParts, [{ title: 'Shop', beforeState: 0, beat: 'S1 [CAM 01] Meera counts money.' }, { title: 'Palace', beforeState: 2, beat: 'S3 [CAM 03] The king waits.' }]);
  assert.deepEqual(episode.parts?.map((part) => part.title), ['Shop', 'Palace']);
});

test('the same marker written inside the script would have shifted the numbers (why it is kept beside)', () => {
  const inside = SCRIPT.replace('S3 [CAM 03]', '[[part: Palace]]\nS3 [CAM 03]');
  assert.equal(parseAuteurScript(inside).executionStates.length, 5);
  assert.equal(parseAuteurScript(SCRIPT).executionStates.length, 4);
});

test('parts: beat numbers as scenes, ranges as offsets into the script, text before the first marker belongs to no part', () => {
  let episode = insertAuteurPart(episodeOf(SCRIPT), 1, 'Shop');
  episode = insertAuteurPart(episode, 3, 'Palace');
  const parts = resolvedParts(episode);
  assert.deepEqual(parts.map((part) => [part.title, part.scenes]), [['Shop', [2, 3]], ['Palace', [4]]]);
  assert.equal(partText(episode, parts[0].id), 'S2 [CAM 02] Meera opens the door.\n-> a small beat\nS3 [CAM 03] The king waits.');
  assert.equal(partText(episode, parts[1].id), 'S4 [CAM 04] The king leaves.');
  const link = partsForLink(series(episode), episode);
  assert.deepEqual(link.map((part) => [part.title, part.scenes]), [['Shop', [2, 3]], ['Palace', [4]]]);
});

test('offsets point into the original text when the script has Windows line ends', () => {
  const crlf = SCRIPT.replace(/\n/g, '\r\n');
  const episode = insertAuteurPart(episodeOf(crlf), 2, 'Palace');
  const range = parseAuteurParts(episode)[0].ranges[0];
  assert.equal(crlf.slice(range.from, range.to), 'S3 [CAM 03] The king waits.\r\nS4 [CAM 04] The king leaves.');
});

test('the same title twice is one storyline; the end of the script is a place too', () => {
  let episode = insertAuteurPart(episodeOf(SCRIPT), 0, 'Maya');
  episode = insertAuteurPart(episode, 2, 'Other');
  episode = insertAuteurPart(episode, 99, 'MAYA');
  const parts = resolvedParts(episode);
  assert.equal(parts.length, 2);
  assert.equal(parts[0].kind, 'storyline');
  assert.deepEqual(parts[0].scenes, [1, 2]);
  assert.equal(episode.auteurParts![2].beat, undefined);
  assert.equal(auteurBeatSpots(SCRIPT).at(-1)!.index, 4);
});

test('editing the script: the marker follows its beat; a removed beat keeps it at its number; a marker at the end stays at the end', () => {
  let episode = insertAuteurPart(episodeOf(SCRIPT), 2, 'Palace');
  episode = insertAuteurPart(episode, 99, 'Credits');
  const added = syncParts({ ...episode, script: SCRIPT.replace('S1 [CAM 01]', 'S0 [CAM 09] A new first beat.\nS1 [CAM 01]') });
  assert.deepEqual(added.auteurParts!.map((anchor) => [anchor.title, anchor.beforeState]), [['Palace', 3], ['Credits', 5]]);
  const gone = syncParts({ ...episode, script: SCRIPT.replace('S3 [CAM 03] The king waits.\n', '') });
  assert.deepEqual(gone.auteurParts!.map((anchor) => [anchor.title, anchor.beforeState]), [['Palace', 2], ['Credits', 3]]);
  assert.equal(gone.auteurParts![0].beat, 'S4 [CAM 04] The king leaves.');
  assert.deepEqual(resolveAuteurAnchors('', [{ title: 'x', beforeState: 4, beat: 'S1 a' }]), [{ title: 'x', beforeState: 0 }]);
});

test('rename and take out; the owner colour stays on a rename', () => {
  let episode = insertAuteurPart(episodeOf(SCRIPT), 0, 'Shop');
  episode = { ...episode, parts: episode.parts!.map((part) => ({ ...part, color: 'blue' })) };
  const id = resolvedParts(episode)[0].id;
  const renamed = renameAuteurPart(episode, id, 'Market');
  assert.equal(renamed.auteurParts![0].title, 'Market');
  assert.equal(renamed.parts![0].color, 'blue');
  assert.throws(() => renameAuteurPart(episode, id, '  '), /name/);
  const taken = removeAuteurPart(renamed, resolvedParts(renamed)[0].id);
  assert.equal(taken.auteurParts, undefined);
  assert.equal(taken.parts, undefined);
  assert.equal(taken.script, SCRIPT);
});

test('an Auteur episode cannot be cut into episodes by part', () => {
  const episode = insertAuteurPart(episodeOf(SCRIPT), 1, 'Shop');
  const plan = series(insertAuteurPart(episode, 3, 'Palace'));
  const result = splitPartToEpisode(plan, 'e', resolvedParts(plan.seasons[0].episodes[0])[0].id);
  assert.equal(result.ok, false);
  assert.match(result.error ?? '', /Auteur Script cannot be cut/);
});

test('the marked text for reading is the clean text with the old [[part]] lines put back, and stripping gives the clean text again', () => {
  const episode = insertAuteurPart(insertAuteurPart(episodeOf(SCRIPT), 1, 'Shop'), 3, 'Palace');
  const marked = auteurWithMarkers(episode);
  assert.match(marked, /\[\[part: Shop\]\]\nS2/);
  const stripped = stripAuteurMarkers(marked);
  assert.equal(stripped.text, SCRIPT);
  assert.deepEqual(stripped.anchors, [{ title: 'Shop', beforeState: 1 }, { title: 'Palace', beforeState: 3 }]);
});

test('conversion keeps the parts: to Auteur they are placed by share of the script, back to plain the old markers return', async () => {
  const plain = 'INT. SHOP - DAY\nMeera counts.\n=== PART: Palace ===\nINT. PALACE - DAY\nThe king waits.\nINT. HALL - DAY\nHe leaves.\nINT. GATE - DAY\nEnd.';
  const base = series(newEpisode({ id: 'e', script: plain }));
  base.scriptMode = 'plain-blueprint';
  const to = await convertEpisode(base, 'e', 'auteur', async () => JSON.stringify({ blueprint: SCRIPT }), '2026-12-26T10:00:00.000Z');
  assert.ok(to.ok);
  if (to.ok === false) return;
  const episode = to.series.seasons[0].episodes[0];
  assert.equal(episode.script, SCRIPT);
  assert.deepEqual(episode.auteurParts, [{ title: 'Palace', beforeState: 1, beat: 'S2 [CAM 02] Meera opens the door.' }]);
  assert.deepEqual(estimateAuteurParts(plain, SCRIPT), episode.auteurParts);
  const back = await convertEpisode(to.series, 'e', 'plain', async () => '', '2026-12-26T10:00:00.000Z');
  assert.ok(back.ok);
  if (back.ok === false) return;
  const restored = back.series.seasons[0].episodes[0];
  assert.equal(restored.script, plain);
  assert.equal(restored.auteurParts, undefined);
  assert.deepEqual(restored.parts?.map((part) => part.title), ['Palace']);
});
