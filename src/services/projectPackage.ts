/**
 * Reads a written project package (Brief, Research, Production Bible, Script, Shots — markdown
 * or plain text) into the shapes the project tools accept, and applies it to a project.
 *
 * Parsing is exact, not AI: it reads `key: value` blocks and tables as documented in
 * docs/PRODUCTION_BIBLE_FORMAT.md, guesses nothing, and reports what it could not place.
 * Both halves are pure so they can be previewed before anything changes and unit-tested.
 */
import { VIDEO_RESOLUTION_LADDER } from '../config/videoResolutionLadder.ts';
import { SCRIPT_LANGUAGES } from './narratorSuggestion.ts';
import { looksLikePublishFile, parsePublishDetails, type PublishDetails } from './publishDetails.ts';
import { isExtrasFolderFile, mergeExtraDocuments, parseExtraDocument, type ExtraDocument, type ParsedExtraDocument } from './extraDocuments.ts';
import { createDefaultCategorizedMoodboard, type CategorizedMoodboard } from '../data/moodboardTypes.ts';
import type { CreativeDNAProfile, ExtraAsset, ReferenceItem, SceneWallReel, SceneWallState, ScriptRevision, ShotPrompt, StoryBible } from '../types';
import {
  cleanCreativeDNAFields, dropContextOfReference, findReference, mergeWorld, PRODUCTION_FORMAT_IDS, upsertOutfits, upsertReference, upsertShots,
} from './projectAgentTools.ts';
import { cardFromDescription } from './textCard.ts';
import { planShotImport, shotMediaKinds, type ShotMediaKind } from './shotMatch.ts';
import { formatLockStates, parseLockStates } from './characterLocks.ts';
import { formatRelationshipList, parseRelationshipList, unknownRelationshipNames } from './characterRelationships.ts';
import { parseAgeVariants, parseOutfitPicks, parseOutfits } from './characterWardrobe.ts';
import { CAMERA_MOVEMENT_PRESETS, describeUnknownPresets, normalizeShotPresetFields, type ShotPresetField } from '../data/shotPresetIds.ts';
import { FOCUS_OPTIONS, PACE_OPTIONS, STABILITY_OPTIONS } from '../data/cameraFeel.ts';
import { DIRECTOR_PERSONA_IDS } from '../data/directorPersonaIds.ts';
import { describeFilmLook, normalizeFilmLook } from './filmLook.ts';
import { FILM_LOOK_PACKAGE_KEYS, parseFilmLookFields, parseFilmLookOverrideText } from './filmLookPackage.ts';

export type PackageFileKind = 'brief' | 'research' | 'bible' | 'script' | 'shots' | 'youtube';
export type PackageFile = { name: string; text: string };

export type PackageReference = Record<string, unknown> & { code?: string; type: ReferenceItem['type']; name: string };
export type PackageShot = Record<string, unknown> & { shot: number; voiceCharacterName?: string };
export type PackageExtraAsset = { category: string; name: string; linkedConceptNames?: string[]; linkedShotNumbers?: number[]; linkedScriptExcerpt?: string; aspectRatio?: string };

export type ParsedProjectPackage = {
  /** Which file was read as which part. */
  files: Partial<Record<PackageFileKind, string>>;
  brief: Record<string, string>;
  story: Record<string, unknown>;
  world: Record<string, unknown>;
  references: PackageReference[];
  creativeDNA: Record<string, unknown>;
  researchSources: Array<{ url: string; title?: string; tags?: string[] }>;
  reels: Array<{ name: string; sceneStart: number; sceneEnd: number }>;
  shots: PackageShot[];
  extraAssets: PackageExtraAsset[];
  /** The finished extras of the Script Generator's builder (files in an Extras folder other than the YouTube sheet), for the Publishing tab. */
  extraDocuments: ParsedExtraDocument[];
  warnings: string[];
};

export type ProjectPackageState = {
  storyBible: StoryBible;
  references: ReferenceItem[];
  shotPrompts: ShotPrompt[];
  sceneWall: SceneWallState | null;
};

// ---------------------------------------------------------------------------
// Small readers

const EMPTY_VALUE = /^(none|n\/a|null|nil|-|—|–)?$/i;
const text = (value: string | undefined) => {
  const trimmed = (value || '').trim();
  return EMPTY_VALUE.test(trimmed) ? undefined : trimmed;
};
const list = (value: string | undefined, separator: RegExp = /,/) => {
  const items = (text(value) || '').split(separator).map((item) => item.trim()).filter((item) => !EMPTY_VALUE.test(item));
  return items.length ? items : undefined;
};
const number = (value: string | undefined) => {
  const raw = text(value);
  if (raw === undefined) return undefined;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : undefined;
};
const stripBom = (value: string) => value.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
const drop = <T extends Record<string, unknown>>(value: T) =>
  Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined)) as T;

/** A top-level `key: value` line. URLs (`https://…`) are not keys: a key is followed by a space or the line end. */
const KEY_LINE = /^([A-Za-z][A-Za-z0-9 ./&—–-]*?):(?:[ \t]+(.*))?$/;

/**
 * `key: value` lines into a map. `key: |` takes the indented lines that follow. A combined key
 * (`cameraYaw / cameraPitch: 0 / 5`) is split into its parts.
 */
export const readKeyValues = (lines: string[]): Record<string, string> => {
  const out: Record<string, string> = {};
  for (let index = 0; index < lines.length; index += 1) {
    const match = KEY_LINE.exec(lines[index]);
    if (!match) continue;
    const key = match[1].trim();
    let value = (match[2] || '').trim();
    if (value === '|' || value === '>') {
      const block: string[] = [];
      while (index + 1 < lines.length && (/^\s+\S/.test(lines[index + 1]) || (lines[index + 1].trim() === '' && /^\s+\S/.test(lines[index + 2] || '')))) {
        index += 1;
        block.push(lines[index]);
      }
      const indent = Math.min(...block.filter((line) => line.trim()).map((line) => /^\s*/.exec(line)![0].length), Infinity);
      value = block.map((line) => line.slice(Number.isFinite(indent) ? indent : 0)).join('\n').trim();
    }
    // A plain value may carry on over indented lines (a long logline or style). Lists and nested keys are not folded in.
    if (value && value !== '|' && value !== '>') {
      while (index + 1 < lines.length && /^[ 	]+\S/.test(lines[index + 1]) && !/^\s*(?:[-*+]\s|\d+[.)]\s|\|)/.test(lines[index + 1]) && !KEY_LINE.test(lines[index + 1].trim())) {
        index += 1;
        value = `${value} ${lines[index].trim()}`;
      }
    }
    if (key.includes(' / ') && !/\s/.test(key.replace(/ \/ /g, ''))) {
      const keys = key.split(' / ');
      const values = value.split(' / ');
      keys.forEach((part, partIndex) => { out[part.trim()] = (values[partIndex] || '').trim(); });
      continue;
    }
    if (!(key in out)) out[key] = value;
  }
  return out;
};

/**
 * Like readKeyValues, but remembers which keys the importer actually read. Keys with a value that
 * nothing read are reported, so a field the app has no place for is never dropped silently.
 */
type Tracked = { label: string; target: Record<string, string>; read: Set<string> };
let activeTracker: Tracked[] | null = null;
const readTracked = (label: string, lines: string[]): Record<string, string> => {
  const target = readKeyValues(lines);
  if (!activeTracker) return target;
  const read = new Set<string>();
  activeTracker.push({ label, target, read });
  return new Proxy(target, {
    get: (object, property) => { if (typeof property === 'string') read.add(property); return (object as Record<string | symbol, unknown>)[property]; },
    has: (object, property) => { if (typeof property === 'string') read.add(property); return property in object; },
  });
};

const reportUnread = (tracker: Tracked[], pkg: ParsedProjectPackage) => {
  const byLabel = new Map<string, Map<string, number>>();
  for (const { label, target, read } of tracker) {
    for (const [key, value] of Object.entries(target)) {
      if (read.has(key) || !String(value).trim()) continue;
      const counts = byLabel.get(label) || new Map<string, number>();
      counts.set(key, (counts.get(key) || 0) + 1);
      byLabel.set(label, counts);
    }
  }
  for (const [label, counts] of byLabel) {
    const list = [...counts.entries()].map(([key, count]) => (count > 1 ? `${key} (${count}x)` : key)).join(', ');
    pkg.warnings.push(`${label}: the app has no place for ${list}, so ${counts.size === 1 ? 'it was' : 'they were'} not imported.`);
  }
};

/** Fenced ``` blocks, each as its lines. */
const fencedBlocks = (lines: string[]): string[][] => {
  const blocks: string[][] = [];
  let current: string[] | null = null;
  for (const line of lines) {
    if (/^```/.test(line.trim())) {
      if (current) { blocks.push(current); current = null; } else current = [];
      continue;
    }
    if (current) current.push(line);
  }
  return blocks;
};

const splitRow = (line: string) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split(/(?<!\\)\|/).map((cell) => cell.trim().replace(/\\\|/g, '|'));
/** A header cell to its field name: the backticked word when there is one, else the words before any bracket. */
const headerKey = (cell: string) => {
  const ticked = /`([^`]+)`/.exec(cell);
  return (ticked ? ticked[1] : cell.replace(/\(.*$/, '')).trim().toLowerCase();
};

/** Markdown tables in the lines, each as rows keyed by lower-cased header name. */
export const readTables = (lines: string[]): Array<Array<Record<string, string>>> => {
  const tables: Array<Array<Record<string, string>>> = [];
  let inFence = false;
  for (let index = 0; index < lines.length; index += 1) {
    if (/^```/.test(lines[index].trim())) { inFence = !inFence; continue; }
    if (inFence || !lines[index].trim().startsWith('|')) continue;
    const separator = lines[index + 1] || '';
    if (!/^\s*\|?\s*:?-{2,}/.test(separator)) continue;
    const headers = splitRow(lines[index]).map(headerKey);
    const rows: Array<Record<string, string>> = [];
    index += 2;
    while (index < lines.length && lines[index].trim().startsWith('|')) {
      const cells = splitRow(lines[index]);
      rows.push(Object.fromEntries(headers.map((header, cellIndex) => [header, cells[cellIndex] || ''])));
      index += 1;
    }
    index -= 1;
    tables.push(rows);
  }
  return tables;
};

const SLUGLINE = /^\s*(INT\.?\/EXT\.?|INT\.?|EXT\.?|I\/E\.?)[ .]/i;

/** The YouTube metadata sheet inside an Extras folder: by its name or its heading, not by the word YouTube alone (an extra may be called "YouTube community post"). */
const isYoutubeSheet = (file: PackageFile): boolean => /youtube[_ -]?metadata/i.test(file.name) || (/^#\s+(.+)$/m.exec(stripBom(file.text))?.[1] || '').toLowerCase().startsWith('youtube metadata');

/** What a file is, from its name first and its first heading second. */
export const classifyPackageFile = (file: PackageFile): PackageFileKind | null => {
  const name = file.name.toLowerCase();
  const body = stripBom(file.text);
  const heading = (/^#\s+(.+)$/m.exec(body)?.[1] || '').toLowerCase();
  if (looksLikePublishFile(file.name, body)) return 'youtube';
  if (/shots?\b|shot[_-]?list/.test(name) || heading.startsWith('shots')) return 'shots';
  if (/bible/.test(name) || heading.startsWith('production bible')) return 'bible';
  if (/research/.test(name) || heading.startsWith('research')) return 'research';
  if (/brief/.test(name) || heading.startsWith('brief')) return 'brief';
  if (/script|screenplay/.test(name) || /\.(txt|fountain)$/.test(name)) return 'script';
  if (!heading && body.split('\n').some((line) => SLUGLINE.test(line))) return 'script';
  return null;
};

// ---------------------------------------------------------------------------
// Parsing

type Registry = Map<string, { name: string; type?: string }>;

const SCRIPT_LENGTH_IDS = ['teaser', 'trailer', 'short', 'feature', 'commercial', 'micro-drama', 'reelshort', 'explainer', 'documentary-treatment', 'audiobook', 'series-pilot', 'social-short'] as const;
const COMMERCIAL_SUBJECT_IDS = ['product', 'fashion', 'food', 'sports', 'automotive', 'real-estate'] as const;
const LORE_CATEGORY_IDS = ['title', 'place', 'object', 'power', 'technology', 'faith', 'creature', 'concept', 'slang', 'event'];
const CHARACTER_TEXT = ['recognitionSignature', 'scaleReferenceNote', 'backstory', 'characterGoals', 'characterArc', 'personalityNotes', 'voiceNotes', 'speechStyle', 'gestureNotes', 'doDontRules', 'designNotes', 'consistencyNotes', 'elevenLabsVoiceId', 'elevenLabsModelId', 'elevenLabsOutputFormat'] as const;
const VOICE_ONLY = /\b(voice only|no visual|never (appears|seen|shown) on screen|unseen)\b/i;

/** The ids the Moodboard page uses, keyed by the label a bible gives them. */
const MOODBOARD_LABELS: Record<string, string> = {
  'color palette': 'color_palette', colour: 'color_palette', colours: 'color_palette', lighting: 'lighting', composition: 'composition', environment: 'environment',
  'set design': 'set_design', architecture: 'architecture', 'character design': 'character_design', costume: 'costume',
  'hair & makeup': 'hair_makeup', 'hair and makeup': 'hair_makeup', 'hair makeup': 'hair_makeup', 'sound design': 'sound_design', music: 'music',
  vfx: 'vfx', editing: 'editing', 'world building': 'world_building', worldbuilding: 'world_building', uncategorized: 'uncategorized',
};

/** The notes under a "Moodboard" line (in a fenced block) as { category id: text }. Empty entries are left out. */
export const readMoodboardNotes = (sectionLines: string[]): Record<string, string> => {
  const start = sectionLines.findIndex((line) => /^\s*moodboard\b/i.test(line.trim()));
  if (start < 0) return {};
  const block = fencedBlocks(sectionLines.slice(start + 1))[0];
  if (!block) return {};
  const out: Record<string, string> = {};
  for (const [label, value] of Object.entries(readKeyValues(block))) {
    const id = MOODBOARD_LABELS[label.trim().toLowerCase()];
    const textValue = String(value).trim();
    if (id && textValue) out[id] = textValue;
  }
  return out;
};

const parseBible = (body: string, pkg: ParsedProjectPackage, registry: Registry) => {
  const lines = body.split('\n');
  const sections = new Map<string, string[]>();
  let current = 'top';
  for (const line of lines) {
    const numbered = /^##\s+(\d+)\.\s/.exec(line);
    const named = /^##\s+(.+)$/.exec(line);
    if (numbered) current = numbered[1];
    else if (named) current = named[1].trim().toLowerCase();
    else if (/^#\s/.test(line)) current = `part:${line}`;
    if (!sections.has(current)) sections.set(current, []);
    sections.get(current)!.push(line);
  }
  const section = (key: string) => sections.get(key) || [];
  const remember = (code: string | undefined, name: string, type: string) => { if (code && name) registry.set(code.toUpperCase(), { name, type }); };

  // §3 Project basics
  const basics = readTracked('Project basics', fencedBlocks(section('3'))[0] || []);
  const moodboard = readMoodboardNotes(section('3'));
  if (Object.keys(moodboard).length) pkg.story.moodboardNotes = moodboard;
  const format = text(basics.productionFormat);
  if (format && !(PRODUCTION_FORMAT_IDS as string[]).includes(format)) pkg.warnings.push(`Production format "${format}" is not one the app knows; it was left unchanged.`);
  Object.assign(pkg.story, drop({
    title: text(basics.title) || text(/^#\s+Production Bible\s+[—–-]\s+(.+)$/m.exec(body)?.[1]),
    logline: text(basics.logline),
    selectedStyle: text(basics.selectedStyle),
    productionFormat: format && (PRODUCTION_FORMAT_IDS as string[]).includes(format) ? format : undefined,
    directorPersona: text(basics.directorPersona),
    directorPersonaPrompt: text(basics.directorPersonaPrompt),
    projectGroup: text(basics.projectGroup), projectSubgroup: text(basics.projectSubgroup), plotBeats: text(basics.plotBeats), audienceAnalysis: text(basics.audienceAnalysis),
  }));
  // The Script page's length type and the commercial subject are the app's own lists: a value outside them is said, not dropped silently (APP-274).
  for (const [key, options] of [['projectType', SCRIPT_LENGTH_IDS], ['commercialSubject', COMMERCIAL_SUBJECT_IDS], ['videoResolution', VIDEO_RESOLUTION_LADDER], ['projectLanguage', SCRIPT_LANGUAGES.map((language) => language.code)]] as const) {
    const value = (text(basics[key]) || '').toLowerCase();
    if (!value) continue;
    if ((options as readonly string[]).includes(value)) pkg.story[key] = value;
    else pkg.warnings.push(`${key} "${value}" is not one of ${options.join(', ')}, so it was not imported.`);
  }

  // §4 Universe, §5 factions summary
  const universe = readTracked('Universe', fencedBlocks(section('4'))[0] || []);
  const factions = readTracked('Factions', fencedBlocks(section('5'))[0] || []);
  const glossary = (readTables(section('4')).find((rows) => rows[0] && 'term' in rows[0]) || [])
    .map((row) => ({ term: row.term, meaning: row.meaning, category: text(row.category)?.toLowerCase(), details: text(row.details), visualCue: text(row.visualcue), usage: text(row.usage) })).filter((row) => text(row.term) && text(row.meaning))
    .map((row) => {
      if (row.category && !LORE_CATEGORY_IDS.includes(row.category)) { pkg.warnings.push(`Glossary term "${row.term}": category "${row.category}" is not one of ${LORE_CATEGORY_IDS.join(', ')}, so it was not imported.`); row.category = undefined; }
      return drop(row) as typeof row;
    });
  Object.assign(pkg.world, drop({
    universeName: text(universe.universeName), genre: text(universe.genre), subGenre: text(universe.subGenre), tone: text(universe.tone), era: text(universe.era),
    coreConflict: text(universe.coreConflict), magicSystem: text(universe.magicSystem), technologyLevel: text(universe.technologyLevel),
    rules: text(universe.rules), history: text(universe.history), mapLegend: text(universe.mapLegend), lookNotes: text(universe.lookNotes),
    lookStyleIds: list(universe.lookStyleIds), factionsSummary: text(factions.factionsSummary),
    glossary: glossary.length ? glossary : undefined,
  }));

  // The World lists (APP-273): regions and factions in §5, places of the world in §6 (the table without an id column), looks of the world in §9.
  const regionKinds = ['continent', 'kingdom', 'city', 'wildlands', 'landmark', 'sea', 'route'];
  const placeTypes = ['region', 'city', 'dungeon', 'settlement', 'frontier', 'sanctuary'];
  const regionRows = readTables(section('5')).find((rows) => rows[0] && 'kind' in rows[0] && 'climate' in rows[0]) || [];
  const regions = regionRows.filter((row) => text(row.name)).map((row) => drop({ name: text(row.name), kind: text(row.kind)?.toLowerCase(), summary: text(row.summary), climate: text(row.climate), terrain: text(row.terrain), notes: text(row.notes) }));
  for (const region of regions) if (region.kind && !regionKinds.includes(String(region.kind))) pkg.warnings.push(`Region "${region.name}": kind "${region.kind}" is not one of ${regionKinds.join(', ')}, so the editor's default was used.`);
  const regionNames = new Set(regions.map((region) => String(region.name).toLowerCase()));
  const factionRows = readTables(section('5')).find((rows) => rows[0] && 'archetype' in rows[0]) || [];
  const factionList = factionRows.filter((row) => text(row.name)).map((row) => drop({ name: text(row.name), archetype: text(row.archetype), influence: text(row.influence), leader: text(row.leader), baseRegionId: text(row.baseregionid), agenda: text(row.agenda), beliefs: text(row.beliefs), allies: text(row.allies), rivals: text(row.rivals), notes: text(row.notes) }));
  for (const faction of factionList) if (faction.baseRegionId && !regionNames.has(String(faction.baseRegionId).toLowerCase())) pkg.warnings.push(`Faction "${faction.name}": the base region "${faction.baseRegionId}" is not one of the regions in the file, so it was not linked.`);
  const spotRows = readTables(section('6')).find((rows) => rows[0] && 'containertype' in rows[0] && !('id' in rows[0])) || [];
  const spots = spotRows.filter((row) => text(row.name)).map((row) => drop({ name: text(row.name), containerType: text(row.containertype)?.toLowerCase(), linkedRegionId: text(row.linkedregionid), biome: text(row.biome), mood: text(row.mood), purpose: text(row.purpose), description: text(row.description), hazards: text(row.hazards), resources: text(row.resources), notes: text(row.notes) }));
  for (const spot of spots) {
    if (spot.containerType && !placeTypes.includes(String(spot.containerType))) pkg.warnings.push(`World place "${spot.name}": type "${spot.containerType}" is not one of ${placeTypes.join(', ')}, so the editor's default was used.`);
    if (spot.linkedRegionId && !regionNames.has(String(spot.linkedRegionId).toLowerCase())) pkg.warnings.push(`World place "${spot.name}": the region "${spot.linkedRegionId}" is not one of the regions in the file, so it was not linked.`);
  }
  const lookRows = readTables(section('9')).find((rows) => rows[0] && 'label' in rows[0] && 'prompt' in rows[0]) || [];
  const customLooks = lookRows.filter((row) => text(row.label) && text(row.prompt)).map((row) => drop({ label: text(row.label), prompt: text(row.prompt), avoid: text(row.avoid) }));
  Object.assign(pkg.world, drop({ mapRegions: regions.length ? regions : undefined, factions: factionList.length ? factionList : undefined, environments: spots.length ? spots : undefined, customLooks: customLooks.length ? customLooks : undefined }));

  // §10: the project's own director personas and the persona presets (APP-274).
  const personaRows = readTables(section('10')).find((rows) => rows[0] && 'summary' in rows[0] && 'prompt' in rows[0]) || [];
  const personas = personaRows.filter((row) => text(row.id) && text(row.prompt)).map((row) => ({ id: text(row.id)!.toLowerCase(), label: text(row.label) || text(row.id)!, summary: text(row.summary) || '', prompt: text(row.prompt)! }));
  if (personas.length) pkg.story.directorPersonas = personas;
  const stackRows = readTables(section('10')).find((rows) => rows[0] && 'directorpersonaid' in rows[0]) || [];
  const stacks = stackRows.filter((row) => text(row.label)).map((row) => ({ label: text(row.label)!, directorPersonaId: text(row.directorpersonaid) || '', cameraPresetId: text(row.camerapresetid) || '', lensPresetId: text(row.lenspresetid) || '', lightingPresetId: text(row.lightingpresetid) || '' }));
  if (stacks.length) pkg.story.directorPersonaPresets = stacks;

  // §6 Environments (production-level table: the one with an id column)
  for (const rows of readTables(section('6'))) {
    for (const row of rows) {
      const name = text(row.name);
      if (!name || !('id' in row)) continue;
      remember(text(row.id), name, 'environment');
      pkg.references.push(drop({
        code: text(row.id), type: 'environment' as const, name, description: text(row.description), prompt: text(row.prompt),
        environmentTimeOfDay: text(row.environmenttimeofday), environmentCoverageZones: list(row.coveragezones, /;/),
      }));
    }
  }

  // §7 Characters: one fenced block each
  for (const block of fencedBlocks(section('7'))) {
    const fields = readTracked('Characters, places and props', block);
    const name = text(fields.name);
    if (!name) continue;
    remember(text(fields.id), name, 'character');
    const reference: PackageReference = drop({
      code: text(fields.id), type: 'character' as const, name, description: text(fields.description), prompt: text(fields.prompt),
      consistencyLocks: list(fields.consistencyLocks, /;/), baseReferenceMode: text(fields.baseReferenceMode), baseAge: number(fields.baseAge),
      perspective: text(fields.characterPerspective), background: text(fields.characterBackground), tags: list(fields.tags),
      voiceOnly: VOICE_ONLY.test(`${fields.prompt || ''} ${fields.description || ''}`) || /^CH-NARRATOR$/i.test(text(fields.id)) ? true : undefined, // the narrator is heard, never shown (GEN-010)
    });
    for (const field of CHARACTER_TEXT) { const value = text(fields[field]); if (value) reference[field] = value; }
    // The framing choices and the notes switch are the app's own lists: a value outside them is said, since the app would drop it silently (APP-272).
    for (const [key, options] of [['baseReferenceMode', ['auto', 'neutral', 'outfit']], ['characterPerspective', ['auto', 'close_up', 'full_body', 'side', 'profile_full', 'back']], ['characterBackground', ['auto', 'white', 'black', 'green', 'natural']]] as const) {
      const value = (text(fields[key]) || '').toLowerCase();
      if (value && !(options as readonly string[]).includes(value)) pkg.warnings.push(`${name}: ${key} "${value}" is not one of ${options.join(', ')}, so it was not imported.`);
    }
    const useNotes = (text(fields.useNotesInPrompts) || '').toLowerCase();
    if (useNotes === 'true' || useNotes === 'false') reference.useNotesInPrompts = useNotes === 'true';
    else if (useNotes) pkg.warnings.push(`${name}: useNotesInPrompts "${useNotes}" must be true or false, so it was not imported.`);
    // "Child = 8; Elder = 72" and "Festival wrap = saffron cotton wrap | when: the kite scene; ..." (APP-271).
    const ageText = text(fields.ageVariants);
    if (ageText) {
      const parsed = parseAgeVariants(ageText);
      for (const entry of parsed.skipped) pkg.warnings.push(`${name}: the age variant "${entry}" needs the form "Label = age" (1 to 110, each label and age once) and was not imported.`);
      if (parsed.variants.length) reference.ageVariantEntries = parsed.variants;
    }
    const outfitText = text(fields.outfits);
    if (outfitText) {
      const parsed = parseOutfits(outfitText);
      for (const entry of parsed.skipped) pkg.warnings.push(`${name}: the outfit "${entry}" needs the form "Name = what is worn | when: optional note" and was not imported.`);
      if (parsed.outfits.length) reference.outfitEntries = parsed.outfits;
    }
    // "lock = state; ..." is read here so that one bad entry is reported and skipped without losing the character.
    const lockStateText = text(fields.lockStates);
    if (lockStateText) {
      const locksOfCharacter = Array.isArray(reference.consistencyLocks) ? (reference.consistencyLocks as string[]) : [];
      const parsedStates = parseLockStates(lockStateText, locksOfCharacter);
      for (const entry of parsedStates.skipped) pkg.warnings.push(`${name}: the lock state "${entry}" needs the form "lock = locked | flexible | scene-dependent | not applicable" for a lock in consistencyLocks and was not imported.`);
      const written = formatLockStates(locksOfCharacter, parsedStates.states);
      if (written) reference.lockStates = written;
    }
    // "Name: kind (note); ..." is read here so that one malformed entry is reported and skipped without losing the character.
    const relationshipText = text(fields.relationships);
    if (relationshipText) {
      const parsed = parseRelationshipList(relationshipText, () => 'relationship');
      for (const entry of parsed.skipped) pkg.warnings.push(`${name}: the relationship "${entry}" needs the form "Name: kind (optional note)" and was not imported.`);
      if (parsed.relationships.length) reference.relationships = formatRelationshipList(parsed.relationships);
    }
    pkg.references.push(reference);
  }
  // A relationship to someone who is not a character of this bible is kept (the character may be added later) but reported.
  const castOfBible = pkg.references.filter((ref) => ref.type === 'character');
  for (const ref of castOfBible) {
    const entries = typeof ref.relationships === 'string' ? parseRelationshipList(ref.relationships, () => 'relationship').relationships : [];
    for (const missing of unknownRelationshipNames(entries, castOfBible as Array<{ type: string; name: string }>)) {
      pkg.warnings.push(`${ref.name}: the relationship to "${missing}" names no character of this bible.`);
    }
  }
  if (readTables(section('7')).some((rows) => rows.length)) pkg.warnings.push('Section 7 has a table, which the import does not read. Outfits go in each character\'s block as one line: outfits: Name = what is worn | when: note; Name 2 = ... (at most 3 in a generator package).');

  // §8 Props & products
  for (const rows of readTables(section('8'))) {
    for (const row of rows) {
      const name = text(row.name);
      if (!name) continue;
      const type = /product/i.test(row.type || '') ? 'product' as const : 'prop' as const;
      remember(text(row.id), name, type);
      pkg.references.push(drop({
        code: text(row.id), type, name, description: text(row.description), prompt: text(row.prompt),
        propStatePrompt: text(row.propstateprompt), leaveOut: text(row.leaveout), brandingColorNotes: text(row.brandingcolornotes), brandingApplicationPrompt: text(row.brandingapplicationprompt),
      }));
    }
  }

  // §9 Project-wide look
  const lookBlocks = fencedBlocks(section('9'));
  const look = readTracked('Look', lookBlocks[0] || []);
  // The optional "9a. Film look" block of the generator follows the first block; its keys count like keys of the first block (a value there wins).
  const filmBlocks = lookBlocks.slice(1).map((block) => readTracked('Film look', block));
  const filmValue = (key: string): string | undefined => { for (const block of [...filmBlocks].reverse()) if (block[key]) return block[key]; return look[key]; };
  Object.assign(pkg.story, drop({ styleWeight: number(look.styleWeight), midjourneyParams: text(look.midjourneyParams), styleReferences: list(look.styleReferences) }));
  // The film look (APP-150): keys of the look block, in the first block or in the generator's optional "9a. Film look" block after it (APP-239), so no new numbered section is needed.
  const filmLook = parseFilmLookFields(Object.fromEntries(FILM_LOOK_PACKAGE_KEYS.map((key) => [key, filmValue(key)])));
  pkg.warnings.push(...filmLook.warnings);
  if (filmLook.settings) pkg.story.filmLook = filmLook.settings;

  // §10 Creative DNA
  const dna = readTracked('Creative DNA', fencedBlocks(section('10'))[0] || []);
  for (const [key, value] of Object.entries(dna)) { const cleaned = text(value); if (cleaned) pkg.creativeDNA[key] = cleaned; }

  // §13 Chapters
  for (const row of readTables(section('13'))[0] || []) {
    const name = text(row.name);
    const range = /(\d+)\s*(?:[–—-]|to)\s*(\d+)/.exec(row.scenerange || '') || /(\d+)/.exec(row.scenerange || '');
    if (!name || !range) continue;
    pkg.reels.push({ name, sceneStart: Number(range[1]), sceneEnd: Number(range[2] || range[1]) });
  }

  // §14 Research sources
  for (const row of readTables(section('14'))[0] || []) addSource(pkg, row.url, row.title, row.tags);

  // §15 Extra deliverables
  for (const row of readTables(section('15'))[0] || []) {
    const name = text(row.name);
    const category = (text(row.category) || '').toLowerCase().replace(/[\s-]+/g, '_');
    if (!name || !category) continue;
    pkg.extraAssets.push(drop({
      category, name, linkedConceptNames: list(row.linkedconceptids),
      linkedShotNumbers: list(row.linkedshotnumbers)?.map(Number).filter(Number.isFinite),
      linkedScriptExcerpt: text(row.linkedscriptexcerpt), aspectRatio: text(row.aspectratio),
    }));
  }

  // Part D registry: fills in codes the sections above did not declare.
  for (const row of readTables(section('reference id registry'))[0] || []) {
    const code = text(row.id)?.toUpperCase();
    const name = text(row.name);
    if (code && name && !registry.has(code)) registry.set(code, { name, type: text(row.type) });
  }
};

const addSource = (pkg: ParsedProjectPackage, url?: string, title?: string, tags?: string) => {
  const cleanUrl = text(url);
  if (!cleanUrl || !/^https?:\/\//i.test(cleanUrl)) return;
  const existing = pkg.researchSources.find((source) => source.url === cleanUrl);
  if (existing) return;
  pkg.researchSources.push(drop({ url: cleanUrl, title: text(title), tags: list(tags) }));
};

/** `transitionOut.type: CROSS_FADE` + `transitionOut.duration: 1` (or a "Planned transition out" line) as one note. */
const plannedTransition = (fields: Record<string, string>): string | undefined => {
  const type = text(fields['transitionOut.type']);
  if (!type) return undefined;
  const seconds = text(fields['transitionOut.duration']);
  return `${type.toLowerCase().replace(/_/g, ' ')}${seconds ? `, ${seconds} s` : ''}`;
};

/**
 * A shot's description ends with "STATUS: Planned, unrendered." in the package format. The app tracks the real
 * status itself, so the line only goes stale once the clip is filmed. Other STATUS lines are kept.
 */
export const withoutPlannedStatus = (description: string): string =>
  description.split(/\r?\n/).filter((line) => !/^\s*STATUS:\s*Planned\b/i.test(line)).join('\n').trim();

const SHOT_TEXT = ['shotLabel', 'sceneSlugline', 'prompt', 'description', 'keyMessage', 'cameraAngle', 'shotTypePresetId', 'lightingPresetId', 'cameraPresetId', 'lensPresetId', 'directorPersonaOverride', 'motionPrompt', 'cameraMovementPreset', 'cameraMovementPreset2', 'focusStyle', 'cameraStability', 'cameraPace', 'voiceoverText', 'leaveOut', 'compositionPresetId', 'weatherPresetId', 'eyelinePresetId', 'screenSideId', 'audioPolicy', 'videoResolution'] as const;

const parseShots = (body: string, pkg: ParsedProjectPackage, registry: Registry) => {
  const lines = body.split('\n');
  const starts = lines.map((line, index) => (/^#{2,4}\s+Shot\b/i.test(line.trim()) ? index : -1)).filter((index) => index >= 0);
  const unknown = new Set<string>();
  const nameOf = (code: string) => {
    const hit = registry.get(code.toUpperCase());
    if (hit) return hit.name;
    // Already a name rather than a code.
    if (!/^[A-Z]{2,5}-[A-Z0-9-]+$/.test(code)) return code;
    unknown.add(code);
    return undefined;
  };
  const seen = new Set<number>();
  starts.forEach((start, position) => {
    const block = lines.slice(start + 1, starts[position + 1] ?? lines.length).filter((line) => !/^```/.test(line.trim()));
    const fields = readTracked('Shot', block);
    const shotNumber = number(fields.shot);
    if (shotNumber === undefined) { pkg.warnings.push(`A shot block (${lines[start].trim()}) has no shot number and was skipped.`); return; }
    if (seen.has(shotNumber)) pkg.warnings.push(`Shot ${shotNumber} appears twice; the later one wins.`);
    seen.add(shotNumber);
    const shot: PackageShot = { shot: shotNumber };
    for (const field of SHOT_TEXT) { const value = text(fields[field]); if (value) shot[field] = value; }
    if (shot.description) { const cleaned = withoutPlannedStatus(String(shot.description)); if (cleaned) shot.description = cleaned; else delete shot.description; }
    // A card line says who draws the words: `drawn: video` (the picture has them) or `drawn: app` ("Place text cards").
    const drawn = cardFromDescription(String(shot.description || ''))?.drawn;
    if (drawn) shot.textCardMode = drawn === 'app' ? 'app' : 'model';
    // "none" normally means "left empty", but for camera movement it is a preset of its own
    // ("No Movement"): keep it, so the shot says what the file says instead of nothing.
    if (/^(none|no movement)$/i.test((fields.cameraMovementPreset || '').trim())) shot.cameraMovementPreset = 'none';
    Object.assign(shot, drop({
      sceneNumber: number(fields.sceneNumber), sceneShotNumber: number(fields.sceneShotNumber),
      cameraYaw: number(fields.cameraYaw), cameraPitch: number(fields.cameraPitch),
      focalLengthMm: number(fields.focalLengthMm), apertureStop: number(fields.apertureStop), focusDistanceM: number(fields.focusDistanceM),
      voiceoverDurationSeconds: number(fields.voiceoverDurationSeconds), clipSeconds: number(fields.clipSeconds),
      musicCue: text(fields['Sound — Music cue']), sfxCue: text(fields['Sound — SFX / ambience']),
      plannedTransition: plannedTransition(fields),
      speakerType: text(fields.speakerType)?.toLowerCase(),
      voiceChangerEnabled: /^(true|false)$/i.test(fields.voiceChangerEnabled || '') ? /^true$/i.test(fields.voiceChangerEnabled) : undefined,
      visualTriggers: list(fields.visualTriggers),
      analysisNotes: text(fields.analysisNotes) ? [text(fields.analysisNotes)!] : undefined,
    }));
    // "Continuity context: Auto" is the app's own default and needs no import. Force On and Force Off set the shot's usePreviousShotContext.
    const continuity = (fields['Continuity context'] || '').trim();
    if (/^force on$/i.test(continuity)) shot.usePreviousShotContext = true;
    else if (/^force off$/i.test(continuity)) shot.usePreviousShotContext = false;
    else if (continuity && !/^auto$/i.test(continuity)) pkg.warnings.push(`Shot ${shotNumber}: "Continuity context: ${continuity}" is not Auto, Force On or Force Off, so it was not imported.`);
    // Who speaks the shot's line: the project's choice unless the shot says otherwise.
    const voiceSource = (fields.voiceSource || '').trim().toLowerCase();
    if (voiceSource) {
      if (['auto', 'model', 'provider', 'none'].includes(voiceSource)) shot.voiceSource = voiceSource;
      else pkg.warnings.push(`Shot ${shotNumber}: voiceSource "${voiceSource}" is not auto, model, provider or none, so it was not imported.`);
    }
    const environment = text(fields.environment);
    if (environment) { const name = nameOf(environment); if (name) shot.environment = name; }
    for (const field of ['characters', 'products'] as const) {
      if (!(field in fields)) continue;
      shot[field] = (list(fields[field]) || []).map(nameOf).filter((name): name is string => Boolean(name));
    }
    // The package line is the character's name (GEN-048); a package written before that still has voiceCharacterId, which is read as before.
    const voice = text(fields.voiceCharacterName) || text(fields.voiceCharacterId);
    if (voice) { const name = nameOf(voice); if (name) shot.voiceCharacterName = name; }
    // "Meera = Festival wrap; Nora = Rooftop jacket": names, turned into ids when the outfits exist (APP-271).
    const pickText = text(fields.outfitSelections);
    if (pickText) {
      const parsed = parseOutfitPicks(pickText);
      for (const entry of parsed.skipped) pkg.warnings.push(`Shot ${shotNumber}: the outfit choice "${entry}" needs the form "Character = Outfit" and was not imported.`);
      if (parsed.picks.length) shot.outfitPickNames = parsed.picks;
    }
    const filmOverride = text(fields.filmLookOverride);
    if (filmOverride) {
      const parsedOverride = parseFilmLookOverrideText(filmOverride);
      if (parsedOverride) shot.filmLookOverride = parsedOverride;
      else if (parsedOverride === undefined) pkg.warnings.push(`Shot ${shotNumber}: filmLookOverride "${filmOverride}" was not understood. Write "off" or "strength 90", with a reason after a bar: "off | flashback".`);
    }
    const override = text(fields.creativeDNAOverride);
    if (override) {
      const pairs = override.split(',').map((part) => part.split(':').map((piece) => piece.trim())).filter((pair) => pair.length === 2 && pair[0] && pair[1]);
      // A pair the app does not accept is said here and left out; before, one wrong value made the whole shot fail after the import (APP-276).
      const parsed: Record<string, string> = {};
      for (const [key, value] of pairs) {
        try {
          if (key in cleanCreativeDNAFields({ [key]: value })) parsed[key] = value;
          else pkg.warnings.push(`Shot ${shotNumber}: creativeDNAOverride "${key}: ${value}" was left out (${key} is not a Creative DNA field).`);
        }
        catch (error) { pkg.warnings.push(`Shot ${shotNumber}: creativeDNAOverride "${key}: ${value}" was left out (${(error as Error).message.replace(/\.$/, '')}).`); }
      }
      if (Object.keys(parsed).length) shot.creativeDNAOverride = parsed;
    }
    // Sources cited by this shot join the project's research sources.
    for (const line of block) {
      const cells = line.split('|').map((cell) => cell.trim());
      if (/^https?:\/\//i.test(cells[0] || '')) addSource(pkg, cells[0], cells[1], cells[2]);
    }
    pkg.shots.push(shot);
  });
  pkg.shots.sort((a, b) => a.shot - b.shot);
  if (unknown.size) pkg.warnings.push(`Codes used by shots but not defined in the bible: ${[...unknown].sort().join(', ')}.`);
  const declared = /(\d+)[ \t]+shots?\b(?!\s*:)/i.exec(lines.slice(0, 12).join('\n'));
  if (declared && Number(declared[1]) !== pkg.shots.length) pkg.warnings.push(`The shots file says ${declared[1]} shots but ${pkg.shots.length} were found.`);
};

const parseBrief = (body: string, pkg: ParsedProjectPackage) => {
  const fields = readTracked('Brief', body.split('\n'));
  // The generator marks a value it filled in itself "(default)"; the mark is not part of the value.
  const unmarked = (value: string) => value.replace(/\s*\(default[^)]*\)\s*$/i, '').trim();
  for (const [key, value] of Object.entries(fields)) { const cleaned = unmarked(text(value) || ''); if (cleaned) pkg.brief[key] = cleaned; }
};

const parseResearch = (body: string, pkg: ParsedProjectPackage) => {
  for (const rows of readTables(body.split('\n'))) for (const row of rows) if ('url' in row) addSource(pkg, row.url, row.title, row.tags);
};

/** Read the files of a package. Files that are not recognised are reported, never guessed at. */
export const parseProjectPackage = (files: PackageFile[]): ParsedProjectPackage => {
  const pkg: ParsedProjectPackage = { files: {}, brief: {}, story: {}, world: {}, references: [], creativeDNA: {}, researchSources: [], reels: [], shots: [], extraAssets: [], extraDocuments: [], warnings: [] };
  const tracker: Tracked[] = [];
  activeTracker = tracker;
  const byKind = new Map<PackageFileKind, PackageFile>();
  for (const file of files) {
    // A file in an Extras folder that is not the YouTube sheet is a finished extra of the builder (its name must not be read as a brief or a shots file).
    if (isExtrasFolderFile(file.name) && !isYoutubeSheet(file)) {
      const doc = parseExtraDocument(file.name, file.text);
      if (!doc) pkg.warnings.push(`"${file.name}" has no section with text that could be read as an extra and was skipped.`);
      else if (pkg.extraDocuments.some((entry) => entry.id === doc.id)) pkg.warnings.push(`"${file.name}" is a second file for the extra "${doc.name}" and was skipped.`);
      else pkg.extraDocuments.push(doc);
      continue;
    }
    const kind = classifyPackageFile(file);
    // The generator writes a report of its own checks next to the package; it is not part of the package, and a warning for it on every import is noise.
    if (!kind && /^6_Push_Report\.md$/i.test(file.name)) continue;
    if (!kind) { pkg.warnings.push(`"${file.name}" was not recognised as a brief, research, bible, script or shots file and was skipped.`); continue; }
    if (byKind.has(kind)) { pkg.warnings.push(`"${file.name}" is a second ${kind} file and was skipped; "${byKind.get(kind)!.name}" is used.`); continue; }
    byKind.set(kind, file);
    pkg.files[kind] = file.name;
  }
  const body = (kind: PackageFileKind) => (byKind.has(kind) ? stripBom(byKind.get(kind)!.text) : undefined);
  const registry: Registry = new Map();

  const brief = body('brief');
  if (brief) parseBrief(brief, pkg);
  const bible = body('bible');
  if (bible) parseBible(bible, pkg, registry);
  const research = body('research');
  if (research) parseResearch(research, pkg);
  const script = body('script');
  if (script?.trim()) pkg.story.script = script.trim();
  const shots = body('shots');
  if (shots) parseShots(shots, pkg, registry);
  const youtube = body('youtube');
  if (youtube) {
    const details = parsePublishDetails(youtube);
    if (details) pkg.story.publishDetails = details;
    else pkg.warnings.push(`"${byKind.get('youtube')!.name}" has no title, description, tags or settings sections that could be read.`);
  }
  const unknownPresets: Array<{ shot: number; field: ShotPresetField; value: string }> = [];
  for (const shot of pkg.shots) {
    const presets = normalizeShotPresetFields(shot);
    Object.assign(shot, presets.patch);
    for (const entry of presets.unknown) unknownPresets.push({ shot: shot.shot, ...entry });
  }
  pkg.warnings.push(...describeUnknownPresets(unknownPresets));
  activeTracker = null;
  reportUnread(tracker, pkg);

  // The brief fills what the bible left open.
  if (!pkg.story.title && pkg.brief.topic) pkg.story.title = pkg.brief.topic;
  if (!pkg.story.selectedStyle && pkg.brief.visualStyle) pkg.story.selectedStyle = pkg.brief.visualStyle;
  if (pkg.brief.audience) pkg.story.targetAudience = pkg.brief.audience;
  if (!pkg.story.productionFormat && (PRODUCTION_FORMAT_IDS as string[]).includes(pkg.brief.productionFormat)) pkg.story.productionFormat = pkg.brief.productionFormat;
  // The Setup lines of the brief (step 0 of the generator): the video size when the bible has none, chaining long shots, and how the music is mixed.
  const setupWarn = (key: string, message: string) => pkg.warnings.push(`1_Brief.md: ${key} "${pkg.brief[key]}" ${message}, so it was not imported.`);
  if (pkg.brief.videoResolution) {
    if (!(VIDEO_RESOLUTION_LADDER as readonly string[]).includes(pkg.brief.videoResolution)) setupWarn('videoResolution', `is not one of ${VIDEO_RESOLUTION_LADDER.join(', ')}`);
    else if (!pkg.story.videoResolution) pkg.story.videoResolution = pkg.brief.videoResolution;
  }
  const yesNo = (key: string): boolean | undefined => {
    const value = (pkg.brief[key] || '').toLowerCase();
    if (!value) return undefined;
    if (value === 'yes' || value === 'no') return value === 'yes';
    setupWarn(key, 'is not yes or no');
    return undefined;
  };
  const inRange = (key: string, max: number): number | undefined => {
    const raw = pkg.brief[key];
    if (!raw) return undefined;
    const value = Number(raw);
    if (Number.isFinite(value) && value >= 0 && value <= max) return value;
    setupWarn(key, `is not a number from 0 to ${max}`);
    return undefined;
  };
  const chain = yesNo('chainLongShots');
  if (chain !== undefined) pkg.story.chainLongShots = chain;
  const level = inRange('musicVolume', 100);
  const duck = yesNo('musicDuck');
  const fadeIn = inRange('musicFadeIn', 30);
  const fadeOut = inRange('musicFadeOut', 30);
  const musicMix = drop({ volume: level === undefined ? undefined : level / 100, duck, fadeInSeconds: fadeIn, fadeOutSeconds: fadeOut });
  if (Object.keys(musicMix).length) pkg.story.musicMix = musicMix;

  // Cross-checks a person would otherwise find only after generating.
  const names = new Set<string>();
  for (const reference of pkg.references) {
    const key = `${reference.type}:${reference.name.toLowerCase()}`;
    if (names.has(key)) pkg.warnings.push(`Two ${reference.type} entries are named "${reference.name}"; they will be merged into one.`);
    names.add(key);
  }
  if (pkg.shots.length && typeof pkg.story.script === 'string') {
    const sluglines = pkg.story.script.split('\n').filter((line) => SLUGLINE.test(line)).length;
    const scenes = new Set(pkg.shots.map((shot) => shot.sceneNumber).filter((value) => value !== undefined)).size;
    if (sluglines && scenes && sluglines !== scenes) pkg.warnings.push(`The script has ${sluglines} scene headings but the shots cover ${scenes} scenes; scene numbers may not line up.`);
  }
  if (pkg.shots.length && !pkg.references.length) pkg.warnings.push('Shots were found but no bible, so shots are not linked to characters or places.');
  // Ids the editor keeps as written and ignores when it does not know them: said here, so a wrong one is not lost silently (APP-276).
  const movementIds = new Set(CAMERA_MOVEMENT_PRESETS.map((preset) => preset.id));
  const packagePersonas = new Set(((pkg.story.directorPersonas as Array<{ id: string }> | undefined) || []).map((persona) => persona.id.toLowerCase()));
  for (const shot of pkg.shots) {
    const say = (field: string, value: string, hint: string) => pkg.warnings.push(`Shot ${shot.shot}: ${field} "${value}" is not ${hint}, so the editor will ignore it.`);
    for (const [field, options] of [['focusStyle', FOCUS_OPTIONS], ['cameraStability', STABILITY_OPTIONS], ['cameraPace', PACE_OPTIONS]] as const) {
      const value = shot[field];
      if (typeof value === 'string' && value && !options.some((option) => option.id === value)) say(field, value, `one of ${options.filter((option) => option.id !== 'none').map((option) => option.id).join(', ')}`);
    }
    const second = shot.cameraMovementPreset2;
    if (typeof second === 'string' && second && !movementIds.has(second) && !/^custom-movement-\S+$/.test(second)) say('cameraMovementPreset2', second, 'a camera movement id of the app (see project_list_presets)');
    const persona = shot.directorPersonaOverride;
    if (typeof persona === 'string' && persona && !DIRECTOR_PERSONA_IDS.includes(persona) && !packagePersonas.has(persona.toLowerCase())) say('directorPersonaOverride', persona, `one of ${DIRECTOR_PERSONA_IDS.filter((id) => id !== 'none').join(', ')} or a persona of this package (a persona the project already has also works)`);
  }
  if (!byKind.size) pkg.warnings.push('No project files were recognised.');
  return pkg;
};

// ---------------------------------------------------------------------------
// Preview

export type ProjectPackageSummary = {
  title?: string;
  scriptWords: number;
  characters: number; environments: number; props: number;
  newReferences: number; updatedReferences: number;
  shots: number; scenes: number; narratedShots: number; newShots: number; updatedShots: number;
  /** Shots of the project that the package no longer has: `was` is their number now, `shot` the number they would be kept under. */
  goneShots: Array<{ was: number; shot: number; label: string; line: string; media: ShotMediaKind[] }>;
  /** Shots that hold pictures, clips or recordings and get another spoken line. */
  changedLines: Array<{ shot: number; before: string; after: string; media: ShotMediaKind[] }>;
  chapters: number; sources: number; glossaryTerms: number; extraAssets: number;
  /** Sound notes the import applies to shots (music cues, sound effect or ambience cues, planned transitions) and the moodboard notes of the bible (APP-253). */
  musicCues: number; sfxCues: number; plannedTransitions: number; moodboardNotes: number;
  /** Shots that carry a Leave out line (what their picture must not show, APP-248). */
  leaveOuts: number;
  /** The film look the file sets, in words (APP-150), and how many shots carry their own film look setting. */
  filmLook?: string; filmLookOverrides: number;
  /** Story fields the import will replace with a different value (before and after). */
  overwrites: Array<{ field: string; before: string; after: string }>;
  replacesScript: boolean;
  /** Reference images and shot frames that do not exist yet once the package is applied. */
  missingReferenceImages: number; missingShotImages: number;
  /** The names of the finished extras the package carries (they go to the Publishing tab). */
  extras: string[];
};

const OVERWRITE_FIELDS = ['title', 'logline', 'selectedStyle', 'targetAudience', 'productionFormat', 'directorPersona'] as const;
const clip = (value: string) => (value.length > 160 ? `${value.slice(0, 157)}...` : value);

/** Story fields the import will replace with a different value, shown before and after. */
export const describeOverwrites = (pkg: ParsedProjectPackage, state?: ProjectPackageState): Array<{ field: string; before: string; after: string }> => {
  const out: Array<{ field: string; before: string; after: string }> = [];
  if (!state) return out;
  for (const field of OVERWRITE_FIELDS) {
    const after = pkg.story[field];
    const before = (state.storyBible as Record<string, unknown>)[field];
    if (typeof after !== 'string' || !after.trim() || typeof before !== 'string' || !before.trim()) continue;
    if (before.trim() !== after.trim()) out.push({ field, before: clip(before.trim()), after: clip(after.trim()) });
  }
  return out;
};

export const summarizeProjectPackage = (pkg: ParsedProjectPackage, state?: ProjectPackageState): ProjectPackageSummary => {
  const existing = state?.references || [];
  const matched = pkg.references.map((reference) => findReference(existing, { name: reference.name, type: reference.type }));
  const plan = planShotImport(state?.shotPrompts || [], pkg.shots);
  const changedLines = pkg.shots.flatMap((input) => {
    const shot = plan.matches.get(input.shot);
    const before = shot?.voiceoverText?.trim();
    const after = typeof input.voiceoverText === 'string' ? input.voiceoverText.trim() : '';
    const media = shot ? shotMediaKinds(shot) : [];
    return before && after && before.replace(/\s+/g, ' ') !== after.replace(/\s+/g, ' ') && media.length ? [{ shot: input.shot, before, after, media }] : [];
  });
  const script = typeof pkg.story.script === 'string' ? pkg.story.script : '';
  return {
    title: typeof pkg.story.title === 'string' ? pkg.story.title : undefined,
    scriptWords: script ? script.trim().split(/\s+/).length : 0,
    characters: pkg.references.filter((reference) => reference.type === 'character').length,
    environments: pkg.references.filter((reference) => reference.type === 'environment').length,
    props: pkg.references.filter((reference) => reference.type === 'prop' || reference.type === 'product').length,
    newReferences: matched.filter((hit) => !hit).length,
    updatedReferences: matched.filter(Boolean).length,
    shots: pkg.shots.length,
    scenes: new Set(pkg.shots.map((shot) => shot.sceneNumber).filter((value) => value !== undefined)).size,
    narratedShots: pkg.shots.filter((shot) => typeof shot.voiceoverText === 'string' && shot.voiceoverText).length,
    newShots: pkg.shots.filter((shot) => !plan.matches.has(shot.shot)).length,
    updatedShots: pkg.shots.filter((shot) => plan.matches.has(shot.shot)).length,
    goneShots: pkg.shots.length ? plan.gone.map(({ shot, number }) => ({ was: shot.shot, shot: number, label: shot.shotLabel || '', line: shot.voiceoverText || '', media: shotMediaKinds(shot) })) : [],
    changedLines,
    chapters: pkg.reels.length,
    sources: pkg.researchSources.length,
    glossaryTerms: Array.isArray(pkg.world.glossary) ? pkg.world.glossary.length : 0,
    extraAssets: pkg.extraAssets.length,
    musicCues: pkg.shots.filter((shot) => typeof shot.musicCue === 'string' && shot.musicCue.trim()).length,
    sfxCues: pkg.shots.filter((shot) => typeof shot.sfxCue === 'string' && shot.sfxCue.trim()).length,
    plannedTransitions: pkg.shots.filter((shot) => typeof shot.plannedTransition === 'string' && shot.plannedTransition.trim()).length,
    leaveOuts: pkg.shots.filter((shot) => typeof shot.leaveOut === 'string' && shot.leaveOut.trim()).length,
    moodboardNotes: pkg.story.moodboardNotes && typeof pkg.story.moodboardNotes === 'object'
      ? Object.values(pkg.story.moodboardNotes as Record<string, unknown>).filter((note) => typeof note === 'string' && note.trim()).length
      : 0,
    filmLook: pkg.story.filmLook && typeof pkg.story.filmLook === 'object' ? describeFilmLook(pkg.story.filmLook as Parameters<typeof describeFilmLook>[0]) : undefined,
    filmLookOverrides: pkg.shots.filter((shot) => shot.filmLookOverride).length,
    replacesScript: Boolean(script && state?.storyBible.script?.trim() && state.storyBible.script.trim() !== script),
    missingReferenceImages: pkg.references.filter((reference, index) => !reference.voiceOnly && !matched[index]?.imageUrl).length,
    missingShotImages: pkg.shots.filter((shot) => !plan.matches.get(shot.shot)?.imageUrl).length,
    overwrites: describeOverwrites(pkg, state),
    extras: (pkg.extraDocuments ?? []).map((doc) => doc.name),
  };
};

// ---------------------------------------------------------------------------
// Apply

const DEFAULT_DNA: CreativeDNAProfile = { directorMode: 'documentary', emotionalVector: 'restrained', pacingMode: 'measured', characterEnergy: 'stoic', cameraBehavior: 'locked', editRhythm: 'invisible', lightingIntent: 'natural' };
const EXTRA_ASSET_CATEGORIES: ExtraAsset['category'][] = ['poster', 'thumbnail', 'social_media', 'promo', 'custom'];
const REEL_COLORS = ['#a78bfa', '#f59e0b', '#34d399', '#f472b6', '#60a5fa'];
const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Puts each note on the Moodboard as a sticky note in its category; an earlier import of the same note is updated, not repeated. */
export const applyMoodboardNotes = (current: CategorizedMoodboard | undefined, notes: Record<string, string>, stamp: number): CategorizedMoodboard => {
  const board: CategorizedMoodboard = current ? { ...current, items: [...current.items] } : createDefaultCategorizedMoodboard();
  Object.entries(notes).forEach(([categoryId, text], index) => {
    const label = board.categories.find((category) => category.id === categoryId)?.label || categoryId;
    const existing = board.items.findIndex((item) => item.id === `mood-note-import-${categoryId}`);
    if (existing >= 0) { board.items[existing] = { ...board.items[existing], text }; return; }
    board.items.push({
      id: `mood-note-import-${categoryId}`, kind: 'note', text, label: `${label} (from the script files)`, categoryId,
      createdAt: new Date(stamp).toISOString(),
      layout: { x: (index % 4) * 300, y: Math.floor(index / 4) * 190, width: 280, height: 170, zIndex: board.items.length + 1 },
    });
  });
  return board;
};

export type ApplyPackageOptions = {
  /** Drop shots the package does not list (default: keep them). */
  replaceShots?: boolean;
  now?: () => number;
  /** The run the package came from (step 7 of the Script Generator), written on its finished extras. */
  fromRun?: string;
};

/**
 * Merge a parsed package into a project. Existing references are matched by name, and shots by scene and line (by number for a
 * package without scene headings; see shotMatch.ts), so generated images survive a re-import; only fields the package sets change.
 */
export const applyProjectPackage = (state: ProjectPackageState, pkg: ParsedProjectPackage, options: ApplyPackageOptions = {}) => {
  const now = options.now || Date.now;
  let counter = 0;
  const makeId = (prefix: string) => `${prefix}-import-${now()}-${(counter += 1)}`;
  const skipped: string[] = [];
  let storyBible: StoryBible = { ...state.storyBible };

  // Story
  const storyFields = ['title', 'logline', 'script', 'selectedStyle', 'targetAudience', 'productionFormat', 'directorPersona', 'directorPersonaPrompt', 'midjourneyParams', 'projectType', 'projectGroup', 'projectSubgroup', 'plotBeats', 'audienceAnalysis', 'commercialSubject', 'videoResolution', 'projectLanguage'] as const;
  for (const field of storyFields) {
    const value = pkg.story[field];
    if (typeof value === 'string' && value) (storyBible as Record<string, unknown>)[field] = value;
  }
  // Chaining long shots and the music mix come from the Setup lines of the brief; a mix is merged over what the project has.
  if (typeof pkg.story.chainLongShots === 'boolean') storyBible.chainLongShots = pkg.story.chainLongShots;
  if (pkg.story.musicMix && typeof pkg.story.musicMix === 'object') storyBible.musicMix = { ...(storyBible.musicMix || {}), ...(pkg.story.musicMix as NonNullable<StoryBible['musicMix']>) };
  // The project's director personas are merged by id, the persona presets by name; the ones the project already has stay.
  if (Array.isArray(pkg.story.directorPersonas) && pkg.story.directorPersonas.length) {
    const have = [...(state.storyBible.directorPersonas || [])];
    for (const persona of pkg.story.directorPersonas as Array<{ id: string; label: string; summary: string; prompt: string }>) {
      const at = have.findIndex((entry) => entry.id === persona.id);
      if (at >= 0) have[at] = persona; else have.push(persona);
    }
    storyBible.directorPersonas = have;
  }
  if (Array.isArray(pkg.story.directorPersonaPresets) && pkg.story.directorPersonaPresets.length) {
    const have = [...(state.storyBible.directorPersonaPresets || [])];
    for (const preset of pkg.story.directorPersonaPresets as Array<{ label: string; directorPersonaId: string; cameraPresetId: string; lensPresetId: string; lightingPresetId: string }>) {
      const at = have.findIndex((entry) => sameName(entry.label, preset.label));
      if (at >= 0) have[at] = { ...have[at], ...preset }; else have.push({ id: makeId('stack'), ...preset });
    }
    storyBible.directorPersonaPresets = have;
  }
  if (pkg.story.publishDetails && typeof pkg.story.publishDetails === 'object') {
    const incoming = pkg.story.publishDetails as PublishDetails;
    const earlier = state.storyBible.publishDetails;
    // A title the user already picked stays chosen.
    storyBible.publishDetails = { ...incoming, chosenTitle: earlier?.chosenTitle || incoming.chosenTitle };
  }
  if (pkg.extraDocuments?.length) {
    // A finished extra of the same file is replaced where it stood; the others stay.
    const madeAt = new Date(now()).toISOString();
    const incoming: ExtraDocument[] = pkg.extraDocuments.map((doc) => ({ ...doc, madeAt, ...(options.fromRun ? { fromRun: options.fromRun } : {}) }));
    storyBible.extraDocuments = mergeExtraDocuments(state.storyBible.extraDocuments, incoming);
  }
  if (pkg.story.moodboardNotes && typeof pkg.story.moodboardNotes === 'object') {
    storyBible.categorizedMoodboard = applyMoodboardNotes(storyBible.categorizedMoodboard, pkg.story.moodboardNotes as Record<string, string>, now());
  }
  if (typeof pkg.story.styleWeight === 'number') storyBible.styleWeight = Math.max(0, Math.min(1000, pkg.story.styleWeight));
  if (pkg.story.filmLook && typeof pkg.story.filmLook === 'object') {
    // A locked project film look is not replaced by a file.
    if (normalizeFilmLook(state.storyBible.filmLook).locked) skipped.push('Film look: the project film look is locked, so the film look of the file was not imported.');
    else storyBible.filmLook = normalizeFilmLook(pkg.story.filmLook as Parameters<typeof normalizeFilmLook>[0]);
  }
  const previousScript = state.storyBible.script;
  if (typeof pkg.story.script === 'string' && previousScript?.trim() && previousScript !== pkg.story.script) {
    storyBible.scriptRevisions = [
      ...((state.storyBible.scriptRevisions || []) as ScriptRevision[]),
      { id: makeId('rev'), label: 'Before file import', createdAt: new Date(now()).toISOString(), script: previousScript },
    ].slice(-20);
  }

  // World
  if (Object.keys(pkg.world).length) storyBible.worldbuilding = mergeWorld(storyBible.worldbuilding, pkg.world, makeId);

  // Creative DNA
  if (Object.keys(pkg.creativeDNA).length) {
    try {
      storyBible.creativeDNA = { ...DEFAULT_DNA, ...(storyBible.creativeDNA || {}), ...cleanCreativeDNAFields(pkg.creativeDNA) };
    } catch (error) { skipped.push(`Creative DNA: ${(error as Error).message}`); }
  }

  // Research sources
  if (pkg.researchSources.length) {
    const sources = [...(storyBible.researchSources || [])];
    for (const source of pkg.researchSources) {
      const index = sources.findIndex((entry) => entry.url === source.url);
      if (index >= 0) sources[index] = { ...sources[index], ...drop({ title: source.title, tags: source.tags }) };
      else sources.push({ id: makeId('source'), url: source.url, title: source.title || source.url, tags: source.tags, addedAt: new Date(now()).toISOString() });
    }
    storyBible.researchSources = sources;
  }

  // References
  let references = state.references;
  let shotPrompts = state.shotPrompts;
  let createdReferences = 0;
  let updatedReferences = 0;
  for (const { code: _code, ...input } of pkg.references) {
    try {
      const { outfitEntries, ageVariantEntries, ...referenceInput } = input as Record<string, unknown>;
      let result = upsertReference(references, referenceInput as typeof input, () => makeId('ref'));
      references = result.references;
      // Wardrobe and age variants (APP-271): outfits by name (merged with the ones the character has), age variants by label.
      if (Array.isArray(outfitEntries) || Array.isArray(ageVariantEntries)) {
        let character = result.reference;
        if (Array.isArray(outfitEntries)) character = { ...character, outfits: upsertOutfits(character, outfitEntries as Array<Record<string, unknown>>, () => makeId('outfit')).outfits };
        if (Array.isArray(ageVariantEntries)) {
          const variants = [...(character.ageVariants || [])];
          for (const entry of ageVariantEntries as Array<{ label: string; age: number }>) {
            const at = variants.findIndex((v) => v.label.toLowerCase() === entry.label.toLowerCase() || v.age === entry.age);
            if (at >= 0) variants[at] = { ...variants[at], label: entry.label, age: entry.age };
            else variants.push({ id: makeId('age'), label: entry.label, age: entry.age });
          }
          character = { ...character, ageVariants: variants };
        }
        references = references.map((ref) => (ref.id === character.id ? character : ref));
        result = { ...result, reference: character };
      }
      if (result.created) createdReferences += 1; else updatedReferences += 1;
      if (result.reference.type === 'character' && result.reference.voiceOnly) shotPrompts = dropContextOfReference(shotPrompts, result.reference);
    } catch (error) { skipped.push(`${input.name}: ${(error as Error).message}`); }
  }

  // Shots (the voice is linked by reference id in the app)
  let touchedShots = 0;
  if (pkg.shots.length) {
    const inputs = pkg.shots.map(({ voiceCharacterName, outfitPickNames, ...shot }) => {
      const voice = voiceCharacterName ? findReference(references, { name: voiceCharacterName, type: 'character' }) : undefined;
      // "Meera = Festival wrap" becomes { <Meera's id>: <the id of her outfit named Festival wrap> }; one that does not resolve is reported.
      const outfitSelections: Record<string, string> = {};
      for (const pick of (Array.isArray(outfitPickNames) ? outfitPickNames : []) as Array<{ character: string; outfit: string }>) {
        const character = findReference(references, { name: pick.character, type: 'character' });
        const outfit = character?.outfits?.find((o) => o.name.toLowerCase() === pick.outfit.toLowerCase());
        if (character && outfit) outfitSelections[character.id] = outfit.id;
        else skipped.push(`Shot ${shot.shot}: ${pick.character} has no outfit named "${pick.outfit}", so the choice was not imported.`);
      }
      const base = voice ? { ...shot, voiceCharacterId: voice.id } : shot;
      return Object.keys(outfitSelections).length ? { ...base, outfitSelections } : base;
    });
    const valid: Array<Record<string, unknown>> = [];
    for (const input of inputs) {
      try { upsertShots([], [input]); valid.push(input); } catch (error) { skipped.push(`Shot ${input.shot}: ${(error as Error).message}`); }
    }
    // replaceShots drops the shots the package does not list; the ones it lists are merged, so they keep their pictures and clips
    // (upsertShots' own replace starts from an empty list, which is what ScriptFlow's "Replace shots" wants; tracker GEN-035).
    // The project's shots first take the numbers of the package shots they are (by scene and line, audit F-0098), so merging by number is right.
    const plan = planShotImport(shotPrompts, valid);
    const result = upsertShots(plan.shots, valid, false);
    shotPrompts = options.replaceShots === true ? result.shots.filter((shot) => result.touched.includes(shot.shot)) : result.shots;
    touchedShots = result.touched.length;
  }

  // Chapters
  let sceneWall = state.sceneWall;
  if (pkg.reels.length) {
    const reels: SceneWallReel[] = [...(sceneWall?.reels || [])];
    for (const reel of pkg.reels) {
      const index = reels.findIndex((entry) => sameName(entry.name, reel.name));
      const sceneRange = { start: reel.sceneStart, end: reel.sceneEnd };
      if (index >= 0) reels[index] = { ...reels[index], sceneRange };
      else reels.push({ id: makeId('reel'), name: reel.name, index: reels.length, sceneRange, color: REEL_COLORS[reels.length % REEL_COLORS.length] });
    }
    sceneWall = { ...(sceneWall || { scenes: [] }), reels } as SceneWallState;
  }

  // Extra deliverables: remap pre-existing links if this import renumbered shots, before merging package links that already use the new numbers (APP-1214).
  if (state.shotPrompts.length && shotPrompts.length && storyBible.extraAssets) {
    const nowById = new Map<string, number>();
    for (const shot of shotPrompts) if (shot.shotId) nowById.set(shot.shotId, shot.shot);
    const shotChanges = new Map<number, number>();
    for (const shot of state.shotPrompts) {
      if (!shot.shotId) continue;
      const now = nowById.get(shot.shotId);
      if (now !== undefined && now !== shot.shot) shotChanges.set(shot.shot, now);
    }
    if (shotChanges.size > 0 && Array.isArray(storyBible.extraAssets.assets)) {
      storyBible.extraAssets = {
        ...storyBible.extraAssets,
        assets: storyBible.extraAssets.assets.map((entry) => {
          if (!Array.isArray(entry.linkedShotNumbers)) return entry;
          const mapped = entry.linkedShotNumbers.map((num) => (shotChanges.has(num) ? shotChanges.get(num)! : num));
          return mapped.some((num, idx) => num !== entry.linkedShotNumbers![idx]) ? { ...entry, linkedShotNumbers: mapped } : entry;
        }),
      };
    }
  }
  if (pkg.extraAssets.length) {
    const assets = [...(storyBible.extraAssets?.assets || [])];
    for (const asset of pkg.extraAssets) {
      const category = asset.category as ExtraAsset['category'];
      if (!EXTRA_ASSET_CATEGORIES.includes(category)) { skipped.push(`Extra "${asset.name}": category "${asset.category}" is not one the app knows.`); continue; }
      // A linked concept is written as a bible code or as a name; the app stores the reference id.
      const linkedConceptIds = asset.linkedConceptNames
        ?.map((key) => pkg.references.find((ref) => ref.code?.toUpperCase() === key.toUpperCase())?.name || key)
        .map((name) => references.find((ref) => sameName(ref.name, name))?.id)
        .filter((id): id is string => Boolean(id));
      const patch = drop({ linkedConceptIds: linkedConceptIds?.length ? linkedConceptIds : undefined, linkedShotNumbers: asset.linkedShotNumbers, linkedScriptExcerpt: asset.linkedScriptExcerpt, aspectRatio: asset.aspectRatio });
      const index = assets.findIndex((entry) => entry.category === category && sameName(entry.name, asset.name));
      if (index >= 0) assets[index] = { ...assets[index], ...patch };
      else assets.push({ id: makeId('asset'), category, name: asset.name, imageUrl: null, createdAt: new Date(now()).toISOString(), ...patch } as unknown as ExtraAsset);
    }
    // The YouTube file's thumbnail prompt is the picture brief for a thumbnail that has none of its own.
    const thumbnailBrief = (storyBible.publishDetails as PublishDetails | undefined)?.thumbnailPrompt?.trim();
    if (thumbnailBrief) {
      let given = false;
      for (let index = 0; index < assets.length && !given; index += 1) {
        if (assets[index].category === 'thumbnail' && !assets[index].description?.trim()) { assets[index] = { ...assets[index], description: thumbnailBrief }; given = true; }
      }
    }
    storyBible.extraAssets = { ...(storyBible.extraAssets || {}), assets };
  }

  return {
    state: { storyBible, references, shotPrompts, sceneWall } as ProjectPackageState,
    report: { createdReferences, updatedReferences, shots: touchedShots, skipped },
  };
};
