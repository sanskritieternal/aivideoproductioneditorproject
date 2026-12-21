// The generator kit: the same Script Generator knowledge in three forms, all made here from one master (the app), so they cannot drift apart:
//   1. the app itself (its code and Library),
//   2. the files of the generator folder (the D: folder layout), written to a `generated` subfolder,
//   3. the skill file for ChatGPT, Claude or Gemini (one Markdown file) and the Claude skill (a zip made from the same text).
// The rules and the long reference are the master documents in kit/docs; the id tables, the niches and the structures come from the app's data and
// Library. Plain code (no browser), so it runs under node's test runner.

import { crc32, zipOf } from './zip.ts';
import { presetIdsMarkdown } from './presetIds.ts';
import { NICHE_SECTIONS, type Beat, type ExtraDefinition, type Niche, type Structure, type VisualStyle } from '../types.ts';

/** One file of the kit. `base64` means the text is the file's bytes written as base64 (a zip); the default is UTF-8 text. */
export type KitFile = { path: string; text: string; encoding?: 'utf8' | 'base64' };
/** The master documents by path under kit/docs (for example `RULES.md`, `workflow/1_Brief.md`). */
export type KitDocs = Record<string, string>;
/** What the kit is made from. `extras` are the Library's extras; the built-in YouTube extra has its own master document and is not repeated from here. */
export type KitLibrary = { niches: Niche[]; structures: Structure[]; styles: VisualStyle[]; extras?: ExtraDefinition[] };
export type KitMeta = { appVersion: string; generatedOn: string };

/** The master documents the kit needs, in the order the skill file reads them. */
export const KIT_DOCS: Array<{ path: string; title: string }> = [
  { path: 'RULES.md', title: 'Rules for the agent' },
  { path: 'workflow/1_Brief.md', title: 'Step 1: Brief' },
  { path: 'workflow/2_Research.md', title: 'Step 2: Research' },
  { path: 'workflow/3_Bible.md', title: 'Step 3: Bible' },
  { path: 'workflow/4_Script_and_Shots.md', title: 'Step 4: Script and shots' },
  { path: 'workflow/5_Check_and_Package.md', title: 'Step 5: Check and package' },
  { path: 'workflow/6_Extras.md', title: 'Step 6: Extras (optional)' },
  { path: 'PRODUCTION_BIBLE_REFERENCE.md', title: 'Field reference' },
  { path: 'PRODUCTION_BIBLE_WORKBOOK.md', title: 'Workbook (the blank form)' },
  { path: 'PRODUCTION_BIBLE_EXAMPLE.md', title: 'Worked example' },
  { path: 'PUSH_RULES.md', title: 'How a finished project is loaded into the app' },
  { path: 'QA_LESSONS.md', title: 'Lessons from earlier checks' },
  { path: 'Structures/README.md', title: 'Structures and the frame of every film' },
  { path: 'Extras/YouTube_Metadata.md', title: 'Extra: YouTube metadata' },
  { path: 'Extras/Instagram_caption.md', title: 'Extra: Instagram caption' },
];

const nl = String.fromCharCode(10);
const hex = (value: number): string => value.toString(16).padStart(8, '0');

// ---- niches, structures and styles back to Markdown (the app's Library is the master) -----------------------------------------------

/** The niche as the generator folder writes it. The importer reads this back to the same niche (checked by a test). */
export const nicheToMarkdown = (niche: Niche): string => {
  const out: string[] = [`# Niche notes — ${niche.name}`, ''];
  for (const info of NICHE_SECTIONS) {
    const rules = niche.sections[info.key] ?? [];
    out.push(`## ${info.heading}`);
    if (info.key === 'useWhen') out.push(rules.join(' ')); else out.push(...rules.map((rule) => `- ${rule}`));
    out.push('');
  }
  return out.join(nl);
};

const shareOf = (beat: Beat): string => (beat.shareMin === beat.shareMax ? String(beat.shareMin) : `${beat.shareMin}–${beat.shareMax}`);

/** The structure as the generator folder writes it: the table the checker and the importer read. */
export const structureToMarkdown = (structure: Structure): string => {
  const out: string[] = [`# Structure — ${structure.name}`, '', structure.description, '', `Name in the brief: \`structure: ${structure.id}\``, '', '## Beats', '',
    '| # | Beat | Share of running time (%) | Chapters | Card | What it must do |', '|---|---|---|---|---|---|'];
  structure.beats.forEach((beat, index) => out.push(`| ${index + 1} | ${beat.name} | ${shareOf(beat)} | ${beat.chapters} | ${beat.card} | ${beat.mustDo} |`));
  out.push('');
  return out.join(nl);
};

/** A plain list of the looks (the pictures stay in the app). */
export const stylesToMarkdown = (styles: VisualStyle[]): string => {
  const out: string[] = ['# Visual styles — the look line for the brief, the bible and every shot prompt', '', 'Pick one by its name in the brief (`visualStyle`). The look line is what goes into every picture prompt.', ''];
  const groups = [...new Set(styles.map((style) => style.group))];
  for (const group of groups) {
    out.push(`## ${group}`, '', '| Name | Look line | Keeps out | Suits |', '|---|---|---|---|');
    for (const style of styles.filter((entry) => entry.group === group)) out.push(`| ${style.name} | ${style.line.replace(/\|/g, '/')} | ${(style.avoid || '').replace(/\|/g, '/')} | ${style.suitsNiches.join(', ')} |`);
    out.push('');
  }
  return out.join(nl);
};

const KIND_HELP: Record<string, string> = {
  text: 'one block of text',
  list: 'one item per line, each line starting with "- "',
  options: 'numbered options (1., 2., 3. ...) and a line `picked: <number>` after them',
  choice: 'one answer from the choices',
  chapters: 'the chapter lines, MM:SS Title, worked out from the shots (nothing to write)',
};

/** An extra of the Library as the kit writes it: what it is for, the platform limits, and the sections of its file with the rules for each. */
export const extraToMarkdown = (extra: ExtraDefinition): string => {
  const out: string[] = [`# Extra — ${extra.name}`, '', extra.purpose.trim(), ''];
  if (extra.limits.length) {
    out.push(`## Limits${extra.checkedOn ? ` (checked ${extra.checkedOn})` : ' (as the app has them on record; look at the platform before you post)'}`, '', '| Item | Limit | Source |', '|---|---|---|');
    for (const limit of extra.limits) out.push(`| ${limit.item.replace(/\|/g, '/')} | ${limit.limit.replace(/\|/g, '/')} | ${limit.source.replace(/\|/g, '/')} |`);
    out.push('');
  }
  const form = extra.sections.filter((section) => section.kind);
  if (form.length) {
    out.push('## The file', '', `Write \`Extras/${extra.id}.md\` in this shape: the heading \`# ${extra.name} — <project title>\`, then for each section below a \`## <section name>\` heading and its content in a fenced block.`, '');
    for (const section of form) {
      const limit = section.kind === 'choice' ? `answers: ${(section.choices ?? ['yes', 'no']).join(' | ')}` : section.kind === 'chapters' ? '' : `${section.max ? `at most ${section.max} characters${section.kind === 'text' ? '' : ' each'}` : ''}${section.count ? `${section.max ? '; ' : ''}${section.kind === 'options' ? `${section.count} options` : `up to ${section.count} lines`}` : ''}`;
      out.push(`### ${section.name}${section.optional ? ' (optional)' : ''}`, '', `- Form: ${KIND_HELP[section.kind!] ?? section.kind}${limit ? `; ${limit}` : ''}.`, `- Rules: ${section.rules.trim().replace(/\s+/g, ' ')}`, '');
    }
  } else {
    for (const section of extra.sections) out.push(`## ${section.name}`, '', section.rules.trim(), '');
  }
  if (extra.checkNotes.trim()) out.push('## What the check reads', '', extra.checkNotes.trim(), '');
  return out.join(nl);
};

/** The Library extras that need a file of their own in the kit (YouTube has its master document). */
export const kitExtras = (library: KitLibrary): ExtraDefinition[] => (library.extras ?? []).filter((extra) => extra.id.toLowerCase() !== 'youtube' && extra.sections.length > 0);

// ---- the files ----------------------------------------------------------------------------------------------------------------------

const need = (docs: KitDocs, path: string): string => {
  const text = docs[path];
  if (text === undefined) throw new Error(`The generator kit needs the master document ${path}.`);
  return text;
};

/** The files of the generator folder, in its own layout. Written under a `generated` folder; nothing in the existing folder is touched. */
export const kitFiles = (docs: KitDocs, library: KitLibrary, meta: KitMeta): KitFile[] => {
  const files: KitFile[] = [];
  for (const doc of KIT_DOCS) files.push({ path: doc.path === 'RULES.md' ? 'CLAUDE.md' : doc.path, text: need(docs, doc.path) });
  files.push({ path: 'PRESET_IDS.md', text: presetIdsMarkdown() });
  files.push({ path: 'Niches/HOW_TO_ADD_A_NICHE.md', text: docs['Niches/HOW_TO_ADD_A_NICHE.md'] ?? '' });
  for (const niche of library.niches) files.push({ path: `Niches/${niche.id}.md`, text: nicheToMarkdown(niche) });
  for (const structure of library.structures) files.push({ path: `Structures/${structure.id}.md`, text: structureToMarkdown(structure) });
  files.push({ path: 'Visual_Styles/STYLE_LIST.md', text: stylesToMarkdown(library.styles) });
  for (const extra of kitExtras(library)) files.push({ path: `Extras/${extra.id}.md`, text: extraToMarkdown(extra) });
  const listing = files.filter((file) => file.text).map((file) => `| ${file.path} | ${hex(crc32(new TextEncoder().encode(file.text)))} |`);
  files.push({ path: 'KIT_VERSION.md', text: ['# Generator kit', '', `Made by the app, version ${meta.appVersion}, on ${meta.generatedOn}.`, '', 'These files are generated. Change the rules in the app (the master) and make the kit again; do not edit them here.', '', '| File | Check number |', '|---|---|', ...listing, ''].join(nl) });
  return files.filter((file) => file.text !== '');
};

const PREFACE = [
  '# Production Bible Script Generator — skill file', '',
  'You are the Production Bible Script Generator. You turn a topic into a project that loads into the AI Video Production Editor: a brief, research, a production bible, a script and one shot block per shot, all written in the app\'s own fields.', '',
  '## How to work in this chat', '',
  '- You cannot open folders or run the checker here. Write each file as its own fenced code block, headed by its file name (`1_Brief.md`, `2_Research.md`, `3_Production_Bible.md`, `4_Script.txt`, `5_Shots.md`).',
  '- Work in the five steps below, in order. Stop for the user\'s approval after the brief, after research and the bible together, and after the script and shots, unless the brief says `approvalMode: run-all`.',
  '- The checker is not available, so check your own work against the checklists in the steps and the rules in `Rules for the agent` before you call a step done. Say what you could not check.',
  '- Use only the field names, ids and values in this file. Never invent a preset id: the id tables are in `Preset ids`.',
  '- Where the rules say "folder" or "Projects/", the user saves your files into a folder named like `NN_Short_Title` and imports it in the app (see `How a finished project is loaded into the app`).',
  '- If the user gives only a topic, ask the few questions of step 1 first.', '',
  '## Parts of this file', '',
];

const sectionOf = (title: string, body: string): string => [`# PART — ${title}`, '', body.trim(), ''].join(nl);

export type SkillOptions = { nicheIds?: string[] };

/** The one Markdown file for ChatGPT, Claude or Gemini: everything in the order a generator reads it. */
export const skillFileText = (docs: KitDocs, library: KitLibrary, meta: KitMeta, options: SkillOptions = {}): string => {
  const niches = options.nicheIds ? library.niches.filter((niche) => options.nicheIds!.includes(niche.id)) : library.niches;
  const parts: Array<{ title: string; body: string }> = [
    ...KIT_DOCS.slice(0, 12).map((doc) => ({ title: doc.title, body: need(docs, doc.path) })),
    { title: 'Preset ids', body: presetIdsMarkdown() },
    { title: KIT_DOCS[12].title, body: [need(docs, KIT_DOCS[12].path), ...library.structures.map(structureToMarkdown)].join(nl + nl) },
    { title: 'Niche rules', body: niches.map(nicheToMarkdown).join(nl + nl) },
    { title: 'Visual styles', body: stylesToMarkdown(library.styles) },
    ...KIT_DOCS.slice(13).map((doc) => ({ title: doc.title, body: need(docs, doc.path) })),
    ...kitExtras(library).map((extra) => ({ title: `Extra: ${extra.name}`, body: extraToMarkdown(extra) })),
  ];
  return [
    ...PREFACE, ...parts.map((part, index) => `${index + 1}. ${part.title}`), '',
    `Made by the AI Video Production Editor, version ${meta.appVersion}, on ${meta.generatedOn}. Download a new one from the app when the app changes.`, '',
    ...parts.map((part) => sectionOf(part.title, part.body)),
  ].join(nl);
};

/** The Claude skill: a SKILL.md with the working instructions and one reference file per part, as the files of a zip. */
export const claudeSkillFiles = (docs: KitDocs, library: KitLibrary, meta: KitMeta, options: SkillOptions = {}): KitFile[] => {
  const niches = options.nicheIds ? library.niches.filter((niche) => options.nicheIds!.includes(niche.id)) : library.niches;
  const root = 'production-bible-script-generator';
  const references: KitFile[] = [
    ...KIT_DOCS.filter((doc) => !doc.path.startsWith('Structures/')).map((doc) => ({ path: `${root}/references/${doc.path.replace(/\//g, '_')}`, text: need(docs, doc.path) })),
    { path: `${root}/references/PRESET_IDS.md`, text: presetIdsMarkdown() },
    { path: `${root}/references/Structures_README.md`, text: need(docs, 'Structures/README.md') },
    ...library.structures.map((structure) => ({ path: `${root}/references/structures/${structure.id}.md`, text: structureToMarkdown(structure) })),
    ...niches.map((niche) => ({ path: `${root}/references/niches/${niche.id}.md`, text: nicheToMarkdown(niche) })),
    { path: `${root}/references/STYLE_LIST.md`, text: stylesToMarkdown(library.styles) },
    ...kitExtras(library).map((extra) => ({ path: `${root}/references/extras/${extra.id}.md`, text: extraToMarkdown(extra) })),
  ];
  const skill = [
    '---', 'name: production-bible-script-generator',
    'description: Turns a topic into a project package for the AI Video Production Editor: a brief, research, production bible, script and shot blocks in the app\'s own fields. Use when the user wants a film script, a production bible or a shot list for the editor.', '---', '',
    ...PREFACE.slice(1), '### Reference files', '',
    ...references.map((file) => `- \`${file.path.slice(root.length + 1)}\``), '',
    'Read the file for a step before doing the step. Read the niche file named in the brief and the structure it uses.', '',
    `Made by the AI Video Production Editor, version ${meta.appVersion}, on ${meta.generatedOn}.`, '',
  ].join(nl);
  return [{ path: `${root}/SKILL.md`, text: skill }, ...references];
};

/** The Claude skill as one zip file. */
export const claudeSkillZip = (docs: KitDocs, library: KitLibrary, meta: KitMeta, options: SkillOptions = {}): Uint8Array => zipOf(claudeSkillFiles(docs, library, meta, options));
