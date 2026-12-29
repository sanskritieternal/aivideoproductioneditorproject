// Extracted from ProjectHubWorkspace.tsx (audit A-007, L-19): the ConceptPhase block of the render. Everything it reads comes in as props.
import { formatCinemascopeLabel } from './aspectRatio';
import { priceChip } from '../../services/priceLine';
import { PriceLine } from '../../components/PriceLine';
import { picturePrice } from './modelCatalogs';
import type { BatchRunController } from '../../hooks/useBatchRun';
import { shotRunKey, stopShotRun } from '../../services/shotRunControl';
import { generateVeoStudioImage, getVeoStudioJobSummary } from '../../services/veoStudioImage';
import { useModelPrefs } from '../../components/ModelPicker';
import { isModelOptionVisible } from '../../services/modelPrefs';
import { ModelDropdownBody } from '../../components/ModelDropdownBody';
import { storyboardFrameInstruction } from '../../services/storyboardFrameInstruction';
import { baseImageForRegeneration, forObjectLook, forObjectPicture, withoutTextCues } from '../../services/referencePromptRules';
import { buildObjectPicturePrompt } from '../../services/objectPicturePrompt';
import { handAddedContext, matchesReferenceInText, mergeShotContext, normalizeSearchText, tokenize } from '../../services/referenceTextMatch';
import React, { useState, useRef, useEffect, useMemo, useCallback, useSyncExternalStore } from 'react';
import { ActionBar, EmptyState, SetupChips, type SetupChip } from '../../components/calm/CalmParts';
import { focusSetupTarget } from './setupReveal';
import './pipelineF.css';
import BurstFrameShotModal, { shotStartFrame, type BurstSave } from '../../components/BurstFrameShotModal';
import { conceptReferenceToBurst, sceneConceptReferences, type BurstReference } from '../../services/burstReferences';
import WindowedGrid from '../../components/WindowedGrid';
import CharacterVoicePicker from '../../components/CharacterVoicePicker';
import CharacterChatPanel from '../../characterChat/CharacterChatPanel';
import { withoutVoice } from '../../services/characterVoice';
import { legacyPatchForPick } from '../../services/characterVoicePicker';
import ShotLookPanel from '../../components/ShotLookPanel';
import CoverageReviewPanel from '../../components/CoverageReviewPanel';
import AnimaticButton from './AnimaticPlayer';
import { ReferenceInspectorGrid } from './ReferenceInspectorGrid';
import { checkSpend, recordSpend } from '../../services/spendGuard';
import { isStructuredShotPrompt } from '../../utils/shotVideoPrompt';
import { isProtected } from '../../services/referenceApproval';
import AudioPolicyPanel, { PolicySelect } from '../../components/AudioPolicyPanel';
import { applyAudioPolicyToPrompt, audioPolicyEffects, getProjectAudioPolicies, resolveAudioPolicy } from '../../services/audioPolicy';
import { BURST_ASPECT_RATIOS, BURST_FRAME_SETTINGS, BURST_REFERENCE_VIDEO_MODELS, burstPromptFromArgs, checkBurstFramePrompt } from '../../services/burstFrame';
import { registerLiveCommands } from '../../mcp/liveCommands';
import {
    MediaItem,
    StoryBible,
    ProjectSyncConfig,
    ProjectCollaboratorRole,
    ReferenceItem,
    ShotPrompt,
    ShotContinuityReview,
    ReviewFeedback,
    ScriptLength,
    CinematographyCritique,
    ScriptQualityReport,
    ScriptDoctorImprovement,
    CharacterOutfit,
    OutfitGarmentPiece,
    GarmentCategory,
    ProjectChatAttachment,
    ProjectMeetingProvider,
    ProjectStorageProvider,
    DirectorTreatment,
    DirectorSceneSelectionScope,
    DirectorStoryboardSnapshot,
    ExtraAsset,
    AngleMetadata,
    AnglePresetSelection,
} from '../../types';
import { PRODUCTION_FORMATS, getProductionFormat } from '../../data/productionFormats';
import { COMMERCIAL_SUBJECTS, getCommercialSubject } from '../../data/commercialSubjects';
import { CAMERA_MOVEMENT_PRESETS } from '../../data/shotPresetIds';
import CinematicPresetPicker from '../../components/CinematicPresetPicker';
import { establishingShotOf, nextInScreenOrder, previousInScreenOrder, screenOrder, shotsBeforeInScreenOrder } from '../../utils/shotOrder';
import { buildVisualContinuityPrompt, cameraNoteForShot, toShotContinuityReview, type ContinuityImageRole } from '../../utils/visualContinuity';
import {
    reviewShotVisualContinuity,
    generateProductionGuidelines,
    generateScriptWithMode,
    generateReferenceDetails,
    generateImageWithNano,
    GEMINI_NANO_BANANA_21_IMAGE_MODEL,
    generateShotImagePrompts,
    generateExtraShotPrompt,
    generateMotionPromptForShot,
    generateVideoWithVeo,
    analyzeScriptForReferences,
    generateImageWithNanoBanana3,
    generateImageWithReferences,
    generateImageWithGemini3Pro,
    analyzeProjectDraft,
    editScriptSelection,
    suggestNextPlotPoints,
    suggestVisualStyles,
    reviewCinematography,
    generateMoviePoster,
    analyzeScriptQuality,
    applyScriptDoctorImprovements,
    shouldUsePreviousShotContext,
    refineFilmingPromptForContinuity,
    refineStoryboardPromptForContinuity,
    generateCharacterProfile,
    generateCharacterOutfitPlan,
    generateEnvironmentCoveragePlan,
    relightImageWithGemini3Pro,
    matchConceptReferencesForShots,
    generateViMaxStoryboardSceneByScene,
    matchMoodboardImageToConcept,
    generateScriptFromImages,
    analyzeScriptForSceneWallChunk,
    transcribeAudio,
    transcribeVideo,
    generateTextWithGemini3Pro,
} from '../../services/geminiService';
import { buildLoreSuggestionPrompt, parseLoreSuggestions } from '../../data/loreGuide';
import { summarizeWorld } from '../../data/worldbuildingPresets';
import { generateSpeechWithElevenLabs } from '../../services/elevenLabsService';
import {
    generateImageWithZTurbo,
    generateImageWithZImage,
    generateImageWithFlux,
    generateImageWithFluxKlein,
    generateImageWithFlux2Turbo,
    generateImageWithSeedream,
    generateImageWithSeedreamReferences,
    generateImageWithWan27ImagePro,
    generateImageWithQwenImage,
    generateImageWithGptImage15,
    generateOpenPose,
    generateVideoWithSeedance,
    generateVideoWithWanI2V,
    generateVideoWithKling,
    generateVideoWithKlingMotionControl,
    generateVideoWithLtx,
    generateVideoWithLtx23Fast,
    generateVideoWithLtx23Pro,
    generateVideoWithLtxAudioToVideo,
    generateVideoWithPVideo,
    editImageWithQwen,
    editImageWithQwenMultiAngle,
    editImageWithFireRed,
    relightImageWithReplicate,
    generateImageWithNanoBananaPro,
    generateImageWithGemini3ProReplicateOnly,
} from '../../services/replicateService';
import { generateImageWithGrok, generateVideoWithGrok } from '../../services/xaiService';
import {
    editImageWithFalGptImage2,
    editImageWithFalNanoBanana2,
    editImageWithFalQwenMultiAngle,
    editImageWithFalWanV27Pro,
    generateImageWithFalGptImage2,
    generateImageWithFalGrokImagine,
    generateImageWithFalNanoBanana2,
    generateImageWithFalQwenImageMax,
    generateImageWithFalQwenImage21,
    editImageWithFalQwenImage21,
    generateImageWithFalSeedreamV5Lite,
    generateImageWithFalSeedreamV5Pro,
    editImageWithFalSeedreamV5Pro,
    generateImageWithFalKrea2,
    generateImageWithFalIdeogramV4,
    generateImageWithFalWanV27Pro,
    generateVideoWithFalKlingO3,
    generateVideoWithFalKlingV3Image,
    generateVideoWithFalKlingV3Text,
    generateVideoWithFalCreatifyAurora,
    generateVideoWithFalGrokImagineI2V,
    generateVideoWithFalPixverseC1Reference,
    generateVideoWithFalSeedanceImage,
    generateVideoWithFalSeedanceReference,
    generateVideoWithFalSeedance25Image,
    generateVideoWithFalSeedance25Reference,
    generateVideoWithFalSeedance25Text,
    generateVideoWithFalMinimaxH3Reference,
    type FalMinimaxH3AspectRatio,
    generateVideoWithFalWanV27Image,
    generateVideoWithFalWanV27Text,
    generateImageWithFalKrea3,
    editImageWithFalKrea3,
    generateImageWithFalFlux3,
    editImageWithFalFlux3,
    toFlux3Options,
    editImageWithFalGptImage25,
    generate3dWithFalHunyuan3dV3,
    generate3dWithFalRodinV25,
    generate3dWithFalTrellis2,
} from '../../services/falAiService';
import { getMidjourneyConcurrency, generateImagesWithMidjourney, type MidjourneyReference } from '../../services/midjourneyAgentService';
import { dropContextOfReference } from '../../services/projectAgentTools';
import { confirmAction, getPendingConfirmations, notify } from '../../services/appDialogs';
import { findNameCollision, renameReferenceInShots } from '../../services/referenceRename';
import { directorMovementFields } from '../../utils/directorAgent';
import { shotStaleness } from '../../services/shotIdentity';
import { appendShotKnowledge, shotKnowledgePrompt } from '../../knowledge/registry';
import type { CharacterAgeVariant } from '../../types';
import { getLocalModel, runLocalModel, sizeForAspect } from '../../services/localModelService';
import { generateImageWithDrawThings, isDrawThingsEditModel, probeDrawThings } from '../../services/drawThingsService';
import { generateImageWithMachgen } from '../../services/machgenService';
import { getPreferredImageModel } from '../../services/localSetupService';
import { getDefaultHubImageModel, getDefaultHubVideoModel, subscribeAiProviderDefaults } from '../../services/aiProviderDefaults';
import { describeModelStatus, findModelCapability, isModelTaskSupported } from '../../services/modelCapabilityRegistry';
import { generateWithCustomVideoAdapter, getCustomVideoAdapterConfig, getCustomVideoDurationConfig } from '../../services/customVideoAdapter';
import { adaptPromptForModel, promptStyleGuide } from '../../services/promptStyle';
import { applyCameraMovementToPrompt, applyCameraMovementsToPrompt, movementHintForWriter } from '../../services/cameraMovementPrompt';
import { movementPairWarnings } from '../../services/cameraLint';
import { loadCustomMovements, mergedMovementPresets, resolveMovementPreset } from '../../services/customMovements';
import MyMovementsControl from '../../components/MyMovementsControl';
import CameraFeelControls from '../../components/CameraFeelControls';
import CameraAdviceNotes from '../../components/CameraAdviceNotes';
import MyLensesControl from '../../components/MyLensesControl';
import { loadCustomLenses, mergedLensPresets } from '../../services/customLenses';
import { importProjectCustomCamera, sameCustomCamera, usedCustomCamera } from '../../services/projectCustomCamera';
import { applyCameraFeelToPrompt } from '../../services/cameraFeelPrompt';
import {
    applyVoicePlan,
    modelSpeaksFromPrompt,
    planVoice,
    resolveVoiceSource,
    shouldAskWhoSpeaks,
    VOICE_SOURCES,
    VOICE_SOURCE_HINTS,
    VOICE_SOURCE_LABELS,
    type VoiceSource,
} from '../../services/videoNarrationPrompt';
import type { BatchItem } from '../../services/batchRun';
import { CuePlanPanel } from '../../components/CuePlanPanel';
import { NarratorPanel } from '../../components/NarratorPanel';
import { QaPanel } from '../../components/QaPanel';
import { PublishPanel } from '../../components/PublishPanel';
import { PublishingView } from '../../components/PublishingView';
import { withoutExtraDocument } from '../../services/extraDocuments';
import { PackageImportButton } from '../../components/PackageImportButton';
import { ShotReviewButton } from '../../components/ShotReviewGrid';
import { clipVersionsOf, savedClipFileUrl, stripClipAudio } from '../../services/stripClipAudio';
import { stabilizeClip } from '../../services/stabilizeClip';
import { buildExpressionPrompt, buildPosePrompt, buildScaleReferencePrompt, buildSwatchPrompt, buildTurnaroundPrompt } from '../../services/characterSheetPrompts';
import { CARD_PLATE_CLEAN_PROMPT, cardTextOf, framePromptForShot, usesAppTextCard } from '../../services/textCard';
import { filmingGeminiWarning, geminiNoticeTone, geminiQuotaActive, geminiStepAnnouncer, isGeminiLimitError, localRankReferences, markGeminiQuotaHit } from '../../services/filmingRefine';
import { continuityAnchorSentence, stripContinuityAnchors } from '../../services/filmingAnchors';
import { clearAudioFlags } from '../../services/shotChecks';
import { useBatchRun } from '../../hooks/useBatchRun';
import { BatchControls } from '../../components/BatchControls';
import { ConceptAreaHelp } from '../../components/ConceptAreaHelp';
import { ConceptBrandKitPanel } from '../../components/ConceptBrandKitPanel';
import { buildWorldLook, joinStyleParts, MOODBOARD_LOOK_ONLY_CATEGORIES, moodboardLook, resolveStyleLock, styleLockWriterNote } from '../../services/styleLock';
import { asQuotaErrorIfExhausted, isGeminiQuotaError } from '../../services/geminiRetry';
import PromptPreview from '../../components/PromptPreview';
import { getFalVideoCatalogEntry, isFalCatalogVideoModel, pickCatalogAspect } from '../../services/falVideoCatalog';
import { generateCatalogVideo } from '../../services/videoCatalogRouter';
import { startTask } from '../../services/taskCenter';
import { calculateProjectProgress, type ProjectProgressMetric } from '../../services/projectProgress';
import { getExportState, subscribeExportState } from '../export-pro/exportStore';
import { DOP_ENTRY, generateImageWithHiggsfield, higgsfieldHostsVideoModel, isHiggsfieldImageModel } from '../../services/higgsfieldService';
import { pickImageModel, pickVideoModel } from '../../utils/modelAutoSelect';
import { generateWorldFromImageUrl, generateWorldFromImageViews, generateWorldFromText, getWorldAssetUrls, hasWorldLabsApiKey, MarbleModel } from '../../services/worldLabsService';
import { DEFAULT_WORLD_MODEL_ID, getWorldModelGeneratedBy, getWorldModelLabel, getWorldModelOptionsForProvider, normalizeWorldModelId } from '../../services/worldModelProviderRegistry';
import { collectMediaIntoProject, loadProjectFromFolder, selectProjectFolder } from '../../services/projectService';
import { isReplicateGoogleProvider } from '../../services/googleModelProvider';
import {
    ScriptIcon, MagicWandIcon, PdfIcon, UserCircleIcon, LandscapeIcon,
    FilmIcon, CameraIcon, ListIcon, GridIcon, EditIcon, PaletteIcon, BrushIcon, ClipboardCheckIcon, SparklesIcon, BrainIcon, ApertureIcon, BoxIcon, PlayIcon, FolderIcon, ChevronLeftIcon, ChevronRightIcon, UploadIcon, TrashIcon, DownloadIcon, ClapperboardIcon, AudioIcon
} from '../../components/icons';
import { parsePdfScript, extractPdfPageImages } from '../../services/pdfParsingService';
import { parseScriptDocument } from '../../services/documentParsingService';
import { getBase64FromUrl, fileToBase64, getVideoDuration } from '../../utils/helpers';
import { mergeShotsIntoScenes, shotsReplacedByMerge, splitScriptIntoScenes as splitScriptIntoSceneBlocks } from '../../utils/directorScenes';
import { preserveShotProductionData, validateDirectorTreatment } from '../../utils/directorPlanValidation';
import { applyGeneratedWorldToEnvironmentReference, buildEnvironmentWorldPrompt, buildSetDesignAssetForEnvironmentBlockout, buildSetDesignAssetForEnvironmentWorld, MARBLE_VIEW_AZIMUTH, describeLocationView, environmentPeopleClause, pickEnvironmentViews, pickReferenceAngleForYaw, pickReferenceImageForYaw, yawDistance } from '../../utils/environmentWorldModel';
import type { EnvironmentViewSlot } from '../../utils/environmentWorldModel';
import { appendConceptReferenceToShotContext } from '../../utils/shotContextComposer';
import { RELIGHT_DIRECTIONS, RELIGHT_PRESETS, buildRelightPrompt } from '../../utils/relight';
import type { RelightSettings } from '../../utils/relight';
import { buildFcpxmlFromShotPrompts, downloadTextFile } from '../../utils/fcpxmlExport';
import { STYLE_PRESETS } from '../../constants';
import { STYLE_PRESETS as RICH_STYLE_PRESETS } from '../../data/styleData';
import { MusicCueField } from '../../components/MusicCueField';
import { SHOT_TYPE_PRESETS } from '../../data/shotTypeData';
import { LIGHTING_PRESETS } from '../../data/lightingData';
import { FilmLookPanel } from '../../components/FilmLookPanel';
import { FilmLookDriftCheck } from '../../components/FilmLookDriftCheck';
import { characterMotionLinesForShot, characterRuleLinesForShot } from '../../services/characterPromptNotes';
import { leaveOutLine } from '../../services/shotLeaveOut';
import { relationshipLinesForShot } from '../../services/characterRelationships';
import { buildFilmLookPrompt, describeFilmLook, isFilmLookEmpty, normalizeFilmLook } from '../../services/filmLook';
import { buildShotFilmLookPrompt, describeFilmLookOverride, normalizeFilmLookOverride, projectFilmLookStrength } from '../../services/shotFilmLook';
import SketchCanvas from '../../components/SketchCanvas';
import LiveConversation from '../../components/LiveConversation';
import { STORY_PROJECT_FEATURES, type StoryProjectFeature } from '../../sdk/storyProjectDefaults';
import ExtraAssetsSection from '../../components/ExtraAssetsSection';
import ProjectWorldbuildingPanel from '../../components/ProjectWorldbuildingPanel';
import { buildExtraAssetPrompt } from '../../data/extraAssetTypes';
import SceneWallWorkspace from '../SceneWallWorkspace';
import { buildSceneWallFromProjectContext, type SceneWallContextEntry, parseSluglinesFromScript } from '../../data/sceneWallTypes';
import { isGeminiEmbedding2Configured, reviewGeminiContinuityForRenderedShots, suggestGeminiContextForShot, suggestGeminiFilmingContextForShot } from '../../services/geminiEmbeddingService';
import { getLocalLlmConfig } from '../../services/localLlmService';
import { planStoryboardPdfDetailPages } from '../../services/storyboardPdfLayout';
import {
    PIPELINE_TEXT_PROVIDERS,
    cancelActivePipelineTextRequests,
    describePipelineTextSelection,
    getPipelineTextAvailability,
    getPipelineTextSelection,
    getResolvedPipelineTextSelection,
    type PipelineTextProviderId,
} from '../../services/pipelineTextService';
import type {
    ProjectHubWorkspaceProps,
    ConceptEntityTab,
    ConceptCharacterSubtab,
    ConceptEnvironmentSubtab,
    ConceptPropSubtab,
    ConceptBrandingSubtab,
    ReferenceSuggestion,
    MoodboardImage,
    MoodboardLinkRollback,
    MoodboardLinkReportEntry,
    LibraryAsset,
    LibraryTarget,
    RelightTarget,
    RelightModel,
} from './types';
import { type ProductionPhase, ALL_PHASES, getPhaseMeta, PHASE_DESCRIPTIONS } from './phases';
import {
    type AspectRatioOption,
    ASPECT_RATIO_VALUES,
    type ModelAspectRatio,
    isCinemascopeRatio,
    aspectRatioToCss,
    isPortraitAspect,
    buildAspectRatioPromptHint,
    buildStylePrompt,
    resolveModelAspectRatio,
    cropImageToAspectRatio,
    applyCinemascopeCrop,
} from './aspectRatio';
import { resolveShotTypePresetId, resolveLightingPresetId } from './shotPresetAliases';
import { type LensPreset, CAMERA_PRESETS, LENS_PRESETS_BUILT_IN } from './cameraPresets';
import {
    PROP_VIEW_PRESETS,
    type AnglePreset,
    STORYBOARD_ANGLE_PRESETS,
    CHARACTER_ANGLE_PRESETS,
    DEFAULT_CHARACTER_ANGLE_IDS,
    ENVIRONMENT_COVERAGE_PRESETS,
    ENVIRONMENT_ZONE_SUGGESTIONS,
    buildAngleMetaFromUrls,
    buildAngleMetaFromPresets,
    getReferenceAngleMeta,
    formatCameraAngleHintFromAngles,
} from './anglePresets';
import {
    type OutfitImageModel,
    OUTFIT_MODEL_OPTIONS,
    OUTFIT_MODEL_STORAGE_KEY,
    outfitModelForImageModel,
    outfitModelLabel,
    type AngleImageModel,
    ANGLE_MODEL_OPTIONS,
    ANGLE_MODEL_STORAGE_KEY,
    angleModelForImageModel,
    angleModelLabel,
    isQwenAngleModel,
} from './outfitAngleModels';
import {
    isLocalImageModel,
    STYLE_FRAME_CONCEPT_MODELS,
    STORYBOARD_FIRST_IMAGE_IS_BASE,
    STORYBOARD_TEXT_ONLY_MODELS,
    type Environment3dEngine,
    ENVIRONMENT_3D_ENGINES,
    ENVIRONMENT_3D_STORAGE_KEY,
    type ReferenceImageModel,
    type MarketingImageModel,
    type FilmingVideoModel,
    REFERENCE_MODEL_LABELS,
    referenceModelOptions,
    filmingModelOptions,
    referenceModelName,
    marketingModelName,
    MARKETING_MODEL_LABELS,
    REFERENCE_MODEL_OPTIONS,
    FILMING_VIDEO_MODELS,
    FILMING_VIDEO_MODEL_OPTIONS,
} from './modelCatalogs';
import {
    type DirectorPersona,
    type DirectorSceneTargetMode,
    BASE_DIRECTOR_PERSONAS,
    buildDirectorPersonaPrompt,
    normalizeCustomPersonas,
    parseSceneListInput,
    formatSceneNumberRanges,
} from './directorPersonas';
import {
    DIRECTOR_SNAPSHOT_LIMIT,
    STORYBOARD_CONTINUITY_AUTO_REFINE_MAX_ATTEMPTS,
    FILMING_CONTINUITY_AUTO_REFINE_MAX_ATTEMPTS,
    isReferenceImageModel,
    readProjectHubUiPrefs,
    writeProjectHubUiPrefs,
} from './hubPrefs';
import { formatTimestamp, isPathWithinRoot } from './formatting';
import {
    type PosePreset,
    POSE_PRESETS,
    CHARACTER_BACKGROUND_OPTIONS,
    CHARACTER_PERSPECTIVE_OPTIONS,
    ENVIRONMENT_TIME_OPTIONS,
    CONTEXT_TAG_OPTIONS,
    GARMENT_CATEGORY_OPTIONS,
    getGarmentCategoryLabel,
} from './referenceOptions';
import { composeReferencePrompt, resolveBaseReferenceMode, composeCharacterBaseReferencePrompt, isLikelyChildReference, stabilizeReferenceImageUrl } from './referencePrompts';
import { OutfitModelSelect, AngleModelSelect } from './ModelSelects';
import { CUSTOM_ENDPOINT_PREFIX, subscribeCustomEndpoints } from '../../services/customEndpoints';
import { generateWithEndpoint } from '../../services/endpointGenerate';
import { endpointPickerSignature, endpointDurations, endpointFrames, endpointImageInput, endpointOptions, endpointReferenceLimit, endpointSpeakingModel, endpointVideoInput, loadHubVoiceEndpoint, saveHubVoiceEndpoint } from '../../services/endpointPages';
import { CameraAngleControl } from './CameraAngleControl';
import { ReferenceCard } from './ReferenceCard';
import { AspectRatioPicker } from './AspectRatioPicker';
import { FullResModal } from './FullResModal';
import { LibraryPickerModal } from './LibraryPickerModal';
import { type SheetPictureSpec, CharacterSheetModal } from './CharacterSheetModal';
import { ShotInpaintModal } from './ShotInpaintModal';
import { DEFAULT_RELIGHT_SETTINGS, RelightModal } from './RelightModal';
import { ShotTile } from './ShotTile';
import { StyleReferencePicker } from './StyleReferencePicker';
import MarketingPhase from './MarketingPhase';
import ReviewPhase from './ReviewPhase';
import WorldbuildingPhase from './WorldbuildingPhase';
import TeamPhase from './TeamPhase';
import DirectorPhase from './DirectorPhase';
import FilmingPhase from './FilmingPhase';
import ScriptPhase from './ScriptPhase';
import type { BatchSnapshot } from '../../services/batchRun';
import type { BatchFailure } from '../../services/batchRun';
import type { BatchCheckpoint } from '../../services/batchRun';
import type { BatchPlanMode } from '../../services/batchRun';
import type { BatchPlanOptions } from '../../services/batchRun';
import type { AnyWorldModelId } from '../../services/worldModelProviderRegistry';
import type { WorldModelOption } from '../../services/worldModelProviderRegistry';
import type { SetDesignAsset } from '../../types';

export type ConceptPhaseProps = {
  addAgeVariant: (referenceId: string, age: number, label?: string) => string;
  addCustomEnvironmentCoverageZone: (referenceId: string) => void;
  AGE_PRESETS: { label: string; age: number; }[];
  angleImageModel: AngleImageModel;
  angleSameLabel: string;
  appendGarmentPieceReferenceFiles: (characterId: string, outfit: CharacterOutfit, category: GarmentCategory, files: FileList | null) => Promise<void>;
  appendOutfitReferenceFiles: (characterId: string, outfit: CharacterOutfit, files: FileList | null) => Promise<void>;
  applyReferenceVersion: (reference: ReferenceItem, nextUrl: string | null, nextAngles?: string[], modelLabel?: string | null, nextAngleMeta?: AngleMetadata[], extraVersions?: string[]) => Pick<ReferenceItem, "imageUrl" | "imageVersions" | "selectedVersionIndex" | "multiAngleUrls" | "multiAngleMeta" | "generatedBy" | "imageVersionNotes">;
  askAgentToBuildEnvironment: (reference: ReferenceItem) => void;
  canGenerateConcepts: boolean;
  canGenerateStoryboard: boolean;
  charactersMissingBase: ReferenceItem[];
  charactersMissingOutfits: ReferenceItem[];
  conceptBatch: BatchRunController;
  conceptBatchItems: BatchItem[];
  conceptBrandingSubtab: ConceptBrandingSubtab;
  conceptCharacterSubtab: ConceptCharacterSubtab;
  conceptEntityTab: ConceptEntityTab;
  conceptEnvironmentSubtab: ConceptEnvironmentSubtab;
  conceptPropSubtab: ConceptPropSubtab;
  customCoverageZoneDrafts: Record<string, string>;
  ensureReferencePrompt: (referenceId: string) => Promise<ReferenceItem | undefined>;
  environment3dEngine: Environment3dEngine;
  environmentWorldModel: AnyWorldModelId;
  environmentWorldModelOptions: WorldModelOption[];
  fileToDataUrl: (file: File) => Promise<string>;
  finalizeReferenceImage: (reference: ReferenceItem, image: MediaItem, angleUrls?: string[]) => Promise<Pick<ReferenceItem, "imageUrl" | "multiAngleUrls"> & { extraVersions?: string[]; }>;
  finalReferencePrompt: (reference: ReferenceItem) => string | undefined;
  generateAgeVariant: (referenceId: string, variantId: string) => Promise<void>;
  generateAllAgeVariants: (referenceId: string) => Promise<void>;
  generateReferenceImageWithAngles: (reference: ReferenceItem, prompt: string, aspectRatio: AspectRatioOption, baseImageUrl?: string, modelOverride?: ReferenceImageModel) => Promise<{ image: MediaItem; angleUrls?: string[]; }>;
  handleBuildEnvironment3d: (referenceId: string) => Promise<void>;
  handleError: (e: unknown) => void;
  handleGenerateAllCharacterAges: () => Promise<void>;
  handleGenerateAllCharacterAngles: () => Promise<void>;
  handleGenerateAllCharacterBases: () => Promise<void>;
  handleGenerateAllCharacterOutfits: () => Promise<void>;
  handleGenerateAllPrompts: () => Promise<void>;
  handleGenerateAllReferenceAngles: (referenceType: ReferenceItem["type"]) => Promise<void>;
  handleGenerateCharacterOutfits: (characterId: string, options?: { count?: number; }) => Promise<void>;
  handleGenerateCharacterProfile: (characterId: string) => Promise<void>;
  handleGenerateCharacterSwimsuitBase: (characterId: string) => Promise<void>;
  handleGenerateEnvironmentWorld: (referenceId: string) => Promise<void>;
  handleGenerateOutfitAngles: (characterId: string, outfitId: string) => Promise<void>;
  handleGenerateOutfitGarmentPiece: (characterId: string, outfitId: string, category: GarmentCategory) => Promise<void>;
  handleGenerateReferenceAngles: (referenceId: string) => Promise<void>;
  handleGenerateStoryboard: () => Promise<void>;
  handleReferenceUpload: (id: string, file: File) => Promise<void>;
  handleRegenerateOutfitImage: (characterId: string, outfitId: string) => Promise<void>;
  imagePromptBrief: (model: string) => string;
  imageSize: "1K" | "2K" | "4K";
  isLoading: string | boolean;
  isMultiAngleModel: boolean;
  isReferenceModelDropdownOpen: boolean;
  missingAgeCount: number;
  normalizeCoverageZoneLabel: (value: string) => string;
  onAskAssistant: (prompt: string) => void;
  onOpenWorkspace: (workspace: "EXPORT" | "PROJECTS" | "BRAND_KIT") => void;
  onSendWorldMeshToSetDesign: (asset: SetDesignAsset) => void;
  openLibraryPicker: (target: LibraryTarget) => void;
  openRelightForReference: (id: string) => boolean;
  outfitImageModel: OutfitImageModel;
  referenceAspectRatio: AspectRatioOption;
  referenceImageModel: ReferenceImageModel;
  referenceLoraScale: number;
  referenceLoraUrl: string;
  referenceModelLabel: string;
  references: ReferenceItem[];
  referenceStylePrompt: (type: ReferenceItem["type"]) => string;
  regenerateReferenceImage: (referenceId: string, options?: { promptSuffix?: string; includeCamera?: boolean; fromText?: boolean; }) => Promise<void>;
  removeAgeVariant: (referenceId: string, variantId: string) => void;
  removeGarmentPieceReference: (characterId: string, outfit: CharacterOutfit, category: GarmentCategory, url: string) => void;
  removeOutfitReference: (characterId: string, outfit: CharacterOutfit, url: string) => void;
  sameAsImageModelLabel: string;
  setActiveCharacterSheetId: React.Dispatch<React.SetStateAction<string>>;
  setActivePhase: React.Dispatch<React.SetStateAction<ProductionPhase>>;
  setAngleImageModel: (model: AngleImageModel) => void;
  setConceptBrandingSubtab: React.Dispatch<React.SetStateAction<ConceptBrandingSubtab>>;
  setConceptCharacterSubtab: React.Dispatch<React.SetStateAction<ConceptCharacterSubtab>>;
  setConceptEntityTab: React.Dispatch<React.SetStateAction<ConceptEntityTab>>;
  setConceptEnvironmentSubtab: React.Dispatch<React.SetStateAction<ConceptEnvironmentSubtab>>;
  setConceptPropSubtab: React.Dispatch<React.SetStateAction<ConceptPropSubtab>>;
  setCustomCoverageZoneDrafts: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  setEnvironment3dEngine: (engine: Environment3dEngine) => void;
  setEnvironmentWorldModel: React.Dispatch<React.SetStateAction<AnyWorldModelId>>;
  setFullResView: React.Dispatch<React.SetStateAction<{ url: string; title?: string; }>>;
  setGarmentPieceSelectedReference: (characterId: string, outfit: CharacterOutfit, category: GarmentCategory, index: number) => void;
  setImageSize: React.Dispatch<React.SetStateAction<"1K" | "2K" | "4K">>;
  setIsReferenceModelDropdownOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setOutfitImageModel: (model: OutfitImageModel) => void;
  setReferenceAspectRatio: React.Dispatch<React.SetStateAction<AspectRatioOption>>;
  setReferenceImageModel: React.Dispatch<React.SetStateAction<ReferenceImageModel>>;
  setReferenceLoraScale: React.Dispatch<React.SetStateAction<number>>;
  setReferenceLoraUrl: React.Dispatch<React.SetStateAction<string>>;
  setReferences: React.Dispatch<React.SetStateAction<ReferenceItem[]>>;
  setVeoJobStatus: React.Dispatch<React.SetStateAction<string>>;
  setVisualStyle: React.Dispatch<React.SetStateAction<string>>;
  shotPrompts: ShotPrompt[];
  storyBible: StoryBible;
  styleRefsButton: JSX.Element;
  styleSuggestions: string[];
  toggleEnvironmentCoverageZone: (referenceId: string, zone: string) => void;
  updateBible: (updates: Partial<StoryBible>) => void;
  updateCharacterOutfit: (characterId: string, outfitId: string, updates: Partial<CharacterOutfit>) => void;
  updateCharacterReference: (characterId: string, updates: Partial<ReferenceItem>) => void;
  updateReferenceFields: (id: string, updates: Partial<ReferenceItem>) => void;
  updateReferenceItem: (referenceId: string, updates: Partial<ReferenceItem>) => void;
  upsertOutfitGarmentPiece: (characterId: string, outfitId: string, category: GarmentCategory, updates: Partial<OutfitGarmentPiece>) => void;
  veoJobStatus: string;
};

const ConceptPhase: React.FC<ConceptPhaseProps> = ({
  addAgeVariant,
  addCustomEnvironmentCoverageZone,
  AGE_PRESETS,
  angleImageModel,
  angleSameLabel,
  appendGarmentPieceReferenceFiles,
  appendOutfitReferenceFiles,
  applyReferenceVersion,
  askAgentToBuildEnvironment,
  canGenerateConcepts,
  canGenerateStoryboard,
  charactersMissingBase,
  charactersMissingOutfits,
  conceptBatch,
  conceptBatchItems,
  conceptBrandingSubtab,
  conceptCharacterSubtab,
  conceptEntityTab,
  conceptEnvironmentSubtab,
  conceptPropSubtab,
  customCoverageZoneDrafts,
  ensureReferencePrompt,
  environment3dEngine,
  environmentWorldModel,
  environmentWorldModelOptions,
  fileToDataUrl,
  finalizeReferenceImage,
  finalReferencePrompt,
  generateAgeVariant,
  generateAllAgeVariants,
  generateReferenceImageWithAngles,
  handleBuildEnvironment3d,
  handleError,
  handleGenerateAllCharacterAges,
  handleGenerateAllCharacterAngles,
  handleGenerateAllCharacterBases,
  handleGenerateAllCharacterOutfits,
  handleGenerateAllPrompts,
  handleGenerateAllReferenceAngles,
  handleGenerateCharacterOutfits,
  handleGenerateCharacterProfile,
  handleGenerateCharacterSwimsuitBase,
  handleGenerateEnvironmentWorld,
  handleGenerateOutfitAngles,
  handleGenerateOutfitGarmentPiece,
  handleGenerateReferenceAngles,
  handleGenerateStoryboard,
  handleReferenceUpload,
  handleRegenerateOutfitImage,
  imagePromptBrief,
  imageSize,
  isLoading,
  isMultiAngleModel,
  isReferenceModelDropdownOpen,
  missingAgeCount,
  normalizeCoverageZoneLabel,
  onAskAssistant,
  onOpenWorkspace,
  onSendWorldMeshToSetDesign,
  openLibraryPicker,
  openRelightForReference,
  outfitImageModel,
  referenceAspectRatio,
  referenceImageModel,
  referenceLoraScale,
  referenceLoraUrl,
  referenceModelLabel,
  references,
  referenceStylePrompt,
  regenerateReferenceImage,
  removeAgeVariant,
  removeGarmentPieceReference,
  removeOutfitReference,
  sameAsImageModelLabel,
  setActiveCharacterSheetId,
  setActivePhase,
  setAngleImageModel,
  setConceptBrandingSubtab,
  setConceptCharacterSubtab,
  setConceptEntityTab,
  setConceptEnvironmentSubtab,
  setConceptPropSubtab,
  setCustomCoverageZoneDrafts,
  setEnvironment3dEngine,
  setEnvironmentWorldModel,
  setFullResView,
  setGarmentPieceSelectedReference,
  setImageSize,
  setIsReferenceModelDropdownOpen,
  setOutfitImageModel,
  setReferenceAspectRatio,
  setReferenceImageModel,
  setReferenceLoraScale,
  setReferenceLoraUrl,
  setReferences,
  setVeoJobStatus,
  setVisualStyle,
  shotPrompts,
  storyBible,
  styleRefsButton,
  styleSuggestions,
  toggleEnvironmentCoverageZone,
  updateBible,
  updateCharacterOutfit,
  updateCharacterReference,
  updateReferenceFields,
  updateReferenceItem,
  upsertOutfitGarmentPiece,
  veoJobStatus,
}) => {
    // Stop on a reference card: inside a batch it leaves the batch, otherwise it ends the picture directly (plan 99).
    const stopReferenceImage = (id: string) => { if (!conceptBatch.stopItem(id)) stopShotRun(shotRunKey('image', id)); };
    const [setupOpen, setSetupOpen] = useState(false);
    const [setupFocus, setSetupFocus] = useState<{ id: string; stamp: number } | null>(null);
    const setupDrawerRef = useRef<HTMLDetailsElement | null>(null);
    // A chip opens the image setup and then the matching control scrolls into view and takes focus.
    useEffect(() => {
        if (!setupFocus) return undefined;
        const timer = window.setTimeout(() => {
            const node = setupDrawerRef.current?.querySelector(`[data-automation-id="${setupFocus.id}"]`) as HTMLElement | null;
            if (focusSetupTarget(node)) window.setTimeout(() => node?.removeAttribute('data-setup-flash'), 1600);
            setSetupFocus(null);
        }, 60);
        return () => window.clearTimeout(timer);
    }, [setupFocus]);
    const conceptCount = (type: 'character' | 'environment' | 'prop' | 'product') => references.filter((r) => r.type === type).length;
    const conceptAreas: Array<{ id: ConceptEntityTab; label: string; count?: number }> = [
        { id: 'characters', label: 'Characters', count: conceptCount('character') },
        { id: 'environments', label: 'Environments', count: conceptCount('environment') },
        { id: 'props', label: 'Props', count: conceptCount('prop') },
        { id: 'branding', label: 'Products', count: conceptCount('product') },
        { id: 'brand_kit', label: 'Brand Kit' },
    ];
    const modelLabel = referenceModelName(referenceImageModel) === referenceImageModel ? 'Unknown model' : referenceModelName(referenceImageModel);
    const hasImageSize = (referenceImageModel === 'gemini-pro' || referenceImageModel === 'gemini-flash' || referenceImageModel === 'nano-21' || referenceImageModel === 'nano-banana-2-fal' || referenceImageModel === 'nano-banana-21-fal' || referenceImageModel === 'wan-v27-image-pro-replicate' || referenceImageModel === 'seedream' || referenceImageModel === 'qwen-21-fal' || referenceImageModel === 'machgen-flux2-dev' || referenceImageModel === 'machgen-hidream-o1');
    const setupChips: SetupChip[] = [
        { id: 'aspect', label: 'Aspect', value: formatCinemascopeLabel(referenceAspectRatio), on: setupOpen },
        { id: 'model', label: 'Model', value: modelLabel, title: referenceImageModel, on: setupOpen },
        { id: 'cost', label: 'Cost', value: priceChip(picturePrice(referenceImageModel)), on: setupOpen },
        ...(hasImageSize ? [{ id: 'size', label: 'Size', value: imageSize, on: setupOpen }] : []),
    ];
    return (
<div className="space-y-8 cp-page">
                                <ActionBar title="Concept & Casting" hint="Review extracted assets and generate visual references.">
                                            {referenceImageModel === 'veo-studio-image' && <>
                                                <button type="button" className="text-xs app-button app-secondary mt-2" onClick={() => { void getVeoStudioJobSummary().then(setVeoJobStatus).catch(handleError); }}>VEO job status</button>
                                                {veoJobStatus && <p role="status" className="text-xs mt-2 break-words">{veoJobStatus}</p>}
                                            </>}
                                        {canGenerateConcepts && (
                                            <>
                                                <button
                                                    onClick={handleGenerateAllPrompts}
                                                    disabled={Boolean(isLoading)}
                                                    className="app-button app-secondary"
                                                >
                                                    <EditIcon className="w-5 h-5" /> Write All Prompts
                                                </button>
                                                <BatchControls batch={conceptBatch} items={conceptBatchItems} verb="Generate" laneKind="image" disabled={Boolean(isLoading)} disabledReason="Pictures are being made now. Wait, or press Stop on the bar at the top." />
                                            </>
                                        )}
                                        <button
                                            onClick={() => {
                                                if (canGenerateStoryboard) {
                                                    void handleGenerateStoryboard();
                                                }
                                                setActivePhase('storyboard');
                                            }}
                                            className={`app-button ${references.every((ref) => ref.imageUrl || ref.voiceOnly) && references.length > 0 ? 'app-primary' : 'app-secondary'} phase-next`}
                                        >
                                            Next: Storyboard <span aria-hidden="true">→</span>
                                        </button>
                                </ActionBar>
                                <SetupChips chips={setupChips} onChip={(id) => { setSetupOpen(true); setSetupFocus({ id: id === 'aspect' ? 'concept.setup.aspect' : id === 'size' ? 'concept.setup.size' : 'concept.setup.model', stamp: Date.now() }); }} />
                                <details ref={setupDrawerRef} data-automation-id="concept.setup.drawer" className="ck-setup__drawer" open={setupOpen} onToggle={(event) => setSetupOpen((event.currentTarget as HTMLDetailsElement).open)}>
                                    <summary>Image setup<small>{referenceAspectRatio} · {modelLabel}</small></summary>
                                    <div className="ck-setup__body">
                                        <div className="cp-tools">
                                        <div data-automation-id="concept.setup.aspect"><AspectRatioPicker value={referenceAspectRatio} onChange={setReferenceAspectRatio} /></div>
                                        {styleRefsButton}
                                        <div className="flex items-center gap-2 bg-card p-1 rounded-lg border border-line" data-automation-id="concept.setup.model">
                                            <span className="text-xs font-bold text-fg-muted px-2">Model:</span>
                                            <div className={`relative w-full min-w-[220px] ${isReferenceModelDropdownOpen ? 'z-30' : ''}`}>
                                                <div
                                                    className="app-input cursor-pointer flex items-center justify-between bg-panel border-line hover:border-accent/50 py-1.5 px-2 rounded"
                                                    onClick={() => setIsReferenceModelDropdownOpen(!isReferenceModelDropdownOpen)}
                                                >
                                                    <div className="flex items-center gap-2">
                                                        {referenceModelOptions().find(o => o.id === referenceImageModel)?.icon ? (
                                                            <img src={referenceModelOptions().find(o => o.id === referenceImageModel)?.icon} className="w-4 h-4 rounded object-contain bg-inset" alt="" />
                                                        ) : (
                                                            <div className="w-4 h-4 rounded bg-card flex items-center justify-center border border-line">
                                                                <span className="text-[10px] uppercase font-bold text-fg-muted">{referenceModelOptions().find(o => o.id === referenceImageModel)?.provider[0]}</span>
                                                            </div>
                                                        )}
                                                        <span className="text-fg text-xs font-bold">{referenceModelOptions().find(o => o.id === referenceImageModel)?.label}</span>
                                                        {findModelCapability(referenceImageModel, 'project-hub') && (
                                                            <span className="model-capability-status">{describeModelStatus(findModelCapability(referenceImageModel, 'project-hub')!)}</span>
                                                        )}
                                                    </div>
                                                    <span className="text-fg-subtle text-[10px] ml-2" aria-hidden="true">▼</span>
                                                </div>
                                                {isReferenceModelDropdownOpen && (
                                                    <div className="absolute top-full left-0 mt-1 w-[300px] max-h-[300px] overflow-y-auto bg-panel border border-accent/30 rounded shadow-2xl shadow-indigo-900/10">
                                                        <ModelDropdownBody options={referenceModelOptions().filter((option) => isModelOptionVisible(option.id, 'project-hub', referenceImageModel))} render={(option) => (
                                                            <div
                                                                key={option.id}
                                                                className={`p-2 cursor-pointer hover:bg-accent/40 border-b border-line/80 last:border-0 flex items-start gap-2 transition-colors ${referenceImageModel === option.id ? 'bg-accent-fill/40' : ''}`}
                                                                onClick={() => {
                                                                    if (option.id === 'seedream' && imageSize === '1K') setImageSize('2K');
                                                                    setReferenceImageModel(option.id);
                                                                    setIsReferenceModelDropdownOpen(false);
                                                                }}
                                                            >
                                                                {option.icon ? (
                                                                    <img src={option.icon} className="w-8 h-8 rounded mt-0.5 object-cover bg-inset shadow-sm border border-line" alt="" />
                                                                ) : (
                                                                    <div className="w-8 h-8 rounded mt-0.5 bg-card flex items-center justify-center flex-shrink-0 shadow-sm border border-line">
                                                                        <span className="text-xs text-fg-muted font-bold uppercase">{option.provider[0]}</span>
                                                                    </div>
                                                                )}
                                                                <div className="flex flex-col flex-1">
                                                                    <div className="flex items-center justify-between gap-2">
                                                                        <span className={`text-[11px] font-bold ${referenceImageModel === option.id ? 'text-accent' : 'text-fg'}`}>{option.label}</span>
                                                                        <div className="flex items-center gap-1">
                                                                            {option.badge && (
                                                                                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${option.badge.includes('Recommended') ? 'bg-warn/20 text-warn border border-warn/30' : option.badge.includes('Cheapest') ? 'bg-success/20 text-success border border-success/30' : 'bg-accent/20 text-accent border border-accent/30'}`}>{option.badge}</span>
                                                                            )}
                                                                            <span className="text-[10px] uppercase tracking-wider text-fg-muted px-1 py-0.5 bg-surface/80 rounded border border-line">{option.provider}</span>
                                                                        </div>
                                                                    </div>
                                                                    {option.goodFor && (
                                                                        <span className="text-[10px] mt-0.5 leading-snug break-words pr-1" style={{ color: 'var(--app-muted)' }}>{option.goodFor}</span>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        )} />
                                                    </div>
                                                )}
                                            </div>
                                            <PriceLine className="px-1" ask={picturePrice(referenceImageModel)} />
                                            {hasImageSize && (
                                                <select
                                                    data-automation-id="concept.setup.size"
                                                    aria-label="Output size"
                                                    value={imageSize}
                                                    onChange={(e) => setImageSize(e.target.value as any)}
                                                    className="bg-raised text-fg text-xs font-bold py-1 px-2 rounded focus:outline-none"
                                                >
                                                    {referenceImageModel === 'seedream' ? (
                                                        <>
                                                            <option value="2K">2K</option>
                                                            <option value="4K">4K</option>
                                                        </>
                                                    ) : (
                                                        <>
                                                            <option value="1K">1K</option>
                                                            <option value="2K">2K</option>
                                                            <option value="4K">4K</option>
                                                        </>
                                                    )}
                                                </select>
                                            )}
                                        </div>
                                        {(['flux', 'flux-2-klein', 'flux-2-turbo', 'z-image', 'z-turbo'] as ReferenceImageModel[]).includes(referenceImageModel) && (
                                            <div className="flex items-center gap-2 bg-card p-1 rounded-lg border border-line">
                                                <span className="text-xs font-bold text-fg-muted px-2">LoRA:</span>
                                                <input
                                                    value={referenceLoraUrl}
                                                    onChange={(e) => setReferenceLoraUrl(e.target.value)}
                                                    placeholder="LoRA URL (optional)"
                                                    className="bg-raised text-fg text-xs py-1 px-2 rounded focus:outline-none min-w-[180px]"
                                                />
                                                <input
                                                    type="number"
                                                    min={0}
                                                    max={1}
                                                    step={0.05}
                                                    value={referenceLoraScale}
                                                    onChange={(e) => setReferenceLoraScale(Number(e.target.value))}
                                                    className="bg-raised text-fg text-xs py-1 px-2 rounded focus:outline-none w-16"
                                                />
                                            </div>
                                        )}
                                        </div>
                                    </div>
                                </details>

                                {styleSuggestions.length > 0 && (
                                    <div className="flex gap-2 overflow-x-auto pb-2">
                                        <span className="text-xs font-bold text-fg-subtle py-1">Suggested Styles:</span>
                                        {styleSuggestions.map(style => (
                                            <button key={style} onClick={() => setVisualStyle(prev => prev ? `${prev}, ${style}` : style)} className="text-[10px] bg-card hover:brightness-110 text-accent px-3 py-1 rounded-full border border-accent/30 whitespace-nowrap">
                                                {style}
                                            </button>
                                        ))}
                                    </div>
                                )}

                                <div className="space-y-2">
                                    <div className="cp-areas" role="tablist" aria-label="Concept Areas">
                                        <span className="cp-areas__label">Concept Areas</span>
                                        {conceptAreas.map((area) => (
                                            <button key={area.id} type="button" role="tab" aria-selected={conceptEntityTab === area.id} onClick={() => setConceptEntityTab(area.id)} className={`settings-tab ${conceptEntityTab === area.id ? 'settings-tab--on' : ''}`}>
                                                {area.label}{typeof area.count === 'number' ? <small>{area.count}</small> : null}
                                            </button>
                                        ))}
                                    </div>
                                    <div className={`flex flex-wrap items-center gap-2 ${conceptEntityTab === 'brand_kit' ? 'hidden' : ''}`}>
                                        <span className="text-[10px] uppercase tracking-wide text-fg-subtle">Tab</span>
                                        {conceptEntityTab === 'characters' && (
                                            <>
                                                <button
                                                    type="button"
                                                    onClick={() => setConceptCharacterSubtab('base_ref')}
                                                    className={`text-xs px-3 py-1.5 rounded border ${conceptCharacterSubtab === 'base_ref' ? 'bg-accent-fill/80 text-white border-accent' : 'bg-panel text-fg-muted border-line hover:border-line-strong'}`}
                                                >
                                                    Base Ref
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setConceptCharacterSubtab('angles')}
                                                    className={`text-xs px-3 py-1.5 rounded border ${conceptCharacterSubtab === 'angles' ? 'bg-accent-fill/80 text-white border-accent' : 'bg-panel text-fg-muted border-line hover:border-line-strong'}`}
                                                >
                                                    Angles
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setConceptCharacterSubtab('outfits')}
                                                    className={`text-xs px-3 py-1.5 rounded border ${conceptCharacterSubtab === 'outfits' ? 'bg-accent-fill/80 text-white border-accent' : 'bg-panel text-fg-muted border-line hover:border-line-strong'}`}
                                                >
                                                    Outfits
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setConceptCharacterSubtab('ages')}
                                                    className={`text-xs px-3 py-1.5 rounded border ${conceptCharacterSubtab === 'ages' ? 'bg-accent-fill/80 text-white border-accent' : 'bg-panel text-fg-muted border-line hover:border-line-strong'}`}
                                                >
                                                    Ages
                                                </button>
                                            </>
                                        )}
                                        {conceptEntityTab === 'environments' && (
                                            <>
                                                <button
                                                    type="button"
                                                    onClick={() => setConceptEnvironmentSubtab('base_ref')}
                                                    className={`text-xs px-3 py-1.5 rounded border ${conceptEnvironmentSubtab === 'base_ref' ? 'bg-accent-fill/80 text-white border-accent' : 'bg-panel text-fg-muted border-line hover:border-line-strong'}`}
                                                >
                                                    Base Ref
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setConceptEnvironmentSubtab('angles')}
                                                    className={`text-xs px-3 py-1.5 rounded border ${conceptEnvironmentSubtab === 'angles' ? 'bg-accent-fill/80 text-white border-accent' : 'bg-panel text-fg-muted border-line hover:border-line-strong'}`}
                                                >
                                                    Angles
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setConceptEnvironmentSubtab('time_of_day')}
                                                    className={`text-xs px-3 py-1.5 rounded border ${conceptEnvironmentSubtab === 'time_of_day' ? 'bg-accent-fill/80 text-white border-accent' : 'bg-panel text-fg-muted border-line hover:border-line-strong'}`}
                                                >
                                                    Time of Day
                                                </button>
                                            </>
                                        )}
                                        {conceptEntityTab === 'props' && (
                                            <>
                                                <button
                                                    type="button"
                                                    onClick={() => setConceptPropSubtab('base_ref')}
                                                    className={`text-xs px-3 py-1.5 rounded border ${conceptPropSubtab === 'base_ref' ? 'bg-accent-fill/80 text-white border-accent' : 'bg-panel text-fg-muted border-line hover:border-line-strong'}`}
                                                >
                                                    Base Ref
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setConceptPropSubtab('angles')}
                                                    className={`text-xs px-3 py-1.5 rounded border ${conceptPropSubtab === 'angles' ? 'bg-accent-fill/80 text-white border-accent' : 'bg-panel text-fg-muted border-line hover:border-line-strong'}`}
                                                >
                                                    Angles
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setConceptPropSubtab('state')}
                                                    className={`text-xs px-3 py-1.5 rounded border ${conceptPropSubtab === 'state' ? 'bg-accent-fill/80 text-white border-accent' : 'bg-panel text-fg-muted border-line hover:border-line-strong'}`}
                                                >
                                                    State
                                                </button>
                                            </>
                                        )}
                                        {conceptEntityTab === 'branding' && (
                                            <>
                                                <button
                                                    type="button"
                                                    onClick={() => setConceptBrandingSubtab('base_ref')}
                                                    className={`text-xs px-3 py-1.5 rounded border ${conceptBrandingSubtab === 'base_ref' ? 'bg-accent-fill/80 text-white border-accent' : 'bg-panel text-fg-muted border-line hover:border-line-strong'}`}
                                                >
                                                    Base Ref
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setConceptBrandingSubtab('variations')}
                                                    className={`text-xs px-3 py-1.5 rounded border ${conceptBrandingSubtab === 'variations' ? 'bg-accent-fill/80 text-white border-accent' : 'bg-panel text-fg-muted border-line hover:border-line-strong'}`}
                                                >
                                                    Variations
                                                </button>
                                            </>
                                        )}
                                    </div>
                                </div>

                                {conceptEntityTab === 'brand_kit' && (
                                    <ConceptBrandKitPanel
                                        kitId={storyBible.brandKitId || null}
                                        onChange={(kitId) => updateBible({ brandKitId: kitId || undefined })}
                                        onOpenBrandKits={onOpenWorkspace ? () => onOpenWorkspace('BRAND_KIT') : undefined}
                                        sampleImageUrl={shotPrompts.find((shot) => shot.imageUrl)?.imageUrl || null}
                                        frameWidth={isPortraitAspect(referenceAspectRatio) ? 1080 : 1920}
                                        frameHeight={isPortraitAspect(referenceAspectRatio) ? 1920 : 1080}
                                    />
                                )}

                                {/* Products: real items that appear inside the shots */}
                                {conceptEntityTab === 'branding' && (
                                    <div>
                                        <div className="flex items-center gap-2 mb-2">
                                            <div className="p-2 bg-danger/20 rounded-lg">
                                                <BoxIcon className="w-6 h-6 text-danger" />
                                            </div>
                                            <h3 className="text-xl font-bold text-fg">Products</h3>
                                        </div>
                                        <ConceptAreaHelp area="branding" />
                                        {conceptBrandingSubtab === 'base_ref' && (
                                            <ReferenceInspectorGrid noun="product"
                                                items={references.filter(r => r.type === 'product')}
                                                addTile={(
                                                <button onClick={() => setReferences(prev => [...prev, { id: `prod-${Date.now()}`, type: 'product', name: 'New Product', description: '', prompt: '', imageUrl: null, isGenerating: false, tags: [] }])} className="aspect-[3/4] rounded-xl border-2 border-dashed border-line flex flex-col items-center justify-center text-fg-subtle hover:border-danger hover:text-danger transition-all group bg-panel/30">
                                                    <div className="w-12 h-12 rounded-full border-2 border-line-strong flex items-center justify-center group-hover:border-danger mb-2 transition-colors">
                                                        <span className="text-2xl font-light">+</span>
                                                    </div>
                                                    <span className="text-sm font-medium">Add Product</span>
                                                </button>
                                                )}
                                                renderCard={(ref) => (
                                                    <ReferenceCard onStopImage={stopReferenceImage} previewModelId={referenceImageModel} finalPromptFor={finalReferencePrompt}
                                                        aspect={isPortraitAspect(referenceAspectRatio) ? '3 / 4' : aspectRatioToCss(referenceAspectRatio)}
                                                        key={ref.id}
                                                        reference={ref}
                                                        onUpdate={updateReferenceFields}
                                                        showCameraControls={isMultiAngleModel}
                                                        onGenerateDetails={async (id) => {
                                                            const { prompt, tags } = await generateReferenceDetails(
                                                                ref.type,
                                                                ref.name,
                                                                ref.description,
                                                                storyBible.script,
                                                                imagePromptBrief(referenceImageModel)
                                                            );
                                                            setReferences(prev => prev.map(r => r.id === id ? { ...r, prompt, tags } : r));
                                                        }}
                                                        onRegenerateImage={async (id) => {
                                                            await regenerateReferenceImage(id);
                                                        }}
                                                        onRegenerateFromText={async (id) => {
                                                            await regenerateReferenceImage(id, { fromText: true });
                                                        }}
                                                        onUpload={handleReferenceUpload}
                                                        onImportFromLibrary={(id) => openLibraryPicker({ kind: 'reference', id })}
                                                        onRemove={(id) => setReferences(prev => prev.filter(r => r.id !== id))}
                                                        onViewFull={(url, title) => setFullResView({ url, title })}
                                                        onRelight={openRelightForReference}
                                                    />
                                                )}
                                            />
                                        )}
                                        {conceptBrandingSubtab === 'variations' && (
                                            <div className="space-y-4">
                                                <div className="text-xs text-fg-muted bg-panel/60 border border-line rounded-lg p-3">
                                                    Create logo/product variants by colorway and usage context (e.g. on packaging, on uniforms, on props).
                                                </div>
                                                {references.filter(r => r.type === 'product').length === 0 && (
                                                    <EmptyState title="No products yet" text="Add a product/logo first in Base Ref." />
                                                )}
                                                {references.filter(r => r.type === 'product').map(ref => {
                                                    const versions = (ref.imageVersions || []).filter(Boolean);
                                                    return (
                                                        <div key={`${ref.id}-branding-variation`} className="bg-panel/50 border border-line rounded-lg p-4 space-y-3">
                                                            <div className="flex items-center gap-3">
                                                                <div className="w-16 h-16 rounded border border-line overflow-hidden bg-surface flex items-center justify-center text-[10px] text-fg-subtle">
                                                                    {ref.imageUrl ? <img src={ref.imageUrl} alt={ref.name} className="w-full h-full object-cover" /> : 'No image'}
                                                                </div>
                                                                <div className="flex-1">
                                                                    <div className="text-sm font-semibold text-fg">{ref.name || 'Brand Asset'}</div>
                                                                    <div className="text-[10px] text-fg-subtle">Base ref + variation prompts</div>
                                                                </div>
                                                            </div>
                                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                                                <textarea
                                                                    value={ref.brandingColorNotes || ''}
                                                                    onChange={(e) => updateReferenceItem(ref.id, { brandingColorNotes: e.target.value })}
                                                                    rows={2}
                                                                    placeholder="Color variations (e.g. white logo on black, monochrome, red accent)"
                                                                    className="w-full bg-panel text-fg text-xs p-2 rounded border border-line focus:border-danger"
                                                                />
                                                                <textarea
                                                                    value={ref.brandingApplicationPrompt || ''}
                                                                    onChange={(e) => updateReferenceItem(ref.id, { brandingApplicationPrompt: e.target.value })}
                                                                    rows={2}
                                                                    placeholder="Application context (e.g. logo embroidered on jacket, logo on coffee mug)"
                                                                    className="w-full bg-panel text-fg text-xs p-2 rounded border border-line focus:border-danger"
                                                                />
                                                            </div>
                                                            <div className="flex flex-wrap gap-2">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => regenerateReferenceImage(ref.id, {
                                                                        includeCamera: false,
                                                                        promptSuffix: [
                                                                            ref.brandingColorNotes ? `Color variants: ${ref.brandingColorNotes}` : '',
                                                                            ref.brandingApplicationPrompt ? `Placement/context: ${ref.brandingApplicationPrompt}` : ''
                                                                        ].filter(Boolean).join('. ')
                                                                    })}
                                                                    className="text-xs px-3 py-1.5 rounded bg-pink-700 text-white hover:bg-pink-600"
                                                                >
                                                                    {ref.isGenerating ? 'Generating...' : 'Generate Variant'}
                                                                </button>
                                                            </div>
                                                            {versions.length > 0 && (
                                                                <div className="space-y-1">
                                                                    <div className="text-[10px] uppercase tracking-wide text-fg-subtle">Generated Variants</div>
                                                                    <div className="flex gap-2 overflow-x-auto custom-scrollbar pb-1">
                                                                        {versions.map((url, index) => (
                                                                            <button
                                                                                key={`${ref.id}-brand-version-${index}`}
                                                                                type="button"
                                                                                onClick={() => {
                                                                                    setReferences(prev => prev.map(item => item.id === ref.id ? {
                                                                                        ...item,
                                                                                        imageUrl: url,
                                                                                        selectedVersionIndex: index
                                                                                    } : item));
                                                                                }}
                                                                                className={`w-16 h-16 rounded-md overflow-hidden border ${url === ref.imageUrl ? 'border-danger' : 'border-line'} flex-shrink-0`}
                                                                                title="Set as active variant"
                                                                            >
                                                                                <img src={url} alt={`${ref.name} variant ${index + 1}`} className="w-full h-full object-cover" />
                                                                            </button>
                                                                        ))}
                                                                    </div>
                                                                </div>
                                                            )}
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </div>
                                )}

                                {/* Characters Section */}
                                {conceptEntityTab === 'characters' && (
                                    <div>
                                        <div className="flex items-center justify-between mb-2">
                                            <div className="flex items-center gap-2">
                                                <div className="p-2 bg-accent/20 rounded-lg">
                                                    <UserCircleIcon className="w-6 h-6 text-accent" />
                                                </div>
                                                <h3 className="text-xl font-bold text-fg">Characters</h3>
                                            </div>
                                            {conceptCharacterSubtab === 'angles' && (
                                                <button
                                                    onClick={handleGenerateAllCharacterAngles}
                                                    disabled={references.some(ref => ref.type === 'character' && ref.isGeneratingAngles)}
                                                    className="text-xs font-semibold px-3 py-1.5 rounded bg-accent-fill text-white hover:brightness-110"
                                                >
                                                    Generate All Angles
                                                </button>
                                            )}
                                            {conceptCharacterSubtab === 'base_ref' && (
                                                <button
                                                    onClick={() => { void handleGenerateAllCharacterBases(); }}
                                                    disabled={Boolean(isLoading) || charactersMissingBase.length === 0}
                                                    title={charactersMissingBase.length === 0 ? 'Every character already has a base image.' : `Generate the base image for ${charactersMissingBase.length} character(s) that have none.`}
                                                    className="text-xs font-semibold px-3 py-1.5 rounded bg-accent-fill text-white hover:brightness-110 disabled:opacity-50"
                                                >
                                                    Generate All Characters{charactersMissingBase.length > 0 ? ` (${charactersMissingBase.length})` : ''}
                                                </button>
                                            )}
                                            {conceptCharacterSubtab === 'outfits' && (
                                                <button
                                                    onClick={() => { void handleGenerateAllCharacterOutfits(); }}
                                                    disabled={Boolean(isLoading) || charactersMissingOutfits.length === 0}
                                                    title={charactersMissingOutfits.length === 0 ? 'No character with a base image is waiting for outfits.' : `Generate outfits for ${charactersMissingOutfits.length} character(s) that have none yet.`}
                                                    className="text-xs font-semibold px-3 py-1.5 rounded bg-accent-fill text-white hover:brightness-110 disabled:opacity-50"
                                                >
                                                    Generate All Outfits{charactersMissingOutfits.length > 0 ? ` (${charactersMissingOutfits.length})` : ''}
                                                </button>
                                            )}
                                            {conceptCharacterSubtab === 'ages' && (
                                                <button
                                                    onClick={() => { void handleGenerateAllCharacterAges(); }}
                                                    disabled={Boolean(isLoading) || missingAgeCount === 0}
                                                    title={missingAgeCount === 0 ? 'Add an age to a character first; nothing is waiting to be generated.' : `Generate the ${missingAgeCount} age image(s) that are still missing.`}
                                                    className="text-xs font-semibold px-3 py-1.5 rounded bg-accent-fill text-white hover:brightness-110 disabled:opacity-50"
                                                >
                                                    Generate All Ages{missingAgeCount > 0 ? ` (${missingAgeCount})` : ''}
                                                </button>
                                            )}
                                        </div>
                                        <ConceptAreaHelp area="characters" />
                                        {conceptCharacterSubtab === 'angles' && (
                                            <div className="text-xs text-fg-muted bg-panel/60 border border-line rounded-lg p-3 mb-4">
                                                Standard angle set from base reference: left side, right side, back view, and face close-up. Character views use portrait 3:4 framing without the storyboard's cinematic crop.
                                            </div>
                                        )}
                                        <ReferenceInspectorGrid noun="character" hidden={conceptCharacterSubtab === 'outfits' || conceptCharacterSubtab === 'ages'}
                                            items={references.filter(r => r.type === 'character')}
                                            addTile={(
                                            <button onClick={() => setReferences(prev => [...prev, { id: `char-${Date.now()}`, type: 'character', name: 'New Character', description: '', prompt: '', imageUrl: null, isGenerating: false, tags: [], characterBackground: 'white', characterPerspective: 'full_body' }])} className="aspect-[3/4] rounded-xl border-2 border-dashed border-line flex flex-col items-center justify-center text-fg-subtle hover:border-accent hover:text-accent transition-all group bg-panel/30">
                                                <div className="w-12 h-12 rounded-full border-2 border-line-strong flex items-center justify-center group-hover:border-accent mb-2 transition-colors">
                                                    <span className="text-2xl font-light">+</span>
                                                </div>
                                                <span className="text-sm font-medium">Add Character</span>
                                            </button>
                                            )}
                                            renderCard={(ref) => (
                                                <ReferenceCard onStopImage={stopReferenceImage} previewModelId={referenceImageModel} finalPromptFor={finalReferencePrompt}
                                                    aspect="3 / 4"
                                                    key={ref.id}
                                                    reference={ref}
                                                    onUpdate={updateReferenceFields}
                                                    showCameraControls={isMultiAngleModel}
                                                    detailsLabel="Character Sheet"
                                                    showAngleStrip
                                                    onOpenSheet={setActiveCharacterSheetId}
                                                    // A wrong base picture (Wick the moth drawn as a toddler) comes back through Generate again, which hands it to the model; start over uses the text alone (APP-943).
                                                    onRegenerateFromText={async (id) => {
                                                        await regenerateReferenceImage(id, { fromText: true });
                                                    }}
                                                    onGenerateDetails={async (id) => {
                                                        const { prompt, tags } = await generateReferenceDetails(
                                                            ref.type,
                                                            ref.name,
                                                            ref.description,
                                                            storyBible.script,
                                                            imagePromptBrief(referenceImageModel)
                                                        );
                                                        setReferences(prev => prev.map(r => r.id === id ? { ...r, prompt, tags } : r));
                                                    }}
                                                    onRegenerateImage={async (id) => {
                                                        setReferences(prev => prev.map(r => r.id === id ? { ...r, isGenerating: true } : r));
                                                        try {
                                                            const prepared = (await ensureReferencePrompt(id)) || ref;
                                                            const imagePrompt = composeCharacterBaseReferencePrompt(prepared, { includeCamera: isMultiAngleModel, stylePrompt: referenceStylePrompt('character') });
                                                            const { image, angleUrls } = await generateReferenceImageWithAngles(
                                                                ref,
                                                                imagePrompt,
                                                                referenceAspectRatio,
                                                                ref.imageUrl || undefined
                                                            );
                                                            const finalImage = await finalizeReferenceImage(ref, image, angleUrls);
                                                            setReferences(prev => prev.map(r => r.id === id ? { ...r, ...applyReferenceVersion(r, finalImage.imageUrl, finalImage.multiAngleUrls, referenceModelLabel, undefined, finalImage.extraVersions), isGenerating: false } : r));
                                                        } catch (e) {
                                                            setReferences(prev => prev.map(r => r.id === id ? { ...r, isGenerating: false } : r));
                                                            handleError(e);
                                                        }
                                                    }}
                                                    onUpload={handleReferenceUpload}
                                                    onImportFromLibrary={(id) => openLibraryPicker({ kind: 'reference', id })}
                                                    onRemove={(id) => setReferences(prev => prev.filter(r => r.id !== id))}
                                                    onViewFull={(url, title) => setFullResView({ url, title })}
                                                    onRelight={openRelightForReference}
                                                    detailsContent={(
                                                        <div className="space-y-3">
                                                            {isMultiAngleModel && (
                                                                <CameraAngleControl
                                                                    yaw={ref.cameraYaw}
                                                                    pitch={ref.cameraPitch}
                                                                    onChange={(next) => setReferences(prev => prev.map(r => r.id === ref.id ? { ...r, ...next } : r))}
                                                                />
                                                            )}
                                                            <div className="grid grid-cols-2 gap-2">
                                                                <div>
                                                                    <label className="text-[10px] uppercase tracking-wide text-fg-subtle">Background</label>
                                                                    <select
                                                                        value={ref.characterBackground || 'auto'}
                                                                        onChange={(e) => setReferences(prev => prev.map(r => r.id === ref.id ? { ...r, characterBackground: e.target.value as any } : r))}
                                                                        className="w-full bg-panel text-fg text-xs p-2 rounded border border-line-strong focus:border-accent"
                                                                    >
                                                                        {CHARACTER_BACKGROUND_OPTIONS.map(option => (
                                                                            <option key={option.value} value={option.value}>{option.label}</option>
                                                                        ))}
                                                                    </select>
                                                                </div>
                                                                <div>
                                                                    <label className="text-[10px] uppercase tracking-wide text-fg-subtle">Perspective</label>
                                                                    <select
                                                                        value={ref.characterPerspective || 'auto'}
                                                                        onChange={(e) => setReferences(prev => prev.map(r => r.id === ref.id ? { ...r, characterPerspective: e.target.value as any } : r))}
                                                                        className="w-full bg-panel text-fg text-xs p-2 rounded border border-line-strong focus:border-accent"
                                                                    >
                                                                        {CHARACTER_PERSPECTIVE_OPTIONS.map(option => (
                                                                            <option key={option.value} value={option.value}>{option.label}</option>
                                                                        ))}
                                                                    </select>
                                                                </div>
                                                            </div>
                                                            <div className="flex flex-wrap gap-2">
                                                                <button
                                                                    onClick={() => handleGenerateCharacterProfile(ref.id)}
                                                                    className="text-[10px] px-2 py-1 rounded bg-raised text-fg hover:bg-raised-2"
                                                                >
                                                                    Auto Profile
                                                                </button>
                                                                <button
                                                                    onClick={() => handleGenerateCharacterOutfits(ref.id)}
                                                                    className="text-[10px] px-2 py-1 rounded bg-action text-white hover:brightness-110"
                                                                >
                                                                    {ref.isGeneratingOutfits ? 'Generating Outfits...' : 'Generate Outfits'}
                                                                </button>
                                                                <OutfitModelSelect
                                                                    value={outfitImageModel}
                                                                    onChange={setOutfitImageModel}
                                                                    sameLabel={sameAsImageModelLabel}
                                                                    className="bg-card text-fg text-[10px] px-1.5 py-1 rounded border border-line max-w-[14rem]"
                                                                />
                                                            </div>
                                                            <label className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-fg">
                                                                <input type="checkbox" checked={Boolean(ref.useNotesInPrompts)} onChange={(e) => setReferences(prev => prev.map(r => r.id === ref.id ? { ...r, useNotesInPrompts: e.target.checked } : r))} />
                                                                Use these notes when drawing and filming
                                                                <span className="font-normal text-fg-muted">Rules, gestures, personality and design notes go into the prompts. Off until you switch it on.</span>
                                                            </label>
                                                            <textarea
                                                                value={ref.personalityNotes || ''}
                                                                onChange={(e) => setReferences(prev => prev.map(r => r.id === ref.id ? { ...r, personalityNotes: e.target.value } : r))}
                                                                placeholder="Personality & emotional tone"
                                                                rows={2}
                                                                className="w-full bg-panel text-fg text-xs p-2 rounded border border-line-strong focus:border-accent"
                                                            />
                                                            <textarea
                                                                value={ref.voiceNotes || ''}
                                                                onChange={(e) => setReferences(prev => prev.map(r => r.id === ref.id ? { ...r, voiceNotes: e.target.value } : r))}
                                                                placeholder="Voice, accent, cadence"
                                                                rows={2}
                                                                className="w-full bg-panel text-fg text-xs p-2 rounded border border-line-strong focus:border-accent"
                                                            />
                                                            <CharacterVoicePicker
                                                                characterName={ref.name}
                                                                profile={ref.voiceProfile}
                                                                outputFormat={ref.elevenLabsOutputFormat}
                                                                onChange={(next) => setReferences(prev => prev.map(r => (r.id !== ref.id ? r : next ? { ...r, voiceProfile: next, ...legacyPatchForPick(next) } : withoutVoice(r))))}
                                                                onOutputFormat={(format) => setReferences(prev => prev.map(r => (r.id === ref.id ? { ...r, elevenLabsOutputFormat: format } : r)))}
                                                            />
                                                            <CharacterChatPanel character={ref} bible={storyBible} onScript={(script) => updateBible({ script })} />
                                                            <textarea
                                                                value={ref.backstory || ''}
                                                                onChange={(e) => setReferences(prev => prev.map(r => r.id === ref.id ? { ...r, backstory: e.target.value } : r))}
                                                                placeholder="Backstory & history"
                                                                rows={2}
                                                                className="w-full bg-panel text-fg text-xs p-2 rounded border border-line-strong focus:border-accent"
                                                            />
                                                            <textarea
                                                                value={ref.characterGoals || ''}
                                                                onChange={(e) => setReferences(prev => prev.map(r => r.id === ref.id ? { ...r, characterGoals: e.target.value } : r))}
                                                                placeholder="Needs, goals, or motivations"
                                                                rows={2}
                                                                className="w-full bg-panel text-fg text-xs p-2 rounded border border-line-strong focus:border-accent"
                                                            />
                                                            <textarea
                                                                value={ref.characterArc || ''}
                                                                onChange={(e) => setReferences(prev => prev.map(r => r.id === ref.id ? { ...r, characterArc: e.target.value } : r))}
                                                                placeholder="Arc / change over story"
                                                                rows={2}
                                                                className="w-full bg-panel text-fg text-xs p-2 rounded border border-line-strong focus:border-accent"
                                                            />
                                                            <textarea
                                                                value={ref.designNotes || ''}
                                                                onChange={(e) => setReferences(prev => prev.map(r => r.id === ref.id ? { ...r, designNotes: e.target.value } : r))}
                                                                placeholder="Design notes (wardrobe, silhouette, materials)"
                                                                rows={2}
                                                                className="w-full bg-panel text-fg text-xs p-2 rounded border border-line-strong focus:border-accent"
                                                            />
                                                            {(ref.outfits || []).length > 0 && (
                                                                <div className="pt-2 border-t border-line/60 space-y-2">
                                                                    <div className="text-[10px] uppercase tracking-wide text-fg-subtle">Outfit Variations</div>
                                                                    <div className="grid grid-cols-1 gap-2">
                                                                        {(ref.outfits || []).map(outfit => (
                                                                            <div key={outfit.id} className="flex gap-2 bg-panel/60 border border-line rounded-lg p-2">
                                                                                <div className="w-16 h-16 bg-card rounded-md overflow-hidden flex items-center justify-center text-fg-subtle text-[10px]">
                                                                                    {outfit.imageUrl ? (
                                                                                        <img src={outfit.imageUrl} className="w-full h-full object-cover" alt={outfit.name} />
                                                                                    ) : (
                                                                                        <span>{outfit.isGenerating ? '...' : 'No Image'}</span>
                                                                                    )}
                                                                                </div>
                                                                                <div className="flex-1 space-y-1">
                                                                                    <input
                                                                                        value={outfit.name}
                                                                                        onChange={(e) => updateCharacterOutfit(ref.id, outfit.id, { name: e.target.value })}
                                                                                        className="w-full bg-card text-fg text-xs p-1.5 rounded border border-line-strong focus:border-accent"
                                                                                    />
                                                                                    <textarea
                                                                                        value={outfit.prompt}
                                                                                        onChange={(e) => updateCharacterOutfit(ref.id, outfit.id, { prompt: e.target.value })}
                                                                                        rows={2}
                                                                                        className="w-full bg-card text-fg text-[10px] p-1.5 rounded border border-line-strong focus:border-accent"
                                                                                    />
                                                                                    <div className="flex flex-wrap gap-2">
                                                                                        <button
                                                                                            onClick={() => handleRegenerateOutfitImage(ref.id, outfit.id)}
                                                                                            className="text-[10px] px-2 py-1 rounded bg-raised text-fg hover:bg-raised-2"
                                                                                        >
                                                                                            {outfit.isGenerating ? 'Generating...' : 'Regenerate'}
                                                                                        </button>
                                                                                    </div>
                                                                                </div>
                                                                            </div>
                                                                        ))}
                                                                    </div>
                                                                </div>
                                                            )}
                                                        </div>
                                                    )}
                                                />
                                            )}
                                        />
                                        {conceptCharacterSubtab === 'outfits' && (
                                            <div className="space-y-4">
                                                <div className="text-xs text-fg-muted bg-panel/60 border border-line rounded-lg p-3">
                                                    Use one base swimsuit reference per character. Outfit outputs are generated as white-studio T-pose references with the selected outfit pieces applied.
                                                </div>
                                                {references.filter(r => r.type === 'character').length === 0 && (
                                                    <EmptyState title="No characters yet" text="Add a character first, then generate or define outfits." />
                                                )}
                                                {references.filter(r => r.type === 'character').map(ref => (
                                                    <div key={`${ref.id}-outfit-workspace`} className="outfit-workspace bg-surface/80 border border-line rounded-xl p-4 space-y-4">
                                                        <div className="flex flex-wrap items-center justify-between gap-3">
                                                            <div>
                                                                <div className="text-sm font-semibold text-fg">{ref.name || 'Unnamed Character'}</div>
                                                                <div className="text-[11px] text-fg-subtle">
                                                                    Keep one base identity. Outfit variants should stay in this section only.
                                                                </div>
                                                            </div>
                                                            <div className="flex items-center gap-2">
                                                                <OutfitModelSelect value={outfitImageModel} onChange={setOutfitImageModel} sameLabel={sameAsImageModelLabel} />
                                                                <button
                                                                    onClick={() => handleGenerateCharacterOutfits(ref.id)}
                                                                    className="text-xs font-semibold px-3 py-1.5 rounded bg-action text-white hover:brightness-110"
                                                                >
                                                                    {ref.isGeneratingOutfits ? 'Generating Outfits...' : 'Generate Outfits'}
                                                                </button>
                                                            </div>
                                                        </div>
                                                        <div className="grid grid-cols-1 lg:grid-cols-[260px,1fr] gap-4">
                                                            <div className="bg-panel/60 border border-line rounded-lg p-3 space-y-3">
                                                                <div className="text-[10px] uppercase tracking-wide text-fg-subtle">Swimsuit Base</div>
                                                                <div className="aspect-[3/4] bg-panel rounded border border-line overflow-hidden flex items-center justify-center text-[10px] text-fg-subtle">
                                                                    {ref.swimsuitBaseUrl ? (
                                                                        <img
                                                                            src={ref.swimsuitBaseUrl}
                                                                            alt={`${ref.name} swimsuit base`}
                                                                            className="w-full h-full object-cover"
                                                                        />
                                                                    ) : (
                                                                        <span>No base image</span>
                                                                    )}
                                                                </div>
                                                                <div className="flex flex-wrap items-center gap-2">
                                                                    <label className="text-[10px] bg-card text-fg px-2 py-1 rounded cursor-pointer">
                                                                        Upload Base
                                                                        <input
                                                                            type="file"
                                                                            accept="image/*"
                                                                            className="hidden"
                                                                            onChange={async (event) => {
                                                                                const inputEl = event.currentTarget;
                                                                                const file = event.target.files?.[0];
                                                                                if (!file) return;
                                                                                const dataUrl = await fileToDataUrl(file);
                                                                                updateCharacterReference(ref.id, { swimsuitBaseUrl: dataUrl });
                                                                                inputEl.value = '';
                                                                            }}
                                                                        />
                                                                    </label>
                                                                    {ref.imageUrl && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => updateCharacterReference(ref.id, { swimsuitBaseUrl: ref.imageUrl || undefined })}
                                                                            className="text-[10px] bg-card text-fg px-2 py-1 rounded hover:bg-raised"
                                                                        >
                                                                            Use Character Ref
                                                                        </button>
                                                                    )}
                                                                    {ref.imageUrl && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => handleGenerateCharacterSwimsuitBase(ref.id)}
                                                                            disabled={!!ref.isGeneratingSwimsuitBase}
                                                                            className="text-[10px] bg-action text-white px-2 py-1 rounded hover:brightness-110 disabled:opacity-60 disabled:cursor-not-allowed"
                                                                        >
                                                                            {ref.isGeneratingSwimsuitBase ? 'Generating Base...' : 'AI Swimsuit Base'}
                                                                        </button>
                                                                    )}
                                                                    {ref.swimsuitBaseUrl && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => updateCharacterReference(ref.id, { swimsuitBaseUrl: undefined })}
                                                                            className="text-[10px] text-fg-muted hover:text-fg"
                                                                        >
                                                                            Clear
                                                                        </button>
                                                                    )}
                                                                </div>
                                                                {ref.swimsuitBaseUrl && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => setFullResView({ url: ref.swimsuitBaseUrl!, title: `${ref.name} swimsuit base` })}
                                                                        className="w-full text-[10px] px-2 py-1.5 rounded bg-card text-fg hover:bg-raised"
                                                                    >
                                                                        Full View Base
                                                                    </button>
                                                                )}
                                                                <div className="text-[10px] text-fg-subtle">
                                                                    Auto model routing: Nano Banana 2 (default) -&gt; Seedream v5 Lite for child profiles.
                                                                </div>
                                                            </div>
                                                            <div className="space-y-3">
                                                                {(ref.outfits || []).length === 0 ? (
                                                                    <div className="text-xs text-fg-subtle bg-panel/40 border border-line rounded-lg p-3">
                                                                        No outfits yet. Click <span className="text-fg-muted font-semibold">Generate Outfits</span> or add prompts in Character Sheet.
                                                                    </div>
                                                                ) : (
                                                                    (ref.outfits || []).map(outfit => {
                                                                        const outfitRefs = (outfit.clothingReferenceUrls || []).filter(Boolean);
                                                                        const garmentPieces = outfit.garmentPieces || [];
                                                                        const garmentRefCount = garmentPieces.reduce(
                                                                            (sum, piece) => sum + (piece.referenceUrls || []).filter(Boolean).length,
                                                                            0
                                                                        );
                                                                        return (
                                                                            <div key={outfit.id} className="bg-panel/60 border border-line rounded-lg p-3 space-y-3">
                                                                                <div className="flex gap-3">
                                                                                    <button
                                                                                        type="button"
                                                                                        onClick={() => outfit.imageUrl && setFullResView({ url: outfit.imageUrl, title: `${ref.name} - ${outfit.name}` })}
                                                                                        className="w-20 h-20 bg-panel rounded border border-line overflow-hidden flex items-center justify-center text-[10px] text-fg-subtle disabled:cursor-default"
                                                                                        disabled={!outfit.imageUrl}
                                                                                    >
                                                                                        {outfit.imageUrl ? (
                                                                                            <img src={outfit.imageUrl} className="w-full h-full object-cover" alt={outfit.name} />
                                                                                        ) : (
                                                                                            <span>{outfit.isGenerating ? '...' : 'No Image'}</span>
                                                                                        )}
                                                                                    </button>
                                                                                    <div className="flex-1 space-y-2">
                                                                                        <input
                                                                                            value={outfit.name}
                                                                                            onChange={(e) => updateCharacterOutfit(ref.id, outfit.id, { name: e.target.value })}
                                                                                            className="w-full bg-card text-fg text-xs p-2 rounded border border-line focus:border-accent"
                                                                                        />
                                                                                        <textarea
                                                                                            value={outfit.prompt}
                                                                                            onChange={(e) => updateCharacterOutfit(ref.id, outfit.id, { prompt: e.target.value })}
                                                                                            rows={2}
                                                                                            className="w-full bg-card text-fg text-[10px] p-2 rounded border border-line focus:border-accent"
                                                                                        />
                                                                                        <div className="text-[10px] text-fg-subtle">
                                                                                            {(ref.swimsuitBaseUrl ? 'Swimsuit base active' : 'No swimsuit base') + ` · ${outfitRefs.length + garmentRefCount} outfit ref${outfitRefs.length + garmentRefCount === 1 ? '' : 's'}`}
                                                                                        </div>
                                                                                    </div>
                                                                                </div>
                                                                                <div className="space-y-2">
                                                                                    <div className="flex items-center justify-between">
                                                                                        <div className="text-[10px] uppercase tracking-wide text-fg-subtle">Global Outfit References</div>
                                                                                        <label className="text-[10px] bg-raised text-fg px-2 py-1 rounded cursor-pointer hover:bg-raised-2">
                                                                                            Add Refs
                                                                                            <input
                                                                                                type="file"
                                                                                                accept="image/*"
                                                                                                multiple
                                                                                                className="hidden"
                                                                                                onChange={async (event) => {
                                                                                                    const inputEl = event.currentTarget;
                                                                                                    await appendOutfitReferenceFiles(ref.id, outfit, event.target.files);
                                                                                                    inputEl.value = '';
                                                                                                }}
                                                                                            />
                                                                                        </label>
                                                                                    </div>
                                                                                    <div className="text-[10px] text-warn">
                                                                                        Garment-only refs only. No human/model/mannequin in these images.
                                                                                    </div>
                                                                                    {outfitRefs.length === 0 ? (
                                                                                        <div className="text-[10px] text-fg-subtle">
                                                                                            Add garment refs for better matching (jacket, pants, shoes, accessories) with no person visible.
                                                                                        </div>
                                                                                    ) : (
                                                                                        <div className="flex gap-2 overflow-x-auto custom-scrollbar pb-1">
                                                                                            {outfitRefs.map((url, index) => (
                                                                                                <div key={`${outfit.id}-outfit-ref-${index}`} className="relative w-16 h-16 rounded-md overflow-hidden border border-line flex-shrink-0 bg-panel">
                                                                                                    <button
                                                                                                        type="button"
                                                                                                        onClick={() => setFullResView({ url, title: `${outfit.name} reference ${index + 1}` })}
                                                                                                        className="absolute inset-0"
                                                                                                    >
                                                                                                        <img src={url} alt={`${outfit.name} reference ${index + 1}`} className="w-full h-full object-cover" />
                                                                                                    </button>
                                                                                                    <button
                                                                                                        type="button"
                                                                                                        onClick={(event) => {
                                                                                                            event.stopPropagation();
                                                                                                            removeOutfitReference(ref.id, outfit, url);
                                                                                                        }}
                                                                                                        className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/70 text-white text-[10px] leading-none flex items-center justify-center"
                                                                                                        title="Remove reference"
                                                                                                    >
                                                                                                        ×
                                                                                                    </button>
                                                                                                </div>
                                                                                            ))}
                                                                                        </div>
                                                                                    )}
                                                                                </div>
                                                                                <div className="pt-2 border-t border-line/70 space-y-2">
                                                                                    <div className="flex items-center justify-between">
                                                                                        <div className="text-[10px] uppercase tracking-wide text-fg-subtle">Garment Slots (Virtual Try-On)</div>
                                                                                        <div className="text-[10px] text-fg-subtle">Swap one piece, then apply</div>
                                                                                    </div>
                                                                                    <div className="text-[10px] text-warn">
                                                                                        Slot refs should show only the clothing item on a plain background.
                                                                                    </div>
                                                                                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
                                                                                        {GARMENT_CATEGORY_OPTIONS.map((category) => {
                                                                                            const piece = garmentPieces.find((item) => item.category === category.value);
                                                                                            const pieceRefs = (piece?.referenceUrls || []).filter(Boolean);
                                                                                            const selectedIndex = pieceRefs.length > 0
                                                                                                ? Math.max(0, Math.min(piece?.selectedReferenceIndex ?? 0, pieceRefs.length - 1))
                                                                                                : 0;
                                                                                            const selectedUrl = pieceRefs[selectedIndex];
                                                                                            return (
                                                                                                <div key={`${outfit.id}-${category.value}`} className="bg-surface/60 border border-line rounded p-2 space-y-2">
                                                                                                    <div>
                                                                                                        <div className="text-[10px] text-fg font-semibold">{category.label}</div>
                                                                                                        <div className="text-[10px] text-fg-subtle">{category.hint}</div>
                                                                                                    </div>
                                                                                                    <div className="w-full h-20 bg-panel rounded border border-line overflow-hidden flex items-center justify-center text-[10px] text-fg-subtle">
                                                                                                        {selectedUrl ? (
                                                                                                            <img src={selectedUrl} alt={`${outfit.name} ${category.label}`} className="w-full h-full object-cover" />
                                                                                                        ) : (
                                                                                                            <span>No ref selected</span>
                                                                                                        )}
                                                                                                    </div>
                                                                                                    <input
                                                                                                        value={piece?.prompt || ''}
                                                                                                        onChange={(e) => upsertOutfitGarmentPiece(ref.id, outfit.id, category.value, { prompt: e.target.value, name: piece?.name || category.label })}
                                                                                                        placeholder={`${category.label} prompt`}
                                                                                                        className="w-full bg-panel text-fg text-[10px] p-1.5 rounded border border-line focus:border-accent"
                                                                                                    />
                                                                                                    <div className="flex flex-wrap gap-1.5">
                                                                                                        <label className="text-[10px] bg-raised text-fg px-2 py-1 rounded cursor-pointer hover:bg-raised-2">
                                                                                                            Upload
                                                                                                            <input
                                                                                                                type="file"
                                                                                                                accept="image/*"
                                                                                                                multiple
                                                                                                                className="hidden"
                                                                                                                onChange={async (event) => {
                                                                                                                    const inputEl = event.currentTarget;
                                                                                                                    await appendGarmentPieceReferenceFiles(ref.id, outfit, category.value, event.target.files);
                                                                                                                    inputEl.value = '';
                                                                                                                }}
                                                                                                            />
                                                                                                        </label>
                                                                                                        <button
                                                                                                            type="button"
                                                                                                            onClick={() => handleGenerateOutfitGarmentPiece(ref.id, outfit.id, category.value)}
                                                                                                            className="text-[10px] px-2 py-1 rounded bg-action text-white hover:brightness-110"
                                                                                                        >
                                                                                                            {piece?.isGenerating ? 'Generating...' : 'Generate'}
                                                                                                        </button>
                                                                                                    </div>
                                                                                                    {pieceRefs.length > 0 && (
                                                                                                        <div className="flex gap-1.5 overflow-x-auto custom-scrollbar pb-1">
                                                                                                            {pieceRefs.map((url, index) => (
                                                                                                                <div key={`${outfit.id}-${category.value}-piece-ref-${index}`} className={`relative w-10 h-10 rounded overflow-hidden border ${index === selectedIndex ? 'border-accent' : 'border-line'} flex-shrink-0`}>
                                                                                                                    <button
                                                                                                                        type="button"
                                                                                                                        onClick={() => setGarmentPieceSelectedReference(ref.id, outfit, category.value, index)}
                                                                                                                        className="absolute inset-0"
                                                                                                                        title="Select for try-on"
                                                                                                                    >
                                                                                                                        <img src={url} alt={`${category.label} ${index + 1}`} className="w-full h-full object-cover" />
                                                                                                                    </button>
                                                                                                                    <button
                                                                                                                        type="button"
                                                                                                                        onClick={(event) => {
                                                                                                                            event.stopPropagation();
                                                                                                                            removeGarmentPieceReference(ref.id, outfit, category.value, url);
                                                                                                                        }}
                                                                                                                        className="absolute top-0 right-0 w-3.5 h-3.5 rounded-full bg-black/70 text-white text-[10px] leading-none flex items-center justify-center"
                                                                                                                        title="Remove"
                                                                                                                    >
                                                                                                                        ×
                                                                                                                    </button>
                                                                                                                </div>
                                                                                                            ))}
                                                                                                        </div>
                                                                                                    )}
                                                                                                </div>
                                                                                            );
                                                                                        })}
                                                                                    </div>
                                                                                </div>
                                                                                <div className="flex flex-wrap gap-2">
                                                                                    <button
                                                                                        onClick={() => handleRegenerateOutfitImage(ref.id, outfit.id)}
                                                                                        className="text-[10px] px-2 py-1 rounded bg-raised text-fg hover:bg-raised-2"
                                                                                    >
                                                                                        {outfit.isGenerating ? 'Applying...' : 'Apply to Character'}
                                                                                    </button>
                                                                                    <button
                                                                                        onClick={() => handleGenerateOutfitAngles(ref.id, outfit.id)}
                                                                                        className="text-[10px] px-2 py-1 rounded bg-action text-white hover:brightness-110"
                                                                                    >
                                                                                        {outfit.isGeneratingAngles ? 'Angles...' : 'Generate Angles'}
                                                                                    </button>
                                                                                </div>
                                                                                {isMultiAngleModel && (
                                                                                    <CameraAngleControl
                                                                                        yaw={outfit.cameraYaw}
                                                                                        pitch={outfit.cameraPitch}
                                                                                        onChange={(next) => updateCharacterOutfit(ref.id, outfit.id, next)}
                                                                                    />
                                                                                )}
                                                                                {(outfit.multiAngleUrls || []).length > 0 && (
                                                                                    <div className="space-y-1">
                                                                                        <div className="text-[10px] uppercase tracking-wide text-fg-subtle">Outfit Angles</div>
                                                                                        <div className="flex gap-2 overflow-x-auto custom-scrollbar pb-1">
                                                                                            {(outfit.multiAngleUrls || []).map((url, index) => (
                                                                                                <button
                                                                                                    key={`${outfit.id}-angle-${index}`}
                                                                                                    type="button"
                                                                                                    onClick={() => updateCharacterOutfit(ref.id, outfit.id, { imageUrl: url })}
                                                                                                    className={`w-16 h-16 rounded-md overflow-hidden border ${url === outfit.imageUrl ? 'border-accent' : 'border-line'} flex-shrink-0`}
                                                                                                    title="Set as primary angle"
                                                                                                >
                                                                                                    <img src={url} alt={`${outfit.name} angle ${index + 1}`} className="w-full h-full object-cover" />
                                                                                                </button>
                                                                                            ))}
                                                                                        </div>
                                                                                    </div>
                                                                                )}
                                                                            </div>
                                                                        );
                                                                    })
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                ))}
                                                <button
                                                    onClick={() => setReferences(prev => [...prev, { id: `char-${Date.now()}`, type: 'character', name: 'New Character', description: '', prompt: '', imageUrl: null, isGenerating: false, tags: [], characterBackground: 'white', characterPerspective: 'full_body' }])}
                                                    className="w-full rounded-xl border-2 border-dashed border-line flex items-center justify-center text-fg-subtle hover:border-accent hover:text-accent transition-all group bg-panel/30 py-6"
                                                >
                                                    <span className="text-sm font-medium">Add Character</span>
                                                </button>
                                            </div>
                                        )}
                                        {conceptCharacterSubtab === 'ages' && (
                                            <div className="pk-stack">
                                                <p className="pk-hint">One base age per character; every other age is derived from that base so identity stays locked. Pick a preset or type an age, then generate. Under-18 variants are always rendered fully clothed.</p>
                                                {references.filter(r => r.type === 'character').length === 0 && (
                                                    <EmptyState title="No characters yet" text="Add a character in Base Ref first." />
                                                )}
                                                {references.filter(r => r.type === 'character').map((ref) => {
                                                    const variants = ref.ageVariants || [];
                                                    const pending = variants.filter((v) => !v.imageUrl && !v.isGenerating).length;
                                                    return (
                                                        <section key={`ages-${ref.id}`} className="pk-card">
                                                            <div className="pk-card__head">
                                                                <div className="flex items-center gap-3 min-w-0">
                                                                    <span className="w-12 h-12 rounded-md overflow-hidden flex-shrink-0" style={{ background: 'var(--edit-control-bg)' }}>
                                                                        {ref.imageUrl && <img src={ref.imageUrl} alt="" className="w-full h-full object-cover" />}
                                                                    </span>
                                                                    <div className="min-w-0">
                                                                        <div className="pk-card__title">{ref.name}</div>
                                                                        <label className="pk-inline">Base age
                                                                            <input type="number" min={1} max={110} value={ref.baseAge ?? ''} placeholder="e.g. 32" onChange={(e) => setReferences(prev => prev.map(r => r.id === ref.id ? { ...r, baseAge: e.target.value ? Number(e.target.value) : undefined } : r))} />
                                                                        </label>
                                                                    </div>
                                                                </div>
                                                                <span className="pk-actions">
                                                                    {pending > 0 && <button type="button" className="edit-text-btn edit-text-btn--primary" onClick={() => { void generateAllAgeVariants(ref.id); }} disabled={!ref.imageUrl}>Generate {pending} missing</button>}
                                                                </span>
                                                            </div>
                                                            {!ref.imageUrl && <div className="pk-alert pk-alert--warn">Generate the base reference first — ages are derived from it.</div>}
                                                            <div className="pk-chips">
                                                                {AGE_PRESETS.filter((preset) => !variants.some((v) => v.age === preset.age) && preset.age !== ref.baseAge).map((preset) => (
                                                                    <button key={preset.age} type="button" className="pk-chip" onClick={() => addAgeVariant(ref.id, preset.age, preset.label)}>+ {preset.label} · {preset.age}</button>
                                                                ))}
                                                                <form className="pk-inline" onSubmit={(e) => { e.preventDefault(); const input = (e.currentTarget.elements.namedItem('age') as HTMLInputElement); const value = Number(input.value); if (value > 0) { addAgeVariant(ref.id, value); input.value = ''; } }}>
                                                                    <input name="age" type="number" min={1} max={110} placeholder="Custom age" aria-label="Custom age" />
                                                                    <button type="submit" className="edit-text-btn edit-text-btn--outline">Add</button>
                                                                </form>
                                                            </div>
                                                            {variants.length > 0 && (
                                                                <div className="fx-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(7.5rem, 1fr))' }}>
                                                                    {variants.map((variant) => (
                                                                        <div key={variant.id} className="fx-tile fx-tile--div" role="group" aria-label={`${ref.name} at ${variant.age}`}>
                                                                            <div className="fx-tile__thumb fx-tile__thumb--square" style={{ aspectRatio: '3 / 4' }}>
                                                                                {variant.imageUrl ? <img src={variant.imageUrl} alt="" draggable={false} /> : <div className="fx-tile__placeholder" style={{ opacity: 0.35 }} />}
                                                                                {variant.isGenerating && <div className="fx-tile__shimmer" />}
                                                                                <span className="fx-tile__badge fx-tile__badge--left">{variant.age}</span>
                                                                                <div className="fx-tile__actions">
                                                                                    <button type="button" className="fx-tile__action fx-tile__action--primary" onClick={() => { void generateAgeVariant(ref.id, variant.id); }} disabled={variant.isGenerating || !ref.imageUrl}>{variant.imageUrl ? 'Again' : 'Generate'}</button>
                                                                                    {variant.imageUrl && <button type="button" className="fx-tile__action" onClick={() => setFullResView({ url: variant.imageUrl!, title: `${ref.name} · ${variant.age}` })}>View</button>}
                                                                                    <button type="button" className="fx-tile__action" onClick={() => removeAgeVariant(ref.id, variant.id)} title="Remove this age">×</button>
                                                                                </div>
                                                                            </div>
                                                                            <span className="fx-tile__name">{variant.label}</span>
                                                                        </div>
                                                                    ))}
                                                                </div>
                                                            )}
                                                        </section>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </div>
                                )}

                                {/* Environments Section */}
                                {conceptEntityTab === 'environments' && (
                                    <div>
                                        <div className="flex items-center justify-between mb-2">
                                            <div className="flex items-center gap-2">
                                                <div className="p-2 bg-accent/20 rounded-lg">
                                                    <LandscapeIcon className="w-6 h-6 text-accent" />
                                                </div>
                                                <h3 className="text-xl font-bold text-fg">Environments</h3>
                                            </div>
                                            <div className="flex flex-wrap items-center justify-end gap-2">
                                                <div className="flex items-center gap-2 rounded-lg border border-line bg-card p-1">
                                                    <span className="px-2 text-xs font-bold text-fg-muted">World:</span>
                                                    <select
                                                        value={environmentWorldModel}
                                                        onChange={(e) => setEnvironmentWorldModel(e.target.value as MarbleModel)}
                                                        className="bg-raised text-fg text-xs font-bold py-1 px-2 rounded focus:outline-none"
                                                    >
                                                        {environmentWorldModelOptions.map((option) => (
                                                            <option key={option.id} value={option.id}>{option.label}</option>
                                                        ))}
                                                    </select>
                                                </div>
                                                <div className="flex items-center gap-2 rounded-lg border border-line bg-card p-1">
                                                    <span className="px-2 text-xs font-bold text-fg-muted">3D:</span>
                                                    <select
                                                        value={environment3dEngine}
                                                        onChange={(e) => setEnvironment3dEngine(e.target.value as Environment3dEngine)}
                                                        className="bg-raised text-fg text-xs font-bold py-1 px-2 rounded focus:outline-none"
                                                        title="How Build 3D turns an environment into 3D"
                                                    >
                                                        {ENVIRONMENT_3D_ENGINES.filter((engine) => isModelOptionVisible(engine.id, 'project-hub', environment3dEngine)).map((engine) => (
                                                            <option key={engine.id} value={engine.id}>{engine.label}</option>
                                                        ))}
                                                    </select>
                                                </div>
                                                {conceptEnvironmentSubtab === 'angles' && (
                                                    <>
                                                        <AngleModelSelect value={angleImageModel} onChange={setAngleImageModel} sameLabel={angleSameLabel} />
                                                        <button
                                                            onClick={() => handleGenerateAllReferenceAngles('environment')}
                                                            className="text-xs font-semibold px-3 py-1.5 rounded bg-accent-fill/80 text-white hover:bg-teal-600"
                                                        >
                                                            Generate All Angles
                                                        </button>
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                        <ConceptAreaHelp area="environments" />
                                        {conceptEnvironmentSubtab === 'angles' && (
                                            <div className="text-xs text-fg-muted bg-panel/60 border border-line rounded-lg p-3 mb-4">
                                                Generates environment-type-aware coverage from the base reference (AI-planned per location, e.g. bar/apartment/street) with the chosen angle model. Manual zones are used as required detail shots. Left, right and reverse angles feed Build 3D.
                                            </div>
                                        )}
                                        <ReferenceInspectorGrid noun="environment" hidden={conceptEnvironmentSubtab === 'time_of_day'}
                                            items={references.filter(r => r.type === 'environment')}
                                            addTile={(
                                            <button onClick={() => setReferences(prev => [...prev, { id: `env-${Date.now()}`, type: 'environment', name: 'New Location', description: '', prompt: '', imageUrl: null, isGenerating: false, tags: [] }])} className="aspect-[4/3] rounded-xl border-2 border-dashed border-line flex flex-col items-center justify-center text-fg-subtle hover:border-accent hover:text-accent transition-all group bg-panel/30">
                                                <div className="w-12 h-12 rounded-full border-2 border-line-strong flex items-center justify-center group-hover:border-accent mb-2 transition-colors">
                                                    <span className="text-2xl font-light">+</span>
                                                </div>
                                                <span className="text-sm font-medium">Add Location</span>
                                            </button>
                                            )}
                                            renderCard={(ref) => (
                                                <ReferenceCard onStopImage={stopReferenceImage} previewModelId={referenceImageModel} finalPromptFor={finalReferencePrompt}
                                                    aspect={isPortraitAspect(referenceAspectRatio) ? '3 / 4' : aspectRatioToCss(referenceAspectRatio)}
                                                    key={ref.id}
                                                    reference={ref}
                                                    onUpdate={updateReferenceFields}
                                                    showCameraControls={isMultiAngleModel}
                                                    onGenerateDetails={async (id) => {
                                                        const { prompt, tags } = await generateReferenceDetails(
                                                            ref.type,
                                                            ref.name,
                                                            ref.description,
                                                            storyBible.script,
                                                            imagePromptBrief(referenceImageModel)
                                                        );
                                                        setReferences(prev => prev.map(r => r.id === id ? { ...r, prompt, tags } : r));
                                                    }}
                                                    onRegenerateImage={async (id) => {
                                                        await regenerateReferenceImage(id);
                                                    }}
                                                    onRegenerateFromText={async (id) => {
                                                        await regenerateReferenceImage(id, { fromText: true });
                                                    }}
                                                    onUpload={handleReferenceUpload}
                                                    onImportFromLibrary={(id) => openLibraryPicker({ kind: 'reference', id })}
                                                    onRemove={(id) => setReferences(prev => prev.filter(r => r.id !== id))}
                                                    onViewFull={(url, title) => setFullResView({ url, title })}
                                                    onRelight={openRelightForReference}
                                                    extraContent={(
                                                        <div>
                                                            <label className="text-[10px] uppercase tracking-wide text-fg-subtle">Time of Day</label>
                                                            <select
                                                                value={ref.environmentTimeOfDay || 'auto'}
                                                                onChange={(e) => updateReferenceItem(ref.id, { environmentTimeOfDay: e.target.value as any })}
                                                                className="w-full bg-panel text-fg text-xs p-2 rounded border border-line-strong focus:border-accent"
                                                            >
                                                                {ENVIRONMENT_TIME_OPTIONS.map(option => (
                                                                    <option key={option.value} value={option.value}>{option.label}</option>
                                                                ))}
                                                            </select>
                                                            <div className="mt-2 rounded-lg border border-accent/20 bg-accent/5 p-2 space-y-2">
                                                                <div className="flex items-center justify-between gap-2">
                                                                    <div>
                                                                        <div className="text-[10px] uppercase tracking-wide text-accent">World Model</div>
                                                                        <div className="text-[10px] text-fg-subtle">{getWorldModelLabel(ref.worldModelId || environmentWorldModel)}</div>
                                                                    </div>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleGenerateEnvironmentWorld(ref.id)}
                                                                        disabled={ref.isGeneratingWorld}
                                                                        className="text-[10px] px-2 py-1 rounded bg-teal-700 text-white hover:bg-teal-600 disabled:bg-raised disabled:text-fg-muted"
                                                                    >
                                                                        {ref.isGeneratingWorld ? 'World...' : ref.worldId ? 'Regenerate' : 'Generate World'}
                                                                    </button>
                                                                </div>
                                                                <div className="flex items-center justify-between gap-2">
                                                                    <div className="text-[10px] text-fg-subtle">
                                                                        {(() => {
                                                                            const sides = Object.keys(pickEnvironmentViews(ref));
                                                                            return `Views: ${sides.length ? sides.join(', ') : 'none'}`;
                                                                        })()}
                                                                    </div>
                                                                    <div className="flex gap-1">
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => handleBuildEnvironment3d(ref.id)}
                                                                            disabled={!ref.imageUrl || ref.isGeneratingBlockout || ref.isGeneratingWorld}
                                                                            className="text-[10px] px-2 py-1 rounded bg-teal-700 text-white hover:bg-teal-600 disabled:bg-raised disabled:text-fg-muted"
                                                                            title={ENVIRONMENT_3D_ENGINES.find((engine) => engine.id === environment3dEngine)?.label}
                                                                        >
                                                                            {ref.isGeneratingBlockout ? 'Building...' : 'Build 3D'}
                                                                        </button>
                                                                        {onAskAssistant && (
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => askAgentToBuildEnvironment(ref)}
                                                                                disabled={!ref.imageUrl}
                                                                                className="text-[10px] px-2 py-1 rounded bg-card text-fg hover:bg-raised disabled:opacity-40"
                                                                                title="Hand angles and 3D build to Claude Code or Codex in the AI assistant"
                                                                            >
                                                                                Agent
                                                                            </button>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                                {ref.blockoutMeshUrl && (
                                                                    <div className="flex items-center justify-between gap-2">
                                                                        <div className="text-[10px] text-fg-subtle">Blockout · {ref.blockoutEngine}</div>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => {
                                                                                if (!ref.blockoutMeshUrl || !onSendWorldMeshToSetDesign) return;
                                                                                onSendWorldMeshToSetDesign(buildSetDesignAssetForEnvironmentBlockout(ref, ref.blockoutMeshUrl, ref.blockoutEngine || 'Blockout'));
                                                                            }}
                                                                            disabled={!onSendWorldMeshToSetDesign}
                                                                            className="text-[10px] px-2 py-1 rounded bg-card text-fg hover:bg-raised disabled:opacity-40"
                                                                        >
                                                                            Send Blockout to Set
                                                                        </button>
                                                                    </div>
                                                                )}
                                                                {(ref.worldViewUrl || ref.worldMeshUrl) && (
                                                                    <div className="grid grid-cols-2 gap-2">
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => ref.worldViewUrl && window.open(ref.worldViewUrl, '_blank', 'noopener,noreferrer')}
                                                                            disabled={!ref.worldViewUrl}
                                                                            className="text-[10px] px-2 py-1 rounded bg-card text-fg hover:bg-raised disabled:opacity-40"
                                                                        >
                                                                            Open World
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => {
                                                                                if (!ref.worldMeshUrl || !onSendWorldMeshToSetDesign) return;
                                                                                onSendWorldMeshToSetDesign(buildSetDesignAssetForEnvironmentWorld(ref, ref.worldMeshUrl));
                                                                            }}
                                                                            disabled={!ref.worldMeshUrl || !onSendWorldMeshToSetDesign}
                                                                            className="text-[10px] px-2 py-1 rounded bg-card text-fg hover:bg-raised disabled:opacity-40"
                                                                        >
                                                                            Send to Set
                                                                        </button>
                                                                    </div>
                                                                )}
                                                            </div>
                                                            {conceptEnvironmentSubtab === 'angles' && (
                                                                <div className="mt-2 space-y-2">
                                                                    <div>
                                                                        <div className="text-[10px] uppercase tracking-wide text-fg-subtle mb-1">Coverage Zones</div>
                                                                        <div className="flex flex-wrap gap-1.5">
                                                                            {ENVIRONMENT_ZONE_SUGGESTIONS.map((zone) => {
                                                                                const normalizedZone = normalizeCoverageZoneLabel(zone).toLowerCase();
                                                                                const selected = (ref.environmentCoverageZones || []).some(
                                                                                    (item) => normalizeCoverageZoneLabel(item).toLowerCase() === normalizedZone
                                                                                );
                                                                                return (
                                                                                    <button
                                                                                        key={`${ref.id}-zone-suggestion-${zone}`}
                                                                                        type="button"
                                                                                        onClick={() => toggleEnvironmentCoverageZone(ref.id, zone)}
                                                                                        className={`text-[10px] px-2 py-1 rounded border ${selected ? 'bg-accent-fill/80 text-white border-accent' : 'bg-panel text-fg-muted border-line hover:border-accent'}`}
                                                                                    >
                                                                                        {zone}
                                                                                    </button>
                                                                                );
                                                                            })}
                                                                        </div>
                                                                    </div>
                                                                    {(ref.environmentCoverageZones || []).length > 0 && (
                                                                        <div className="flex flex-wrap gap-1.5">
                                                                            {(ref.environmentCoverageZones || []).map((zone) => (
                                                                                <button
                                                                                    key={`${ref.id}-zone-selected-${zone}`}
                                                                                    type="button"
                                                                                    onClick={() => toggleEnvironmentCoverageZone(ref.id, zone)}
                                                                                    className="text-[10px] px-2 py-1 rounded border border-accent/70 bg-accent/30 text-accent"
                                                                                    title="Remove zone"
                                                                                >
                                                                                    {zone} ×
                                                                                </button>
                                                                            ))}
                                                                        </div>
                                                                    )}
                                                                    <div className="flex flex-wrap gap-2">
                                                                        <input
                                                                            type="text"
                                                                            aria-label={`Custom coverage zone for ${ref.name}`}
                                                                            placeholder="Custom coverage zone"
                                                                            value={customCoverageZoneDrafts[ref.id] || ''}
                                                                            onChange={(event) => setCustomCoverageZoneDrafts(prev => ({ ...prev, [ref.id]: event.target.value }))}
                                                                            onKeyDown={(event) => {
                                                                                if (event.key === 'Enter') {
                                                                                    event.preventDefault();
                                                                                    addCustomEnvironmentCoverageZone(ref.id);
                                                                                }
                                                                            }}
                                                                            className="min-w-0 w-full app-input text-xs"
                                                                        />
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => addCustomEnvironmentCoverageZone(ref.id)}
                                                                            disabled={!customCoverageZoneDrafts[ref.id]?.trim()}
                                                                            className="text-[10px] px-2 py-1 rounded bg-raised text-fg hover:bg-raised-2"
                                                                        >
                                                                            Add Custom Zone
                                                                        </button>
                                                                        {(ref.environmentCoverageZones || []).length > 0 && (
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => updateReferenceItem(ref.id, { environmentCoverageZones: [] })}
                                                                                className="text-[10px] px-2 py-1 rounded bg-card text-fg-muted hover:text-fg"
                                                                            >
                                                                                Clear Zones
                                                                            </button>
                                                                        )}
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => handleGenerateReferenceAngles(ref.id)}
                                                                            className="text-[10px] px-2 py-1 rounded bg-teal-700 text-white hover:bg-teal-600"
                                                                        >
                                                                            {ref.isGeneratingAngles ? 'Angles...' : 'Generate Angles'}
                                                                        </button>
                                                                    </div>
                                                                </div>
                                                            )}
                                                        </div>
                                                    )}
                                                />
                                            )}
                                        />
                                        {conceptEnvironmentSubtab === 'time_of_day' && (
                                            <div className="space-y-4">
                                                {references.filter(r => r.type === 'environment').length === 0 && (
                                                    <EmptyState title="No environments yet" text="Add an environment first in Base Ref." />
                                                )}
                                                {references.filter(r => r.type === 'environment').map(ref => (
                                                    <div key={`${ref.id}-time-of-day`} className="bg-panel/50 border border-line rounded-lg p-4 space-y-3">
                                                        <div className="flex items-center gap-3">
                                                            <div className="w-20 h-20 rounded border border-line overflow-hidden bg-surface flex items-center justify-center text-[10px] text-fg-subtle">
                                                                {ref.imageUrl ? <img src={ref.imageUrl} alt={ref.name} className="w-full h-full object-cover" /> : 'No image'}
                                                            </div>
                                                            <div className="flex-1 space-y-2">
                                                                <div className="text-sm font-semibold text-fg">{ref.name || 'Environment'}</div>
                                                                <select
                                                                    value={ref.environmentTimeOfDay || 'auto'}
                                                                    onChange={(e) => updateReferenceItem(ref.id, { environmentTimeOfDay: e.target.value as any })}
                                                                    className="w-full md:w-64 bg-panel text-fg text-xs p-2 rounded border border-line focus:border-accent"
                                                                >
                                                                    {ENVIRONMENT_TIME_OPTIONS.map(option => (
                                                                        <option key={option.value} value={option.value}>{option.label}</option>
                                                                    ))}
                                                                </select>
                                                                <div className="flex flex-wrap gap-2">
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => regenerateReferenceImage(ref.id, {
                                                                            includeCamera: false,
                                                                            promptSuffix: `Focus on ${ref.environmentTimeOfDay || 'auto'} time-of-day lighting and mood`
                                                                        })}
                                                                        className="text-xs px-3 py-1.5 rounded bg-teal-700 text-white hover:bg-teal-600"
                                                                    >
                                                                        {ref.isGenerating ? 'Generating...' : 'Regenerate Time of Day'}
                                                                    </button>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                )}

                                {/* Props & Insignia Section */}
                                {conceptEntityTab === 'props' && (
                                    <div>
                                        <div className="flex items-center justify-between mb-2">
                                            <div className="flex items-center gap-2">
                                                <div className="p-2 bg-warn/20 rounded-lg">
                                                    <BoxIcon className="w-6 h-6 text-warn" />
                                                </div>
                                                <h3 className="text-xl font-bold text-fg">Props, Weapons & Insignia</h3>
                                            </div>
                                            {conceptPropSubtab === 'angles' && (
                                                <div className="flex items-center gap-2">
                                                    <AngleModelSelect value={angleImageModel} onChange={setAngleImageModel} sameLabel={angleSameLabel} />
                                                    <button
                                                        onClick={() => handleGenerateAllReferenceAngles('prop')}
                                                        className="text-xs font-semibold px-3 py-1.5 rounded bg-warn-fill/80 text-white hover:brightness-110"
                                                    >
                                                        Generate All Angles
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                        <ConceptAreaHelp area="props" />
                                        <ReferenceInspectorGrid noun="prop" hidden={conceptPropSubtab === 'state'}
                                            items={references.filter(r => r.type === 'prop')}
                                            addTile={(
                                            <button onClick={() => setReferences(prev => [...prev, { id: `prop-${Date.now()}`, type: 'prop', name: 'New Prop', description: '', prompt: '', imageUrl: null, isGenerating: false, tags: [] }])} className="aspect-[4/3] rounded-xl border-2 border-dashed border-line flex flex-col items-center justify-center text-fg-subtle hover:border-warn hover:text-warn transition-all group bg-panel/30">
                                                <div className="w-12 h-12 rounded-full border-2 border-line-strong flex items-center justify-center group-hover:border-warn mb-2 transition-colors">
                                                    <span className="text-2xl font-light">+</span>
                                                </div>
                                                <span className="text-sm font-medium">Add Prop/Emblem</span>
                                            </button>
                                            )}
                                            renderCard={(ref) => (
                                                <ReferenceCard onStopImage={stopReferenceImage} previewModelId={referenceImageModel} finalPromptFor={finalReferencePrompt}
                                                    aspect={isPortraitAspect(referenceAspectRatio) ? '3 / 4' : aspectRatioToCss(referenceAspectRatio)}
                                                    key={ref.id}
                                                    reference={ref}
                                                    onUpdate={updateReferenceFields}
                                                    showCameraControls={isMultiAngleModel}
                                                    onGenerateDetails={async (id) => {
                                                        const { prompt, tags } = await generateReferenceDetails(
                                                            'prop',
                                                            ref.name,
                                                            ref.description,
                                                            storyBible.script,
                                                            imagePromptBrief(referenceImageModel)
                                                        );
                                                        setReferences(prev => prev.map(r => r.id === id ? { ...r, prompt, tags } : r));
                                                    }}
                                                    onRegenerateImage={async (id) => {
                                                        await regenerateReferenceImage(id);
                                                    }}
                                                    onRegenerateFromText={async (id) => {
                                                        await regenerateReferenceImage(id, { fromText: true });
                                                    }}
                                                    onUpload={handleReferenceUpload}
                                                    onImportFromLibrary={(id) => openLibraryPicker({ kind: 'reference', id })}
                                                    onRemove={(id) => setReferences(prev => prev.filter(r => r.id !== id))}
                                                    onViewFull={(url, title) => setFullResView({ url, title })}
                                                    onRelight={openRelightForReference}
                                                    extraContent={conceptPropSubtab === 'angles' ? (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleGenerateReferenceAngles(ref.id)}
                                                            className="text-[10px] px-2 py-1 rounded bg-warn-fill text-white hover:brightness-110"
                                                        >
                                                            {ref.isGeneratingAngles ? 'Angles...' : 'Generate Angles'}
                                                        </button>
                                                    ) : undefined}
                                                />
                                            )}
                                        />
                                        {conceptPropSubtab === 'state' && (
                                            <div className="space-y-4">
                                                <div className="text-xs text-fg-muted bg-panel/60 border border-line rounded-lg p-3">
                                                    Define prop state variants (e.g. new, damaged, dirty, burnt, wet, glowing) and regenerate.
                                                </div>
                                                {references.filter(r => r.type === 'prop').length === 0 && (
                                                    <div className="text-sm text-fg-subtle bg-panel/40 border border-line rounded-lg p-4">
                                                        Add a prop first in Base Ref.
                                                    </div>
                                                )}
                                                {references.filter(r => r.type === 'prop').map(ref => (
                                                    <div key={`${ref.id}-state-variant`} className="bg-panel/50 border border-line rounded-lg p-4 space-y-3">
                                                        <div className="flex items-center gap-3">
                                                            <div className="w-20 h-20 rounded border border-line overflow-hidden bg-surface flex items-center justify-center text-[10px] text-fg-subtle">
                                                                {ref.imageUrl ? <img src={ref.imageUrl} alt={ref.name} className="w-full h-full object-cover" /> : 'No image'}
                                                            </div>
                                                            <div className="flex-1 space-y-2">
                                                                <div className="text-sm font-semibold text-fg">{ref.name || 'Prop'}</div>
                                                                <textarea
                                                                    value={ref.propStatePrompt || ''}
                                                                    onChange={(e) => updateReferenceItem(ref.id, { propStatePrompt: e.target.value })}
                                                                    rows={2}
                                                                    placeholder="State prompt (e.g. scratched and weathered metal, partially broken handle)"
                                                                    className="w-full bg-panel text-fg text-xs p-2 rounded border border-line focus:border-warn"
                                                                />
                                                                <button
                                                                    type="button"
                                                                    onClick={() => regenerateReferenceImage(ref.id, {
                                                                        includeCamera: false,
                                                                        promptSuffix: ref.propStatePrompt ? `Prop state: ${ref.propStatePrompt}` : 'Generate a realistic state variation while preserving identity'
                                                                    })}
                                                                    className="text-xs px-3 py-1.5 rounded bg-warn-fill text-white hover:brightness-110"
                                                                >
                                                                    {ref.isGenerating ? 'Generating...' : 'Generate State Variant'}
                                                                </button>
                                                            </div>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
);
};

export default ConceptPhase;
