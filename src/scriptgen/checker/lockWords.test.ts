// A character's consistencyLocks are repeated word for word in every shot prompt (40 words at most), so long locks are warned about when the
// limit is on (the wizard's checker turns it on; the frozen Python comparison does not) (GEN-061).
import test from 'node:test';
import assert from 'node:assert/strict';
import { bibleOf, withBible } from '../bible.ts';
import { cartoonContext, cartoonRun } from '../cartoonFixture.ts';
import { packageOf } from '../shots.ts';
import { checkProject } from './index.ts';

const LONG = 'soft grey-green round body; two big round lamp eyes; little tread feet; tiny watering-can arm; a dented copper antenna; one blue painted stripe';

test('a lock list over the limit gets a warning, and none when the limit is off or the list is short', () => {
  const run = cartoonRun();
  const bible = bibleOf(run);
  bible.characters[1].fields.consistencyLocks = LONG;
  const files = packageOf(withBible(run, bible));
  const on = checkProject(files, { ...cartoonContext(), lockWordLimit: 14 }).warnings.filter((w) => w.includes('consistencyLocks has') && w.includes('words'));
  assert.equal(on.length, 1);
  assert.match(on[0], /CH-PIP consistencyLocks has 2\d words; keep it to 14 or fewer/);
  assert.equal(checkProject(files, { ...cartoonContext(), lockWordLimit: undefined }).warnings.filter((w) => w.includes('consistencyLocks has') && w.includes('words')).length, 0, 'off: no warning');
  assert.equal(checkProject(packageOf(cartoonRun()), { ...cartoonContext(), lockWordLimit: 14 }).warnings.filter((w) => w.includes('consistencyLocks has') && w.includes('words')).length, 0, 'the cartoon locks are short enough');
});
