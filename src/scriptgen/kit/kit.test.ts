// The generator kit (the master documents, the generated id tables, the folder files, the skill file and the Claude skill zip) is complete and
// consistent, and the Library's niches and structures survive being written as Markdown and read back (GEN-060).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseNicheFile, parseStructureFile } from '../importers.ts';
import { FIELD_GUIDES } from '../fieldGuide.ts';
import { NICHE_SECTIONS, type Niche, type Structure, type VisualStyle } from '../types.ts';
import { CAMERA_MOVEMENT_PRESETS } from '../../data/shotPresetIds.ts';
import { claudeSkillFiles, claudeSkillZip, KIT_DOCS, kitFiles, nicheToMarkdown, skillFileText, structureToMarkdown, type KitDocs, type KitLibrary } from './kit.ts';
import { presetIdsMarkdown } from './presetIds.ts';
import { unzipStored } from './zip.ts';

const docsDir = fileURLToPath(new URL('./docs', import.meta.url));
const readDocs = (): KitDocs => {
  const out: KitDocs = {};
  const walk = (dir: string, prefix: string) => { for (const name of readdirSync(dir)) { const path = join(dir, name); if (statSync(path).isDirectory()) walk(path, `${prefix}${name}/`); else out[`${prefix}${name}`] = readFileSync(path, 'utf8'); } };
  walk(docsDir, '');
  return out;
};
const docs = readDocs();
const stamp = { origin: 'import' as const, edited: false, createdAt: '', updatedAt: '' };
const niche: Niche = { ...stamp, id: 'Cartoon', name: 'Cartoon', defaultStructureId: 'Story_Arc', sections: {
  useWhen: ['An original animated story for children.'], must: ['Keep it kind.', 'Keep each design the same.'], never: ['Never cruel.'], research: ['Source the real things it touches.'], bible: ['Full sheet for every character.'],
  scriptAndShots: ['Default structure: `Story_Arc`.', 'Short lines.'], disclaimers: [], stopAndAsk: ['A scare beyond the brief.'], checklist: ['Locks repeated in every shot.'] } };
const structure: Structure = { ...stamp, id: 'Story_Arc', name: 'Story arc', description: 'A story told in order.', alsoSuggestedFor: [], beats: [
  { name: 'Hook', shareMin: 4, shareMax: 5, chapters: '1', card: 'none', mustDo: 'The question.' }, { name: 'Rising story', shareMin: 28, shareMax: 31, chapters: '1+', card: 'banner', mustDo: 'The main account.' },
  { name: 'Close', shareMin: 5, shareMax: 5, chapters: '1', card: 'end', mustDo: 'Summary and call.' }] };
const style: VisualStyle = { ...stamp, id: 'toy-3d', name: '3D toy', group: 'Cartoon', summary: 's', line: 'soft rounded 3D, glossy', avoid: 'realistic skin', details: {}, suitsNiches: ['Cartoon'], watchOut: '' };
const library: KitLibrary = { niches: [niche], structures: [structure], styles: [style] };
const meta = { appVersion: '9.9.9', generatedOn: '2026-12-20' };

test('every master document of the kit exists and is not empty', () => {
  for (const doc of KIT_DOCS) assert.ok((docs[doc.path] ?? '').trim().length > 100, `${doc.path} is missing or empty`);
});

test('a niche and a structure written as Markdown are read back as the same niche and structure', () => {
  const nicheBack = parseNicheFile('Cartoon.md', nicheToMarkdown(niche));
  assert.ok(nicheBack);
  for (const info of NICHE_SECTIONS) assert.deepEqual(nicheBack!.sections[info.key], niche.sections[info.key], info.key);
  assert.equal(nicheBack!.defaultStructureId, 'Story_Arc');
  const structureBack = parseStructureFile('Story_Arc.md', structureToMarkdown(structure));
  assert.ok(structureBack);
  assert.deepEqual(structureBack!.beats, structure.beats);
  assert.equal(structureBack!.name, 'Story arc');
});

test('the id tables are made from the app and hold every camera movement id', () => {
  const text = presetIdsMarkdown();
  for (const preset of CAMERA_MOVEMENT_PRESETS) assert.ok(text.includes(`\`${preset.id}\``), preset.id);
  assert.ok(!text.includes('undefined'));
});

test('the folder files, the skill file and the Claude skill hold the same parts and the zip reads back', () => {
  const files = kitFiles(docs, library, meta);
  const paths = files.map((file) => file.path);
  assert.equal(new Set(paths).size, paths.length, 'no file twice');
  for (const path of ['CLAUDE.md', 'PRESET_IDS.md', 'Niches/Cartoon.md', 'Structures/Story_Arc.md', 'Structures/README.md', 'Visual_Styles/STYLE_LIST.md', 'KIT_VERSION.md', 'workflow/4_Script_and_Shots.md']) assert.ok(paths.includes(path), path);
  const skill = skillFileText(docs, library, meta);
  for (const doc of KIT_DOCS) assert.ok(skill.includes(doc.title), `the skill file has ${doc.title}`);
  assert.ok(skill.includes('Niche rules') && skill.includes('Preset ids') && skill.includes('9.9.9'));
  assert.ok(skill.includes('## Use this file when') && skill.includes('An original animated story'));
  const only = skillFileText(docs, { ...library, niches: [niche, { ...niche, id: 'Pets', name: 'Pets' }] }, meta, { nicheIds: ['Cartoon'] });
  assert.ok(!only.includes('Niche notes — Pets'), 'only the chosen niches');
  const zip = unzipStored(claudeSkillZip(docs, library, meta));
  const wanted = claudeSkillFiles(docs, library, meta);
  assert.deepEqual(zip.map((entry) => entry.path), wanted.map((file) => file.path));
  assert.ok(zip.every((entry) => entry.crcOk), 'every CRC matches');
  assert.equal(zip[0].path, 'production-bible-script-generator/SKILL.md');
  assert.match(zip[0].text, /^---\nname: production-bible-script-generator\n/);
  assert.equal(zip.find((entry) => entry.path.endsWith('niches/Cartoon.md'))?.text, nicheToMarkdown(niche));
});

test('the master reference names every field the field guide says the generator writes', () => {
  const reference = [docs['PRODUCTION_BIBLE_REFERENCE.md'], docs['PRODUCTION_BIBLE_WORKBOOK.md'], docs['workflow/4_Script_and_Shots.md'], docs['workflow/1_Brief.md'], docs['workflow/3_Bible.md'], docs['workflow/6_Extras.md'], docs['Extras/YouTube_Metadata.md']].join(' ');
  // Where the documents word a field differently from the app's name (the line a model writes, not the saved key).
  const DOC_NAMES: Record<string, string> = {
    'shot.musicCue': 'Music cue', 'shot.sfxCue': 'SFX / ambience', 'shot.textCardMode': 'CARD:', 'reference.consistencyLockStates': 'lockStates', 'storyBible.researchSources': 'Research sources',
    'storyBible.musicMix': 'musicVolume', 'storyBible.publishDetails': 'YouTube', 'storyBible.extraDocuments': 'Extras', 'storyBible.directorPersonas': 'personas', 'storyBible.directorPersonaPresets': 'persona preset', 'world.customLooks': 'Custom looks',
  };
  const missing: string[] = [];
  for (const [table, guide] of Object.entries(FIELD_GUIDES)) {
    for (const [field, entry] of Object.entries(guide as Record<string, { how: string; as?: string }>)) {
      if (entry.how !== 'written') continue;
      const alias = DOC_NAMES[`${table}.${field}`];
      if (!reference.includes(field) && !(entry.as && reference.includes(entry.as)) && !(alias && reference.includes(alias))) missing.push(`${table}.${field}`);
    }
  }
  assert.deepEqual(missing, [], 'the master documents (src/scriptgen/kit/docs) must describe every written field');
});
