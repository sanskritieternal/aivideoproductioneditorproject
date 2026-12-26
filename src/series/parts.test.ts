// Plan 108, stage 4: parts (chapters and storylines) inside one episode script.
import assert from 'node:assert/strict';
import test from 'node:test';
import { lintAuteurScript } from '../auteurScript/linter.ts';
import { parseAuteurScript } from '../auteurScript/grammarParser.ts';
import { moveBreak } from './episodeBreaks.ts';
import {
  attachAuteurMarkers, fromAuteurMarker, hasParts, insertMarker, joinPartBack, parseParts, partId, partsForLink, renamePart, splitPartToEpisode, stripAuteurMarkers, syncParts, toAuteurMarker,
} from './parts.ts';
import { newEpisode, newSeason, newSeries } from './series.ts';

const SCRIPT = [
  'INT. SHOP - DAY', 'Meera counts money.',
  '=== PART: Shop ===', 'MEERA: Open the door.', '',
  'INT. STREET - DAY', 'Rain falls.',
  '=== PART: Palace ===', 'INT. PALACE - NIGHT', 'The king waits.',
  '=== PART: Shop ===', 'INT. SHOP - NIGHT', 'Meera locks up.',
].join('\n');

const seriesWith = (script: string) => newSeries('Test', { seasons: [newSeason(1, [newEpisode({ id: 'e1', title: 'One', script, looks: [{ castId: 'm', lookId: 'l' }] }), newEpisode({ id: 'e2', title: 'Two', script: 'later' })])] }, '2026-12-26T00:00:00.000Z');

test('no markers: no parts at all, nothing cut by length', () => {
  assert.deepEqual(parseParts('INT. SHOP - DAY\nLong text '.repeat(500)), []);
  assert.equal(hasParts('hello'), false);
  assert.deepEqual(parseParts(''), []);
});

test('the same title twice is one storyline with two pieces; scene numbers follow the app', () => {
  const parts = parseParts(SCRIPT);
  assert.equal(parts.length, 2);
  const shop = parts.find((part) => part.title === 'Shop')!;
  assert.equal(shop.kind, 'storyline');
  assert.equal(shop.ranges.length, 2);
  assert.deepEqual(shop.scenes, [1, 2, 4]);
  const palace = parts.find((part) => part.title === 'Palace')!;
  assert.equal(palace.kind, 'chapter');
  assert.deepEqual(palace.scenes, [3]);
  assert.equal(shop.id, partId(' shop '), 'the id depends on the plain name only');
});

test('a title in other letter case is the same storyline; Hindi titles work', () => {
  const parts = parseParts('=== PART: Maya ===\nx\n=== PART: MAYA ===\ny\n=== PART: \u092E\u0939\u0932 ===\nz');
  assert.equal(parts.length, 2);
  assert.equal(parts[0].kind, 'storyline');
  assert.equal(parts[1].title, '\u092E\u0939\u0932');
});

test('CRLF scripts give the same parts and offsets point into the original text', () => {
  const crlf = SCRIPT.replace(/\n/g, '\r\n');
  const parts = parseParts(crlf);
  assert.deepEqual(parts.map((part) => part.scenes), parseParts(SCRIPT).map((part) => part.scenes));
  const range = parts[1].ranges[0];
  assert.equal(crlf.slice(range.from, range.to), '=== PART: Palace ===\r\nINT. PALACE - NIGHT\r\nThe king waits.\r\n');
});

test('a marker inside a quote or not alone on its line is not a marker', () => {
  assert.equal(parseParts('"=== PART: A ==="').length, 0);
  assert.equal(parseParts('MEERA: === PART: A ===').length, 0);
  assert.equal(parseParts('> === PART: A ===').length, 0);
  assert.equal(parseParts('=== PART:  ===').length, 0);
  // A quote opened in the paragraph and not closed: the line is spoken text.
  assert.equal(parseParts('MEERA: "Listen\n=== PART: A ===\nto me"').length, 0);
  // After the quote is closed, or after a blank line, it is a marker again.
  assert.equal(parseParts('MEERA: "Listen"\n=== PART: A ===\nx').length, 1);
  assert.equal(parseParts('MEERA: "Listen\n\n=== PART: A ===\nx').length, 1);
  assert.equal(parseParts('  === PART: A ===   \nx').length, 1);
});

test('text before the first marker belongs to no part; a script with one scene and no heading is scene 1', () => {
  const parts = parseParts('Prologue line.\n=== PART: A ===\nOnly action here.');
  assert.deepEqual(parts[0].scenes, [1]);
  assert.deepEqual(parseParts('=== PART: A ===\n').map((part) => part.scenes), [[]]);
});

test('insertMarker puts the line before the line that holds the offset, keeps the line end, and cleans the title', () => {
  const crlf = 'INT. A - DAY\r\nHello there.\r\nBye.';
  const at = crlf.indexOf('there');
  const out = insertMarker(crlf, at, 'The  ===Fight\n');
  assert.equal(out, 'INT. A - DAY\r\n=== PART: The Fight ===\r\nHello there.\r\nBye.');
  assert.equal(parseParts(out)[0].title, 'The Fight');
  assert.equal(insertMarker('a', 99, 'X'), 'a=== PART: X ===\n'.replace('a=== PART: X ===\n', '=== PART: X ===\na'));
  assert.throws(() => insertMarker('a', 0, ' === '), /name/);
});

test('renamePart renames every piece of a storyline and keeps the moved-to note', () => {
  const out = renamePart(SCRIPT, partId('Shop'), 'Market');
  assert.equal(parseParts(out).find((part) => part.title === 'Market')!.ranges.length, 2);
  assert.equal(parseParts(out).some((part) => part.title === 'Shop'), false);
  const moved = renamePart('=== PART: A -> Episode 3 ===\nx', partId('A'), 'B');
  assert.match(moved, /=== PART: B -> Episode 3 ===/);
  assert.equal(renamePart(SCRIPT, partId('Shop'), 'Palace').match(/PART: Palace/g)!.length, 3);
});

test('partsForLink: scenes by part; the owner id and kind win; moved parts are left out', () => {
  const series = seriesWith(SCRIPT);
  const episode = { ...series.seasons[0].episodes[0], parts: [{ id: 'mine', title: 'palace', kind: 'storyline' as const, color: 'red' }] };
  const link = partsForLink(series, episode);
  assert.deepEqual(link.map((part) => [part.id, part.kind, part.scenes]), [[partId('Shop'), 'storyline', [1, 2, 4]], ['mine', 'storyline', [3]]]);
  assert.deepEqual(partsForLink(series, { ...episode, script: '=== PART: A -> Episode 2 ===\nx' }), []);
});

test('syncParts adds new markers, drops removed ones and keeps the owner colour', () => {
  const base = newEpisode({ script: '=== PART: A ===\nx\n=== PART: B ===\ny', parts: [{ id: 'a1', title: 'A', kind: 'chapter', color: 'blue' }, { id: 'old', title: 'Gone', kind: 'chapter' }] });
  const next = syncParts(base);
  assert.deepEqual(next.parts!.map((part) => [part.id, part.title, part.color]), [['a1', 'A', 'blue'], [partId('B'), 'B', undefined]]);
  assert.equal(syncParts(newEpisode({ script: 'plain' })).parts, undefined);
});

test('split a part into a new episode, then join it back: the text is exactly the same (also with CRLF)', () => {
  for (const eol of ['\n', '\r\n']) {
    const script = SCRIPT.replace(/\n/g, eol).replace('Palace ===', `Palace ===${eol}`) + eol + eol;
    const series = seriesWith(script);
    const before = series.seasons[0].episodes[0];
    const split = splitPartToEpisode(series, 'e1', partId('Palace'));
    assert.ok(split.ok, split.error);
    const [first, made, other] = split.series.seasons[0].episodes;
    assert.equal(first.id, 'e1');
    assert.equal(other.id, 'e2', 'the new episode comes right after the first');
    assert.match(first.script, /=== PART: Palace -> Episode 2 ===/);
    assert.ok(!first.script.includes('The king waits'));
    assert.ok(made.script.startsWith('=== PART: Palace ==='));
    assert.ok(made.script.includes('The king waits'));
    assert.deepEqual(made.partOf, { episodeId: 'e1', partId: partId('Palace') });
    assert.deepEqual(made.looks, before.looks);
    assert.equal(first.parts![0].splitInto, made.id);
    assert.equal(first.sends.length, 0);
    assert.equal(before.script, script, 'the old series object was not changed');
    const joined = joinPartBack(split.series, made.id);
    assert.ok(joined.ok, joined.error);
    assert.equal(joined.series.seasons[0].episodes.length, 2);
    assert.equal(joined.series.seasons[0].episodes[0].script, script);
    assert.equal(joined.series.seasons[0].episodes[0].parts![0].splitInto, undefined);
  }
});

test('split gives clear errors: unknown part, storyline in two pieces, already moved', () => {
  const series = seriesWith(SCRIPT);
  assert.match(splitPartToEpisode(series, 'e1', 'nope').error!, /not in the script/);
  assert.match(splitPartToEpisode(series, 'e1', partId('Shop')).error!, /more than one piece/);
  assert.match(splitPartToEpisode(series, 'zz', 'x').error!, /not in the series/);
  const split = splitPartToEpisode(series, 'e1', partId('Palace'));
  assert.match(splitPartToEpisode(split.series, 'e1', partId('Palace')).error!, /already moved/);
});

test('join back is refused once either episode has a send; and when the marker is gone', () => {
  const split = splitPartToEpisode(seriesWith(SCRIPT), 'e1', partId('Palace'));
  const sent = { at: 'x', stage: 'draft' as const, projectPath: 'p', projectName: 'n', fingerprint: 'f' };
  const madeId = split.episodeId!;
  const withSend = (id: string) => ({ ...split.series, seasons: split.series.seasons.map((season) => ({ ...season, episodes: season.episodes.map((episode) => (episode.id === id ? { ...episode, sends: [sent] } : episode)) })) });
  assert.match(joinPartBack(withSend('e1'), madeId).error!, /already sent/);
  assert.match(joinPartBack(withSend(madeId), madeId).error!, /already sent/);
  const noStub = { ...split.series, seasons: split.series.seasons.map((season) => ({ ...season, episodes: season.episodes.map((episode) => (episode.id === 'e1' ? { ...episode, script: 'changed' } : episode)) })) };
  assert.match(joinPartBack(noStub, madeId).error!, /marker/);
  assert.match(joinPartBack(split.series, 'e2').error!, /not made from a part/);
});

test('a break moved by paragraphs never cuts a marker line', () => {
  const season = newSeason(1, [
    newEpisode({ id: 'a', source: 'one\n\n=== PART: X ===\nbody\n\nthree', script: '' }),
    newEpisode({ id: 'b', source: 'four\n\nfive', script: '' }),
  ]);
  const series = newSeries('T', { seasons: [season] });
  const moved = moveBreak(series, season.id, 0, 2);
  assert.ok(moved.moved);
  for (const episode of moved.series.seasons[0].episodes) for (const line of episode.source.split('\n')) assert.ok(!/PART/.test(line) || /^=== PART: X ===$/.test(line));
});

// ---- the Auteur finding ------------------------------------------------------------------------------------------------------

const BLUEPRINT = ['[INTENT]', 'Meera hides the necklace.', '', '[EXECUTION]', 'S1 [CAM 01] Meera counts money.', '[[part: Shop]]', 'S2 [CAM 01] Meera opens the door.', '-> a beat', '[[part: Palace]]', 'S3 [CAM 02] The king waits.'].join('\n');

test('FINDING: `[[part: x]]` inside [EXECUTION] passes the real linter without an error, but becomes a macro-state of its own', () => {
  const parsed = parseAuteurScript(BLUEPRINT);
  const issues = lintAuteurScript(parsed, BLUEPRINT);
  assert.deepEqual(issues.filter((issue) => issue.severity === 'error'), [], 'no lint error');
  // The marker is read as a state: five states for three beats. It shifts the numbering and makes two CAM 01 states non-adjacent.
  assert.equal(parsed.executionStates.length, 5);
  assert.ok(issues.some((issue) => issue.ruleId === 'camera-slot-reused'));
  const clean = stripAuteurMarkers(BLUEPRINT).text;
  const cleanParsed = parseAuteurScript(clean);
  assert.equal(cleanParsed.executionStates.length, 3);
  assert.equal(lintAuteurScript(cleanParsed, clean).some((issue) => issue.ruleId === 'camera-slot-reused'), false);
});

test('fallback: strip the markers from the blueprint and attach them again by beat position', () => {
  const { text, anchors } = stripAuteurMarkers(BLUEPRINT);
  assert.deepEqual(anchors, [{ title: 'Shop', beforeState: 1 }, { title: 'Palace', beforeState: 2 }]);
  assert.ok(!text.includes('[[part'));
  assert.equal(attachAuteurMarkers(text, anchors), BLUEPRINT);
  assert.equal(attachAuteurMarkers('[EXECUTION]\nS1 a', [{ title: 'End', beforeState: 5 }]), '[EXECUTION]\nS1 a\n[[part: End]]\n');
});

test('toAuteurMarker and fromAuteurMarker are inverses; quoted text is left alone', () => {
  const plain = SCRIPT.replace(/\n/g, '\r\n');
  const auteur = toAuteurMarker(plain);
  assert.ok(!auteur.includes('=== PART'));
  assert.match(auteur, /\[\[part: Shop\]\]\r\n/);
  assert.equal(fromAuteurMarker(auteur), plain);
  const quoted = 'MEERA: "say\n=== PART: Z ===\nplease"';
  assert.equal(toAuteurMarker(quoted), quoted);
  assert.equal(toAuteurMarker('=== PART: A -> Episode 2 ==='), '[[part: A -> Episode 2]]');
});
