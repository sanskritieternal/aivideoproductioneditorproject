// The Script Format kit: the folder the app writes for agents and chat tools. It is complete, it follows the app, its bundled checker is current and
// passes the shipped examples, and the writer keeps what the owner edited.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { contextFromLibrary } from '../checker/index.ts';
import { DEFAULT_FRAME_RULES } from '../types.ts';
import seedJson from '../seed/librarySeed.json' with { type: 'json' };
import { SOCIAL_EXTRAS } from '../socialExtras.ts';
import { extraToMarkdown, kitExtras, type KitDocs, type KitFile, type KitLibrary } from './kit.ts';
import { FORMAT_KIT_FOLDER, fileCrc, formatKitFiles, kitFingerprint, kitIsStale, planKitWrite, writtenRecordOf } from './scriptFormatKit.ts';
import { unzipStored } from './zip.ts';

const here = dirname(fileURLToPath(import.meta.url));
const docsDir = join(here, 'docs');
const readDocs = (): KitDocs => {
  const out: KitDocs = {};
  const walk = (dir: string, prefix: string) => { for (const name of readdirSync(dir)) { const path = join(dir, name); if (statSync(path).isDirectory()) walk(path, `${prefix}${name}/`); else out[`${prefix}${name}`] = readFileSync(path, 'utf8'); } };
  walk(docsDir, '');
  return out;
};
const docs = readDocs();
const seed = seedJson as any;
const library: KitLibrary = { niches: seed.niches, structures: seed.structures, styles: seed.styles, extras: [...seed.extras, ...SOCIAL_EXTRAS] };
const context = contextFromLibrary({ niches: seed.niches, structures: seed.structures, settings: { frameRules: seed.frameRules ?? DEFAULT_FRAME_RULES }, extras: seed.extras });
const meta = { appVersion: '9.9.9', generatedOn: '2026-12-21' };
const files = formatKitFiles(docs, library, context, meta);
const byPath = new Map(files.map((file) => [file.path, file]));

const writeKit = (list: KitFile[]): string => {
  const dir = mkdtempSync(join(tmpdir(), 'script-format-kit-'));
  for (const file of list) { const path = join(dir, file.path); mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, file.encoding === 'base64' ? Buffer.from(file.text, 'base64') : file.text); }
  return dir;
};

test('the kit folder has the layout the README promises, with no file twice and none empty', () => {
  const paths = files.map((file) => file.path);
  assert.equal(new Set(paths).size, paths.length);
  for (const path of ['README.md', 'CLAUDE.md', 'AGENTS.md', 'KIT_VERSION.md', 'PRESET_IDS.md', 'PUSH_RULES.md', 'QA_LESSONS.md', 'workflow/1_Brief.md', 'workflow/5_Check_and_Package.md', 'workflow/6_Extras.md', 'Niches/Cartoon.md', 'Structures/README.md', 'Visual_Styles/STYLE_LIST.md', 'Checklists/STEP_CHECKLISTS.md', 'Projects/README.md', 'Examples/README.md', 'tools/check.mjs', 'tools/library.json', 'tools/README.md', 'tools/check.bat', 'tools/check.sh', 'skill/production-bible-script-generator-skill.md', 'skill/production-bible-script-generator.zip']) assert.ok(byPath.has(path), path);
  for (const file of files) assert.ok(file.text.length > 0, `${file.path} is empty`);
  assert.equal(paths[0], 'README.md');
  assert.equal(paths[paths.length - 1], 'KIT_VERSION.md');
  assert.equal(FORMAT_KIT_FOLDER, 'ai-video-production-editor-Script-Format');
});

test('every niche, structure and extra of the Library is in the kit, and the social extras are there with their limits', () => {
  for (const niche of seed.niches) assert.ok(byPath.has(`Niches/${niche.id}.md`), niche.id);
  for (const structure of seed.structures) assert.ok(byPath.has(`Structures/${structure.id}.md`), structure.id);
  for (const extra of SOCIAL_EXTRAS) {
    const file = byPath.get(`Extras/${extra.id}.md`);
    assert.ok(file, extra.id);
    assert.ok(file!.text.includes(extra.name) && file!.text.includes('## Limits'), extra.id);
    assert.ok(file!.text.includes('Form:') && file!.text.includes('Rules:'), `${extra.id} says how to write each section`);
  }
  // YouTube keeps its master document and is not written twice from the Library
  assert.ok(byPath.has('Extras/YouTube_Metadata.md'));
  assert.ok(!byPath.has('Extras/youtube.md'));
  assert.ok(!kitExtras(library).some((extra) => extra.id === 'youtube'));
  const skill = byPath.get('skill/production-bible-script-generator-skill.md')!.text;
  for (const name of ['TikTok post', 'X (Twitter) post', 'Telegram post']) assert.ok(skill.includes(`Extra: ${name}`), name);
  const readme = byPath.get('README.md')!.text;
  assert.ok(readme.includes(`${seed.niches.length} niches`) && readme.includes('3 finished example projects'));
});

test('an extra is written with its sections, limits and the rules for each section', () => {
  const text = extraToMarkdown(SOCIAL_EXTRAS.find((extra) => extra.id === 'x-post')!);
  assert.ok(text.includes('280 characters'));
  assert.ok(text.includes('### Posts') && text.includes('numbered options'));
  assert.ok(text.includes('### Thread (optional)'));
});

test('the skill zip is base64 and reads back, with the references and the social extras inside', () => {
  const zip = byPath.get('skill/production-bible-script-generator.zip')!;
  assert.equal(zip.encoding, 'base64');
  const entries = unzipStored(new Uint8Array(Buffer.from(zip.text, 'base64')));
  assert.ok(entries.every((entry) => entry.crcOk));
  const paths = entries.map((entry) => entry.path);
  assert.ok(paths.includes('production-bible-script-generator/SKILL.md'));
  assert.ok(paths.includes('production-bible-script-generator/references/extras/tiktok.md'));
});

test('the checker bundle in the kit is the one the code makes now', () => {
  execFileSync(process.execPath, [join(here, '../../../scripts/build-kit-checker.mjs'), '--check'], { stdio: 'pipe' });
});

test('library.json is the checker context of the Library', () => {
  assert.deepEqual(JSON.parse(byPath.get('tools/library.json')!.text), JSON.parse(JSON.stringify(context)));
});

test('the shipped checker, run from the written folder, passes every example and refuses a broken project', () => {
  const dir = writeKit(files);
  try {
    const examples = readdirSync(join(dir, 'Examples')).filter((name) => statSync(join(dir, 'Examples', name)).isDirectory());
    assert.equal(examples.length, 3);
    for (const name of examples) {
      const result = spawnSync(process.execPath, [join(dir, 'tools/check.mjs'), join(dir, 'Examples', name)], { encoding: 'utf8' });
      assert.equal(result.status, 0, `${name}: ${result.stdout}${result.stderr}`);
      assert.match(result.stdout, /0 errors/);
      assert.match(result.stdout, /No errors: the project can be imported/);
    }
    // a project missing its shots file is an error (exit code 1), and a folder that is not there cannot be checked (exit code 2)
    const broken = join(dir, 'Projects/broken');
    mkdirSync(broken, { recursive: true });
    writeFileSync(join(broken, '1_Brief.md'), 'topic: x\n');
    const refused = spawnSync(process.execPath, [join(dir, 'tools/check.mjs'), broken], { encoding: 'utf8' });
    assert.equal(refused.status, 1);
    assert.match(refused.stdout, /ERROR/);
    assert.equal(spawnSync(process.execPath, [join(dir, 'tools/check.mjs'), join(dir, 'nothing-here')], { encoding: 'utf8' }).status, 2);
    assert.equal(spawnSync(process.execPath, [join(dir, 'tools/check.mjs')], { encoding: 'utf8' }).status, 2);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('the fingerprint follows what the kit says, not the day it was made', () => {
  const same = kitFingerprint(docs, library, context, '9.9.9');
  assert.equal(same, kitFingerprint(docs, library, context, '9.9.9'));
  assert.equal(formatKitFiles(docs, library, context, { appVersion: '9.9.9', generatedOn: '2030-01-01' }).find((file) => file.path === 'KIT_VERSION.md')!.text.includes(`Kit fingerprint: ${same}`), true);
  assert.notEqual(same, kitFingerprint(docs, library, context, '9.9.10'), 'a new app version changes it');
  assert.notEqual(same, kitFingerprint(docs, { ...library, niches: library.niches.slice(1) }, context, '9.9.9'), 'a change to the Library changes it');
  assert.notEqual(same, kitFingerprint({ ...docs, 'RULES.md': `${docs['RULES.md']}\nA new rule.` }, library, context, '9.9.9'), 'a change to a rule changes it');
  const record = { appVersion: '9.9.9', hash: same, at: '', files: {} };
  assert.equal(kitIsStale(record, same), false);
  assert.equal(kitIsStale(record, 'other'), true);
  assert.equal(kitIsStale(null, same), true);
});

test('writing: new and changed files are written, hand edits are kept, nothing is rewritten for nothing', () => {
  const first = files.slice(0, 4);
  const crcs = Object.fromEntries(first.map((file) => [file.path, fileCrc(file)]));
  // an empty folder: everything is written
  assert.deepEqual(planKitWrite(first, null, {}), { write: first, kept: [], same: 0 });
  // a folder that is already current: nothing is written
  assert.deepEqual(planKitWrite(first, crcs, crcs), { write: [], kept: [], same: 4 });
  // the app changed one file since the last write, the owner did not touch it: it is written
  const changed = { ...first[1], text: `${first[1].text}\nnew line` };
  assert.deepEqual(planKitWrite([first[0], changed], crcs, crcs).write.map((file) => file.path), [first[1].path]);
  // the owner edited a file on disk and the app also changed it: the edit is kept
  const edited = { ...crcs, [first[1].path]: 'deadbeef' };
  const plan = planKitWrite([first[0], changed], crcs, edited);
  assert.deepEqual(plan.kept, [first[1].path]);
  assert.deepEqual(plan.write, []);
  // the owner edited a file and the app did not change it: it is not touched and is still reported as kept
  assert.deepEqual(planKitWrite(first, crcs, edited).kept, [first[1].path]);
  // a file the app never wrote that is already there with other text is replaced (no record of an edit)
  assert.deepEqual(planKitWrite([first[0]], null, { [first[0].path]: 'deadbeef' }).write.length, 1);
  const record = writtenRecordOf([first[0], changed], meta, 'FP', plan.kept, { appVersion: '1', hash: 'old', at: '', files: crcs }, edited);
  assert.equal(record.files[first[1].path], crcs[first[1].path], 'a kept file keeps its old record, so it stays an edit');
  assert.equal(record.files[first[0].path], crcs[first[0].path]);
  assert.equal(record.hash, 'FP');
});

test('the master documents name the kit checker, never the old Python one', () => {
  for (const [path, text] of Object.entries(docs)) {
    if (path.startsWith('Examples/') || path === 'tools/check.mjs') continue;
    assert.ok(!/check_project|run_check/.test(text), `${path} still names the old checker`);
  }
  assert.ok(docs['RULES.md'].includes('node tools/check.mjs'));
  assert.ok(docs['workflow/5_Check_and_Package.md'].includes('node tools/check.mjs Projects/<NN_Short_Title>'));
});
