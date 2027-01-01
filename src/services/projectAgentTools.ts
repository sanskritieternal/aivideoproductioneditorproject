/**
 * Project Space tools for external agents (Claude Code, Codex, Claude Desktop, REST scripts).
 * They read and write the open project — story bible, script, references (cast, locations,
 * products, props) and storyboard shots — through the same React state the editor renders,
 * so every change is visible in the app at once and saved by its autosave.
 *
 * The merge logic is pure (and unit-tested); `createProjectAgentTools` wires it to App state.
 */
import { fileUrlOf } from '../utils/fileUrl.ts';
import { VIDEO_RESOLUTION_LADDER, isVideoResolution } from '../config/videoResolutionLadder.ts';
import { AUDIO_POLICIES, isAudioPolicy } from './audioPolicy.ts';
import { snapshotProjectNow } from './projectService.ts';
import { beginBatchGuard } from './batchGuard.ts';
import { checkSpend } from './spendGuard.ts';
import { SHOT_VIDEO_PROMPT_GUIDE, buildShotVideoPromptRequest, isStructuredShotPrompt, lintShotVideoPrompt } from '../utils/shotVideoPrompt.ts';
import { findContinuityDefects, getContinuityOverrides, withoutOverrides } from './continuityDefects.ts';
import { findingLine, planFindings, ruleShotOf } from './cameraRuleChecks.ts';
import { KNOWLEDGE_KINDS, knowledgeConflicts, knowledgeSummary, listKnowledge, type KnowledgeKind, type KnowledgeSelection } from '../knowledge/registry.ts';
import { isShotStale, shotStaleness, staleShots } from './shotIdentity.ts';
import type { CharacterOutfit, CreativeDNAProfile, ExtraAsset, ReferenceItem, ResearchSourceLink, SceneWallReel, SceneWallState, ScriptRevision, ShotPrompt, ShotVideoReview, ShotVideoTakeComparison, StoryBible, WorldbuildingCustomLook, WorldbuildingEnvironment, WorldbuildingFaction, WorldbuildingGlossaryEntry, WorldbuildingMapRegion, WorldbuildingState, CreatureWorkshop } from '../types';
import { formatVideoReviewIssues, shotTakes, videoReviewFor } from '../utils/videoReview.ts';
import { createDefaultWorldbuildingState } from '../data/worldbuildingTypes.ts';
import { CUSTOM_LOOK_PREFIX, normalizeLoreCategory } from '../data/loreGuide.ts';
import { unknownLookIds } from './styleLock.ts';
import { listLibraryLooks, resolveLibraryLooks } from '../scriptgen/styleLooks.ts';
import type { StyleVariation, VisualStyle } from '../scriptgen/types.ts';
import { mergeShotsIntoScenes, shotsReplacedByMerge, splitScriptIntoScenes } from '../utils/directorScenes.ts';
import {
  buildSceneShots, DIRECTOR_CAMERA_MOVES, DIRECTOR_CAMERA_RULES, DIRECTOR_COUNT_RULE, DIRECTOR_COVERAGE_RULE, DIRECTOR_FORMAT_RULES, DIRECTOR_LIGHTING,
  DIRECTOR_MOVE_RULE, DIRECTOR_NAMES_RULE, DIRECTOR_PROMPT_RULE, DIRECTOR_COMPOSITION, DIRECTOR_EYELINE, DIRECTOR_SCREEN_SIDE, DIRECTOR_WEATHER, DIRECTOR_SHOT_TYPES, DIRECTOR_TEXT_RULE, reviewScene, reviewStoryboard, summarizeDirectorScenes,
} from '../utils/directorAgent.ts';
import { directorRulesFor } from '../data/commercialSubjects.ts';
// Used only inside functions: projectPackage.ts imports helpers back from this file.
import {
  CAMERA_MOVEMENT_PRESETS, CAMERA_PRESET_OPTIONS, describeUnknownPresets, LENS_PRESET_OPTIONS, LIGHTING_PRESET_OPTIONS,
  normalizeShotPresetFields, SHOT_TYPE_PRESET_OPTIONS, type ShotPresetField,
} from '../data/shotPresetIds.ts';
import type { PackageFile } from './projectPackage.ts';
import { describeConsent, describeProfile } from './characterVoice.ts';
import { cleanLockStates, formatLockStates, parseLockStates } from './characterLocks.ts';
import { appendChanges, describeChange, lockChangeEntries, makeChange, parseChangeNote } from './characterHistory.ts';
import { formatRelationshipList, normalizeRelationshipKind, parseRelationshipList, type CharacterRelationship } from './characterRelationships.ts';
import { buildFilmLookPrompt, describeFilmLook, filmLookLibrary, filmLookWarnings, isFilmLookEmpty, normalizeFilmLook, resolveFilmLookId, type FilmLookSettings } from './filmLook.ts';
import { normalizeFilmLookOverride } from './shotFilmLook.ts';
import { describeDriftReport, findLookDrift, type FrameStats } from './filmLookDrift.ts';

export type ProjectAgentPhase = 'setup' | 'script' | 'worldbuilding' | 'director' | 'concept' | 'scene_wall' | 'storyboard' | 'filming' | 'review' | 'marketing';
export const PROJECT_AGENT_PHASES: ProjectAgentPhase[] = ['setup', 'script', 'worldbuilding', 'director', 'concept', 'scene_wall', 'storyboard', 'filming', 'review', 'marketing'];

/** A folder for a project with none yet, so it has somewhere to autosave right away
 * instead of staying unsaved (and unrecoverable after a crash) until someone picks one. */
const buildDefaultProjectFolderPath = async (name?: string): Promise<string> => {
  const api = (typeof window !== 'undefined' ? (window as any).electron?.project : undefined) as
    { defaultProjectsRoot?: () => Promise<string> } | undefined;
  if (!api?.defaultProjectsRoot) throw new Error('A default projects folder is only available in the desktop app.');
  const root = await api.defaultProjectsRoot();
  const safeName = (name || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60)
    || `untitled_project_${Date.now().toString(36)}`;
  return `${root.replace(/[/\\]+$/, '')}/${safeName}`;
};

const REFERENCE_TYPES: ReferenceItem['type'][] = ['character', 'environment', 'product', 'prop'];
const ENVIRONMENT_TIMES_OF_DAY = ['auto', 'day', 'night', 'sunset', 'sunrise'] as const;
/** Plain string fields on ReferenceItem copied through verbatim when passed. */
const REFERENCE_TEXT_FIELDS = [
  'backstory', 'characterGoals', 'characterArc', 'personalityNotes', 'voiceNotes', 'speechStyle',
  'gestureNotes', 'doDontRules', 'designNotes', 'propStatePrompt', 'leaveOut', 'brandingColorNotes',
  'brandingApplicationPrompt', 'elevenLabsVoiceId', 'elevenLabsModelId', 'elevenLabsOutputFormat', 'recognitionSignature', 'scaleReferenceNote',
] as const;
export const PRODUCTION_FORMAT_IDS: NonNullable<StoryBible['productionFormat']>[] = ['feature', 'short', 'commercial', 'microdrama', 'music-video', 'documentary', 'social', 'explainer', 'audiobook', 'animated-series', 'podcast', 'corporate', 'game-trailer', 'arch-viz', 'travel', 'devotional'];
const PROJECT_TYPES: NonNullable<StoryBible['projectType']>[] = ['teaser', 'trailer', 'short', 'feature', 'commercial', 'micro-drama', 'reelshort', 'explainer', 'documentary-treatment', 'audiobook', 'series-pilot', 'social-short'];

// ---------------------------------------------------------------------------
// Pure helpers

/** Remote and file URLs are useful to an agent; inline data URLs are only noise in a text reply. */
export const describeMediaUrl = (url?: string | null) => {
  if (!url) return null;
  if (url.startsWith('data:')) return '(embedded image — use project_view_image to see it)';
  return url;
};

const clean = <T extends Record<string, unknown>>(value: T): Partial<T> =>
  Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined)) as Partial<T>;

/** Provider errors can echo the whole request (base64 images and all); keep what a person can read. */
export const shortError = (error: unknown, max = 400) => {
  const text = (error instanceof Error ? error.message : String(error)).replace(/"input"\s*:\s*\{[\s\S]*$/, '"input": …').replace(/data:[^"'\s]{80,}/g, 'data:…');
  return text.length > max ? `${text.slice(0, max)}…` : text;
};

const asString = (value: unknown) => (typeof value === 'string' ? value : undefined);
const asCancelCheck = (value: unknown) => (typeof value === 'function' ? value as () => boolean : undefined);
const asStringArray = (value: unknown) => (Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : undefined);
const asNumber = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : undefined);

/** A single hung provider job inside a batch (observed: the editor's own job-tracking kept
 * waiting on a job the provider itself had already finished/dropped) used to block every
 * remaining shot in the same project_generate_shot_images/videos call forever. This races the
 * generation call against a hard ceiling so one stuck shot is reported as a failure and the
 * batch moves on to the next shot instead of hanging indefinitely. */
const withTimeout = <T,>(promise: Promise<T>, ms: number, message: string): Promise<T> =>
  Promise.race([
    promise,
    new Promise<T>((_, reject) => {
      const timer = setTimeout(() => reject(new Error(message)), ms);
      // finally() returns a second promise that rejects whenever `promise` does. Left alone that is
      // an unhandled rejection, which the renderer treats as fatal: it replaced the whole editor
      // window with a "Renderer error" screen every time a provider call failed.
      promise.finally(() => clearTimeout(timer)).catch(() => undefined);
    }),
  ]);

const SHOT_IMAGE_TIMEOUT_MS = 8 * 60 * 1000;
const SHOT_VIDEO_TIMEOUT_MS = 15 * 60 * 1000;

/** A local path to the same file:// form projectService.ts's toFileUrl produces (absolute
 * path, forward slashes, a third slash after the Windows drive letter, URI-encoded). Keeping
 * this in sync with toFileUrl matters: fetchAssetUnlessUnchanged compares the two verbatim
 * to decide whether a file is already where it belongs, so a mismatched format makes it
 * re-copy (and duplicate, with a new "_v2" name) a file that never actually changed. */
const localPathToFileUrl = fileUrlOf;

/** A media URL from either `<kind>Url` or a local `<kind>Path`, normalized to a file:// URL
 * so it matches what's already stored for an unchanged file instead of being treated as a
 * brand-new version (and duplicated on disk) on every save. */
const mediaFrom = (input: Record<string, unknown>, kind: 'image' | 'video') => {
  const url = asString(input[`${kind}Url`]);
  if (url) return url;
  const path = asString(input[`${kind}Path`])?.trim();
  if (!path) return undefined;
  // A single letter before the colon is a Windows drive letter (C:\...), not a URL scheme —
  // every real scheme here (http, https, file, data, blob) is two or more letters.
  return /^[a-z]{2,}:/i.test(path) ? path : localPathToFileUrl(path);
};

/** Append a version and select it (the editor shows the selected version). */
export const withImageVersion = <T extends { imageUrl?: string | null; imageVersions?: string[]; selectedVersionIndex?: number }>(item: T, url: string): T => {
  const versions = [...(item.imageVersions && item.imageVersions.length ? item.imageVersions : item.imageUrl ? [item.imageUrl] : [])];
  if (!versions.includes(url)) versions.push(url);
  return { ...item, imageUrl: url, imageVersions: versions, selectedVersionIndex: versions.indexOf(url) };
};

const withVideoVersion = (shot: ShotPrompt, url: string): ShotPrompt => {
  const versions = [...(shot.videoVersions && shot.videoVersions.length ? shot.videoVersions : shot.videoUrl ? [shot.videoUrl] : [])];
  if (!versions.includes(url)) versions.push(url);
  return { ...shot, videoUrl: url, videoVersions: versions, selectedVideoIndex: versions.indexOf(url) };
};

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export const findReference = (references: ReferenceItem[], key: { id?: string; name?: string; type?: string }) =>
  references.find((ref) => (key.id && ref.id === key.id)
    || (key.name && sameName(ref.name, key.name) && (!key.type || ref.type === key.type)));

/**
 * A voice-only character is never shown, so it must not stay in the visual context that was
 * saved on shots before it was flagged (those entries carry their own copy of its image and are
 * sent with every render of the shot). Returns the same array when nothing had to change.
 */
export const dropContextOfReference = (shots: ShotPrompt[], reference: Pick<ReferenceItem, 'id' | 'name'>): ShotPrompt[] => {
  let changed = false;
  const next = shots.map((shot) => {
    const entries = shot.contextReferences || [];
    const kept = entries.filter((entry) => !(
      sameName(entry.name || '', reference.name || '')
      || entry.id === `ctx-${shot.shot}-${reference.id}-${entry.tag || 'other'}`
    ));
    if (kept.length === entries.length) return shot;
    changed = true;
    return { ...shot, contextReferences: kept };
  });
  return changed ? next : shots;
};

/**
 * The relationships a call writes: the text form ("Bolt: best friend (rides on her shoulder); Mother Sparrow: ally") or a list
 * of { withName, kind, note }. It replaces the whole list; an empty string or list clears it. Undefined means "leave as it is".
 */
const relationshipsFromInput = (value: unknown, _makeId: () => string): CharacterRelationship[] | undefined => {
  if (value === undefined) return undefined;
  // Every entry gets its own id: the id factory of a call may hand out one id for the whole call.
  const makeId = () => `rel-${Date.now().toString(36)}-${Math.random().toString(16).slice(2, 10)}`;
  if (Array.isArray(value)) {
    return value.map((entry, index) => {
      const row = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
      const withName = asString(row.withName ?? row.with ?? row.name)?.trim();
      const kind = asString(row.kind ?? row.type)?.trim();
      if (!withName || !kind) throw new Error(`relationships[${index}] needs a character name (withName) and a kind.`);
      const note = asString(row.note)?.trim();
      return { id: makeId(), withName, kind: normalizeRelationshipKind(kind), ...(note ? { note } : {}) };
    });
  }
  if (typeof value !== 'string') throw new Error('relationships must be text like "Bolt: best friend (note); Ana: teacher" or a list of { withName, kind, note }.');
  const { relationships, skipped } = parseRelationshipList(value, makeId);
  if (skipped.length) throw new Error(`These relationships need the form "Name: kind (optional note)": ${skipped.join(' | ')}`);
  return relationships.map((entry) => ({ ...entry, kind: normalizeRelationshipKind(entry.kind) }));
};

/** Create or update one reference; matched by id, else by type + name. */
export const upsertReference = (references: ReferenceItem[], input: Record<string, unknown>, makeId: () => string) => {
  const type = asString(input.type) as ReferenceItem['type'] | undefined;
  if (type && !REFERENCE_TYPES.includes(type)) throw new Error(`type must be one of ${REFERENCE_TYPES.join(', ')}.`);
  const name = asString(input.name)?.trim();
  const existing = findReference(references, { id: asString(input.id), name, type });
  const textPatch: Record<string, string> = {};
  for (const field of REFERENCE_TEXT_FIELDS) {
    const value = asString(input[field]);
    if (value !== undefined) textPatch[field] = value;
  }
  const patch = clean({
    type,
    name,
    description: asString(input.description),
    prompt: asString(input.prompt),
    tags: asStringArray(input.tags),
    consistencyNotes: asString(input.consistencyNotes),
    consistencyLocks: asStringArray(input.consistencyLocks),
    relationships: relationshipsFromInput(input.relationships, makeId),
    baseAge: asNumber(input.baseAge),
    baseReferenceMode: (['auto', 'neutral', 'outfit'] as const).find((mode) => mode === input.baseReferenceMode),
    characterPerspective: (['auto', 'close_up', 'full_body', 'side', 'profile_full', 'back'] as const).find((value) => value === input.perspective),
    characterBackground: (['auto', 'white', 'black', 'green', 'natural'] as const).find((value) => value === input.background),
    voiceOnly: typeof input.voiceOnly === 'boolean' ? input.voiceOnly : undefined,
    useNotesInPrompts: typeof input.useNotesInPrompts === 'boolean' ? input.useNotesInPrompts : undefined,
    // "male" and "female" are accepted as "man" and "woman".
    voiceType: (['man', 'woman', 'boy', 'girl'] as const).find((value) => value === ({ male: 'man', female: 'woman' } as Record<string, string>)[String(input.voiceType || '').toLowerCase()] || value === String(input.voiceType || '').toLowerCase()),
    environmentTimeOfDay: (ENVIRONMENT_TIMES_OF_DAY as readonly string[]).includes(input.environmentTimeOfDay as string) ? input.environmentTimeOfDay as ReferenceItem['environmentTimeOfDay'] : undefined,
    environmentCoverageZones: asStringArray(input.environmentCoverageZones),
    ...textPatch,
  });
  // Lock states are read against the locks the reference will have; changing the locks drops the states of locks that are gone.
  const locksAfter = (patch.consistencyLocks as string[] | undefined) ?? existing?.consistencyLocks ?? [];
  if (input.lockStates !== undefined) {
    if (typeof input.lockStates !== 'string') throw new Error('lockStates must be text like "red scarf = scene-dependent; face = flexible".');
    const parsed = parseLockStates(input.lockStates, locksAfter);
    if (parsed.skipped.length) throw new Error(`These lock states need the form "lock = locked | flexible | scene-dependent | not applicable" for a lock in consistencyLocks: ${parsed.skipped.join(' | ')}`);
    (patch as Record<string, unknown>).consistencyLockStates = parsed.states;
  } else if (patch.consistencyLocks !== undefined) {
    (patch as Record<string, unknown>).consistencyLockStates = cleanLockStates(locksAfter, existing?.consistencyLockStates);
  }
  // The change history: lock changes are written by themselves, and changeNote adds one entry by hand.
  const newEntries = [] as ReturnType<typeof makeChange>[];
  // Every entry gets its own id: the id factory of a call may hand out one id for the whole call.
  const makeEntry = (entry: Parameters<typeof makeChange>[0]) => makeChange(entry, () => Date.now(), () => `chg-${Date.now().toString(36)}-${Math.random().toString(16).slice(2, 10)}`);
  if (existing && ('consistencyLocks' in patch || 'consistencyLockStates' in patch)) {
    newEntries.push(...lockChangeEntries(
      { locks: existing.consistencyLocks, states: existing.consistencyLockStates },
      { locks: (patch.consistencyLocks as string[] | undefined) ?? existing.consistencyLocks, states: 'consistencyLockStates' in patch ? (patch as Record<string, unknown>).consistencyLockStates as ReferenceItem['consistencyLockStates'] : existing.consistencyLockStates },
      makeEntry,
    ));
  }
  if (input.changeNote !== undefined) {
    if (typeof input.changeNote !== 'string') throw new Error('changeNote must be text like "what | why | scope | scene".');
    const note = parseChangeNote(input.changeNote);
    if ('error' in note) throw new Error(note.error);
    newEntries.push(makeEntry(note));
  }
  if (newEntries.length) (patch as Record<string, unknown>).changeHistory = appendChanges(existing?.changeHistory, newEntries);
  const image = mediaFrom(input, 'image');
  if (existing) {
    let next: ReferenceItem = { ...existing, ...patch };
    if (image) next = withImageVersion(next, image);
    return { references: references.map((ref) => (ref.id === existing.id ? next : ref)), reference: next, created: false };
  }
  if (!name) throw new Error('A new reference needs a name.');
  if (!type) throw new Error(`A new reference needs a type (${REFERENCE_TYPES.join(', ')}).`);
  let created: ReferenceItem = {
    id: asString(input.id) || makeId(),
    type,
    name,
    description: asString(input.description) || '',
    prompt: asString(input.prompt) || asString(input.description) || '',
    imageUrl: null,
    isGenerating: false,
    ...patch,
  };
  if (image) created = withImageVersion(created, image);
  return { references: [...references, created], reference: created, created: true };
};

const SHOT_TEXT_FIELDS = ['prompt', 'description', 'shotLabel', 'sceneSlugline', 'cameraAngle', 'shotTypePresetId', 'lightingPresetId', 'cameraPresetId', 'lensPresetId', 'keyMessage', 'motionPrompt', 'cameraMovementPreset', 'cameraMovementPreset2', 'focusStyle', 'cameraStability', 'cameraPace', 'voiceoverText', 'voiceCharacterId', 'directorPersonaOverride', 'leaveOut'] as const;
const SPEAKER_TYPES = ['narrator', 'character'] as const;

/** Merge shot edits by shot number; new numbers become new shots. `replace` swaps the whole list. */
export const upsertShots = (shots: ShotPrompt[], inputs: Array<Record<string, unknown>>, replace = false) => {
  const base = replace ? [] : shots;
  const byNumber = new Map(base.map((shot) => [shot.shot, shot]));
  let nextNumber = Math.max(0, ...base.map((shot) => shot.shot)) + 1;
  const touched: number[] = [];
  const unknownPresets: Array<{ shot: number; field: ShotPresetField; value: string }> = [];
  const conflictWarnings: string[] = [];
  for (const input of inputs) {
    const number = asNumber(input.shot) ?? nextNumber;
    nextNumber = Math.max(nextNumber, number + 1);
    const current: ShotPrompt = byNumber.get(number) || { shot: number, prompt: '', description: '', characters: [], environment: null };
    let next: ShotPrompt = { ...current };
    for (const field of SHOT_TEXT_FIELDS) {
      const value = asString(input[field]);
      if (value !== undefined) (next as Record<string, unknown>)[field] = value;
    }
    // Camera, lens and movement are looked up by id in the editor; accept the displayed name too.
    const presets = normalizeShotPresetFields(input);
    Object.assign(next, presets.patch);
    for (const entry of presets.unknown) unknownPresets.push({ shot: number, ...entry });
    // A new motion prompt or movement replaces what an earlier filming refinement wrote: the Filming page clears it the same way when the
    // text or a preset is edited there, and without this the refined text of the last render silently wins over the edit (APP-213).
    const motionEdited = next.motionPrompt !== current.motionPrompt || next.cameraMovementPreset !== current.cameraMovementPreset || next.cameraMovementPreset2 !== current.cameraMovementPreset2;
    if (motionEdited) {
      next.filmingContinuityRefinedPrompt = undefined;
      next.filmingContinuityRefinementSummary = undefined;
      next.filmingContinuityRefinementPasses = undefined;
      next.continuityReview = undefined;
    }
    const sceneNumber = asNumber(input.sceneNumber);
    if (sceneNumber !== undefined) next.sceneNumber = sceneNumber;
    const sceneShotNumber = asNumber(input.sceneShotNumber);
    if (sceneShotNumber !== undefined) next.sceneShotNumber = sceneShotNumber;
    // A focal length and an f-stop written as numbers (Release 2): they join the picture prompt when no lens preset is chosen.
    const focalLengthMm = asNumber(input.focalLengthMm);
    if (focalLengthMm !== undefined) next.focalLengthMm = Math.max(8, Math.min(800, focalLengthMm));
    const apertureStop = asNumber(input.apertureStop);
    if (apertureStop !== undefined) next.apertureStop = Math.max(0.95, Math.min(32, apertureStop));
    const focusDistanceM = asNumber(input.focusDistanceM);
    if (focusDistanceM !== undefined) next.focusDistanceM = Math.max(0.1, Math.min(1000, focusDistanceM));
    const cameraYaw = asNumber(input.cameraYaw);
    if (cameraYaw !== undefined) next.cameraYaw = Math.max(-180, Math.min(180, cameraYaw));
    const cameraPitch = asNumber(input.cameraPitch);
    if (cameraPitch !== undefined) next.cameraPitch = Math.max(-60, Math.min(60, cameraPitch));
    const voiceoverDurationSeconds = asNumber(input.voiceoverDurationSeconds);
    if (voiceoverDurationSeconds !== undefined) next.voiceoverDurationSeconds = Math.max(0, voiceoverDurationSeconds);
    const clipSeconds = asNumber(input.clipSeconds);
    if (clipSeconds !== undefined) next.clipSeconds = Math.max(1, Math.min(60, clipSeconds));
    // What sound the shot may have (services/audioPolicy): an id of the list, or empty / null to follow the scene and the project. Anything else is said and left as it was.
    if (input.audioPolicy === null || input.audioPolicy === '') {
      next.audioPolicy = undefined;
    } else if (input.audioPolicy !== undefined) {
      if (isAudioPolicy(input.audioPolicy)) next.audioPolicy = input.audioPolicy;
      else conflictWarnings.push(`Shot ${number}: audioPolicy "${String(input.audioPolicy).slice(0, 30)}" is not one of ${AUDIO_POLICIES.map((entry) => entry.id).join(', ')}, so it was left as it was.`);
    }
    for (const noteField of ['musicCue', 'sfxCue', 'plannedTransition'] as const) {
      const note = asString(input[noteField]);
      if (note !== undefined) next[noteField] = note;
    }
    const speakerType = asString(input.speakerType);
    if (speakerType !== undefined) {
      if (!SPEAKER_TYPES.includes(speakerType as typeof SPEAKER_TYPES[number])) throw new Error(`speakerType must be one of ${SPEAKER_TYPES.join(', ')}.`);
      next.speakerType = speakerType as ShotPrompt['speakerType'];
    }
    const characters = asStringArray(input.characters);
    if (characters) next.characters = characters;
    const products = asStringArray(input.products);
    if (products) next.products = products;
    const visualTriggers = asStringArray(input.visualTriggers);
    if (visualTriggers) next.visualTriggers = visualTriggers;
    const analysisNotes = asStringArray(input.analysisNotes);
    if (analysisNotes) next.analysisNotes = [...new Set([...(current.analysisNotes || []), ...analysisNotes])];
    if (typeof input.voiceChangerEnabled === 'boolean') next.voiceChangerEnabled = input.voiceChangerEnabled;
    if (typeof input.usePreviousShotContext === 'boolean') next.usePreviousShotContext = input.usePreviousShotContext;
    // Who wears which outfit in this shot: { characterId: outfitId }, merged with what the shot has.
    if (input.outfitSelections && typeof input.outfitSelections === 'object' && !Array.isArray(input.outfitSelections)) {
      const picks = Object.entries(input.outfitSelections as Record<string, unknown>).filter(([key, value]) => key && typeof value === 'string' && value);
      if (picks.length) next.outfitSelections = { ...current.outfitSelections, ...Object.fromEntries(picks as Array<[string, string]>) };
    }
    if (input.voiceSource === 'auto' || input.voiceSource === 'model' || input.voiceSource === 'provider' || input.voiceSource === 'none') next.voiceSource = input.voiceSource;
    if (input.textCardMode === 'app' || input.textCardMode === 'model') next.textCardMode = input.textCardMode;
    if (input.creativeDNAOverride && typeof input.creativeDNAOverride === 'object') {
      const overridePatch = cleanCreativeDNAFields(input.creativeDNAOverride as Record<string, unknown>);
      if (Object.keys(overridePatch).length) next.creativeDNAOverride = { ...current.creativeDNAOverride, ...overridePatch };
    }
    // This shot leaves the project film look or uses it at another strength, with a reason (APP-150). null or mode 'project' goes back to the project look.
    if (input.filmLookOverride === null || (input.filmLookOverride && typeof input.filmLookOverride === 'object' && (input.filmLookOverride as Record<string, unknown>).mode === 'project')) {
      next.filmLookOverride = undefined;
    } else if (input.filmLookOverride !== undefined) {
      const override = normalizeFilmLookOverride(input.filmLookOverride);
      if (!override) throw new Error('filmLookOverride needs mode "off", or mode "strength" with intensity 1 to 100, or mode "project" (or null) to follow the project film look.');
      next.filmLookOverride = override;
    }
    // The size this shot is filmed at (plan 54): a size of the ladder, or empty / null to follow the project. Anything else is said and left as it was.
    if (input.videoResolution === null || input.videoResolution === '') {
      next.videoResolution = undefined;
    } else if (input.videoResolution !== undefined) {
      if (isVideoResolution(input.videoResolution)) next.videoResolution = input.videoResolution;
      else conflictWarnings.push(`Shot ${number}: videoResolution "${String(input.videoResolution).slice(0, 20)}" is not one of ${VIDEO_RESOLUTION_LADDER.join(', ')}, so it was left as it was.`);
    }
    if (input.environment === null || typeof input.environment === 'string') next.environment = (input.environment as string | null) || null;
    if (!next.description && next.prompt) next.description = next.prompt;
    if (!next.prompt && next.description) next.prompt = next.description;
    // A continuity-refined prompt overrides the prompt at render time; an edit to what the shot
    // shows (prompt, description, camera side) makes it stale — drop it, as the editor UI does.
    const staleRefinement = next.prompt !== current.prompt || next.description !== current.description || next.cameraYaw !== current.cameraYaw;
    if ((staleRefinement && current.continuityRefinedPrompt) || input.resetContinuity === true) {
      next.continuityRefinedPrompt = undefined;
      next.continuityRefinementSummary = undefined;
      next.continuityRefinementPasses = undefined;
      next.continuityReview = undefined;
    }
    const image = mediaFrom(input, 'image');
    if (image) next = withImageVersion(next, image);
    const video = mediaFrom(input, 'video');
    if (video) next = withVideoVersion(next, video);
    for (const conflict of knowledgeConflicts({ shotType: next.shotTypePresetId, lighting: next.lightingPresetId, lens: next.lensPresetId, movement: next.cameraMovementPreset, composition: next.compositionPresetId, weather: next.weatherPresetId, eyeline: next.eyelinePresetId, screenSide: next.screenSideId })) {
      conflictWarnings.push(`Shot ${number}: ${conflict.message}`);
    }
    byNumber.set(number, next);
    touched.push(number);
  }
  return { shots: [...byNumber.values()].sort((a, b) => a.shot - b.shot), touched, warnings: [...describeUnknownPresets(unknownPresets), ...conflictWarnings] };
};

const WORLD_TEXT_FIELDS = ['universeName', 'genre', 'subGenre', 'tone', 'era', 'coreConflict', 'magicSystem', 'technologyLevel', 'rules', 'history', 'factionsSummary', 'lookNotes', 'mapLegend'] as const;
/** Resolve a region reference (an id, or a region name match) to its id. */
const resolveRegionId = (regions: WorldbuildingState['mapRegions'], ref: unknown): string | undefined => {
  const value = asString(ref)?.trim();
  if (!value) return undefined;
  return regions.find((region) => region.id === value || sameName(region.name, value))?.id;
};
const ENVIRONMENT_TYPES: WorldbuildingEnvironment['containerType'][] = ['region', 'city', 'dungeon', 'settlement', 'frontier', 'sanctuary'];
const FACTION_COLORS = ['#c9a227', '#b3261e', '#3d5a80', '#6a4c93', '#2a9d8f', '#e76f51'];
const REGION_KINDS: WorldbuildingMapRegion['kind'][] = ['continent', 'kingdom', 'city', 'wildlands', 'landmark', 'sea', 'route'];
const REGION_COLORS = ['#a78bfa', '#f59e0b', '#34d399', '#f472b6', '#60a5fa', '#fb923c'];
const CREATIVE_DNA_ENUMS: { [K in keyof CreativeDNAProfile]?: readonly string[] } = {
  directorMode: ['intimate', 'prestige', 'kinetic', 'dreamlike', 'documentary', 'comic', 'product_hero'],
  emotionalVector: ['restrained', 'tender', 'charged', 'anxious', 'triumphant'],
  pacingMode: ['slow_burn', 'measured', 'urgent', 'hyper_cut'],
  characterEnergy: ['stoic', 'playful', 'authoritative', 'chaotic', 'vulnerable', 'magnetic'],
  cameraBehavior: ['locked', 'gliding', 'handheld', 'aggressive'],
  editRhythm: ['invisible', 'motivated', 'music_led', 'trailer'],
  lightingIntent: ['natural', 'contrast', 'golden', 'neon', 'studio'],
};
/** Validate and collect the Creative DNA enum fields present in input, throwing on an invalid value. */
export const cleanCreativeDNAFields = (input: Record<string, unknown>): Partial<CreativeDNAProfile> => {
  const patch: Partial<CreativeDNAProfile> = {};
  for (const [field, allowed] of Object.entries(CREATIVE_DNA_ENUMS) as Array<[keyof CreativeDNAProfile, readonly string[]]>) {
    const value = input[field];
    if (value === undefined) continue;
    if (!allowed.includes(value as string)) throw new Error(`${field} must be one of ${allowed.join(', ')}.`);
    (patch as Record<string, unknown>)[field] = value;
  }
  const notes = asString(input.notes);
  if (notes !== undefined) patch.notes = notes;
  return patch;
};

/** Merge world fields; factions, environments and glossary entries are matched by name / term. */
export const mergeWorld = (prev: WorldbuildingState | undefined, input: Record<string, unknown>, makeId: (prefix: string) => string): WorldbuildingState => {
  const base: WorldbuildingState = { ...createDefaultWorldbuildingState(), ...(prev || {}) };
  for (const field of WORLD_TEXT_FIELDS) {
    const value = asString(input[field]);
    if (value !== undefined) (base as Record<string, unknown>)[field] = value;
  }
  const lookStyleIds = asStringArray(input.lookStyleIds);
  if (lookStyleIds !== undefined) base.lookStyleIds = lookStyleIds;
  const items = (value: unknown) => (Array.isArray(value) ? value.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object') : []);
  // Regions are merged first so factions/environments below can resolve a region added in this same call.
  const mapRegions = [...base.mapRegions];
  for (const item of items(input.mapRegions)) {
    const name = asString(item.name)?.trim();
    if (!name) continue;
    const index = mapRegions.findIndex((entry) => sameName(entry.name, name));
    const kind = REGION_KINDS.includes(item.kind as WorldbuildingMapRegion['kind']) ? item.kind as WorldbuildingMapRegion['kind'] : undefined;
    const current: WorldbuildingMapRegion = index >= 0 ? mapRegions[index] : {
      id: makeId('region'), name, kind: kind || 'kingdom', summary: '', climate: '', terrain: '',
      x: 20 + (mapRegions.length % 5) * 15, y: 20 + Math.floor(mapRegions.length / 5) * 15,
      color: REGION_COLORS[mapRegions.length % REGION_COLORS.length], notes: '', factionIds: [],
    };
    const next = { ...current, ...clean({ kind, climate: asString(item.climate), terrain: asString(item.terrain), summary: asString(item.summary), notes: asString(item.notes) }) };
    if (index >= 0) mapRegions[index] = next; else mapRegions.push(next);
  }
  base.mapRegions = mapRegions;
  const factions = [...base.factions];
  for (const item of items(input.factions)) {
    const name = asString(item.name)?.trim();
    if (!name) continue;
    const index = factions.findIndex((entry) => sameName(entry.name, name));
    const current: WorldbuildingFaction = index >= 0 ? factions[index] : {
      id: makeId('faction'), name, archetype: '', influence: '', leader: '', color: FACTION_COLORS[factions.length % FACTION_COLORS.length], agenda: '', beliefs: '', allies: '', rivals: '', notes: '',
    };
    const next = { ...current, ...clean({ archetype: asString(item.archetype), influence: asString(item.influence), leader: asString(item.leader), baseRegionId: resolveRegionId(base.mapRegions, item.baseRegionId), agenda: asString(item.agenda), beliefs: asString(item.beliefs), allies: asString(item.allies), rivals: asString(item.rivals), notes: asString(item.notes), color: asString(item.color) }) };
    if (index >= 0) factions[index] = next; else factions.push(next);
  }
  const environments = [...base.environments];
  for (const item of items(input.environments)) {
    const name = asString(item.name)?.trim();
    if (!name) continue;
    const index = environments.findIndex((entry) => sameName(entry.name, name));
    const containerType = ENVIRONMENT_TYPES.includes(item.containerType as WorldbuildingEnvironment['containerType']) ? item.containerType as WorldbuildingEnvironment['containerType'] : undefined;
    const current: WorldbuildingEnvironment = index >= 0 ? environments[index] : {
      id: makeId('environment'), name, containerType: containerType || 'city', biome: '', mood: '', purpose: '', description: '', hazards: '', resources: '', notes: '',
    };
    const next = { ...current, ...clean({ containerType, linkedRegionId: resolveRegionId(base.mapRegions, item.linkedRegionId), biome: asString(item.biome), mood: asString(item.mood), purpose: asString(item.purpose), description: asString(item.description), hazards: asString(item.hazards), resources: asString(item.resources), notes: asString(item.notes) }) };
    if (index >= 0) environments[index] = next; else environments.push(next);
  }
  const glossary = [...base.glossary];
  for (const item of items(input.glossary)) {
    const term = asString(item.term)?.trim();
    const meaning = asString(item.meaning);
    if (!term) continue;
    const index = glossary.findIndex((entry) => sameName(entry.term, term));
    // A new term needs a meaning; an existing one can have any single field filled in later.
    if (index < 0 && meaning === undefined) continue;
    const extras: Partial<WorldbuildingGlossaryEntry> = clean({ meaning, category: normalizeLoreCategory(item.category), details: asString(item.details), visualCue: asString(item.visualCue), usage: asString(item.usage) });
    if (index >= 0) glossary[index] = { ...glossary[index], ...extras };
    else glossary.push({ id: makeId('term'), term, meaning: meaning || '', ...extras });
  }
  // Custom looks are matched by label; a new one gets a "custom:" id so it can be listed in lookStyleIds.
  const customLooks = [...(base.customLooks || [])];
  for (const item of items(input.customLooks)) {
    const label = asString(item.label)?.trim();
    if (!label) continue;
    const index = customLooks.findIndex((entry) => sameName(entry.label, label));
    const patch: Partial<WorldbuildingCustomLook> = clean({ prompt: asString(item.prompt), avoid: asString(item.avoid) });
    if (index >= 0) customLooks[index] = { ...customLooks[index], ...patch };
    else if (patch.prompt?.trim()) customLooks.push({ id: `${CUSTOM_LOOK_PREFIX}${makeId('look')}`, label, prompt: patch.prompt, ...(patch.avoid ? { avoid: patch.avoid } : {}) });
  }
  // lookStyleIds may name a custom look by its label; store the id.
  const lookIds = (base.lookStyleIds || []).map((id) => customLooks.find((look) => look.id === id || sameName(look.label, id))?.id || id);
  return { ...base, factions, environments, glossary, lookStyleIds: Array.from(new Set(lookIds)), ...(customLooks.length ? { customLooks } : {}) };
};

/** Add or edit a character's outfits by name; replace drops the outfits not passed. */
export const upsertOutfits = (character: ReferenceItem, inputs: Array<Record<string, unknown>>, makeId: () => string, replace = false) => {
  const current = replace ? [] : [...(character.outfits || [])];
  const touched: string[] = [];
  for (const input of inputs) {
    const name = asString(input.name)?.trim();
    if (!name) continue;
    const index = current.findIndex((outfit) => sameName(outfit.name, name));
    const patch = clean({ description: asString(input.description), prompt: asString(input.prompt) });
    if (index >= 0) {
      current[index] = { ...current[index], ...patch };
      touched.push(current[index].id);
    } else {
      const outfit: CharacterOutfit = { id: makeId(), name, description: patch.description, prompt: patch.prompt || patch.description || name, clothingReferenceUrls: [], cameraYaw: 0, cameraPitch: 0 };
      current.push(outfit);
      touched.push(outfit.id);
    }
  }
  return { outfits: current, touched };
};

export const summarizeReference = (ref: ReferenceItem, full = false) => clean({
  id: ref.id,
  type: ref.type,
  name: ref.name,
  description: full ? ref.description : ref.description?.slice(0, 240),
  prompt: full ? ref.prompt : undefined,
  tags: ref.tags?.length ? ref.tags : undefined,
  imageUrl: describeMediaUrl(ref.imageUrl),
  imageVersions: full && ref.imageVersions?.length ? ref.imageVersions.length : undefined,
  characterSheetUrl: ref.characterSheetUrl ? describeMediaUrl(ref.characterSheetUrl) : undefined,
  voiceOnly: ref.voiceOnly || undefined,
  useNotesInPrompts: ref.useNotesInPrompts || undefined,
  // The locked voice in words ("Edge · Swara"); never a voice id. Agents cannot change it: only the user locks or clones a voice.
  lockedVoice: ref.voiceProfile ? describeProfile(ref.voiceProfile) : undefined,
  angleCount: ref.multiAngleUrls?.length || undefined,
  outfits: ref.outfits?.length ? ref.outfits.map((outfit) => clean({ id: full ? outfit.id : undefined, name: outfit.name, description: full ? outfit.description : undefined, imageUrl: describeMediaUrl(outfit.imageUrl) })) : undefined,
  ...(full ? clean({
    backstory: ref.backstory,
    characterGoals: ref.characterGoals,
    characterArc: ref.characterArc,
    personalityNotes: ref.personalityNotes,
    voiceNotes: ref.voiceNotes,
    voiceType: ref.voiceType,
    speechStyle: ref.speechStyle,
    gestureNotes: ref.gestureNotes,
    doDontRules: ref.doDontRules,
    designNotes: ref.designNotes,
    consistencyLocks: ref.consistencyLocks?.length ? ref.consistencyLocks : undefined,
    lockStates: formatLockStates(ref.consistencyLocks, ref.consistencyLockStates) || undefined,
    recognitionSignature: ref.recognitionSignature,
    changeHistory: ref.changeHistory?.length ? ref.changeHistory.slice(-20).map(describeChange) : undefined,
    relationships: ref.relationships?.length ? formatRelationshipList(ref.relationships) : undefined,
    baseAge: ref.baseAge,
    ageVariants: ref.ageVariants?.length ? ref.ageVariants.map((variant) => `${variant.label} = ${variant.age}`).join('; ') : undefined,
    baseReferenceMode: ref.baseReferenceMode,
    scaleReferenceNote: ref.scaleReferenceNote,
    leaveOut: ref.leaveOut,
    characterPerspective: ref.characterPerspective,
    characterBackground: ref.characterBackground,
    voiceConsent: ref.voiceProfile?.consent ? describeConsent(ref.voiceProfile.consent) : undefined,
    elevenLabsVoiceId: ref.elevenLabsVoiceId,
    elevenLabsModelId: ref.elevenLabsModelId,
    elevenLabsOutputFormat: ref.elevenLabsOutputFormat,
    propStatePrompt: ref.propStatePrompt,
    brandingColorNotes: ref.brandingColorNotes,
    brandingApplicationPrompt: ref.brandingApplicationPrompt,
    environmentTimeOfDay: ref.environmentTimeOfDay,
    environmentCoverageZones: ref.environmentCoverageZones?.length ? ref.environmentCoverageZones : undefined,
  }) : {}),
});

export const summarizeShot = (shot: ShotPrompt, full = false) => clean({
  shot: shot.shot,
  shotId: shot.shotId,
  composition: shot.compositionPresetId,
  weather: shot.weatherPresetId,
  eyelinePresetId: shot.eyelinePresetId,
  screenSideId: shot.screenSideId,
  focusDistanceM: shot.focusDistanceM,
  focalLengthMm: shot.focalLengthMm,
  apertureStop: shot.apertureStop,
  outOfDate: isShotStale(shot) ? shotStaleness(shot) : undefined,
  scene: shot.sceneNumber,
  label: shot.shotLabel,
  slugline: shot.sceneSlugline,
  prompt: full ? shot.prompt : shot.prompt?.slice(0, 280),
  description: full ? shot.description : undefined,
  characters: shot.characters?.length ? shot.characters : undefined,
  environment: shot.environment || undefined,
  products: shot.products?.length ? shot.products : undefined,
  cameraAngle: shot.cameraAngle,
  sceneShotNumber: shot.sceneShotNumber,
  cameraYaw: full ? shot.cameraYaw : shot.cameraYaw || undefined,
  cameraPitch: full ? shot.cameraPitch : shot.cameraPitch || undefined,
  speakerType: shot.speakerType,
  voiceoverDurationSeconds: shot.voiceoverDurationSeconds,
  clipSeconds: shot.clipSeconds,
  audioPolicy: shot.audioPolicy,
  leaveOut: shot.leaveOut || undefined,
  musicCue: full ? shot.musicCue : undefined,
  sfxCue: full ? shot.sfxCue : undefined,
  plannedTransition: full ? shot.plannedTransition : undefined,
  keyMessage: full ? shot.keyMessage : undefined,
  ...(full ? clean({
    shotTypePresetId: shot.shotTypePresetId,
    lightingPresetId: shot.lightingPresetId,
    cameraPresetId: shot.cameraPresetId,
    lensPresetId: shot.lensPresetId,
    motionPrompt: shot.motionPrompt,
    cameraMovementPreset: shot.cameraMovementPreset,
    cameraMovementPreset2: shot.cameraMovementPreset2,
    focusStyle: shot.focusStyle,
    cameraStability: shot.cameraStability,
    cameraPace: shot.cameraPace,
    voiceoverText: shot.voiceoverText,
    voiceCharacterId: shot.voiceCharacterId,
    voiceChangerEnabled: shot.voiceChangerEnabled,
    directorPersonaOverride: shot.directorPersonaOverride,
    creativeDNAOverride: shot.creativeDNAOverride,
    filmLookOverride: shot.filmLookOverride,
    usePreviousShotContext: shot.usePreviousShotContext,
    voiceSource: shot.voiceSource,
    outfitSelections: shot.outfitSelections && Object.keys(shot.outfitSelections).length ? shot.outfitSelections : undefined,
    analysisNotes: shot.analysisNotes?.length ? shot.analysisNotes : undefined,
    visualTriggers: shot.visualTriggers?.length ? shot.visualTriggers : undefined,
  }) : {}),
  /** The prompt actually rendered when a continuity pass rewrote it. */
  renderedPrompt: full && shot.continuityRefinedPrompt ? shot.continuityRefinedPrompt : undefined,
  imageUrl: describeMediaUrl(shot.imageUrl),
  videoUrl: describeMediaUrl(shot.videoUrl),
  /** Video review score (0–10) of the selected take. */
  videoScore: videoReviewFor(shot, shot.videoUrl)?.score,
  videoTakes: full && shotTakes(shot).length > 1 ? shotTakes(shot).length : undefined,
  imageVersions: full && shot.imageVersions?.length ? shot.imageVersions.length : undefined,
  busy: shot.isGenerating || shot.isFilming || undefined,
});

/** Human words for the Activity center: "project_upsert_shots" → "Writing shots". */
const AGENT_TOOL_LABELS: Record<string, string> = {
  project_get_overview: 'Reading the project',
  project_get_story: 'Reading the story',
  project_update_story: 'Writing the story',
  project_update_world: 'Building the world',
  project_update_creative_dna: 'Setting the director DNA',
  project_get_film_look: 'Reading the film look',
  project_update_film_look: 'Setting the film look',
  project_check_film_look_drift: 'Checking the pictures for look drift',
  project_upsert_research_sources: 'Saving research sources',
  project_list_research_sources: 'Reading research sources',
  project_upsert_extra_assets: 'Writing marketing deliverables',
  project_list_extra_assets: 'Reading marketing deliverables',
  project_upsert_reels: 'Writing chapters',
  project_import_package: 'Importing project files',
  project_list_presets: 'Reading presets',
  project_list_looks: 'Reading looks',
  project_list_reels: 'Reading chapters',
  project_set_scene_wall: 'Switching the Scene Wall',
  project_list_references: 'Reading cast and locations',
  project_upsert_reference: 'Editing cast and locations',
  project_delete_reference: 'Removing a reference',
  project_list_shots: 'Reading the storyboard',
  project_stale_shots: 'Checking which pictures are out of date',
  project_cinematic_vocabulary: 'Reading the cinematic library',
  project_check_shot_knowledge: 'Checking the shot choices',
  project_upsert_shots: 'Writing shots',
  project_delete_shots: 'Removing shots',
  project_view_image: 'Looking at an image',
  project_open_phase: 'Opening a phase',
  project_save: 'Saving the project',
  project_save_as: 'Saving a copy',
  project_new: 'Starting a new project',
  project_open: 'Opening a project',
  project_list_models: 'Checking models',
  project_list_outfit_models: 'Checking outfit models',
  project_set_outfit_model: 'Choosing the outfit model',
  project_upsert_outfits: 'Designing outfits',
  project_generate_outfits: 'Rendering outfits',
  project_plan_outfits: 'Planning outfits',
  project_director_guide: 'Reading the Director rules',
  project_director_scenes: 'Breaking the script into scenes',
  project_director_write_scene: 'Directing a scene',
  project_director_review: 'Reviewing coverage',
  project_continuity_check: 'Checking continuity between shots',
  project_video_prompt_guide: 'Reading the video prompt guide',
  project_set_video_prompts: 'Saving video prompts',
  project_set_models: 'Choosing models',
  project_generate_shot_images: 'Rendering storyboard frames',
  project_renumber_shots: 'Renumbering shots',
  project_cancel_job: 'Stopping a job',
  project_review_continuity: 'Reviewing continuity',
  project_review_videos: 'Watching the takes',
  project_generate_reference_angle: 'Rendering a reverse angle',
  project_generate_character_sheet: 'Rendering a character sheet',
  project_creature_workshop: 'Building a creature',
  project_job_status: 'Checking a job',
  project_generate_shot_videos: 'Filming shots',
  project_record_narration: 'Recording the narration',
  project_build_soundtrack: 'Building the soundtrack',
  project_assemble_rough_cut: 'Assembling the rough cut',
  project_render_final_video: 'Rendering the final video',
  project_generate_reference_image: 'Rendering a reference image',
  project_generate: 'Running a generation step',
};
export const describeAgentTool = (tool?: string) => (tool && AGENT_TOOL_LABELS[tool]) || (tool || 'Working').replace(/^studioAgent/, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ');

// ---------------------------------------------------------------------------
// Tool declarations (JSON Schema; registerStudioTools passes them through)

const str = (description: string) => ({ type: 'string', description });
const num = (description: string) => ({ type: 'number', description });
const strList = (description: string) => ({ type: 'array', items: { type: 'string' }, description });

const SHOT_SCHEMA = {
  type: 'object',
  properties: {
    shot: num('Shot number. Existing number = edit that shot; new or omitted = add a shot.'),
    sceneNumber: num('Scene the shot belongs to.'),
    sceneShotNumber: num('Shot number inside its scene.'),
    shotLabel: str('Short label, e.g. "1A".'),
    sceneSlugline: str('Scene heading, e.g. "INT. OFFICE - NIGHT".'),
    prompt: str('Image prompt for the frame.'),
    description: str('What happens in the shot.'),
    characters: strList('Names of the characters in the shot (match reference names).'),
    environment: str('Location name (match a reference of type environment).'),
    products: strList('Product or prop names in the shot.'),
    cameraAngle: str('Camera angle, e.g. low_angle, eye_level, overhead.'),
    cameraYaw: num('Camera yaw in degrees (-180..180): picks the location view rendered behind the action; 180 = reverse side of the room (use with project_generate_reference_angle).'),
    cameraPitch: num('Camera pitch in degrees (-60..60).'),
    speakerType: str('Who speaks the voiceover: "narrator" (no on-screen presence) or "character" (an on-screen character).'),
    voiceoverDurationSeconds: num('Planned voiceover length in seconds, before the shot is placed on the Timeline (where clip duration becomes authoritative).'),
    clipSeconds: num('Seconds this one shot is filmed for (1 to 60). Empty: the Seconds setting of the Filming step. The video model snaps it to a length it offers.'),
    audioPolicy: str('What sound this shot may have: auto, narration-only, ambience-only, dialogue-only, no-music, silent or model-audio. Empty: follow the scene, then the project.'),
    leaveOut: str('Things the picture of this shot must not show, written as things ("text, a logo"). Added to the picture prompt as "Do not include: ...".'),
    musicCue: str('Planned music for the shot. A note for the edit; not sent to any generator.'),
    sfxCue: str('Planned sound effects and ambience for the shot. A note for the edit; not sent to any generator.'),
    plannedTransition: str('Planned transition into the next shot, e.g. "cross fade, 1 s". A note for the edit.'),
    keyMessage: str("The scene's pedagogical/thematic point. Planning note only — never rendered into a generation prompt."),
    resetContinuity: { type: 'boolean', description: 'Drop the continuity-refined prompt and review so the next render uses the prompt as written (prompt edits do this automatically).' },
    visualTriggers: strList('Visual cues that must appear.'),
    shotTypePresetId: str('Shot-type preset id (e.g. "closeup", "wide"); project_list_presets lists them.'),
    lightingPresetId: str('Lighting preset id (e.g. "golden", "natural"); project_list_presets lists them.'),
    cameraPresetId: str('Camera preset: its id (e.g. "arri-alexa35") or the name shown in the editor ("ARRI Alexa 35"); stored as the id. project_list_presets lists them. An unknown value is kept but reported in warnings.'),
    lensPresetId: str('Lens preset: its id (e.g. "24mm") or displayed name ("24mm Wide"); stored as the id. See project_list_presets.'),
    compositionPresetId: str('How the frame is built: an id or word from project_cinematic_vocabulary kind composition (e.g. "rule_of_thirds", "thirds", "leading_lines"). Added to the storyboard picture prompt.'),
    weatherPresetId: str('Weather or atmosphere: an id or word from project_cinematic_vocabulary kind weather (e.g. "fog", "drizzle"). Added to the storyboard picture prompt.'),
    focalLengthMm: num('A focal length in mm (8 to 800), used in the picture prompt when no lens preset is chosen. A request in words, not a setting the image model enforces.'),
    eyelinePresetId: str('Where the subject looks: an id or word from project_cinematic_vocabulary kind eyeline (e.g. "direct", "off_left", "looking away"). Added to the storyboard picture prompt.'),
    screenSideId: str('Which side of the frame the subject is on: an id or word from project_cinematic_vocabulary kind screenSide ("left", "center", "right").'),
    focusDistanceM: num('Distance to the point in focus, in metres (0.1 to 1000); adds a focus phrase to the picture prompt.'),
    apertureStop: num('An aperture as an f-stop number (0.95 to 32); adds a shallow or deep depth-of-field phrase to the picture prompt.'),
    motionPrompt: str('Imperative, present-tense camera movement description for Filming, e.g. "Camera slowly pushes in...". <=2 sentences.'),
    cameraMovementPreset: str('Camera-movement preset: its id (e.g. "dolly-in") or displayed name ("Dolly In"); stored as the id. See project_list_presets. Leave unset to rely on motionPrompt alone.'),
    cameraMovementPreset2: str('Optional second movement that follows cameraMovementPreset in the same shot ("then ..."), a preset id such as "tilt-down". Stored as written, not checked against the list.'),
    focusStyle: str('Focus style id: none, shallow, deep, soft, rack-subject, pull-between or held. The editor adds a "Focus:" line to the motion prompt only when the user picks it in the Filming card.'),
    videoResolution: str('The size this shot is filmed at: 480p, 720p, 1080p, 1440p or 2160p. It wins over the size set for the project. Empty or null follows the project, then the size of the engine itself. An engine that cannot make it uses the nearest.'),
    cameraStability: str('Camera stability id: none, locked, gimbal, subtle-handheld, strong-handheld or found-footage.'),
    cameraPace: str('Camera pace id (how fast the camera moves, not playback speed): none, very-slow, slow, steady, brisk, fast or very-fast.'),
    voiceoverText: str('Exact spoken voiceover words for this shot, no stage directions.'),
    voiceCharacterId: str('Id of the character reference whose voice profile narrates this shot.'),
    voiceChangerEnabled: { type: 'boolean', description: 'Whether the voice changer is applied to the generated voiceover.' },
    directorPersonaOverride: str('Director persona id to use for this shot only, overriding the project default.'),
    creativeDNAOverride: {
      type: 'object',
      description: "Per-shot override of the project's Director/Creative DNA (project_update_creative_dna) — only the sub-fields that differ.",
      properties: {
        directorMode: str('intimate, prestige, kinetic, dreamlike, documentary, comic or product_hero.'),
        emotionalVector: str('restrained, tender, charged, anxious or triumphant.'),
        pacingMode: str('slow_burn, measured, urgent or hyper_cut.'),
        characterEnergy: str('stoic, playful, authoritative, chaotic, vulnerable or magnetic.'),
        cameraBehavior: str('locked, gliding, handheld or aggressive.'),
        editRhythm: str('invisible, motivated, music_led or trailer.'),
        lightingIntent: str('natural, contrast, golden, neon or studio.'),
        notes: str('Free-text exception note.'),
      },
    },
    filmLookOverride: {
      type: 'object',
      description: "This shot's own film look setting (the project's film look is set with project_update_film_look): {mode:'off', reason} gives the shot no film look; {mode:'strength', intensity:1-100, reason} uses the project film look at another strength; {mode:'project'} (or null) follows the project look again. The reason is a short note for the shot list.",
      properties: {
        mode: str("'off', 'strength' or 'project'."),
        intensity: { type: 'number', description: 'Strength 1 to 100, only with mode strength.' },
        reason: str('Why this shot differs, for example "flashback: no look".'),
      },
    },
    analysisNotes: strList('Short findings to append (not replace) — one per entry, not a paragraph.'),
    imageUrl: str('Storyboard frame to attach: https URL or data URL.'),
    imagePath: str('Storyboard frame to attach: local file path.'),
    videoUrl: str('Shot video to attach: https URL.'),
    videoPath: str('Shot video to attach: local file path.'),
  },
};

export const PROJECT_AGENT_TOOL_DECLARATIONS = [
  {
    name: 'project_get_overview',
    description: 'Overview of the open project: title, logline, style, format, script length, cast/locations/props, storyboard shots with their frames and videos, and which phase the editor shows. Call this first.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'project_get_story',
    description: 'Full story bible: title, logline, script, plot beats, production guidelines, style, audience and characters.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'project_update_story',
    description: 'Write story bible fields. Only the fields you pass change. Use for the script, title, logline, plot beats, production guidelines, visual style, target audience, director persona or Midjourney-style params.',
    parameters: {
      type: 'object',
      properties: {
        title: str('Project title.'),
        logline: str('One-sentence logline.'),
        script: str('The full script (replaces the current one; the previous version is kept as a revision).'),
        plotBeats: str('Plot beats / outline.'),
        productionGuidelines: str('Production guidelines and constraints.'),
        selectedStyle: str('Visual style description used for every generation.'),
        targetAudience: str('Target audience.'),
        productionFormat: str('Production format: feature, short, commercial, microdrama (vertical 9:16 episodes), music-video, documentary, social, explainer, audiobook, animated-series, podcast, corporate, game-trailer, arch-viz (architecture walkthrough), travel or devotional. Sets the storyboard frame and look.'),
        projectType: str('Script type: teaser, trailer, short, feature, commercial, micro-drama, reelshort, explainer, documentary-treatment, audiobook, series-pilot or social-short.'),
        directorPersona: str('Name of a built-in or saved director persona (e.g. "None", "George Lucas", or a custom persona\'s saved name), or "Custom" to use directorPersonaPrompt below.'),
        directorPersonaPrompt: str('Custom director-style prompt text, used when directorPersona is "Custom".'),
        styleReferences: strList('Image URLs to use as Midjourney-style (--sref) anchors for every generation.'),
        styleWeight: num('Midjourney style weight (--sw), 0-1000.'),
        midjourneyParams: str('Default Midjourney flags appended to every prompt, e.g. "--v 8.2 --style raw".'),
      },
    },
  },
  {
    name: 'project_update_world',
    description: 'Write the World phase (worldbuilding): universe name, genre, tone, era, core conflict, rules, history, technology, look notes, map legend, look style ids, plus map regions, factions (power groups), environments (places) and glossary terms — matched by name, only passed fields change. For a contemporary drama, factions are families, companies or circles; rules are the social and legal stakes.',
    parameters: {
      type: 'object',
      properties: {
        universeName: str('Name of the world / series universe.'),
        genre: str('Genre.'),
        subGenre: str('Story blend: how the story is built, for example heist or slow-burn mystery.'),
        tone: str('Tone.'),
        era: str('Era / time period.'),
        coreConflict: str('The central conflict of the world.'),
        magicSystem: str('Supernatural rules (leave empty for realistic worlds).'),
        technologyLevel: str('Technology level.'),
        rules: str('Rules of the world: power, money, law, social codes.'),
        history: str('Backstory of the world.'),
        factionsSummary: str('How the factions relate.'),
        lookNotes: str('Art direction for the whole world.'),
        mapLegend: str('How travel/connectivity works on the map; schematic-vs-geographic disclaimers.'),
        lookStyleIds: strList('Ids of selected looks, up to 4: built-in Look style preset ids, custom looks (their "custom:…" id or their label) and/or looks of the Script Generator Library (a style by look id sg-vs-12, Library id VS-12 or name; a variation by its id sg-vs-12--dawn-pastel; project_list_looks lists them). A Library look is copied into the project as a custom look. Replaces the selection.'),
        customLooks: { type: 'array', items: { type: 'object', properties: { label: str('Name of the look.'), prompt: str('Style text added to every image prompt while the look is selected: medium, palette, light, texture.'), avoid: str('Comma-separated things that must never appear with this look.') } }, description: 'Project-defined looks to add or edit, matched by label. Select one by listing its label or id in lookStyleIds.' },
        mapRegions: { type: 'array', items: { type: 'object', properties: { name: str('Name.'), kind: str('continent, kingdom, city, wildlands, landmark, sea or route.'), climate: str('Climate, short phrase.'), terrain: str('Terrain, short phrase.'), summary: str('Why this region matters narratively.'), notes: str('Notes.') } }, description: 'Map regions to add or edit, matched by name. Position/color are set visually in the app.' },
        factions: { type: 'array', items: { type: 'object', properties: { name: str('Name.'), archetype: str('Archetype.'), influence: str('Influence.'), leader: str('Leader.'), baseRegionId: str('Id or exact name of the home region (from mapRegions above, in this or an earlier call), or omit for none.'), agenda: str('Agenda.'), beliefs: str('Beliefs.'), allies: str('Allies.'), rivals: str('Rivals.'), notes: str('Notes.'), color: str('Hex color.') } }, description: 'Factions to add or edit.' },
        environments: { type: 'array', items: { type: 'object', properties: { name: str('Name.'), containerType: str('region, city, dungeon, settlement, frontier or sanctuary.'), linkedRegionId: str('Id or exact name of the region it belongs to (from mapRegions above, in this or an earlier call), or omit for none.'), mood: str('Mood.'), purpose: str('Story purpose.'), description: str('Description.'), hazards: str('Dangers.'), resources: str('Resources / secrets.'), notes: str('Notes.') } }, description: 'World places to add or edit.' },
        glossary: { type: 'array', items: { type: 'object', properties: { term: str('Term.'), meaning: str('Meaning in one short sentence.'), category: str('title, place, object, power, technology, faith, creature, slang or event.'), details: str('Longer description: origin, who uses it, what it means for the story.'), visualCue: str('How it looks on screen, usable in an image prompt.'), usage: str('An example line that uses the term.') } }, description: 'Lore entries to add or edit, matched by term. A new term needs a meaning; later calls can fill in single fields.' },
      },
    },
  },
  {
    name: 'project_update_creative_dna',
    description: 'Write the project-wide Director/Creative DNA default (used by every shot unless overridden). Only the fields you pass change.',
    parameters: {
      type: 'object',
      properties: {
        directorMode: str('intimate, prestige, kinetic, dreamlike, documentary, comic or product_hero.'),
        emotionalVector: str('restrained, tender, charged, anxious or triumphant.'),
        pacingMode: str('slow_burn, measured, urgent or hyper_cut.'),
        characterEnergy: str('stoic, playful, authoritative, chaotic, vulnerable or magnetic.'),
        cameraBehavior: str('locked, gliding, handheld or aggressive.'),
        editRhythm: str('invisible, motivated, music_led or trailer.'),
        lightingIntent: str('natural, contrast, golden, neon or studio.'),
        notes: str('Exceptions to the default, e.g. "treat flashback scenes differently".'),
      },
    },
  },
  {
    name: 'project_get_film_look',
    description: 'Read the project film look (how pictures are rendered: colour, tone, texture, air, lens), the prompt text it adds to every picture and video prompt, any advice-only warnings, and the library of looks by type with their ids.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'project_update_film_look',
    description: 'Set the project film look, next to the art style. Only the fields you pass change. A complete look is the primary (and at most one lighter secondary); palettes, atmospheres, film and medium looks, tonal and optical looks are layers, one per type (up to three optical looks). A locked film look keeps the text it had when it was locked and refuses changes until you pass locked: false.',
    parameters: {
      type: 'object',
      properties: {
        primary: str('The primary complete look: its id or name (e.g. "amber", "Divine Gold"). "none" clears it and the secondary.'),
        secondary: str('An optional lighter second complete look, id or name. "none" clears it. Needs a primary.'),
        layers: { type: 'array', items: { type: 'string' }, description: 'The layers to use, ids or names (e.g. ["Mist", "Fine Grain Cinema"]). Replaces the current layers; one per type is kept (up to three optical looks). Pass [] to clear them.' },
        secondaryShare: num('How much of the blend the secondary look takes, 10 to 50 percent (the primary takes the rest); 0 goes back to a lighter touch. Needs a secondary.'),
        intensity: num('Strength 0 to 100: 0 off, 1-20 subtle, 21-40 light, 41-60 balanced (default 50), 61-80 strong, 81-100 extreme.'),
        locked: { type: 'boolean', description: 'Lock the film look for the whole production (the art style is not affected).' },
        sceneAdapt: { type: 'boolean', description: 'Add one sentence to the film look of each shot for its kind of scene (night, dusk or day; inside or outside), read from the scene heading, lighting preset or prompt words of the shot. Off by default. Can change while the look is locked.' },
        clear: { type: 'boolean', description: 'Remove the primary, secondary and layers.' },
      },
    },
  },
  {
    name: 'project_upsert_research_sources',
    description: 'Add or edit research source citations (matched by url) — the links a shot\'s notes or script cite as evidence.',
    parameters: {
      type: 'object',
      properties: {
        sources: { type: 'array', items: { type: 'object', properties: { url: str('Source URL.'), title: str('Source title, 3-10 words.'), tags: strList('Short lowercase keywords, e.g. "history", "costume".') }, required: ['url'] }, description: 'Sources to add or edit.' },
      },
      required: ['sources'],
    },
  },
  {
    name: 'project_list_research_sources',
    description: 'List saved research source citations.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'project_upsert_extra_assets',
    description: 'Add or edit a Marketing deliverable\'s metadata (poster, thumbnail, social, promo or custom) — matched by name + category. Does not generate the image itself; use the Marketing phase UI for that.',
    parameters: {
      type: 'object',
      properties: {
        assets: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              category: str('poster, thumbnail, social_media, promo or custom.'),
              name: str('3-8 words describing this specific deliverable.'),
              linkedConceptIds: strList('Reference ids this deliverable features.'),
              linkedShotNumbers: { type: 'array', items: { type: 'number' }, description: 'Shot numbers this deliverable is based on.' },
              linkedScriptExcerpt: str('A verbatim quote from the script.'),
              aspectRatio: str('e.g. "9:16", "16:9".'),
            },
            required: ['category', 'name'],
          },
          description: 'Deliverables to add or edit.',
        },
      },
      required: ['assets'],
    },
  },
  {
    name: 'project_list_extra_assets',
    description: 'List Marketing deliverables (posters, thumbnails, social, promo, custom) and their metadata.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'project_import_package',
    description: 'Read a written project package (Brief, Research, Production Bible, Script, Shots — markdown or text in the format of docs/PRODUCTION_BIBLE_FORMAT.md) and merge it into the open project. Without apply it only previews: what was recognised, what would be created or updated, and warnings — nothing changes. Call it once to preview, then again with apply: true. Parsing is exact (no AI); existing references are matched by name and shots by number, so generated images survive a re-import.',
    parameters: {
      type: 'object',
      properties: {
        folderPath: str('Absolute path of a folder holding the package files; its .md, .markdown, .txt and .fountain files are read (not subfolders).'),
        paths: strList('Absolute paths of individual package files, instead of or in addition to folderPath.'),
        files: { type: 'array', items: { type: 'object', properties: { name: str('File name, e.g. "02_Production_Bible.md" — the name decides what the file is read as.'), text: str('Full file contents.') }, required: ['name', 'text'] }, description: 'Package files passed inline, for agents that cannot give the editor a path.' },
        apply: { type: 'boolean', description: 'true = write the package into the project. Default false = preview only.' },
        replaceShots: { type: 'boolean', description: 'With apply: drop storyboard shots the package does not list. Default false (keep them). Shots are matched by scene heading and line, or by number for a package without scene headings.' },
      },
    },
  },
  {
    name: 'project_upsert_reels',
    description: 'Add or edit Scene Wall reels (chapters/batches), matched by name — a reel groups a contiguous scene range under one label.',
    parameters: {
      type: 'object',
      properties: {
        reels: { type: 'array', items: { type: 'object', properties: { name: str('e.g. "Batch 01 — Scenes 1-25".'), sceneStart: num('First scene number in this reel.'), sceneEnd: num('Last scene number in this reel.') }, required: ['name'] }, description: 'Reels to add or edit.' },
      },
      required: ['reels'],
    },
  },
  {
    name: 'project_list_reels',
    description: 'List Scene Wall reels (chapters/batches).',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'project_set_scene_wall',
    description: 'Switch the Scene Wall on or off (the "Activate Scene Wall" switch in the Storyboard step). Turning it on builds the wall from the script\'s scene headings and keeps chapters (reels) that were already imported. Turning it off keeps the wall\'s data. project_get_overview reports the current state under sceneWall.',
    parameters: { type: 'object', properties: { enabled: { type: 'boolean', description: 'true to switch the wall on, false to switch it off.' } }, required: ['enabled'] },
  },
  {
    name: 'project_list_references',
    description: 'Cast, locations, products and props (the Concept phase) with descriptions, prompts and image URLs.',
    parameters: { type: 'object', properties: { type: str('Optional filter: character, environment, product or prop.') } },
  },
  {
    name: 'project_upsert_reference',
    description: 'Create or update a character, environment (location), product or prop. Matched by id, else by type + name. Pass imageUrl or imagePath to attach a reference image as a new selected version.',
    parameters: {
      type: 'object',
      properties: {
        id: str('Reference id to update.'),
        type: str('character, environment, product or prop (required for new ones).'),
        name: str('Name (required for new ones).'),
        description: str('Who or what it is: look, wardrobe, personality, materials.'),
        prompt: str('Image prompt for generating its reference image.'),
        tags: strList('Tags.'),
        consistencyNotes: str('Visual traits that are ALWAYS true (e.g. "emerald ring on a gold chain"). They are appended to every image prompt of this reference, so no episode lists or alternative outfits.'),
        baseReferenceMode: str('Characters only: "outfit" renders the signature look as described (best for series leads), "neutral" a neutral base layer in T-pose for wardrobe work, "auto" lets the editor decide.'),
        perspective: str('Characters only: framing of the reference image — auto, close_up, full_body, side, profile_full or back.'),
        background: str('Characters only: backdrop of the reference image — auto (as the prompt says), white, black, green (screen) or natural (their environment, for cinematic portraits).'),
        useNotesInPrompts: { type: 'boolean', description: 'Characters only: when true, the do and don\'t rules, gestures, personality and design notes are put into the picture and video prompts. Off by default.' },
        voiceOnly: { type: 'boolean', description: 'Characters only: heard but never shown (a narrator). No reference image is generated for them and they are never attached to a shot as visual context; setting it also takes them out of the context already saved on shots.' },
        consistencyLocks: strList('Short traits that must never change (e.g. "red scarf", "scar over left eyebrow").'),
        lockStates: str('Characters only: how strict each lock is, as "lock = state" separated by semicolons, state one of locked (the default), flexible, scene-dependent, not applicable, e.g. "red scarf = scene-dependent; face = flexible". Locks must be in consistencyLocks. Replaces all states; an empty string makes every lock Locked. Flexible and not applicable locks are left out of picture prompts.'),
        changeNote: str('Characters only: adds one entry to the change history, written "what | why | scope | scene" (only the what is needed), scope one of permanent, arc, episode, scene, temporary, e.g. "Cut her hair | after the fire | arc | Scene 4". Changes to consistencyLocks and lockStates are written to the history automatically.'),
        recognitionSignature: str('Characters only: one short line, what makes the character recognisable at a glance (e.g. "a red scarf and a silver bun"). Put first among the identity details of every picture prompt.'),
        relationships: str('Characters only: who this character is to the others, as "Name: kind (optional note)" separated by semicolons, e.g. "Bolt: best friend (rides on her shoulder); Ana: student". Replaces the whole list; an empty string clears it. A list of { withName, kind, note } also works. Read when related characters share a shot.'),
        baseAge: num('Characters only: age in years of the base look.'),
        backstory: str('Characters: backstory.'),
        characterGoals: str('Characters: what they want.'),
        characterArc: str('Characters: how they change.'),
        personalityNotes: str('Characters: personality.'),
        voiceNotes: str('Characters: how the voice sounds.'),
        voiceType: str('Characters: "man", "woman", "boy" or "girl". Fixes who speaks when the video model voices the line. Unset is read from voiceNotes and the description; if neither says, the model chooses anew for every clip. For a voice-only narrator, also say it in the description.'),
        speechStyle: str('Characters: how they speak.'),
        gestureNotes: str('Characters: habitual gestures and posture.'),
        doDontRules: str('Rules for depicting this reference: always / never.'),
        designNotes: str('Design notes (shape language, materials, palette).'),
        propStatePrompt: str('Props and products: the state it is in (e.g. "worn, one corner torn").'),
        brandingColorNotes: str('Products: brand colours.'),
        brandingApplicationPrompt: str('Products: how branding is applied (logo placement, label).'),
        environmentTimeOfDay: str(`Environments only: ${ENVIRONMENT_TIMES_OF_DAY.join(', ')}.`),
        environmentCoverageZones: strList('Environments only: named areas of the location that shots can use.'),
        elevenLabsVoiceId: str('Characters: ElevenLabs voice id for their lines. It speaks only while the character has no voice locked by the user (Character Sheet or Voice page); a locked voice always wins, and agents cannot change it.'),
        elevenLabsModelId: str('Characters: ElevenLabs model id.'),
        elevenLabsOutputFormat: str('Characters: ElevenLabs output format.'),
        imageUrl: str('Reference image: https URL or data URL.'),
        imagePath: str('Reference image: local file path.'),
      },
    },
  },
  {
    name: 'project_delete_reference',
    description: 'Remove a character, location, product or prop by id or name (undo is available in the editor).',
    parameters: { type: 'object', properties: { id: str('Reference id.'), name: str('Reference name.') } },
  },
  {
    name: 'project_list_presets',
    description: 'The ids and display names of the per-shot presets: camera, lens, camera movement, shot type and lighting. Use these ids in project_upsert_shots and in a Shots file.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'project_list_looks',
    description: 'The looks you can put in lookStyleIds of project_update_world: the built-in looks (id, name, group) and the styles of the Script Generator Library (look id such as sg-vs-12, Library id VS-12, name, group, summary, how many variations). Filter with query and group. Pass style (a look id, Library id or name from the list) to also get that style\'s variations (ids such as sg-vs-12--dawn-pastel). A Script Generator style or variation chosen in lookStyleIds is copied into the project as a look of its own, with its look line and its "keep out of the picture" line.',
    parameters: { type: 'object', properties: { query: str('Only looks whose id, name, group or summary contains this text.'), group: str('Only looks of this group (exact name).'), style: str('A Script Generator style (look id, Library id or name): also list its variations.'), limit: num('At most this many looks of each list (default 40, at most 200).') } },
  },
  {
    name: 'project_cinematic_vocabulary',
    description: 'The cinematic library the shot tools understand, by kind: shotType, lighting, camera, lens, movement, composition, weather, eyeline, screenSide, costume, prop, sound, cut. Each entry has a stable id, a label and the other words that also work (aliases). Use these ids in project_upsert_shots; an unknown word is reported, not guessed. Optional kind and query narrow the list. Read-only.',
    parameters: { type: 'object', properties: { kind: { type: 'string', description: 'One of shotType, lighting, camera, lens, movement, composition, weather, eyeline, screenSide, costume, prop, sound, cut. Omit for a summary of every kind.' }, query: { type: 'string', description: 'Only entries whose id, label or alias contains this text.' } } },
  },
  {
    name: 'project_check_shot_knowledge',
    description: 'Checks choices against each other for conflicts before spending anything: pass shotType, lighting, lens, movement, composition, weather, eyeline, screenSide (ids or the words people use) and get back the pairs that work against each other (for example a fisheye lens on a close-up face), with a severity (avoid or check) and the reason. Or pass shot (a shot number) to check the shot as it is now. Read-only.',
    parameters: { type: 'object', properties: { shot: num('A shot number to check as it is now.'), shotType: str('Shot type.'), lighting: str('Lighting.'), lens: str('Lens.'), movement: str('Camera movement.'), composition: str('Composition.'), weather: str('Weather.'), eyeline: str('Eyeline.'), screenSide: str('Screen side.') } },
  },
  {
    name: 'project_stale_shots',
    description: 'Shots whose picture or clip no longer matches what the shot now says (the prompt, camera, lens, cast, place or motion changed after the picture or clip was made). Read-only. These are the only shots worth making again after a script or storyboard edit; do not regenerate the rest. Each entry has the shot number, its stable shotId and whether the picture, the clip or both are out of date.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'project_list_shots',
    description: 'Storyboard shots in full detail (prompts, cast, location, camera, motion, voiceover, Director DNA overrides, frame and video URLs). Optionally a range.',
    parameters: { type: 'object', properties: { from: num('First shot number.'), to: num('Last shot number.') } },
  },
  {
    name: 'project_upsert_shots',
    description: 'Add or edit storyboard and filming fields for shots: composition, camera/lens/lighting presets, motion prompt and camera-movement preset, voiceover text and voice character, speaker type, planned voiceover duration, key message, and a per-shot Director DNA override. Existing shot numbers are merged (only passed fields change), new numbers are added. Set replace=true to replace the whole shot list (e.g. a fresh breakdown of the script). Frames and videos you made elsewhere can be attached per shot.',
    parameters: {
      type: 'object',
      properties: {
        shots: { type: 'array', items: SHOT_SCHEMA, description: 'Shots to add or edit.' },
        replace: { type: 'boolean', description: 'Replace the entire shot list with these shots.' },
      },
      required: ['shots'],
    },
  },
  {
    name: 'project_delete_shots',
    description: 'Remove storyboard shots by number (undo is available in the editor).',
    parameters: { type: 'object', properties: { shots: { type: 'array', items: { type: 'number' }, description: 'Shot numbers.' } }, required: ['shots'] },
  },
  {
    name: 'project_view_image',
    description: 'Look at a storyboard frame or reference image (returned as an image, downscaled to 1024 px). Pass a shot number or a reference id/name.',
    parameters: { type: 'object', properties: { shot: num('Shot number.'), referenceId: str('Reference id.'), referenceName: str('Reference name.') } },
  },
  {
    name: 'project_check_film_look_drift',
    description: 'A hint, not a block: measures the colour cast and colour strength of the shot pictures and says which shots stand out from the middle of the others (for example one black-and-white picture among colour ones, or one much warmer). It compares the shots of the project with each other, so it needs at least 4 pictures; pictures of very different scenes can differ for honest reasons. Pass shots to limit it.',
    parameters: { type: 'object', properties: { shots: { type: 'array', items: { type: 'number' }, description: 'Shot numbers to check. Leave out for every shot with a picture.' } } },
  },
  {
    name: 'project_open_phase',
    description: `Show a Project Space phase in the editor so the user sees your work: ${PROJECT_AGENT_PHASES.join(', ')}.`,
    parameters: { type: 'object', properties: { phase: str('Phase to open.') }, required: ['phase'] },
  },
  {
    name: 'project_save',
    description: 'Save the open project to disk. A project that has never been saved needs folderPath (a new, empty folder) and gets the name you pass; after that every change autosaves. A project that already has a folder always saves there — use project_save_as to copy it elsewhere.',
    parameters: { type: 'object', properties: { folderPath: str('Folder for a never-saved project (absolute path or ~/…).'), name: str('Project name.') } },
  },
  {
    name: 'project_save_as',
    description: 'Copy the open project into a new, empty folder and continue working there (the old folder keeps its last saved state).',
    parameters: { type: 'object', properties: { folderPath: str('New folder (absolute path or ~/…).'), name: str('Project name.') }, required: ['folderPath'] },
  },
  {
    name: 'project_open',
    description: 'Open another saved project folder in the editor (the open project is saved first).',
    parameters: { type: 'object', properties: { folderPath: str('Project folder containing project.json (absolute path or ~/…).') }, required: ['folderPath'] },
  },
  {
    name: 'project_new',
    description: 'Start a new, empty project: the open project is saved and closed first. Use this before writing a new script, world or storyboard unless the user asked you to work in the open project. Pass folderPath to save the new project right away.',
    parameters: { type: 'object', properties: { folderPath: str('Folder for the new project (absolute path or ~/…).'), name: str('Project name.') } },
  },
  {
    name: 'project_list_outfit_models',
    description: 'Models that can dress a character from its base reference image (edit models such as Nano Banana 2.1, Seedream 5 Pro Edit, FLUX.3 Edit, GPT Image 2), the selected one, and what "same" resolves to.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'project_set_outfit_model',
    description: 'Select the outfit model in the editor (id from project_list_outfit_models).',
    parameters: { type: 'object', properties: { model: str('Outfit model id.') }, required: ['model'] },
  },
  {
    name: 'project_upsert_outfits',
    description: 'Write a character\'s wardrobe (the Concept → Wardrobe tab): outfits by name with a description (when/why it is worn) and an image prompt describing only the clothes, hair and accessories. Existing outfits with the same name are updated; replace=true drops the others.',
    parameters: {
      type: 'object',
      properties: {
        referenceName: str('Character name.'),
        referenceId: str('Character id (instead of the name).'),
        outfits: { type: 'array', items: { type: 'object', properties: { name: str('Outfit name, e.g. "Night-shift uniform".'), description: str('When it is worn (episodes, scenes, story meaning).'), prompt: str('The clothes, hair, makeup and accessories only — the face comes from the base reference.') } }, description: 'Outfits.' },
        replace: { type: 'boolean', description: 'Replace the whole wardrobe.' },
      },
      required: ['outfits'],
    },
  },
  {
    name: 'project_generate_outfits',
    description: 'Render outfit images for a character from its base reference image (the identity anchor) with the outfit model, one after another. Pass outfit names, or leave them out to render every outfit without an image (all: true re-renders all). Spends provider credits.',
    parameters: {
      type: 'object',
      properties: {
        referenceName: str('Character name.'),
        referenceId: str('Character id.'),
        outfits: strList('Outfit names to render.'),
        all: { type: 'boolean', description: 'Re-render every outfit.' },
        model: str('Optional outfit model id to switch to first.'),
      },
    },
  },
  {
    name: 'project_plan_outfits',
    description: 'Let the editor plan a character\'s outfits from the script (its own wardrobe planner) and render them from the base reference. Use project_upsert_outfits instead to design them yourself. Spends provider credits.',
    parameters: { type: 'object', properties: { referenceName: str('Character name.'), referenceId: str('Character id.'), count: num('How many outfits (1–8).') } },
  },
  {
    name: 'project_director_guide',
    description: 'How to direct this project\'s storyboard like the editor\'s Director: coverage rules, the production format\'s extra rules (e.g. microdrama hook/jolts/freeze), allowed shot types, lighting and camera moves, and the exact cast/location/prop names to use. Read this before project_director_write_scene.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'project_director_scenes',
    description: 'The script split into scenes exactly as the editor\'s Director splits it: scene number, slugline, target shot count, dialogue yes/no, cast, location and props detected in the scene, and how many shots/frames it already has. Pass sceneNumber to also get that scene\'s full text.',
    parameters: { type: 'object', properties: { sceneNumber: num('Scene to return with its full text.') } },
  },
  {
    name: 'project_director_write_scene',
    description: 'Write the shot list of ONE scene (in screen order). Replaces only that scene\'s shots; other scenes keep their shots, frames and videos. Shots are numbered "scene.shot", get the scene\'s slugline, and names are snapped to the concept references. Refuses to replace shots that already have frames or videos unless replaceFrames is true. Returns warnings and a coverage review of the scene.',
    parameters: {
      type: 'object',
      properties: {
        sceneNumber: num('Scene number from project_director_scenes.'),
        shots: {
          type: 'array',
          description: 'Shots in screen order.',
          items: {
            type: 'object',
            properties: {
              description: str('What happens (in the script\'s language).'),
              prompt: str('Self-contained English image prompt for the still frame.'),
              shotType: str(`One of: ${DIRECTOR_SHOT_TYPES.join(', ')}.`),
              lighting: str(`One of: ${DIRECTOR_LIGHTING.join(', ')}.`),
              composition: str(`How the frame is built, one of: ${DIRECTOR_COMPOSITION.join(', ')}.`),
              weather: str(`Weather or atmosphere, one of: ${DIRECTOR_WEATHER.join(', ')}.`),
              eyeline: str(`Where the subject looks, one of: ${DIRECTOR_EYELINE.join(', ')}.`),
              screenSide: str(`Which side of the frame the subject is on, one of: ${DIRECTOR_SCREEN_SIDE.join(', ')}.`),
              cameraAngle: str('e.g. eye-level, low angle, high angle, overhead, dutch.'),
              cameraMovement: str(`One of: ${DIRECTOR_CAMERA_MOVES.join(', ')}.`),
              characters: strList('Cast names in frame.'),
              environment: str('Location name.'),
              props: strList('Prop/product names in frame.'),
              outfits: { type: 'object', description: 'Wardrobe per character in frame, e.g. {"Nora Vale": "Boardroom black dress"} (outfit names from the character\'s wardrobe). The outfit image is sent as a reference when the frame is rendered.' },
              visualTriggers: strList('Visual cues that must appear.'),
              rationale: str('What the shot does for the story or the edit.'),
            },
          },
        },
        replaceFrames: { type: 'boolean', description: 'Also replace existing shots of this scene that already have frames or videos.' },
      },
      required: ['sceneNumber', 'shots'],
    },
  },
  {
    name: 'project_director_review',
    description: 'Check the storyboard against the script scene by scene: missing scenes, shot count vs. target, establishing/close-up/over-the-shoulder coverage, the format\'s rules (microdrama hook and freeze), script characters missing from the shots, names not in the concept lists, shots without location, and shots that belong to no scene.',
    parameters: { type: 'object', properties: { sceneNumber: num('Only this scene.') } },
  },
  {
    name: 'project_continuity_check',
    description: 'Looks for specific continuity defects between the shots of the project, without any model and without cost: a character wearing another outfit in the next shot of the same scene, a reference with no picture (or a draft), a character not in the cast list, a location or the light changing inside a scene, a prop that disappears between two shots. Each defect has a kind, a confidence (high, medium, low), the shots and the reference involved and a sentence. Defects the person marked as intended in the editor are left out unless includeIntended is true. Read-only.',
    parameters: { type: 'object', properties: { includeIntended: { type: 'boolean', description: 'Also list defects the person marked as intended.' } } },
  },
  {
    name: 'project_video_prompt_guide',
    description: 'Before writing video prompts: returns the shot video-prompt method (block order, ACTING TASK ladder, Seedance rules, fight rules, checklist) plus, per requested shot (max 12), its context: the shot text, characters with their acting notes, dialogue, location, camera move, the whole scene and the neighbouring shots. Read the whole scene before writing any acting task. Then save prompts with project_set_video_prompts. Read-only. (From the upstream project, UP-007.)',
    parameters: { type: 'object', properties: { shots: { type: 'array', items: { type: 'number' }, description: 'Shot numbers to get context for (max 12). Omit for the guide only.' } } },
  },
  {
    name: 'project_set_video_prompts',
    description: 'Save video prompts on shots (motionPrompt) and check each against the guide\'s checklist. Returns the issues found per shot; fix the high and medium ones and save again. A prompt written in the guide\'s blocks is filmed as written: the editor adds no framing sentence to it.',
    parameters: { type: 'object', properties: { prompts: { type: 'array', items: { type: 'object', properties: { shot: num('Shot number.'), motionPrompt: str('The full video prompt.'), voiceoverText: str('Optional: the spoken line, if it changed.') }, required: ['shot', 'motionPrompt'] }, description: 'One entry per shot.' } }, required: ['prompts'] },
  },
  {
    name: 'project_list_models',
    description: 'Image and video models the editor can use (id, label, provider, what each is good for) and which ones are selected for concepts/storyboard and filming.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'project_set_models',
    description: 'Select the image model (concepts, storyboard frames), the video model (filming) and/or the frame (aspect ratio) of concept and storyboard renders in the editor. Ids come from project_list_models. The user sees the change in the pickers.',
    parameters: { type: 'object', properties: { imageModel: str('Image model id.'), videoModel: str('Video model id.'), aspectRatio: str('Frame for concept/storyboard renders: 16:9, 9:16, 4:3, 3:4, 1:1, 21:9, 2.39:1 …') } },
  },
  {
    name: 'project_generate_shot_images',
    description: 'Render storyboard frames for specific shots, one after another, with the selected image model (or the one you pass). Uses each shot\'s prompt, cast and location references, sketch/pose and continuity. Returns each shot\'s new frame. Spends provider credits.',
    parameters: {
      type: 'object',
      properties: {
        shots: { type: 'array', items: { type: 'number' }, description: 'Shot numbers.' },
        model: str('Optional image model id to switch to first.'),
        autoRefine: { type: 'boolean', description: 'Continuity auto-refine: Gemini reviews each frame against its neighbours and re-renders up to 3 times (better continuity, up to 3× time and cost). Leave out to keep the editor\'s setting.' },
      },
      required: ['shots'],
    },
  },
  {
    name: 'project_review_continuity',
    description: 'Visual continuity review of rendered frames: a vision model compares each frame with the frames before and after it ON SCREEN and with the cast, outfit and location references — identity, wardrobe colours, props, location, lighting, 180° screen direction, eyelines, staging, text, framing. Returns a score, issues, a concrete promptFix and, when the shot needs the other side of the room, reverseAngle {yaw}. The review is stored on the shot card. Spends provider credits.',
    parameters: { type: 'object', properties: { shots: { type: 'array', items: { type: 'number' }, description: 'Shot numbers with frames.' } }, required: ['shots'] },
  },
  {
    name: 'project_review_videos',
    description: 'Video review of filmed shots: Gemini WATCHES each take with its sound (not stills) and scores it 0–10 overall plus image quality, animation (how the characters move), camera move, background life (flags frozen, mannequin-like extras), character consistency against the concept references, lip sync against the dialogue line, and audio; lists artifacts (morphing, extra limbs, garbled text) with timestamps and a concrete promptFix for the video prompt. With compareVersions it reviews every take of the shot, compares them side by side and names the best one with reasons. Reviews are stored on the shot (per take) and shown in Filming. Spends Gemini credits.',
    parameters: {
      type: 'object',
      properties: {
        shots: { type: 'array', items: { type: 'number' }, description: 'Shot numbers with videos.' },
        compareVersions: { type: 'boolean', description: 'Review every take (video version) of each shot and pick the best one. Default: only the selected take.' },
        selectBest: { type: 'boolean', description: 'With compareVersions: make the best take the selected video in the editor. Default false (the editor keeps its selection).' },
        force: { type: 'boolean', description: 'Review takes again even if they already have a review.' },
      },
      required: ['shots'],
    },
  },
  {
    name: 'project_generate_reference_angle',
    description: 'Render one new view of a location (or character/prop) from a camera yaw and store it with the reference\'s angles — e.g. yaw 180 for the reverse side of a room for a reverse shot. Shots with that cameraYaw then render against this view. Spends provider credits.',
    parameters: { type: 'object', properties: { referenceName: str('Reference name.'), referenceId: str('Reference id.'), yaw: num('Camera yaw in degrees, -180..180 (180 = reverse).'), note: str('What the new view must show.') }, required: ['yaw'] },
  },
  {
    name: 'project_generate_character_sheet',
    description: 'Render a three-view reference sheet for a cast member: full-body front with the face hidden, full-body back, and a front close-up, on seamless grey. Uses the base image as identity when there is one. Storyboard frames then use the sheet as this character\'s reference. Spends provider credits.',
    parameters: { type: 'object', properties: { referenceName: str('Character name.'), referenceId: str('Character id.'), model: str('Optional: seedream-v5-pro-fal-edit (default), nano-banana-2-fal-edit, gpt-image-2-fal-edit, or "project" for the project reference model.') } },
  },
  {
    name: 'project_creature_workshop',
    description: 'Build a creature the way a creature shop does: (1) sculpt it in grey clay (shape only), (2) photograph a real face to borrow (an animal or person), (3) shoot a macro swatch of a real material for each body part, (4) combine clay + face + swatches in Seedream 5.0 Pro as a plain flash makeup-test photo. Fields you pass are saved on the character first; then the steps run in order. Each step is a paid picture. Spends provider credits.',
    parameters: {
      type: 'object',
      properties: {
        referenceName: str('Character name.'),
        referenceId: str('Character id.'),
        concept: str('One line, e.g. "demon king, half bear half wolf, boar tusks, topknot, draped in trophies".'),
        shapeDetails: str('Sculpted features to lock by name, e.g. "heavy brow, boar tusks, braided beard, prayer beads".'),
        faceSource: str('Real face to borrow, e.g. "an American black bear" or "a weathered old fisherman".'),
        bodyCovering: str('Body covering in words, e.g. "grey-brown grizzly fur".'),
        extraParts: str('Pieces that were never sculpted (armour, props), described.'),
        photoStyle: { type: 'string', enum: ['makeup-test', 'phone-flash'], description: 'makeup-test (flash on grey paper, default) or phone-flash (snapshot in a dim room).' },
        materials: { type: 'array', items: { type: 'object', properties: { part: str('Body part, e.g. "shoulder skulls".'), material: str('Real material, e.g. "weathered cattle skull bone".') }, required: ['part', 'material'] }, description: 'One real material per part; replaces the list.' },
        steps: { type: 'array', items: { type: 'string', enum: ['clay', 'claySheet', 'face', 'materials', 'combine'] }, description: 'Steps to run, in order. Default: claySheet, face, materials, combine.' },
        useAs: { type: 'string', enum: ['sheet', 'main', 'none'], description: 'Where the combined photo goes: sheet (default when the clay is a turnaround), main reference image, or none.' },
      },
    },
  },
  {
    name: 'project_cancel_job',
    description: 'Stop a background job (or all running jobs without jobId) after the shot it is working on; frames already made stay.',
    parameters: { type: 'object', properties: { jobId: str('Job id; omit to stop every running job.') } },
  },
  {
    name: 'project_job_status',
    description: 'Progress of background generation jobs (frames done / rendering for shot jobs, final results when finished). Batches of more than two items run in the background automatically; pass background: true or wait: true to choose.',
    parameters: { type: 'object', properties: { jobId: str('Job id; leave out for the latest jobs.') } },
  },
  {
    name: 'project_renumber_shots',
    description: 'Renumber all storyboard shots 1…n in screen order (scene, then shot within the scene), e.g. after scene-by-scene directing appended new numbers. Refuses while any shot is rendering or filming.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'project_generate_shot_videos',
    description: 'Film specific shots from their storyboard frames with the selected video model (or the one you pass). The motion prompt is written automatically if a shot has none. Spends provider credits; video can take minutes per shot.',
    parameters: {
      type: 'object',
      properties: {
        shots: { type: 'array', items: { type: 'number' }, description: 'Shot numbers.' },
        model: str('Optional video model id to switch to first.'),
        autoRefine: { type: 'boolean', description: 'Filming continuity auto-refine for this call only: true lets the editor review each clip and re-render it up to 3 times (better continuity, up to 3x time and cost), false renders each shot once. The editor\'s own setting is put back afterwards. Leave out to use the editor\'s setting.' },
      },
      required: ['shots'],
    },
  },
  {
    name: 'project_record_narration',
    description: 'Record every spoken line that has no recording yet with the narrator voice of the project (the Narrator panel button "Record narrator", without the question). With check: true it only reports how many lines are waiting and spends nothing. Returns { pending, detail, problem }: a problem (no key, a provider error, the spending limit) means the lines recorded so far are kept and the rest is still waiting. Spends the voice provider credits.',
    parameters: { type: 'object', properties: { check: { type: 'boolean', description: 'Only report what is waiting.' } } },
  },
  {
    name: 'project_build_soundtrack',
    description: 'Build the music and sound effects of the shots whose Music is "Build from my cues" (the Filming page button "Build soundtrack from cues"), putting the filmed clips on the Timeline first when they are not there. With check: true it only reports how many shots are waiting. Returns { pending, detail, problem }. Spends the music provider credits, and only runs once the soundtrack was approved to build by itself.',
    parameters: { type: 'object', properties: { check: { type: 'boolean', description: 'Only report what is waiting.' } } },
  },
  {
    name: 'project_assemble_rough_cut',
    description: 'Assemble the rough cut on the Timeline: the filmed shots in shot order, their recordings and subtitles, cross-faded, with music under the narration when the Media Bin has a music file (the Narrator panel button "Assemble rough cut"). With check: true it only reports whether the filmed shots are already on the Timeline. Returns { pending, detail, problem }.',
    parameters: { type: 'object', properties: { check: { type: 'boolean', description: 'Only report what is waiting.' } } },
  },
  {
    name: 'project_render_final_video',
    description: 'Render the Timeline to the final video file with the Export page settings (the Media destination): adds a job to the Export queue, opens the Export page, which renders it, and waits until the job is done. With check: true it only reports whether this timeline was already rendered. Returns { pending, detail, problem }; a failed or cancelled render is a problem.',
    parameters: { type: 'object', properties: { check: { type: 'boolean', description: 'Only report what is waiting.' } } },
  },
  {
    name: 'project_generate_reference_image',
    description: 'Render (or re-render) the image of one character, location, product or prop with the selected image model (or the one you pass). An existing image is used as the base, so instruction can describe a change ("same face, add a leather jacket"). Spends provider credits.',
    parameters: {
      type: 'object',
      properties: {
        referenceId: str('Reference id.'),
        referenceName: str('Reference name (if no id).'),
        instruction: str('Optional extra direction appended to the reference prompt.'),
        model: str('Optional image model id to switch to first.'),
      },
    },
  },
  {
    name: 'project_generate',
    description: 'Run one of the editor\'s own generation steps with the models chosen in the app (spends the user\'s provider credits): concepts (reference images for cast/locations), environment_angles, director_pass (shot list from the script), apply_director_treatment, storyboard_images, storyboard_videos, write_script (from a brief), improve_script.',
    parameters: {
      type: 'object',
      properties: {
        task: str('concepts, environment_angles, director_pass, apply_director_treatment, storyboard_images, storyboard_videos, write_script or improve_script.'),
        limit: num('Maximum items to generate (concepts, storyboard images/videos).'),
        environmentName: str('Location for environment_angles.'),
        prompt: str('Brief for write_script.'),
        instruction: str('Direction for improve_script.'),
        length: str('Script format for write_script: teaser, trailer, short, feature, commercial, micro-drama, reelshort.'),
      },
      required: ['task'],
    },
  },
];

// ---------------------------------------------------------------------------
// Executor

export type ProjectAgentState = {
  storyBible: StoryBible;
  references: ReferenceItem[];
  shotPrompts: ShotPrompt[];
  sceneWall: SceneWallState | null;
  projectPath: string | null;
  projectName: string | null;
  activePhase: string | null;
  activeWorkspace: string;
};

export type ProjectAgentAutomation = {
  writeProjectScript: (payload: { prompt: string; length?: any; mode?: 'fast' | 'slow' }) => Promise<{ detail: string }>;
  improveProjectScript: (payload?: { instruction?: string }) => Promise<{ detail: string }>;
  generateProjectConcepts: (payload?: { limit?: number; isCancelled?: () => boolean }) => Promise<{ detail: string }>;
  generateEnvironmentAngles: (payload?: { environmentName?: string }) => Promise<{ detail: string }>;
  runDirectorPass: () => Promise<{ detail: string }>;
  applyDirectorTreatment: () => Promise<{ detail: string }>;
  generateStoryboardImages: (payload?: { limit?: number }) => Promise<{ detail: string }>;
  generateStoryboardVideos: (payload?: { limit?: number }) => Promise<{ detail: string }>;
  getModels: () => {
    image: { current: string; options: Array<{ id: string; label: string; provider: string; goodFor?: string }> };
    video: { current: string; options: Array<{ id: string; label: string; provider: string; goodFor?: string }> };
    aspectRatio?: { current: string; options: string[] };
  };
  setModels: (payload: { imageModel?: string; videoModel?: string; aspectRatio?: string }) => { imageModel: string; videoModel: string; aspectRatio?: string };
  generateShotImage: (payload: { shot: number }) => Promise<{ detail: string }>;
  generateShotVideo: (payload: { shot: number }) => Promise<{ detail: string }>;
  /** The finishing steps of an Autonomous run (autonomousFinish.ts). `check` only reports what is waiting. */
  recordNarration?: (payload: { check?: boolean; isCancelled?: () => boolean }) => Promise<{ pending: number; detail?: string; problem?: string }>;
  buildSoundtrack?: (payload: { check?: boolean; isCancelled?: () => boolean }) => Promise<{ pending: number; detail?: string; problem?: string }>;
  assembleRoughCut?: (payload: { check?: boolean }) => Promise<{ pending: number; detail?: string; problem?: string }>;
  renderFinalVideo?: (payload: { check?: boolean }) => Promise<{ pending: number; detail?: string; problem?: string }>;
  generateReferenceImage: (payload: { referenceId: string; instruction?: string }) => Promise<{ detail: string }>;
  getOutfitModels: () => { current: string; resolved: string; options: Array<{ id: string; label: string; group: string }> };
  setOutfitModel: (model: string) => void;
  renderOutfit: (payload: { characterId: string; outfitId: string }) => Promise<{ detail: string }>;
  planOutfits: (payload: { characterId: string; count?: number }) => Promise<{ detail: string }>;
  getStoryboardOptions: () => { autoRefine: boolean };
  setStoryboardOptions: (payload: { autoRefine?: boolean }) => void;
  /** The filming continuity refinement switch of the Filming page (APP-216). */
  getFilmingOptions?: () => { autoRefine: boolean };
  setFilmingOptions?: (payload: { autoRefine?: boolean }) => void;
  reviewContinuity: (payload: { shots: number[] }) => Promise<Array<{ shot: number; error?: string; review?: { score: number; status: string; summary: string; issues: Array<{ category?: string; severity: string; message: string }>; promptFix?: string; reverseAngle?: { yaw: number; reason?: string }; comparedShot?: number } }>>;
  generateReferenceAngle: (payload: { referenceId: string; yaw: number; note?: string }) => Promise<{ url: string }>;
  reviewVideos: (payload: { shots: number[]; compareVersions?: boolean; selectBest?: boolean; force?: boolean; isCancelled?: () => boolean }) => Promise<Array<{ shot: number; error?: string; takes?: string[]; reviews?: ShotVideoReview[]; comparison?: ShotVideoTakeComparison | null; selectedVideoUrl?: string }>>;
  generateCharacterSheet: (payload: { referenceId: string; model?: string }) => Promise<{ url: string }>;
  runCreatureStep: (payload: { referenceId: string; creature: CreatureWorkshop; step: 'clay' | 'claySheet' | 'face' | 'material' | 'combine'; materialId?: string }) => Promise<Partial<CreatureWorkshop>>;
};

export type ProjectAgentContext = {
  getState: () => ProjectAgentState;
  setStoryBible: (update: (prev: StoryBible) => StoryBible) => void;
  setReferences: (update: (prev: ReferenceItem[]) => ReferenceItem[]) => void;
  setShotPrompts: (update: (prev: ShotPrompt[]) => ShotPrompt[]) => void;
  setSceneWall: (update: (prev: SceneWallState | null) => SceneWallState | null) => void;
  /** The Storyboard step's Scene Wall switch. Absent where the host has no Scene Wall. */
  setSceneWallEnabled?: (enabled: boolean) => void;
  openPhase: (phase: ProjectAgentPhase) => Promise<void>;
  automation: (phase?: ProjectAgentPhase) => Promise<ProjectAgentAutomation>;
  /** Save to disk; a project without a folder is created in folderPath. Later edits autosave. */
  saveProject: (folderPath?: string, name?: string) => Promise<{ folderPath: string; savedAt: string; name: string }>;
  /** Copy the open project into a new folder and continue there. */
  saveProjectAs: (folderPath: string, name?: string) => Promise<{ folderPath: string; savedAt: string; name: string }>;
  /** Save the open project and open another project folder. */
  openProject: (folderPath: string) => Promise<void>;
  /** Save the open project, close it and start an empty one. */
  newProject: () => Promise<void>;
  /** Resolve after React has rendered the latest state updates (and the hub has re-bound its handlers). */
  settle: () => Promise<void>;
  /** Ids of the looks this editor has built in, so project_update_world can say which listed look ids it cannot find. */
  knownLookIds?: () => Promise<string[]>;
  /** The built-in looks with their names and groups, for project_list_looks. */
  builtInLooks?: () => Promise<Array<{ id: string; label: string; group?: string }>>;
  /** The Script Generator Library's styles and variation types, so a Library style can be chosen as a look (project_update_world, project_list_looks). */
  libraryLooks?: () => Promise<{ styles: VisualStyle[]; variations: StyleVariation[] }>;
  /** Image URL → base64 JPEG (downscaled), for project_view_image. */
  loadImage: (url: string, maxSize: number) => Promise<{ base64: string; mimeType: string }>;
  /** Measures a picture's colour numbers, for project_check_film_look_drift. Needs a browser; absent in tests and in the plain server. */
  measureFrame?: (url: string) => Promise<FrameStats>;
  /** Read a text file from disk, for project_import_package. Absent where there is no file access (browser). */
  readTextFile?: (filePath: string) => Promise<string>;
  /** List the files directly inside a folder, for project_import_package. */
  listFolder?: (folderPath: string) => Promise<Array<{ name: string; path: string; isDir: boolean; size: number }>>;
};

/** Marker the tool server understands: pass MCP content blocks (e.g. images) through as-is. */
export type McpContentResult = { __mcpContent: Array<{ type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string }> };

/** The same test the editor uses for its Scene Wall switch. */
export const isSceneWallOn = (wall: SceneWallState | null | undefined) => Boolean(wall && wall.enabled !== false);
export const describeSceneWall = (wall: SceneWallState | null | undefined) => ({
  enabled: isSceneWallOn(wall),
  scenes: wall?.scenes?.length || 0,
  reels: wall?.reels?.length || 0,
});

const NEW_FRAME_WAIT_MS = 6000;
const NEW_FRAME_POLL_MS = 250;

/**
 * After a frame is rendered the shot's image URL is swapped in a moment later (the picture is saved first), so a check made right
 * after the render can see the old URL. Poll for a short while before deciding that no new frame was produced.
 */
export const waitForNewFrame = async (
  read: () => string | undefined,
  before: string | undefined,
  settle: () => Promise<void>,
  waitMs = NEW_FRAME_WAIT_MS,
  pollMs = NEW_FRAME_POLL_MS,
): Promise<string | undefined> => {
  const started = Date.now();
  for (;;) {
    await settle();
    const now = read();
    if (now && now !== before) return now;
    if (Date.now() - started >= waitMs) return undefined;
    await new Promise((resolve) => setTimeout(resolve, pollMs));
  }
};

/** Keeps a restorable copy of the saved project before an agent deletes something (audit D-026). Never blocks the tool: no folder or no desktop app means no copy. */
const keepRestorePoint = async (projectPath: string | null, reason: string): Promise<void> => {
  if (!projectPath) return;
  try { await snapshotProjectNow(projectPath, reason, 2 * 60 * 1000); } catch { /* the delete goes ahead; history is best effort */ }
};

export const createProjectAgentExecutor = (ctx: ProjectAgentContext): Record<string, (args: any) => Promise<unknown>> => {
  // Read-after-write: React state updates land on the next render, so writes keep a local copy.
  let pending: Partial<ProjectAgentState> = {};
  const state = () => ({ ...ctx.getState(), ...pending });
  const settle = () => { setTimeout(() => { pending = {}; }, 0); };
  const makeId = () => `ref-agent-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const shotNumbers = (value: unknown) => {
    const numbers = (Array.isArray(value) ? value : [value]).filter((entry): entry is number => typeof entry === 'number' && Number.isFinite(entry));
    if (numbers.length === 0) throw new Error('Pass shot numbers.');
    return [...new Set(numbers)];
  };
  /** Select models in the hub and wait until its handlers run with them. */
  const switchModels = async (models: { imageModel?: string; videoModel?: string; aspectRatio?: string }) => {
    (await ctx.automation()).setModels(models);
    for (let attempt = 0; attempt < 30; attempt += 1) {
      await ctx.settle();
      const current = (await ctx.automation()).getModels();
      if ((!models.imageModel || current.image.current === models.imageModel) && (!models.videoModel || current.video.current === models.videoModel)
        && (!models.aspectRatio || current.aspectRatio?.current === models.aspectRatio)) return;
    }
    throw new Error('The editor did not switch models in time.');
  };

  const tools: Record<string, (args: any) => Promise<unknown>> = {
    project_get_overview: async () => {
      const s = state();
      const bible = s.storyBible;
      return {
        project: clean({ name: s.projectName || bible.title || 'Untitled project', path: s.projectPath || undefined, savedToDisk: Boolean(s.projectPath), hasContent: Boolean(bible.script?.trim() || s.references.length || s.shotPrompts.length) }),
        story: clean({
          title: bible.title,
          logline: bible.logline || undefined,
          style: bible.selectedStyle,
          format: bible.productionFormat,
          projectType: bible.projectType,
          scriptWords: bible.script ? bible.script.trim().split(/\s+/).length : 0,
        }),
        references: s.references.map((ref) => summarizeReference(ref)),
        shots: s.shotPrompts.map((shot) => summarizeShot(shot)),
        editor: { workspace: s.activeWorkspace, phase: s.activePhase },
        sceneWall: describeSceneWall(s.sceneWall),
        hint: [
          s.projectPath ? 'Changes autosave to the project file.' : 'The project is not saved to a folder yet (project_save with a folderPath).',
          (bible.script?.trim() || s.references.length || s.shotPrompts.length) ? 'This is the user\'s open project with content: only change it if they asked you to; otherwise use project_new.' : null,
        ].filter(Boolean).join(' '),
      };
    },

    project_get_story: async () => {
      const b = state().storyBible;
      return clean({
        title: b.title,
        logline: b.logline,
        script: b.script,
        plotBeats: b.plotBeats,
        productionGuidelines: b.productionGuidelines,
        selectedStyle: b.selectedStyle,
        targetAudience: b.targetAudience,
        projectType: b.projectType,
        commercialSubject: b.commercialSubject,
        projectGroup: b.projectGroup,
        projectSubgroup: b.projectSubgroup,
        audienceAnalysis: b.audienceAnalysis,
        directorPersonas: b.directorPersonas?.length ? b.directorPersonas.map((persona) => ({ id: persona.id, label: persona.label, summary: persona.summary })) : undefined,
        directorPersonaPresets: b.directorPersonaPresets?.length ? b.directorPersonaPresets.map((preset) => ({ label: preset.label, directorPersonaId: preset.directorPersonaId, cameraPresetId: preset.cameraPresetId, lensPresetId: preset.lensPresetId, lightingPresetId: preset.lightingPresetId })) : undefined,
        characters: b.characters,
        directorPersona: b.directorPersona,
        directorPersonaPrompt: b.directorPersonaPrompt,
        styleReferenceCount: b.styleReferences?.length || undefined,
        styleWeight: b.styleWeight,
        midjourneyParams: b.midjourneyParams,
        creativeDNA: b.creativeDNA,
        world: b.worldbuilding ? clean({
          universeName: b.worldbuilding.universeName || undefined,
          tone: b.worldbuilding.tone || undefined,
          coreConflict: b.worldbuilding.coreConflict || undefined,
          mapLegend: b.worldbuilding.mapLegend || undefined,
          lookStyleIds: b.worldbuilding.lookStyleIds?.length ? b.worldbuilding.lookStyleIds : undefined,
          customLooks: b.worldbuilding.customLooks?.length ? b.worldbuilding.customLooks.map((look) => ({ id: look.id, label: look.label })) : undefined,
          mapRegions: b.worldbuilding.mapRegions.map((region) => region.name),
          factions: b.worldbuilding.factions.map((faction) => faction.name),
          environments: b.worldbuilding.environments.map((env) => env.name),
          subGenre: b.worldbuilding.subGenre || undefined,
          // The rows of the lists in full, with the links between them written as names (the ids are the app's own).
          details: clean({
            mapRegions: b.worldbuilding.mapRegions.length ? b.worldbuilding.mapRegions.map((region) => clean({ name: region.name, kind: region.kind, summary: region.summary, climate: region.climate, terrain: region.terrain, notes: region.notes })) : undefined,
            factions: b.worldbuilding.factions.length ? b.worldbuilding.factions.map((faction) => clean({ name: faction.name, archetype: faction.archetype, influence: faction.influence, leader: faction.leader, baseRegion: b.worldbuilding!.mapRegions.find((region) => region.id === faction.baseRegionId)?.name, agenda: faction.agenda, beliefs: faction.beliefs, allies: faction.allies, rivals: faction.rivals, notes: faction.notes })) : undefined,
            environments: b.worldbuilding.environments.length ? b.worldbuilding.environments.map((env) => clean({ name: env.name, containerType: env.containerType, region: b.worldbuilding!.mapRegions.find((region) => region.id === env.linkedRegionId)?.name, biome: env.biome, mood: env.mood, purpose: env.purpose, description: env.description, hazards: env.hazards, resources: env.resources, notes: env.notes })) : undefined,
            glossary: b.worldbuilding.glossary.length ? b.worldbuilding.glossary.map((entry) => clean({ term: entry.term, meaning: entry.meaning, category: entry.category, details: entry.details, visualCue: entry.visualCue, usage: entry.usage })) : undefined,
            customLooks: b.worldbuilding.customLooks?.length ? b.worldbuilding.customLooks.map((look) => clean({ label: look.label, prompt: look.prompt, avoid: look.avoid })) : undefined,
          }),
        }) : undefined,
      });
    },

    project_update_story: async (args: Record<string, unknown>) => {
      const fields = ['title', 'logline', 'script', 'plotBeats', 'productionGuidelines', 'selectedStyle', 'targetAudience', 'productionFormat', 'projectType', 'directorPersona', 'directorPersonaPrompt', 'midjourneyParams'] as const;
      const patch = clean(Object.fromEntries(fields.map((field) => [field, asString(args[field])]))) as Partial<StoryBible>;
      if (patch.productionFormat && !PRODUCTION_FORMAT_IDS.includes(patch.productionFormat)) throw new Error(`productionFormat must be one of ${PRODUCTION_FORMAT_IDS.join(', ')}.`);
      if (patch.projectType && !PROJECT_TYPES.includes(patch.projectType)) throw new Error(`projectType must be one of ${PROJECT_TYPES.join(', ')}.`);
      const styleWeight = asNumber(args.styleWeight);
      if (styleWeight !== undefined) patch.styleWeight = Math.max(0, Math.min(1000, styleWeight));
      const styleReferenceUrls = asStringArray(args.styleReferences);
      if (styleReferenceUrls !== undefined) {
        patch.styleReferences = styleReferenceUrls.map((url, index) => ({ id: `style-agent-${Date.now()}-${index}`, url, source: 'upload' as const }));
      }
      if (Object.keys(patch).length === 0) throw new Error(`Pass at least one of: ${[...fields, 'styleWeight', 'styleReferences'].join(', ')}.`);
      const prev = state().storyBible;
      const next: StoryBible = { ...prev, ...patch };
      if (patch.script !== undefined && prev.script && prev.script !== patch.script) {
        next.scriptRevisions = [
          ...(prev.scriptRevisions || []) as ScriptRevision[],
          { id: `rev-agent-${Date.now()}`, label: 'Before agent edit', createdAt: new Date().toISOString(), script: prev.script },
        ].slice(-20);
      }
      pending.storyBible = next;
      // Apply to the latest bible (the editor may have changed it meanwhile), not to the snapshot.
      ctx.setStoryBible((latest) => ({ ...latest, ...patch, ...(next.scriptRevisions !== prev.scriptRevisions ? { scriptRevisions: next.scriptRevisions } : {}) }));
      settle();
      return { ok: true, updated: Object.keys(patch) };
    },

    project_update_world: async (args: Record<string, unknown>) => {
      const prev = state().storyBible;
      let world = mergeWorld(prev.worldbuilding, args, (prefix) => `${prefix}-agent-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`);
      const knownLooks = ctx.knownLookIds ? await ctx.knownLookIds() : undefined;
      // A look named from the Script Generator Library (VS-12, sg-vs-12, a style name, or one of its variations) becomes a look of this project, as it does when it is picked on the Look page (APP-246).
      let libraryAdded: string[] = [];
      if (ctx.libraryLooks && Array.isArray(args.lookStyleIds) && (world.lookStyleIds ?? []).length > 0) {
        const resolved = resolveLibraryLooks(world, await ctx.libraryLooks(), knownLooks ?? []);
        if (resolved.lookStyleIds.join('|') !== (world.lookStyleIds ?? []).join('|') || resolved.added.length > 0) {
          world = { ...world, lookStyleIds: resolved.lookStyleIds, ...(resolved.customLooks.length ? { customLooks: resolved.customLooks } : {}) };
          libraryAdded = resolved.added;
        }
      }
      const next: StoryBible = { ...prev, worldbuilding: world };
      pending.storyBible = next;
      ctx.setStoryBible((latest) => ({ ...latest, worldbuilding: world }));
      settle();
      // A look id this editor does not have is skipped when images are made: say so instead of leaving it silent.
      const missingLooks = knownLooks ? unknownLookIds(world.lookStyleIds, [...(world.customLooks || []).map((look) => look.id), ...knownLooks]) : [];
      const unknownLooks = missingLooks.length ? { unknownLookIds: missingLooks, warning: `${missingLooks.length === 1 ? 'This look is' : 'These looks are'} not in this version of the editor and will be left out of image prompts: ${missingLooks.join(', ')}. Use a built-in look id, or define it in customLooks.` } : {};
      return { ok: true, ...unknownLooks, ...(libraryAdded.length ? { libraryLooksAdded: libraryAdded } : {}), universeName: world.universeName, mapRegions: world.mapRegions.map((region) => region.name), factions: world.factions.map((faction) => faction.name), environments: world.environments.map((env) => env.name), glossary: world.glossary.length };
    },

    project_update_creative_dna: async (args: Record<string, unknown>) => {
      const patch = cleanCreativeDNAFields(args);
      if (Object.keys(patch).length === 0) throw new Error(`Pass at least one of: ${[...Object.keys(CREATIVE_DNA_ENUMS), 'notes'].join(', ')}.`);
      const prev = state().storyBible;
      const DEFAULT_DNA: CreativeDNAProfile = { directorMode: 'documentary', emotionalVector: 'restrained', pacingMode: 'measured', characterEnergy: 'stoic', cameraBehavior: 'locked', editRhythm: 'invisible', lightingIntent: 'natural' };
      const next = { ...DEFAULT_DNA, ...(prev.creativeDNA || {}), ...patch };
      pending.storyBible = { ...prev, creativeDNA: next };
      ctx.setStoryBible((latest) => ({ ...latest, creativeDNA: { ...DEFAULT_DNA, ...(latest.creativeDNA || {}), ...patch } }));
      settle();
      return { ok: true, creativeDNA: next };
    },

    project_get_film_look: async () => {
      const settings = normalizeFilmLook(state().storyBible.filmLook);
      return { ok: true, filmLook: settings, description: describeFilmLook(settings), prompt: buildFilmLookPrompt(settings), warnings: filmLookWarnings(settings), library: filmLookLibrary() };
    },

    project_update_film_look: async (args: Record<string, unknown>) => {
      const known = ['primary', 'secondary', 'secondaryShare', 'layers', 'intensity', 'locked', 'clear', 'sceneAdapt'];
      if (!known.some((key) => args[key] !== undefined)) throw new Error(`Pass at least one of: ${known.join(', ')}.`);
      const prev = state().storyBible;
      const current = normalizeFilmLook(prev.filmLook);
      // The scene switch is not part of the frozen text, so it can change while the look is locked.
      const onlySceneSwitch = args.sceneAdapt !== undefined && known.filter((key) => key !== 'sceneAdapt').every((key) => args[key] === undefined);
      if (current.locked && args.locked !== false && !onlySceneSwitch) throw new Error('The film look is locked. Pass locked: false first to change it.');
      const draft: FilmLookSettings = { ...current };
      if (typeof args.sceneAdapt === 'boolean') draft.sceneAdapt = args.sceneAdapt ? true : undefined;
      if (args.locked === false) draft.locked = false;
      if (args.clear === true) { delete draft.primaryId; delete draft.secondaryId; delete draft.layerIds; }
      const lookOf = (value: unknown, label: string, type: 'complete' | 'layer') => {
        const id = resolveFilmLookId(value, type);
        if (!id) throw new Error(`${label} "${String(value)}" is not ${type === 'complete' ? 'a complete look' : 'a layer (palette, atmosphere, film, tonal or optical look)'}. project_get_film_look lists them.`);
        return id;
      };
      const isNone = (value: unknown) => typeof value === 'string' && ['', 'none', 'off'].includes(value.trim().toLowerCase());
      if (args.primary !== undefined) {
        if (isNone(args.primary)) { delete draft.primaryId; delete draft.secondaryId; } else draft.primaryId = lookOf(args.primary, 'primary', 'complete');
      }
      if (args.secondary !== undefined) {
        if (isNone(args.secondary)) delete draft.secondaryId;
        else {
          draft.secondaryId = lookOf(args.secondary, 'secondary', 'complete');
          if (!draft.primaryId) throw new Error('A secondary look needs a primary. Pass primary as well.');
        }
      }
      if (args.secondaryShare !== undefined) {
        if (args.secondaryShare === null || args.secondaryShare === 0) delete draft.secondaryShare;
        else {
          const share = Number(args.secondaryShare);
          if (!Number.isFinite(share) || share < 10 || share > 50) throw new Error('secondaryShare must be 10 to 50 (the percent the secondary look takes), or 0 for a lighter touch.');
          if (!draft.secondaryId) throw new Error('secondaryShare needs a secondary look. Pass secondary as well.');
          draft.secondaryShare = share;
        }
      }
      if (args.layers !== undefined) {
        if (!Array.isArray(args.layers)) throw new Error('layers must be a list of ids or names.');
        draft.layerIds = args.layers.map((value) => lookOf(value, 'layer', 'layer'));
      }
      if (args.intensity !== undefined) {
        const strength = Number(args.intensity);
        if (!Number.isFinite(strength) || strength < 0 || strength > 100) throw new Error('intensity must be a number from 0 to 100.');
        draft.intensity = strength;
      }
      if (args.locked === true) draft.locked = true;
      const next = normalizeFilmLook(draft);
      pending.storyBible = { ...prev, filmLook: next };
      ctx.setStoryBible((latest) => ({ ...latest, filmLook: next }));
      settle();
      return { ok: true, filmLook: next, description: describeFilmLook(next), prompt: buildFilmLookPrompt(next), empty: isFilmLookEmpty(next), warnings: filmLookWarnings(next) };
    },

    project_upsert_research_sources: async (args: Record<string, unknown>) => {
      const inputs = Array.isArray(args.sources) ? args.sources.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object') : [];
      if (inputs.length === 0) throw new Error('Pass at least one source.');
      const prev = state().storyBible;
      const sources = [...(prev.researchSources || [])];
      const touched: string[] = [];
      for (const item of inputs) {
        const url = asString(item.url)?.trim();
        if (!url) continue;
        const index = sources.findIndex((entry) => entry.url === url);
        const patch = clean({ title: asString(item.title), tags: asStringArray(item.tags) });
        if (index >= 0) {
          sources[index] = { ...sources[index], ...patch };
        } else {
          sources.push({ id: `source-agent-${Date.now()}-${sources.length}`, url, title: patch.title || url, tags: patch.tags, addedAt: new Date().toISOString() });
        }
        touched.push(url);
      }
      pending.storyBible = { ...prev, researchSources: sources };
      ctx.setStoryBible((latest) => ({ ...latest, researchSources: sources }));
      settle();
      return { ok: true, sourceCount: sources.length, touched };
    },

    project_list_research_sources: async () => ({
      sources: (state().storyBible.researchSources || []).map((source) => clean({ url: source.url, title: source.title, tags: source.tags?.length ? source.tags : undefined })),
    }),

    project_upsert_extra_assets: async (args: Record<string, unknown>) => {
      const inputs = Array.isArray(args.assets) ? args.assets.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object') : [];
      if (inputs.length === 0) throw new Error('Pass at least one asset.');
      const EXTRA_ASSET_CATEGORIES: ExtraAsset['category'][] = ['poster', 'thumbnail', 'social_media', 'promo', 'custom'];
      const prev = state().storyBible;
      const assets = [...(prev.extraAssets?.assets || [])];
      const touched: string[] = [];
      for (const item of inputs) {
        const category = asString(item.category) as ExtraAsset['category'] | undefined;
        const name = asString(item.name)?.trim();
        if (!category || !EXTRA_ASSET_CATEGORIES.includes(category)) throw new Error(`category must be one of ${EXTRA_ASSET_CATEGORIES.join(', ')}.`);
        if (!name) continue;
        const index = assets.findIndex((entry) => entry.category === category && sameName(entry.name, name));
        const linkedShotNumbers = Array.isArray(item.linkedShotNumbers) ? item.linkedShotNumbers.filter((value): value is number => typeof value === 'number') : undefined;
        const patch = clean({ linkedConceptIds: asStringArray(item.linkedConceptIds), linkedShotNumbers, linkedScriptExcerpt: asString(item.linkedScriptExcerpt), aspectRatio: asString(item.aspectRatio) });
        if (index >= 0) {
          assets[index] = { ...assets[index], ...patch };
        } else {
          assets.push({ id: `asset-agent-${Date.now()}-${assets.length}`, category, name, imageUrl: null, createdAt: new Date().toISOString(), ...patch });
        }
        touched.push(name);
      }
      pending.storyBible = { ...prev, extraAssets: { assets } };
      ctx.setStoryBible((latest) => ({ ...latest, extraAssets: { assets } }));
      settle();
      return { ok: true, assetCount: assets.length, touched };
    },

    project_list_extra_assets: async () => ({
      assets: (state().storyBible.extraAssets?.assets || []).map((asset) => clean({
        category: asset.category, name: asset.name, imageUrl: describeMediaUrl(asset.imageUrl),
        linkedConceptIds: asset.linkedConceptIds?.length ? asset.linkedConceptIds : undefined,
        linkedShotNumbers: asset.linkedShotNumbers?.length ? asset.linkedShotNumbers : undefined,
        aspectRatio: asset.aspectRatio,
      })),
    }),

    project_import_package: async (args: Record<string, unknown>) => {
      const MAX_FILE_BYTES = 5 * 1024 * 1024;
      const files: PackageFile[] = [];
      const unread: string[] = [];
      const extrasPaths = new Set<string>();
      const baseName = (filePath: string) => filePath.split(/[\\/]/).pop() || filePath;
      for (const item of Array.isArray(args.files) ? args.files : []) {
        if (item && typeof item === 'object' && typeof (item as any).name === 'string' && typeof (item as any).text === 'string') files.push({ name: (item as any).name, text: (item as any).text });
      }
      const paths = [...(asStringArray(args.paths) || [])];
      const folderPath = asString(args.folderPath)?.trim();
      if (folderPath) {
        if (!ctx.listFolder) throw new Error('This editor cannot read folders from disk. Pass the file contents in files instead.');
        const entries = await ctx.listFolder(folderPath);
        const wanted = entries.filter((entry) => !entry.isDir && /\.(md|markdown|txt|fountain)$/i.test(entry.name)).sort((a, b) => a.name.localeCompare(b.name));
        // The Extras folder holds the YouTube metadata sheet and the finished extras of the Script Generator's builder; they keep the folder in their name.
        const extras = entries.find((entry) => entry.isDir && /^extras$/i.test(entry.name));
        if (extras) {
          const inner = await ctx.listFolder(extras.path).catch(() => []);
          const found = inner.filter((entry) => !entry.isDir && /\.(md|markdown|txt)$/i.test(entry.name));
          for (const entry of found) extrasPaths.add(entry.path);
          wanted.push(...found);
        }
        if (wanted.length === 0) throw new Error(`No .md, .markdown, .txt or .fountain files were found directly in ${folderPath}.`);
        for (const entry of wanted) {
          if (entry.size > MAX_FILE_BYTES) unread.push(`"${entry.name}" is larger than 5 MB and was skipped.`);
          else paths.push(entry.path);
        }
      }
      for (const filePath of paths) {
        if (!ctx.readTextFile) throw new Error('This editor cannot read files from disk. Pass the file contents in files instead.');
        try { files.push({ name: extrasPaths.has(filePath) ? `Extras/${baseName(filePath)}` : baseName(filePath), text: await ctx.readTextFile(filePath) }); }
        catch (error) { unread.push(`"${filePath}" could not be read: ${shortError(error, 160)}`); }
      }
      if (files.length === 0) throw new Error(unread.length ? unread.join(' ') : 'Pass folderPath, paths or files.');

      const { applyProjectPackage, parseProjectPackage, summarizeProjectPackage } = await import('./projectPackage.ts');
      const pkg = parseProjectPackage(files);
      const current = state();
      const before = { storyBible: current.storyBible, references: current.references, shotPrompts: current.shotPrompts, sceneWall: current.sceneWall };
      const summary = summarizeProjectPackage(pkg, before);
      const warnings = [...unread, ...pkg.warnings];
      const recognised = Object.keys(pkg.files).length > 0;
      const wallOn = isSceneWallOn(current.sceneWall);
      const wallNote = pkg.reels.length > 0 && !(wallOn && current.sceneWall?.scenes?.length)
        ? `${wallOn ? 'The Scene Wall is on but has no scenes yet; it fills once the script is applied.' : 'The Scene Wall is off.'} The ${pkg.reels.length} chapter${pkg.reels.length === 1 ? ' is' : 's are'} saved as reels either way${wallOn ? '.' : ', but nothing shows them until the wall is on: call project_set_scene_wall with enabled: true.'}`
        : undefined;
      if (args.apply !== true) {
        return clean({ applied: false, readAs: pkg.files, summary, warnings, sceneWall: wallNote, next: recognised ? 'Nothing was changed. Call again with apply: true to write this into the project.' : undefined });
      }
      if (!recognised) throw new Error(`Nothing was imported: ${warnings.join(' ') || 'no project files were recognised.'}`);
      const result = applyProjectPackage(before, pkg, { replaceShots: args.replaceShots === true });
      pending.storyBible = result.state.storyBible;
      pending.references = result.state.references;
      pending.shotPrompts = result.state.shotPrompts;
      pending.sceneWall = result.state.sceneWall;
      ctx.setStoryBible(() => result.state.storyBible);
      ctx.setReferences(() => result.state.references);
      ctx.setShotPrompts(() => result.state.shotPrompts);
      ctx.setSceneWall(() => result.state.sceneWall);
      settle();
      return clean({ applied: true, readAs: pkg.files, summary, report: result.report, warnings, sceneWall: wallNote });
    },

    project_upsert_reels: async (args: Record<string, unknown>) => {
      const inputs = Array.isArray(args.reels) ? args.reels.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object') : [];
      if (inputs.length === 0) throw new Error('Pass at least one reel.');
      const prev = state().sceneWall;
      const reels: SceneWallReel[] = [...(prev?.reels || [])];
      const REEL_COLORS = ['#a78bfa', '#f59e0b', '#34d399', '#f472b6', '#60a5fa'];
      const touched: string[] = [];
      for (const item of inputs) {
        const name = asString(item.name)?.trim();
        if (!name) continue;
        const index = reels.findIndex((entry) => sameName(entry.name, name));
        const start = asNumber(item.sceneStart);
        const end = asNumber(item.sceneEnd);
        if (index >= 0) {
          reels[index] = { ...reels[index], ...clean({ sceneRange: start !== undefined && end !== undefined ? { start, end } : undefined }) };
        } else {
          reels.push({ id: `reel-agent-${Date.now()}-${reels.length}`, name, index: reels.length, sceneRange: { start: start ?? 0, end: end ?? start ?? 0 }, color: REEL_COLORS[reels.length % REEL_COLORS.length] });
        }
        touched.push(name);
      }
      const next: SceneWallState = { ...(prev || { scenes: [] }), reels };
      pending.sceneWall = next;
      ctx.setSceneWall(() => next);
      settle();
      return { ok: true, reelCount: reels.length, touched };
    },

    project_set_scene_wall: async (args: Record<string, unknown>) => {
      if (typeof args.enabled !== 'boolean') throw new Error('Pass enabled: true or false.');
      if (!ctx.setSceneWallEnabled) throw new Error('This editor cannot switch the Scene Wall.');
      ctx.setSceneWallEnabled(args.enabled);
      // The switch is React state: wait until the editor shows it, and for the wall to be built.
      for (let attempt = 0; attempt < 30; attempt += 1) {
        await ctx.settle();
        if (attempt > 0 && isSceneWallOn(ctx.getState().sceneWall) === args.enabled) break;
      }

      delete pending.sceneWall;
      const wall = describeSceneWall(ctx.getState().sceneWall);
      if (wall.enabled !== args.enabled) throw new Error('The editor did not switch the Scene Wall in time.');
      return clean({
        ok: true, ...wall,
        note: wall.enabled && wall.scenes === 0 ? 'The wall is on but has no scenes: the script has no scene headings to build it from yet.' : undefined,
      });
    },

    project_list_reels: async () => ({
      reels: (state().sceneWall?.reels || []).map((reel) => ({ name: reel.name, sceneRange: reel.sceneRange })),
    }),

    project_list_references: async (args: Record<string, unknown>) => {
      const type = asString(args.type);
      return { references: state().references.filter((ref) => !type || ref.type === type).map((ref) => summarizeReference(ref, true)) };
    },

    project_upsert_reference: async (args: Record<string, unknown>) => {
      const result = upsertReference(state().references, args, makeId);
      pending.references = result.references;
      const fixedId = result.reference.id;
      ctx.setReferences((latest) => upsertReference(latest, { ...args, id: fixedId }, () => fixedId).references);
      let removedFromShots: number[] | undefined;
      if (result.reference.type === 'character' && result.reference.voiceOnly) {
        const before = state().shotPrompts;
        const cleaned = dropContextOfReference(before, result.reference);
        if (cleaned !== before) {
          removedFromShots = cleaned.filter((shot, index) => shot !== before[index]).map((shot) => shot.shot);
          pending.shotPrompts = cleaned;
          ctx.setShotPrompts((latest) => dropContextOfReference(latest, result.reference));
        }
      }
      settle();
      return clean({ ok: true, created: result.created, reference: summarizeReference(result.reference, true), removedFromShotContext: removedFromShots });
    },

    project_delete_reference: async (args: Record<string, unknown>) => {
      const refs = state().references;
      const target = findReference(refs, { id: asString(args.id), name: asString(args.name) });
      if (!target) throw new Error('No reference with that id or name.');
      await keepRestorePoint(state().projectPath, 'agent-delete-reference');
      const next = refs.filter((ref) => ref.id !== target.id);
      pending.references = next;
      ctx.setReferences((latest) => latest.filter((ref) => ref.id !== target.id));
      settle();
      return { ok: true, deleted: { id: target.id, name: target.name } };
    },

    project_cinematic_vocabulary: async (args: Record<string, unknown>) => {
      const kind = asString(args.kind);
      const query = (asString(args.query) || '').toLowerCase();
      if (!kind) return { kinds: knowledgeSummary(), hint: 'Pass kind to list the entries of one kind.' };
      if (!(KNOWLEDGE_KINDS as string[]).includes(kind)) throw new Error(`kind must be one of ${KNOWLEDGE_KINDS.join(', ')}.`);
      const entries = listKnowledge(kind as KnowledgeKind)
        .filter((entry) => !query || [entry.id, entry.label, ...entry.aliases].some((text) => text.toLowerCase().includes(query)))
        .map((entry) => clean({ id: entry.id, label: entry.label, aliases: entry.aliases.length ? entry.aliases : undefined, adds: entry.prompt }));
      return { kind, count: entries.length, entries };
    },

    project_check_shot_knowledge: async (args: Record<string, unknown>) => {
      const number = asNumber(args.shot);
      let selection: KnowledgeSelection;
      if (number !== undefined) {
        const found = state().shotPrompts.find((entry) => entry.shot === number);
        if (!found) throw new Error(`No shot ${number}.`);
        selection = { shotType: found.shotTypePresetId, lighting: found.lightingPresetId, lens: found.lensPresetId, movement: found.cameraMovementPreset, composition: found.compositionPresetId, weather: found.weatherPresetId, eyeline: found.eyelinePresetId, screenSide: found.screenSideId };
      } else {
        selection = { shotType: asString(args.shotType), lighting: asString(args.lighting), lens: asString(args.lens), movement: asString(args.movement), composition: asString(args.composition), weather: asString(args.weather), eyeline: asString(args.eyeline), screenSide: asString(args.screenSide) };
      }
      const conflicts = knowledgeConflicts(selection);
      return { checked: clean({ ...selection }), conflicts, ok: conflicts.length === 0 };
    },

    project_stale_shots: async () => {
      const stale = staleShots(state().shotPrompts);
      return { count: stale.length, total: state().shotPrompts.length, shots: stale };
    },

    project_list_shots: async (args: Record<string, unknown>) => {
      const from = asNumber(args.from) ?? -Infinity;
      const to = asNumber(args.to) ?? Infinity;
      return { shots: state().shotPrompts.filter((shot) => shot.shot >= from && shot.shot <= to).map((shot) => summarizeShot(shot, true)) };
    },

    project_upsert_shots: async (args: Record<string, unknown>) => {
      const inputs = Array.isArray(args.shots) ? args.shots.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object') : [];
      if (inputs.length === 0) throw new Error('Pass at least one shot.');
      const result = upsertShots(state().shotPrompts, inputs, args.replace === true);
      pending.shotPrompts = result.shots;
      ctx.setShotPrompts((latest) => upsertShots(latest, inputs, args.replace === true).shots);
      settle();
      return clean({ ok: true, shotCount: result.shots.length, touched: result.touched, warnings: result.warnings.length ? result.warnings : undefined });
    },

    project_list_presets: async () => {
      const options = (list: Array<{ id: string; label: string }>) => list.map(({ id, label }) => ({ id, label }));
      return {
        cameraPresetId: options(CAMERA_PRESET_OPTIONS),
        lensPresetId: options(LENS_PRESET_OPTIONS),
        cameraMovementPreset: options(CAMERA_MOVEMENT_PRESETS),
        shotTypePresetId: options(SHOT_TYPE_PRESET_OPTIONS),
        lightingPresetId: options(LIGHTING_PRESET_OPTIONS),
        note: 'For camera, lens and camera movement the id or the label is accepted and the id is stored. Shot type and lighting take the id.',
      };
    },

    project_list_looks: async (args: Record<string, unknown>) => {
      const query = asString(args.query)?.trim() ?? '';
      const group = asString(args.group)?.trim() ?? '';
      const cap = Math.max(1, Math.min(200, Math.round(asNumber(args.limit) ?? 40) || 40));
      const needle = query.toLowerCase();
      const builtIn = (ctx.builtInLooks ? await ctx.builtInLooks() : []).filter((look) => (!group || (look.group ?? '').toLowerCase() === group.toLowerCase()) && (!needle || `${look.id} ${look.label} ${look.group ?? ''}`.toLowerCase().includes(needle)));
      const library = ctx.libraryLooks ? await ctx.libraryLooks() : { styles: [], variations: [] };
      const listing = listLibraryLooks(library, { query, group, style: asString(args.style), limit: cap });
      return {
        builtIn: builtIn.slice(0, cap).map((look) => clean({ id: look.id, name: look.label, group: look.group })),
        builtInTotal: builtIn.length,
        scriptGenerator: listing.scriptGenerator,
        scriptGeneratorTotal: listing.scriptGeneratorTotal,
        ...(listing.variationsOf ? { variationsOf: listing.variationsOf } : {}),
        note: 'Put the ids in lookStyleIds of project_update_world (up to 4). A built-in id is used as it is; a Script Generator style or variation is copied into the project as a custom look the first time it is chosen. When a total is bigger than its list, narrow it with query or group.',
      };
    },

    project_delete_shots: async (args: Record<string, unknown>) => {
      const numbers = new Set((Array.isArray(args.shots) ? args.shots : []).filter((value): value is number => typeof value === 'number'));
      if (numbers.size === 0) throw new Error('Pass shot numbers.');
      await keepRestorePoint(state().projectPath, 'agent-delete-shots');
      const next = state().shotPrompts.filter((shot) => !numbers.has(shot.shot));
      pending.shotPrompts = next;
      ctx.setShotPrompts((latest) => latest.filter((shot) => !numbers.has(shot.shot)));
      settle();
      return { ok: true, shotCount: next.length };
    },

    project_view_image: async (args: Record<string, unknown>): Promise<McpContentResult> => {
      const s = state();
      let url: string | null | undefined;
      let label = '';
      const shotNumber = asNumber(args.shot);
      if (shotNumber !== undefined) {
        const shot = s.shotPrompts.find((entry) => entry.shot === shotNumber);
        if (!shot) throw new Error(`No shot ${shotNumber}.`);
        url = shot.imageUrl;
        label = `Shot ${shotNumber}`;
      } else {
        const ref = findReference(s.references, { id: asString(args.referenceId), name: asString(args.referenceName) });
        if (!ref) throw new Error('Pass a shot number or a reference id/name.');
        url = ref.imageUrl;
        label = `${ref.type} ${ref.name}`;
      }
      if (!url) throw new Error(`${label} has no image yet.`);
      const image = await ctx.loadImage(url, 1024);
      return { __mcpContent: [{ type: 'text', text: label }, { type: 'image', data: image.base64, mimeType: image.mimeType }] };
    },

    project_check_film_look_drift: async (args: Record<string, unknown>) => {
      if (!ctx.measureFrame) throw new Error('Measuring pictures is not available in this editor.');
      const wanted = Array.isArray(args.shots) ? shotNumbers(args.shots) : undefined;
      const shots = state().shotPrompts.filter((entry) => entry.imageUrl && (!wanted || wanted.includes(entry.shot)));
      const frames: Array<{ shot: number; stats: FrameStats }> = [];
      const unreadable: number[] = [];
      for (const entry of shots) {
        try { frames.push({ shot: entry.shot, stats: await ctx.measureFrame(entry.imageUrl as string) }); } catch { unreadable.push(entry.shot); }
      }
      const report = findLookDrift(frames);
      const round = (value: number) => Math.round(value * 100) / 100;
      return {
        ok: true,
        summary: describeDriftReport(report),
        checked: report.checked,
        enough: report.enough,
        findings: report.findings,
        unreadable,
        filmLook: describeFilmLook(state().storyBible.filmLook),
        stats: frames.map((frame) => ({ shot: frame.shot, warmth: round(frame.stats.warmth), saturation: round(frame.stats.saturation), luma: round(frame.stats.luma), contrast: round(frame.stats.contrast), corners: round(frame.stats.corners) })),
      };
    },

    project_open_phase: async (args: Record<string, unknown>) => {
      const phase = asString(args.phase) as ProjectAgentPhase | undefined;
      if (!phase || !PROJECT_AGENT_PHASES.includes(phase)) throw new Error(`phase must be one of ${PROJECT_AGENT_PHASES.join(', ')}.`);
      await ctx.openPhase(phase);
      return { ok: true, phase };
    },

    project_save: async (args: Record<string, unknown>) => {
      const s = state();
      const folder = asString(args.folderPath);
      if (!s.projectPath && !folder) throw new Error('This project has no folder yet: pass folderPath (and a name).');
      if (s.projectPath && folder && folder.replace(/\/+$/, '') !== s.projectPath.replace(/\/+$/, '')) {
        throw new Error(`The open project is already saved at ${s.projectPath}. Use project_save_as to copy it to ${folder}, or project_new to start a separate project.`);
      }
      await ctx.settle();
      const result = await ctx.saveProject(s.projectPath ? undefined : folder, asString(args.name));
      return { ok: true, ...result };
    },

    project_save_as: async (args: Record<string, unknown>) => {
      const folder = asString(args.folderPath);
      if (!folder) throw new Error('Pass folderPath.');
      await ctx.settle();
      const result = await ctx.saveProjectAs(folder, asString(args.name));
      return { ok: true, ...result, note: 'You are now working in the new folder.' };
    },

    project_open: async (args: Record<string, unknown>) => {
      const folder = asString(args.folderPath);
      if (!folder) throw new Error('Pass folderPath.');
      await ctx.settle();
      await ctx.openProject(folder);
      pending = {};
      const s = ctx.getState();
      return { ok: true, project: s.projectName || s.storyBible.title || folder, path: s.projectPath, shots: s.shotPrompts.length, references: s.references.length };
    },

    project_new: async (args: Record<string, unknown>) => {
      const before = state();
      await ctx.newProject();
      pending = {};
      const name = asString(args.name);
      // A project with no folder never autosaves, so a crash before the user picks one
      // loses everything; give it a real folder immediately instead of leaving it unsaved.
      const folder = asString(args.folderPath) || await buildDefaultProjectFolderPath(name);
      const saved = await ctx.saveProject(folder, name);
      return { ok: true, closed: before.projectPath || before.projectName || null, saved };
    },

    project_list_outfit_models: async () => {
      const models = (await ctx.automation('concept')).getOutfitModels();
      return { selected: models.current, resolvesTo: models.resolved, options: models.options };
    },

    project_set_outfit_model: async (args: Record<string, unknown>) => {
      const model = asString(args.model);
      if (!model) throw new Error('Pass model.');
      (await ctx.automation('concept')).setOutfitModel(model);
      for (let attempt = 0; attempt < 30; attempt += 1) {
        await ctx.settle();
        const current = (await ctx.automation('concept')).getOutfitModels();
        if (current.current === model) return { ok: true, selected: current.current, resolvesTo: current.resolved };
      }
      throw new Error('The editor did not switch the outfit model in time.');
    },

    project_upsert_outfits: async (args: Record<string, unknown>) => {
      const refs = state().references;
      const character = findReference(refs, { id: asString(args.referenceId), name: asString(args.referenceName), type: 'character' });
      if (!character) throw new Error('No character with that id or name.');
      const inputs = Array.isArray(args.outfits) ? args.outfits.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object') : [];
      if (inputs.length === 0) throw new Error('Pass outfits.');
      const ids = inputs.map(() => `outfit-agent-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`);
      const idSource = () => { let index = 0; return () => ids[index++] || `outfit-agent-${Date.now()}`; };
      const result = upsertOutfits(character, inputs, idSource(), args.replace === true);
      const next = refs.map((ref) => (ref.id === character.id ? { ...ref, outfits: result.outfits } : ref));
      pending.references = next;
      ctx.setReferences((latest) => latest.map((ref) => (ref.id === character.id ? { ...ref, outfits: upsertOutfits(ref, inputs, idSource(), args.replace === true).outfits } : ref)));
      settle();
      return { ok: true, character: character.name, outfits: result.outfits.map((outfit) => ({ id: outfit.id, name: outfit.name, hasImage: Boolean(outfit.imageUrl) })) };
    },

    project_generate_outfits: async (args: Record<string, unknown>) => {
      const model = asString(args.model);
      if (model) {
        (await ctx.automation('concept')).setOutfitModel(model);
        for (let attempt = 0; attempt < 30 && (await ctx.automation('concept')).getOutfitModels().current !== model; attempt += 1) await ctx.settle();
      }
      await ctx.settle();
      const character = findReference(ctx.getState().references, { id: asString(args.referenceId), name: asString(args.referenceName), type: 'character' });
      if (!character) throw new Error('No character with that id or name.');
      if (!character.imageUrl) throw new Error(`${character.name} has no base reference image yet (project_generate_reference_image).`);
      const names = asStringArray(args.outfits);
      const targets = (character.outfits || []).filter((outfit) => (names?.length ? names.some((name) => sameName(name, outfit.name)) : args.all === true || !outfit.imageUrl));
      if (targets.length === 0) throw new Error('No outfits to render (add them with project_upsert_outfits, or pass all: true).');
      const results = [];
      for (const outfit of targets) {
        try {
          const { detail } = await (await ctx.automation('concept')).renderOutfit({ characterId: character.id, outfitId: outfit.id });
          await ctx.settle();
          const after = findReference(ctx.getState().references, { id: character.id })?.outfits?.find((item) => item.id === outfit.id);
          results.push({ outfit: outfit.name, ok: true, detail, imageUrl: describeMediaUrl(after?.imageUrl) });
        } catch (error) {
          results.push({ outfit: outfit.name, ok: false, error: shortError(error) });
        }
      }
      return { character: character.name, results };
    },

    project_plan_outfits: async (args: Record<string, unknown>) => {
      const character = findReference(state().references, { id: asString(args.referenceId), name: asString(args.referenceName), type: 'character' });
      if (!character) throw new Error('No character with that id or name.');
      const { detail } = await (await ctx.automation('concept')).planOutfits({ characterId: character.id, count: asNumber(args.count) });
      await ctx.settle();
      const after = findReference(ctx.getState().references, { id: character.id });
      return { ok: true, detail, outfits: (after?.outfits || []).map((outfit) => ({ name: outfit.name, imageUrl: describeMediaUrl(outfit.imageUrl) })) };
    },

    project_director_guide: async () => {
      const s = state();
      const format = s.storyBible.productionFormat || 'feature';
      const names = (type: ReferenceItem['type'][]) => s.references.filter((ref) => type.includes(ref.type)).map((ref) => ref.name);
      return {
        format,
        workflow: [
          'project_director_scenes → pick a scene → project_director_scenes {sceneNumber} for its text.',
          'Write its shots and call project_director_write_scene; read the review and fix issues.',
          'Repeat scene by scene, then project_director_review for the whole storyboard.',
          'Render frames with project_generate_shot_images when the user wants them.',
        ],
        rules: [DIRECTOR_COUNT_RULE, DIRECTOR_COVERAGE_RULE, DIRECTOR_NAMES_RULE, DIRECTOR_PROMPT_RULE, DIRECTOR_TEXT_RULE, DIRECTOR_MOVE_RULE, DIRECTOR_CAMERA_RULES],
        formatRules: directorRulesFor(DIRECTOR_FORMAT_RULES, format, s.storyBible.commercialSubject),
        productionGuidelines: s.storyBible.productionGuidelines || undefined,
        presets: { shotType: DIRECTOR_SHOT_TYPES, lighting: DIRECTOR_LIGHTING, cameraMovement: DIRECTOR_CAMERA_MOVES },
        cast: names(['character']),
        locations: names(['environment']),
        props: names(['prop', 'product']),
      };
    },

    project_director_scenes: async (args: Record<string, unknown>) => {
      const s = state();
      if (!s.storyBible.script?.trim()) throw new Error('The project has no script yet (project_update_story).');
      const scenes = summarizeDirectorScenes(s.storyBible.script, s.references, s.shotPrompts, s.storyBible.productionFormat);
      const sceneNumber = asNumber(args.sceneNumber);
      if (sceneNumber === undefined) return { sceneCount: scenes.length, scenes };
      const scene = splitScriptIntoScenes(s.storyBible.script).find((entry) => entry.sceneNumber === sceneNumber);
      if (!scene) throw new Error(`No scene ${sceneNumber}; the script has ${scenes.length}.`);
      return { ...scenes.find((entry) => entry.sceneNumber === sceneNumber), text: scene.text };
    },

    project_director_write_scene: async (args: Record<string, unknown>) => {
      const s = state();
      const sceneNumber = asNumber(args.sceneNumber);
      const scene = splitScriptIntoScenes(s.storyBible.script || '').find((entry) => entry.sceneNumber === sceneNumber);
      if (!scene) throw new Error('Unknown sceneNumber; see project_director_scenes.');
      const inputs = Array.isArray(args.shots) ? args.shots.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object') : [];
      if (inputs.length === 0) throw new Error('Pass the scene\'s shots.');
      const replaced = shotsReplacedByMerge(s.shotPrompts, [scene.sceneNumber]);
      const withMedia = replaced.filter((shot) => shot.imageUrl || shot.videoUrl);
      if (withMedia.length && args.replaceFrames !== true) {
        throw new Error(`Scene ${scene.sceneNumber} has ${withMedia.length} shot(s) with frames or videos. Ask the user, then pass replaceFrames: true to replace them.`);
      }
      const { shots, warnings } = buildSceneShots(scene, inputs, s.references);
      // The camera rules the data can show (data/cameraRules.ts), as warnings before the shots are applied: they never block (audit B-009).
      const ruleFindings = planFindings(shots.map(ruleShotOf));
      warnings.push(...ruleFindings.map(findingLine));
      const merged = mergeShotsIntoScenes(s.shotPrompts, shots, [scene.sceneNumber]);
      pending.shotPrompts = merged;
      ctx.setShotPrompts((latest) => mergeShotsIntoScenes(latest, shots, [scene.sceneNumber]));
      settle();
      const review = reviewScene(scene, merged.filter((shot) => shot.sceneNumber === scene.sceneNumber), s.references, s.storyBible.productionFormat);
      return { ok: true, sceneNumber: scene.sceneNumber, slugline: scene.slugline, shotCount: shots.length, replacedShots: replaced.length, totalShots: merged.length, warnings, ruleFindings: ruleFindings.map(({ code, shot, text }) => ({ ruleId: code, shot, text })), review };
    },

    project_director_review: async (args: Record<string, unknown>) => {
      const s = state();
      if (!s.storyBible.script?.trim()) throw new Error('The project has no script yet.');
      const result = reviewStoryboard(s.storyBible.script, s.shotPrompts, s.references, s.storyBible.productionFormat);
      const sceneNumber = asNumber(args.sceneNumber);
      const scenes = sceneNumber === undefined ? result.scenes : result.scenes.filter((scene) => scene.sceneNumber === sceneNumber);
      return {
        format: s.storyBible.productionFormat || 'feature',
        scenesOk: scenes.filter((scene) => scene.ok).length,
        scenesWithIssues: scenes.filter((scene) => !scene.ok).length,
        scenes,
        orphanShots: result.orphanShots.length ? result.orphanShots : undefined,
      };
    },

    project_continuity_check: async (args: Record<string, unknown>) => {
      const s = state();
      const all = findContinuityDefects(s.shotPrompts, s.references);
      const marked = getContinuityOverrides();
      const defects = args.includeIntended === true ? all : withoutOverrides(all, marked);
      return {
        shots: s.shotPrompts.length,
        defects: defects.length,
        intendedLeftOut: all.length - defects.length,
        byConfidence: { high: defects.filter((d) => d.confidence === 'high').length, medium: defects.filter((d) => d.confidence === 'medium').length, low: defects.filter((d) => d.confidence === 'low').length },
        list: defects,
      };
    },

    project_video_prompt_guide: async (args: Record<string, unknown>) => {
      const wanted = Array.isArray(args.shots) ? (args.shots as unknown[]).map(Number).filter(Number.isFinite).slice(0, 12) : [];
      const s = state();
      const sceneOf = (shot: ShotPrompt) => s.shotPrompts.filter((entry) => entry.sceneNumber === shot.sceneNumber).sort((a, b) => (a.sceneShotNumber ?? a.shot) - (b.sceneShotNumber ?? b.shot));
      const shots = wanted.length ? wanted.map((number) => {
        const shot = s.shotPrompts.find((entry) => entry.shot === number);
        if (!shot) return { shot: number, error: 'No such shot.' };
        const scene = sceneOf(shot);
        const index = scene.findIndex((entry) => entry.shot === shot.shot);
        const characters = (shot.characters || []).map((name) => {
          const ref = s.references.find((r) => r.type === 'character' && r.name.trim().toLowerCase() === name.trim().toLowerCase());
          return { name, look: ref?.description || undefined, personality: ref?.personalityNotes, goals: ref?.characterGoals, gestures: ref?.gestureNotes, voice: ref?.voiceNotes, speechStyle: ref?.speechStyle };
        });
        const request = buildShotVideoPromptRequest({
          shotNumber: shot.shot, description: shot.description || shot.prompt, characters, environment: shot.environment || undefined,
          dialogue: shot.voiceoverText ? [{ line: shot.voiceoverText }] : undefined, cameraMovement: shot.cameraMovementPreset && shot.cameraMovementPreset !== 'none' ? shot.cameraMovementPreset : undefined,
          sceneShots: scene.map((entry) => `${entry.shotLabel || entry.shot}: ${entry.description || entry.prompt}`),
          previousShot: index > 0 ? scene[index - 1].description : undefined, nextShot: index >= 0 && index < scene.length - 1 ? scene[index + 1].description : undefined,
        });
        return { shot: shot.shot, request };
      }) : undefined;
      return { guide: SHOT_VIDEO_PROMPT_GUIDE, shots };
    },

    project_set_video_prompts: async (args: Record<string, unknown>) => {
      const entries = Array.isArray(args.prompts) ? (args.prompts as Array<Record<string, unknown>>) : [];
      if (!entries.length) throw new Error('Pass prompts: [{ shot, motionPrompt }].');
      const known = new Set(state().shotPrompts.map((shot) => shot.shot));
      const inputs = entries
        .filter((entry) => known.has(Number(entry.shot)) && typeof entry.motionPrompt === 'string' && String(entry.motionPrompt).trim())
        .map((entry) => clean({ shot: Number(entry.shot), motionPrompt: String(entry.motionPrompt).trim(), voiceoverText: asString(entry.voiceoverText) }));
      if (!inputs.length) throw new Error('None of those shot numbers exist (see project_list_shots).');
      const { shots } = upsertShots(state().shotPrompts, inputs);
      ctx.setShotPrompts(() => shots);
      return {
        ok: true,
        saved: inputs.map((input) => {
          const shot = shots.find((entry) => entry.shot === input.shot)!;
          const issues = lintShotVideoPrompt(String(input.motionPrompt), {
            hasDialogue: Boolean(shot.voiceoverText?.trim()), characters: shot.characters?.length,
            isFight: /\b(fight|punch|kick|strike|brawl|duel)\b/i.test(`${shot.description} ${shot.prompt}`),
          });
          return { shot: shot.shot, structured: isStructuredShotPrompt(String(input.motionPrompt)), issues: issues.length ? issues : undefined };
        }),
        skipped: entries.filter((entry) => !known.has(Number(entry.shot))).map((entry) => entry.shot),
      };
    },

    project_list_models: async () => {
      const models = (await ctx.automation()).getModels();
      return {
        image: { selected: models.image.current, options: models.image.options },
        video: { selected: models.video.current, options: models.video.options },
        aspectRatio: models.aspectRatio ? { selected: models.aspectRatio.current, options: models.aspectRatio.options } : undefined,
      };
    },

    project_set_models: async (args: Record<string, unknown>) => {
      const imageModel = asString(args.imageModel);
      const videoModel = asString(args.videoModel);
      const aspectRatio = asString(args.aspectRatio);
      if (!imageModel && !videoModel && !aspectRatio) throw new Error('Pass imageModel, videoModel and/or aspectRatio.');
      await switchModels({ imageModel, videoModel, aspectRatio });
      const current = (await ctx.automation()).getModels();
      return { ok: true, imageModel: current.image.current, videoModel: current.video.current, aspectRatio: current.aspectRatio?.current };
    },

    project_generate_shot_images: async (args: Record<string, unknown>) => {
      const shots = shotNumbers(args.shots);
      if (asString(args.model)) await switchModels({ imageModel: asString(args.model) });
      // Named once up front so every result says which model rendered or was tried, including a
      // failed one (APP-966: a silent default model meant a failure gave no clue which to fix).
      const { image: imageModelInfo } = (await ctx.automation()).getModels();
      const imageModelLabel = imageModelInfo.options.find((option) => option.id === imageModelInfo.current)?.label || imageModelInfo.current;
      if (typeof args.autoRefine === 'boolean') {
        (await ctx.automation('storyboard')).setStoryboardOptions({ autoRefine: args.autoRefine });
        for (let attempt = 0; attempt < 30 && (await ctx.automation('storyboard')).getStoryboardOptions().autoRefine !== args.autoRefine; attempt += 1) await ctx.settle();
      }
      const results = [];
      // "Most items per batch": one request is one batch; a caller that sends a step in parts says what it already sent.
      let submitted = Math.max(0, Math.floor(Number(args.__runItems) || 0));
      for (const shot of shots) {
        if (typeof args.__isCancelled === 'function' && args.__isCancelled()) break;
        const before = state().shotPrompts.find((entry) => entry.shot === shot);
        if (!before) { results.push({ shot, ok: false, error: `No shot ${shot}.` }); continue; }
        const limit = checkSpend({ runItems: submitted });
        if (!limit.ok) { results.push({ shot, ok: false, error: limit.reason }); continue; }
        submitted += 1;
        const originProjectPath = ctx.getState().projectPath;
        const originShotId = before.shotId;
        try {
          const bindings = await ctx.automation('storyboard');
          const { detail } = await withTimeout(
            bindings.generateShotImage({ shot }),
            SHOT_IMAGE_TIMEOUT_MS,
            `Timed out after ${SHOT_IMAGE_TIMEOUT_MS / 60000} minutes waiting for the image provider on shot ${shot}. It may still finish in the background; check the shot or retry it on its own.`,
          );
          // If the user switched projects mid-generation, the frame was saved into its origin project (APP-1316).
          if (ctx.getState().projectPath !== originProjectPath) {
            results.push({ shot, ok: true, savedInOriginProject: true, model: imageModelLabel, detail, note: 'The open project was switched while this frame was being made, so it was saved in its original project. Do not regenerate it just because it is not on screen.' });
            continue;
          }
          const findCurrentShot = () => {
            const list = ctx.getState().shotPrompts;
            return (originShotId ? list.find((entry) => entry.shotId === originShotId) : undefined) || list.find((entry) => entry.shot === shot);
          };
          const newFrame = await waitForNewFrame(() => findCurrentShot()?.imageUrl, before.imageUrl, ctx.settle);
          const after = findCurrentShot();
          const changed = Boolean(newFrame);
          results.push(changed
            ? { shot, ok: true, model: imageModelLabel, detail, imageUrl: describeMediaUrl(after?.imageUrl) }
            : { shot, ok: false, model: imageModelLabel, error: 'No new frame was produced (check the shot prompt and the selected model).' });
        } catch (error) {
          results.push({ shot, ok: false, model: imageModelLabel, error: shortError(error) });
        }
      }
      return { results, submitted, model: imageModelLabel, hint: 'Use project_view_image to look at a frame.' };
    },

    project_review_continuity: async (args: Record<string, unknown>) => {
      const shots = shotNumbers(args.shots);
      const reviews = await (await ctx.automation('storyboard')).reviewContinuity({ shots });
      return {
        reviews: reviews.map(({ shot, review, error }) => (!review ? { shot, error: shortError(error) } : clean({
          shot,
          score: review.score,
          status: review.status,
          comparedWith: review.comparedShot,
          summary: review.summary,
          issues: review.issues.map((issue) => `[${issue.severity}] ${issue.category || 'continuity'}: ${issue.message}`),
          promptFix: review.promptFix,
          reverseAngle: review.reverseAngle,
        }))),
        hint: 'Apply promptFix with project_upsert_shots, set cameraYaw (and project_generate_reference_angle if the location has no such view), then re-render with project_generate_shot_images.',
      };
    },

    project_review_videos: async (args: Record<string, unknown>) => {
      const shots = shotNumbers(args.shots);
      const isCancelled = typeof args.__isCancelled === 'function' ? args.__isCancelled as () => boolean : undefined;
      const results = await (await ctx.automation('filming')).reviewVideos({ shots, compareVersions: args.compareVersions === true, selectBest: args.selectBest === true, force: args.force === true, isCancelled });
      return {
        reviews: results.map(({ shot, error, takes = [], reviews = [], comparison, selectedVideoUrl }) => {
          if (error && !reviews.length) return { shot, error: shortError(error) };
          const version = (url?: string) => (url ? takes.indexOf(url) + 1 || undefined : undefined);
          return clean({
            shot,
            error: error ? shortError(error) : undefined,
            selectedTake: version(selectedVideoUrl),
            takes: reviews.map((review) => clean({
              take: version(review.videoUrl),
              score: review.score,
              verdict: review.verdict,
              scores: clean(review.scores),
              frozenBackground: review.frozenBackground || undefined,
              summary: review.summary,
              issues: formatVideoReviewIssues(review),
              dialogueHeard: review.dialogueHeard,
              promptFix: review.promptFix,
            })),
            best: comparison ? clean({ take: version(comparison.bestVideoUrl), reason: comparison.reason, decidedBy: comparison.decidedBy, ranking: comparison.ranking.map((entry) => `v${version(entry.videoUrl)}: ${entry.reason}`) }) : undefined,
          });
        }),
        hint: 'Takes are 1-based video versions. Apply a promptFix to the shot\'s motionPrompt with project_upsert_shots and re-film with project_generate_shot_videos; selectBest: true picks the best take in the editor.',
      };
    },

    project_generate_reference_angle: async (args: Record<string, unknown>) => {
      const ref = findReference(state().references, { id: asString(args.referenceId), name: asString(args.referenceName) });
      if (!ref) throw new Error('No reference with that id or name.');
      const yaw = asNumber(args.yaw);
      if (yaw === undefined) throw new Error('Pass yaw.');
      const { url } = await (await ctx.automation('concept')).generateReferenceAngle({ referenceId: ref.id, yaw: Math.max(-180, Math.min(180, yaw)), note: asString(args.note) });
      return { ok: true, reference: ref.name, yaw, imageUrl: describeMediaUrl(url) };
    },

    project_generate_character_sheet: async (args: Record<string, unknown>) => {
      const ref = findReference(state().references, { id: asString(args.referenceId), name: asString(args.referenceName), type: 'character' });
      if (!ref) throw new Error('No character with that id or name.');
      const { url } = await (await ctx.automation('concept')).generateCharacterSheet({ referenceId: ref.id, model: asString(args.model) });
      return { ok: true, reference: ref.name, sheetUrl: describeMediaUrl(url), note: 'Storyboard frames now use this sheet for the character.' };
    },

    project_creature_workshop: async (args: Record<string, unknown>) => {
      const ref = findReference(state().references, { id: asString(args.referenceId), name: asString(args.referenceName), type: 'character' });
      if (!ref) throw new Error('No character with that id or name.');
      let creature: CreatureWorkshop = { ...(ref.creature || {}) };
      for (const key of ['concept', 'shapeDetails', 'faceSource', 'bodyCovering', 'extraParts'] as const) {
        const value = asString(args[key]);
        if (value !== undefined) creature[key] = value;
      }
      if (args.photoStyle === 'makeup-test' || args.photoStyle === 'phone-flash') creature.photoStyle = args.photoStyle;
      if (Array.isArray(args.materials)) {
        creature.materials = (args.materials as Array<Record<string, unknown>>).map((item, index) => {
          const part = asString(item.part) || '';
          const material = asString(item.material) || '';
          const previous = creature.materials?.find((m) => m.part === part && m.material === material);
          return previous || { id: `mat-${Date.now().toString(36)}-${index}`, part, material };
        });
      }
      const save = () => ctx.setReferences((prev) => prev.map((entry) => (entry.id === ref.id ? { ...entry, creature: { ...creature } } : entry)));
      save();
      const steps = Array.isArray(args.steps) && args.steps.length ? (args.steps as string[]) : ['claySheet', 'face', 'materials', 'combine'];
      const automation = await ctx.automation('concept');
      const done: string[] = [];
      for (const step of steps) {
        if (step === 'materials') {
          for (const material of creature.materials || []) {
            const updates = await automation.runCreatureStep({ referenceId: ref.id, creature, step: 'material', materialId: material.id });
            creature = { ...creature, ...updates };
            save();
          }
          done.push(`materials (${(creature.materials || []).length})`);
          continue;
        }
        if (!['clay', 'claySheet', 'face', 'combine'].includes(step)) continue;
        const updates = await automation.runCreatureStep({ referenceId: ref.id, creature, step: step as 'clay' | 'claySheet' | 'face' | 'combine' });
        creature = { ...creature, ...updates };
        save();
        done.push(step);
      }
      const useAs = args.useAs === 'main' || args.useAs === 'none' || args.useAs === 'sheet' ? args.useAs : creature.claySheetUrl ? 'sheet' : 'main';
      if (creature.finalUrl && useAs !== 'none') {
        const finalUrl = creature.finalUrl;
        ctx.setReferences((prev) => prev.map((entry) => (entry.id !== ref.id ? entry : useAs === 'sheet'
          ? { ...entry, characterSheetUrl: finalUrl, characterSheetVersions: [...(entry.characterSheetVersions || []), finalUrl] }
          : { ...entry, imageUrl: finalUrl, imageVersions: [...(entry.imageVersions || []).filter((v) => v !== finalUrl), finalUrl], selectedVersionIndex: undefined })));
      }
      const shown = (url?: string) => (url ? describeMediaUrl(url) : undefined);
      return {
        ok: true,
        reference: ref.name,
        steps: done,
        clay: shown(creature.claySheetUrl || creature.clayUrl),
        face: shown(creature.faceUrl),
        materials: (creature.materials || []).map((m) => ({ part: m.part, material: m.material, url: shown(m.url) })),
        result: shown(creature.finalUrl),
        usedAs: creature.finalUrl ? useAs : undefined,
      };
    },

    project_renumber_shots: async () => {
      const current = state().shotPrompts;
      const busy = current.filter((shot) => shot.isGenerating || shot.isFilming || shot.isAngleGenerating);
      if (busy.length) throw new Error(`Shots ${busy.map((shot) => shot.shot).join(', ')} are still rendering; renumber when they are done.`);
      const sceneKey = (shot: ShotPrompt) => (Number.isFinite(shot.sceneNumber) ? Number(shot.sceneNumber) : Number.POSITIVE_INFINITY);
      const orderKey = (shot: ShotPrompt) => (Number.isFinite(shot.sceneShotNumber) ? Number(shot.sceneShotNumber) : shot.shot);
      const ordered = [...current].sort((a, b) => sceneKey(a) - sceneKey(b) || orderKey(a) - orderKey(b) || a.shot - b.shot);
      const renumber = (list: ShotPrompt[]) => [...list]
        .sort((a, b) => sceneKey(a) - sceneKey(b) || orderKey(a) - orderKey(b) || a.shot - b.shot)
        .map((shot, index) => ({ ...shot, shot: index + 1 }));
      const next = renumber(ordered);
      pending.shotPrompts = next;
      ctx.setShotPrompts((latest) => renumber(latest));
      settle();
      return { ok: true, shotCount: next.length, firstShotOfScene: Object.fromEntries([...new Set(next.map((shot) => shot.sceneNumber))].map((scene) => [String(scene), next.find((shot) => shot.sceneNumber === scene)?.shot])) };
    },

    project_record_narration: async (args: Record<string, unknown>) => {
      const bindings = await ctx.automation('filming');
      if (!bindings.recordNarration) throw new Error('This editor cannot record the narration from here.');
      return bindings.recordNarration({ check: args.check === true, isCancelled: asCancelCheck(args.__isCancelled) });
    },
    project_build_soundtrack: async (args: Record<string, unknown>) => {
      const bindings = await ctx.automation('filming');
      if (!bindings.buildSoundtrack) throw new Error('This editor cannot build the soundtrack from here.');
      return bindings.buildSoundtrack({ check: args.check === true, isCancelled: asCancelCheck(args.__isCancelled) });
    },
    project_render_final_video: async (args: Record<string, unknown>) => {
      const bindings = await ctx.automation('filming');
      if (!bindings.renderFinalVideo) throw new Error('This editor cannot render the final video from here.');
      return bindings.renderFinalVideo({ check: args.check === true });
    },
    project_assemble_rough_cut: async (args: Record<string, unknown>) => {
      const bindings = await ctx.automation('filming');
      if (!bindings.assembleRoughCut) throw new Error('This editor cannot assemble the rough cut from here.');
      return bindings.assembleRoughCut({ check: args.check === true });
    },

    project_generate_shot_videos: async (args: Record<string, unknown>) => {
      const shots = shotNumbers(args.shots);
      if (asString(args.model)) await switchModels({ videoModel: asString(args.model) });
      // Named once up front so every result says which model rendered or was tried, including a
      // failed one (APP-966: a silent default model meant a 402 gave no clue which model to fix).
      const { video: videoModelInfo } = (await ctx.automation()).getModels();
      const videoModelLabel = videoModelInfo.options.find((option) => option.id === videoModelInfo.current)?.label || videoModelInfo.current;
      // A one-call override of the filming refinement (APP-216): set it, and put the editor's own setting back at the end, whatever happens.
      let restoreAutoRefine: (() => Promise<void>) | undefined;
      let appliedAutoRefine: boolean | undefined;
      if (typeof args.autoRefine === 'boolean') {
        const wanted = args.autoRefine;
        const first = await ctx.automation('filming');
        if (first.getFilmingOptions && first.setFilmingOptions) {
          const previous = first.getFilmingOptions().autoRefine;
          const apply = async (value: boolean) => {
            (await ctx.automation('filming')).setFilmingOptions?.({ autoRefine: value });
            for (let attempt = 0; attempt < 30 && (await ctx.automation('filming')).getFilmingOptions?.().autoRefine !== value; attempt += 1) await ctx.settle();
          };
          if (previous !== wanted) { await apply(wanted); restoreAutoRefine = () => apply(previous); }
          appliedAutoRefine = wanted;
        }
      }
      const results = [];
      // "Most items per batch": one request is one batch; a caller that sends a step in parts says what it already sent.
      let submitted = Math.max(0, Math.floor(Number(args.__runItems) || 0));
      try {
      for (const shot of shots) {
        if (typeof args.__isCancelled === 'function' && args.__isCancelled()) break;
        const before = state().shotPrompts.find((entry) => entry.shot === shot);
        if (!before) { results.push({ shot, ok: false, error: `No shot ${shot}.` }); continue; }
        const limit = checkSpend({ runItems: submitted });
        if (!limit.ok) { results.push({ shot, ok: false, error: limit.reason }); continue; }
        submitted += 1;
        try {
          const bindings = await ctx.automation('filming');
          const { detail } = await withTimeout(
            bindings.generateShotVideo({ shot }),
            SHOT_VIDEO_TIMEOUT_MS,
            `Timed out after ${SHOT_VIDEO_TIMEOUT_MS / 60000} minutes waiting for the video provider on shot ${shot}. It may still finish in the background; check the shot or retry it on its own.`,
          );
          await ctx.settle();
          // The editor's state can land a few frames after the render returns (APP-732: a clip that was made was reported as not produced).
          let after = ctx.getState().shotPrompts.find((entry) => entry.shot === shot);
          for (let attempt = 0; attempt < 40 && !(after?.videoUrl && after.videoUrl !== before.videoUrl); attempt += 1) {
            await ctx.settle();
            after = ctx.getState().shotPrompts.find((entry) => entry.shot === shot);
          }
          const changed = Boolean(after?.videoUrl && after.videoUrl !== before.videoUrl);
          results.push(changed
            ? { shot, ok: true, model: videoModelLabel, detail, videoUrl: describeMediaUrl(after?.videoUrl) }
            : { shot, ok: false, model: videoModelLabel, error: before.imageUrl || before.startFrameUrl ? 'No new video was produced.' : 'The shot has no storyboard frame yet; render it first (project_generate_shot_images).' });
        } catch (error) {
          results.push({ shot, ok: false, model: videoModelLabel, error: shortError(error) });
        }
      }
      } finally {
        if (restoreAutoRefine) await restoreAutoRefine().catch(() => undefined);
      }
      const base = { results, submitted, model: videoModelLabel };
      return appliedAutoRefine === undefined ? base : { ...base, autoRefine: appliedAutoRefine };
    },

    project_generate_reference_image: async (args: Record<string, unknown>) => {
      const ref = findReference(state().references, { id: asString(args.referenceId), name: asString(args.referenceName) });
      if (!ref) throw new Error('No reference with that id or name.');
      if (asString(args.model)) await switchModels({ imageModel: asString(args.model) });
      const bindings = await ctx.automation('concept');
      const { detail } = await bindings.generateReferenceImage({ referenceId: ref.id, instruction: asString(args.instruction) });
      await ctx.settle();
      const after = findReference(ctx.getState().references, { id: ref.id });
      if (!after?.imageUrl || after.imageUrl === ref.imageUrl) throw new Error('No new reference image was produced.');
      return { ok: true, detail, reference: summarizeReference(after, true) };
    },

    project_generate: async (args: Record<string, unknown>) => {
      const task = asString(args.task);
      const limit = asNumber(args.limit);
      const phaseFor: Record<string, ProjectAgentPhase> = {
        concepts: 'concept', environment_angles: 'concept', director_pass: 'director', apply_director_treatment: 'director',
        storyboard_images: 'storyboard', storyboard_videos: 'filming', write_script: 'script', improve_script: 'script',
      };
      if (!task || !phaseFor[task]) throw new Error(`task must be one of ${Object.keys(phaseFor).join(', ')}.`);
      const bindings = await ctx.automation(phaseFor[task]);
      switch (task) {
        case 'concepts': return bindings.generateProjectConcepts({ limit, isCancelled: asCancelCheck(args.__isCancelled) });
        case 'environment_angles': return bindings.generateEnvironmentAngles({ environmentName: asString(args.environmentName) });
        case 'director_pass': return bindings.runDirectorPass();
        case 'apply_director_treatment': return bindings.applyDirectorTreatment();
        case 'storyboard_images': return bindings.generateStoryboardImages({ limit });
        case 'storyboard_videos': return bindings.generateStoryboardVideos({ limit });
        case 'write_script': {
          const prompt = asString(args.prompt);
          if (!prompt) throw new Error('write_script needs a prompt (the brief).');
          return bindings.writeProjectScript({ prompt, length: asString(args.length) });
        }
        default: return bindings.improveProjectScript({ instruction: asString(args.instruction) });
      }
    },
  };

  return withBackgroundJobs(tools, () => ctx.getState().shotPrompts, () => ctx.getState().projectPath);
};


// ---------------------------------------------------------------------------
// Background jobs: long generation batches return a job id at once instead of holding one
// request open for many minutes (agents and HTTP clients time out).

type AgentJob = {
  id: string;
  tool: string;
  status: 'running' | 'done' | 'failed' | 'cancelled';
  cancelRequested?: boolean;
  startedAt: string;
  finishedAt?: string;
  result?: unknown;
  error?: string;
  shots?: number[];
  framesBefore?: Record<number, string | undefined>;
};

const LONG_TOOLS = new Set(['project_render_final_video', 'project_record_narration', 'project_build_soundtrack', 'project_generate_shot_images', 'project_generate_shot_videos', 'project_generate_outfits', 'project_plan_outfits', 'project_generate', 'project_review_continuity', 'project_review_videos']);

const jobSize = (tool: string, args: Record<string, unknown>) => {
  if (tool === 'project_generate' || tool === 'project_plan_outfits' || tool === 'project_record_narration' || tool === 'project_build_soundtrack' || tool === 'project_render_final_video') return 99;
  if (Array.isArray(args.shots)) return args.shots.length;
  if (Array.isArray(args.outfits)) return args.outfits.length;
  return args.all === true ? 99 : 3;
};

export const withBackgroundJobs = (
  tools: Record<string, (args: any) => Promise<unknown>>,
  getShots: () => ShotPrompt[],
  getProjectPath: () => string | null = () => null,
): Record<string, (args: any) => Promise<unknown>> => {
  const jobs = new Map<string, AgentJob>();
  const wrapped: Record<string, (args: any) => Promise<unknown>> = { ...tools };
  // Autosave waits 20 s or more, so a render finished just before the editor closes could be lost.
  // Save right after each generation instead; an unsaved project or a busy save is left to autosave.
  const saveSoon = async () => { try { await tools.project_save?.({}); } catch { /* autosave covers it */ } };
  if (tools.project_generate_reference_image) {
    const renderReference = tools.project_generate_reference_image;
    wrapped.project_generate_reference_image = async (args: Record<string, unknown> = {}) => {
      const result = await renderReference(args);
      await saveSoon();
      return result;
    };
  }
  for (const name of LONG_TOOLS) {
    const run = tools[name];
    if (!run) continue;
    wrapped[name] = async (args: Record<string, unknown> = {}) => {
      // A check (check: true) only reads what is waiting: it answers at once and is never made a job. A caller that must have the result (the Autonomous run) passes wait: true.
      const background = args.check !== true && (args.background === true || (args.wait !== true && jobSize(name, args) > 2));
      const shots = Array.isArray(args.shots) ? args.shots.filter((value): value is number => typeof value === 'number') : undefined;
      // Running overlapping shots through two batches at once (e.g. several parallel
      // project_generate_shot_images calls) raced the same shot's generation against
      // itself and produced silent per-shot failures and stuck jobs. Reject the overlap
      // up front instead, so the caller waits or picks a disjoint shot list.
      if (shots?.length) {
        const busyJob = [...jobs.values()].find((job) => job.status === 'running' && job.shots?.some((shot) => shots.includes(shot)));
        if (busyJob) {
          throw new Error(`Shot(s) ${shots.filter((shot) => busyJob.shots?.includes(shot)).join(', ')} are already rendering in job ${busyJob.id}; wait for it (project_job_status) before re-rendering them.`);
        }
      }
      // Once another project is open, a generation started here sends nothing more (audit F-0011).
      const startedIn = getProjectPath();
      const asked = asCancelCheck(args.__isCancelled);
      const left = () => Boolean(startedIn) && getProjectPath() !== startedIn;
      if (!background) { const result = await run({ ...args, __isCancelled: () => left() || Boolean(asked?.()) }); await saveSoon(); return result; }
      const current = getShots();
      const job: AgentJob = {
        id: `job-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        tool: name,
        status: 'running',
        startedAt: new Date().toISOString(),
        shots,
        framesBefore: shots ? Object.fromEntries(shots.map((shot) => [shot, name === 'project_generate_shot_videos' ? current.find((entry) => entry.shot === shot)?.videoUrl : current.find((entry) => entry.shot === shot)?.imageUrl])) : undefined,
      };
      jobs.set(job.id, job);
      const endGuard = beginBatchGuard();
      run({ ...args, __isCancelled: () => left() || job.cancelRequested === true }).then((result) => {
        job.status = job.cancelRequested ? 'cancelled' : 'done';
        job.result = result;
        return saveSoon();
      }).catch((error) => {
        job.status = 'failed';
        job.error = shortError(error);
      }).finally(() => { job.finishedAt = new Date().toISOString(); endGuard(); });
      return { jobId: job.id, status: 'running', tool: name, note: 'Running in the background — the editor shows each result as it lands. Check with project_job_status.' };
    };
  }
  wrapped.project_cancel_job = async (args: Record<string, unknown> = {}) => {
    const id = asString(args.jobId);
    const targets = id ? [jobs.get(id)].filter((job): job is AgentJob => Boolean(job)) : [...jobs.values()].filter((job) => job.status === 'running');
    if (id && targets.length === 0) throw new Error(`No job ${id}.`);
    targets.forEach((job) => { job.cancelRequested = true; });
    return { cancelled: targets.map((job) => job.id), note: 'The job stops after the shot it is rendering now; finished frames stay.' };
  };
  wrapped.project_job_status = async (args: Record<string, unknown> = {}) => {
    const id = asString(args.jobId);
    const list = id ? [jobs.get(id)].filter((job): job is AgentJob => Boolean(job)) : [...jobs.values()].slice(-10);
    if (id && list.length === 0) throw new Error(`No job ${id} (jobs live until the editor restarts).`);
    const shotsNow = getShots();
    return {
      jobs: list.map((job) => {
        const progress = job.shots ? (() => {
          const done = job.shots.filter((shot) => {
            const entry = shotsNow.find((item) => item.shot === shot);
            if (job.tool === 'project_review_continuity') return Boolean(entry?.continuityReview?.reviewedAt && entry.continuityReview.reviewedAt >= job.startedAt);
            if (job.tool === 'project_review_videos') return Boolean(entry?.videoReviews?.some((review) => review.reviewedAt >= job.startedAt));
            const url = job.tool === 'project_generate_shot_videos' ? entry?.videoUrl : entry?.imageUrl;
            return Boolean(url && url !== job.framesBefore?.[shot]);
          });
          const busy = job.status !== 'running' ? [] : job.shots.filter((shot) => shotsNow.find((item) => item.shot === shot && (item.isGenerating || item.isFilming)));
          return { total: job.shots.length, done: done.length, rendering: busy };
        })() : undefined;
        return clean({ jobId: job.id, tool: job.tool, status: job.status, startedAt: job.startedAt, finishedAt: job.finishedAt, progress, error: job.error, result: job.status === 'running' ? undefined : job.result });
      }),
    };
  };
  return wrapped;
};

/** Browser helper for project_view_image: any image URL (https, data, file) → downscaled JPEG base64. */
export const loadImageAsJpeg = (url: string, maxSize: number) => new Promise<{ base64: string; mimeType: string }>((resolve, reject) => {
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.onload = () => {
    const scale = Math.min(1, maxSize / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) { reject(new Error('Canvas unavailable.')); return; }
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    try {
      resolve({ base64: canvas.toDataURL('image/jpeg', 0.88).split(',')[1], mimeType: 'image/jpeg' });
    } catch (error) {
      reject(error instanceof Error ? error : new Error(String(error)));
    }
  };
  image.onerror = () => reject(new Error(`Could not load image: ${url.slice(0, 120)}`));
  image.src = url;
});
