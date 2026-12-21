// Step 3 of a run, the production bible: the text of 3_Production_Bible.md in the generator's layout, the checks the screen shows (the
// generator's own checker on the rendered text, plus the narrator-voice rule), the prompts for each section and the strict reading of the
// model's answers. Plain functions only (they run under node's test runner).

import { briefToText, type Brief } from './brief.ts';
import {
  BASICS_FIELDS, CHARACTER_FIELDS, CHARACTER_KEYS, COMMERCIAL_SUBJECT_IDS, DNA_FIELDS, SCRIPT_LENGTHS, FILM_LOOK_FIELDS, GLOSSARY_EXTRA_FIELDS, LOOK_FIELDS, LORE_CATEGORIES, MOODBOARD_KEYS, PRE_PUSH_CHECKLIST, PROP_FIELDS, TIMES_OF_DAY, UNIVERSE_FIELDS,
  WORLD_LISTS, type WorldListKey,
} from './bibleFields.ts';
import { FILM_LOOKS } from '../data/filmLookData.ts';
import { resolveFilmLookId } from '../services/filmLook.ts';
import { languageForName } from '../services/narratorSuggestion.ts';
import { parseFilmLookFields } from '../services/filmLookPackage.ts';
import { formatAgeVariants, formatOutfits, parseAgeVariants, parseOutfits } from '../services/characterWardrobe.ts';
import { checkProject, type CheckContext } from './checker/index.ts';
import { researchModeOf, researchOf, researchToText } from './research.ts';
import { bibleRulesForPart } from './nicheRules.ts';
import type { Bible, BibleCharacter, BibleEnvironment, BibleProp, Niche, Research, ResearchSource, Run, Structure, WorldRow } from './types.ts';
import { slugify } from './types.ts';

const PRODUCTION_FORMATS = ['feature', 'short', 'microdrama', 'commercial', 'music-video', 'documentary', 'social', 'explainer', 'audiobook', 'animated-series', 'podcast', 'corporate', 'game-trailer', 'arch-viz', 'travel', 'devotional'];
const keyed = (keys: string[]): Record<string, string> => Object.fromEntries(keys.map((key) => [key, '']));

export const emptyBible = (): Bible => ({
  basics: keyed(BASICS_FIELDS.map((f) => f.key)),
  moodboard: keyed(MOODBOARD_KEYS),
  universe: keyed(UNIVERSE_FIELDS.map((f) => f.key)),
  glossary: [],
  mapNote: '',
  factionsSummary: '',
  places: [],
  characters: [],
  props: [],
  look: keyed([...LOOK_FIELDS, ...FILM_LOOK_FIELDS].map((f) => f.key)),
  dna: keyed(DNA_FIELDS.map((f) => f.key)),
});

export const worldOf = (bible: Bible): Record<WorldListKey, WorldRow[]> => ({ regions: bible.world?.regions ?? [], factions: bible.world?.factions ?? [], spots: bible.world?.spots ?? [], looks: bible.world?.looks ?? [], personas: bible.world?.personas ?? [], stacks: bible.world?.stacks ?? [] });

/** A World list as a markdown table: the keys of its field definitions are the columns. */
const worldTable = (key: WorldListKey, rows: WorldRow[]): string[] => {
  const defs = WORLD_LISTS[key];
  return [`| ${defs.map((d) => `\`${d.key}\``).join(' | ')} |`, `|${defs.map(() => '---').join('|')}|`, ...rows.map((row) => `| ${defs.map((d) => cell(row[d.key] ?? '')).join(' | ')} |`)];
};

const cell = (text: string): string => text.replace(/\|/g, '/').replace(/\s*\n\s*/g, ' ').trim();
const line = (text: string): string => text.replace(/```/g, "'''").replace(/\s*\n\s*/g, ' ').trim();
const cap = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1);

/** The narrator's block, made from the brief. A narrator who is never seen is still a character; the voice word comes from the brief. */
export const narratorCharacter = (brief: Brief): BibleCharacter => {
  const voice = (brief.narratorVoice || 'man').toLowerCase();
  const language = (brief.narrationLanguage || 'English').split(/\s+/)[0];
  const fields = Object.fromEntries(CHARACTER_KEYS.map((key) => [key, ''])) as Record<string, string>;
  Object.assign(fields, {
    id: 'CH-NARRATOR', name: 'Narrator', description: `An unseen ${voice} who narrates the film; never shown on screen.`, prompt: 'voice-only narrator; not depicted on screen',
    backstory: "Invented for this film as the storyteller's voice; not a real person.", characterGoals: 'Tell the story clearly and keep each point easy to follow.',
    characterArc: 'Moves from a clear opening to a calm close.', personalityNotes: 'Warm, patient, clear.', voiceNotes: `${cap(voice)}, warm adult voice, unhurried.`,
    speechStyle: `clear, unhurried, ${language}`, gestureNotes: 'Not shown on screen.', doDontRules: 'Do keep every line clear and in the narration language. Don\'t rush the listener.',
    designNotes: 'No visual design — voice only.', consistencyNotes: 'Same voice in every narrated shot.', baseReferenceMode: 'auto', characterPerspective: 'auto', characterBackground: 'auto', tags: 'narrator',
  });
  return { id: 'CH-NARRATOR', fields };
};

/** A new bible for a run: the title, look and format from the brief, and the narrator. */
const LENGTH_OF_FORMAT: Record<string, string> = { explainer: 'explainer', corporate: 'explainer', documentary: 'documentary-treatment', commercial: 'commercial', microdrama: 'micro-drama', social: 'social-short', audiobook: 'audiobook', feature: 'feature', short: 'short', 'music-video': 'short', 'animated-series': 'series-pilot', 'game-trailer': 'trailer', 'arch-viz': 'short', travel: 'short', devotional: 'short' };

export const defaultBible = (run: Pick<Run, 'name' | 'brief'>): Bible => {
  const bible = emptyBible();
  bible.basics.title = run.brief.topic.trim().split(/\s+/).slice(0, 10).join(' ') || run.name;
  bible.basics.directorPersona = 'None';
  bible.basics.selectedStyle = run.brief.visualStyle || '';
  bible.basics.productionFormat = run.brief.productionFormat || '';
  // The Script page's length type follows the production format, and the project is filed under the niche; both can be changed (APP-274).
  bible.basics.projectType = LENGTH_OF_FORMAT[run.brief.productionFormat ?? ''] ?? '';
  bible.basics.projectGroup = run.brief.niche || '';
  // The language of the film starts from the narration language of the brief (Project Setup's language, plan 100); empty when the brief names one the app does not know.
  bible.basics.projectLanguage = languageForName(run.brief.narrationLanguage)?.code ?? '';
  // The video size of the Setup lines (step 0) is also the project size of the bible.
  bible.basics.videoResolution = run.brief.videoResolution || '';
  // A brief that names one complete look by its id or name starts the film look block with it; a longer wish is for the AI draft or the form.
  const wantedLook = resolveFilmLookId(run.brief.filmLook, 'complete');
  if (wantedLook) bible.look.filmLook = FILM_LOOKS.find((look) => look.id === wantedLook)?.label ?? wantedLook;
  if (run.brief.narratorSetup !== 'characters only') bible.characters.push(narratorCharacter(run.brief));
  return bible;
};

export const bibleOf = (run: Run): Bible => run.bible ?? defaultBible(run);

// ---- the text -----------------------------------------------------------------------------------------------------------------

export type BibleTextExtras = {
  /** The research sources that have a link and that you opened (bible section 14 lists these). */
  sources: ResearchSource[];
  /** The chapters of bible section 13: from the script when it has scenes, otherwise a plan from the structure's beats (no scene ranges yet). */
  chapters: Array<{ name: string; from?: number; to?: number }>;
  /** Where each code first appears ("Chapter 3 / Scene 5"), from the script; blank until the script has scenes. */
  registry?: Record<string, string>;
  /** Section 15, the thumbnail row, from the shots. */
  marketing?: MarketingRow[];
  /** The plot beats of section 3, from the chapters of the script, used when the bible's own field is empty. */
  plotBeats?: string;
};

export type MarketingRow = { category: string; name: string; concepts: string; shots: string; excerpt: string; aspectRatio: string };

/** The research sources the bible lists: those with a link you opened. In light research every link counts, opened or not. */
export const sourcesForBible = (research: Research, mode: 'full' | 'light' | 'none' = 'full'): ResearchSource[] => research.sources.filter((source) => source.url.trim() && (source.checked || mode === 'light'));
export const beatNames = (structure: Pick<Structure, 'beats'> | null): string[] => (structure ? structure.beats.map((beat) => beat.name) : []);

const fence = (pairs: Array<[string, string]>): string => `\`\`\`\n${pairs.map(([key, value]) => (value.trim() ? `${key}: ${line(value)}` : `${key}:`)).join('\n')}\n\`\`\``;

export const bibleToText = (bible: Bible, extras: BibleTextExtras): string => {
  const title = bible.basics.title || 'Untitled';
  const codePrefix = (title.split(/\s+/)[0] || 'FILM').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'FILM';
  const out: string[] = [];
  out.push(`# Production Bible — ${line(title)}`, '', '# Part A — Project bible (fill once)', '');
  out.push('## 3. Project basics', '', fence(BASICS_FIELDS.map((f) => [f.key, f.key === 'plotBeats' ? (bible.basics.plotBeats ?? '').trim() || extras.plotBeats || '' : bible.basics[f.key] ?? ''])), '');
  out.push('Moodboard (UI only):', '', fence(MOODBOARD_KEYS.map((key) => [key, bible.moodboard[key] ?? ''])), '');
  // The World lists (APP-273) and the lore details are written only when something is there, so a film without a world reads as before.
  const world = worldOf(bible);
  const loreRich = bible.glossary.some((e) => e.category || e.details || e.visualCue || e.usage);
  out.push('## 4. Universe', '', fence(UNIVERSE_FIELDS.map((f) => [f.key, bible.universe[f.key] ?? ''])), '', 'Glossary:', '', `| \`term\` | \`meaning\` |${loreRich ? ' `category` | `details` | `visualCue` | `usage` |' : ''}`, `|---|---|${loreRich ? '---|---|---|---|' : ''}`);
  for (const entry of bible.glossary) out.push(`| ${cell(entry.term)} | ${cell(entry.meaning)} |${loreRich ? ` ${cell(entry.category ?? '')} | ${cell(entry.details ?? '')} | ${cell(entry.visualCue ?? '')} | ${cell(entry.usage ?? '')} |` : ''}`);
  out.push('');
  out.push('## 5. Map & Factions', '', bible.mapNote.trim() || 'N/A — nothing in this film turns on a map or on factions.', '', fence([['factionsSummary', bible.factionsSummary]]), '');
  if (world.regions.length) out.push('Regions:', '', ...worldTable('regions', world.regions), '');
  if (world.factions.length) out.push('Factions:', '', ...worldTable('factions', world.factions), '');
  out.push('## 6. Places / Environments', '', 'World-level (lore):', '', '| `name` | `containerType` | `linkedRegionId` | `biome` | `mood` | `purpose` | `description` | `hazards` | `resources` | `notes` (set design) |', '|---|---|---|---|---|---|---|---|---|---|');
  for (const spot of world.spots) out.push(`| ${cell(spot.name ?? '')} | ${cell(spot.containerType ?? '')} | ${cell(spot.linkedRegionId ?? '')} | ${cell(spot.biome ?? '')} | ${cell(spot.mood ?? '')} | ${cell(spot.purpose ?? '')} | ${cell(spot.description ?? '')} | ${cell(spot.hazards ?? '')} | ${cell(spot.resources ?? '')} | ${cell(spot.notes ?? '')} |`);
  out.push('');
  // The coverage zones column (APP-272) is there only when a place has zones, so a film without them reads as before.
  const zones = bible.places.some((p) => (p.coverageZones ?? '').trim());
  out.push('Production-level (shootable):', '', `| \`id\` | \`name\` | \`description\` | \`prompt\` | \`environmentTimeOfDay\` |${zones ? ' `coverageZones` |' : ''}`, `|---|---|---|---|---|${zones ? '---|' : ''}`);
  for (const place of bible.places) out.push(`| ${place.id} | ${cell(place.name)} | ${cell(place.description)} | ${cell(place.prompt)} | ${cell(place.timeOfDay)} |${zones ? ` ${cell(place.coverageZones ?? '')} |` : ''}`);
  out.push('');
  out.push('## 7. Characters', '');
  for (const character of bible.characters) out.push(fence(CHARACTER_KEYS.map((key) => [key, key === 'id' ? character.id : character.fields[key] ?? ''])), '');
  if (bible.characters.length) out.push(bible.characters.some((c) => (c.fields.outfits ?? '').trim()) ? 'Outfits: written in the outfits field of each character above.' : 'Outfits: none — each character wears one outfit.', '');
  const leave = bible.props.some((p) => (p.leaveOut ?? '').trim());
  out.push('## 8. Props & Products', '', `| \`id\` | type | \`name\` | \`description\` | \`prompt\` | \`propStatePrompt\` | \`brandingColorNotes\` | \`brandingApplicationPrompt\` |${leave ? ' `leaveOut` |' : ''}`, `|---|---|---|---|---|---|---|---|${leave ? '---|' : ''}`);
  for (const prop of bible.props) out.push(`| ${prop.id} | ${cell(prop.type)} | ${cell(prop.name)} | ${cell(prop.description)} | ${cell(prop.prompt)} | ${cell(prop.propStatePrompt)} | ${cell(prop.brandingColorNotes)} | ${cell(prop.brandingApplicationPrompt)} |${leave ? ` ${cell(prop.leaveOut ?? '')} |` : ''}`);
  out.push('');
  out.push('## 9. Project-wide look', '', fence(LOOK_FIELDS.map((f) => [f.key, bible.look[f.key] ?? ''])), '');
  if (world.looks.length) out.push('Custom looks (world):', '', ...worldTable('looks', world.looks), '');
  // The optional film look (APP-239): its own block, written only when a key is filled, so a project without one reads as before.
  if (FILM_LOOK_FIELDS.some((f) => (bible.look[f.key] ?? '').trim())) out.push('### 9a. Film look (optional)', '', fence(FILM_LOOK_FIELDS.map((f) => [f.key, (bible.look[f.key] ?? '').trim()])), '');
  out.push('## 10. Director / Creative DNA', '', fence(DNA_FIELDS.map((f) => [f.key, bible.dna[f.key] ?? ''])), '');
  if (world.personas.length) out.push('Custom personas:', '', ...worldTable('personas', world.personas), '');
  if (world.stacks.length) out.push('Persona presets:', '', ...worldTable('stacks', world.stacks), '');
  out.push('## 13. Chapters / Batches', '', '| `name` | `sceneRange` | `sceneCode` prefix convention (UI only) |', '|---|---|---|');
  extras.chapters.forEach((chapter, index) => {
    const range = chapter.from && chapter.to ? `${chapter.from}–${chapter.to}` : '';
    out.push(`| ${cell(chapter.name)} | ${range ? `${range} |` : '|'} ${codePrefix}_001_${String((index + 1) * 10).padStart(4, '0')} |`);
  });
  out.push('');
  out.push('## 14. Research sources', '', '| `url` | `title` | `tags` |', '|---|---|---|');
  for (const source of extras.sources) out.push(`| ${cell(source.url)} | ${cell(source.title)} | ${cell(source.tags)} |`);
  out.push('');
  out.push('## 15. Marketing / extra deliverables', '', '| `category` | `name` | `linkedConceptIds` | `linkedShotNumbers` | `linkedScriptExcerpt` | `aspectRatio` |', '|---|---|---|---|---|---|');
  for (const row of extras.marketing ?? []) out.push(`| ${cell(row.category)} | ${cell(row.name)} | ${cell(row.concepts)} | ${cell(row.shots)} | ${cell(row.excerpt)} | ${cell(row.aspectRatio)} |`);
  out.push('');
  out.push('---', '', '# Part D — Bookkeeping', '', '## Reference ID registry', '', '| ID | Type | Name | First appears (batch/scene) |', '|---|---|---|---|');
  const first = (id: string): string => (extras.registry?.[id] ? ` ${extras.registry[id]} ` : ' ');
  for (const character of bible.characters) out.push(`| ${character.id} | character | ${cell(character.fields.name ?? '')} |${first(character.id)}|`);
  for (const place of bible.places) out.push(`| ${place.id} | environment | ${cell(place.name)} |${first(place.id)}|`);
  for (const prop of bible.props) out.push(`| ${prop.id} | prop | ${cell(prop.name)} |${first(prop.id)}|`);
  out.push('', '## Pre-push checklist', '');
  for (const item of PRE_PUSH_CHECKLIST) out.push(`- [ ] ${item}`);
  return `${out.join('\n')}\n`;
};

// ---- the checks ---------------------------------------------------------------------------------------------------------------

export type BibleIssue = { level: 'error' | 'warning'; text: string };

const normName = (name: string): string => name.trim().toLowerCase();

/** The extras the text needs, from the run. */
export const extrasOf = (run: Run): BibleTextExtras => {
  const script = run.script;
  const planned = beatNames(run.snapshots.structure);
  let chapters: BibleTextExtras['chapters'];
  if (script && script.scenes.length && script.chapters.length) {
    chapters = script.chapters.map((chapter, index) => {
      const at = script.scenes.map((scene, i) => (scene.chapter === index ? i + 1 : 0)).filter(Boolean);
      return { name: `Chapter ${index + 1}: ${chapter.title.trim() || chapter.beat || 'Untitled'}`, from: at.length ? Math.min(...at) : undefined, to: at.length ? Math.max(...at) : undefined };
    });
  } else {
    chapters = planned.map((beat, index) => ({ name: `Chapter ${index + 1}: ${beat}` }));
  }
  const plotBeats = script && script.scenes.length ? script.chapters.map((chapter, index) => `${index + 1}. ${chapter.title.trim() || chapter.beat || 'Untitled'}${chapter.summary?.trim() ? ` — ${chapter.summary.trim()}` : ''}`).join(' / ') : '';
  return { sources: sourcesForBible(researchOf(run), researchModeOf(run)), chapters, registry: registryOf(run), plotBeats };
};

/** The scene each code first appears in, as the generator writes it: "Chapter 1 / Scene 2" (the narrator's is "(voice)"). */
export const registryOf = (run: Run): Record<string, string> => {
  const script = run.script;
  const out: Record<string, string> = {};
  if (!script || !script.scenes.length) return out;
  const where = (index: number): string => `Chapter ${script.scenes[index].chapter + 1} / Scene ${index + 1}`;
  script.scenes.forEach((scene, index) => {
    for (const code of [scene.environment, ...scene.characters]) if (code && !out[code]) out[code] = where(index);
    if (!out['CH-NARRATOR'] && scene.lines.some((l) => /^NARRATOR/i.test(l.speaker))) out['CH-NARRATOR'] = `${where(index)} (voice)`;
  });
  return out;
};

/**
 * What the screen tells you about the bible: the generator's checker on the rendered text (every line about 3_Production_Bible.md),
 * the narrator's voice, and whether everything the research said to show has a block. Errors stop the approval.
 */
export const bibleIssues = (run: Run, ctx: CheckContext): BibleIssue[] => {
  const bible = bibleOf(run);
  const issues: BibleIssue[] = [];
  const result = checkProject({ brief: briefToText(run.brief, run.defaulted), research: researchToText(researchOf(run), run.name), bible: bibleToText(bible, extrasOf(run)) }, ctx);
  // The chapter ranges (section 13) need the scenes, so until the script has some they are filled in later, not reported.
  const rangesPending = !(run.script && run.script.scenes.length);
  const reported = (text: string) => text.startsWith('3_Production_Bible.md') && !(rangesPending && text.startsWith('3_Production_Bible.md §13:'));
  for (const text of result.errors) if (reported(text)) issues.push({ level: 'error', text });
  for (const text of result.warnings) if (reported(text)) issues.push({ level: 'warning', text });
  const voice = (run.brief.narratorVoice || '').toLowerCase();
  const narrator = bible.characters.find((c) => c.id === 'CH-NARRATOR');
  if (run.brief.narratorSetup !== 'characters only') {
    if (!narrator) issues.push({ level: 'error', text: 'The brief has a narrator, so the bible needs the character CH-NARRATOR (an unseen narrator is still a character).' });
    else if (voice) {
      const first = (narrator.fields.voiceNotes || '').trim().split(/[\s,.;:]+/)[0]?.toLowerCase();
      if (first !== voice) issues.push({ level: 'error', text: `The narrator's voice notes must start with "${cap(voice)}" (the brief's narrator voice), then the voice. Now: "${(narrator.fields.voiceNotes || '').slice(0, 40)}".` });
      if (!new RegExp(`\\b${voice}\\b`, 'i').test(narrator.fields.description || '')) issues.push({ level: 'error', text: `The narrator's description must say "${voice}" too (for example "An unseen ${voice} who narrates ...").` });
    }
  }
  const have = new Set([...bible.characters.map((c) => normName(c.fields.name ?? '')), ...bible.places.map((p) => normName(p.name)), ...bible.props.map((p) => normName(p.name))]);
  for (const item of researchOf(run).show) {
    if (item.what.trim() && !have.has(normName(item.what))) issues.push({ level: 'warning', text: `The research says to show "${item.what}" (${item.kind}), but the bible has no ${item.kind === 'character' ? 'character' : item.kind === 'environment' ? 'place' : 'prop'} with that name.` });
  }
  return issues;
};

// ---- asking the model ---------------------------------------------------------------------------------------------------------

export type BibleSection = 'world' | 'places' | 'characters' | 'props';
export type BibleAiContext = { niche: Pick<Niche, 'name' | 'sections'> | null; structure: Pick<Structure, 'name' | 'beats'> | null };

const researchDigest = (research: Research): string => [
  research.question ? `Research question: ${research.question}` : '',
  research.facts.length ? `Facts:\n${research.facts.map((f) => `- ${f.id}: ${f.fact}`).join('\n')}` : '',
  research.terms.length ? `Terms:\n${research.terms.map((t) => `- ${t.term}: ${t.meaning}${t.note ? ` (${t.note})` : ''}`).join('\n')}` : '',
  research.show.length ? `To show:\n${research.show.map((s) => `- ${s.kind}: ${s.what} — ${s.why}`).join('\n')}` : '',
  research.doNotClaim.length ? `Do not claim:\n${research.doNotClaim.map((d) => `- ${d}`).join('\n')}` : '',
].filter(Boolean).join('\n');

const rules = (title: string, items: string[]): string => (items.length ? `${title}:\n${items.map((i) => `- ${i}`).join('\n')}` : '');

/** `part` is the part of the bible being written: the niche's bible rules are cut to the ones about it and the ones for every part (APP-252). */
const sharedContext = (run: Run, context: BibleAiContext, part?: BibleSection): string => [
  `Topic: ${run.brief.topic}`,
  `Look: ${run.brief.visualStyle}`,
  `Format: ${run.brief.productionFormat}; aspect ratio ${run.brief.aspectRatio}; tone: ${run.brief.tone}; narration language: ${run.brief.narrationLanguage}.`,
  run.brief.mustInclude ? `Must include: ${run.brief.mustInclude}` : '',
  run.brief.mustAvoid ? `Must avoid: ${run.brief.mustAvoid}` : '',
  context.niche ? rules(`Niche (${context.niche.name}) rules for the bible — follow them`, part ? bibleRulesForPart(context.niche.sections.bible, part) : context.niche.sections.bible) : '',
  context.niche ? rules('The content must', context.niche.sections.must) : '',
  context.niche ? rules('The content never', context.niche.sections.never) : '',
  context.structure ? `Structure: ${context.structure.name}: ${context.structure.beats.map((b) => b.name).join(', ')}.` : '',
  '',
  'Research (the bible may state nothing as fact that is not here):',
  researchDigest(researchOf(run)),
].filter((l) => l !== '').join('\n');

const JSON_RULE = 'Return only the JSON asked for. Write single lines of plain text in every value.';

const str = { type: 'STRING' };
const obj = (properties: Record<string, unknown>, required: string[] = []) => ({ type: 'OBJECT', properties, required });
const arr = (items: unknown) => ({ type: 'ARRAY', items });
const strings = (keys: string[]) => Object.fromEntries(keys.map((key) => [key, str]));

/** The film look instruction of the world and direction prompt: nothing unless the brief names a film look (APP-239), then the keys and the only names the app knows. */
const filmLookPromptLines = (wish: string | undefined): string[] => {
  const asked = (wish ?? '').replace(/\s+/g, ' ').trim();
  if (!asked || /^(none|n\/a|no|off|-)$/i.test(asked)) return [];
  const names = (complete: boolean) => FILM_LOOKS.filter((look) => (look.type === 'complete') === complete).map((look) => look.label).join(', ');
  return [
    `- filmLook: the brief asks for a film look: "${asked}". Fill the keys filmLook (one complete look), filmLookSecondary (optional, lighter, needs filmLook), filmLookSecondaryShare (10 to 50, only with a second look), filmLookLayers (palette, atmosphere, film, tonal or optical looks separated by semicolons; only if the brief asks for them), filmLookIntensity (0 to 100, only if the brief gives a strength), filmLookLocked and filmLookSceneAdapt (yes or no; no unless the brief asks). Write ONLY names from these lists, exactly as listed; leave a key empty when the brief does not say.`,
    `  - complete looks: ${names(true)}`,
    `  - layers: ${names(false)}`,
  ];
};

export const buildBiblePrompt = (section: BibleSection, run: Run, context: BibleAiContext): string => {
  const head = ['You are writing part of the production bible for a video made with an AI production editor.', JSON_RULE, '', sharedContext(run, context, section), ''];
  if (section === 'world') {
    return [...head,
      'Write the world and the direction:',
      '- title: three to ten words. logline: two lines on what the film is and what happens.',
      `- moodboard: short phrases for ${MOODBOARD_KEYS.join(', ')} (empty string where it does not apply).`,
      '- universe: universeName, genre (a word for the feel; never "family" or "kids"), tone (three words at most), era, coreConflict, magicSystem (say what is impossible), technologyLevel, rules (how the world works: things a shot can obey or break; NOT rules about what shots show), history, lookNotes (palette, light and what is never shown; say how the film looks, keep text and title rules out).',
      '- glossary: names and terms from the research, with their meaning in one line; for a term that matters to the story you may add category (one of ' + LORE_CATEGORIES.join(', ') + '), details, visualCue (how it looks on screen, for an image prompt) and usage (an example line).',
      '- regions, factions, worldPlaces and customLooks: ONLY when the story turns on a world with a map, groups or places of its own (fantasy, history, science fiction). For an explainer, a documentary or any film that does not need them, return empty arrays. regions (at most 8): name, kind (one of ' + WORLD_LISTS.regions.find((d) => d.key === 'kind')!.options!.join(', ') + '), summary, climate, terrain, notes. factions (at most 6): name, archetype, influence, leader, baseRegionId (the name of one of your regions, or empty), agenda, beliefs, allies, rivals, notes (the visual identity). worldPlaces (at most 8, places of the world as lore; the shootable places are written later): name, containerType (one of ' + WORLD_LISTS.spots.find((d) => d.key === 'containerType')!.options!.join(', ') + '), linkedRegionId (the name of one of your regions, or empty), biome, mood, purpose, description, hazards, resources, notes. customLooks (at most 2): label, prompt (palette, light, materials, in words an image model follows), avoid. In universe, lookStyleIds is the labels of your custom looks to use (at most 4), empty when there are none.',
      '- mapNote: "N/A — <why>" when no map or factions matter to this film, otherwise a short note; factionsSummary: one line.',
      '- audienceAnalysis: two or three lines on who watches, what they already know and what they want (leave it empty if the brief says too little). commercialSubject: only for a commercial, one of ' + COMMERCIAL_SUBJECT_IDS.join(', ') + ', otherwise empty. projectType: one of ' + SCRIPT_LENGTHS.join(', ') + ' only if the film is not the kind its production format suggests, otherwise leave it empty. plotBeats: leave empty (the app fills it from the script).',
      '- personas and stacks: usually empty arrays. personas (at most 2): only when the brief asks for a director style that is not one of the editor\'s; id (lowercase, hyphens), label, summary, prompt. stacks (at most 2): a saved set of director persona id, camera, lens and lighting choices; label, directorPersonaId, cameraPresetId, lensPresetId, lightingPresetId (preset ids of the app, or empty).',
      '- dna: the seven Creative DNA values, each chosen from its allowed list, and notes (the one or two rules that matter most, including rules about what shots show).',
      ...DNA_FIELDS.filter((f) => f.options).map((f) => `  - ${f.key}: ${f.options!.join(' | ')}`),
      ...filmLookPromptLines(run.brief.filmLook),
    ].join('\n');
  }
  if (section === 'places') {
    return [...head,
      'Write the places the shots use, from the research items to show with kind environment and anything else the topic needs. When a place is one of those items, copy its name exactly as the research writes it (the check matches names), and add the time of day as the timeOfDay field, not in the name.',
      '- One entry for each place and each time of day (a place seen at dawn and at night is two entries). name; description; prompt: a full image prompt for the EMPTY place (no people, no creatures, no text); timeOfDay: one of auto, day, night, sunset, sunrise; coverageZones: only for a place the shots see from several sides, three to six short names of its areas separated by semicolons ("the stage; the river steps; the market lane"), empty otherwise.',
    ].join('\n');
  }
  if (section === 'characters') {
    const voice = run.brief.narratorSetup === 'characters only' ? '' : `The narrator CH-NARRATOR is added by the app (a ${run.brief.narratorVoice} voice); do not write it.`;
    return [...head,
      'Write the on-screen characters, deities and speaking voices from the research items to show with kind character; when a character is one of those items, copy its name exactly as the research writes it (the check matches names). ' + voice,
      '- name; kind: person, deity or creature; speaks: true when it has lines.',
      '- description (who they are and how they look; every age word must agree with baseAge), prompt (ONE character alone on a plain background, no bystanders or creatures behind), backstory (say whether the figure is traditional, historical or invented for this film), characterGoals, characterArc, personalityNotes.',
      '- voiceNotes and speechStyle for EVERY character, silent ones too (the check asks for the whole sheet of anyone who appears in two or more shots): for anyone who speaks, voiceNotes starts with exactly one of Man, Woman, Boy or Girl, then the voice; for a silent character write for example "Man, silent; never speaks" and speechStyle "silent, gestures only". speechStyle: two to four short descriptors separated by commas. gestureNotes. doDontRules: what they say or never say; for a presence that is felt but never shown, what it must not look like.',
      '- relationships: who this character is to the other characters you write here, as "Name: kind (optional note)" separated by semicolons (kind such as mentor, student, best friend, rival, ally, family); only names of characters in this list; empty for a narrator or a character alone.',
      '- One character per person: when the research or the story shows the same person in different clothes or at different ages, write ONE character and give them outfits (and age variants); never two characters for one person.',
      '- outfits: only when the script gives a character more than one distinct costume (a festival day, a disguise, work clothes): "Name = what is worn | when: why or when" separated by semicolons, the clothes only (colours, fabric, details), at most 3, and leave it empty for a character who wears one look. ageVariants: only when the film shows the character at another age: "Label = age" separated by semicolons, such as "Child = 8; Elder = 72"; empty otherwise.',
      '- baseReferenceMode: neutral for a person who changes costumes (the base picture is a plain base layer), outfit for a creature, a uniform or armour (the look as described), otherwise auto. characterPerspective: one of auto, close_up, full_body, side, profile_full, back (auto unless the character needs one view). characterBackground: one of auto, white, black, green, natural (auto unless the look needs a studio colour). scaleReferenceNote: only when size matters to the story ("a head taller than the door frame"), otherwise empty. Leave useNotesInPrompts empty.',
      '- designNotes, consistencyNotes, consistencyLocks (three or four short, literal, semicolon-separated details that must never change, such as "seven-ray gold crown"; about 12 words in total at most, because every shot repeats them inside a picture prompt of 40 words and a longer list cannot fit), lockStates (leave empty unless a lock is not strict: "lock = flexible" or "lock = scene-dependent", semicolon-separated, only locks from consistencyLocks), recognitionSignature (one short line: what makes the character recognisable at a glance), baseAge (a number), tags (lowercase, hyphens, comma-separated).',
    ].join('\n');
  }
  return [...head,
    'Write the props and products: only objects that recur or carry meaning, from the research items to show with kind prop; when a prop is one of those items, copy its name exactly as the research writes it (the check matches names).',
    '- name; type: prop or product; description; prompt: the OBJECT ONLY (what it is, material, colour, details, 12 to 30 words; no people, place, style, text, or "no ..." rules); propStatePrompt when the object changes state ("silent: ...; ringing: ..."); brandingColorNotes and brandingApplicationPrompt only for a product; leaveOut: only when the picture of the object tends to get something wrong, a short phrase ("any text, any hands"), otherwise empty.',
  ].join('\n');
};

export const bibleJsonSchema = (section: BibleSection): Record<string, unknown> => {
  if (section === 'world') {
    return obj({
      title: str, logline: str,
      moodboard: obj(strings(MOODBOARD_KEYS)),
      universe: obj(strings(UNIVERSE_FIELDS.map((f) => f.key))),
      glossary: arr(obj({ term: str, meaning: str, category: str, details: str, visualCue: str, usage: str }, ['term', 'meaning'])),
      regions: arr(obj(strings(WORLD_LISTS.regions.map((d) => d.key)), ['name', 'kind'])), factions: arr(obj(strings(WORLD_LISTS.factions.map((d) => d.key)), ['name'])),
      worldPlaces: arr(obj(strings(WORLD_LISTS.spots.map((d) => d.key)), ['name', 'containerType'])), customLooks: arr(obj(strings(WORLD_LISTS.looks.map((d) => d.key)), ['label', 'prompt'])),
      personas: arr(obj(strings(WORLD_LISTS.personas.map((d) => d.key)), ['id', 'label', 'prompt'])), stacks: arr(obj(strings(WORLD_LISTS.stacks.map((d) => d.key)), ['label'])),
      basics: obj(strings(['audienceAnalysis', 'commercialSubject', 'projectType'])),
      mapNote: str, factionsSummary: str,
      dna: obj(strings(DNA_FIELDS.map((f) => f.key))),
      filmLook: obj(strings(FILM_LOOK_FIELDS.map((f) => f.key))),
    }, ['title', 'logline', 'universe', 'dna']);
  }
  if (section === 'places') return obj({ places: arr(obj({ name: str, description: str, prompt: str, timeOfDay: str, coverageZones: str }, ['name', 'description', 'prompt', 'timeOfDay'])) }, ['places']);
  if (section === 'characters') {
    return obj({ characters: arr(obj({ name: str, kind: str, speaks: { type: 'BOOLEAN' }, ...strings(CHARACTER_KEYS.filter((k) => !['id', 'name', 'useNotesInPrompts', 'elevenLabsVoiceId', 'elevenLabsModelId', 'elevenLabsOutputFormat'].includes(k))) }, ['name', 'kind', 'description', 'prompt'])) }, ['characters']);
  }
  return obj({ props: arr(obj(strings(PROP_FIELDS.map((f) => f.key)), ['name', 'type', 'description', 'prompt'])) }, ['props']);
};

/** Named areas of a place as a semicolon list: at most 8 names of up to 40 characters, each once. */
const zonesOf = (value: string): string => [...new Set(value.split(';').map((z) => z.trim().slice(0, 40)).filter(Boolean))].slice(0, 8).join('; ');
/** The lore details of a glossary entry: the category must be one of the app's, the rest is short text. */
const loreExtras = (entry: any, ignored: string[]): { category?: string; details?: string; visualCue?: string; usage?: string } => {
  const out: { category?: string; details?: string; visualCue?: string; usage?: string } = {};
  const category = text(entry?.category, 20).toLowerCase();
  if (category) { if (LORE_CATEGORIES.includes(category)) out.category = category; else ignored.push(`glossary "${text(entry?.term, 40)}": category "${category}" is not one of ${LORE_CATEGORIES.join(', ')}, so it was left out`); }
  for (const key of ['details', 'visualCue', 'usage'] as const) { const value = text(entry?.[key], 300); if (value) out[key] = value; }
  return out;
};

/** The rows of one World list from the model's answer: at most `max`, one name each, select values from the app's lists, text shortened. */
const readWorldRows = (key: WorldListKey, raw: unknown, ignored: string[], max: number): WorldRow[] => {
  const defs = WORLD_LISTS[key];
  const nameKey = key === 'looks' || key === 'personas' || key === 'stacks' ? 'label' : 'name';
  const rows: WorldRow[] = [];
  for (const entry of (Array.isArray(raw) ? raw : []).slice(0, max)) {
    const row: WorldRow = {};
    for (const def of defs) {
      const value = text((entry as Record<string, unknown>)?.[def.key], def.kind === 'long' ? 500 : 120);
      if (def.options) { const hit = pickOption(value, def.options); row[def.key] = hit ?? def.options[0]; if (value && !hit) ignored.push(`${key} "${row[nameKey] || text((entry as Record<string, unknown>)?.[nameKey], 40)}": ${def.key} "${value}" is not one of ${def.options.join(', ')}, so it is ${def.options[0]}`); } else row[def.key] = value;
    }
    if (!row[nameKey]) { ignored.push(`${key}: an entry with no name was left out`); continue; }
    if ((key === 'looks' || key === 'personas') && !row.prompt) { ignored.push(`${key} "${row.label}": needs a ${key === 'looks' ? 'style text' : 'prompt'} and was left out`); continue; }
    if (rows.some((r) => r[nameKey].toLowerCase() === row[nameKey].toLowerCase())) { ignored.push(`${key} "${row[nameKey]}": the name is used twice, the second was left out`); continue; }
    rows.push(row);
  }
  return rows;
};

const text = (value: unknown, max = 700): string => (typeof value === 'string' ? value.replace(/\s*\n\s*/g, ' ').replace(/```/g, "'''").trim().slice(0, max) : '');
const pickOption = (value: string, options: string[]): string | null => options.find((o) => o.toLowerCase() === value.toLowerCase()) ?? null;

/** A reference code from a name: CH-JUNO, ENV-BELL-ROOM-DAY, PROP-NEST. Unique among the codes given. */
export const codeFor = (prefix: 'CH' | 'DV' | 'ENV' | 'PROP', name: string, taken: Iterable<string>): string => {
  const used = new Set(taken);
  let base = slugify(name).toUpperCase().replace(/[^A-Z0-9-]/g, '') || 'ITEM';
  // A model's long name must not make a long code: keep whole words up to 30 characters, and never end on a small word such as ON-THE (APP-290).
  if (base.length > 30) { const cut = base.slice(0, 31); base = cut.includes('-') ? cut.replace(/-[^-]*$/, '') : cut.slice(0, 30); base = base.replace(/(-(ON|OF|THE|AND|A|AN|IN|TO|FOR|WITH|AT|BY|FROM|OR))+$/, '') || base; }
  let code = `${prefix}-${base}`;
  for (let n = 2; used.has(code); n += 1) code = `${prefix}-${base}-${n}`;
  return code;
};

export type BibleMerge = { bible: Bible; ignored: string[] };

const namesInUse = (bible: Bible, except: BibleSection): Set<string> => new Set([
  ...(except === 'characters' ? [] : bible.characters.map((c) => normName(c.fields.name ?? ''))),
  ...(except === 'places' ? [] : bible.places.map((p) => normName(p.name))),
  ...(except === 'props' ? [] : bible.props.map((p) => normName(p.name))),
]);

/** Reads the model's answer for one section into the bible. Only that section changes; unknown keys and values that are not allowed are ignored and reported. */
export const mergeAiSection = (bible: Bible, section: BibleSection, answer: unknown, brief: Brief): BibleMerge => {
  const data = (answer && typeof answer === 'object' ? answer : {}) as Record<string, any>;
  const ignored: string[] = [];
  const next: Bible = JSON.parse(JSON.stringify(bible));
  if (section === 'world') {
    for (const key of ['title', 'logline']) if (text(data[key])) next.basics[key] = text(data[key], key === 'title' ? 100 : 400);
    for (const key of MOODBOARD_KEYS) if (typeof data.moodboard?.[key] === 'string') next.moodboard[key] = text(data.moodboard[key], 300);
    for (const field of UNIVERSE_FIELDS) if (typeof data.universe?.[field.key] === 'string') next.universe[field.key] = text(data.universe[field.key], 900);
    // An answer with no usable glossary leaves the glossary as it was.
    const glossary = (Array.isArray(data.glossary) ? data.glossary : []).slice(0, 40).map((entry: any) => ({ term: text(entry?.term, 80), meaning: text(entry?.meaning, 250), ...loreExtras(entry, ignored) })).filter((entry: { term: string; meaning: string }) => entry.term && entry.meaning);
    if (glossary.length) next.glossary = glossary;
    // The World lists: kept in form, linked by name, and left as they were when the answer has none.
    const world = worldOf(next);
    const regions = readWorldRows('regions', data.regions, ignored, 8);
    const factions = readWorldRows('factions', data.factions, ignored, 6);
    const spots = readWorldRows('spots', data.worldPlaces, ignored, 8);
    const looks = readWorldRows('looks', data.customLooks, ignored, 2);
    const regionNames = new Set(regions.map((r) => r.name.toLowerCase()));
    for (const [rows, key, label] of [[factions, 'baseRegionId', 'faction'], [spots, 'linkedRegionId', 'world place']] as const) {
      for (const row of rows) if (row[key] && !regionNames.has(row[key].toLowerCase())) { ignored.push(`${label} "${row.name}": ${key} "${row[key]}" is not one of the regions, so it was cleared`); row[key] = ''; }
    }
    if (regions.length) world.regions = regions;
    if (factions.length) world.factions = factions;
    if (spots.length) world.spots = spots;
    if (looks.length) world.looks = looks;
    const personas = readWorldRows('personas', data.personas, ignored, 2);
    const stacks = readWorldRows('stacks', data.stacks, ignored, 2);
    for (const persona of personas) persona.id = persona.id.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (personas.length) world.personas = personas.filter((p) => p.id);
    if (stacks.length) world.stacks = stacks;
    if (regions.length || factions.length || spots.length || looks.length || personas.length || stacks.length) next.world = world;
    // The Script page's own fields: from the app's lists only.
    for (const [key, options] of [['commercialSubject', ['', ...COMMERCIAL_SUBJECT_IDS]], ['projectType', SCRIPT_LENGTHS]] as const) {
      const asked = text(data.basics?.[key], 30).toLowerCase();
      if (!asked) continue;
      const hit = options.find((o) => o === asked);
      if (hit) next.basics[key] = hit; else ignored.push(`${key} "${asked}" is not one of ${options.filter(Boolean).join(', ')}, so it was left as it was`);
    }
    if (text(data.basics?.audienceAnalysis, 600)) next.basics.audienceAnalysis = text(data.basics.audienceAnalysis, 600);
    // lookStyleIds names the custom looks by label (the editor turns the labels into ids); at most four, each one a look that exists.
    if (typeof data.universe?.lookStyleIds === 'string') {
      const labels = new Set(worldOf(next).looks.map((l) => l.label.toLowerCase()));
      const asked = data.universe.lookStyleIds.split(',').map((s: string) => s.trim()).filter(Boolean);
      const kept = asked.filter((label: string) => labels.has(label.toLowerCase())).slice(0, 4);
      if (kept.length < asked.length) ignored.push(`lookStyleIds: ${asked.length - kept.length} name(s) are not custom looks of this film (or more than four), so they were left out`);
      next.universe.lookStyleIds = kept.join(', ');
    }
    if (text(data.mapNote)) next.mapNote = text(data.mapNote, 300);
    if (typeof data.factionsSummary === 'string') next.factionsSummary = text(data.factionsSummary, 300);
    for (const field of DNA_FIELDS) {
      const value = text(data.dna?.[field.key], 700);
      if (!value) continue;
      if (field.options) {
        const match = pickOption(value, field.options);
        if (!match) { ignored.push(`${field.key}: "${value}" is not allowed (${field.options.join(', ')})`); continue; }
        next.dna[field.key] = match;
      } else next.dna[field.key] = value;
    }
    // The optional film look (APP-239): taken only when every name in it is one the app knows and every number is in range; otherwise the whole answer is left out and said so.
    const film = Object.fromEntries(FILM_LOOK_FIELDS.map((f) => [f.key, text(data.filmLook?.[f.key], 200)])) as Record<string, string>;
    if (FILM_LOOK_FIELDS.some((f) => film[f.key])) {
      const read = parseFilmLookFields(film);
      if (read.warnings.length) ignored.push(`film look: ${read.warnings.map((warning) => warning.replace(/^Project look: /, '')).join(' ')}`);
      else for (const f of FILM_LOOK_FIELDS) if (film[f.key]) next.look[f.key] = film[f.key];
    }
    return { bible: next, ignored };
  }
  const taken = namesInUse(next, section);
  if (section === 'places') {
    const places: BibleEnvironment[] = [];
    for (const raw of (Array.isArray(data.places) ? data.places : []).slice(0, 40)) {
      const name = text(raw?.name, 120); const description = text(raw?.description); const prompt = text(raw?.prompt);
      if (!name || !description || !prompt) { if (name) ignored.push(`place "${name}": needs a description and a prompt`); continue; }
      if (taken.has(normName(name))) { ignored.push(`place "${name}": another reference already has this name`); continue; }
      taken.add(normName(name));
      places.push({ id: codeFor('ENV', name, places.map((p) => p.id)), name, description, prompt, timeOfDay: pickOption(text(raw?.timeOfDay, 20), TIMES_OF_DAY) ?? 'auto', coverageZones: zonesOf(text(raw?.coverageZones, 400)) });
    }
    next.places = places;
    return { bible: next, ignored };
  }
  if (section === 'characters') {
    const kept = next.characters.filter((c) => c.id === 'CH-NARRATOR');
    const characters: BibleCharacter[] = [...kept];
    for (const raw of (Array.isArray(data.characters) ? data.characters : []).slice(0, 30)) {
      const name = text(raw?.name, 100); const description = text(raw?.description); const prompt = text(raw?.prompt);
      if (!name || !description || !prompt) { if (name) ignored.push(`character "${name}": needs a description and a prompt`); continue; }
      if (/^narrator$/i.test(name)) { ignored.push('the narrator is added by the app'); continue; }
      if (taken.has(normName(name))) { ignored.push(`character "${name}": another reference already has this name`); continue; }
      taken.add(normName(name));
      const kind = text(raw?.kind, 20).toLowerCase();
      const id = codeFor(kind === 'deity' ? 'DV' : 'CH', name, characters.map((c) => c.id));
      const fields = Object.fromEntries(CHARACTER_KEYS.map((key) => [key, ''])) as Record<string, string>;
      for (const key of CHARACTER_KEYS) if (!['id', 'elevenLabsVoiceId', 'elevenLabsModelId', 'elevenLabsOutputFormat'].includes(key)) fields[key] = text(raw?.[key], 900);
      fields.id = id; fields.name = name;
      fields.baseAge = (fields.baseAge.match(/\d+/) ?? [''])[0];
      // Outfits and age variants keep only the entries that fit their form (the same readers as the importer), at most three outfits.
      const outfits = parseOutfits(fields.outfits);
      for (const entry of outfits.skipped) ignored.push(`character "${name}": the outfit "${entry}" needs the form "Name = what is worn | when: note" and was left out`);
      if (outfits.outfits.length > 3) ignored.push(`character "${name}": only the first 3 outfits were kept`);
      fields.outfits = formatOutfits(outfits.outfits.slice(0, 3));
      const ages = parseAgeVariants(fields.ageVariants);
      for (const entry of ages.skipped) ignored.push(`character "${name}": the age variant "${entry}" needs the form "Label = age" and was left out`);
      fields.ageVariants = formatAgeVariants(ages.variants);
      fields.tags = fields.tags.toLowerCase().split(',').map((t) => t.trim().replace(/\s+/g, '-')).filter(Boolean).join(', ');
      // The three framing choices are the app's own lists; anything else is auto. useNotesInPrompts stays the editor's default unless a person sets it.
      const choice = (key: string): string => { const options = CHARACTER_FIELDS.find((f) => f.key === key)?.options ?? ['auto']; const asked = text(raw?.[key], 30).toLowerCase().replace(/[\s-]+/g, '_'); const hit = options.find((o) => o === asked); if (asked && !hit) ignored.push(`character "${name}": ${key} "${asked}" is not one of ${options.join(', ')}, so it is auto`); return hit ?? 'auto'; };
      fields.baseReferenceMode = choice('baseReferenceMode'); fields.characterPerspective = choice('characterPerspective'); fields.characterBackground = choice('characterBackground');
      fields.useNotesInPrompts = '';
      characters.push({ id, fields });
    }
    next.characters = characters;
    // Real characters now: the note that the film has none no longer holds (APP-289).
    if (characters.some((c) => c.id !== 'CH-NARRATOR')) delete next.charactersNone;
    return { bible: next, ignored };
  }
  const props: BibleProp[] = [];
  for (const raw of (Array.isArray(data.props) ? data.props : []).slice(0, 40)) {
    const name = text(raw?.name, 100); const description = text(raw?.description); const prompt = text(raw?.prompt);
    if (!name || !description || !prompt) { if (name) ignored.push(`prop "${name}": needs a description and a prompt`); continue; }
    if (taken.has(normName(name))) { ignored.push(`prop "${name}": another reference already has this name`); continue; }
    taken.add(normName(name));
    props.push({
      id: codeFor('PROP', name, props.map((p) => p.id)), type: pickOption(text(raw?.type, 20), ['prop', 'product']) ?? 'prop', name, description, prompt,
      propStatePrompt: text(raw?.propStatePrompt), brandingColorNotes: text(raw?.brandingColorNotes), brandingApplicationPrompt: text(raw?.brandingApplicationPrompt), leaveOut: text(raw?.leaveOut, 200),
    });
  }
  next.props = props;
  void brief;
  return { bible: next, ignored };
};

export type AskStructured = (prompt: string, schema: Record<string, unknown>) => Promise<string>;

const parseJson = (reply: string): unknown => {
  const cleaned = reply.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  try { return JSON.parse(cleaned); } catch { return null; }
};

const countIn = (bible: Bible, section: BibleSection): number => (section === 'world' ? bible.glossary.length + (bible.universe.universeName ? 1 : 0) + (bible.dna.directorMode ? 1 : 0) : section === 'places' ? bible.places.length : section === 'characters' ? bible.characters.filter((c) => c.id !== 'CH-NARRATOR').length : bible.props.length);

/** What the page and the agent are told when the model wrote no character besides the narrator. */
export const NO_CHARACTERS_NOTE = 'no characters besides the narrator: nothing in the research is a character, so the narrator tells this film alone';

/**
 * True when an empty characters answer is the right one: the model answered with a characters list that holds nothing but (at most) the narrator, the
 * brief has a narrator, the research shows no character, and there was no character written yet that this answer would wipe. A character the model
 * wrote but the app had to refuse (no description, a taken name) is not this case: that is a real failure and stays one.
 */
const narratorAloneIsRight = (run: Run, before: Bible, answer: unknown, ignored: string[]): boolean => {
  const data = (answer && typeof answer === 'object' ? answer : {}) as Record<string, unknown>;
  if (!Array.isArray(data.characters)) return false;
  if (run.brief.narratorSetup === 'characters only') return false;
  if (before.characters.some((c) => c.id !== 'CH-NARRATOR')) return false;
  if (researchOf(run).show.some((item) => item.kind === 'character' && item.what.trim())) return false;
  return ignored.every((line) => line === 'the narrator is added by the app');
};

/** One round trip for one section. Throws a readable message when nothing usable came back; the bible is not changed then. */
export const draftBibleSection = async (ask: AskStructured, section: BibleSection, run: Run, context: BibleAiContext): Promise<BibleMerge> => {
  const answer = parseJson(await ask(buildBiblePrompt(section, run, context), bibleJsonSchema(section)));
  if (!answer || typeof answer !== 'object') throw new Error('The model did not return JSON, so the bible was not changed. Try again, or choose another text model in Settings.');
  const before = bibleOf(run);
  const result = mergeAiSection(before, section, answer, run.brief);
  const left = result.ignored.length ? ` Left out: ${result.ignored.slice(0, 4).join('; ')}.` : '';
  // A film told by the narrator alone has no character besides the narrator: an empty answer is then the right answer, not a failure (APP-289).
  if (section === 'characters' && countIn(result.bible, section) === 0 && narratorAloneIsRight(run, before, answer, result.ignored)) {
    return { bible: { ...result.bible, charactersNone: true }, ignored: [NO_CHARACTERS_NOTE] };
  }
  // A list section is replaced by the answer, so an answer with nothing usable must not wipe what is there.
  if (section !== 'world' && countIn(result.bible, section) === 0) throw new Error(`The model's answer had nothing usable for this section, so the bible was not changed.${left}`);
  if (JSON.stringify(result.bible) === JSON.stringify(before)) throw new Error(`The model's answer changed nothing, so the bible was not changed.${left}`);
  return result;
};

/** The prompt that asks for one character again (APP-249): the characters prompt, then the one name to write and what is written now. */
export const buildCharacterRedoPrompt = (run: Run, context: BibleAiContext, character: BibleCharacter): string => {
  const f = character.fields;
  return [
    buildBiblePrompt('characters', run, context),
    '',
    `This time write ONLY ONE character, "${f.name}": return a characters array with that single entry and keep the name exactly "${f.name}". What is written now (improve it, keep what is right and everything the locks fix):`,
    `- description: ${f.description || '(empty)'}`,
    `- prompt: ${f.prompt || '(empty)'}`,
    `- consistencyLocks: ${f.consistencyLocks || '(empty)'}`,
  ].join('\n');
};

/**
 * Asks the model for one character again. Only that character changes: the code, the name and the ElevenLabs fields stay, every other character and
 * the narrator are untouched, and a bad answer leaves the bible as it was.
 */
export const redoBibleCharacter = async (ask: AskStructured, run: Run, context: BibleAiContext, id: string): Promise<BibleMerge> => {
  const before = bibleOf(run);
  const current = before.characters.find((c) => c.id === id);
  if (!current) throw new Error('That character is not in the bible.');
  if (id === 'CH-NARRATOR') throw new Error('The narrator is added by the app; use "Reset narrator" to rebuild it.');
  const answer = parseJson(await ask(buildCharacterRedoPrompt(run, context, current), bibleJsonSchema('characters')));
  const first = answer && typeof answer === 'object' && Array.isArray((answer as { characters?: unknown }).characters) ? (answer as { characters: unknown[] }).characters[0] : null;
  if (!first || typeof first !== 'object') throw new Error('The model did not return a character, so the bible was not changed. Try again, or choose another text model in Settings.');
  // Read the answer in a bible without the other characters, so the name is free, then put the one result in place of the old one.
  const alone: Bible = { ...before, characters: before.characters.filter((c) => c.id === 'CH-NARRATOR') };
  const merged = mergeAiSection(alone, 'characters', { characters: [{ ...(first as Record<string, unknown>), name: current.fields.name }] }, run.brief);
  const fresh = merged.bible.characters.find((c) => c.id !== 'CH-NARRATOR');
  if (!fresh) throw new Error(`The model's answer had nothing usable for ${current.fields.name}, so the bible was not changed.${merged.ignored.length ? ` Left out: ${merged.ignored.slice(0, 3).join('; ')}.` : ''}`);
  const kept = ['id', 'name', 'elevenLabsVoiceId', 'elevenLabsModelId', 'elevenLabsOutputFormat'];
  const fields: Record<string, string> = { ...current.fields, ...fresh.fields };
  for (const key of kept) fields[key] = current.fields[key] ?? '';
  const next: Bible = { ...before, characters: before.characters.map((c) => (c.id === id ? { id, fields } : c)) };
  if (JSON.stringify(next) === JSON.stringify(before)) throw new Error(`The model's answer changed nothing for ${current.fields.name}, so the bible was not changed.`);
  return { bible: next, ignored: merged.ignored };
};

// ---- the run ------------------------------------------------------------------------------------------------------------------

export const withBible = (run: Run, bible: Bible, now: string = new Date().toISOString()): Run => ({ ...run, bible, updatedAt: now });

/** Approving step 3 needs the brief and the research approved first. */
export const approveBible = (run: Run, now: string = new Date().toISOString()): Run => {
  if (!run.approved.includes(1) || !run.approved.includes(2)) throw new Error('Approve the brief and the research first.');
  return { ...run, approved: [...new Set([...run.approved, 3])].sort((a, b) => a - b), step: Math.max(run.step, 3), updatedAt: now };
};

export const reopenBible = (run: Run, now: string = new Date().toISOString()): Run => ({ ...run, approved: run.approved.filter((step) => step < 3), script: run.script ? { ...run.script, approved: false } : run.script, updatedAt: now });

export { PRODUCTION_FORMATS };
