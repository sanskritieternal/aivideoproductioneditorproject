// Every field the generator can write in the bible and the brief has a value in the cartoon fixture, so a new field added to bibleFields.ts or to the
// brief cannot be forgotten: this test fails until the fixture fills it (or the list below says why it stays empty). It checks the written files;
// fieldRoundtrip.test.ts checks that the importer then puts the field on the project.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BASICS_FIELDS, CHARACTER_FIELDS, DNA_FIELDS, FILM_LOOK_FIELDS, LOOK_FIELDS, UNIVERSE_FIELDS } from './bibleFields.ts';
import { BRIEF_FIELDS } from './brief.ts';
import { cartoonRun } from './cartoonFixture.ts';
import { sampleFilms } from './sampleFilms.ts';
import { packageOf } from './shots.ts';

/** Fields the cartoon leaves empty on purpose, each with the reason. Keep it short; it only goes down. */
const EMPTY_ON_PURPOSE: Record<string, string> = {
  'bible.mapLegend': 'only for a film with a map', 'bible.lookStyleIds': 'the ids of custom looks of the world',
  'bible.elevenLabsVoiceId': 'voice ids come from the app (GEN-006)', 'bible.elevenLabsModelId': 'voice ids come from the app (GEN-006)', 'bible.elevenLabsOutputFormat': 'voice ids come from the app (GEN-006)',
  'bible.filmLookSecondary': 'optional second film look', 'bible.filmLookSecondaryShare': 'optional second film look', 'bible.filmLookLayers': 'optional film look layers', 'bible.filmLookLocked': 'optional film look lock', 'bible.filmLookSceneAdapt': 'optional film look per scene',
};

/** The value written for a key in a "key: value" file, or '' when the key has no line or an empty one. */
const valueOf = (text: string, key: string): string => {
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (line.startsWith(key + ':')) { const value = line.slice(key.length + 1).trim(); if (value) return value; }
  }
  return '';
};

test('every bible and brief field has a value in the cartoon, commercial or documentary files, or is listed as empty on purpose', () => {
  const films = [packageOf(cartoonRun()), ...sampleFilms().map((film) => packageOf(film.run))];
  const missing: string[] = [];
  const stale: string[] = [];
  const check = (where: 'brief' | 'bible', keys: string[]) => {
    for (const key of keys) {
      const has = films.some((files) => valueOf(files[where], key) !== '');
      const reason = EMPTY_ON_PURPOSE[`${where}.${key}`];
      if (!has && !reason) missing.push(`${where}.${key} has no value in any sample film (fill it in cartoonFixture.ts or sampleFilms.ts, or say why not in EMPTY_ON_PURPOSE)`);
      if (has && reason) stale.push(`${where}.${key} is listed as empty on purpose but has a value: remove it from the list`);
    }
  };
  check('brief', BRIEF_FIELDS.map((f) => f.key));
  check('bible', [...BASICS_FIELDS, ...UNIVERSE_FIELDS, ...CHARACTER_FIELDS, ...DNA_FIELDS, ...LOOK_FIELDS, ...FILM_LOOK_FIELDS].map((f) => f.key));
  assert.deepEqual([...missing, ...stale], []);
});
