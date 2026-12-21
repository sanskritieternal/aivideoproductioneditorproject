// The checker for one project, ported from check_project.py (check()). Brief, research, bible, shots, planned length, chapters and script.
// The parts that need the Library (niche names, structures) and the app's preset lists come in through the context.
import { parseLockStates } from '../../services/characterLocks.ts';
import {
  CAMERA_MOVEMENT_PRESETS, CAMERA_PRESET_OPTIONS, LENS_PRESET_OPTIONS, LIGHTING_PRESET_OPTIONS, SHOT_TYPE_PRESET_OPTIONS, type PresetOption,
} from '../../data/shotPresetIds.ts';
import type { Beat, YoutubeLimits } from '../types.ts';
import { checkAppQa } from './appQa.ts';
import { checkCameraGrammar } from './cameraGrammar.ts';
import { checkStructure } from './structure.ts';
import { checkYoutube } from './youtube.ts';
import { filmLookWarnings, filmOverrideWarning } from './filmLook.ts';
import { AUDIO_POLICY_IDS, COMPOSITION_IDS, EYELINE_IDS, FOCUS_IDS, PACE_IDS, SCREEN_SIDE_IDS, STABILITY_IDS, VIDEO_RESOLUTION_IDS, VOICE_SOURCES, WEATHER_IDS } from '../shotIds.ts';
import { counter, fmtG, pyDictRepr, pyFloat, pyRe, sortedStrings, splitLines, words } from './py.ts';
import {
  CODE, SLUG, URL_RE, codesIn, get, isPlaceholder, kvDict, parseShots, section, shotSeconds, speakerSegments, tableRows, type Dict, type Shot,
} from './text.ts';

/** The files of one project, as text. A file that is not given is reported as missing. */
export type ProjectFiles = { brief?: string; research?: string; bible?: string; script?: string; shots?: string; youtube?: string };

export type CheckContext = {
  /** Ids (file-style names) of the niches in the Library. */
  nicheIds: string[];
  /** The structures in the Library, by id, with their beats. */
  structures: Array<{ id: string; beats: Beat[] }>;
  /** Films shorter than this many seconds have no frame (the generator's rule is 90). */
  frameMinSeconds: number;
  /** Used before the check by the shot step (it rewrites preset ids in the shots); the check itself does not read it. */
  presetAliases?: Record<string, string>;
  /** The numbers the YouTube check reads (the Library's YouTube extra, APP-247). Without them the generator's own numbers apply. */
  youtubeLimits?: YoutubeLimits;
  /** When the Library's YouTube limits were last checked (YYYY-MM-DD), for the reminder that step 6 shows. The check itself does not read it. */
  youtubeLimitsCheckedOn?: string;
  /** Also warn about camera grammar in the shots (opposite moves in a row, a flipped screen side, a jump cut; audit B-038). The frozen Python answers have none of these lines, so it is off unless set. */
  cameraGrammar?: boolean;
  /** Warn when a character's consistencyLocks have more words than this: every shot repeats them in a prompt of 40 words at most, so two characters with long locks leave no room for the scene (GEN-061). Off unless set; the frozen Python answers have no such line. */
  lockWordLimit?: number;
};

export type CheckResult = { errors: string[]; warnings: string[]; shots: number; scenes: number };

const labelsToIds = (options: PresetOption[]): Map<string, string> => new Map(options.map((o) => [o.label, o.id]));
const CAMERAS = labelsToIds(CAMERA_PRESET_OPTIONS);
const LENSES = labelsToIds(LENS_PRESET_OPTIONS);
const SHOT_TYPES = labelsToIds(SHOT_TYPE_PRESET_OPTIONS);
const LIGHTINGS = labelsToIds(LIGHTING_PRESET_OPTIONS);
const MOVES = labelsToIds(CAMERA_MOVEMENT_PRESETS);
const has = (table: Map<string, string>, value: string): boolean => [...table.values()].includes(value);

export const DNA: Record<string, Set<string>> = {
  directorMode: new Set(['intimate', 'prestige', 'kinetic', 'dreamlike', 'documentary', 'comic', 'product_hero']),
  emotionalVector: new Set(['restrained', 'tender', 'charged', 'anxious', 'triumphant']),
  pacingMode: new Set(['slow_burn', 'measured', 'urgent', 'hyper_cut']),
  characterEnergy: new Set(['stoic', 'playful', 'authoritative', 'chaotic', 'vulnerable', 'magnetic']),
  cameraBehavior: new Set(['locked', 'gliding', 'handheld', 'aggressive']),
  editRhythm: new Set(['invisible', 'motivated', 'music_led', 'trailer']),
  lightingIntent: new Set(['natural', 'contrast', 'golden', 'neon', 'studio']),
};
const FORMATS = new Set(['feature', 'short', 'microdrama', 'commercial', 'music-video', 'documentary', 'social', 'explainer', 'audiobook',
  'animated-series', 'podcast', 'corporate', 'game-trailer', 'arch-viz', 'travel', 'devotional']);
const TRANSITIONS = new Set(['CROSS_FADE', 'FADE_TO_BLACK', 'FADE_TO_WHITE', 'DIP_TO_WHITE', 'ZOOM_IN', 'SWIPE_LEFT', 'GLITCH_CUT', 'WHIP_PAN',
  'WHIP_PAN_LEFT', 'WHIP_PAN_RIGHT', 'PUSH_UP', 'PUSH_DOWN', 'LIGHTNING_FLASH', 'FILM_BURN']);
const SHOT_FIELDS = ['shot', 'sceneNumber', 'sceneShotNumber', 'shotLabel', 'sceneSlugline', 'environment', 'characters', 'products', 'prompt',
  'description', 'keyMessage', 'cameraAngle', 'shotTypePresetId', 'lightingPresetId', 'cameraPresetId', 'lensPresetId', 'cameraYaw / cameraPitch',
  'visualTriggers', 'directorPersonaOverride', 'creativeDNAOverride', 'analysisNotes', 'motionPrompt', 'cameraMovementPreset', 'voiceoverText',
  'voiceCharacterName', 'speakerType', 'voiceoverDurationSeconds', 'voiceChangerEnabled'];
const OPTIONAL_FIELDS = ['start / end / duration', 'transitionOut.type', 'transitionOut.duration', 'Scene Map (blocking)', 'Set Design (3D previs)',
  'Sound — Music cue', 'Sound — SFX / ambience', 'Avatar (on-camera presenter)', 'Frame guides', 'OpenPose composition', 'Continuity context', 'filmLookOverride',
  'cameraMovementPreset2', 'focusStyle', 'cameraStability', 'cameraPace', 'voiceSource', 'outfitSelections', 'leaveOut',
  'compositionPresetId', 'weatherPresetId', 'eyelinePresetId', 'screenSideId', 'focalLengthMm', 'apertureStop', 'focusDistanceM', 'audioPolicy', 'videoResolution', 'clipSeconds'];
const KNOWN = new Set([...SHOT_FIELDS, ...OPTIONAL_FIELDS]);
const CHAR_FIELDS = ['name', 'description', 'prompt'];
export const SHEET_FIELDS = ['backstory', 'characterGoals', 'characterArc', 'personalityNotes', 'voiceNotes', 'speechStyle', 'gestureNotes',
  'doDontRules', 'designNotes'];
const BIBLE_SECTIONS = ['3. Project basics', '4. Universe', '5. Map & Factions', '6. Places / Environments', '7. Characters', '8. Props & Products',
  '9. Project-wide look', '10. Director / Creative DNA', '13. Chapters', '14. Research sources'];

const ROW_SPLIT = pyRe('^\\|\\s*(S\\d+)\\s*\\|', 'gm');
const S0_ROW = pyRe('(?m)^\\|\\s*S0\\s*\\|');

export const checkProject = (files: ProjectFiles, ctx: CheckContext): CheckResult => {
  const E: string[] = [];
  const W: string[] = [];
  const names: Array<[keyof ProjectFiles, string]> = [['brief', '1_Brief.md'], ['research', '2_Research.md'], ['bible', '3_Production_Bible.md'], ['script', '4_Script.txt'], ['shots', '5_Shots.md']];
  const txt: Record<string, string> = {};
  for (const [key, name] of names) {
    const text = files[key];
    // Python reads a file with universal newlines, so a Windows line ending is the same as a Unix one.
    if (text === undefined) { E.push(`${name} is missing`); txt[name] = ''; } else txt[name] = text.replace(/\r\n?/g, '\n');
  }
  const all = Object.values(txt).join('\n');
  if (['[TBD]', '[TODO]', '[PLACEHOLDER]', '[INSERT'].some((k) => all.includes(k))) {
    E.push('a [TBD] / [TODO] / [PLACEHOLDER] / [INSERT] marker is left in the project files');
  }

  // ---- brief
  const briefRaw = kvDict(txt['1_Brief.md']);
  const brief: Dict = new Map([...briefRaw].map(([k, v]) => [k, v.replace(pyRe('\\s*\\(default[^)]*\\)\\s*$'), '')]));
  for (const k of ['topic', 'niche', 'promise', 'audience', 'lengthSeconds', 'secondsPerShot', 'productionFormat', 'aspectRatio', 'narrationLanguage', 'visualStyle', 'tone']) {
    if (!get(brief, k)) E.push(`1_Brief.md: '${k}' is empty`);
  }
  if (get(brief, 'productionFormat') && !FORMATS.has(get(brief, 'productionFormat'))) {
    E.push(`1_Brief.md: productionFormat '${get(brief, 'productionFormat')}' is not one of the app's 16 formats`);
  }
  const niche = get(brief, 'niche').trim();
  if (niche && niche.toLowerCase() !== 'general') {
    const have = sortedStrings(ctx.nicheIds.filter((id) => id !== 'HOW_TO_ADD_A_NICHE' && !id.startsWith('_')));
    if (!new Set(have.map((n) => n.toLowerCase())).has(niche.toLowerCase())) {
      W.push(`1_Brief.md: niche '${niche}' is not a file in Niches/ (available: ${have.join(', ')}); write one of those names, or General when the kind of content has no niche file`);
    }
  }

  // ---- research
  const research = txt['2_Research.md'];
  const srcIds = new Set([...research.matchAll(ROW_SPLIT)].map((m) => m[1]));
  const srcRows = tableRows(section(research, 'Sources')).filter((r) => r.length && /^S\d+$/.test(r[0]));
  if (research && !srcRows.length) E.push('2_Research.md: the Sources table has no rows (S1, S2, …)');
  const withUrl = srcRows.filter((r) => URL_RE.test(r.join(' ')));
  if (srcRows.length && !withUrl.length) W.push('2_Research.md: no source has a real URL (acceptable only for a wholly invented story)');
  for (const r of srcRows) {
    // A book or manuscript cited by edition and page is accepted without a link (C-016); the marker is written only by the app, so no older file changes.
    if (!URL_RE.test(r.join(' ')) && r[0] !== 'S0' && !r.join(' ').includes('Offline source, cited:')) W.push(`2_Research.md: source ${r[0]} has no URL — mark it for the user to supply or replace it`);
  }
  const factRows = tableRows(section(research, 'Verified facts')).filter((r) => r.length && /^F\d+$/.test(r[0]));
  if (research && !factRows.length) E.push('2_Research.md: the Verified facts table has no rows (F1, F2, …)');
  for (const r of factRows) {
    const cited = r.slice(2).join(' ').match(/S\d+/g) ?? [];
    if (!cited.length) E.push(`2_Research.md: fact ${r[0]} cites no source`);
    for (const c of cited) if (!srcIds.has(c)) E.push(`2_Research.md: fact ${r[0]} cites ${c}, which is not in the Sources table`);
  }

  // ---- bible
  const bible = txt['3_Production_Bible.md'];
  for (const s of BIBLE_SECTIONS) if (bible && section(bible, s) === null) E.push(`3_Production_Bible.md: section '## ${s}' is missing`);
  if (bible) W.push(...filmLookWarnings(bible));
  const basics = kvDict(section(bible, '3. Project basics') || '');
  for (const k of ['title', 'logline', 'selectedStyle', 'productionFormat']) {
    if (bible && !get(basics, k)) E.push(`3_Production_Bible.md §3: '${k}' is empty`);
  }
  if (get(basics, 'productionFormat') && !FORMATS.has(get(basics, 'productionFormat'))) {
    E.push(`3_Production_Bible.md §3: productionFormat '${get(basics, 'productionFormat')}' is not valid`);
  }
  const uni = kvDict(section(bible, '4. Universe') || '');
  for (const k of ['lookNotes', 'genre', 'tone']) {
    const v = get(uni, k);
    if (pyRe('\\b(title card|text in the picture|no text|lettering|captions?)\\b', 'i').test(v)) {
      W.push(`3_Production_Bible.md §4: ${k} names text or a title card; the app puts it on every picture and the image model paints a title. Say how the film looks, and keep text rules out`);
    }
    if ((k === 'genre' || k === 'lookNotes') && pyRe('\\b(family|families|kids?|children)\\b', 'i').test(v.replace(pyRe('family animation', 'gi'), ''))) {
      W.push(`3_Production_Bible.md §4: ${k} has 'family' or 'kids'; the image model draws families into every picture. Use another word ('gentle adventure')`);
    }
  }
  const rulesText = get(uni, 'rules');
  const filmRule = pyRe('(?:^|(?<=[.!?]))\\s*((?:no|never)\\s+(?:shots?|scenes?|frames?|clips?)\\b[^.!?]*)', 'i').exec(rulesText);
  if (filmRule) {
    W.push(`3_Production_Bible.md §4: rules has a rule about the film ('${filmRule[1].trim()}'); the image model can read it as something to draw. Rules of the universe say how the world works; put rules about what shots show in the Director notes (§10)`);
  }
  const dna = kvDict(section(bible, '10. Director / Creative DNA') || '');
  for (const [k, allowed] of Object.entries(DNA)) {
    if (bible && !get(dna, k)) E.push(`3_Production_Bible.md §10: '${k}' is empty`);
    else if (get(dna, k) && !allowed.has(get(dna, k))) E.push(`3_Production_Bible.md §10: ${k} '${get(dna, k)}' is not an allowed value`);
  }
  const placesBlock = (section(bible, '6. Places / Environments') || '').split('Production-level').pop() as string;
  const envs = new Map<string, string[]>();
  for (const r of tableRows(placesBlock)) if (r.length && r[0].startsWith('ENV-')) envs.set(r[0], r);
  for (const [code, r] of envs) {
    if (r.length < 5 || !r[1] || !r[2] || !r[3]) E.push(`3_Production_Bible.md §6: ${code} needs name, description and prompt`);
    else if (!['auto', 'day', 'night', 'sunset', 'sunrise'].includes(r[4])) E.push(`3_Production_Bible.md §6: ${code} environmentTimeOfDay '${r[4]}' is not valid`);
  }
  const chars = new Map<string, Dict>();
  for (const m of (section(bible, '7. Characters') || '').matchAll(pyRe('```\\n(id: .*?)```', 'gs'))) {
    const d = kvDict(m[1]);
    if (get(d, 'id')) chars.set(get(d, 'id'), d);
  }
  for (const [cid, d] of chars) {
    if (!/^(CH|DV)-[A-Z0-9][A-Z0-9-]*$/.test(cid)) E.push(`3_Production_Bible.md §7: character id '${cid}' must look like CH-NAME or DV-NAME`);
    for (const k of CHAR_FIELDS) if (!get(d, k)) E.push(`3_Production_Bible.md §7: ${cid} '${k}' is empty`);
  }
  const props = new Map<string, string[]>();
  for (const r of tableRows(section(bible, '8. Props & Products'))) if (r.length && r[0].startsWith('PROP-')) props.set(r[0], r);
  for (const [code, r] of props) {
    if (r.length < 5 || !['prop', 'product'].includes(r[1]) || !r[2] || !r[3] || !r[4]) {
      E.push(`3_Production_Bible.md §8: ${code} needs type (prop/product), name, description and prompt`);
    } else {
      const pp = r[4];
      const why: string[] = [];
      if (pyRe('\\b(family|families|characters?|people|persons?|kids?|children|hands?|held|worn|wearing)\\b', 'i').test(pp)) why.push('a word about people');
      if (pyRe('\\b(animation|animated|cinematic|photoreal\\w*|style|render(?:ed)?)\\b.{0,20}\\blook\\b|\\b\\d?D animation\\b|\\bart style\\b', 'i').test(pp)) why.push("the project's style");
      if (pyRe('\\b(tower|room|town|street|village|kitchen|forest|garden|shelf|table|window|landscape|sky|background|scene)\\b', 'i').test(pp)) why.push('a place');
      if (pyRe('\\b(title|titles|text|lettering|logo|caption|reads|says|sign)\\b', 'i').test(pp)) why.push('a word about text');
      if (pyRe('(?<![\\w-])(no|not|never|without|avoid)\\b', 'i').test(pp)) why.push("a 'no ...' rule");
      if (words(pp).length > 30) why.push(`${words(pp).length} words`);
      if (why.length) {
        W.push(`3_Production_Bible.md §8: the prompt of ${code} has ${why.join(', ')}; the image model draws what it is told about, even in a rule. Describe the object only (what it is, material, colour, details, 12 to 30 words)`);
      }
    }
  }
  const defined = new Set<string>([...envs.keys(), ...chars.keys(), ...props.keys()]);
  const charByName = new Map<string, string>([...chars.keys()].map((c) => [get(chars.get(c)!, 'name'), c]));
  const namesSeen = counter<string>([
    ...[...envs.keys()].map((c) => envs.get(c)![1]),
    ...[...chars.keys()].map((c) => get(chars.get(c)!, 'name')),
    ...[...props.keys()].filter((c) => props.get(c)!.length > 2).map((c) => props.get(c)![2]),
  ]);
  for (const [n, c] of namesSeen) {
    if (n && c > 1) E.push(`3_Production_Bible.md: the name '${n}' is used by ${c} references — the app links shots by name, so names must be unique`);
  }
  const bibSources = tableRows(section(bible, '14. Research sources')).filter((r) => r.length && r[0]);
  if (bible && withUrl.length && !bibSources.filter((r) => URL_RE.test(r[0])).length) {
    E.push('3_Production_Bible.md §14: no research source with a real URL, though 2_Research.md has some');
  }
  for (const r of bibSources) if (!URL_RE.test(r[0])) E.push(`3_Production_Bible.md §14: '${r[0].slice(0, 50)}' is not a URL — only sources with a real URL go in this table`);
  const urlOf = (text: string): string | null => URL_RE.exec(text)?.[0] ?? null;
  const bibUrls = new Set(bibSources.map((r) => urlOf(r[0])).filter((u): u is string => u !== null));
  const tags = (where: string, text: string) => {
    for (const t of text.split(',').map((x) => x.trim()).filter(Boolean)) {
      if (t !== t.toLowerCase() || t.includes(' ')) W.push(`3_Production_Bible.md ${where}: tag '${t}' should be lowercase with no spaces (use a hyphen)`);
    }
  };
  for (const [code, c] of chars) tags(`§7 ${code}`, get(c, 'tags'));
  for (const r of bibSources) {
    if (r.length > 2) tags('§14', r[2]);
    if (r.length > 1 && !(2 <= words(r[1]).length && words(r[1]).length <= 14)) W.push(`3_Production_Bible.md §14: source title '${r[1].slice(0, 40)}' should be about 3-10 words`);
  }
  if (get(basics, 'title') && !(2 <= words(get(basics, 'title')).length && words(get(basics, 'title')).length <= 10)) W.push('3_Production_Bible.md §3: title should be 3-10 words');
  for (const r of tableRows(section(bible, '4. Universe') || '')) {
    if (r.length > 1 && !r[0].includes('term') && words(r[1]).length > 25) W.push(`3_Production_Bible.md §4 glossary: meaning of '${r[0].slice(0, 30)}' is over 25 words`);
  }
  const resUrls = new Set(withUrl.map((r) => urlOf(r.join(' '))).filter((u): u is string => u !== null));
  for (const u of sortedStrings([...bibUrls].filter((x) => !resUrls.has(x)))) E.push(`3_Production_Bible.md §14: ${u.slice(0, 60)} is not a source in 2_Research.md`);
  const registry = new Set(codesIn(section(bible, 'Reference ID registry') || ''));
  for (const c of sortedStrings([...defined].filter((x) => !registry.has(x)))) W.push(`3_Production_Bible.md: ${c} is not in the Reference ID registry`);

  // ---- shots
  const shots = parseShots(txt['5_Shots.md']);
  if (txt['5_Shots.md'] && !shots.length) E.push("5_Shots.md: no shot blocks found (each starts with '### Shot S01-01 — Scene 1')");
  const err = (s: Shot, msg: string) => { E.push(`${s.label}: ${msg}`); };

  const widths = counter(shots.map((s) => s.label.split('-')[0].length - 1));
  if (widths.size > 1) E.push(`shotLabel scene width is mixed: ${pyDictRepr(widths)}`);
  else if (shots.length && Math.max(...shots.map((s) => s.scene)) >= 100 && [...widths.keys()][0] < 3) {
    E.push('100 or more scenes but shotLabel uses fewer than three scene digits');
  }
  const used = new Set<string>();
  const speakersByScene = new Map<number, string[]>();
  const sceneSlug = new Map<number, string>();
  const perScene = new Map<number, number>();
  const appear = new Map<string, number>();
  const sawCanon = S0_ROW.test(research);
  shots.forEach((s, index) => {
    const i = index + 1;
    const f = s.fields;
    for (const k of SHOT_FIELDS) if (!f.has(k)) err(s, `field '${k}' is missing (write the label and leave it empty if there is nothing to say)`);
    for (const k of f.keys()) if (!KNOWN.has(k)) W.push(`${s.label}: unknown field '${k}'`);
    for (const [k, v] of f) {
      if (SHOT_FIELDS.includes(k) && v && isPlaceholder(v) && !(k === 'cameraMovementPreset' && v === 'none')) err(s, `${k}: placeholder word '${v}' — leave the field empty`);
    }
    if (get(f, 'shotLabel') && get(f, 'shotLabel') !== s.label) err(s, `shotLabel '${get(f, 'shotLabel')}' does not match the heading`);
    if (get(f, 'sceneNumber') && get(f, 'sceneNumber') !== String(s.scene)) err(s, `sceneNumber '${get(f, 'sceneNumber')}' does not match the heading (Scene ${s.scene})`);
    if (parseInt(s.label.split('-')[0].slice(1), 10) !== s.scene) err(s, 'the scene digits in the label do not match the scene number');
    if (f.get('shot') !== String(i)) err(s, `shot is '${f.has('shot') ? f.get('shot') : 'None'}' but this is shot number ${i} in the file (must be 1, 2, 3 … with no gaps)`);
    perScene.set(s.scene, (perScene.get(s.scene) || 0) + 1);
    const pos = perScene.get(s.scene)!;
    if (f.get('sceneShotNumber') !== String(pos) || parseInt(s.label.split('-')[1], 10) !== pos) {
      err(s, `sceneShotNumber / label suffix should be ${pos} (position inside scene ${s.scene})`);
    }
    const slug = get(f, 'sceneSlugline');
    if (!SLUG.test(slug)) err(s, `sceneSlugline does not start with INT. / EXT. / INT./EXT. / I/E.: '${slug}'`);
    if (slug.length > 90) err(s, `sceneSlugline is ${slug.length} characters (max 90)`);
    if (!sceneSlug.has(s.scene)) sceneSlug.set(s.scene, slug);
    if (sceneSlug.get(s.scene) !== slug) err(s, 'sceneSlugline differs from an earlier shot of the same scene');
    const envCodes = codesIn(get(f, 'environment'));
    if (envCodes.length !== 1 || !envCodes[0].startsWith('ENV-') || get(f, 'environment').trim() !== envCodes[0]) {
      err(s, `environment must be exactly one ENV- code, got '${get(f, 'environment')}'`);
    }
    // The speaker is a character's name (the id is no longer a package line); an unknown name is an error, a known one counts as a use.
    if (f.has('voiceCharacterId')) err(s, "voiceCharacterId is not a package line any more: write voiceCharacterName with the character's name from 3_Production_Bible.md §7");
    const vname = get(f, 'voiceCharacterName');
    if (vname) {
      if (!charByName.has(vname)) err(s, `voiceCharacterName '${vname}' is not a character name in 3_Production_Bible.md §7`);
      else used.add(charByName.get(vname)!);
    }
    const kinds: Array<[string, string[]]> = [['environment', ['ENV-']], ['characters', ['CH-', 'DV-']], ['products', ['PROP-']]];
    for (const [k, prefixes] of kinds) {
      const v = get(f, k);
      for (const c of codesIn(v)) {
        used.add(c);
        if (!prefixes.some((p) => c.startsWith(p))) err(s, `${k}: ${c} is the wrong kind of code for this field`);
        else if (!defined.has(c)) err(s, `${k}: ${c} is not defined in 3_Production_Bible.md`);
      }
      const leftover = v.replace(CODE, '').replace(/,/g, '').trim();
      if (v && leftover && !isPlaceholder(v)) err(s, `${k}: use codes only, separated by commas — found '${leftover.slice(0, 40)}'`);
    }
    for (const c of new Set(codesIn(get(f, 'characters')))) appear.set(c, (appear.get(c) || 0) + 1);
    const wordCount = words(get(f, 'prompt')).length;
    if (!get(f, 'prompt')) err(s, 'prompt is empty');
    else if (wordCount > 40) err(s, `prompt has ${wordCount} words (max 40)`);
    const desc = get(f, 'description');
    for (const tag of ['ACTION:', 'AUDIO:']) if (!desc.includes(tag)) err(s, `description has no ${tag} line`);
    if (!get(f, 'keyMessage')) err(s, 'keyMessage is empty');
    if (!get(f, 'cameraAngle')) err(s, 'cameraAngle is empty');
    const yp = get(f, 'cameraYaw / cameraPitch');
    const ym = pyRe('^(?:(-?\\d+(?:\\.\\d+)?)\\s*/\\s*(-?\\d+(?:\\.\\d+)?))$').exec(yp);
    if (!ym) err(s, `cameraYaw / cameraPitch '${yp}' must be two numbers, e.g. 0 / -5`);
    else if (!(-180 <= Number(ym[1]) && Number(ym[1]) <= 180 && -60 <= Number(ym[2]) && Number(ym[2]) <= 60)) err(s, `cameraYaw / cameraPitch '${yp}' is out of range (-180..180 / -60..60)`);
    const cam = get(f, 'cameraPresetId');
    const lens = get(f, 'lensPresetId');
    if (cam.includes('/') || lens.includes('/')) err(s, 'camera and lens must be two separate fields');
    const presetFields: Array<[string, string, Map<string, string>]> = [['cameraPresetId', cam, CAMERAS], ['lensPresetId', lens, LENSES],
      ['shotTypePresetId', get(f, 'shotTypePresetId'), SHOT_TYPES], ['lightingPresetId', get(f, 'lightingPresetId'), LIGHTINGS]];
    for (const [field, val, table] of presetFields) {
      if (!val || has(table, val)) continue;
      if (table.has(val)) err(s, `${field} '${val}' is the label; write the id '${table.get(val)}' (see PRESET_IDS.md)`);
      else W.push(`${s.label}: ${field} '${val}' is not in PRESET_IDS.md — confirm the id in the app`);
    }
    const mv = get(f, 'cameraMovementPreset');
    if (mv && !has(MOVES, mv)) {
      if (MOVES.has(mv)) err(s, `cameraMovementPreset '${mv}' is the label; write the id '${MOVES.get(mv)}' (see PRESET_IDS.md)`);
      else err(s, `cameraMovementPreset '${mv}' is not one of the app's sixteen preset ids (see PRESET_IDS.md)`);
    }
    // The optional per-shot choices (plan 48, slice 1): an id the app does not have is an error, since the editor would keep it as typed and ignore it.
    const mv2 = get(f, 'cameraMovementPreset2');
    if (mv2 && (!has(MOVES, mv2) || mv2 === 'none')) err(s, `cameraMovementPreset2 '${mv2}' is not one of the app's movement preset ids (see PRESET_IDS.md)`);
    if (mv2 && (!mv || mv === 'none')) err(s, 'cameraMovementPreset2 is set but cameraMovementPreset is empty or none — a second movement follows a first');
    for (const [name, ids] of [['focusStyle', FOCUS_IDS], ['cameraStability', STABILITY_IDS], ['cameraPace', PACE_IDS]] as const) {
      const value = get(f, name);
      if (value && !ids.includes(value)) err(s, `${name} '${value}' is not one of the app's ids (${ids.join(', ')})`);
    }
    // Plan 48 slice 3 (APP-322): ids of the libraries and numbers in range; the editor keeps a wrong one as typed and ignores it, so it is an error here.
    for (const [name, ids] of [['compositionPresetId', COMPOSITION_IDS], ['weatherPresetId', WEATHER_IDS], ['eyelinePresetId', EYELINE_IDS], ['screenSideId', SCREEN_SIDE_IDS], ['audioPolicy', AUDIO_POLICY_IDS], ['videoResolution', VIDEO_RESOLUTION_IDS]] as Array<[string, string[]]>) {
      const value = get(f, name);
      if (value && !ids.includes(value)) err(s, `${name} '${value}' is not one of the app's ids (${ids.join(', ')})`);
    }
    for (const [name, min, max] of [['focalLengthMm', 8, 800], ['apertureStop', 0.95, 32], ['focusDistanceM', 0.1, 1000], ['clipSeconds', 1, 60]] as const) {
      const value = get(f, name);
      if (value && !(Number.isFinite(Number(value)) && Number(value) >= min && Number(value) <= max)) err(s, `${name} '${value}' must be a number from ${min} to ${max}`);
    }
    const cc = get(f, 'Continuity context');
    if (cc && !/^(auto|force on|force off)$/i.test(cc)) err(s, `Continuity context '${cc}' must be Auto, Force On or Force Off`);
    const vs = get(f, 'voiceSource');
    if (vs && !(VOICE_SOURCES as readonly string[]).includes(vs)) err(s, `voiceSource '${vs}' must be one of ${VOICE_SOURCES.join(', ')}`);
    if (vs && !get(f, 'voiceoverText')) err(s, 'voiceSource is set but voiceoverText is empty');
    const td = get(f, 'transitionOut.duration');
    if (td && !pyRe('^(?:\\d+(\\.\\d+)?)$').test(td)) err(s, `transitionOut.duration '${td}' is not a plain number of seconds`);
    if (!mv && !get(f, 'motionPrompt')) W.push(`${s.label}: both motionPrompt and cameraMovementPreset are empty — the shot has no motion direction`);
    const st = get(f, 'speakerType');
    const vo = get(f, 'voiceoverText');
    const vid = get(f, 'voiceCharacterName');
    if (st && !['narrator', 'character'].includes(st)) err(s, `speakerType '${st}' must be narrator or character`);
    const d = get(f, 'voiceoverDurationSeconds');
    if (vo) {
      if (!vid || !st) err(s, 'voiceoverText is set but voiceCharacterName or speakerType is empty');
      if (!pyRe('^(?:\\d+(\\.\\d+)?)$').test(d)) err(s, `voiceoverDurationSeconds '${d}' is not a plain number`);
      if (speakerSegments(vo).length || pyRe('^[A-Z][A-Za-z ]{1,20}: ').test(vo)) err(s, 'voiceoverText has a speaker label inside it — spoken words only, one speaker per shot');
      if (pyRe('\\([^)]{3,}\\)|\\[[^\\]]{3,}\\]').test(vo)) W.push(`${s.label}: voiceoverText seems to contain a stage direction in brackets`);
      speakersByScene.set(s.scene, [...(speakersByScene.get(s.scene) || []), vid]);
    } else if (vid || st || d) err(s, 'voiceCharacterName / speakerType / voiceoverDurationSeconds are set but voiceoverText is empty');
    if (!['true', 'false'].includes(f.get('voiceChangerEnabled') as string)) err(s, `voiceChangerEnabled must be true or false, got '${get(f, 'voiceChangerEnabled')}'`);
    const dv = get(f, 'creativeDNAOverride');
    if (dv) {
      const pairs = [...dv.matchAll(pyRe('(\\w+)\\s*:\\s*([\\w-]+)', 'g'))];
      if (!pairs.length) err(s, `creativeDNAOverride '${dv}' is not 'field: value' pairs`);
      for (const [, k, v] of pairs) {
        if (k === 'notes') continue;
        if (!(k in DNA)) err(s, `creativeDNAOverride field '${k}' does not exist`);
        else if (!DNA[k].has(v)) err(s, `creativeDNAOverride ${k}: '${v}' is not an allowed value`);
      }
    }
    for (const line of s.sources) {
      const u = urlOf(line);
      if (u && bibUrls.size && !bibUrls.has(u)) err(s, `cites ${u.slice(0, 60)}, which is not in bible §14`);
    }
    if (get(f, 'voiceoverText') && withUrl.length && !sawCanon && !s.sources.length && !s.noFactualClaim) W.push(`${s.label}: has narration but cites no source`);
    const tt = get(f, 'transitionOut.type');
    if (tt && !TRANSITIONS.has(tt)) err(s, `transitionOut.type '${tt}' is not a real transition`);
    const filmWarning = filmOverrideWarning(s.label, get(f, 'filmLookOverride'));
    if (filmWarning) W.push(filmWarning);
  });
  const nums = shots.map((s) => s.scene);
  if (nums.some((n, i) => i > 0 && n < nums[i - 1])) E.push('5_Shots.md: scenes are out of order');
  const scenes = [...new Set(nums)].sort((a, b) => a - b);
  if (scenes.length && scenes.some((n, i) => n !== i + 1)) E.push('5_Shots.md: scene numbers must run 1, 2, 3 … with no gaps');
  for (const c of sortedStrings([...defined].filter((x) => !used.has(x)))) W.push(`${c} is defined in the bible but never used in a shot`);
  for (const [cid, n] of appear) {
    if (n >= 2 && chars.has(cid)) {
      // A voice-only character (the narrator, GEN-010) is never seen even when `characters[]` lists them
      // as this shot's cast; §7 asks only name, description, prompt, voiceNotes, speechStyle for one.
      if (cid === 'CH-NARRATOR' || pyRe('no visual|voice only', 'i').test(get(chars.get(cid)!, 'prompt'))) continue;
      const empty = SHEET_FIELDS.filter((k) => !get(chars.get(cid)!, k));
      if (empty.length) E.push(`3_Production_Bible.md §7: ${cid} appears in ${n} shots but its sheet is missing: ${empty.join(', ')}`);
    }
  }
  // Lock states ("red scarf = scene-dependent; face = flexible") must name locks of the character and a real state.
  for (const [cid, d] of chars) {
    const lockList = get(d, 'consistencyLocks').split(/[;,\n]/).map((x) => x.trim()).filter(Boolean);
    for (const entry of parseLockStates(get(d, 'lockStates'), lockList).skipped) {
      W.push(`3_Production_Bible.md §7: ${cid} lock state '${entry}' needs the form 'lock = locked | flexible | scene-dependent | not applicable' for a lock in consistencyLocks`);
    }
  }
  // The app makes one lock for each semicolon. Commas and no semicolon read there as ONE long lock (GEN-039); the same line as the Python checker.
  for (const [cid, d] of chars) {
    const rawLocks = get(d, 'consistencyLocks');
    if (rawLocks.includes(',') && !rawLocks.includes(';')) {
      W.push(`3_Production_Bible.md §7: ${cid} consistencyLocks has commas and no semicolon, so the app reads it as ONE lock; separate the locks with semicolons (a; b; c)`);
    }
    const lockWords = rawLocks.split(/\s+/).filter(Boolean).length;
    if (ctx.lockWordLimit && lockWords > ctx.lockWordLimit) {
      W.push(`3_Production_Bible.md §7: ${cid} consistencyLocks has ${lockWords} words; keep it to ${ctx.lockWordLimit} or fewer (3 or 4 short details), because every shot repeats it in a prompt of 40 words at most`);
    }
  }
  // Relationships name characters of this bible ("Bolt: best friend (note); Ana: student"); a name that is not one is a warning.
  const castNames = new Set([...chars.values()].map((d) => get(d, 'name').trim().toLowerCase()).filter(Boolean));
  for (const [cid, d] of chars) {
    for (const entry of get(d, 'relationships').split(';').map((x) => x.trim()).filter(Boolean)) {
      const colon = entry.indexOf(':');
      if (colon <= 0 || !entry.slice(colon + 1).trim()) { W.push(`3_Production_Bible.md §7: ${cid} relationship '${entry}' needs the form 'Name: kind (note)'`); continue; }
      const who = entry.slice(0, colon).trim();
      if (!castNames.has(who.toLowerCase())) W.push(`3_Production_Bible.md §7: ${cid} has a relationship with '${who}', who is not a character of this bible`);
    }
  }
  const speakerIds = [...new Set([...speakersByScene.values()].flat())];
  for (const cid of speakerIds) {
    if (chars.has(cid) && !(get(chars.get(cid)!, 'voiceNotes') && get(chars.get(cid)!, 'speechStyle'))) E.push(`3_Production_Bible.md §7: ${cid} speaks but voiceNotes or speechStyle is empty`);
  }
  // ---- who is speaking: man, woman, boy or girl (briefs that set narratorVoice)
  const nv = get(brief, 'narratorVoice').trim().toLowerCase();
  if (nv) {
    const VT = ['man', 'woman', 'boy', 'girl'];
    const voiceTypes = (text: string): Set<string> => new Set(VT.filter((w) => pyRe(`\\b${w}(?:'s)?\\b`, 'i').test(text || '')));
    if (!VT.includes(nv)) E.push(`1_Brief.md: narratorVoice '${nv}' must be man, woman, boy or girl`);
    for (const cid of sortedStrings(speakerIds)) {
      if (!chars.has(cid)) continue;
      const ch = chars.get(cid)!;
      const unseen = pyRe('no visual|voice only', 'i').test(get(ch, 'prompt'));
      const vn = voiceTypes(get(ch, 'voiceNotes'));
      const ds = voiceTypes(get(ch, 'description'));
      const where = `3_Production_Bible.md §7: ${cid}`;
      if (unseen) {
        const both = new Set([...vn, ...ds]);
        if (both.size > 1) E.push(`${where} voiceNotes and description name more than one of man/woman/boy/girl (${sortedStrings(both).join(', ')}); the app then treats the voice as not set`);
        else if (!vn.size || !ds.size) E.push(`${where} is never seen, so voiceNotes and description must each say man, woman, boy or girl`);
        else if (cid === 'CH-NARRATOR' && VT.includes(nv) && !(both.size === 1 && both.has(nv))) E.push(`${where} is written as a ${[...both][0]} but the brief sets narratorVoice: ${nv}`);
      } else if (vn.size > 1) E.push(`${where} voiceNotes name more than one of man/woman/boy/girl (${sortedStrings(vn).join(', ')})`);
      else if (!vn.size) W.push(`${where} speaks; say man, woman, boy or girl in voiceNotes so the voice stays the same`);
    }
  }
  for (const [cid, ch] of chars) {
    const ss = get(ch, 'speechStyle');
    if (ss && (ss.split(',').length > 4 || words(ss).length > 14 || (ss.split('.').length - 1) > 1)) W.push(`3_Production_Bible.md §7: ${cid} speechStyle should be 2-4 short descriptors separated by commas`);
  }

  // ---- planned length
  let sps = 0;
  const spsParsed = pyFloat(get(brief, 'secondsPerShot'));
  const wantParsed = pyFloat(get(brief, 'lengthSeconds'));
  if (spsParsed !== null && wantParsed !== null) {
    sps = spsParsed;
    const have = shots.reduce((sum, s) => sum + shotSeconds(s, sps), 0);
    if (shots.length && Math.abs(have - wantParsed) > Math.max(sps, 0.1 * wantParsed)) W.push(`brief asks for ${fmtG(wantParsed)}s; the ${shots.length} shots add up to ${fmtG(have)}s`);
  }
  const sceneSecs = new Map<number, number>();
  for (const s of shots) sceneSecs.set(s.scene, (sceneSecs.get(s.scene) || 0) + shotSeconds(s, sps));
  for (const s of shots) {
    const d = get(s.fields, 'voiceoverDurationSeconds');
    const dn = d ? pyFloat(d) : null;
    const planned = pyFloat(get(brief, 'secondsPerShot', '0') || '0');
    if (d && dn !== null && planned !== null && dn > planned && planned > 0) err(s, `voiceoverDurationSeconds ${d} is longer than the planned ${get(brief, 'secondsPerShot')}s shot`);
  }

  // ---- chapters cover every scene
  const covered: number[] = [];
  for (const r of tableRows(section(bible, '13. Chapters'))) {
    const m = pyRe('(\\d+)\\s*[–-]\\s*(\\d+)').exec(r.length > 1 ? r[1] : '');
    if (m) for (let n = Number(m[1]); n <= Number(m[2]); n += 1) covered.push(n);
  }
  if (scenes.length && JSON.stringify([...covered].sort((a, b) => a - b)) !== JSON.stringify(scenes)) E.push(`3_Production_Bible.md §13: chapter scene ranges must cover scenes 1–${scenes.length} exactly once each`);

  // ---- script matches shots
  const scriptLines = splitLines(txt['4_Script.txt']);
  const slugs = scriptLines.map((l) => l.trim()).filter((l) => SLUG.test(l));
  for (const l of scriptLines) if (l.length > 90 && SLUG.test(l.trim())) E.push(`4_Script.txt: slugline longer than 90 characters: '${l.slice(0, 50)}…'`);
  if (txt['4_Script.txt'] && scenes.length) {
    if (slugs.length !== scenes.length) E.push(`4_Script.txt has ${slugs.length} sluglines but 5_Shots.md has ${scenes.length} scenes — one slugline per scene`);
    else scenes.forEach((n, i) => { if (slugs[i].toUpperCase() !== (sceneSlug.get(n) as string).toUpperCase()) E.push(`4_Script.txt: slugline ${n} '${slugs[i]}' does not match scene ${n}'s sceneSlugline '${sceneSlug.get(n)}'`); });
  }
  checkStructure(brief, bible, shots, E, W, ctx);
  checkAppQa(brief, chars, shots, speakersByScene, W);
  if (ctx.cameraGrammar) checkCameraGrammar(shots, W);
  checkYoutube(files.youtube === undefined ? undefined : files.youtube.replace(/\r\n?/g, '\n'), brief, bible, shots, sceneSecs, E, W, ctx.youtubeLimits);
  return { errors: E, warnings: W, shots: shots.length, scenes: scenes.length };
};

