// Audit WP-35: saving must not lose files.
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { writeProjectJsonAtomic } = require('./project-file-recovery');
const { shutdownJsonWorker } = require('./json-worker-pool');
const { unsafeToTrashReason, foreignEntries } = require('./trash-guard');
const { createSecretStore } = require('./secret-store');
const { createStore } = require('./voice-history');
const { readKits, writeKits, pruneFiles } = require('./brand-kits');

// The save uses a worker thread, which would keep the test running.
after(() => shutdownJsonWorker());
const folder = () => fs.mkdtempSync(path.join(os.tmpdir(), 'wp35-'));

test('saves of one folder that overlap leave a project and a backup (F-0439)', async () => {
  const dir = folder();
  for (let run = 0; run < 10; run += 1) {
    await Promise.all([writeProjectJsonAtomic(dir, { run, a: 1 }), writeProjectJsonAtomic(dir, { run, a: 2 })]);
    assert.ok(fs.existsSync(path.join(dir, 'project.json')));
    assert.ok(fs.existsSync(path.join(dir, 'project.backup.json')));
  }
});

test('a known folder is not a project to delete, and other files are named (F-0440)', () => {
  const documents = path.join(os.tmpdir(), 'Documents');
  assert.match(unsafeToTrashReason(documents, [{ path: documents, label: 'your documents folder' }]), /documents/);
  assert.deepEqual(foreignEntries(['media', 'project.json', 'project.backup.json', 'holiday.jpg'], ['media/images']), ['holiday.jpg']);
});

test('a damaged key file is copied aside, not written over (F-0464)', () => {
  const file = path.join(folder(), 'secrets.json');
  const store = createSecretStore({ filePath: file, safeStorage: { isEncryptionAvailable: () => true, encryptString: (v) => Buffer.from(v), decryptString: (b) => b.toString() } });
  store.set('a', 'one');
  fs.writeFileSync(file, '{"version":1,"ent');
  store.set('b', 'two');
  assert.equal(fs.readdirSync(path.dirname(file)).filter((name) => name.includes('.bad-')).length, 1);
});

test('voice clips survive a damaged list, also on the second look (F-0498)', () => {
  const dir = folder();
  fs.writeFileSync(path.join(dir, 'old.mp3'), 'x');
  const past = new Date(Date.now() - 7200000);
  fs.utimesSync(path.join(dir, 'old.mp3'), past, past);
  fs.writeFileSync(path.join(dir, 'index.json'), '{"ver');
  createStore(dir).list();
  createStore(dir).list();
  assert.ok(fs.existsSync(path.join(dir, 'old.mp3')));
});

test('a damaged brand kit list costs no logos (F-0132)', () => {
  const root = folder();
  fs.mkdirSync(path.join(root, 'kit-old'));
  fs.writeFileSync(path.join(root, 'kits.json'), '{"ki');
  assert.deepEqual(readKits(root), []);
  const kits = writeKits(root, []);
  assert.equal(pruneFiles(root, kits), 0);
  assert.ok(fs.existsSync(path.join(root, 'kit-old')));
});

test('a rename that fails leaves the saved project as it was (F-0439)', async () => {
  const fs = require('node:fs/promises');
  const path = require('node:path');
  const { writeProjectJsonAtomic } = require('./project-file-recovery');
  const folder = await fs.mkdtemp(path.join(require('node:os').tmpdir(), 'rename-fails-'));
  await writeProjectJsonAtomic(folder, { name: 'first' });
  const real = fs.rename;
  fs.rename = async (from, to) => {
    if (String(to).endsWith('project.json')) throw new Error('interrupted');
    return real(from, to);
  };
  try { await assert.rejects(writeProjectJsonAtomic(folder, { name: 'second' })); } finally { fs.rename = real; }
  assert.equal(JSON.parse(await fs.readFile(path.join(folder, 'project.json'), 'utf8')).name, 'first');
  await fs.rm(folder, { recursive: true, force: true, maxRetries: 5 }); // Windows can hold a file for a moment
});
