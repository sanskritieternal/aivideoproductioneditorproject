import { persistCharacterAgeVariants, restoreAngleMetadata } from './imageUrlPersistence.ts';
import { describeInlineData, findInlinePictureData, summarizeInlineData } from './projectInlineData.ts';
import { persistMarketingImages } from './marketingAssetPersistence.ts';
import { TURNAROUND_KEYS } from './characterSheetPrompts.ts';
import { getFileExtension } from '../utils/fileExtension.ts';
import { dataUrlMime, decodeDataUrl } from './dataUrl.ts';
import { openEmbeddedAssetLedger, type EmbeddedAssetLedger } from './embeddedAssetLedger.ts';
import { savableVideoVersions } from './stripClipAudio.ts';
import { registeredBlob } from '../utils/blobRegistry.ts';
import { migrateCharacterVoices, sanitizeProfile } from './characterVoice.ts';
import { baselineForSavedPaths, type ShotTracking } from './shotIdentity.ts';
import { PROJECT_SCHEMA_VERSION, applyPassthrough, checkSchemaVersion, extractPassthrough, readFileVersion, recalledPassthrough, rememberPassthrough, runMigrations, type SchemaStatus } from './projectSchema.ts';
import type { PrevisState } from '../previs/types.ts';
import type { CueTimelineState } from '../cueTimeline/types.ts';
import type { ChoreographyState } from '../choreography/types.ts';
import type { AuteurScriptState } from '../auteurScript/types.ts';
import type {
  ElectronProjectApi,
  AngleMetadata,
  CharacterOutfit,
  MediaItem,
  OutfitGarmentPiece,
  ReferenceItem,
  StoryBible,
  ProjectCollaboration,
  ProjectSyncConfig,
  TimelineClip,
  TimelineTrack,
  WaveformCache,
  ShotPrompt,
  ShotContextReference,
  AvatarProfile,
  ReviewData,
  NamingTemplate,
  ShotAnnotation,
  UsageLedger,
  CostSettings,
  DesignCanvasState,
  NodeGraphState,
  SetDesignState,
  WorldGenerationState,
  SceneMapState,
  SceneWallState,
} from '../types.ts';
import { renderNamingTemplate } from '../utils/naming.ts';
import { isOldProxy } from '../playback/proxyNames.ts';
import type { NamingTokens } from '../utils/naming.ts';

type ProjectSnapshot = {
  storyBible: StoryBible;
  collaboration?: ProjectCollaboration;
  sync?: ProjectSyncConfig;
  references: ReferenceItem[];
  avatars: AvatarProfile[];
  mediaItems: MediaItem[];
  timelineClips: TimelineClip[];
  timelineTracks: TimelineTrack[];
  /** Optional sequence markers (pro editor). Older projects simply omit the field. */
  sequenceMarkers?: Array<{ id: string; time: number; name: string; color: string; comment: string; duration: number }>;
  /** Page/MCP module data (compositions, sound mix …) keyed by module. Older projects omit it. */
  moduleExtras?: Record<string, unknown>;
  waveformCache: WaveformCache;
  projectHub?: {
    shotPrompts: ShotPrompt[];
  };
  reviewData?: ReviewData;
  namingTemplates?: NamingTemplate[];
  usageLedger?: UsageLedger;
  costSettings?: CostSettings;
  nodeGraph?: NodeGraphState;
  designCanvas?: DesignCanvasState | null;
  setDesign?: SetDesignState | null;
  sceneMap?: SceneMapState | null;
  previs?: PrevisState | null;
  sceneWall?: SceneWallState | null;
  worldGen?: WorldGenerationState | null;
  cueTimeline?: CueTimelineState | null;
  choreography?: ChoreographyState | null;
  auteurScript?: AuteurScriptState | null;
};

type ProjectAsset = {
  relativePath: string;
  data?: ArrayBuffer | string;
  encoding?: 'utf8';
  /** Absolute path of a file the main process copies to `relativePath`, instead of `data`. */
  copyFrom?: string;
};

/** `previewPath`: the preview proxy of a proxy-backed video; `path` is then the original. */
type ProjectMediaRecord = Omit<MediaItem, 'url'> & { path: string; previewPath?: string };
type ProjectOutfitGarmentPieceRecord = Omit<OutfitGarmentPiece, 'referenceUrls' | 'imageUrl'> & {
  referencePaths?: string[];
  imagePath?: string | null;
};
type ProjectCharacterOutfitRecord = Omit<CharacterOutfit, 'imageUrl' | 'clothingReferenceUrls' | 'garmentPieces' | 'multiAngleUrls'> & {
  imagePath?: string | null;
  clothingReferencePaths?: string[];
  garmentPieces?: ProjectOutfitGarmentPieceRecord[];
  multiAnglePaths?: string[];
  multiAngleMeta?: AngleMetadata[];
};
type ProjectReferenceRecord = Omit<ReferenceItem, 'imageUrl' | 'imageVersions' | 'multiAngleUrls' | 'swimsuitBaseUrl' | 'outfits'> & {
  imagePath: string | null;
  imageVersionPaths?: string[];
  multiAnglePaths?: string[];
  swimsuitBasePath?: string | null;
  outfits?: ProjectCharacterOutfitRecord[];
};
type ProjectAvatarRecord = Omit<AvatarProfile, 'imageUrl'> & { imagePath: string | null };
type ProjectShotContextReferenceRecord = Omit<ShotContextReference, 'imageUrl'> & {
  imagePath?: string | null;
};
type ProjectShotRecord = Omit<
  ShotPrompt,
  | 'imageUrl'
  | 'imageVersions'
  | 'videoUrl'
  | 'videoVersions'
  | 'sketchUrl'
  | 'startFrameUrl'
  | 'endFrameUrl'
  | 'previousStartFrameUrl'
  | 'voiceoverUrl'
  | 'motionReferenceUrl'
  | 'openPoseSourceUrl'
  | 'openPoseReferenceUrl'
  | 'isGenerating'
  | 'isEditing'
  | 'isSketching'
  | 'isFilming'
  | 'voiceoverIsGenerating'
  | 'motionPromptIsGenerating'
  | 'openPoseIsGenerating'
  | 'contextReferences'
> & {
  imagePath?: string | null;
  imageVersionPaths?: string[];
  videoPath?: string | null;
  videoVersionPaths?: string[];
  sketchPath?: string | null;
  startFramePath?: string | null;
  endFramePath?: string | null;
  previousStartFramePath?: string | null;
  voiceoverPath?: string | null;
  motionReferencePath?: string | null;
  openPoseSourcePath?: string | null;
  openPoseReferencePath?: string | null;
  contextReferences?: ProjectShotContextReferenceRecord[];
};
type ProjectHubRecord = {
  shotPrompts: ProjectShotRecord[];
};

type ProjectFile = {
  version: number;
  name: string;
  savedAt: string;
  storyBible: StoryBible;
  collaboration?: ProjectCollaboration;
  sync?: ProjectSyncConfig;
  references: ProjectReferenceRecord[];
  avatars: ProjectAvatarRecord[];
  mediaItems: ProjectMediaRecord[];
  timelineClips: TimelineClip[];
  timelineTracks: TimelineTrack[];
  sequenceMarkers?: Array<{ id: string; time: number; name: string; color: string; comment: string; duration: number }>;
  /** Page/MCP module data (compositions, sound mix …) keyed by module. Older projects omit it. */
  moduleExtras?: Record<string, unknown>;
  waveformCache: WaveformCache;
  projectHub?: ProjectHubRecord;
  reviewData?: ReviewData;
  namingTemplates?: NamingTemplate[];
  usageLedger?: UsageLedger;
  costSettings?: CostSettings;
  nodeGraph?: NodeGraphState;
  designCanvas?: DesignCanvasState | null;
  setDesign?: SetDesignState | null;
  sceneMap?: SceneMapState | null;
  previs?: PrevisState | null;
  sceneWall?: SceneWallState | null;
  worldGen?: WorldGenerationState | null;
  cueTimeline?: CueTimelineState | null;
  choreography?: ChoreographyState | null;
  auteurScript?: AuteurScriptState | null;
};

type ProjectLoadResult = {
  name: string;
  savedAt?: string;
  storyBible: StoryBible;
  collaboration?: ProjectCollaboration;
  sync?: ProjectSyncConfig;
  references: ProjectReferenceRecord[];
  avatars: ProjectAvatarRecord[];
  mediaItems: ProjectMediaRecord[];
  timelineClips: TimelineClip[];
  timelineTracks: TimelineTrack[];
  /** Optional sequence markers (pro editor). Older projects simply omit the field. */
  sequenceMarkers?: Array<{ id: string; time: number; name: string; color: string; comment: string; duration: number }>;
  /** Page/MCP module data (compositions, sound mix …) keyed by module. Older projects omit it. */
  moduleExtras?: Record<string, unknown>;
  waveformCache: WaveformCache;
  projectHub?: {
    shotPrompts: ShotPrompt[];
  };
  reviewData?: ReviewData;
  namingTemplates?: NamingTemplate[];
  usageLedger?: UsageLedger;
  costSettings?: CostSettings;
  nodeGraph?: NodeGraphState;
  designCanvas?: DesignCanvasState | null;
  setDesign?: SetDesignState | null;
  sceneMap?: SceneMapState | null;
  previs?: PrevisState | null;
  sceneWall?: SceneWallState | null;
  worldGen?: WorldGenerationState | null;
  cueTimeline?: CueTimelineState | null;
  choreography?: ChoreographyState | null;
  auteurScript?: AuteurScriptState | null;
};

export type ProjectRecoveryInfo = {
  source: string;
  primaryError: string;
  readOnlyUntilExplicitSave: boolean;
};

export type LoadedProject = ProjectLoadResult & {
  recovery?: ProjectRecoveryInfo | null;
  schemaStatus?: SchemaStatus;
};

type CollectProjectMediaInput = {
  folderPath: string;
  item: Pick<MediaItem, 'id' | 'name' | 'type' | 'url' | 'source' | 'generatedBy' | 'prompt' | 'duration'>;
};

type CollectProjectMediaResult = {
  relativePath: string;
  url: string;
  mime: string;
};

const ensureProjectApi = (): ElectronProjectApi => {
  if (!window.electron?.project) {
    throw new Error('Local project storage is only available in the desktop app.');
  }
  return window.electron.project;
};

const MIME_EXTENSION: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/ogg': 'ogg',
  'audio/webm': 'webm',
};

// Reverse of MIME_EXTENSION, for recovering a mime hint from an already-saved file's own
// extension (see fetchAssetUnlessUnchanged) - multiple mimes can share an extension (jpg/jpeg,
// webm for both video and audio); any one of them round-trips back to the same extension via
// MIME_EXTENSION, which is all that's needed here.
const EXTENSION_MIME: Record<string, string> = Object.fromEntries(
  Object.entries(MIME_EXTENSION).map(([mime, ext]) => [ext, mime]),
);

const sanitizeName = (value: string) => {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
};

const resolveNamingTemplate = (templates?: NamingTemplate[]) => {
  if (!templates || templates.length === 0) return null;
  const projectTemplates = templates.filter((template) => template.scope === 'project');
  const globalTemplates = templates.filter((template) => template.scope === 'global');
  const pickTemplate = (list: NamingTemplate[]) => list.find((item) => item.isDefault) || list[0];
  return pickTemplate(projectTemplates) || pickTemplate(globalTemplates) || null;
};

const fileUrlToPath = (url: string) => {
  const parsed = new URL(url);
  let filePath = decodeURIComponent(parsed.pathname);
  if (/^\/[A-Za-z]:/.test(filePath)) {
    filePath = filePath.slice(1);
  }
  return filePath;
};

const toArrayBuffer = (value: ArrayBuffer | SharedArrayBuffer) => {
  if (value instanceof ArrayBuffer) {
    return value;
  }
  return new Uint8Array(value).slice().buffer;
};

const fetchAsset = async (url: string, api: ElectronProjectApi) => {
  // Chromium's fetch() can reject very large data URLs even though the same URL
  // renders correctly in an <img>. Decode embedded assets directly so generated
  // frames can always be materialized into the project folder.
  if (url.startsWith('data:')) {
    return decodeDataUrl(url);
  }
  // A file:// asset's mime used to come back as '' (or an unreliable blob.type) whenever
  // the read fell through to the main-process IPC fallback below, which this app hits for
  // every already-saved image - every caller's resolveExtension() then fell back to its
  // hardcoded default (e.g. .png) regardless of the file's real extension, so a save wrote
  // a duplicate copy under the wrong name instead of recognizing the asset as unchanged.
  // The file's own extension is the ground truth here; prefer it whenever there is one.
  const mimeFromFileUrl = url.startsWith('file://') ? EXTENSION_MIME[getFileExtension(fileUrlToPath(url)) || ''] : undefined;
  try {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to fetch asset: ${response.status}`);
    }
    const blob = await response.blob();
    const buffer = await blob.arrayBuffer();
    return { buffer, mime: mimeFromFileUrl || blob.type };
  } catch (error) {
    if (url.startsWith('file://') && api.readFile) {
      const filePath = fileUrlToPath(url);
      const data = await api.readFile({ filePath });
      const buffer = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
      return { buffer: toArrayBuffer(buffer), mime: mimeFromFileUrl || '' };
    }
    throw error;
  }
};

// Re-fetching and rewriting every unchanged image/video on every save made autosave
// cost scale with total project size instead of with what actually changed, which is
// what made saves (and the IPC calls queued behind them) stall on large storyboard
// projects. A `file://` asset's mime isn't derived from its content, so its extension/path
// are resolved from its own filename instead (passing '' here used to always fall back to
// resolvePath's hardcoded default extension, e.g. .png, which almost never matched the
// file's real one - every save then saw a "changed" path and rewrote a duplicate under the
// wrong extension, leaving the correctly-named original behind as an orphan).
//
// An image generated in this session is a data URL until the project is reloaded. Those were
// decoded and sent again on every save; the ledger records what the last successful save wrote
// so each one is decoded once (see embeddedAssetLedger.ts).
const fetchAssetUnlessUnchanged = async (
  url: string,
  api: ElectronProjectApi,
  resolvedFolderPath: string,
  ledger: EmbeddedAssetLedger,
  resolvePath: (mime: string) => string,
): Promise<{ buffer: ArrayBuffer | null; path: string }> => {
  if (url.startsWith('data:')) {
    const path = resolvePath(dataUrlMime(url));
    ledger.note(path, url);
    if (ledger.isWritten(path, url)) {
      return { buffer: null, path };
    }
    return { buffer: decodeDataUrl(url).buffer, path };
  }
  // A clip filmed in this session is a blob: address until the project is reopened. Like a data: one it never changes, so it is written once.
  const held = url.startsWith('blob:') ? registeredBlob(url) : undefined;
  if (held) {
    const path = resolvePath(held.type);
    ledger.note(path, url);
    return { buffer: ledger.isWritten(path, url) ? null : await held.arrayBuffer(), path };
  }
  const isFileUrl = url.startsWith('file://');
  if (isFileUrl) {
    const existingExt = getFileExtension(fileUrlToPath(url));
    const mimeHint = existingExt ? EXTENSION_MIME[existingExt] : undefined;
    const path = resolvePath(mimeHint || '');
    if (toFileUrl(resolvedFolderPath, path) === url) {
      return { buffer: null, path };
    }
    const { buffer } = await fetchAsset(url, api);
    return { buffer, path };
  }
  const { buffer, mime } = await fetchAsset(url, api);
  return { buffer, path: resolvePath(mime) };
};

const resolveExtension = (name: string, mime: string, fallback: string) => {
  const ext = getFileExtension(name);
  if (ext) return ext;
  if (mime && MIME_EXTENSION[mime]) {
    return MIME_EXTENSION[mime];
  }
  return fallback;
};

const buildMediaPath = (item: MediaItem, ext: string, index: number) => {
  const safeName = sanitizeName(item.name) || `${item.type}_${index + 1}`;
  const safeId = sanitizeName(item.id) || `${index + 1}`;
  const folder = item.type === 'video' ? 'media/videos' : item.type === 'audio' ? 'media/audio' : 'media/images';
  const fileName = `${safeName}_${safeId}.${ext}`;
  return `${folder}/${fileName}`;
};

const buildReferencePath = (reference: ReferenceItem, ext: string, index: number) => {
  const safeName = sanitizeName(`${reference.type}_${reference.name}`) || `reference_${index + 1}`;
  const safeId = sanitizeName(reference.id) || `${index + 1}`;
  return `media/images/references/${safeName}_${safeId}.${ext}`;
};

const buildReferenceVersionPath = (reference: ReferenceItem, ext: string, index: number, versionIndex: number) => {
  const safeName = sanitizeName(`${reference.type}_${reference.name}`) || `reference_${index + 1}`;
  const safeId = sanitizeName(reference.id) || `${index + 1}`;
  return `media/images/references/${safeName}_${safeId}_v${versionIndex + 1}.${ext}`;
};

const buildReferenceAnglePath = (reference: ReferenceItem, ext: string, index: number, angleIndex: number) => {
  const safeName = sanitizeName(`${reference.type}_${reference.name}`) || `reference_${index + 1}`;
  const safeId = sanitizeName(reference.id) || `${index + 1}`;
  return `media/images/references/angles/${safeName}_${safeId}_angle_${angleIndex + 1}.${ext}`;
};

/** A picture of a character sheet's Look tab (turnaround view, expression, swatch, scale reference). `key` names it, for example `turnaround_front` or `expression_<id>`. */
export const buildReferenceSheetPath = (reference: ReferenceItem, ext: string, index: number, key: string) => {
  const safeName = sanitizeName(`${reference.type}_${reference.name}`) || `reference_${index + 1}`;
  const safeId = sanitizeName(reference.id) || `${index + 1}`;
  const safeKey = sanitizeName(key) || 'picture';
  return `media/images/references/sheet/${safeName}_${safeId}/${safeKey}.${ext}`;
};

const buildReferenceSwimsuitBasePath = (reference: ReferenceItem, ext: string, index: number) => {
  const safeName = sanitizeName(`${reference.type}_${reference.name}`) || `reference_${index + 1}`;
  const safeId = sanitizeName(reference.id) || `${index + 1}`;
  return `media/images/references/outfits/${safeName}_${safeId}_swimsuit_base.${ext}`;
};

const buildOutfitImagePath = (reference: ReferenceItem, outfit: CharacterOutfit, ext: string, index: number, outfitIndex: number) => {
  const safeCharacter = sanitizeName(`${reference.type}_${reference.name}`) || `reference_${index + 1}`;
  const safeCharacterId = sanitizeName(reference.id) || `${index + 1}`;
  const safeOutfit = sanitizeName(outfit.name || `outfit_${outfitIndex + 1}`) || `outfit_${outfitIndex + 1}`;
  const safeOutfitId = sanitizeName(outfit.id) || `${outfitIndex + 1}`;
  return `media/images/references/outfits/${safeCharacter}_${safeCharacterId}/${safeOutfit}_${safeOutfitId}.${ext}`;
};

const buildOutfitReferencePath = (reference: ReferenceItem, outfit: CharacterOutfit, ext: string, index: number, outfitIndex: number, refIndex: number) => {
  const safeCharacter = sanitizeName(`${reference.type}_${reference.name}`) || `reference_${index + 1}`;
  const safeCharacterId = sanitizeName(reference.id) || `${index + 1}`;
  const safeOutfit = sanitizeName(outfit.name || `outfit_${outfitIndex + 1}`) || `outfit_${outfitIndex + 1}`;
  const safeOutfitId = sanitizeName(outfit.id) || `${outfitIndex + 1}`;
  return `media/images/references/outfits/${safeCharacter}_${safeCharacterId}/refs/${safeOutfit}_${safeOutfitId}_ref_${refIndex + 1}.${ext}`;
};

const buildOutfitAnglePath = (reference: ReferenceItem, outfit: CharacterOutfit, ext: string, index: number, outfitIndex: number, angleIndex: number) => {
  const safeCharacter = sanitizeName(`${reference.type}_${reference.name}`) || `reference_${index + 1}`;
  const safeCharacterId = sanitizeName(reference.id) || `${index + 1}`;
  const safeOutfit = sanitizeName(outfit.name || `outfit_${outfitIndex + 1}`) || `outfit_${outfitIndex + 1}`;
  const safeOutfitId = sanitizeName(outfit.id) || `${outfitIndex + 1}`;
  return `media/images/references/outfits/${safeCharacter}_${safeCharacterId}/angles/${safeOutfit}_${safeOutfitId}_angle_${angleIndex + 1}.${ext}`;
};

const buildGarmentPieceImagePath = (
  reference: ReferenceItem,
  outfit: CharacterOutfit,
  piece: OutfitGarmentPiece,
  ext: string,
  index: number,
  outfitIndex: number,
) => {
  const safeCharacter = sanitizeName(`${reference.type}_${reference.name}`) || `reference_${index + 1}`;
  const safeCharacterId = sanitizeName(reference.id) || `${index + 1}`;
  const safeOutfit = sanitizeName(outfit.name || `outfit_${outfitIndex + 1}`) || `outfit_${outfitIndex + 1}`;
  const safeOutfitId = sanitizeName(outfit.id) || `${outfitIndex + 1}`;
  const safePiece = sanitizeName(piece.name || piece.category || 'piece') || 'piece';
  const safePieceId = sanitizeName(piece.id) || safePiece;
  return `media/images/references/outfits/${safeCharacter}_${safeCharacterId}/garments/${safeOutfit}_${safeOutfitId}_${safePiece}_${safePieceId}.${ext}`;
};

const buildGarmentPieceReferencePath = (
  reference: ReferenceItem,
  outfit: CharacterOutfit,
  piece: OutfitGarmentPiece,
  ext: string,
  index: number,
  outfitIndex: number,
  refIndex: number,
) => {
  const safeCharacter = sanitizeName(`${reference.type}_${reference.name}`) || `reference_${index + 1}`;
  const safeCharacterId = sanitizeName(reference.id) || `${index + 1}`;
  const safeOutfit = sanitizeName(outfit.name || `outfit_${outfitIndex + 1}`) || `outfit_${outfitIndex + 1}`;
  const safeOutfitId = sanitizeName(outfit.id) || `${outfitIndex + 1}`;
  const safePiece = sanitizeName(piece.name || piece.category || 'piece') || 'piece';
  const safePieceId = sanitizeName(piece.id) || safePiece;
  return `media/images/references/outfits/${safeCharacter}_${safeCharacterId}/garment_refs/${safeOutfit}_${safeOutfitId}_${safePiece}_${safePieceId}_ref_${refIndex + 1}.${ext}`;
};

const buildAvatarPath = (avatar: AvatarProfile, ext: string, index: number) => {
  const safeName = sanitizeName(avatar.name) || `avatar_${index + 1}`;
  const safeId = sanitizeName(avatar.id) || `${index + 1}`;
  return `media/images/avatars/${safeName}_${safeId}.${ext}`;
};

const buildPosterPath = (storyBible: StoryBible) => {
  const safeName = sanitizeName(storyBible.title || 'project_poster') || 'project_poster';
  return `media/images/${safeName}_poster.png`;
};

const buildMoodboardPath = (entryId: string, ext: string, index: number) => {
  const safeName = sanitizeName(entryId) || `moodboard_${index + 1}`;
  return `media/images/moodboard/${safeName}_${index + 1}.${ext}`;
};

const buildStoryboardImagePath = (shotNumber: number, ext: string) => {
  const id = String(shotNumber).padStart(2, '0');
  return `media/images/storyboards/shot_${id}_image.${ext}`;
};

const buildStoryboardImageVersionPath = (shotNumber: number, ext: string, versionIndex: number) => {
  const id = String(shotNumber).padStart(2, '0');
  return `media/images/storyboards/shot_${id}_image_v${versionIndex + 1}.${ext}`;
};

const buildStoryboardSketchPath = (shotNumber: number, ext: string) => {
  const id = String(shotNumber).padStart(2, '0');
  return `media/images/storyboards/shot_${id}_sketch.${ext}`;
};

const buildStoryboardStartFramePath = (shotNumber: number, ext: string) => {
  const id = String(shotNumber).padStart(2, '0');
  return `media/images/storyboards/shot_${id}_start_frame.${ext}`;
};

const buildStoryboardEndFramePath = (shotNumber: number, ext: string) => {
  const id = String(shotNumber).padStart(2, '0');
  return `media/images/storyboards/shot_${id}_end_frame.${ext}`;
};

const buildStoryboardVideoPath = (shotNumber: number, ext: string) => {
  const id = String(shotNumber).padStart(2, '0');
  return `media/videos/storyboards/shot_${id}_video.${ext}`;
};

const buildStoryboardVideoVersionPath = (shotNumber: number, ext: string, versionIndex: number) => {
  const id = String(shotNumber).padStart(2, '0');
  return `media/videos/storyboards/shot_${id}_video_v${versionIndex + 1}.${ext}`;
};

const buildStoryboardMotionRefPath = (shotNumber: number, ext: string) => {
  const id = String(shotNumber).padStart(2, '0');
  return `media/videos/storyboards/shot_${id}_motion_ref.${ext}`;
};

const buildStoryboardOpenPoseSourcePath = (shotNumber: number, ext: string) => {
  const id = String(shotNumber).padStart(2, '0');
  return `media/images/storyboards/shot_${id}_openpose_source.${ext}`;
};

const buildStoryboardOpenPosePath = (shotNumber: number, ext: string) => {
  const id = String(shotNumber).padStart(2, '0');
  return `media/images/storyboards/shot_${id}_openpose.${ext}`;
};

const buildStoryboardVoicePath = (shotNumber: number, ext: string) => {
  const id = String(shotNumber).padStart(2, '0');
  return `media/audio/storyboards/shot_${id}_voice.${ext}`;
};

// Each shot used to save its own copy of every reference picture it was made with (shot_01_context_1_name.jpg, ...): the
// Agni project (38 shots, 11 reference pictures) held 252 such copies, 225 MB. A picture is now saved once, under a name made
// from its content, and every shot that used it points at that file. A shot still keeps the picture it was made with when the
// reference picture is changed later, because changed content gets another name.
export const buildSharedContextPath = (hash: string, ext: string) => `media/images/storyboards/context_${hash}.${ext}`;

/** A context picture this project saved earlier (per shot or by content): its path stays as it is, nothing is copied again. */
export const isSavedContextPath = (relativePath: string): boolean =>
  /^media\/images\/storyboards\/(?:shot_\d+_context_|context_[0-9a-f]{16}\.)/.test(relativePath);

/** The first 16 hex characters of the SHA-256 of the picture's bytes. */
export const contextPictureHash = async (buffer: ArrayBuffer): Promise<string> => {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest)).slice(0, 8).map((byte) => byte.toString(16).padStart(2, '0')).join('');
};

/** The path of a file:// URL inside the project folder, relative to it, or null for any other URL. */
export const relativePathInsideProject = (folderPath: string, url: string): string | null => {
  if (!url.startsWith('file://')) return null;
  const path = fileUrlToPath(url).replace(/\\/g, '/');
  const root = folderPath.replace(/\\/g, '/').replace(/\/+$/, '');
  return path.toLowerCase().startsWith(`${root.toLowerCase()}/`) ? path.slice(root.length + 1) : null;
};

const buildAnnotationPath = (shotNumber: number, assetType: string, annotationId: string, ext: string) => {
  const id = String(shotNumber).padStart(2, '0');
  const safeType = sanitizeName(assetType) || 'annotation';
  const safeId = sanitizeName(annotationId) || String(Date.now());
  return `media/images/review/shot_${id}_${safeType}_${safeId}.${ext}`;
};

const resolveProjectFolderPath = (pathValue: string) => {
  const normalized = pathValue.trim();
  if (!normalized) return normalized;
  if (normalized.toLowerCase().endsWith('.json')) {
    const parts = normalized.split(/[/\\]/);
    parts.pop();
    return parts.join('/') || normalized;
  }
  return normalized;
};

export const toFileUrl = (rootPath: string, relativePath: string) => {
  const joined = [rootPath, relativePath].filter(Boolean).join('/');
  const normalized = joined.replace(/\\/g, '/').replace(/\/{2,}/g, '/');
  const isWindowsDrive = /^[a-zA-Z]:/.test(normalized);
  const prefix = isWindowsDrive ? 'file:///' : 'file://';
  return `${prefix}${encodeURI(normalized)}`;
};

const ensureUniqueProjectPath = async (api: ElectronProjectApi, folderPath: string, relativePath: string) => {
  if (!api.statProjectPath) {
    return relativePath;
  }

  const dotIndex = relativePath.lastIndexOf('.');
  const hasExt = dotIndex !== -1 && dotIndex > relativePath.lastIndexOf('/');
  const ext = hasExt ? relativePath.slice(dotIndex + 1) : '';
  const base = hasExt ? relativePath.slice(0, dotIndex) : relativePath;
  let candidate = relativePath;
  let counter = 2;

  while ((await api.statProjectPath({ folderPath, relativePath: candidate })).exists) {
    candidate = `${base}_${counter}${hasExt ? `.${ext}` : ''}`;
    counter += 1;
  }

  return candidate;
};

export const selectProjectFolder = async () => {
  const api = ensureProjectApi();
  return api.selectFolder();
};

export const selectProjectFile = async () => {
  const api = ensureProjectApi();
  if (!api.selectFile) return null;
  return api.selectFile();
};

export const statProjectFile = async (folderPath: string) => {
  const api = ensureProjectApi();
  if (!api.statProject) {
    throw new Error('Project file status is only available in the desktop app.');
  }
  const resolvedFolderPath = resolveProjectFolderPath(folderPath);
  return api.statProject({ folderPath: resolvedFolderPath });
};

export const statProjectAsset = async (folderPath: string, relativePath: string) => {
  const api = ensureProjectApi();
  if (!api.statProjectPath) {
    throw new Error('Project file status is only available in the desktop app.');
  }
  const resolvedFolderPath = resolveProjectFolderPath(folderPath);
  return api.statProjectPath({ folderPath: resolvedFolderPath, relativePath });
};

export const readProjectBinaryFile = async (folderPath: string, relativePath: string) => {
  const api = ensureProjectApi();
  const resolvedFolderPath = resolveProjectFolderPath(folderPath);
  if (api.readProjectFile) {
    return api.readProjectFile({ folderPath: resolvedFolderPath, relativePath });
  }
  if (!api.readFile) {
    throw new Error('Project file access is only available in the desktop app.');
  }
  const filePath = `${resolvedFolderPath.replace(/[/\\]+$/, '')}/${relativePath}`;
  return api.readFile({ filePath });
};

const arrayBufferToBase64 = (value: Uint8Array) => {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < value.length; i += chunkSize) {
    const chunk = value.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
};

export const writeProjectBinaryFile = async (folderPath: string, relativePath: string, data: Uint8Array) => {
  const api = ensureProjectApi();
  const resolvedFolderPath = resolveProjectFolderPath(folderPath);
  if (!api.writeProjectFile) {
    throw new Error('Project file access is only available in the desktop app.');
  }
  const base64 = arrayBufferToBase64(data);
  return api.writeProjectFile({ folderPath: resolvedFolderPath, relativePath, data: base64, encoding: 'base64' });
};

export const collectMediaIntoProject = async ({ folderPath, item }: CollectProjectMediaInput): Promise<CollectProjectMediaResult> => {
  const api = ensureProjectApi();
  const resolvedFolderPath = resolveProjectFolderPath(folderPath);
  const { buffer, mime } = await fetchAsset(item.url, api);
  const fallbackExt = item.type === 'video' ? 'mp4' : item.type === 'audio' ? 'mp3' : 'png';
  const ext = resolveExtension(item.name, mime, fallbackExt);
  const baseItem: MediaItem = {
    id: item.id,
    name: item.name,
    type: item.type,
    url: item.url,
    source: item.source,
    generatedBy: item.generatedBy,
    prompt: item.prompt,
    duration: item.duration,
  };
  const fallbackPath = buildMediaPath(baseItem, ext, Date.now());
  const relativePath = await ensureUniqueProjectPath(api, resolvedFolderPath, fallbackPath);
  await writeProjectBinaryFile(resolvedFolderPath, relativePath, new Uint8Array(buffer));
  return {
    relativePath,
    url: toFileUrl(resolvedFolderPath, relativePath),
    mime,
  };
};

export const readProjectMetaFile = async (folderPath: string, relativePath: string) => {
  const api = ensureProjectApi();
  const resolvedFolderPath = resolveProjectFolderPath(folderPath);
  if (api.readProjectFile) {
    const result = await api.readProjectFile({ folderPath: resolvedFolderPath, relativePath });
    if (!result) return null;
    return new TextDecoder().decode(result);
  }
  if (!api.readFile) {
    throw new Error('Project file access is only available in the desktop app.');
  }
  const filePath = `${resolvedFolderPath.replace(/[/\\]+$/, '')}/${relativePath}`;
  const data = await api.readFile({ filePath });
  return new TextDecoder().decode(data);
};

export const writeProjectMetaFile = async (folderPath: string, relativePath: string, data: string) => {
  const api = ensureProjectApi();
  const resolvedFolderPath = resolveProjectFolderPath(folderPath);
  if (!api.writeProjectFile) {
    throw new Error('Project file access is only available in the desktop app.');
  }
  return api.writeProjectFile({ folderPath: resolvedFolderPath, relativePath, data, encoding: 'utf8' });
};

export const deleteProjectMetaFile = async (folderPath: string, relativePath: string) => {
  const api = ensureProjectApi();
  const resolvedFolderPath = resolveProjectFolderPath(folderPath);
  if (!api.deleteProjectFile) {
    throw new Error('Project file access is only available in the desktop app.');
  }
  return api.deleteProjectFile({ folderPath: resolvedFolderPath, relativePath });
};

/** Moves a whole project folder into the app's own recovery folder (recoverable, not a permanent delete - see electron/main.js project:trashFolder for why this isn't the OS recycle bin). */
export const trashProjectFolder = async (folderPath: string) => {
  const api = ensureProjectApi();
  const resolvedFolderPath = resolveProjectFolderPath(folderPath);
  if (!api.trashFolder) {
    throw new Error('Project file access is only available in the desktop app.');
  }
  try {
    return await api.trashFolder({ folderPath: resolvedFolderPath });
  } catch (error) {
    // The main process's reason is what the user needs; drop the IPC wrapper around it.
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(message.replace(/^Error invoking remote method '[^']*':\s*/i, '').replace(/^Error:\s*/i, ''));
  }
};

/** Fast, read-only progress counts for a project folder, for list/table views that show several projects at once (see electron/main.js project:statSummary for why this doesn't reuse loadProjectFromFolder). Returns null if the folder has no readable project.json. */
export const statProjectSummary = async (folderPath: string) => {
  const api = ensureProjectApi();
  const resolvedFolderPath = resolveProjectFolderPath(folderPath);
  if (!api.statSummary) {
    throw new Error('Project file access is only available in the desktop app.');
  }
  return api.statSummary({ folderPath: resolvedFolderPath });
};

/** Renames a project that may not be the one currently open, patching its stored title on disk so it survives the next open (see electron/main.js project:renameProject). */
export const renameProjectFolder = async (folderPath: string, name: string) => {
  const api = ensureProjectApi();
  const resolvedFolderPath = resolveProjectFolderPath(folderPath);
  if (!api.renameProject) {
    throw new Error('Project file access is only available in the desktop app.');
  }
  return api.renameProject({ folderPath: resolvedFolderPath, name });
};

/** Copies a project folder next to the original with its own name (see electron/project-duplicate.js). */
export const duplicateProjectFolder = async (folderPath: string) => {
  const api = ensureProjectApi();
  const resolvedFolderPath = resolveProjectFolderPath(folderPath);
  if (!api.duplicateProject) {
    throw new Error('Project file access is only available in the desktop app.');
  }
  return api.duplicateProject({ folderPath: resolvedFolderPath });
};

export const probeProjectFolder = async (folderPath: string) => {
  const api = ensureProjectApi();
  return api.probeFolder({ folderPath });
};

export const initializeProjectFolder = async (folderPath: string) => {
  const api = ensureProjectApi();
  return api.initFolder({ folderPath });
};

/**
 * `carryUnknownKeysFrom`: for Save As, the folder the project was open from. Keys this build does not know (added by a newer build) are carried to
 * the new folder too, so the copy does not lose what the original keeps.
 */
export const saveProjectToFolder = async (folderPath: string, snapshot: ProjectSnapshot, nameOverride?: string, carryUnknownKeysFrom?: string) => {
  const api = ensureProjectApi();
  const savedAt = new Date().toISOString();
  const projectName = nameOverride || snapshot.storyBible.title || 'Untitled Project';
  const assets: ProjectAsset[] = [];
  const mediaItems: ProjectMediaRecord[] = [];
  const references: ProjectReferenceRecord[] = [];
  const avatars: ProjectAvatarRecord[] = [];
  const projectHub: ProjectHubRecord | undefined = snapshot.projectHub
    ? { shotPrompts: [] }
    : undefined;
  const namingTemplate = resolveNamingTemplate(snapshot.namingTemplates);
  const usedPaths = new Set<string>();
  const ledger = openEmbeddedAssetLedger(folderPath);
  const baseTokens: NamingTokens = {
    project: projectName,
    date: savedAt,
  };
  // Context pictures: one resolution per distinct picture in this save, and each file is sent only once.
  const contextPictures = new Map<string, Promise<{ buffer: ArrayBuffer | null; path: string }>>();
  const pushedContextPaths = new Set<string>();
  const storeContextPicture = (url: string, name: string) => {
    let known = contextPictures.get(url);
    if (!known) {
      known = (async () => {
        const saved = relativePathInsideProject(folderPath, url);
        if (saved && isSavedContextPath(saved)) return { buffer: null, path: saved };
        const { buffer, mime } = await fetchAsset(url, api);
        const hash = await contextPictureHash(buffer);
        const path = buildSharedContextPath(hash, resolveExtension(name, mime, 'png'));
        if (toFileUrl(folderPath, path) === url) return { buffer: null, path };
        ledger.note(path, url);
        return { buffer: ledger.isWritten(path, url) ? null : buffer, path };
      })();
      contextPictures.set(url, known);
    }
    return known;
  };

  const ensureUniquePath = (path: string) => {
    if (!usedPaths.has(path)) {
      usedPaths.add(path);
      return path;
    }
    const dotIndex = path.lastIndexOf('.');
    const hasExt = dotIndex !== -1 && dotIndex > path.lastIndexOf('/');
    const ext = hasExt ? path.slice(dotIndex + 1) : '';
    const base = hasExt ? path.slice(0, dotIndex) : path;
    let counter = 2;
    let nextPath = `${base}_${counter}${hasExt ? `.${ext}` : ''}`;
    while (usedPaths.has(nextPath)) {
      counter += 1;
      nextPath = `${base}_${counter}${hasExt ? `.${ext}` : ''}`;
    }
    usedPaths.add(nextPath);
    return nextPath;
  };

  const applyNamingTemplate = (fallbackPath: string, tokens: NamingTokens) => {
    if (!namingTemplate?.template) {
      return ensureUniquePath(fallbackPath);
    }
    const dotIndex = fallbackPath.lastIndexOf('.');
    const hasExt = dotIndex !== -1 && dotIndex > fallbackPath.lastIndexOf('/');
    const ext = hasExt ? fallbackPath.slice(dotIndex + 1) : '';
    const folder = fallbackPath.slice(0, fallbackPath.lastIndexOf('/'));
    const fallbackBase = hasExt ? fallbackPath.slice(folder.length + 1, dotIndex) : fallbackPath.slice(folder.length + 1);
    const rendered = renderNamingTemplate(namingTemplate.template, tokens);
    const baseName = rendered || sanitizeName(fallbackBase) || fallbackBase;
    const nextPath = `${folder}/${baseName}${hasExt ? `.${ext}` : ''}`;
    return ensureUniquePath(nextPath);
  };

  for (let i = 0; i < snapshot.mediaItems.length; i++) {
    const item = snapshot.mediaItems[i];
    const tokens = { ...baseTokens, type: item.type, name: item.name, id: item.id, version: i + 1 };
    if (item.type === 'video' && item.proxyPreview && item.sourceUrl) {
      // Two files: the original (what export reads) and the smaller preview the editor plays (APP-391).
      const originalPath = applyNamingTemplate(buildMediaPath(item, resolveExtension(item.name, '', 'mp4'), i), tokens);
      // A copy of a proxy with the short key-frame interval keeps the "-k12" tag, so Remake proxies knows it after the project is reopened (APP-917).
      const previewTag = isOldProxy(item.url) ? '' : '-k12';
      const previewPath = ensureUniquePath(`media/proxies/${sanitizeName(item.name) || 'video'}_${sanitizeName(item.id) || i + 1}${previewTag}.mp4`);
      for (const [from, to] of [[item.sourceUrl, originalPath], [item.url, previewPath]]) {
        if (toFileUrl(folderPath, to) === from) continue;
        if (from.startsWith('file://')) assets.push({ relativePath: to, copyFrom: fileUrlToPath(from) });
        else assets.push({ relativePath: to, data: (await fetchAsset(from, api)).buffer });
      }
      const { url: _preview, sourceUrl: _original, previewPath: _previous, ...kept } = item as MediaItem & { previewPath?: string };
      mediaItems.push({ ...kept, path: originalPath, previewPath });
      continue;
    }
    const { buffer, mime } = await fetchAsset(item.url, api);
    const storageName = item.type === 'video' && item.sourceUrl && item.url !== item.sourceUrl
      ? `${item.name.replace(/\.[^/.]+$/, '') || item.name}.mp4`
      : item.name;
    const ext = resolveExtension(storageName, mime, item.type === 'video' ? 'mp4' : item.type === 'audio' ? 'mp3' : 'png');
    const fallbackPath = buildMediaPath(item, ext, i);
    const path = applyNamingTemplate(fallbackPath, tokens);
    assets.push({ relativePath: path, data: buffer });
    const { url, ...rest } = item;
    mediaItems.push({ ...rest, path });
  }

  for (let i = 0; i < snapshot.references.length; i++) {
    const reference = snapshot.references[i];
    const { imageUrl, imageVersions, multiAngleUrls, swimsuitBaseUrl, outfits, ...rest } = reference;
    const versionList = (imageVersions || []).filter(Boolean);
    if (imageUrl && !versionList.includes(imageUrl)) {
      versionList.push(imageUrl);
    }
    let imageVersionPaths: string[] | undefined = undefined;
    let imagePath: string | null = null;
    if (versionList.length > 0) {
      imageVersionPaths = [];
      for (let v = 0; v < versionList.length; v++) {
        const versionUrl = versionList[v];
        const { buffer, path } = await fetchAssetUnlessUnchanged(versionUrl, api, folderPath, ledger, (mime) => {
          const ext = resolveExtension(reference.name || 'reference', mime, 'png');
          const fallbackPath = buildReferenceVersionPath(reference, ext, i, v);
          return applyNamingTemplate(fallbackPath, {
            ...baseTokens,
            type: reference.type,
            name: reference.name,
            id: reference.id,
            version: v + 1,
          });
        });
        if (buffer) assets.push({ relativePath: path, data: buffer });
        imageVersionPaths.push(path);
      }
      const selectedIndex = reference.selectedVersionIndex ?? imageVersionPaths.length - 1;
      imagePath = imageVersionPaths[selectedIndex] || imageVersionPaths[imageVersionPaths.length - 1] || null;
    }

    let multiAnglePaths: string[] | undefined = undefined;
    if (multiAngleUrls && multiAngleUrls.length > 0) {
      multiAnglePaths = [];
      for (let a = 0; a < multiAngleUrls.length; a++) {
        const angleUrl = multiAngleUrls[a];
        const { buffer, path } = await fetchAssetUnlessUnchanged(angleUrl, api, folderPath, ledger, (mime) => {
          const ext = resolveExtension(`${reference.name || 'reference'}_angle_${a + 1}`, mime, 'png');
          const fallbackPath = buildReferenceAnglePath(reference, ext, i, a);
          return applyNamingTemplate(fallbackPath, {
            ...baseTokens,
            type: 'reference_angle',
            name: reference.name,
            id: reference.id,
            version: a + 1,
          });
        });
        if (buffer) assets.push({ relativePath: path, data: buffer });
        multiAnglePaths.push(path);
      }
    }

    // The Look tab pictures are written to files like the angles; left inline they made every save carry about 1 MB of text each.
    const persistSheetPicture = async (url: string | undefined, key: string): Promise<string | undefined> => {
      if (!url) return undefined;
      const { buffer, path } = await fetchAssetUnlessUnchanged(url, api, folderPath, ledger, (mime) => (
        buildReferenceSheetPath(reference, resolveExtension(`${reference.name || 'reference'}_${key}`, mime, 'png'), i, key)
      ));
      if (buffer) assets.push({ relativePath: path, data: buffer });
      return path;
    };
    // The reference sheet and the creature workshop pictures are written to files too.
    const sheetUrl = reference.characterSheetUrl ? await persistSheetPicture(reference.characterSheetUrl, 'sheet') : undefined;
    let sheetUrlVersions: string[] | undefined;
    if (reference.characterSheetVersions) {
      sheetUrlVersions = [];
      for (let v = 0; v < reference.characterSheetVersions.length; v++) {
        const saved = reference.characterSheetVersions[v] === reference.characterSheetUrl
          ? sheetUrl
          : await persistSheetPicture(reference.characterSheetVersions[v], `sheet_v${v + 1}`);
        if (saved) sheetUrlVersions.push(saved);
      }
    }
    let creaturePictures: ReferenceItem['creature'] = undefined;
    if (reference.creature) {
      const creature = reference.creature;
      creaturePictures = {
        ...creature,
        clayUrl: await persistSheetPicture(creature.clayUrl, 'creature_clay'),
        claySheetUrl: await persistSheetPicture(creature.claySheetUrl, 'creature_clay_sheet'),
        faceUrl: await persistSheetPicture(creature.faceUrl, 'creature_face'),
        finalUrl: await persistSheetPicture(creature.finalUrl, 'creature_final'),
      };
      if (creature.materials) {
        creaturePictures.materials = [];
        for (const material of creature.materials) {
          creaturePictures.materials.push({ ...material, url: await persistSheetPicture(material.url, `creature_material_${material.id}`) });
        }
      }
    }
    let sheetTurnarounds: ReferenceItem['turnaroundUrls'] = undefined;
    if (reference.turnaroundUrls) {
      sheetTurnarounds = {};
      for (const view of TURNAROUND_KEYS) {
        const saved = await persistSheetPicture(reference.turnaroundUrls[view], `turnaround_${view}`);
        if (saved) sheetTurnarounds[view] = saved;
      }
    }
    let sheetExpressions: ReferenceItem['expressionSet'] = undefined;
    if (reference.expressionSet) {
      sheetExpressions = [];
      for (const item of reference.expressionSet) {
        sheetExpressions.push({ ...item, url: (await persistSheetPicture(item.url, `expression_${item.id}`)) || '' });
      }
    }
    let sheetPoses: ReferenceItem['poseSet'] = undefined;
    if (reference.poseSet) {
      sheetPoses = [];
      for (const item of reference.poseSet) {
        sheetPoses.push({ ...item, url: (await persistSheetPicture(item.url, `pose_${item.id}`)) || '' });
      }
    }
    let sheetSwatches: ReferenceItem['materialSwatches'] = undefined;
    if (reference.materialSwatches) {
      sheetSwatches = [];
      for (const item of reference.materialSwatches) {
        sheetSwatches.push({ ...item, url: (await persistSheetPicture(item.url, `swatch_${item.id}`)) || '' });
      }
    }
    const sheetScaleReference = await persistSheetPicture(reference.scaleReferenceUrl, 'scale_reference');

    let swimsuitBasePath: string | null = null;
    if (swimsuitBaseUrl) {
      const { buffer, mime } = await fetchAsset(swimsuitBaseUrl, api);
      const ext = resolveExtension(`${reference.name || 'reference'}_swimsuit_base`, mime, 'png');
      const fallbackPath = buildReferenceSwimsuitBasePath(reference, ext, i);
      swimsuitBasePath = applyNamingTemplate(fallbackPath, {
        ...baseTokens,
        type: 'reference_outfit_base',
        name: `${reference.name || 'reference'} swimsuit base`,
        id: reference.id,
        version: 1,
      });
      assets.push({ relativePath: swimsuitBasePath, data: buffer });
    }

    let savedOutfits: ProjectCharacterOutfitRecord[] | undefined = undefined;
    if (outfits && outfits.length > 0) {
      savedOutfits = [];
      for (let o = 0; o < outfits.length; o++) {
        const outfit = outfits[o];
        const { imageUrl: outfitImageUrl, clothingReferenceUrls, garmentPieces, multiAngleUrls: outfitMultiAngleUrls, ...outfitRest } = outfit;

        let outfitImagePath: string | null = null;
        if (outfitImageUrl) {
          const { buffer, path } = await fetchAssetUnlessUnchanged(outfitImageUrl, api, folderPath, ledger, (mime) => {
            const ext = resolveExtension(`${outfit.name || `outfit_${o + 1}`}`, mime, 'png');
            return applyNamingTemplate(buildOutfitImagePath(reference, outfit, ext, i, o), {
              ...baseTokens,
              type: 'reference_outfit',
              name: `${reference.name || 'reference'} ${outfit.name || `outfit ${o + 1}`}`,
              id: outfit.id,
              version: 1,
            });
          });
          outfitImagePath = path;
          if (buffer) assets.push({ relativePath: path, data: buffer });
        }

        let clothingReferencePaths: string[] | undefined = undefined;
        if (clothingReferenceUrls && clothingReferenceUrls.length > 0) {
          clothingReferencePaths = [];
          for (let r = 0; r < clothingReferenceUrls.length; r++) {
            const refUrl = clothingReferenceUrls[r];
            const { buffer, mime } = await fetchAsset(refUrl, api);
            const ext = resolveExtension(`${outfit.name || `outfit_${o + 1}`}_ref_${r + 1}`, mime, 'png');
            const refPath = applyNamingTemplate(buildOutfitReferencePath(reference, outfit, ext, i, o, r), {
              ...baseTokens,
              type: 'reference_outfit_ref',
              name: `${outfit.name || `outfit ${o + 1}`} ref ${r + 1}`,
              id: outfit.id,
              version: r + 1,
            });
            assets.push({ relativePath: refPath, data: buffer });
            clothingReferencePaths.push(refPath);
          }
        }

        let outfitMultiAnglePaths: string[] | undefined = undefined;
        if (outfitMultiAngleUrls && outfitMultiAngleUrls.length > 0) {
          outfitMultiAnglePaths = [];
          for (let a = 0; a < outfitMultiAngleUrls.length; a++) {
            const angleUrl = outfitMultiAngleUrls[a];
            const { buffer, mime } = await fetchAsset(angleUrl, api);
            const ext = resolveExtension(`${outfit.name || `outfit_${o + 1}`}_angle_${a + 1}`, mime, 'png');
            const anglePath = applyNamingTemplate(buildOutfitAnglePath(reference, outfit, ext, i, o, a), {
              ...baseTokens,
              type: 'reference_outfit_angle',
              name: `${outfit.name || `outfit ${o + 1}`} angle ${a + 1}`,
              id: outfit.id,
              version: a + 1,
            });
            assets.push({ relativePath: anglePath, data: buffer });
            outfitMultiAnglePaths.push(anglePath);
          }
        }

        let savedGarmentPieces: ProjectOutfitGarmentPieceRecord[] | undefined = undefined;
        if (garmentPieces && garmentPieces.length > 0) {
          savedGarmentPieces = [];
          for (const piece of garmentPieces) {
            const { referenceUrls, imageUrl: pieceImageUrl, ...pieceRest } = piece;
            let pieceImagePath: string | null = null;
            if (pieceImageUrl) {
              const { buffer, mime } = await fetchAsset(pieceImageUrl, api);
              const ext = resolveExtension(`${piece.name || piece.category || 'piece'}`, mime, 'png');
              pieceImagePath = applyNamingTemplate(buildGarmentPieceImagePath(reference, outfit, piece, ext, i, o), {
                ...baseTokens,
                type: 'reference_outfit_garment',
                name: `${outfit.name || `outfit ${o + 1}`} ${piece.name || piece.category || 'piece'}`,
                id: piece.id,
                version: 1,
              });
              assets.push({ relativePath: pieceImagePath, data: buffer });
            }

            let referencePaths: string[] | undefined = undefined;
            if (referenceUrls && referenceUrls.length > 0) {
              referencePaths = [];
              for (let r = 0; r < referenceUrls.length; r++) {
                const refUrl = referenceUrls[r];
                const { buffer, mime } = await fetchAsset(refUrl, api);
                const ext = resolveExtension(`${piece.name || piece.category || 'piece'}_ref_${r + 1}`, mime, 'png');
                const refPath = applyNamingTemplate(buildGarmentPieceReferencePath(reference, outfit, piece, ext, i, o, r), {
                  ...baseTokens,
                  type: 'reference_outfit_garment_ref',
                  name: `${piece.name || piece.category || 'piece'} ref ${r + 1}`,
                  id: piece.id,
                  version: r + 1,
                });
                assets.push({ relativePath: refPath, data: buffer });
                referencePaths.push(refPath);
              }
            }

            savedGarmentPieces.push({
              ...pieceRest,
              imagePath: pieceImagePath,
              referencePaths,
            });
          }
        }

        savedOutfits.push({
          ...outfitRest,
          imagePath: outfitImagePath,
          clothingReferencePaths,
          garmentPieces: savedGarmentPieces,
          multiAnglePaths: outfitMultiAnglePaths,
          multiAngleMeta: restoreAngleMetadata(outfitRest.multiAngleMeta, outfitMultiAnglePaths || []),
        });
      }
    }

    references.push({
      ...rest,
      isGenerating: false,
      isGeneratingAngles: false,
      isGeneratingOutfits: false,
      isGeneratingSheet: false,
      creatureBusyStep: null,
      ...(sheetUrl ? { characterSheetUrl: sheetUrl } : {}),
      ...(sheetUrlVersions ? { characterSheetVersions: sheetUrlVersions } : {}),
      ...(creaturePictures ? { creature: creaturePictures } : {}),
      ...(rest.ageVariants ? { ageVariants: await persistCharacterAgeVariants(rest.ageVariants) } : {}),
      imagePath,
      imageVersionPaths,
      multiAnglePaths,
      multiAngleMeta: restoreAngleMetadata(rest.multiAngleMeta, multiAnglePaths || []),
      swimsuitBasePath,
      outfits: savedOutfits,
      ...(sheetTurnarounds ? { turnaroundUrls: sheetTurnarounds } : {}),
      ...(sheetExpressions ? { expressionSet: sheetExpressions } : {}),
      ...(sheetPoses ? { poseSet: sheetPoses } : {}),
      ...(sheetSwatches ? { materialSwatches: sheetSwatches } : {}),
      ...(sheetScaleReference !== undefined ? { scaleReferenceUrl: sheetScaleReference } : {}),
    });
  }

  for (let i = 0; i < snapshot.avatars.length; i++) {
    const avatar = snapshot.avatars[i];
    if (!avatar.imageUrl) {
      avatars.push({ ...avatar, imagePath: null });
      continue;
    }
    const { buffer, mime } = await fetchAsset(avatar.imageUrl, api);
    const ext = resolveExtension(avatar.name || 'avatar', mime, 'png');
    const fallbackPath = buildAvatarPath(avatar, ext, i);
    const path = applyNamingTemplate(fallbackPath, {
      ...baseTokens,
      type: 'avatar',
      name: avatar.name,
      id: avatar.id,
      version: i + 1,
    });
    assets.push({ relativePath: path, data: buffer });
    const { imageUrl, ...rest } = avatar;
    avatars.push({ ...rest, imagePath: path });
  }

  let posterPath: string | null = null;
  if (snapshot.storyBible.posterUrl) {
    const { buffer, mime } = await fetchAsset(snapshot.storyBible.posterUrl, api);
    const ext = resolveExtension('poster', mime, 'png');
    const fallbackPath = buildPosterPath(snapshot.storyBible).replace(/\.png$/, `.${ext}`);
    posterPath = applyNamingTemplate(fallbackPath, {
      ...baseTokens,
      type: 'poster',
      name: snapshot.storyBible.title || 'poster',
      version: 1,
    });
    assets.push({ relativePath: posterPath, data: buffer });
  }

  let moodboard: StoryBible['moodboard'] | undefined = undefined;
  if (snapshot.storyBible.moodboard && snapshot.storyBible.moodboard.length > 0) {
    moodboard = [];
    for (let i = 0; i < snapshot.storyBible.moodboard.length; i++) {
      const entry = snapshot.storyBible.moodboard[i];
      if (!entry?.url) continue;
      const { buffer, mime } = await fetchAsset(entry.url, api);
      const ext = resolveExtension(entry.id || `moodboard_${i + 1}`, mime, 'png');
      const fallbackPath = buildMoodboardPath(entry.id || `moodboard_${i + 1}`, ext, i);
      const path = applyNamingTemplate(fallbackPath, {
        ...baseTokens,
        type: 'moodboard',
        name: entry.id || `moodboard_${i + 1}`,
        version: i + 1,
      });
      assets.push({ relativePath: path, data: buffer });
      moodboard.push({ id: entry.id || `mood-${i + 1}`, url: path });
    }
  }

  // Handle categorized moodboard
  let categorizedMoodboard: StoryBible['categorizedMoodboard'] | undefined = undefined;
  if (snapshot.storyBible.categorizedMoodboard) {
    const catMoodboard = snapshot.storyBible.categorizedMoodboard;
    const savedItems = [];
    for (let i = 0; i < catMoodboard.items.length; i++) {
      const item = catMoodboard.items[i];
      if (!item) continue;
      if (item.kind === 'text' || !item.url) {
        savedItems.push(item);
        continue;
      }
      // Skip if already a relative path (already saved)
      if (!/^https?:|^data:|^blob:|^file:/.test(item.url)) {
        savedItems.push(item);
        continue;
      }
      const { buffer, mime } = await fetchAsset(item.url, api);
      const ext = resolveExtension(item.label || `moodboard_cat_${i + 1}`, mime, 'png');
      const fallbackPath = `media/images/moodboard/${sanitizeName(item.categoryId) || 'uncategorized'}/${sanitizeName(item.id) || `item_${i + 1}`}.${ext}`;
      const path = applyNamingTemplate(fallbackPath, {
        ...baseTokens,
        type: 'moodboard_categorized',
        name: item.label || `item_${i + 1}`,
        version: i + 1,
      });
      assets.push({ relativePath: path, data: buffer });
      savedItems.push({ ...item, url: path });
    }
    categorizedMoodboard = {
      categories: catMoodboard.categories,
      items: savedItems,
    };
  }

  if (snapshot.projectHub?.shotPrompts) {
    for (const shot of snapshot.projectHub.shotPrompts) {
      const {
        imageUrl,
        imageVersions,
        videoUrl,
        videoVersions,
        sketchUrl,
        startFrameUrl,
        endFrameUrl,
        previousStartFrameUrl,
        voiceoverUrl,
        motionReferenceUrl,
        openPoseSourceUrl,
        openPoseReferenceUrl,
        isGenerating,
        isEditing,
        isSketching,
        isFilming,
        voiceoverIsGenerating,
        contextReferences,
        ...rest
      } = shot;

      const record: ProjectShotRecord = { ...rest };
      // A loaded shot still carries the paths it was loaded from. A frame that was cleared since must not come back on the next open.
      delete record.startFramePath;
      delete record.endFramePath;
      delete record.previousStartFramePath;

      const imageVersionList = (imageVersions || []).filter(Boolean);
      if (imageUrl && !imageVersionList.includes(imageUrl)) {
        imageVersionList.push(imageUrl);
      }
      if (imageVersionList.length > 0) {
        record.imageVersionPaths = [];
        for (let v = 0; v < imageVersionList.length; v++) {
          const versionUrl = imageVersionList[v];
          const { buffer, path } = await fetchAssetUnlessUnchanged(versionUrl, api, folderPath, ledger, (mime) => {
            const ext = resolveExtension(`shot_${shot.shot}_image`, mime, 'png');
            const fallbackPath = buildStoryboardImageVersionPath(shot.shot, ext, v);
            return applyNamingTemplate(fallbackPath, {
              ...baseTokens,
              type: 'storyboard_image',
              shot: shot.shot,
              scene: shot.shot,
              name: `shot_${shot.shot}`,
              version: v + 1,
            });
          });
          if (buffer) assets.push({ relativePath: path, data: buffer });
          record.imageVersionPaths.push(path);
        }
        const selectedIndex = shot.selectedVersionIndex ?? record.imageVersionPaths.length - 1;
        record.imagePath = record.imageVersionPaths[selectedIndex] || record.imageVersionPaths[record.imageVersionPaths.length - 1] || null;
      }

      if (sketchUrl) {
        const { buffer, mime } = await fetchAsset(sketchUrl, api);
        const ext = resolveExtension(`shot_${shot.shot}_sketch`, mime, 'png');
        const fallbackPath = buildStoryboardSketchPath(shot.shot, ext);
        const path = applyNamingTemplate(fallbackPath, {
          ...baseTokens,
          type: 'storyboard_sketch',
          shot: shot.shot,
          scene: shot.shot,
          name: `shot_${shot.shot}`,
          version: 1,
        });
        assets.push({ relativePath: path, data: buffer });
        record.sketchPath = path;
      }

      if (startFrameUrl) {
        const { buffer, mime } = await fetchAsset(startFrameUrl, api);
        const ext = resolveExtension(`shot_${shot.shot}_start_frame`, mime, 'png');
        const fallbackPath = buildStoryboardStartFramePath(shot.shot, ext);
        const path = applyNamingTemplate(fallbackPath, {
          ...baseTokens,
          type: 'storyboard_start_frame',
          shot: shot.shot,
          scene: shot.shot,
          name: `shot_${shot.shot}`,
          version: 1,
        });
        assets.push({ relativePath: path, data: buffer });
        record.startFramePath = path;
      }

      if (endFrameUrl) {
        const { buffer, mime } = await fetchAsset(endFrameUrl, api);
        const ext = resolveExtension(`shot_${shot.shot}_end_frame`, mime, 'png');
        const fallbackPath = buildStoryboardEndFramePath(shot.shot, ext);
        const path = applyNamingTemplate(fallbackPath, {
          ...baseTokens,
          type: 'storyboard_end_frame',
          shot: shot.shot,
          scene: shot.shot,
          name: `shot_${shot.shot}`,
          version: 1,
        });
        assets.push({ relativePath: path, data: buffer });
        record.endFramePath = path;
      }

      if (previousStartFrameUrl) {
        const { buffer, mime } = await fetchAsset(previousStartFrameUrl, api);
        const ext = resolveExtension(`shot_${shot.shot}_previous_start_frame`, mime, 'png');
        const path = buildStoryboardStartFramePath(shot.shot, ext).replace(/(\.[^./]+)$/, '_before_chain$1');
        assets.push({ relativePath: path, data: buffer });
        record.previousStartFramePath = path;
      }

      const videoVersionList = savableVideoVersions(videoUrl, videoVersions);
      if (videoVersionList.length > 0) {
        record.videoVersionPaths = [];
        for (let v = 0; v < videoVersionList.length; v++) {
          const versionUrl = videoVersionList[v];
          const { buffer, path } = await fetchAssetUnlessUnchanged(versionUrl, api, folderPath, ledger, (mime) => {
            const ext = resolveExtension(`shot_${shot.shot}_video`, mime, 'mp4');
            const fallbackPath = videoVersionList.length === 1
              ? buildStoryboardVideoPath(shot.shot, ext)
              : buildStoryboardVideoVersionPath(shot.shot, ext, v);
            return applyNamingTemplate(fallbackPath, {
              ...baseTokens,
              type: 'storyboard_video',
              shot: shot.shot,
              scene: shot.shot,
              name: `shot_${shot.shot}`,
              version: v + 1,
            });
          });
          if (buffer) assets.push({ relativePath: path, data: buffer });
          record.videoVersionPaths.push(path);
        }
        // The clip in use decides: a take that could not be saved would otherwise shift the numbers.
        const inUse = videoUrl ? videoVersionList.indexOf(videoUrl) : -1;
        const selectedIndex = inUse >= 0 ? inUse : shot.selectedVideoIndex ?? record.videoVersionPaths.length - 1;
        if (inUse >= 0 && record.selectedVideoIndex !== undefined) record.selectedVideoIndex = inUse;
        record.videoPath = record.videoVersionPaths[selectedIndex]
          || record.videoVersionPaths[record.videoVersionPaths.length - 1]
          || null;
      }

      if (voiceoverUrl) {
        const { buffer, mime } = await fetchAsset(voiceoverUrl, api);
        const ext = resolveExtension(`shot_${shot.shot}_voice`, mime, 'mp3');
        const fallbackPath = buildStoryboardVoicePath(shot.shot, ext);
        const path = applyNamingTemplate(fallbackPath, {
          ...baseTokens,
          type: 'storyboard_voice',
          shot: shot.shot,
          scene: shot.shot,
          name: `shot_${shot.shot}`,
          version: 1,
        });
        assets.push({ relativePath: path, data: buffer });
        record.voiceoverPath = path;
      }

      if (motionReferenceUrl) {
        const { buffer, mime } = await fetchAsset(motionReferenceUrl, api);
        const ext = resolveExtension(`shot_${shot.shot}_motion_ref`, mime, 'mp4');
        const fallbackPath = buildStoryboardMotionRefPath(shot.shot, ext);
        const path = applyNamingTemplate(fallbackPath, {
          ...baseTokens,
          type: 'storyboard_motion_ref',
          shot: shot.shot,
          scene: shot.shot,
          name: `shot_${shot.shot}`,
          version: 1,
        });
        assets.push({ relativePath: path, data: buffer });
        record.motionReferencePath = path;
      }

      if (openPoseSourceUrl) {
        const { buffer, mime } = await fetchAsset(openPoseSourceUrl, api);
        const ext = resolveExtension(`shot_${shot.shot}_openpose_source`, mime, 'png');
        const fallbackPath = buildStoryboardOpenPoseSourcePath(shot.shot, ext);
        const path = applyNamingTemplate(fallbackPath, {
          ...baseTokens,
          type: 'storyboard_openpose_source',
          shot: shot.shot,
          scene: shot.shot,
          name: `shot_${shot.shot}`,
          version: 1,
        });
        assets.push({ relativePath: path, data: buffer });
        record.openPoseSourcePath = path;
      }

      if (openPoseReferenceUrl) {
        const { buffer, mime } = await fetchAsset(openPoseReferenceUrl, api);
        const ext = resolveExtension(`shot_${shot.shot}_openpose`, mime, 'png');
        const fallbackPath = buildStoryboardOpenPosePath(shot.shot, ext);
        const path = applyNamingTemplate(fallbackPath, {
          ...baseTokens,
          type: 'storyboard_openpose',
          shot: shot.shot,
          scene: shot.shot,
          name: `shot_${shot.shot}`,
          version: 1,
        });
        assets.push({ relativePath: path, data: buffer });
        record.openPoseReferencePath = path;
      }

      if (contextReferences && contextReferences.length > 0) {
        record.contextReferences = [];
        for (let i = 0; i < contextReferences.length; i++) {
          const ctx = contextReferences[i];
          const { imageUrl: ctxImageUrl, ...ctxRest } = ctx;
          const ctxRecord: ProjectShotContextReferenceRecord = { ...ctxRest, imagePath: null };
          if (ctxImageUrl) {
            const stored = await storeContextPicture(ctxImageUrl, ctx.name || `context_${i + 1}`);
            if (stored.buffer && !pushedContextPaths.has(stored.path)) {
              pushedContextPaths.add(stored.path);
              assets.push({ relativePath: stored.path, data: stored.buffer });
            }
            ctxRecord.imagePath = stored.path;
          }
          record.contextReferences.push(ctxRecord);
        }
      }

      // The out-of-date baseline follows the paths the saver chose for the picture and the clip (see shotIdentity.baselineForSavedPaths).
      const savedBaseline = baselineForSavedPaths((record as { mediaBaseline?: ShotTracking }).mediaBaseline, { imagePath: record.imagePath, videoPath: record.videoPath });
      if (savedBaseline) (record as { mediaBaseline?: ShotTracking }).mediaBaseline = savedBaseline; else delete (record as { mediaBaseline?: ShotTracking }).mediaBaseline;
      projectHub?.shotPrompts.push(record);
    }
  }

  let reviewData: ReviewData | undefined = snapshot.reviewData ? { ...snapshot.reviewData } : undefined;
  if (reviewData?.shotAnnotations && reviewData.shotAnnotations.length > 0) {
    const nextAnnotations: ShotAnnotation[] = [];
    for (const annotation of reviewData.shotAnnotations) {
      if (!annotation.imageUrl) {
        nextAnnotations.push(annotation);
        continue;
      }
      const { buffer, mime } = await fetchAsset(annotation.imageUrl, api);
      const ext = resolveExtension(`shot_${annotation.shotNumber}_${annotation.assetType}`, mime, 'png');
      const fallbackPath = buildAnnotationPath(annotation.shotNumber, annotation.assetType, annotation.id, ext);
      const path = applyNamingTemplate(fallbackPath, {
        ...baseTokens,
        type: 'review_annotation',
        shot: annotation.shotNumber,
        scene: annotation.shotNumber,
        name: annotation.assetLabel,
        version: 1,
      });
      assets.push({ relativePath: path, data: buffer });
      const { imageUrl, ...rest } = annotation;
      nextAnnotations.push({ ...rest, imagePath: path });
    }
    reviewData = { ...reviewData, shotAnnotations: nextAnnotations };
  }

  assets.push({
    relativePath: 'scripts/script.txt',
    data: snapshot.storyBible.script || '',
    encoding: 'utf8',
  });

  const extraAssetsInMemory = snapshot.storyBible.extraAssets ? await persistMarketingImages(snapshot.storyBible.extraAssets) : undefined;
  // Extra assets (marketing) pictures are files like the poster and the moodboard; project.json keeps only the relative path
  // in the same field (imageUrl, imageVersions), which the loader turns back into a picture. Old projects hold data: urls there.
  const extraAssets = extraAssetsInMemory
    ? {
      ...extraAssetsInMemory,
      assets: await Promise.all((extraAssetsInMemory.assets || []).map(async (asset, assetIndex) => {
        const written = new Map<string, string>();
        const store = async (url: string, tag: string): Promise<string> => {
          if (!url || /^https?:/.test(url)) return url;
          const known = written.get(url);
          if (known) return known;
          if (!/^(data:|blob:|file:)/.test(url)) return url; // already a path inside the project
          const { buffer, path } = await fetchAssetUnlessUnchanged(url, api, folderPath, ledger, (mime) => {
            const ext = resolveExtension(asset.name || 'extra_asset', mime, 'png');
            const safeName = sanitizeName(asset.name || '') || `asset_${assetIndex + 1}`;
            const safeId = sanitizeName(asset.id || '') || `${assetIndex + 1}`;
            return applyNamingTemplate(`media/images/extra_assets/${safeName}_${safeId}_${tag}.${ext}`, {
              ...baseTokens, type: 'extra_asset', name: asset.name, id: asset.id, version: assetIndex + 1,
            });
          });
          if (buffer) assets.push({ relativePath: path, data: buffer });
          written.set(url, path);
          return path;
        };
        const versions = asset.imageVersions ? await Promise.all(asset.imageVersions.map((url, v) => store(url, `v${v + 1}`))) : undefined;
        const imageUrl = asset.imageUrl ? await store(asset.imageUrl, 'main') : undefined;
        return { ...asset, ...(imageUrl !== undefined ? { imageUrl } : {}), ...(versions ? { imageVersions: versions } : {}) };
      })),
    }
    : undefined;
  const storyBible = (() => {
    let next = extraAssets ? { ...snapshot.storyBible, extraAssets } : snapshot.storyBible;
    if (posterPath) {
      next = { ...next, posterUrl: posterPath };
    }
    if (moodboard) {
      next = { ...next, moodboard };
    }
    if (categorizedMoodboard) {
      next = { ...next, categorizedMoodboard };
    }
    return next;
  })();

  const knownProjectFile: ProjectFile = {
    version: PROJECT_SCHEMA_VERSION,
    name: projectName,
    savedAt,
    storyBible,
    collaboration: snapshot.collaboration,
    sync: snapshot.sync,
    references,
    avatars,
    mediaItems,
    timelineClips: snapshot.timelineClips,
    timelineTracks: snapshot.timelineTracks,
    sequenceMarkers: snapshot.sequenceMarkers,
    moduleExtras: snapshot.moduleExtras && Object.keys(snapshot.moduleExtras).length ? snapshot.moduleExtras : undefined,
    waveformCache: snapshot.waveformCache,
    projectHub,
    reviewData,
    namingTemplates: snapshot.namingTemplates,
    usageLedger: snapshot.usageLedger,
    costSettings: snapshot.costSettings,
    nodeGraph: snapshot.nodeGraph,
    designCanvas: snapshot.designCanvas,
    setDesign: snapshot.setDesign,
    sceneMap: snapshot.sceneMap,
    previs: snapshot.previs,
    sceneWall: snapshot.sceneWall,
    worldGen: snapshot.worldGen,
    cueTimeline: snapshot.cueTimeline,
    choreography: snapshot.choreography,
    auteurScript: snapshot.auteurScript,
  };
  // Keys this build does not know (added by a newer build) are written back unchanged instead of being dropped.
  const passthrough = recalledPassthrough(folderPath) ?? (carryUnknownKeysFrom ? recalledPassthrough(carryUnknownKeysFrom) : undefined);
  const projectFile = applyPassthrough(knownProjectFile as unknown as Record<string, unknown>, passthrough) as unknown as ProjectFile;

  // Say so when a picture is left inside project.json (a field the saver does not know). The save goes ahead as it is.
  const inlineData = summarizeInlineData(findInlinePictureData(projectFile));
  if (inlineData) console.warn(`[project save] ${describeInlineData(inlineData)}`);

  await api.saveProject({ folderPath, project: projectFile, assets });
  if (passthrough && !recalledPassthrough(folderPath)) rememberPassthrough(folderPath, passthrough);
  // Only now are the embedded images known to be on disk.
  ledger.commit();
  return { savedAt, inlineData };
};

export const loadProjectFromFolder = async (folderPath: string) => {
  const api = ensureProjectApi();
  const resolvedFolderPath = resolveProjectFolderPath(folderPath);
  const loaded = (await api.loadProject({ folderPath: resolvedFolderPath })) as {
    project: ProjectLoadResult;
    recovery?: ProjectRecoveryInfo | null;
  };
  const { recovery } = loaded;
  const schemaStatus: SchemaStatus = checkSchemaVersion(readFileVersion(loaded.project));
  // A newer file is opened as it is (read-only in the app); an older one is brought up to date step by step.
  const project = (schemaStatus.state === 'ok'
    ? runMigrations(loaded.project as unknown as Record<string, unknown>).project
    : loaded.project) as unknown as ProjectLoadResult;
  const passthrough = extractPassthrough(loaded.project);
  rememberPassthrough(folderPath, passthrough);
  rememberPassthrough(resolvedFolderPath, passthrough);
  const resolveAssetUrl = (value?: string | null) => {
    if (!value) return null;
    if (/^https?:|^data:|^file:/.test(value)) return value;
    return toFileUrl(resolvedFolderPath, value);
  };

  const mediaItems = (project.mediaItems || []).map((item) => {
    const original = item.path ? toFileUrl(resolvedFolderPath, item.path) : '';
    if (item.proxyPreview && item.previewPath) {
      return { ...item, url: toFileUrl(resolvedFolderPath, item.previewPath), sourceUrl: original };
    }
    return { ...item, url: original };
  });
  const mediaById = new Map(mediaItems.map((item) => [item.id, item]));

  // A character with only an old ElevenLabs voice id gets the matching locked voice, so every page sees one voice record (plan 55).
  const references = migrateCharacterVoices((project.references || []).map((ref) => {
    const imageVersions = (ref.imageVersionPaths || [])
      .map((path) => resolveAssetUrl(path) || null)
      .filter((value): value is string => Boolean(value));
    let imageUrl = ref.imagePath ? toFileUrl(resolvedFolderPath, ref.imagePath) : null;
    if (!imageUrl && imageVersions.length > 0) {
      const idx = ref.selectedVersionIndex ?? imageVersions.length - 1;
      imageUrl = imageVersions[idx] || imageVersions[imageVersions.length - 1];
    }
    if (imageUrl && imageVersions.length === 0) {
      imageVersions.push(imageUrl);
    }
    const multiAngleUrls = (ref.multiAnglePaths || [])
      .map((path) => resolveAssetUrl(path) || null)
      .filter((value): value is string => Boolean(value));
    const outfits = (ref.outfits || []).map((outfit) => {
      const garmentPieces = (outfit.garmentPieces || []).map((piece) => ({
        ...piece,
        imageUrl: resolveAssetUrl(piece.imagePath || null) || undefined,
        referenceUrls: (piece.referencePaths || [])
          .map((path) => resolveAssetUrl(path) || null)
          .filter((value): value is string => Boolean(value)),
      }));
      return {
        ...outfit,
        imageUrl: resolveAssetUrl(outfit.imagePath || null) || undefined,
        clothingReferenceUrls: (outfit.clothingReferencePaths || [])
          .map((path) => resolveAssetUrl(path) || null)
          .filter((value): value is string => Boolean(value)),
        garmentPieces,
        multiAngleUrls: (outfit.multiAnglePaths || [])
          .map((path) => resolveAssetUrl(path) || null)
          .filter((value): value is string => Boolean(value)),
        multiAngleMeta: restoreAngleMetadata(outfit.multiAngleMeta, (outfit.multiAnglePaths || []).map(path => resolveAssetUrl(path) || '').filter(Boolean)),
      };
    });
    return {
      ...ref,
      // A locked voice read from a file is checked, so a damaged or hand-edited project cannot break the Voice page.
      ...(ref.voiceProfile ? { voiceProfile: sanitizeProfile(ref.voiceProfile) } : {}),
      imageUrl,
      imageVersions: imageVersions.length > 0 ? imageVersions : undefined,
      multiAngleUrls: multiAngleUrls.length > 0 ? multiAngleUrls : undefined,
      multiAngleMeta: restoreAngleMetadata(ref.multiAngleMeta, multiAngleUrls),
      swimsuitBaseUrl: resolveAssetUrl(ref.swimsuitBasePath || null) || undefined,
      outfits,
      // Look tab pictures are saved as files; older projects hold them inline (data: urls), which resolveAssetUrl passes through.
      ...(ref.turnaroundUrls ? {
        turnaroundUrls: Object.fromEntries(
          TURNAROUND_KEYS
            .map((view) => [view, resolveAssetUrl(ref.turnaroundUrls?.[view] || null) || undefined] as const)
            .filter(([, url]) => Boolean(url)),
        ),
      } : {}),
      ...(ref.expressionSet ? { expressionSet: ref.expressionSet.map((item) => ({ ...item, url: resolveAssetUrl(item.url) || '' })) } : {}),
      ...(ref.poseSet ? { poseSet: ref.poseSet.map((item) => ({ ...item, url: resolveAssetUrl(item.url) || '' })) } : {}),
      ...(ref.materialSwatches ? { materialSwatches: ref.materialSwatches.map((item) => ({ ...item, url: resolveAssetUrl(item.url) || '' })) } : {}),
      ...(ref.scaleReferenceUrl ? { scaleReferenceUrl: resolveAssetUrl(ref.scaleReferenceUrl) || undefined } : {}),
      ...(ref.characterSheetUrl ? { characterSheetUrl: resolveAssetUrl(ref.characterSheetUrl) || undefined } : {}),
      ...(ref.characterSheetVersions ? { characterSheetVersions: ref.characterSheetVersions.map((url) => resolveAssetUrl(url) || '').filter(Boolean) } : {}),
      ...(ref.creature ? {
        creature: {
          ...ref.creature,
          clayUrl: resolveAssetUrl(ref.creature.clayUrl || null) || undefined,
          claySheetUrl: resolveAssetUrl(ref.creature.claySheetUrl || null) || undefined,
          faceUrl: resolveAssetUrl(ref.creature.faceUrl || null) || undefined,
          finalUrl: resolveAssetUrl(ref.creature.finalUrl || null) || undefined,
          materials: ref.creature.materials?.map((item) => ({ ...item, url: resolveAssetUrl(item.url || null) || undefined })),
        },
      } : {}),
    };
  }));

  const avatars = (project.avatars || []).map((avatar) => ({
    ...avatar,
    imageUrl: avatar.imagePath ? toFileUrl(resolvedFolderPath, avatar.imagePath) : null,
  }));

  const projectHub = project.projectHub
    ? {
      shotPrompts: (project.projectHub.shotPrompts || []).map((shot: ProjectShotRecord) => {
        const imageVersions = (shot.imageVersionPaths || [])
          .map((path) => resolveAssetUrl(path) || null)
          .filter((value): value is string => Boolean(value));
        const videoVersions = (shot.videoVersionPaths || [])
          .map((path) => resolveAssetUrl(path) || null)
          .filter((value): value is string => Boolean(value));
        let imageUrl = resolveAssetUrl(shot.imagePath || null) || undefined;
        if (!imageUrl && imageVersions.length > 0) {
          const idx = shot.selectedVersionIndex ?? imageVersions.length - 1;
          imageUrl = imageVersions[idx] || imageVersions[imageVersions.length - 1];
        }
        if (imageUrl && imageVersions.length === 0) {
          imageVersions.push(imageUrl);
        }
        return {
          ...shot,
          imageUrl,
          imageVersions: imageVersions.length > 0 ? imageVersions : undefined,
          sketchUrl: resolveAssetUrl(shot.sketchPath || null) || undefined,
          startFrameUrl: resolveAssetUrl(shot.startFramePath || null) || undefined,
          endFrameUrl: resolveAssetUrl(shot.endFramePath || null) || undefined,
          previousStartFrameUrl: resolveAssetUrl(shot.previousStartFramePath || null) || undefined,
          videoUrl: resolveAssetUrl(shot.videoPath || null) || undefined,
          videoVersions: videoVersions.length > 0 ? videoVersions : undefined,
          voiceoverUrl: resolveAssetUrl(shot.voiceoverPath || null) || undefined,
          motionReferenceUrl: resolveAssetUrl(shot.motionReferencePath || null) || undefined,
          openPoseSourceUrl: resolveAssetUrl(shot.openPoseSourcePath || null) || undefined,
          openPoseReferenceUrl: resolveAssetUrl(shot.openPoseReferencePath || null) || undefined,
          contextReferences: (shot.contextReferences || []).map((ctx) => ({
            ...ctx,
            imageUrl: resolveAssetUrl(ctx.imagePath || null) || undefined,
          })),
          isGenerating: false,
          isEditing: false,
          isSketching: false,
          isFilming: false,
          motionPromptIsGenerating: false,
          openPoseIsGenerating: false,
          voiceoverIsGenerating: false,
        };
      }),
    }
    : undefined;

  const storyBible = project.storyBible
    ? {
      ...project.storyBible,
      posterUrl: project.storyBible.posterUrl && !/^https?:|^data:|^file:/.test(project.storyBible.posterUrl)
        ? toFileUrl(resolvedFolderPath, project.storyBible.posterUrl)
        : project.storyBible.posterUrl,
      ...(project.storyBible.extraAssets ? {
        extraAssets: {
          ...project.storyBible.extraAssets,
          assets: (project.storyBible.extraAssets.assets || []).map((asset) => ({
            ...asset,
            ...(asset.imageUrl ? { imageUrl: resolveAssetUrl(asset.imageUrl) || asset.imageUrl } : {}),
            ...(asset.imageVersions ? { imageVersions: asset.imageVersions.map((url) => resolveAssetUrl(url) || url) } : {}),
          })),
        },
      } : {}),
      moodboard: (project.storyBible.moodboard || []).map((entry) => ({
        ...entry,
        url: resolveAssetUrl(entry.url) || entry.url,
      })),
      categorizedMoodboard: project.storyBible.categorizedMoodboard
        ? {
          categories: project.storyBible.categorizedMoodboard.categories,
          items: (project.storyBible.categorizedMoodboard.items || []).map((item) => ({
            ...item,
            url: item.url ? (resolveAssetUrl(item.url) || item.url) : item.url,
          })),
        }
        : undefined,
    }
    : project.storyBible;

  const reviewData = project.reviewData
    ? {
      ...project.reviewData,
      shotAnnotations: (project.reviewData.shotAnnotations || []).map((annotation) => ({
        ...annotation,
        imageUrl: resolveAssetUrl(annotation.imagePath || annotation.imageUrl || null) || undefined,
      })),
    }
    : project.reviewData;

  const setDesign = project.setDesign
    ? {
      ...project.setDesign,
      assets: (project.setDesign.assets || []).map((asset) => {
        const mediaMatch = asset.mediaId ? mediaById.get(asset.mediaId) : null;
        if (mediaMatch?.url) {
          return { ...asset, url: mediaMatch.url };
        }
        if (!asset.url) return asset;
        if (/^https?:|^data:|^file:/.test(asset.url)) return asset;
        return { ...asset, url: toFileUrl(resolvedFolderPath, asset.url) };
      }),
    }
    : project.setDesign;

  const designCanvas = project.designCanvas
    ? {
      ...project.designCanvas,
      elements: (project.designCanvas.elements || []).map((element) => {
        const mediaMatch = element.mediaId ? mediaById.get(element.mediaId) : null;
        if (mediaMatch?.url) {
          return { ...element, imageUrl: mediaMatch.url };
        }
        return element;
      }),
    }
    : project.designCanvas;

  return {
    ...project,
    storyBible,
    collaboration: project.collaboration,
    sync: project.sync,
    mediaItems,
    references,
    avatars,
    projectHub,
    reviewData,
    namingTemplates: project.namingTemplates,
    designCanvas,
    setDesign,
    sceneMap: project.sceneMap,
    previs: project.previs,
    sceneWall: project.sceneWall,
    worldGen: project.worldGen,
    cueTimeline: project.cueTimeline,
    choreography: project.choreography,
    auteurScript: project.auteurScript,
    recovery: recovery || null,
    schemaStatus,
  };
};

export type ProjectHistoryEntry = { file: string; savedAt: string; reason: string; size: number };

/** Older saved versions of this project, newest first. Empty when this build has no history API. */
export const listProjectHistory = async (folderPath: string): Promise<ProjectHistoryEntry[]> => {
  const api = ensureProjectApi();
  if (!api.listProjectHistory) return [];
  return api.listProjectHistory({ folderPath: resolveProjectFolderPath(folderPath) });
};

/** What is unused, missing or copied in the saved project's media folder. */
export const scanProjectMediaHealth = async (folderPath: string) => {
  const api = ensureProjectApi();
  if (!api.mediaScan) throw new Error('Media health is not available in this build.');
  return api.mediaScan({ folderPath: resolveProjectFolderPath(folderPath) });
};
export const moveProjectMediaToTrash = async (folderPath: string, paths: string[]) => {
  const api = ensureProjectApi();
  if (!api.mediaCleanup) throw new Error('Media cleanup is not available in this build.');
  return api.mediaCleanup({ folderPath: resolveProjectFolderPath(folderPath), paths });
};
export const listProjectMediaTrash = async (folderPath: string) => {
  const api = ensureProjectApi();
  return api.mediaTrashList ? api.mediaTrashList({ folderPath: resolveProjectFolderPath(folderPath) }) : [];
};
export const restoreProjectMediaFromTrash = async (folderPath: string, stamp: string) => {
  const api = ensureProjectApi();
  if (!api.mediaRestore) throw new Error('Media restore is not available in this build.');
  return api.mediaRestore({ folderPath: resolveProjectFolderPath(folderPath), stamp });
};
export const searchProjectMediaRelinks = async (folderPath: string, searchFolder?: string) => {
  const api = ensureProjectApi();
  if (!api.mediaRelinkSearch) throw new Error('Relinking is not available in this build.');
  return api.mediaRelinkSearch({ folderPath: resolveProjectFolderPath(folderPath), searchFolder });
};
export const applyProjectMediaRelinks = async (folderPath: string, pairs: Array<{ path: string; found: string }>) => {
  const api = ensureProjectApi();
  if (!api.mediaRelinkApply) throw new Error('Relinking is not available in this build.');
  return api.mediaRelinkApply({ folderPath: resolveProjectFolderPath(folderPath), pairs });
};

/** Keep a copy of the saved project now, e.g. before an import or an agent's changes. */
export const snapshotProjectNow = async (folderPath: string, reason: string, minIntervalMs = 0): Promise<void> => {
  const api = ensureProjectApi();
  if (!api.snapshotProject) return;
  await api.snapshotProject({ folderPath: resolveProjectFolderPath(folderPath), reason, minIntervalMs });
};

/** Keeps a named copy of the saved project; it is not thrown away with the automatic ones. */
export const keepProjectVersion = async (folderPath: string, reason: string): Promise<void> => {
  await snapshotProjectNow(folderPath, reason, 0);
};

/** Replace project.json with an older version (the current one is kept in history first). The caller reloads the project. */
export const restoreProjectVersion = async (folderPath: string, file: string): Promise<void> => {
  const api = ensureProjectApi();
  if (!api.restoreProjectVersion) throw new Error('Restoring older versions is not available in this build.');
  await api.restoreProjectVersion({ folderPath: resolveProjectFolderPath(folderPath), file });
};

export const openProjectFolder = async (folderPath: string) => {
  const api = ensureProjectApi();
  if (!api.openFolder) {
    throw new Error('Opening folders is not available in this build.');
  }
  return api.openFolder({ folderPath });
};
