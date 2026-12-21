// The Script Format kit: the app writes one clean folder (by default F:\ai-video-production-editor-Script-Format) that holds everything a person, an agent or a
// chat tool needs to write projects the app imports: the rules and the five-step workflow, the Library (niches, structures, styles, presets, extras), finished
// example films, a checklist for every step, a ready-to-run checker, and the skill file and Claude skill. The app is the master: every file is made here from the
// app's own documents, data and code, so the kit follows the app when it changes. The old generator folder stays as it is.
// Plain code (no browser), so it runs under node's test runner.

import type { CheckContext } from '../checker/core.ts';
import { claudeSkillZip, kitFiles, skillFileText, type KitDocs, type KitFile, type KitLibrary, type KitMeta } from './kit.ts';
import { crc32 } from './zip.ts';

export const FORMAT_KIT_FOLDER = 'ai-video-production-editor-Script-Format';

const nl = String.fromCharCode(10);
const hex = (value: number): string => value.toString(16).padStart(8, '0');
const bytes = (file: KitFile): Uint8Array => new TextEncoder().encode(file.text);
/** The checksum of one file as it is written (a base64 file is checksummed by its text). */
export const fileCrc = (file: KitFile): string => hex(crc32(bytes(file)));

const AGENTS = [
  '# AGENTS.md', '',
  'This folder is the Script Format kit of the AI Video Production Editor. Everything an agent needs to work here is in `CLAUDE.md`: read it first, then the step file in `workflow/` for the step you are doing.', '',
  '- Projects go in `Projects/`, one folder for each film.',
  '- Check a project with `node tools/check.mjs Projects/<project folder>` before you call it done.',
  '- Do not edit the files of this kit: the app writes them. Write your projects in `Projects/` only.', '',
].join(nl);

const CHECK_BAT = ['@echo off', 'node "%~dp0check.mjs" %*', ''].join('\r\n');
const CHECK_SH = ['#!/bin/sh', 'node "$(dirname "$0")/check.mjs" "$@"', ''].join(nl);

const README = (meta: KitMeta, counts: { niches: number; structures: number; styles: number; extras: number; examples: number }): string => [
  '# Script Format kit', '',
  `Made by the AI Video Production Editor, version ${meta.appVersion}, on ${meta.generatedOn}.`, '',
  'This folder teaches any agent or chat tool to turn a topic into a project that loads into the editor: a brief, research, a production bible, a script and shot blocks, in the exact fields the app reads. It is written by the app, so it always matches the app. Do not edit it by hand: write it again from the app (Script Generator, Library, Generator kit) and it is replaced. The old generator folder is not used or changed.', '',
  '## Three ways to use it', '',
  '1. **An agent with folder access (Claude Code, Codex, Gemini CLI).** Open this folder in the agent. It reads `CLAUDE.md` (also `AGENTS.md`) and works through `workflow/`. Projects land in `Projects/`.',
  '2. **A chat tool (ChatGPT, Gemini, Claude).** Give it `skill/production-bible-script-generator-skill.md`. It holds everything in one file and writes each project file as a code block for you to save.',
  '3. **A Claude skill.** Upload `skill/production-bible-script-generator.zip` as a skill in your Claude account.', '',
  '## What is in the folder', '',
  '| Folder or file | What it holds |', '|---|---|',
  '| `CLAUDE.md`, `AGENTS.md` | The rules for the agent. Read first. |',
  '| `workflow/` | The five steps (brief, research, bible, script and shots, check) and the optional extras step. |',
  `| \`Niches/\` | ${counts.niches} niches: the rules for each kind of film. |`,
  `| \`Structures/\` | ${counts.structures} structures: the beats and the share of running time of each. |`,
  `| \`Visual_Styles/\` | ${counts.styles} looks with their look lines. |`,
  `| \`Extras/\` | ${counts.extras} extras: YouTube, social posts, a blog article, a newsletter and more, each with its platform limits. |`,
  `| \`Examples/\` | ${counts.examples} finished example projects that pass the checker. |`,
  '| `Checklists/` | A checklist for each step. |',
  '| `tools/` | `check.mjs`, the app\'s own project check (needs Node 18 or later), and `library.json` it reads. |',
  '| `skill/` | The one-file skill for chat tools and the Claude skill zip. |',
  '| `Projects/` | Where new projects are saved. |',
  '| `PRODUCTION_BIBLE_*.md`, `PRESET_IDS.md`, `PUSH_RULES.md`, `QA_LESSONS.md` | The field reference, the blank form, a worked bible, the preset ids, how a finished project is loaded, and lessons from earlier checks. |',
  '| `KIT_VERSION.md` | The app version and a checksum for every file, so the app can tell what changed. |', '',
  '## Check a project', '',
  '```', 'node tools/check.mjs Projects/01_My_Film', '```', '',
  'It prints every error and warning the app would. An error means the app refuses the import. See `tools/README.md`.', '',
].join(nl);

const buildFiles = (docs: KitDocs, library: KitLibrary, context: CheckContext, meta: KitMeta, fingerprint: string): KitFile[] => {
  // The base files are the generator folder's layout; its own KIT_VERSION.md is replaced by one that lists every file below.
  const base = kitFiles(docs, library, meta).filter((file) => file.path !== 'KIT_VERSION.md');
  const files: KitFile[] = [...base];
  const examples = Object.keys(docs).filter((path) => path.startsWith('Examples/')).sort();
  for (const path of examples) files.push({ path, text: docs[path] });
  const exampleCount = new Set(examples.map((path) => path.split('/')[1]).filter((name) => name && !name.endsWith('.md'))).size;
  if (docs['Checklists/STEP_CHECKLISTS.md']) files.push({ path: 'Checklists/STEP_CHECKLISTS.md', text: docs['Checklists/STEP_CHECKLISTS.md'] });
  if (docs['Projects/README.md']) files.push({ path: 'Projects/README.md', text: docs['Projects/README.md'] });
  files.push({ path: 'AGENTS.md', text: AGENTS });
  files.push({ path: 'tools/check.mjs', text: docs['tools/check.mjs'] ?? '' });
  files.push({ path: 'tools/library.json', text: JSON.stringify(context, null, 2) + nl });
  files.push({ path: 'tools/README.md', text: docs['tools/README.md'] ?? '' });
  files.push({ path: 'tools/check.bat', text: CHECK_BAT });
  files.push({ path: 'tools/check.sh', text: CHECK_SH });
  files.push({ path: 'skill/production-bible-script-generator-skill.md', text: skillFileText(docs, library, meta) });
  const zip = claudeSkillZip(docs, library, meta);
  files.push({ path: 'skill/production-bible-script-generator.zip', text: btoaBytes(zip), encoding: 'base64' });
  const kept = files.filter((file) => file.text !== '');
  const counts = { niches: library.niches.length, structures: library.structures.length, styles: library.styles.length, extras: kept.filter((file) => file.path.startsWith('Extras/')).length, examples: exampleCount };
  kept.unshift({ path: 'README.md', text: README(meta, counts) });
  kept.push(versionFile(kept, meta, fingerprint));
  return kept;
};

const FIXED_DATE = 'fingerprint';

/**
 * A checksum of what the kit says, not of when it was made: the files are built with a fixed date, so the same app and the same Library give the same
 * fingerprint on any day. The app compares it with the one it saved to know that the kit is out of date.
 */
export const kitFingerprint = (docs: KitDocs, library: KitLibrary, context: CheckContext, appVersion: string): string =>
  kitHash(buildFiles(docs, library, context, { appVersion, generatedOn: FIXED_DATE }, ''));

/** The files that make up the whole kit, in the order they are listed in KIT_VERSION.md. */
export const formatKitFiles = (docs: KitDocs, library: KitLibrary, context: CheckContext, meta: KitMeta): KitFile[] =>
  buildFiles(docs, library, context, meta, kitFingerprint(docs, library, context, meta.appVersion));

const btoaBytes = (data: Uint8Array): string => {
  let binary = '';
  for (let i = 0; i < data.length; i += 0x8000) binary += String.fromCharCode(...data.subarray(i, i + 0x8000));
  return btoa(binary);
};

/** The checksum of a list of files (the paths and their checksums). */
export const kitHash = (files: KitFile[]): string => hex(crc32(new TextEncoder().encode(files.filter((file) => file.path !== 'KIT_VERSION.md').map((file) => `${file.path}:${fileCrc(file)}`).join(nl))));

const versionFile = (files: KitFile[], meta: KitMeta, fingerprint: string): KitFile => ({
  path: 'KIT_VERSION.md',
  text: ['# Script Format kit', '', `Made by the app, version ${meta.appVersion}, on ${meta.generatedOn}.`, `Kit fingerprint: ${fingerprint}`, '',
    'These files are generated. Change the app or its Library, then write the kit again; do not edit them here. A file you edit is kept as you left it and the app tells you so.', '',
    '| File | Checksum |', '|---|---|', ...files.map((file) => `| ${file.path} | ${fileCrc(file)} |`), ''].join(nl),
});

// ---- writing it into the folder ------------------------------------------------------------------------------------------------

export type WrittenRecord = { appVersion: string; hash: string; at: string; files: Record<string, string> };

export type WritePlan = {
  /** Files to write: new, or changed in the app and not edited on disk. */
  write: KitFile[];
  /** Files the owner edited on disk since the kit wrote them: kept as they are. */
  kept: string[];
  /** Files already as the app would write them. */
  same: number;
};

/**
 * Decides what to write. `onDisk` holds the checksum of every kit file that exists in the folder (absent files are not listed); `recorded` holds the
 * checksums of what the app wrote last time. A file that differs from what the app wrote last time was edited by hand and is kept.
 */
export const planKitWrite = (files: KitFile[], recorded: Record<string, string> | null, onDisk: Record<string, string>): WritePlan => {
  const plan: WritePlan = { write: [], kept: [], same: 0 };
  for (const file of files) {
    const crc = fileCrc(file);
    const disk = onDisk[file.path];
    if (disk === undefined) { plan.write.push(file); continue; }
    if (disk === crc) { plan.same += 1; continue; }
    const before = recorded?.[file.path];
    if (before !== undefined && disk !== before) { plan.kept.push(file.path); continue; }
    plan.write.push(file);
  }
  return plan;
};

export const writtenRecordOf = (files: KitFile[], meta: KitMeta, fingerprint: string, keptPaths: string[], previous: WrittenRecord | null, onDisk: Record<string, string>): WrittenRecord => ({
  appVersion: meta.appVersion,
  hash: fingerprint,
  at: new Date().toISOString(),
  // A kept (hand-edited) file keeps its old record, so it stays "edited" and is never overwritten later by accident.
  files: Object.fromEntries(files.map((file) => [file.path, keptPaths.includes(file.path) ? (previous?.files[file.path] ?? onDisk[file.path] ?? fileCrc(file)) : fileCrc(file)])),
});

/** True when the saved kit is older than what the app would write now (a new app version, or a change to the Library). */
export const kitIsStale = (record: WrittenRecord | null | undefined, fingerprint: string): boolean => !record || record.hash !== fingerprint;
