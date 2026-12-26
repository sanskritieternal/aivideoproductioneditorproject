import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blueprintName } from './blueprintName.ts';
import { markerSpots, partText } from './partHelpers.ts';
import { parseParts } from './parts.ts';
import { newEpisode, newSeries } from './series.ts';

test('marker spots list the scene headings and the end', () => {
  const script = 'INT. HALL - DAY\nHi.\n\nEXT. YARD - NIGHT\nBye.';
  const spots = markerSpots(script);
  assert.equal(spots.length, 3);
  assert.equal(spots[0].offset, 0);
  assert.equal(spots[2].offset, script.length);
});

test('part text returns only the body of the part', () => {
  const script = '=== PART: Intro ===\nINT. HALL - DAY\nHi.\n=== PART: Main ===\nEXT. YARD - NIGHT\nBye.\n';
  const episode = newEpisode({ script });
  assert.match(partText(episode, 'part-nope'), /^$/);
  const id = parseParts(script)[0].id;
  assert.match(partText(episode, id), /Hi\./);
  assert.doesNotMatch(partText(episode, id), /Bye/);
});

test('blueprint name uses season and episode numbers', () => {
  const series = newSeries('Dark Road');
  const episode = newEpisode({});
  series.seasons[0].episodes.push(episode);
  const id = episode.id;
  assert.equal(blueprintName(series, id), 'Dark Road S01E01');
});
