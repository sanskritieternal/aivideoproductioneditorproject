import { fileUrlOf } from '../utils/fileUrl.ts';
import { persistCharacterAgeVariants, restoreAngleMetadata } from './imageUrlPersistence.ts';
import { describeInlineData, findInlinePictureData, summarizeInlineData } from './projectInlineData.ts';
import { persistMarketingImages } from './marketingAssetPersistence.ts';
import { TURNAROUND_KEYS } from './characterSheetPrompts.ts';
import { getFileExtension } from '../utils/fileExtension.ts';
import { dataUrlMime, decodeDataUrl } from './dataUrl.ts';
import { openEmbeddedAssetLedger, resetEmbeddedAssetLedger } from './embeddedAssetLedger.ts';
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
// extension (see storeFile) - multiple mimes can share an extension (jpg/jpeg,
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

// A file the save writes is named after its place (shot number, list position) and a fingerprint of its
// content, for example shot_02_image_v1_3f9a0c12d4.png. A name is therefore never used again for other
// content, so renumbering shots or removing a list item cannot write over work (F-0014, F-0092). Files
// saved by earlier builds have no fingerprint and are left where they are.
const FINGERPRINT = /_[0-9a-f]{10}(?=\.[^./]*$)/;

const withFingerprint = (path: string, hash: string) => path.replace(/(\.[^./]*)?$/, (ext) => `_${hash.slice(0, 10)}${ext}`);

/** True when a saved file already is the one `basePath` asks for, so it need not be read or written again. */
const isSameName = (savedPath: string, basePath: string) => savedPath === basePath || savedPath.replace(FINGERPRINT, '') === basePath;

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

/** The saved file paths of a shot record. */
const SHOT_PATH_KEYS = [
  'imagePath', 'imageVersionPaths', 'videoPath', 'videoVersionPaths', 'sketchPath', 'startFramePath', 'endFramePath',
  'previousStartFramePath', 'voiceoverPath', 'motionReferencePath', 'openPoseSourcePath', 'openPoseReferencePath',
] as const;

/** What to tell the user when a save had to go on without some files. */
export const describeMissingFiles = (missing: string[]): string => {
  const shown = missing.slice(0, 8).join(', ');
  const more = missing.length > 8 ? ` and ${missing.length - 8} more` : '';
  return `The project was saved, but ${missing.length === 1 ? 'one file' : `${missing.length} files`} could not be found: ${shown}${more}.`;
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

export const toFileUrl = (rootPath: string, relativePath: string) => fileUrlOf([rootPath, relativePath].filter(Boolean).join('/'));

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
  // A file on disk is copied by the main process, whatever its size (audit F-0036). Anything else is read here and written out.
  const sourcePath = item.url.startsWith('file://') && api.copyProjectFile ? fileUrlToPath(item.url) : '';
  const fetched = sourcePath ? null : await fetchAsset(item.url, api);
  const mime = fetched ? fetched.mime : EXTENSION_MIME[getFileExtension(sourcePath) || ''] || '';
  const fallbackExt = item.type === 'video' ? 'mp4' : item.type === 'audio' ? 'mp3' : 'png';
  const ext = resolveExtension(item.name, mime, (sourcePath && getFileExtension(sourcePath)) || fallbackExt);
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
  if (sourcePath) await api.copyProjectFile!({ folderPath: resolvedFolderPath, relativePath, sourcePath });
  else await writeProjectBinaryFile(resolvedFolderPath, relativePath, new Uint8Array(fetched!.buffer));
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
  // Files the project points at that this save does not write: the desktop app says which of them are gone.
  const expected = new Map<string, string>();
  // What could not be read. The save goes on without it, and the user is told.
  const missing: string[] = [];

  /**
   * Puts one picture, clip or sound into the project folder and returns the path to record. One that
   * cannot be read never stops the save (F-0091): its old path, or its web address, is recorded instead,
   * and null means there is nothing to record.
   */
  const storeFile = async (url: string, label: string, resolvePath: (mime: string) => string): Promise<string | null> => {
    const inside = relativePathInsideProject(folderPath, url);
    const keep = (path: string, asWritten: boolean) => {
      expected.set(path, label);
      if (asWritten) ledger.note(path, url);
      return path;
    };
    const write = async (basePath: string, buffer: ArrayBuffer) => {
      const path = withFingerprint(basePath, await contextPictureHash(buffer));
      assets.push({ relativePath: path, data: buffer });
      ledger.note(path, url);
      return path;
    };
    try {
      const held = url.startsWith('blob:') ? registeredBlob(url) : undefined;
      // A data: or held blob: address never changes, so what the last save wrote for it is still right.
      if (url.startsWith('data:') || held) {
        const basePath = resolvePath(held ? held.type : dataUrlMime(url));
        const known = ledger.writtenPaths(url).find((path) => isSameName(path, basePath));
        if (known) return keep(known, true);
        return await write(basePath, held ? await held.arrayBuffer() : decodeDataUrl(url).buffer as ArrayBuffer);
      }
      if (url.startsWith('file://')) {
        const extension = getFileExtension(fileUrlToPath(url));
        const basePath = resolvePath(extension ? EXTENSION_MIME[extension] || '' : '');
        if (inside && isSameName(inside, basePath)) return keep(inside, false);
        const known = ledger.writtenPaths(url).find((path) => isSameName(path, basePath));
        if (known) return keep(known, true);
        const { buffer } = await fetchAsset(url, api);
        return await write(basePath, buffer);
      }
      if (!url) {
        missing.push(label);
        return null;
      }
      // A web address: what the last save downloaded for it is kept.
      const known = ledger.writtenPaths(url).find((path) => isSameName(path, resolvePath(EXTENSION_MIME[path.split('.').pop() || ''] || '')));
      if (known) return keep(known, true);
      const { buffer, mime } = await fetchAsset(url, api).catch(async (error) => {
        // The page's own request bridge only reaches provider hosts; a picture from any other site is fetched by the desktop app (F-0001).
        if (!url.startsWith('https://') || !api.downloadPicture) throw error;
        const picture = await api.downloadPicture({ url });
        return { buffer: new Uint8Array(picture.data).buffer as ArrayBuffer, mime: picture.mime };
      });
      return await write(resolvePath(mime), buffer);
    } catch (error) {
      console.warn(`[project save] ${label} could not be read`, error);
      missing.push(label);
      if (inside) return inside;
      // A web address or a file elsewhere stays as it was; a temporary or embedded one is of no use on disk.
      return url.startsWith('blob:') || url.startsWith('data:') ? null : url;
    }
  };
  /** A list of addresses as saved paths, leaving out what has nothing to record. */
  const storeList = async (urls: string[], label: string, resolvePath: (index: number, mime: string) => string) => {
    const paths: Array<string | null> = [];
    for (let i = 0; i < urls.length; i++) paths.push(await storeFile(urls[i], `${label} ${i + 1}`, (mime) => resolvePath(i, mime)));
    return paths;
  };
  const present = (paths: Array<string | null>) => paths.filter((path): path is string => Boolean(path));
  /** The saved path of the version in use; `selected` counts in the list before anything was left out. */
  const inUse = (paths: Array<string | null>, selected: number) => paths[selected] || present(paths).pop() || null;
  /** Where each media bin item went, so a shot that uses the same recording points at the same file (F-0094). */
  const mediaPathByUrl = new Map<string, string>();

  // Context pictures: one resolution per distinct picture in this save, and each file is sent only once.
  const contextPictures = new Map<string, Promise<{ buffer: ArrayBuffer | null; path: string | null }>>();
  const pushedContextPaths = new Set<string>();
  const storeContextPicture = (url: string, name: string) => {
    let known = contextPictures.get(url);
    if (!known) {
      known = (async () => {
        const saved = relativePathInsideProject(folderPath, url);
        if (saved && isSavedContextPath(saved)) return { buffer: null, path: saved };
        try {
          const { buffer, mime } = await fetchAsset(url, api);
          const hash = await contextPictureHash(buffer);
          const path = buildSharedContextPath(hash, resolveExtension(name, mime, 'png'));
          if (toFileUrl(folderPath, path) === url) return { buffer: null, path };
          ledger.note(path, url);
          return { buffer: ledger.isWritten(path, url) ? null : buffer, path };
        } catch (error) {
          console.warn(`[project save] ${name} could not be read`, error);
          missing.push(name);
          return { buffer: null, path: saved };
        }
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
      let originalPath = applyNamingTemplate(buildMediaPath(item, resolveExtension(item.name, '', 'mp4'), i), tokens);
      // A copy of a proxy with the short key-frame interval keeps the "-k12" tag, so Remake proxies knows it after the project is reopened (APP-917).
      const previewTag = isOldProxy(item.url) ? '' : '-k12';
      let previewPath = ensureUniquePath(`media/proxies/${sanitizeName(item.name) || 'video'}_${sanitizeName(item.id) || i + 1}${previewTag}.mp4`);
      const place = async (from: string, to: string): Promise<string> => {
        if (from.startsWith('file://')) {
          const inside = relativePathInsideProject(folderPath, from);
          if (inside && isSameName(inside, to)) { expected.set(inside, item.name); return inside; }
          // Copied by the desktop app, which does not stop for a source that is gone.
          assets.push({ relativePath: to, copyFrom: fileUrlToPath(from) });
          expected.set(to, item.name);
          return to;
        }
        return (await storeFile(from, item.name, () => to)) ?? '';
      };
      originalPath = await place(item.sourceUrl, originalPath);
      previewPath = await place(item.url, previewPath);
      const { url: _preview, sourceUrl: _original, previewPath: _previous, ...kept } = item as MediaItem & { previewPath?: string };
      mediaItems.push({ ...kept, path: originalPath, previewPath });
      continue;
    }
    const storageName = item.type === 'video' && item.sourceUrl && item.url !== item.sourceUrl
      ? `${item.name.replace(/\.[^/.]+$/, '') || item.name}.mp4`
      : item.name;
    const mediaPath = (mime: string) => {
      const ext = resolveExtension(storageName, mime, item.type === 'video' ? 'mp4' : item.type === 'audio' ? 'mp3' : 'png');
      return applyNamingTemplate(buildMediaPath(item, ext, i), tokens);
    };
    let path: string | null;
    if (item.type !== 'image' && item.url.startsWith('file://')) {
      // A clip or sound can be gigabytes, and reading one into the page crashes it (APP-1318): a file already in
      // the project keeps its name, and one from elsewhere is copied by the desktop app.
      path = relativePathInsideProject(folderPath, item.url) || null;
      if (!path) {
        const from = fileUrlToPath(item.url);
        path = mediaPath(EXTENSION_MIME[getFileExtension(from) || ''] || '');
        assets.push({ relativePath: path, copyFrom: from });
      }
      expected.set(path, item.name);
    } else {
      path = await storeFile(item.url, item.name, mediaPath);
    }
    if (path) mediaPathByUrl.set(item.url, path);
    const { url, ...rest } = item;
    mediaItems.push({ ...rest, path: path ?? '' });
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
    let selectedVersionIndex = reference.selectedVersionIndex;
    if (versionList.length > 0) {
      const paths = await storeList(versionList, `${reference.name || 'reference'} picture`, (v, mime) => {
        const ext = resolveExtension(reference.name || 'reference', mime, 'png');
        return applyNamingTemplate(buildReferenceVersionPath(reference, ext, i, v), {
          ...baseTokens, type: reference.type, name: reference.name, id: reference.id, version: v + 1,
        });
      });
      imagePath = inUse(paths, selectedVersionIndex ?? paths.length - 1);
      imageVersionPaths = present(paths);
      if (selectedVersionIndex !== undefined && imagePath) selectedVersionIndex = Math.max(0, imageVersionPaths.indexOf(imagePath));
    }

    let multiAnglePaths: string[] | undefined = undefined;
    let anglePaths: Array<string | null> = [];
    if (multiAngleUrls && multiAngleUrls.length > 0) {
      anglePaths = await storeList(multiAngleUrls, `${reference.name || 'reference'} angle`, (a, mime) => {
        const ext = resolveExtension(`${reference.name || 'reference'}_angle_${a + 1}`, mime, 'png');
        return applyNamingTemplate(buildReferenceAnglePath(reference, ext, i, a), {
          ...baseTokens, type: 'reference_angle', name: reference.name, id: reference.id, version: a + 1,
        });
      });
      multiAnglePaths = present(anglePaths);
    }

    // The Look tab pictures are written to files like the angles; left inline they made every save carry about 1 MB of text each.
    const persistSheetPicture = async (url: string | undefined, key: string): Promise<string | undefined> => {
      if (!url) return undefined;
      return (await storeFile(url, `${reference.name || 'reference'} ${key.replace(/_/g, ' ')}`, (mime) => (
        buildReferenceSheetPath(reference, resolveExtension(`${reference.name || 'reference'}_${key}`, mime, 'png'), i, key)
      ))) ?? undefined;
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
      swimsuitBasePath = await storeFile(swimsuitBaseUrl, `${reference.name || 'reference'} base picture`, (mime) => {
        const ext = resolveExtension(`${reference.name || 'reference'}_swimsuit_base`, mime, 'png');
        return applyNamingTemplate(buildReferenceSwimsuitBasePath(reference, ext, i), {
          ...baseTokens, type: 'reference_outfit_base', name: `${reference.name || 'reference'} swimsuit base`, id: reference.id, version: 1,
        });
      });
    }

    let savedOutfits: ProjectCharacterOutfitRecord[] | undefined = undefined;
    if (outfits && outfits.length > 0) {
      savedOutfits = [];
      for (let o = 0; o < outfits.length; o++) {
        const outfit = outfits[o];
        const { imageUrl: outfitImageUrl, clothingReferenceUrls, garmentPieces, multiAngleUrls: outfitMultiAngleUrls, ...outfitRest } = outfit;

        const outfitLabel = `${reference.name || 'reference'} ${outfit.name || `outfit ${o + 1}`}`;
        let outfitImagePath: string | null = null;
        if (outfitImageUrl) {
          outfitImagePath = await storeFile(outfitImageUrl, outfitLabel, (mime) => {
            const ext = resolveExtension(`${outfit.name || `outfit_${o + 1}`}`, mime, 'png');
            return applyNamingTemplate(buildOutfitImagePath(reference, outfit, ext, i, o), {
              ...baseTokens, type: 'reference_outfit', name: outfitLabel, id: outfit.id, version: 1,
            });
          });
        }

        let clothingReferencePaths: string[] | undefined = undefined;
        if (clothingReferenceUrls && clothingReferenceUrls.length > 0) {
          clothingReferencePaths = present(await storeList(clothingReferenceUrls, `${outfitLabel} clothing photo`, (r, mime) => {
            const ext = resolveExtension(`${outfit.name || `outfit_${o + 1}`}_ref_${r + 1}`, mime, 'png');
            return applyNamingTemplate(buildOutfitReferencePath(reference, outfit, ext, i, o, r), {
              ...baseTokens, type: 'reference_outfit_ref', name: `${outfit.name || `outfit ${o + 1}`} ref ${r + 1}`, id: outfit.id, version: r + 1,
            });
          }));
        }

        let outfitMultiAnglePaths: string[] | undefined = undefined;
        let outfitAnglePaths: Array<string | null> = [];
        if (outfitMultiAngleUrls && outfitMultiAngleUrls.length > 0) {
          outfitAnglePaths = await storeList(outfitMultiAngleUrls, `${outfitLabel} angle`, (a, mime) => {
            const ext = resolveExtension(`${outfit.name || `outfit_${o + 1}`}_angle_${a + 1}`, mime, 'png');
            return applyNamingTemplate(buildOutfitAnglePath(reference, outfit, ext, i, o, a), {
              ...baseTokens, type: 'reference_outfit_angle', name: `${outfit.name || `outfit ${o + 1}`} angle ${a + 1}`, id: outfit.id, version: a + 1,
            });
          });
          outfitMultiAnglePaths = present(outfitAnglePaths);
        }

        let savedGarmentPieces: ProjectOutfitGarmentPieceRecord[] | undefined = undefined;
        if (garmentPieces && garmentPieces.length > 0) {
          savedGarmentPieces = [];
          for (const piece of garmentPieces) {
            const { referenceUrls, imageUrl: pieceImageUrl, ...pieceRest } = piece;
            const pieceName = piece.name || piece.category || 'piece';
            let pieceImagePath: string | null = null;
            if (pieceImageUrl) {
              pieceImagePath = await storeFile(pieceImageUrl, `${outfitLabel} ${pieceName}`, (mime) => {
                const ext = resolveExtension(pieceName, mime, 'png');
                return applyNamingTemplate(buildGarmentPieceImagePath(reference, outfit, piece, ext, i, o), {
                  ...baseTokens, type: 'reference_outfit_garment', name: `${outfit.name || `outfit ${o + 1}`} ${pieceName}`, id: piece.id, version: 1,
                });
              });
            }

            let referencePaths: string[] | undefined = undefined;
            if (referenceUrls && referenceUrls.length > 0) {
              referencePaths = present(await storeList(referenceUrls, `${outfitLabel} ${pieceName} photo`, (r, mime) => {
                const ext = resolveExtension(`${pieceName}_ref_${r + 1}`, mime, 'png');
                return applyNamingTemplate(buildGarmentPieceReferencePath(reference, outfit, piece, ext, i, o, r), {
                  ...baseTokens, type: 'reference_outfit_garment_ref', name: `${pieceName} ref ${r + 1}`, id: piece.id, version: r + 1,
                });
              }));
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
          multiAngleMeta: restoreAngleMetadata(outfitRest.multiAngleMeta, outfitAnglePaths.map((path) => path ?? '')),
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
      // An age picture held only in a temporary address that is gone stays as it was.
      ...(rest.ageVariants ? { ageVariants: await persistCharacterAgeVariants(rest.ageVariants).catch(() => rest.ageVariants!) } : {}),
      ...(selectedVersionIndex !== undefined ? { selectedVersionIndex } : {}),
      imagePath,
      imageVersionPaths,
      multiAnglePaths,
      multiAngleMeta: restoreAngleMetadata(rest.multiAngleMeta, anglePaths.map((path) => path ?? '')),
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
    const path = await storeFile(avatar.imageUrl, avatar.name || 'avatar', (mime) => {
      const ext = resolveExtension(avatar.name || 'avatar', mime, 'png');
      return applyNamingTemplate(buildAvatarPath(avatar, ext, i), {
        ...baseTokens, type: 'avatar', name: avatar.name, id: avatar.id, version: i + 1,
      });
    });
    const { imageUrl, ...rest } = avatar;
    avatars.push({ ...rest, imagePath: path });
  }

  let posterPath: string | null = null;
  if (snapshot.storyBible.posterUrl) {
    posterPath = await storeFile(snapshot.storyBible.posterUrl, 'Poster', (mime) => {
      const ext = resolveExtension('poster', mime, 'png');
      return applyNamingTemplate(buildPosterPath(snapshot.storyBible).replace(/\.png$/, `.${ext}`), {
        ...baseTokens, type: 'poster', name: snapshot.storyBible.title || 'poster', version: 1,
      });
    });
  }

  let moodboard: StoryBible['moodboard'] | undefined = undefined;
  if (snapshot.storyBible.moodboard && snapshot.storyBible.moodboard.length > 0) {
    moodboard = [];
    for (let i = 0; i < snapshot.storyBible.moodboard.length; i++) {
      const entry = snapshot.storyBible.moodboard[i];
      if (!entry?.url) continue;
      const entryId = entry.id || `moodboard_${i + 1}`;
      const path = await storeFile(entry.url, `Moodboard picture ${i + 1}`, (mime) => {
        const ext = resolveExtension(entryId, mime, 'png');
        return applyNamingTemplate(buildMoodboardPath(entryId, ext, i), {
          ...baseTokens, type: 'moodboard', name: entryId, version: i + 1,
        });
      });
      if (path) moodboard.push({ id: entry.id || `mood-${i + 1}`, url: path });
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
      const path = await storeFile(item.url, item.label || `Moodboard picture ${i + 1}`, (mime) => {
        const ext = resolveExtension(item.label || `moodboard_cat_${i + 1}`, mime, 'png');
        return applyNamingTemplate(`media/images/moodboard/${sanitizeName(item.categoryId || '') || 'uncategorized'}/${sanitizeName(item.id) || `item_${i + 1}`}.${ext}`, {
          ...baseTokens, type: 'moodboard_categorized', name: item.label || `item_${i + 1}`, version: i + 1,
        });
      });
      savedItems.push({ ...item, url: path ?? '' });
    }
    const itemIds = new Set(savedItems.map((item) => item.id));
    const connectors = (catMoodboard.connectors || []).filter((arrow) => itemIds.has(arrow.from) && itemIds.has(arrow.to));
    categorizedMoodboard = {
      categories: catMoodboard.categories,
      items: savedItems,
      ...(connectors.length ? { connectors } : {}),
      ...(catMoodboard.oldListAdded ? { oldListAdded: true } : {}),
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
      // A loaded shot still carries the paths it was loaded from. Only what the shot holds now is written below,
      // so media that was removed or archived since does not come back on the next open (F-0093).
      for (const key of SHOT_PATH_KEYS) delete (record as unknown as Record<string, unknown>)[key];
      const label = `Shot ${shot.shot}`;
      const tokens = (type: string, version = 1) => ({ ...baseTokens, type, shot: shot.shot, scene: shot.shot, name: `shot_${shot.shot}`, version });
      /** One picture, clip or sound of this shot. */
      const storeShotFile = async (url: string | null | undefined, kind: string, type: string, build: (shotNumber: number, ext: string) => string, fallbackExt = 'png') => {
        if (!url) return null;
        return storeFile(url, `${label} ${kind}`, (mime) => (
          applyNamingTemplate(build(shot.shot, resolveExtension(`shot_${shot.shot}_${type}`, mime, fallbackExt)), tokens(`storyboard_${type}`))
        ));
      };

      const imageVersionList = (imageVersions || []).filter(Boolean);
      if (imageUrl && !imageVersionList.includes(imageUrl)) {
        imageVersionList.push(imageUrl);
      }
      if (imageVersionList.length > 0) {
        const paths = await storeList(imageVersionList, `${label} picture`, (v, mime) => {
          const ext = resolveExtension(`shot_${shot.shot}_image`, mime, 'png');
          return applyNamingTemplate(buildStoryboardImageVersionPath(shot.shot, ext, v), tokens('storyboard_image', v + 1));
        });
        record.imagePath = inUse(paths, shot.selectedVersionIndex ?? paths.length - 1);
        record.imageVersionPaths = present(paths);
        if (record.selectedVersionIndex !== undefined && record.imagePath) record.selectedVersionIndex = Math.max(0, record.imageVersionPaths.indexOf(record.imagePath));
      }

      const sketchPath = await storeShotFile(sketchUrl, 'sketch', 'sketch', buildStoryboardSketchPath);
      if (sketchPath) record.sketchPath = sketchPath;
      const startFramePath = await storeShotFile(startFrameUrl, 'start frame', 'start_frame', buildStoryboardStartFramePath);
      if (startFramePath) record.startFramePath = startFramePath;
      const endFramePath = await storeShotFile(endFrameUrl, 'end frame', 'end_frame', buildStoryboardEndFramePath);
      if (endFramePath) record.endFramePath = endFramePath;
      if (previousStartFrameUrl) {
        const path = await storeFile(previousStartFrameUrl, `${label} earlier start frame`, (mime) => (
          buildStoryboardStartFramePath(shot.shot, resolveExtension(`shot_${shot.shot}_previous_start_frame`, mime, 'png')).replace(/(\.[^./]+)$/, '_before_chain$1')
        ));
        if (path) record.previousStartFramePath = path;
      }

      const videoVersionList = savableVideoVersions(videoUrl, videoVersions);
      if (videoVersionList.length > 0) {
        const paths = await storeList(videoVersionList, `${label} clip`, (v, mime) => {
          const ext = resolveExtension(`shot_${shot.shot}_video`, mime, 'mp4');
          const fallbackPath = videoVersionList.length === 1
            ? buildStoryboardVideoPath(shot.shot, ext)
            : buildStoryboardVideoVersionPath(shot.shot, ext, v);
          return applyNamingTemplate(fallbackPath, tokens('storyboard_video', v + 1));
        });
        // The clip in use decides: a take that could not be saved would otherwise shift the numbers.
        const current = videoUrl ? videoVersionList.indexOf(videoUrl) : -1;
        record.videoPath = inUse(paths, current >= 0 ? current : shot.selectedVideoIndex ?? paths.length - 1);
        record.videoVersionPaths = present(paths);
        if (record.selectedVideoIndex !== undefined && record.videoPath) record.selectedVideoIndex = Math.max(0, record.videoVersionPaths.indexOf(record.videoPath));
      }

      if (voiceoverUrl) {
        const path = mediaPathByUrl.get(voiceoverUrl) ?? await storeShotFile(voiceoverUrl, 'voice', 'voice', buildStoryboardVoicePath, 'mp3');
        if (path) record.voiceoverPath = path;
      }
      const motionPath = await storeShotFile(motionReferenceUrl, 'motion reference', 'motion_ref', buildStoryboardMotionRefPath, 'mp4');
      if (motionPath) record.motionReferencePath = motionPath;
      const poseSourcePath = await storeShotFile(openPoseSourceUrl, 'pose source', 'openpose_source', buildStoryboardOpenPoseSourcePath);
      if (poseSourcePath) record.openPoseSourcePath = poseSourcePath;
      const posePath = await storeShotFile(openPoseReferenceUrl, 'pose', 'openpose', buildStoryboardOpenPosePath);
      if (posePath) record.openPoseReferencePath = posePath;

      if (contextReferences && contextReferences.length > 0) {
        record.contextReferences = [];
        for (let i = 0; i < contextReferences.length; i++) {
          const ctx = contextReferences[i];
          const { imageUrl: ctxImageUrl, ...ctxRest } = ctx;
          const ctxRecord: ProjectShotContextReferenceRecord = { ...ctxRest, imagePath: null };
          if (ctxImageUrl) {
            const stored = await storeContextPicture(ctxImageUrl, ctx.name || `context_${i + 1}`);
            if (stored.buffer && stored.path && !pushedContextPaths.has(stored.path)) {
              pushedContextPaths.add(stored.path);
              assets.push({ relativePath: stored.path, data: stored.buffer });
            }
            ctxRecord.imagePath = stored.path;
          }
          record.contextReferences.push(ctxRecord);
        }
      }

      // The out-of-date baseline follows the paths the saver chose for the picture and the clip (see shotIdentity.baselineForSavedPaths).
      const savedBaseline = baselineForSavedPaths((record as { mediaBaseline?: ShotTracking }).mediaBaseline, { imagePath: record.imagePath, videoPath: record.videoPath, voicePath: record.voiceoverPath });
      if (savedBaseline) (record as { mediaBaseline?: ShotTracking }).mediaBaseline = savedBaseline; else delete (record as { mediaBaseline?: ShotTracking }).mediaBaseline;
      projectHub?.shotPrompts.push(record);
    }
  }

  let reviewData: ReviewData | undefined = snapshot.reviewData ? { ...snapshot.reviewData } : undefined;
  if (reviewData?.shotAnnotations && reviewData.shotAnnotations.length > 0) {
    const nextAnnotations: ShotAnnotation[] = [];
    for (const annotation of reviewData.shotAnnotations) {
      const { imageUrl, imagePath: _previous, ...rest } = annotation as ShotAnnotation & { imagePath?: string };
      if (!imageUrl) {
        nextAnnotations.push(rest);
        continue;
      }
      const path = await storeFile(imageUrl, `Review note for shot ${annotation.shotNumber}`, (mime) => {
        const ext = resolveExtension(`shot_${annotation.shotNumber}_${annotation.assetType}`, mime, 'png');
        return applyNamingTemplate(buildAnnotationPath(annotation.shotNumber, annotation.assetType, annotation.id, ext), {
          ...baseTokens, type: 'review_annotation', shot: annotation.shotNumber, scene: annotation.shotNumber, name: annotation.assetLabel, version: 1,
        });
      });
      nextAnnotations.push({ ...rest, ...(path ? { imagePath: path } : {}) });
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
          const path = (await storeFile(url, asset.name || `Marketing picture ${assetIndex + 1}`, (mime) => {
            const ext = resolveExtension(asset.name || 'extra_asset', mime, 'png');
            const safeName = sanitizeName(asset.name || '') || `asset_${assetIndex + 1}`;
            const safeId = sanitizeName(asset.id || '') || `${assetIndex + 1}`;
            return applyNamingTemplate(`media/images/extra_assets/${safeName}_${safeId}_${tag}.${ext}`, {
              ...baseTokens, type: 'extra_asset', name: asset.name, id: asset.id, version: assetIndex + 1,
            });
          })) ?? '';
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

  const result = await api.saveProject({ folderPath, project: projectFile, assets, expect: [...expected.keys()] });
  if (passthrough && !recalledPassthrough(folderPath)) rememberPassthrough(folderPath, passthrough);
  // Only now are the embedded images known to be on disk.
  ledger.commit();
  const gone = result?.missing ?? [];
  // Something the last save wrote has been removed from the folder: write it again next time.
  if (gone.length) resetEmbeddedAssetLedger();
  missing.push(...gone.map((path) => expected.get(path) ?? path));
  return { savedAt, inlineData, missing: [...new Set(missing)] };
};

export const loadProjectFromFolder = async (folderPath: string, { listing = false }: { listing?: boolean } = {}) => {
  const api = ensureProjectApi();
  const resolvedFolderPath = resolveProjectFolderPath(folderPath);
  const loaded = (await api.loadProject({ folderPath: resolvedFolderPath, ...(listing ? { listing } : {}) })) as {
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
    // An item whose file could not be saved has no path (or keeps its web address).
    const original = resolveAssetUrl(item.path) || '';
    if (item.proxyPreview && item.previewPath) {
      return { ...item, url: resolveAssetUrl(item.previewPath) || '', sourceUrl: original };
    }
    return { ...item, url: original };
  });
  const mediaById = new Map(mediaItems.map((item) => [item.id, item]));

  // A character with only an old ElevenLabs voice id gets the matching locked voice, so every page sees one voice record (plan 55).
  const references = migrateCharacterVoices((project.references || []).map((ref) => {
    const imageVersions = (ref.imageVersionPaths || [])
      .map((path) => resolveAssetUrl(path) || null)
      .filter((value): value is string => Boolean(value));
    let imageUrl = resolveAssetUrl(ref.imagePath);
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
    imageUrl: resolveAssetUrl(avatar.imagePath),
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
          ...(project.storyBible.categorizedMoodboard.oldListAdded ? { oldListAdded: true } : {}),
          ...(project.storyBible.categorizedMoodboard.connectors?.length ? { connectors: project.storyBible.categorizedMoodboard.connectors } : {}),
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
