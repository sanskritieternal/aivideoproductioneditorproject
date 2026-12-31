// Step 4, second part, the shots: the shot list the script and the cards make, the text of 5_Shots.md in the generator's layout (the 28
// fields, the sound lines, the sources), the registry and the thumbnail row of the bible, the checks the screen shows (the generator's own
// checker on the whole package), the prompts for a chapter's shots and the strict reading of the model's answers. Plain functions only (they
// run under node's test runner).

import { bibleOf, bibleToText, extrasOf, type MarketingRow } from './bible.ts';
import { briefToText, parseNumber, type Brief } from './brief.ts';
import { checkProject, type CheckContext, type ProjectFiles } from './checker/index.ts';
import {
  CAMERA_MOVEMENT_PRESETS, CAMERA_PRESET_OPTIONS, LENS_PRESET_OPTIONS, LIGHTING_PRESET_OPTIONS, SHOT_TYPE_PRESET_OPTIONS, resolvePresetId, type PresetOption,
} from '../data/shotPresetIds.ts';
import { CAMERA_RULES_BLOCK } from '../data/cameraRules.ts';
import { aliasDrafts } from './presetAliases.ts';
import { findingLine, planFindings, type CameraRuleShot, type RuleFinding } from '../services/cameraRuleChecks.ts';
import { formatOutfitPicks, parseOutfitPicks, parseOutfits } from '../services/characterWardrobe.ts';
import { researchOf, researchToText } from './research.ts';
import { SHOT_FIELDS_PROMPT, continuityText, readAudioPolicyId, readContinuity, readDna, readFeelId, readKnowledgeId, readPersona, readRangedNumber, readTransitionSeconds, readVideoResolution } from './shotFields.ts';
import { FOCUS_IDS, PACE_IDS, STABILITY_IDS } from './shotIds.ts';
import { castOf, chosenVoice, readCast, withNarratorCast } from './shotCast.ts';
import { scriptOf, scriptToText, sceneCards, wordsPerSecond } from './script.ts';
import { musicCueFor, musicForNiche } from './music.ts';
import { nicheMoveFindings, type ShotMoves } from './nicheCompliance.ts';
import { DEFAULT_FRAME_RULES } from './types.ts';
import type { MusicStyle, Niche, Run, ScriptLine, ShotDraft, Shots } from './types.ts';

export const TRANSITION_IDS = ['CROSS_FADE', 'FADE_TO_BLACK', 'FADE_TO_WHITE', 'DIP_TO_WHITE', 'ZOOM_IN', 'SWIPE_LEFT', 'GLITCH_CUT', 'WHIP_PAN', 'WHIP_PAN_LEFT', 'WHIP_PAN_RIGHT', 'PUSH_UP', 'PUSH_DOWN', 'LIGHTNING_FLASH', 'FILM_BURN'];
const NARRATOR_CODE = 'CH-NARRATOR';

export const emptyDraft = (): ShotDraft => ({
  action: '', prompt: '', keyMessage: '', cameraAngle: '', shotType: '', lighting: '', camera: '', lens: '', yaw: 0, pitch: 0, motionPrompt: '', movement: 'none', music: '', sfx: '', transition: '', sources: '',
});
export const emptyShots = (): Shots => ({ drafts: {}, cardDrawn: 'video', thumbnailShot: 0 });
export const shotsOf = (run: Run): Shots => run.shots ?? emptyShots();
export const withShots = (run: Run, shots: Shots, now: string = new Date().toISOString()): Run => ({ ...run, shots, updatedAt: now });

// ---- keeping written shots with their scene -----------------------------------------------------------------------------------------

const SCENE_KEY = /^(\d+)\.(.+)$/;

/**
 * Written shots are kept under `<scene index>.<n>` / `<scene index>.card.<kind>`, so moving, adding or removing a scene would
 * leave each scene's shots under the wrong number. `remap` says where an old scene index goes (a new index, or null when
 * the scene is gone and its shots go with it); every draft key follows. Returns the same object when nothing moves.
 */
export const remapSceneDrafts = (shots: Shots, remap: (oldIndex: number) => number | null): Shots => {
  const drafts: Record<string, ShotDraft> = {};
  let changed = false;
  for (const [key, draft] of Object.entries(shots.drafts)) {
    const match = SCENE_KEY.exec(key);
    if (!match) { drafts[key] = draft; continue; }
    const target = remap(Number(match[1]));
    if (target === null) { changed = true; continue; }
    const next = `${target}.${match[2]}`;
    if (next !== key) changed = true;
    drafts[next] = draft;
  }
  return changed ? { ...shots, drafts } : shots;
};

/** Where an old scene index goes when scenes `a` and `b` swap places. */
export const remapForSwap = (a: number, b: number) => (index: number): number => (index === a ? b : index === b ? a : index);
/** ...when a scene is inserted at `at` (later scenes move down by one). */
export const remapForInsert = (at: number) => (index: number): number => (index >= at ? index + 1 : index);
/** ...when the scene at `at` is removed (its shots go; later scenes move up by one). */
export const remapForRemove = (at: number) => (index: number): number | null => (index === at ? null : index > at ? index - 1 : index);
/**
 * ...when one chapter's scenes are all replaced (the AI drafted the chapter again): the replaced scenes' shots go, and the
 * scenes of every other chapter keep their shots, paired in order.
 */
export const remapForChapterReplace = (oldScenes: Array<{ chapter: number }>, newScenes: Array<{ chapter: number }>, chapter: number) => {
  const keptNew: number[] = [];
  newScenes.forEach((scene, index) => { if (scene.chapter !== chapter) keptNew.push(index); });
  const toNew = new Map<number, number | null>();
  let k = 0;
  oldScenes.forEach((scene, index) => {
    if (scene.chapter === chapter) { toNew.set(index, null); return; }
    toNew.set(index, k < keptNew.length ? keptNew[k] : null);
    k += 1;
  });
  return (index: number): number | null => (toNew.has(index) ? (toNew.get(index) as number | null) : index);
};

// ---- the shot list ----------------------------------------------------------------------------------------------------------------

export type PlanShot = {
  /** `<scene index>.<n>` for a narrated shot, `<scene index>.card.<kind>` for a card. */
  key: string;
  /** Position in the film, from 1. */
  number: number;
  label: string;
  /** Scene number, from 1. */
  scene: number;
  chapter: number;
  position: number;
  kind: 'narrated' | 'title' | 'chapter' | 'end';
  cardText: string;
  /** The spoken words of this shot (one speaker), or none. */
  speaker: string;
  text: string;
  seconds: number;
  sceneIndex: number;
};

const per = (brief: Brief): number => parseNumber(brief.secondsPerShot ?? '') || 8;
const cardKey = { title: 'titleCardSeconds', chapter: 'bannerSeconds', end: 'endCardSeconds' } as const;
// A card lasts the seconds the brief gives it; without them it takes the Library's "Shots one card takes" shots of the usual length (one by default; APP-252).
const cardSeconds = (brief: Brief, kind: 'title' | 'chapter' | 'end', shotsPerCard = 1): number => parseNumber(brief[cardKey[kind]] ?? '') || per(brief) * Math.max(1, Math.round(shotsPerCard) || 1);

/** The wording of the Library's frame rules for one card when you changed it from the generator's own; null when it is still the default, so the default text of the files does not change. */
export const cardWording = (run: Run, kind: 'title' | 'chapter' | 'end'): string | null => {
  const card = ({ title: 'title', chapter: 'banner', end: 'end' } as const)[kind];
  const own = run.snapshots.frameRules?.rules.find((rule) => rule.card === card)?.added.trim() ?? '';
  const stock = DEFAULT_FRAME_RULES.rules.find((rule) => rule.card === card)?.added.trim() ?? '';
  return own && own !== stock ? own : null;
};
const sentences = (text: string): string[] => text.split(/(?<=[.!?…।])\s+/).map((s) => s.trim()).filter(Boolean);
const countWords = (text: string): number => text.split(/\s+/).filter(Boolean).length;
const spokenCards = (brief: Brief): boolean => (brief.cardNarration || 'on') !== 'off';

type Group = { speaker: string; text: string };

/** The spoken lines of a scene shared among its shots: one speaker to a shot, the words split at sentence ends so that the shots carry about the same. */
export const groupLines = (lines: ScriptLine[], shots: number): Group[] => {
  const units: Group[] = [];
  for (const line of lines) for (const sentence of sentences(line.text.replace(/\s+/g, ' ').trim())) units.push({ speaker: line.speaker, text: sentence });
  if (!units.length) return [];
  const total = units.reduce((sum, u) => sum + countWords(u.text), 0);
  const target = total / Math.max(1, shots);
  const groups: Group[] = [];
  let words = 0;
  for (const unit of units) {
    const last = groups[groups.length - 1];
    const startNew = !last || last.speaker !== unit.speaker || (words >= target && groups.length < shots);
    if (startNew) { groups.push({ speaker: unit.speaker, text: unit.text }); words = countWords(unit.text); } else { last.text = `${last.text} ${unit.text}`; words += countWords(unit.text); }
  }
  return groups;
};

const padScene = (n: number, scenes: number): string => String(n).padStart(scenes >= 100 ? 3 : 2, '0');

/** Every shot of the film in order, with the cards where the structure puts them. */
export const shotPlan = (run: Run): PlanShot[] => {
  const script = scriptOf(run);
  const cards = sceneCards(run, script);
  const out: PlanShot[] = [];
  const seconds = per(run.brief);
  script.scenes.forEach((scene, sceneIndex) => {
    let position = 0;
    const push = (partial: Pick<PlanShot, 'key' | 'kind' | 'cardText' | 'speaker' | 'text' | 'seconds'>) => {
      position += 1;
      out.push({ ...partial, number: out.length + 1, label: `S${padScene(sceneIndex + 1, script.scenes.length)}-${String(position).padStart(2, '0')}`, scene: sceneIndex + 1, chapter: scene.chapter, position, sceneIndex });
    };
    const spokenFor = (kind: 'title' | 'chapter', text: string): { speaker: string; text: string } => {
      if (!spokenCards(run.brief)) return { speaker: '', text: '' };
      const preview = kind === 'title' ? script.titlePreview : script.chapters[scene.chapter]?.preview ?? '';
      const title = text.replace(/\s*:\s*/g, ', ');
      return { speaker: 'NARRATOR (V.O.)', text: [title, preview].filter((s) => s.trim()).map((s) => s.replace(/\s+/g, ' ').trim()).join('. ').replace(/\.\./g, '.').replace(/\.$/, '') + '.' };
    };
    for (const card of cards[sceneIndex]) {
      if (card.kind === 'end') continue;
      push({ key: `${sceneIndex}.card.${card.kind}`, kind: card.kind, cardText: card.text, ...spokenFor(card.kind, card.text), seconds: cardSeconds(run.brief, card.kind, run.snapshots.frameRules.shotsPerCard) });
    }
    const groups = groupLines(scene.lines, scene.shots);
    const count = Math.max(scene.shots, groups.length);
    for (let n = 0; n < count; n += 1) push({ key: `${sceneIndex}.${n + 1}`, kind: 'narrated', cardText: '', speaker: groups[n]?.speaker ?? '', text: groups[n]?.text ?? '', seconds });
    for (const card of cards[sceneIndex]) if (card.kind === 'end') push({ key: `${sceneIndex}.card.end`, kind: 'end', cardText: '', speaker: '', text: '', seconds: cardSeconds(run.brief, 'end', run.snapshots.frameRules.shotsPerCard) });
  });
  return out;
};

// ---- the text ----------------------------------------------------------------------------------------------------------------------

const flat = (text: string): string => text.replace(/```/g, "'''").replace(/\s*\n\s*/g, ' ').trim();
const field = (key: string, value: string): string => (value.trim() ? `${key}: ${flat(value)}` : `${key}:`);
const num = (value: number): string => String(Math.round(value * 10) / 10);
const abbreviation = (id: string): string => ({ extreme_closeup: 'ECU', closeup: 'CU', medium_closeup: 'MCU', medium: 'MS', medium_long: 'MLS', full_body: 'FS' } as Record<string, string>)[id] ?? (/wide|establishing/i.test(id) ? 'WS' : id ? id.toUpperCase().slice(0, 4) : 'WS');
const transitionLabel = (id: string): string => id.toLowerCase().replace(/_/g, ' ');

const speakerCode = (run: Run, speaker: string): { id: string; type: string } => {
  if (!speaker) return { id: '', type: '' };
  if (/^NARRATOR\b/i.test(speaker)) return { id: NARRATOR_CODE, type: 'narrator' };
  const match = bibleOf(run).characters.find((c) => (c.fields.name || '').trim().toUpperCase() === speaker.trim().toUpperCase());
  return { id: match?.id ?? '', type: 'character' };
};

/** Whose voice says a shot's line: the character chosen on the shot card when the bible has it, else the speaker named in the script (APP-248). */
const voiceFor = (run: Run, speaker: string, voice: string | undefined): { id: string; type: string } => chosenVoice(bibleOf(run), voice) ?? speakerCode(run, speaker);

/** The package line for the speaker is the character's name, exactly as the bible writes it (GEN-048); the import turns it back into the id. */
const voiceNameOf = (run: Run, id: string): string => bibleOf(run).characters.find((c) => c.id === id)?.fields.name?.trim() || id;

/** Who is in frame in a narrated shot: its own choice, else the scene's characters and props (APP-248). */
export const shotCodes = (run: Run, sceneIndex: number, draft?: Pick<ShotDraft, 'cast'> | null): string[] => castOf(scriptOf(run).scenes[sceneIndex]?.characters ?? [], draft?.cast);

/** The source lines (url | title | tags) a scene's narration rests on: the research sources of its facts that have a link and were opened. */
export const sourceLinesFor = (run: Run, facts: string[]): string[] => {
  const research = researchOf(run);
  const out: string[] = [];
  for (const id of facts) {
    const fact = research.facts.find((f) => f.id === id);
    for (const sourceId of fact?.sources ?? []) {
      const source = research.sources.find((s) => s.id === sourceId);
      if (!source || !source.url.trim() || !source.checked) continue;
      const line = `${source.url.trim()} | ${source.title.trim()} | ${source.tags.trim()}`;
      if (!out.includes(line)) out.push(line);
    }
  }
  return out;
};

const placeName = (run: Run, code: string): string => bibleOf(run).places.find((p) => p.id === code)?.name ?? code;

const cardPrompt = (kind: 'title' | 'chapter' | 'end', text: string, place: string, drawn: 'video' | 'app'): string => {
  const scene = place.split(/\s+/).slice(0, 8).join(' ').toLowerCase();
  if (kind === 'end') return `a calm, clear view of ${scene}, soft light, nothing moving, no people`;
  return drawn === 'video'
    ? `the words "${text}" in large clear lettering, centred, over a calm view of ${scene}; these exact words are the only text in the picture`
    : `a plain, calm view of ${scene}, soft light, nothing moving`;
};

const draftOf = (shots: Shots, key: string): ShotDraft | null => shots.drafts[key] ?? null;

/** The run with the Library's replaced preset ids written in (Shot presets > Replace). The same run comes back with no aliases. */
export const aliasRun = (run: Run, aliases: Record<string, string> | undefined): Run => {
  if (!aliases || Object.keys(aliases).length === 0) return run;
  const shots = shotsOf(run);
  const drafts = aliasDrafts(shots.drafts, aliases);
  return drafts === shots.drafts ? run : withShots(run, { ...shots, drafts }, run.updatedAt);
};

/** The text of 5_Shots.md. Pass the Library's preset aliases to write the replaced ids instead of the ones the draft holds. */
export const shotsToText = (run: Run, aliases?: Record<string, string>): string => {
  if (aliases && Object.keys(aliases).length) run = aliasRun(run, aliases);
  const script = scriptOf(run);
  const shots = shotsOf(run);
  const plan = shotPlan(run);
  const bible = bibleOf(run);
  const title = bible.basics.title || run.name;
  const total = plan.reduce((sum, s) => sum + s.seconds, 0);
  const out: string[] = [`# Shots — ${flat(title)}`, '', `${plan.length} shots in ${script.scenes.length} scenes, planned at ${num(per(run.brief))} seconds each, ${num(total)} seconds.`, ''];
  for (const s of plan) {
    const scene = script.scenes[s.sceneIndex];
    const draft = draftOf(shots, s.key) ?? emptyDraft();
    const card = s.kind !== 'narrated';
    const voice = voiceFor(run, s.speaker, card ? undefined : draft.voice);
    const codes = card ? [] : castOf(scene.characters, draft.cast);
    const characters = withNarratorCast(codes.filter((c) => /^(CH|DV)-/.test(c)), voice, !card && Boolean(s.text), bible);
    const products = codes.filter((c) => /^PROP-/.test(c));
    const chapterTitle = (script.chapters[scene.chapter]?.title || '').toUpperCase();
    const place = placeName(run, scene.environment);
    const typeId = card ? '' : draft.shotType;
    const spokenSeconds = s.text ? Math.min(s.seconds, Math.round((countWords(s.text) / wordsPerSecond(run.brief)) * 10) / 10) : 0;
    const prompt = card ? cardPrompt(s.kind as 'title' | 'chapter' | 'end', s.cardText, place, shots.cardDrawn) : draft.prompt;
    const audio = card
      ? (s.text ? 'The narrator speaks the title.' : s.kind === 'end' ? 'Music settles to quiet, no dialogue.' : 'Soft music only, no dialogue.')
      : [s.text ? (voice.type === 'narrator' ? 'Narrator speaks the line.' : 'The character speaks the line.') : 'No dialogue.', draft.sfx].filter(Boolean).join(' ');
    const action = card
      ? (cardWording(run, s.kind as 'title' | 'chapter' | 'end') ?? (s.kind === 'end' ? 'End card: a calm, clear scene that holds still. No text.' : `${s.kind === 'title' ? 'Title card' : 'Chapter banner'} over the calm scene. Nothing moves.`))
      : draft.action || scene.action;
    const description = [
      `${String(s.number).padStart(3, '0')} / ${s.label} | ${num(s.seconds)}s | ${abbreviation(typeId)}`,
      `SCENE ${padScene(s.scene, script.scenes.length)} — ${chapterTitle || flat(scene.slugline)}`,
      `Location: ${place}`,
      ...(card ? [`CARD: ${s.kind}${s.kind === 'end' ? '' : ` | "${s.cardText}" | drawn: ${shots.cardDrawn}`}`] : []),
      `ACTION: ${flat(action)}`,
      `AUDIO: ${flat(audio)}`,
      ...(draft.transition && !card ? [`Planned transition out: ${transitionLabel(draft.transition)}.`] : []),
      'STATUS: Planned, unrendered.',
    ];
    const sourceLines = card ? [] : sourceLinesFor(run, scene.facts);
    const extraSources = draft.sources.split('\n').map((l) => l.trim()).filter(Boolean);
    const music = s.position === 1 ? (draftOf(shots, `${s.sceneIndex}.1`)?.music ?? '') : '';
    const sound = card ? (s.text ? 'Soft ambience under the narrator.' : '') : draft.sfx;
    out.push(
      '```', `### Shot ${s.label} — Scene ${s.scene}`, '',
      field('shot', String(s.number)), field('sceneNumber', String(s.scene)), field('sceneShotNumber', String(s.position)), field('shotLabel', s.label),
      field('sceneSlugline', scene.slugline), field('environment', scene.environment), field('characters', characters.join(', ')), field('products', products.join(', ')), '',
      '# Storyboard', field('prompt', prompt), 'description: |', ...description.map((l) => `  ${l}`),
      field('keyMessage', card ? (s.kind === 'title' ? "The film's title." : s.kind === 'chapter' ? 'A new chapter begins.' : 'The film ends.') : draft.keyMessage),
      field('cameraAngle', card ? 'wide, locked' : draft.cameraAngle),
      field('shotTypePresetId', typeId), field('lightingPresetId', card ? '' : draft.lighting), field('cameraPresetId', card ? '' : draft.camera), field('lensPresetId', card ? '' : draft.lens),
      `cameraYaw / cameraPitch: ${card ? '0 / 0' : `${num(draft.yaw)} / ${num(draft.pitch)}`}`,
      field('visualTriggers', card ? '' : (draft.triggers ?? '').trim()), field('directorPersonaOverride', card ? '' : (draft.persona ?? '').trim()), field('creativeDNAOverride', card ? '' : (draft.dna ?? '').trim()),
      ...(!card && (draft.leaveOut ?? '').trim() ? [field('leaveOut', draft.leaveOut ?? '')] : []), 'analysisNotes:', '',
      '# Filming',
      field('motionPrompt', card ? (s.kind === 'end' ? 'Locked camera, no movement, the picture holds still.' : 'Locked camera, no movement, the text stays still and fully visible.') : draft.motionPrompt),
      field('cameraMovementPreset', card ? 'none' : draft.movement || 'none'),
      ...(!card && (draft.filmLookOverride ?? '').trim() ? [field('filmLookOverride', (draft.filmLookOverride ?? '').trim())] : []),
      // The optional choices of plan 48 slice 1: a line only when it is filled, so a shot that leaves them out reads exactly as before.
      ...(card ? [] : [
        ['cameraMovementPreset2', draft.movement2 && draft.movement2 !== 'none' && (draft.movement || 'none') !== 'none' ? draft.movement2 : ''],
        ['focusStyle', draft.focus ?? ''], ['cameraStability', draft.stability ?? ''], ['cameraPace', draft.pace ?? ''],
        ['Continuity context', continuityText(draft.continuity)], ['voiceSource', s.text ? draft.voiceSource ?? '' : ''], ['outfitSelections', draft.outfits ?? ''],
        ['compositionPresetId', draft.composition ?? ''], ['weatherPresetId', draft.weather ?? ''], ['eyelinePresetId', draft.eyeline ?? ''], ['screenSideId', draft.screenSide ?? ''],
        ['focalLengthMm', draft.focalLength ?? ''], ['apertureStop', draft.aperture ?? ''], ['focusDistanceM', draft.focusDistance ?? ''], ['audioPolicy', draft.audioPolicy ?? ''], ['videoResolution', draft.videoResolution ?? ''], ['clipSeconds', draft.clipSeconds ?? ''],
      ].filter(([, value]) => value.trim()).map(([key, value]) => field(key, value))),
      // A title card, a chapter banner and the end card are filmed for the seconds the brief plans for them (the Setup seconds per shot, or the card's own seconds).
      ...(card ? [field('clipSeconds', num(s.seconds))] : []),
      field('voiceoverText', s.text), field('voiceCharacterName', s.text ? voiceNameOf(run, voice.id) : ''), field('speakerType', s.text ? voice.type : ''),
      field('voiceoverDurationSeconds', s.text ? spokenSeconds.toFixed(1) : ''), 'voiceChangerEnabled: false', '',
      '# 14. Sources cited by this shot', ...[...sourceLines, ...extraSources], '',
      '# 12. Once timelined (UI only)', 'start / end / duration:', field('transitionOut.type', card ? '' : draft.transition), field('transitionOut.duration', draft.transition && !card ? ((draft.transitionSeconds ?? '').trim() || '1') : ''), '',
      '# Sound (read by the importer)', field('Sound — Music cue', music), field('Sound — SFX / ambience', sound), '',
      '# 16. Optional — fill only if this scene needs it (all UI only)', 'Scene Map (blocking):', 'Set Design (3D previs):', 'Avatar (on-camera presenter):', 'Frame guides:', 'OpenPose composition:', '```', '',
    );
  }
  return `${out.join('\n').replace(/\n{3,}/g, '\n\n').trim()}\n`;
};

// ---- the bible's thumbnail row ----------------------------------------------------------------------------------------------

/** The shot the thumbnail row names: the one chosen, else the first narrated shot with a character or prop in frame. */
export const thumbnailShotOf = (run: Run): PlanShot | null => {
  const plan = shotPlan(run);
  const script = scriptOf(run);
  const chosen = plan.find((s) => s.number === shotsOf(run).thumbnailShot && s.kind === 'narrated');
  return chosen ?? plan.find((s) => s.kind === 'narrated' && script.scenes[s.sceneIndex].characters.some((c) => c !== NARRATOR_CODE)) ?? plan.find((s) => s.kind === 'narrated') ?? null;
};

export const marketingRows = (run: Run): MarketingRow[] => {
  const shot = thumbnailShotOf(run);
  if (!shot) return [];
  const scene = scriptOf(run).scenes[shot.sceneIndex];
  const title = bibleOf(run).basics.title || run.name;
  return [{ category: 'thumbnail', name: `${title} — thumbnail v1`, concepts: scene.characters.join(', '), shots: String(shot.number), excerpt: (shot.text || scene.lines[0]?.text || '').slice(0, 160), aspectRatio: run.brief.aspectRatio || '16:9' }];
};

/** The text of 3_Production_Bible.md as the package carries it: with the registry and the thumbnail row filled from the script and the shots. */
export const bibleTextOf = (run: Run): string => bibleToText(bibleOf(run), { ...extrasOf(run), marketing: marketingRows(run) });

// ---- the checks --------------------------------------------------------------------------------------------------------------------

export type ShotIssue = { level: 'error' | 'warning'; text: string };

export const packageOf = (run: Run): ProjectFiles => ({
  brief: briefToText(run.brief, run.defaulted), research: researchToText(researchOf(run), run.name), bible: bibleTextOf(run), script: scriptToText(run), shots: shotsToText(run),
});

const LABEL = /^(?:5_Shots\.md\s+)?(S\d+-\d+)\b/;
const BIBLE_NEWS = /shot|never used|Reference ID registry|§13|appears in|speaks/;

/** A narrated shot is written once it has a picture prompt. */
export const isWritten = (run: Run, key: string): boolean => Boolean(shotsOf(run).drafts[key]?.prompt.trim());

/**
 * The camera rules the shot data can show (data/cameraRules.ts, audit B-009), run on the written shots. Notes only: they are warnings, never errors,
 * and the label is the shot's own (S01-02), not the project label the shared checks write.
 */
export const shotRuleFindings = (run: Run): RuleFinding[] => {
  const drafts = shotsOf(run).drafts;
  const labels = new Map<string, string>();
  const shots: CameraRuleShot[] = [];
  for (const s of shotPlan(run)) {
    const draft = drafts[s.key];
    if (s.kind !== 'narrated' || !draft?.prompt.trim()) continue;
    labels.set(`Shot ${s.scene}.${s.number}`, s.label);
    shots.push({
      id: s.key, sceneNumber: s.scene, sceneShotNumber: s.number, shotNumber: s.number,
      cameraMovementPreset: draft.movement, cameraMovementPreset2: draft.movement2, shotTypePresetId: draft.shotType,
      screenSideId: draft.screenSide, eyelinePresetId: draft.eyeline, characters: shotCast(run, s).inFrame, cameraAngle: draft.cameraAngle,
      lensPresetId: draft.lens, focalLength: draft.focalLength, prompt: draft.prompt, motionPrompt: draft.motionPrompt,
    });
  }
  return planFindings(shots).map((finding) => {
    let text = finding.text;
    let shot = finding.shot;
    for (const [project, own] of labels) {
      text = text.replace(new RegExp(`${project.replace('.', '\\.')}(?!\\d)`, 'g'), own);
      if (shot === project) shot = own;
    }
    return { ...finding, shot, text };
  });
};

/** The written shots' camera moves and whether a deity is in frame, for the niche's own camera rules (C-009). */
export const nicheMoveShots = (run: Run): ShotMoves[] =>
  shotPlan(run).filter((s) => s.kind === 'narrated' && isWritten(run, s.key)).map((s) => {
    const draft = shotsOf(run).drafts[s.key];
    return { label: s.label, moves: [draft.movement, draft.movement2 ?? ''], deity: shotCodes(run, s.sceneIndex, draft).some((code) => code.startsWith('DV-')) };
  });

export const shotsIssues = (run: Run, ctx: CheckContext): ShotIssue[] => {
  const issues: ShotIssue[] = [];
  const plan = shotPlan(run);
  if (!plan.length) return [{ level: 'error', text: 'The script has no scenes, so there are no shots yet.' }];
  const narrated = plan.filter((s) => s.kind === 'narrated');
  const open = new Set(narrated.filter((s) => !isWritten(run, s.key)).map((s) => s.label));
  if (open.size) issues.push({ level: 'error', text: `${open.size} of ${narrated.length} narrated shots have no picture prompt yet. Draft each chapter's shots with AI, or write them.` });
  const script = scriptOf(run);
  script.scenes.forEach((scene, index) => {
    const groups = groupLines(scene.lines, scene.shots);
    if (groups.length > scene.shots) issues.push({ level: 'warning', text: `Scene ${index + 1}: ${groups.length} speakers or turns need ${groups.length} shots (one speaker to a shot) but the script gives it ${scene.shots}; the shot list has ${groups.length}.` });
  });
  for (const s of plan) if (s.text && !voiceFor(run, s.speaker, s.kind === 'narrated' ? shotsOf(run).drafts[s.key]?.voice : undefined).id) issues.push({ level: 'error', text: `${s.label}: the speaker "${s.speaker}" is not a character in the bible, so the shot has no voice.` });
  for (const s of narrated) {
    const draft = shotsOf(run).drafts[s.key];
    if ((draft?.voice ?? '').trim() && !chosenVoice(bibleOf(run), draft?.voice)) issues.push({ level: 'warning', text: `${s.label}: the voice ${draft!.voice!.trim()} chosen for this shot is not a character of the bible any more, so the speaker of the line is used.` });
    const picked = (draft?.outfits ?? '').trim();
    if (!picked) continue;
    for (const problem of checkOutfitPicks(run, s.sceneIndex, picked, shotCodes(run, s.sceneIndex, draft)).problems) issues.push({ level: 'error', text: `${s.label}: the outfit choice ${problem}.` });
  }
  for (const finding of shotRuleFindings(run)) issues.push({ level: 'warning', text: findingLine(finding) });
  for (const text of nicheMoveFindings(run.snapshots.niche, nicheMoveShots(run))) issues.push({ level: 'warning', text });
  // Replaced preset ids (Library > Shot presets > Replace) are rewritten first, so the check only sees ids the app has.
  const checked = ctx.presetAliases && Object.keys(ctx.presetAliases).length ? withShots(run, { ...shotsOf(run), drafts: aliasDrafts(shotsOf(run).drafts, ctx.presetAliases) }, run.updatedAt) : run;
  const result = checkProject(packageOf(checked), ctx);
  const keep = (text: string): boolean => {
    if (/^(1_Brief|2_Research)\.md/.test(text)) return false;
    if (/^3_Production_Bible\.md/.test(text)) return BIBLE_NEWS.test(text);
    const label = LABEL.exec(text)?.[1];
    return !(label && open.has(label));
  };
  for (const text of result.errors) if (keep(text)) issues.push({ level: 'error', text });
  for (const text of result.warnings) if (keep(text)) issues.push({ level: 'warning', text });
  return issues;
};

// ---- asking the model --------------------------------------------------------------------------------------------------------------

export type ShotsAiContext = { niche: Pick<Niche, 'name' | 'sections'> | null; /** The Library's music styles; the ones suggested for the run's niche are offered to the model as a start for the music cue (APP-252). */ music?: MusicStyle[] };

const str = { type: 'STRING' };
const obj = (properties: Record<string, unknown>, required: string[] = []) => ({ type: 'OBJECT', properties, required });
const arr = (items: unknown) => ({ type: 'ARRAY', items });
const ids = (options: PresetOption[]): string => options.map((o) => o.id).join(', ');

/** The narrated shots of one chapter, in order. */
export const chapterShots = (run: Run, chapterIndex: number): PlanShot[] => shotPlan(run).filter((s) => s.kind === 'narrated' && s.chapter === chapterIndex);

export const buildShotsPrompt = (run: Run, chapterIndex: number, context: ShotsAiContext, onlyKeys?: string[], continuation?: string): string => {
  const script = scriptOf(run);
  const bible = bibleOf(run);
  const chapter = script.chapters[chapterIndex];
  // `onlyKeys` asks for some shots of the chapter only (Redo shot); the rest of the prompt is the same, so the answer follows the same rules.
  const list = chapterShots(run, chapterIndex).filter((s) => !onlyKeys || onlyKeys.includes(s.key));
  const suggestedMusic = context.music ? musicForNiche(context.music, (run.brief.niche ?? '').trim()).suggested.slice(0, 4) : [];
  const seconds = per(run.brief);
  // How long the spoken line takes at this run's speaking pace, so the model can lengthen a shot whose line does not fit its planned seconds (GEN-051).
  const spokenNeed = (s: PlanShot): number => (s.text ? Math.ceil((countWords(s.text) / wordsPerSecond(run.brief)) * 2) / 2 : 0);
  const lines = list.map((s) => {
    const scene = script.scenes[s.sceneIndex];
    const place = bible.places.find((p) => p.id === scene.environment);
    const inFrame = shotCodes(run, s.sceneIndex, shotsOf(run).drafts[s.key]).map((code) => {
      const c = bible.characters.find((x) => x.id === code);
      if (c) {
        const names = parseOutfits(c.fields.outfits ?? '').outfits.map((o) => o.name);
        return `${code} ${c.fields.name}: locked look "${(c.fields.consistencyLocks || '').trim()}"; ${c.fields.prompt || c.fields.description || ''}${names.length ? `; outfits: ${names.join(', ')}` : ''}`;
      }
      const p = bible.props.find((x) => x.id === code);
      return p ? `${code} ${p.name}: ${p.prompt || p.description}` : code;
    });
    return [
      `- key ${s.key} (shot ${s.label}, ${seconds} s${spokenNeed(s) > seconds ? `; its spoken line needs about ${spokenNeed(s)} s` : ''})`,
      `  scene: ${scene.slugline}; place ${scene.environment}${place ? ` (${place.name}: ${place.prompt || place.description})` : ''}`,
      `  what is seen: ${scene.action}`,
      `  in frame: ${inFrame.length ? inFrame.join(' | ') : 'nobody'}`,
      // The person took someone out of THIS shot: the scene's own sentence above may still name them, so the model is told by name (APP-248).
      ...((): string[] => {
        const own = readCast(shotsOf(run).drafts[s.key]?.cast);
        if (own === null) return [];
        const left = scene.characters.filter((code) => !own.includes(code)).map((code) => bible.characters.find((c) => c.id === code)?.fields.name || bible.props.find((p) => p.id === code)?.name || code);
        return left.length ? [`  not in this shot: ${left.join(', ')}. The scene text above may name them; do not draw them and do not mention them in the action or the prompt`] : [];
      })(),
      `  spoken in this shot: ${s.text ? `${s.speaker}: "${s.text}"` : '(silent)'}`,
    ].join('\n');
  });
  return [
    'You are writing the shot sheets of one chapter of a video made with an AI production editor. Each shot is one picture and one short clip.',
    'Return only the JSON asked for. Write single lines of plain text. Do not invent characters, places or props that are not listed.',
    '', `Topic: ${run.brief.topic}`, `Look: ${bible.basics.selectedStyle || run.brief.visualStyle}. Tone: ${run.brief.tone}.`,
    context.niche && context.niche.sections.scriptAndShots.length ? `Niche (${context.niche.name}) rules for the script and shots — follow them:\n${context.niche.sections.scriptAndShots.map((i) => `- ${i}`).join('\n')}` : '',
    context.niche && (context.niche.sections.must?.length || context.niche.sections.never?.length) ? `${context.niche.name} niche: what every shot must do and must never do:\n${[...(context.niche.sections.must ?? []).map((i) => `- Must: ${i}`), ...(context.niche.sections.never ?? []).map((i) => `- Never: ${i}`)].join('\n')}` : '',
    context.niche && context.niche.sections.checklist.length ? `Check each of these before you answer (${context.niche.name} checklist):\n${context.niche.sections.checklist.map((i) => `- ${i}`).join('\n')}` : '',
    '', `Chapter ${chapterIndex + 1}: "${chapter?.title ?? ''}" — ${chapter?.summary ?? ''}`, '', 'The shots to write:', ...lines, '',
    CAMERA_RULES_BLOCK, '',
    'For every shot write:',
    '- action: what is seen in this shot, in the present tense, one or two lines. No camera words.',
    '- prompt: the picture prompt, 40 words at most. Name the framing, the place and who is in frame, REPEAT the locked look of every character in frame word for word, end with the look of the film. The locks of the characters in frame use up most of the 40 words, so keep the framing, the place and the look of the film to a few words each, and count the words before you answer.',
    '- keyMessage: one line: what the viewer takes from this shot. cameraAngle: plain words, such as "wide, eye level".',
    `- shotType, one of: ${ids(SHOT_TYPE_PRESET_OPTIONS)}. lighting, one of: ${ids(LIGHTING_PRESET_OPTIONS)}. camera, one of: ${ids(CAMERA_PRESET_OPTIONS)}. lens, one of: ${ids(LENS_PRESET_OPTIONS)}. Use an empty string when no hint is needed.`,
    '- yaw (-180 to 180) and pitch (-60 to 60): the camera angle in degrees; 0 and 0 for a straight view.',
    `- movement, one of: ${ids(CAMERA_MOVEMENT_PRESETS)}; motionPrompt: how the shot moves, in a short sentence (speed and feel).`,
    '- music: the music cue for the scene (style, mood, tempo); write it on the first shot of each scene and leave it empty on the others. sfx: sounds and ambience of this shot, one line.',
    run.channel?.music ? `  The channel "${run.channel.name}" always uses this music: "${run.channel.music}". Start every music cue from it and change only the mood or tempo to fit the scene.` : suggestedMusic.length ? `  Music styles suggested for this niche, as a starting point for the cue: ${suggestedMusic.map((style) => `"${musicCueFor(style)}"`).join('; ')}.` : '',
    `- transition: how the shot ends, one of: ${TRANSITION_IDS.join(', ')}, or an empty string.`,
    SHOT_FIELDS_PROMPT,
    list.some((s) => script.scenes[s.sceneIndex].characters.some((code) => parseOutfits(bible.characters.find((x) => x.id === code)?.fields.outfits ?? '').outfits.length))
      ? '- outfits: for a character shown above with outfits, "Character name = Outfit name" separated by semicolons, only when the script clearly puts that costume on them in this shot; leave it empty for the base look. Use only the outfit names listed above. When the outfit changes the look, the picture prompt must describe that outfit instead of the locked clothing.'
      : '',
    continuation ?? '',
    'Answer with one entry for each key above.',
  ].filter((l) => l !== '').join('\n');
};

export const shotsJsonSchema = (): Record<string, unknown> => obj({
  shots: arr(obj({
    key: str, action: str, prompt: str, keyMessage: str, cameraAngle: str, shotType: str, lighting: str, camera: str, lens: str, yaw: { type: 'NUMBER' }, pitch: { type: 'NUMBER' },
    motionPrompt: str, movement: str, music: str, sfx: str, transition: str,
    outfits: str, movement2: str, focus: str, stability: str, pace: str, continuity: str, persona: str, dna: str, triggers: str, transitionSeconds: str,
    composition: str, weather: str, eyeline: str, screenSide: str, focalLength: str, aperture: str, focusDistance: str, audioPolicy: str, videoResolution: str, clipSeconds: str,
  }, ['key', 'prompt'])),
}, ['shots']);

const text = (value: unknown, max = 600): string => (typeof value === 'string' ? value.replace(/\s*\n\s*/g, ' ').trim().slice(0, max) : '');
const clamp = (value: unknown, lo: number, hi: number): number => { const n = Number(value); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n * 10) / 10)) : 0; };

/** The characters in frame in a scene with the outfit names each has (by lower-case character name). */
export const wardrobeOfScene = (run: Run, sceneIndex: number, codes?: string[]): Map<string, { name: string; outfits: string[] }> => {
  const bible = bibleOf(run);
  const map = new Map<string, { name: string; outfits: string[] }>();
  for (const code of codes ?? scriptOf(run).scenes[sceneIndex]?.characters ?? []) {
    const c = bible.characters.find((x) => x.id === code);
    if (c) map.set((c.fields.name ?? '').toLowerCase(), { name: c.fields.name ?? '', outfits: parseOutfits(c.fields.outfits ?? '').outfits.map((o) => o.name) });
  }
  return map;
};

/** The outfit choices of a shot against the scene's characters and their outfits: what is kept (spelled as the bible spells it) and what is wrong. */
export const checkOutfitPicks = (run: Run, sceneIndex: number, raw: string, codes?: string[]): { text: string; problems: string[] } => {
  const wardrobe = wardrobeOfScene(run, sceneIndex, codes);
  const parsed = parseOutfitPicks(raw);
  const problems = parsed.skipped.map((entry) => `"${entry}" needs the form "Character = Outfit"`);
  const kept: Array<{ character: string; outfit: string }> = [];
  for (const pick of parsed.picks) {
    const who = wardrobe.get(pick.character.toLowerCase());
    if (!who) { problems.push(`${pick.character} is not in frame in this scene`); continue; }
    const outfit = who.outfits.find((name) => name.toLowerCase() === pick.outfit.toLowerCase());
    if (!outfit) { problems.push(`${who.name} has no outfit named "${pick.outfit}"${who.outfits.length ? ` (${who.outfits.join(', ')})` : ''}`); continue; }
    kept.push({ character: who.name, outfit });
  }
  return { text: formatOutfitPicks(kept), problems };
};

export type ShotsMerge = { shots: Shots; ignored: string[] };

/** Reads the model's shots for one chapter: only keys of that chapter's narrated shots, preset ids checked, nothing outside the lists kept. */
export const mergeAiShots = (run: Run, chapterIndex: number, answer: unknown): ShotsMerge => {
  const data = (answer && typeof answer === 'object' ? answer : {}) as Record<string, any>;
  const shots = shotsOf(run);
  const known = new Map(chapterShots(run, chapterIndex).map((s) => [s.key, s]));
  const drafts = { ...shots.drafts };
  const ignored: string[] = [];
  const preset = (options: PresetOption[], raw: unknown, label: string, key: string): string => {
    const written = text(raw, 60);
    if (!written) return '';
    const id = resolvePresetId(options, written);
    if (!id) { ignored.push(`${known.get(key)?.label ?? key}: ${label} "${written}" is not a preset id`); return ''; }
    return id === 'auto' ? '' : id;
  };
  for (const raw of Array.isArray(data.shots) ? data.shots : []) {
    const key = text(raw?.key, 20);
    if (!known.has(key)) { if (key) ignored.push(`an answer for "${key}", which is not a shot of this chapter, was left out`); continue; }
    const movement = resolvePresetId(CAMERA_MOVEMENT_PRESETS, text(raw?.movement, 40));
    if (text(raw?.movement, 40) && !movement) ignored.push(`${known.get(key)!.label}: movement "${text(raw?.movement, 40)}" is not one of the preset ids, so it is none`);
    const transitionRaw = text(raw?.transition, 40).toUpperCase().replace(/[\s-]+/g, '_');
    if (transitionRaw && !TRANSITION_IDS.includes(transitionRaw)) ignored.push(`${known.get(key)!.label}: transition "${text(raw?.transition, 40)}" is not one of the ten, so there is none`);
    const label = known.get(key)!.label;
    const feel = (ids: string[], value: unknown, name: string): string => {
      const id = readFeelId(ids, text(value, 40));
      if (id === undefined) { ignored.push(`${label}: ${name} "${text(value, 40)}" is not one of the app's ids, so it is Auto`); return ''; }
      return id;
    };
    let movement2 = '';
    if (text(raw?.movement2, 40)) {
      const second = resolvePresetId(CAMERA_MOVEMENT_PRESETS, text(raw?.movement2, 40));
      if (!second || second === 'none') ignored.push(`${label}: second movement "${text(raw?.movement2, 40)}" is not one of the movement ids, so there is none`);
      else if (!movement || movement === 'none') ignored.push(`${label}: a second movement needs a first one, so there is none`);
      else movement2 = second;
    }
    const continuity = readContinuity(text(raw?.continuity, 20));
    if (continuity === undefined) ignored.push(`${label}: continuity "${text(raw?.continuity, 20)}" is not on, off or empty, so it is Auto`);
    const persona = readPersona(text(raw?.persona, 60));
    if (persona === undefined) ignored.push(`${label}: director persona "${text(raw?.persona, 60)}" is not one of the editor's persona ids, so the project's is used`);
    const dna = readDna(text(raw?.dna, 300));
    if (dna.dropped.length) ignored.push(`${label}: Creative DNA ${dna.dropped.slice(0, 3).join('; ')} is not a field and value the app knows, so it was left out`);
    const seconds = readTransitionSeconds(text(raw?.transitionSeconds, 10));
    if (seconds === undefined) ignored.push(`${label}: transition length "${text(raw?.transitionSeconds, 10)}" is not a number of seconds, so it is 1`);
    const wearing = checkOutfitPicks(run, known.get(key)!.sceneIndex, text(raw?.outfits, 300), shotCodes(run, known.get(key)!.sceneIndex, drafts[key]));
    for (const problem of wearing.problems) ignored.push(`${label}: outfit choice ${problem}, so it was left out`);
    const knowledge = (kind: 'composition' | 'weather' | 'eyeline' | 'screenSide', value: unknown, name: string): string => {
      const id = readKnowledgeId(kind, text(value, 60));
      if (id === undefined) { ignored.push(`${label}: ${name} "${text(value, 60)}" is not one of the app's ids, so it is left out`); return ''; }
      return id;
    };
    const ranged = (value: unknown, min: number, max: number, name: string): string => {
      const n = readRangedNumber(value, min, max);
      if (n === undefined) { ignored.push(`${label}: ${name} "${text(value, 20)}" is not a number from ${min} to ${max}, so it is left out`); return ''; }
      return n;
    };
    const policy = readAudioPolicyId(text(raw?.audioPolicy, 30));
    if (policy === undefined) ignored.push(`${label}: audio policy "${text(raw?.audioPolicy, 30)}" is not one of the app's ids, so the scene's or the film's is used`);
    const resolution = readVideoResolution(text(raw?.videoResolution, 10));
    if (resolution === undefined) ignored.push(`${label}: video resolution "${text(raw?.videoResolution, 10)}" is not one of the app's sizes, so the project's or the engine's is used`);
    const prev = drafts[key] ?? emptyDraft();
    drafts[key] = {
      ...prev,
      videoResolution: resolution ?? '',
      composition: knowledge('composition', raw?.composition, 'composition'), weather: knowledge('weather', raw?.weather, 'weather'),
      eyeline: knowledge('eyeline', raw?.eyeline, 'eyeline'), screenSide: knowledge('screenSide', raw?.screenSide, 'screen side'),
      focalLength: ranged(raw?.focalLength, 8, 800, 'focal length'), aperture: ranged(raw?.aperture, 0.95, 32, 'aperture'), focusDistance: ranged(raw?.focusDistance, 0.1, 1000, 'focus distance'), clipSeconds: ranged(raw?.clipSeconds, 1, 60, 'clip length'),
      audioPolicy: policy ?? '',
      outfits: wearing.text, movement2, focus: feel(FOCUS_IDS, raw?.focus, 'focus'), stability: feel(STABILITY_IDS, raw?.stability, 'stability'), pace: feel(PACE_IDS, raw?.pace, 'pace'),
      continuity: continuity ?? '', persona: persona ?? '', dna: dna.text, triggers: text(raw?.triggers, 200), transitionSeconds: TRANSITION_IDS.includes(transitionRaw) ? seconds ?? '' : '',
      action: text(raw?.action, 500), prompt: text(raw?.prompt, 700), keyMessage: text(raw?.keyMessage, 200), cameraAngle: text(raw?.cameraAngle, 100),
      shotType: preset(SHOT_TYPE_PRESET_OPTIONS, raw?.shotType, 'shot type', key), lighting: preset(LIGHTING_PRESET_OPTIONS, raw?.lighting, 'lighting', key),
      camera: preset(CAMERA_PRESET_OPTIONS, raw?.camera, 'camera', key), lens: preset(LENS_PRESET_OPTIONS, raw?.lens, 'lens', key),
      yaw: clamp(raw?.yaw, -180, 180), pitch: clamp(raw?.pitch, -60, 60), motionPrompt: text(raw?.motionPrompt, 300), movement: movement ?? 'none',
      music: text(raw?.music, 300), sfx: text(raw?.sfx, 300), transition: TRANSITION_IDS.includes(transitionRaw) ? transitionRaw : '',
    };
  }
  return { shots: { ...shots, drafts }, ignored };
};

export type AskStructured = (prompt: string, schema: Record<string, unknown>) => Promise<string>;
const parseJson = (reply: string): unknown => {
  const cleaned = reply.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  try { return JSON.parse(cleaned); } catch { return null; }
};

/** A chapter with more shots than this is asked for in pieces of this size, so one answer never has to carry a whole long chapter (audit C-003). */
export const SHOT_REQUEST_CHUNK = 16;

export const draftShotsWithAi = async (ask: AskStructured, run: Run, chapterIndex: number, context: ShotsAiContext, chunkSize: number = SHOT_REQUEST_CHUNK): Promise<ShotsMerge> => {
  const planned = chapterShots(run, chapterIndex);
  if (!planned.length) throw new Error('This chapter has no scenes, so it has no shots.');
  const chunks: string[][] = [];
  const size = Math.max(1, Math.floor(chunkSize) || SHOT_REQUEST_CHUNK);
  for (let i = 0; i < planned.length; i += size) chunks.push(planned.slice(i, i + size).map((s) => s.key));
  const single = chunks.length === 1;
  let current = run;
  const ignored: string[] = [];
  let wroteAny = false;
  let lastProblem = '';
  for (let index = 0; index < chunks.length; index += 1) {
    const keys = chunks[index];
    const continuation = single ? undefined : `This is part ${index + 1} of ${chunks.length} of the chapter's shots. ${index > 0 ? `The shots before these (up to ${planned[index * size - 1].label}) are already written: keep the same look, the same characters' outfits and the same continuity.` : 'Later parts follow.'} Write only the shots listed above.`;
    const answer = parseJson(await ask(buildShotsPrompt(current, chapterIndex, context, single ? undefined : keys, continuation), shotsJsonSchema()));
    if (!answer || typeof answer !== 'object') { lastProblem = 'The model did not return JSON'; if (single) throw new Error('The model did not return JSON, so the shots were not changed. Try again, or choose another text model in Settings.'); continue; }
    const body = single ? answer as Record<string, unknown> : { ...(answer as Record<string, unknown>), shots: (Array.isArray((answer as { shots?: unknown }).shots) ? (answer as { shots: Array<{ key?: unknown }> }).shots : []).filter((entry) => entry && typeof entry.key === 'string' && keys.includes(entry.key)) };
    const result = mergeAiShots(current, chapterIndex, body);
    ignored.push(...result.ignored);
    const wrote = keys.some((key) => result.shots.drafts[key]?.prompt && result.shots.drafts[key] !== shotsOf(current).drafts[key]);
    if (wrote) { wroteAny = true; current = withShots(current, result.shots); }
  }
  if (!wroteAny) throw new Error(`The model's answer had no usable shot, so nothing was changed.${ignored.length ? ` Left out: ${ignored.slice(0, 3).join('; ')}.` : lastProblem ? ` ${lastProblem}.` : ''}`);
  return { shots: shotsOf(current), ignored } as ShotsMerge;
};

/**
 * Asks the model for one shot again (APP-248). Only that shot changes: the chapter's other shots are left as they are even if the model
 * answers for them, and an answer with nothing usable changes nothing.
 */
export const redoShotWithAi = async (ask: AskStructured, run: Run, key: string, context: ShotsAiContext): Promise<ShotsMerge> => {
  const shot = shotPlan(run).find((s) => s.kind === 'narrated' && s.key === key);
  if (!shot) throw new Error('That is not a narrated shot of the film.');
  const answer = parseJson(await ask(buildShotsPrompt(run, shot.chapter, context, [key]), shotsJsonSchema()));
  if (!answer || typeof answer !== 'object') throw new Error('The model did not return JSON, so the shot was not changed. Try again, or choose another text model in Settings.');
  const only = { ...(answer as Record<string, unknown>), shots: (Array.isArray((answer as { shots?: unknown }).shots) ? (answer as { shots: Array<{ key?: unknown }> }).shots : []).filter((entry) => entry && entry.key === key) };
  const result = mergeAiShots(run, shot.chapter, only);
  if (!result.shots.drafts[key]?.prompt || result.shots.drafts[key] === shotsOf(run).drafts[key]) throw new Error(`The model's answer had no usable ${shot.label}, so nothing was changed.${result.ignored.length ? ` Left out: ${result.ignored.slice(0, 3).join('; ')}.` : ''}`);
  return result;
};

export type ShotTotals = { seconds: number; planned: number; narrated: number; cards: number };

/** The live count of step 4: the seconds of every shot and card in the list, against the length the brief asked for. */
export const shotTotals = (run: Run): ShotTotals => {
  const plan = shotPlan(run);
  return { seconds: plan.reduce((sum, s) => sum + s.seconds, 0), planned: parseNumber(run.brief.lengthSeconds ?? '') || 0, narrated: plan.filter((s) => s.kind === 'narrated').length, cards: plan.filter((s) => s.kind !== 'narrated').length };
};

/** Who is in a narrated shot and who speaks it, for the line under the shot: the scene's characters and props by name, and the voice. */
export const shotCast = (run: Run, shot: PlanShot): { inFrame: string[]; voice: string } => {
  const draft = shotsOf(run).drafts[shot.key];
  const bible = bibleOf(run);
  const inFrame = shotCodes(run, shot.sceneIndex, draft).map((code) => bible.characters.find((c) => c.id === code)?.fields.name || bible.props.find((p) => p.id === code)?.name || code);
  // A voice chosen on the shot card shows by its character's name; otherwise the speaker of the line in the script.
  const chosen = chosenVoice(bible, draft?.voice);
  const voice = !shot.text ? '' : chosen ? bible.characters.find((c) => c.id === chosen.id)?.fields.name || chosen.id : shot.speaker;
  return { inFrame, voice };
};

// ---- the run ------------------------------------------------------------------------------------------------------------------------

/** Step 4 is approved when the script is and the shots are, so this needs the script approved and no errors. */
export const approveShots = (run: Run, ctx: CheckContext, now: string = new Date().toISOString()): Run => {
  if (![1, 2, 3].every((step) => run.approved.includes(step)) || !scriptOf(run).approved) throw new Error('Approve the brief, the research, the bible and the script first.');
  if (shotsIssues(run, ctx).some((issue) => issue.level === 'error')) throw new Error('The shots still have errors.');
  return { ...run, approved: [...new Set([...run.approved, 4])].sort((a, b) => a - b), step: Math.max(run.step, 4), updatedAt: now };
};

export const reopenShots = (run: Run, now: string = new Date().toISOString()): Run => ({ ...run, approved: run.approved.filter((step) => step < 4), updatedAt: now });

export const shotsApproved = (run: Run): boolean => run.approved.includes(4);
