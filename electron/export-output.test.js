const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { reserveOutputFile, reserveOutputFolder } = require('./export-output');

test('an export never takes the place of a file that is there (audit F-0031)', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'avpe-export-out-'));
  const wanted = path.join(dir, 'film.mp4');
  fs.writeFileSync(wanted, 'first export');

  const failed = reserveOutputFile(wanted);
  fs.writeFileSync(failed.temp, 'half');
  await failed.discard();
  assert.deepEqual(fs.readdirSync(dir), ['film.mp4']);

  const one = reserveOutputFile(wanted);
  const two = reserveOutputFile(wanted);
  fs.writeFileSync(one.temp, 'second');
  fs.writeFileSync(two.temp, 'third');
  assert.equal(path.basename(await one.publish()), 'film-2.mp4');
  assert.equal(path.basename(await two.publish()), 'film-3.mp4');
  assert.equal(fs.readFileSync(wanted, 'utf8'), 'first export');

  fs.mkdirSync(path.join(dir, 'frames'));
  fs.writeFileSync(path.join(dir, 'frames', 'a.png'), 'x');
  const folder = reserveOutputFolder(path.join(dir, 'frames'));
  assert.equal(path.basename(folder.folder), 'frames-2');
  folder.release();
  fs.rmSync(dir, { recursive: true, force: true });
});
