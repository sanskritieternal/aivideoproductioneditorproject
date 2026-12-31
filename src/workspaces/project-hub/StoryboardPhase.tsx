// Extracted from ProjectHubWorkspace.tsx (audit A-007, L-19): the StoryboardPhase block of the render. Everything it reads comes in as props.
import { VersionsButton } from '../../components/VersionsButton';
import { withTakeInUse } from '../../utils/shotTakes';
import { formatCinemascopeLabel } from './aspectRatio';
import { priceChip } from '../../services/priceLine';
import { PriceLine } from '../../components/PriceLine';
import { picturePrice } from './modelCatalogs';
import type { BatchRunController } from '../../hooks/useBatchRun';
import { ShotRunControls } from '../../components/ShotRunControls';
import { generateVeoStudioImage, getVeoStudioJobSummary } from '../../services/veoStudioImage';
import { useModelPrefs } from '../../components/ModelPicker';
import { isModelOptionVisible } from '../../services/modelPrefs';
import { ModelDropdownBody } from '../../components/ModelDropdownBody';
import { storyboardFrameInstruction } from '../../services/storyboardFrameInstruction';
import { baseImageForRegeneration, forObjectLook, forObjectPicture, withoutTextCues } from '../../services/referencePromptRules';
import { buildObjectPicturePrompt } from '../../services/objectPicturePrompt';
import { handAddedContext, matchesReferenceInText, mergeShotContext, normalizeSearchText, tokenize } from '../../services/referenceTextMatch';
import React, { useState, useRef, useEffect, useMemo, useCallback, useSyncExternalStore } from 'react';
import BurstScenePanel from '../../components/BurstScenePanel';
import type { listBurstScenes } from '../../services/burstStoryboard';
import BurstFrameShotModal, { shotStartFrame, type BurstSave } from '../../components/BurstFrameShotModal';
import { conceptReferenceToBurst, sceneConceptReferences, type BurstReference } from '../../services/burstReferences';
import WindowedGrid from '../../components/WindowedGrid';
import ShotLookPanel from '../../components/ShotLookPanel';
import CoverageReviewPanel from '../../components/CoverageReviewPanel';
import AnimaticButton from './AnimaticPlayer';
import { checkSpend, recordSpend } from '../../services/spendGuard';
import { isStructuredShotPrompt } from '../../utils/shotVideoPrompt';
import { isProtected } from '../../services/referenceApproval';
import AudioPolicyPanel, { PolicySelect } from '../../components/AudioPolicyPanel';
import { MusicSourceSelect, confirmMusicSource } from '../../components/MusicSourcePanel';
import { DIALOGUE_VOICES, DIALOGUE_VOICE_HINTS, DIALOGUE_VOICE_LABELS, resolveDialogueVoice } from '../../services/dialogueRoute';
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
import { generateSpeechWithElevenLabs, fetchElevenLabsVoices, ElevenLabsVoice } from '../../services/elevenLabsService';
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
import { ActionBar, SplitWithInspector } from '../../components/calm/CalmParts';
import { PipelineSetup } from './PipelineSetup';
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
import ConceptPhase from './ConceptPhase';
import SceneWallPhase from './SceneWallPhase';
import type { ShotContextReference } from '../../types';
import type { CreativeDNAShotOverride } from '../../types';
import type { ProjectCollaborativeLock } from '../../types';
import type { CustomLens } from '../../services/customLenses';
import type { BatchSnapshot } from '../../services/batchRun';
import type { BatchFailure } from '../../services/batchRun';
import type { BatchCheckpoint } from '../../services/batchRun';
import type { BatchPlanMode } from '../../services/batchRun';
import type { BatchPlanOptions } from '../../services/batchRun';

export type StoryboardPhaseProps = {
  activeAngleShotId: number;
  addReferenceSuggestions: (items: ReferenceSuggestion[]) => void;
  alignShotToConcept: (shot: ShotPrompt, refs: ReferenceItem[]) => { characters: string[]; products: string[]; environment: string; shot: number; shotId?: string; mediaBaseline?: { image?: { hash: string; media: string; }; video?: { hash: string; media: string; }; }; filmLookOverride?: import("../../services/shotFilmLook").FilmLookOverride; sceneNumber?: number; sceneShotNumber?: number; shotLabel?: string; sceneSlugline?: string; prompt: string; description: string; characterIds?: string[]; environmentId?: string; productIds?: string[]; shotTypePresetId?: string; lightingPresetId?: string; compositionPresetId?: string; audioPolicy?: import("../../services/audioPolicy").AudioPolicy; eyelinePresetId?: string; screenSideId?: string; focusDistanceM?: number; weatherPresetId?: string; focalLengthMm?: number; apertureStop?: number; cameraAngle?: string; visualTriggers?: string[]; imageUrl?: string; imageVersions?: string[]; selectedVersionIndex?: number; generatedBy?: string; relightSettings?: RelightSettings; relightModel?: "gemini" | "replicate" | "veo-studio"; startFrameUrl?: string; endFrameUrl?: string; sketchUrl?: string; isGenerating?: boolean; isEditing?: boolean; isSketching?: boolean; aiFeedback?: string; cinematographyCritique?: CinematographyCritique; videoUrl?: string; videoVersions?: string[]; selectedVideoIndex?: number; isFilming?: boolean; cameraPresetId?: string; lensPresetId?: string; cameraYaw?: number; cameraPitch?: number; angleKeepEverything?: boolean; isAngleGenerating?: boolean; contextReferences?: ShotContextReference[]; usePreviousShotContext?: boolean; previousShotContextReason?: string; motionPrompt?: string; motionPromptIsGenerating?: boolean; directorPersonaOverride?: string; outfitSelections?: Record<string, string>; motionReferenceUrl?: string; cameraMovementPreset2?: string; cameraMovementPreset?: string; focusStyle?: string; cameraStability?: string; cameraPace?: string; motionControlMode?: "std" | "pro"; motionControlOrientation?: "image" | "video"; motionControlKeepSound?: boolean; multiFrameShotNumbers?: Array<number | null>; openPoseSourceUrl?: string; openPoseReferenceUrl?: string; openPoseIsGenerating?: boolean; voiceoverText?: string; voiceCharacterId?: string; voiceChangerEnabled?: boolean; voiceSource?: "auto" | "model" | "provider" | "none"; voiceoverUrl?: string; voiceoverIsGenerating?: boolean; speakerType?: "narrator" | "character"; voiceoverDurationSeconds?: number; keyMessage?: string; qa?: import("../../services/shotChecks").ShotQa; textCardMode?: "app" | "model"; cardPlate?: boolean; audioRemoved?: boolean; leaveOut?: string; musicCue?: string; sfxCue?: string; plannedTransition?: string; creativeDNAOverride?: CreativeDNAShotOverride; continuityRefinedPrompt?: string; continuityRefinementSummary?: string; continuityRefinementPasses?: number; filmingContinuityRefinedPrompt?: string; filmingContinuityRefinementSummary?: string; filmingContinuityRefinementPasses?: number; continuityReview?: ShotContinuityReview; analysisNotes?: string[]; burstFrame?: { prompt: string; aspectRatio?: string; updatedAt?: string; source?: "start-frame" | "references"; references?: Array<{ id: string; name: string; imageUrl: string; kind?: string; source: "concept" | "upload" | "shot"; }>; }; };
  allowedPhaseIds: ProductionPhase[];
  apiKeyReady: boolean;
  applyCameraLensToAllShots: () => void;
  applyShotVersion: (shot: ShotPrompt, nextUrl: string, modelLabel?: string | null) => Pick<ShotPrompt, "imageUrl" | "imageVersions" | "selectedVersionIndex" | "generatedBy">;
  batchSceneScope: string;
  buildShotVersionList: (shot: ShotPrompt) => string[];
  burstShotNumber: number;
  /** Scene whose "Fill scene with Burst Frame" panel is open. */
  burstSceneNumber: number | null;
  setBurstSceneNumber: React.Dispatch<React.SetStateAction<number | null>>;
  burstScenes: ReturnType<typeof listBurstScenes>;
  scriptSceneBlocks: Array<{ sceneNumber: number; text?: string }>;
  setMediaItems: React.Dispatch<React.SetStateAction<MediaItem[]>>;
  cameraPresetId: string;
  canGenerateFilming: boolean;
  canGenerateStoryboard: boolean;
  canRunDirector: boolean;
  canUseSceneWall: boolean;
  collaborativeLocks: ProjectCollaborativeLock[];
  directingScene: number;
  directorPersona: string;
  directorPersonaMeta: DirectorPersona;
  directorPersonas: DirectorPersona[];
  directorSceneScope: { isScoped: boolean; scopedScript: string; selectedSceneNumbers: number[]; localToGlobalSceneMap: Map<number, number>; summary: string; parseError: string | null; };
  effectiveSceneNumber: number;
  extraShotIdea: string;
  extraShotInsertAfter: number;
  extraShotSuggestions: ReferenceSuggestion[];
  focusedStoryboardShot: ShotPrompt;
  formatShotLabel: (shot: { shot: number; sceneNumber?: number; sceneShotNumber?: number; shotLabel?: string; }) => string;
  geminiContextShotId: number;
  getContinuitySuggestion: (shot: ShotPrompt, previousShot?: ShotPrompt) => { canApply: boolean; shouldUse: boolean; reason: string; };
  getOutfitLabelsForShot: (shot: ShotPrompt) => string[];
  getShotVoiceMatches: (shot: ShotPrompt) => ReferenceItem[];
  getWardrobeCandidatesForShot: (shot: ShotPrompt) => { character: ReferenceItem; outfits: CharacterOutfit[]; selectedOutfitId?: string; autoOutfitId?: string; autoReason?: string; }[];
  handleAddConceptReferenceToShot: (shotNumber: number, referenceId: string, mode?: "auto" | "world") => void;
  handleDirectScene: () => Promise<void>;
  handleExportStoryboardPdf: () => Promise<void>;
  handleGenerateExtraShot: () => Promise<void>;
  handleGenerateOpenPose: (shotNumber: number) => Promise<void>;
  handleGenerateShotImage: (shotNumber: number) => Promise<boolean>;
  handleGenerateShotVideo: (shotNumber: number) => Promise<boolean>;
  handleGenerateShotVoiceover: (shotNumber: number) => Promise<boolean>;
  handleGenerateStoryboard: () => Promise<void>;
  handleRegenerateShotAngle: (shotNumber: number) => Promise<void>;
  handleSuggestGeminiContextForShot: (shotNumber: number) => Promise<{ addedCount: number; summary: string; model: string; suggestions: ShotContextReference[]; }>;
  handleSyncContextWithConceptAI: () => Promise<void>;
  hubVoiceEndpoint: string;
  imageSize: "1K" | "2K" | "4K";
  isGeneratingExtraShot: boolean;
  isStoryboardModelDropdownOpen: boolean;
  isTextOnlyVideoModel: boolean;
  LENS_PRESETS: LensPreset[];
  lensPresetId: string;
  openLibraryPicker: (target: LibraryTarget) => void;
  openRelightForShot: (shotNumber: number) => void;
  openShotCompare: (shot: ShotPrompt) => void;
  previewStoryboardText: (shot: ShotPrompt) => { prompt: string; later: string[] };
  previousShotMap: Map<number, ShotPrompt>;
  projectPath: string;
  pushUiStatus: (message: string) => void;
  referenceAspectRatio: AspectRatioOption;
  referenceImageModel: ReferenceImageModel;
  referenceLoraScale: number;
  referenceLoraUrl: string;
  references: ReferenceItem[];
  removeShotClipSound: (shotNumber: number) => Promise<void>;
  renderPosePreset: (preset: PosePreset, size?: number) => string;
  renderSceneStrip: (mode: "storyboard" | "filming") => JSX.Element;
  resolveOutfitSelectionsForShot: (shot: ShotPrompt, alignedShot: ShotPrompt) => { selections: Record<string, string>; changed: boolean; };
  resolveShotEffectiveAspectRatio: (shot: ShotPrompt) => AspectRatioOption;
  resolveShotReferenceImages: (shot: ShotPrompt, alignedShot: ShotPrompt, outfitSelections?: Record<string, string>) => { url: string; label: string; kind: "character" | "outfit" | "environment" | "prop"; }[];
  resolveShotVoiceCharacter: (shot: ShotPrompt) => ReferenceItem;
  saveShotBurstFrame: (shotNumber: number, burst: BurstSave | null) => void;
  selectedLensPreset: LensPreset;
  setActiveAngleShotId: React.Dispatch<React.SetStateAction<number>>;
  setActiveInpaintShotId: React.Dispatch<React.SetStateAction<number>>;
  setActivePhase: React.Dispatch<React.SetStateAction<ProductionPhase>>;
  setBurstShotNumber: React.Dispatch<React.SetStateAction<number>>;
  setCameraPresetId: React.Dispatch<React.SetStateAction<string>>;
  setCustomLensList: React.Dispatch<React.SetStateAction<CustomLens[]>>;
  setError: (value: string | null) => void;
  setExtraShotIdea: React.Dispatch<React.SetStateAction<string>>;
  setExtraShotInsertAfter: React.Dispatch<React.SetStateAction<number>>;
  setFullResView: React.Dispatch<React.SetStateAction<{ url: string; title?: string; }>>;
  setHubVoiceEndpoint: React.Dispatch<React.SetStateAction<string>>;
  setImageSize: React.Dispatch<React.SetStateAction<"1K" | "2K" | "4K">>;
  setIsStoryboardModelDropdownOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setLensPresetId: React.Dispatch<React.SetStateAction<string>>;
  setReferenceAspectRatio: React.Dispatch<React.SetStateAction<AspectRatioOption>>;
  setReferenceImageModel: React.Dispatch<React.SetStateAction<ReferenceImageModel>>;
  setReferenceLoraScale: React.Dispatch<React.SetStateAction<number>>;
  setReferenceLoraUrl: React.Dispatch<React.SetStateAction<string>>;
  setShotPersonaFilter: React.Dispatch<React.SetStateAction<string>>;
  setShotPrompts: React.Dispatch<React.SetStateAction<ShotPrompt[]>>;
  setStoryboardFocusShot: React.Dispatch<React.SetStateAction<number>>;
  setUseGeminiContextMemory: React.Dispatch<React.SetStateAction<boolean>>;
  setUseStoryboardContinuityAutoRefine: React.Dispatch<React.SetStateAction<boolean>>;
  setVideoModel: React.Dispatch<React.SetStateAction<FilmingVideoModel>>;
  shotPersonaFilter: string;
  shotPrompts: ShotPrompt[];
  storyBible: StoryBible;
  storyboardBatch: BatchRunController;
  storyboardBatchItems: BatchItem[];
  storyboardSceneHasNoLinkedShots: boolean;
  storyboardVisibleShots: ShotPrompt[];
  styleRefsButton: JSX.Element;
  updateShotWardrobeSelection: (shotNumber: number, characterId: string, outfitId?: string) => void;
  useGeminiContextMemory: boolean;
  useStoryboardContinuityAutoRefine: boolean;
  videoModel: FilmingVideoModel;
};

const StoryboardPhase: React.FC<StoryboardPhaseProps> = ({
  activeAngleShotId,
  addReferenceSuggestions,
  alignShotToConcept,
  allowedPhaseIds,
  apiKeyReady,
  applyCameraLensToAllShots,
  applyShotVersion,
  batchSceneScope,
  buildShotVersionList,
  burstShotNumber,
  burstSceneNumber,
  setBurstSceneNumber,
  burstScenes,
  scriptSceneBlocks,
  setMediaItems,
  cameraPresetId,
  canGenerateFilming,
  canGenerateStoryboard,
  canRunDirector,
  canUseSceneWall,
  collaborativeLocks,
  directingScene,
  directorPersona,
  directorPersonaMeta,
  directorPersonas,
  directorSceneScope,
  effectiveSceneNumber,
  extraShotIdea,
  extraShotInsertAfter,
  extraShotSuggestions,
  focusedStoryboardShot,
  formatShotLabel,
  geminiContextShotId,
  getContinuitySuggestion,
  getOutfitLabelsForShot,
  getShotVoiceMatches,
  getWardrobeCandidatesForShot,
  handleAddConceptReferenceToShot,
  handleDirectScene,
  handleExportStoryboardPdf,
  handleGenerateExtraShot,
  handleGenerateOpenPose,
  handleGenerateShotImage,
  handleGenerateShotVideo,
  handleGenerateShotVoiceover,
  handleGenerateStoryboard,
  handleRegenerateShotAngle,
  handleSuggestGeminiContextForShot,
  handleSyncContextWithConceptAI,
  hubVoiceEndpoint,
  imageSize,
  isGeneratingExtraShot,
  isStoryboardModelDropdownOpen,
  isTextOnlyVideoModel,
  LENS_PRESETS,
  lensPresetId,
  openLibraryPicker,
  openRelightForShot,
  openShotCompare,
  previewStoryboardText,
  previousShotMap,
  projectPath,
  pushUiStatus,
  referenceAspectRatio,
  referenceImageModel,
  referenceLoraScale,
  referenceLoraUrl,
  references,
  removeShotClipSound,
  renderPosePreset,
  renderSceneStrip,
  resolveOutfitSelectionsForShot,
  resolveShotEffectiveAspectRatio,
  resolveShotReferenceImages,
  resolveShotVoiceCharacter,
  saveShotBurstFrame,
  selectedLensPreset,
  setActiveAngleShotId,
  setActiveInpaintShotId,
  setActivePhase,
  setBurstShotNumber,
  setCameraPresetId,
  setCustomLensList,
  setError,
  setExtraShotIdea,
  setExtraShotInsertAfter,
  setFullResView,
  setHubVoiceEndpoint,
  setImageSize,
  setIsStoryboardModelDropdownOpen,
  setLensPresetId,
  setReferenceAspectRatio,
  setReferenceImageModel,
  setReferenceLoraScale,
  setReferenceLoraUrl,
  setShotPersonaFilter,
  setShotPrompts,
  setStoryboardFocusShot,
  setUseGeminiContextMemory,
  setUseStoryboardContinuityAutoRefine,
  setVideoModel,
  shotPersonaFilter,
  shotPrompts,
  storyBible,
  storyboardBatch,
  storyboardBatchItems,
  storyboardSceneHasNoLinkedShots,
  storyboardVisibleShots,
  styleRefsButton,
  updateShotWardrobeSelection,
  useGeminiContextMemory,
  useStoryboardContinuityAutoRefine,
  videoModel,
}) => (
<div className="space-y-6">
                                {burstSceneNumber !== null && (
                                    <BurstScenePanel
                                        sceneNumber={burstSceneNumber}
                                        scenes={burstScenes}
                                        onChangeScene={setBurstSceneNumber}
                                        sceneText={scriptSceneBlocks.find((block) => block.sceneNumber === burstSceneNumber)?.text}
                                        shotPrompts={shotPrompts}
                                        setShotPrompts={setShotPrompts}
                                        references={references}
                                        addMedia={(items) => setMediaItems((prev) => [...prev, ...items.filter((item) => !prev.some((entry) => entry.id === item.id))])}
                                        analysisReady={apiKeyReady}
                                        formatShotLabel={formatShotLabel}
                                        onClose={() => setBurstSceneNumber(null)}
                                    />
                                )}
                                {burstShotNumber !== null && (
                                    <BurstFrameShotModal
                                        shots={shotPrompts}
                                        shotNumber={burstShotNumber}
                                        references={references}
                                        videoModelTakesReferences={BURST_REFERENCE_VIDEO_MODELS.includes(videoModel)}
                                        onPickReferenceModel={() => setVideoModel('seedance-25-ref-fal')}
                                        onSelectShot={(next) => { setBurstShotNumber(next); setStoryboardFocusShot(next); }}
                                        aspectOptions={BURST_ASPECT_RATIOS}
                                        videoModelLabel={filmingModelOptions().find((option) => option.id === videoModel)?.label}
                                        videoModelTakesStartFrame={!isTextOnlyVideoModel}
                                        analysisReady={apiKeyReady}
                                        canFilm={canGenerateFilming}
                                        onSave={saveShotBurstFrame}
                                        onFilm={(shotNumber) => { void handleGenerateShotVideo(shotNumber); }}
                                        onPickImageModel={() => setVideoModel('seedance-25-i2v-fal')}
                                        onClose={() => setBurstShotNumber(null)}
                                    />
                                )}
                                <div className="pp-page">
                                    <ActionBar title="Storyboard" hideTitle hint={'Visualize the narrative flow. Click "Edit" to refine prompts.'}>
                                        {canGenerateStoryboard && (shotPrompts.length === 0 || (effectiveSceneNumber !== null && storyboardVisibleShots.length === 0)) && (
                                            <button onClick={handleGenerateStoryboard} className="app-button app-primary">
                                                {effectiveSceneNumber !== null ? `Shot list for scene ${effectiveSceneNumber}` : 'Generate from Script'}
                                            </button>
                                        )}
                                        {shotPrompts.length > 0 && canGenerateStoryboard && storyboardVisibleShots.length > 0 && (
                                            <>
                                                <BatchControls batch={storyboardBatch} items={storyboardBatchItems} verb="Generate" laneKind="image" scope={batchSceneScope} />
                                                <CoverageReviewPanel script={storyBible.script || ''} shots={shotPrompts} references={references} format={storyBible.productionFormat} />
                                                <AnimaticButton shots={shotPrompts} defaultSeconds={getProductionFormat(storyBible.productionFormat).shotDuration} />
                                                <VersionsButton kind="shot-list" projectPath={projectPath} shots={shotPrompts} setShotPrompts={setShotPrompts} />
                                                <ShotReviewButton shots={shotPrompts} mode="frames" snapshot={storyboardBatch.snapshot} title="Storyboard review" onUseTake={(shotNumber, kind, url) => setShotPrompts((previous) => previous.map((entry) => (entry.shot === shotNumber ? withTakeInUse(entry, kind, url) : entry)))} onRemoveSound={(shot) => { void removeShotClipSound(shot); }} onRetry={(shot) => { void storyboardBatch.start('selected', { selectedIds: [String(shot)] }); }} />
                                            </>
                                        )}
                                        {canRunDirector && allowedPhaseIds.includes('director') && (() => {
                                            const sceneScoped = effectiveSceneNumber !== null && directorSceneScope.isScoped && directorSceneScope.selectedSceneNumbers.includes(effectiveSceneNumber);
                                            const running = directingScene !== null;
                                            return (
                                                <button
                                                    onClick={handleDirectScene}
                                                    disabled={running}
                                                    className="app-button app-secondary"
                                                    title={sceneScoped
                                                        ? `The Director reads only scene ${effectiveSceneNumber}, proposes its shots and merges them into the storyboard`
                                                        : effectiveSceneNumber !== null
                                                            ? `Scene ${effectiveSceneNumber} has no matching heading in the script, so the Director page opens for the whole script`
                                                            : 'Let the Director propose a shot list with camera, lighting and pacing notes'}
                                                >
                                                    <ClapperboardIcon className="w-4 h-4" /> {running ? `Directing scene ${directingScene}…` : sceneScoped ? `Direct scene ${effectiveSceneNumber}` : 'Director'}
                                                </button>
                                            );
                                        })()}
                                        {shotPrompts.length > 0 && (
                                        <details className="bar-more" onClick={(event) => { if ((event.target as HTMLElement).closest('button')) event.currentTarget.open = false; }}>
                                            <summary className="app-button app-secondary">More ▾</summary>
                                            <div className="bar-more__list">
                                        {shotPrompts.length > 0 && (
                                            <button
                                                type="button"
                                                onClick={() => setBurstShotNumber(focusedStoryboardShot?.shot ?? storyboardVisibleShots[0]?.shot ?? shotPrompts[0].shot)}
                                                className="app-button app-secondary"
                                                title={`Burst Frame: the selected shot's frame becomes ${BURST_FRAME_SETTINGS.shotCount} static setups with hard cuts in ${BURST_FRAME_SETTINGS.durationSeconds} s (no audio). Filming then uses this prompt.`}
                                                data-automation-id="storyboard.burst-frame"
                                            >
                                                <ClapperboardIcon className="w-4 h-4" /> Burst Frame{focusedStoryboardShot?.burstFrame ? ' ✓' : ''}
                                            </button>
                                        )}
                                        {shotPrompts.length > 0 && canGenerateStoryboard && burstScenes.length > 0 && (
                                            <button
                                                type="button"
                                                onClick={() => setBurstSceneNumber(effectiveSceneNumber !== null && burstScenes.some((scene) => scene.sceneNumber === effectiveSceneNumber) ? effectiveSceneNumber : burstScenes[0].sceneNumber)}
                                                className="app-button app-secondary"
                                                title="One frame of the scene becomes 20 continuity-locked stills (hard cuts); you pick which fill the scene's shots"
                                                data-automation-id="storyboard.burst-scene"
                                            >
                                                <FilmIcon className="w-4 h-4" /> {effectiveSceneNumber !== null ? `Fill scene ${effectiveSceneNumber} with Burst Frame` : 'Fill scene with Burst Frame'}
                                            </button>
                                        )}
                                        {canUseSceneWall && allowedPhaseIds.includes('scene_wall') && (
                                            <button onClick={() => setActivePhase('scene_wall')} className="app-button app-secondary" title="Reels, scene cards, parking and ordering for long scripts">
                                                Scene Wall
                                            </button>
                                        )}
                                        {shotPrompts.length > 0 && (
                                            <button
                                                onClick={handleExportStoryboardPdf}
                                                disabled={storyboardVisibleShots.length === 0}
                                                className="app-button app-secondary"
                                            >
                                                <PdfIcon className="w-5 h-5" /> Export PDF
                                            </button>
                                        )}
                                            </div>
                                        </details>
                                        )}

                                        {canGenerateFilming && (
                                            <button
                                                onClick={() => setActivePhase('filming')}
                                                className="app-button app-secondary phase-next"
                                            >
                                                Next: Filming <span aria-hidden="true">→</span>
                                            </button>
                                        )}
                                    </ActionBar>
                                    <div className="pp-bar-note">
                                        <FilmIcon className="w-4 h-4 text-accent" />
                                        <span className="uppercase tracking-wider">Director</span>
                                        <strong>{directorPersonaMeta.label}</strong>
                                        <button type="button" onClick={() => setActivePhase('director')} className="pp-link">
                                            Edit
                                        </button>
                                    </div>
                                    {renderSceneStrip('storyboard')}
                                    <PipelineSetup
                                        drawerTitle="Setup: format, model, camera and context"
                                        drawerSummary={`${CAMERA_PRESETS.find((preset) => preset.id === cameraPresetId)?.label || 'Auto'} · ${LENS_PRESETS.find((preset) => preset.id === lensPresetId)?.label || 'Auto'}${shotPersonaFilter !== 'all' ? ' · persona filter' : ''}`}
                                        chips={[
                                            { id: 'format', label: 'Format', value: formatCinemascopeLabel(referenceAspectRatio) },
                                            { id: 'model', label: 'Image model', value: referenceModelName(referenceImageModel) === referenceImageModel ? 'Unknown model' : referenceModelName(referenceImageModel), title: referenceImageModel },
                                            { id: 'size', label: 'Size', value: String(imageSize) },
                                            { id: 'cost', label: 'Cost', value: priceChip(picturePrice(referenceImageModel)) },
                                            { id: 'camera', label: 'Camera', value: CAMERA_PRESETS.find((preset) => preset.id === cameraPresetId)?.label || 'Auto' },
                                            { id: 'lens', label: 'Lens', value: LENS_PRESETS.find((preset) => preset.id === lensPresetId)?.label || 'Auto' },
                                        ]}
                                    >
                                    <div className="pp-tools">
                                        <AspectRatioPicker value={referenceAspectRatio} onChange={setReferenceAspectRatio} />
                                        {styleRefsButton}
                                        <div className="flex items-center gap-2 bg-card p-1 rounded-lg border border-line mr-2">
                                            {(referenceImageModel === 'gemini-pro' || referenceImageModel === 'gemini-flash' || referenceImageModel === 'nano-21' || referenceImageModel === 'nano-banana-2-fal' || referenceImageModel === 'nano-banana-21-fal' || referenceImageModel === 'wan-v27-image-pro-replicate' || referenceImageModel === 'seedream' || referenceImageModel === 'qwen-21-fal' || referenceImageModel === 'machgen-flux2-dev' || referenceImageModel === 'machgen-hidream-o1') && (
                                                <select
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
                                            <div className="h-4 w-px bg-raised-2 flex-shrink-0"></div>
                                            <span className="text-xs font-bold text-fg-muted px-2 flex-shrink-0">Model:</span>
                                            <div className={`relative w-full min-w-[220px] ${isStoryboardModelDropdownOpen ? 'z-30' : ''}`}>
                                                <div
                                                    className="app-input cursor-pointer flex items-center justify-between bg-panel border-line hover:border-accent/50 py-1.5 px-2 rounded"
                                                    onClick={() => setIsStoryboardModelDropdownOpen(!isStoryboardModelDropdownOpen)}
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
                                                    </div>
                                                    <span className="text-fg-subtle text-[10px] ml-2" aria-hidden="true">▼</span>
                                                </div>
                                                {isStoryboardModelDropdownOpen && (
                                                    <div className="absolute top-full left-0 mt-1 w-[320px] max-h-[340px] overflow-y-auto bg-panel border border-accent/30 rounded-lg shadow-2xl shadow-indigo-900/10">
                                                        <ModelDropdownBody options={referenceModelOptions().filter((option) => isModelOptionVisible(option.id, 'project-hub', referenceImageModel))} render={(option) => (
                                                            <div
                                                                key={option.id}
                                                                className={`p-2.5 cursor-pointer hover:bg-accent/40 border-b border-line/80 last:border-0 flex items-start gap-2.5 transition-colors ${referenceImageModel === option.id ? 'bg-accent-fill/40' : ''}`}
                                                                onClick={() => {
                                                                    if (option.id === 'seedream' && imageSize === '1K') setImageSize('2K');
                                                                    setReferenceImageModel(option.id);
                                                                    setIsStoryboardModelDropdownOpen(false);
                                                                }}
                                                            >
                                                                {option.icon ? (
                                                                    <img src={option.icon} className="w-8 h-8 rounded mt-0.5 object-cover bg-inset shadow-sm border border-line flex-shrink-0" alt="" />
                                                                ) : (
                                                                    <div className="w-8 h-8 rounded mt-0.5 bg-card flex items-center justify-center flex-shrink-0 shadow-sm border border-line">
                                                                        <span className="text-xs text-fg-muted font-bold uppercase">{option.provider[0]}</span>
                                                                    </div>
                                                                )}
                                                                <div className="flex flex-col flex-1 min-w-0">
                                                                    <div className="flex items-center justify-between gap-2">
                                                                        <span className={`text-[11px] font-bold truncate ${referenceImageModel === option.id ? 'text-accent' : 'text-fg'}`}>{option.label}</span>
                                                                        <div className="flex items-center gap-1 flex-shrink-0">
                                                                            {option.badge && (
                                                                                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full whitespace-nowrap ${option.badge.includes('Recommended') ? 'bg-warn/20 text-warn border border-warn/30' : option.badge.includes('Cheapest') ? 'bg-success/20 text-success border border-success/30' : 'bg-accent/20 text-accent border border-accent/30'}`}>{option.badge}</span>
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
                                        </div>
                                    </div>
                                    <div className="pp-tools">
                                        <div className="flex items-center gap-2 bg-card p-1 rounded-lg border border-line">
                                            <span className="text-xs font-bold text-fg-muted px-2">Persona:</span>
                                            <select
                                                value={shotPersonaFilter}
                                                onChange={(e) => setShotPersonaFilter(e.target.value)}
                                                className="bg-raised text-fg text-xs font-bold py-1 px-2 rounded focus:outline-none"
                                            >
                                                <option value="all">All Personas</option>
                                                {directorPersonas.map((persona) => (
                                                    <option key={persona.id} value={persona.id}>{persona.label}</option>
                                                ))}
                                            </select>
                                        </div>
                                        <PriceLine className="px-1" ask={picturePrice(referenceImageModel)} />
                                        {(['flux', 'flux-2-klein', 'flux-2-turbo', 'z-image', 'z-turbo'] as ReferenceImageModel[]).includes(referenceImageModel) && (
                                            <div className="flex items-center gap-2 bg-card p-1 rounded-lg border border-line">
                                                <span className="text-xs font-bold text-fg-muted px-2">LoRA:</span>
                                                <input
                                                    value={referenceLoraUrl}
                                                    onChange={(e) => setReferenceLoraUrl(e.target.value)}
                                                    placeholder="LoRA URL (optional)"
                                                    className="bg-raised text-fg text-xs py-1 px-2 rounded focus:outline-none min-w-[200px]"
                                                />
                                                <input
                                                    type="number"
                                                    min={0}
                                                    max={1}
                                                    step={0.05}
                                                    value={referenceLoraScale}
                                                    onChange={(e) => setReferenceLoraScale(Number(e.target.value))}
                                                    className="bg-raised text-fg text-xs py-1 px-2 rounded focus:outline-none w-20"
                                                />
                                            </div>
                                        )}
                                        <div className="flex items-center gap-3 bg-card p-1.5 rounded-lg border border-line flex-wrap">
                                            <div className="flex items-center gap-1 pl-1">
                                                <CameraIcon className="w-4 h-4 text-fg-muted" />
                                                <span className="text-xs font-bold text-fg-muted">Camera</span>
                                            </div>
                                            <div className="flex flex-wrap gap-1.5 py-0.5 min-w-0">
                                                {CAMERA_PRESETS.map(preset => (
                                                    <button
                                                        key={preset.id}
                                                        onClick={() => setCameraPresetId(preset.id)}
                                                        className={`flex items-center gap-1.5 px-2 py-1 rounded-md border text-xs font-bold transition-all whitespace-nowrap flex-shrink-0 ${cameraPresetId === preset.id ? 'bg-accent-fill/40 border-accent/50 text-accent' : 'bg-panel/60 border-line text-fg-muted hover:border-line-strong hover:text-fg'}`}
                                                    >
                                                        {preset.image && (
                                                            <img src={preset.image} className="w-5 h-5 rounded object-cover" alt="" />
                                                        )}
                                                        <span>{preset.label}</span>
                                                    </button>
                                                ))}
                                            </div>
                                            <div className="h-5 w-px bg-raised-2 flex-shrink-0"></div>
                                            <div className="flex items-center gap-1">
                                                <ApertureIcon className="w-4 h-4 text-fg-muted" />
                                                <span className="text-xs font-bold text-fg-muted">Lens</span>
                                            </div>
                                            <div className="flex flex-wrap gap-1.5 py-0.5 min-w-0">
                                                {LENS_PRESETS.map(preset => (
                                                    <button
                                                        key={preset.id}
                                                        onClick={() => setLensPresetId(preset.id)}
                                                        className={`flex items-center gap-1.5 px-2 py-1 rounded-md border text-xs font-bold transition-all whitespace-nowrap flex-shrink-0 ${lensPresetId === preset.id ? 'bg-accent-fill/40 border-accent/50 text-accent' : 'bg-panel/60 border-line text-fg-muted hover:border-line-strong hover:text-fg'}`}
                                                    >
                                                        {preset.image && (
                                                            <img src={preset.image} className="w-5 h-5 rounded object-cover" alt="" />
                                                        )}
                                                        <span>{preset.label}</span>
                                                    </button>
                                                ))}
                                            </div>
                                            {selectedLensPreset?.aspectRatioOverride && (
                                                <span className="text-[10px] text-warn font-semibold px-2" title="Lens overrides aspect ratio">
                                                    Auto AR {selectedLensPreset.aspectRatioOverride}
                                                </span>
                                            )}
                                            {shotPrompts.length > 0 && (
                                                <button
                                                    onClick={applyCameraLensToAllShots}
                                                    className="px-3 py-1 rounded text-xs font-bold bg-raised text-fg hover:bg-raised-2"
                                                >
                                                    Apply to All
                                                </button>
                                            )}
                                        </div>
                                        <MyLensesControl
                                            selectedId={lensPresetId}
                                            builtInLabels={LENS_PRESETS_BUILT_IN.map(preset => preset.label)}
                                            onSelect={setLensPresetId}
                                            onChanged={() => setCustomLensList(loadCustomLenses())}
                                        />
                                        <div className="flex items-center gap-3 bg-card p-1.5 rounded-lg border border-line flex-wrap">
                                            <div className="flex items-center gap-2 pl-1">
                                                <BrainIcon className="w-4 h-4 text-accent" />
                                                <span className="text-xs font-bold text-fg">Gemini Context Memory</span>
                                            </div>
                                            <label className={`inline-flex items-center gap-2 rounded-md border px-3 py-1 text-xs font-semibold ${isGeminiEmbedding2Configured() ? 'border-accent/30 bg-accent/10 text-accent' : 'border-line bg-panel text-fg-subtle'}`}>
                                                <input
                                                    type="checkbox"
                                                    checked={useGeminiContextMemory}
                                                    onChange={(e) => setUseGeminiContextMemory(e.target.checked)}
                                                    disabled={!isGeminiEmbedding2Configured()}
                                                    className="h-3.5 w-3.5 rounded border-line-strong bg-panel"
                                                />
                                                Auto-rank multimodal refs for shots
                                            </label>
                                            <label className={`inline-flex items-center gap-2 rounded-md border px-3 py-1 text-xs font-semibold ${isGeminiEmbedding2Configured() && useGeminiContextMemory ? 'border-accent/30 bg-accent/10 text-accent' : 'border-line bg-panel text-fg-subtle'}`}>
                                                <input
                                                    type="checkbox"
                                                    checked={useStoryboardContinuityAutoRefine}
                                                    onChange={(e) => setUseStoryboardContinuityAutoRefine(e.target.checked)}
                                                    disabled={!isGeminiEmbedding2Configured() || !useGeminiContextMemory}
                                                    className="h-3.5 w-3.5 rounded border-line-strong bg-panel"
                                                />
                                                Self-refine storyboard continuity
                                            </label>
                                            <button
                                                type="button"
                                                onClick={() => void handleSyncContextWithConceptAI()}
                                                disabled={references.length === 0 || shotPrompts.length === 0}
                                                className="rounded-md border border-line bg-panel px-3 py-1 text-xs font-semibold text-fg hover:bg-card disabled:opacity-40"
                                                title="Let AI re-read every shot and attach the matching characters, location and props from Concept"
                                            >
                                                Re-match references with AI
                                            </button>
                                            <span className="text-[10px] text-fg-muted">
                                                {isGeminiEmbedding2Configured()
                                                    ? 'Uses Gemini Embedding 2 to pull the most relevant project images and references into each shot. Optional self-refine retries drifted storyboard frames up to two extra passes.'
                                                    : 'Add a Gemini API key in Settings to enable image + text context matching.'}
                                            </span>
                                        </div>
                                    </div>
                                    </PipelineSetup>
                                </div>

                                {shotPrompts.length > 0 && canGenerateStoryboard && (
                                    <div className="bg-card/70 border border-line rounded-xl p-4">
                                        <div className="flex flex-col gap-4">
                                            <div className="flex flex-col lg:flex-row gap-3 items-start">
                                                <div className="flex items-center gap-2">
                                                    <span className="text-xs font-bold text-fg-muted uppercase tracking-wider">Insert after</span>
                                                    <select
                                                        value={extraShotInsertAfter}
                                                        onChange={(e) => setExtraShotInsertAfter(Number(e.target.value))}
                                                        className="bg-raised text-fg text-xs font-bold py-1 px-2 rounded focus:outline-none"
                                                    >
                                                        {shotPrompts
                                                            .slice()
                                                            .sort((a, b) => a.shot - b.shot)
                                                            .map(shot => (
                                                                <option key={shot.shot} value={shot.shot}>Shot {formatShotLabel(shot)}</option>
                                                            ))}
                                                    </select>
                                                </div>
                                                <textarea
                                                    value={extraShotIdea}
                                                    onChange={(e) => setExtraShotIdea(e.target.value)}
                                                    placeholder="Extra shot idea or type (e.g., 'insert close-up of the pendant under rain')"
                                                    className="flex-1 min-h-[60px] bg-panel border border-line rounded-lg p-2 text-sm text-fg"
                                                />
                                                <button
                                                    onClick={handleGenerateExtraShot}
                                                    disabled={isGeneratingExtraShot || !extraShotIdea.trim()}
                                                    className="bg-action hover:brightness-110 disabled:bg-raised text-white font-bold py-2 px-4 rounded-lg text-sm"
                                                >
                                                    {isGeneratingExtraShot ? 'Generating...' : 'Add Extra Shot'}
                                                </button>
                                            </div>
                                            {extraShotSuggestions.length > 0 && (
                                                <div className="flex flex-col gap-2">
                                                    <div className="flex flex-wrap items-center gap-3">
                                                        <span className="text-xs font-bold text-fg-muted uppercase tracking-wider">Suggested references</span>
                                                        <button
                                                            onClick={() => addReferenceSuggestions(extraShotSuggestions)}
                                                            className="text-xs font-semibold text-accent hover:text-accent"
                                                        >
                                                            Add all
                                                        </button>
                                                    </div>
                                                    <div className="flex flex-wrap gap-2">
                                                        {extraShotSuggestions.map((ref) => (
                                                            <button
                                                                key={`${ref.type}-${ref.name}`}
                                                                onClick={() => addReferenceSuggestions([ref])}
                                                                className="text-xs font-semibold bg-panel border border-line text-fg px-3 py-1 rounded-full hover:border-accent"
                                                            >
                                                                Add {ref.type}: {ref.name}
                                                            </button>
                                                        ))}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                )}

                                {shotPrompts.length > 0 ? (
                                    storyboardVisibleShots.length > 0 ? (
                                        <div className="pp-sb">
                                        <div className="pp-sb__summary" aria-label="Board summary">
                                            <strong>{storyboardVisibleShots.length} {storyboardVisibleShots.length === 1 ? 'shot' : 'shots'}</strong>
                                            <span>{storyboardVisibleShots.filter((entry) => Boolean(entry.imageUrl || entry.sketchUrl)).length} with a frame</span>
                                            <span>{storyboardVisibleShots.filter((entry) => !(entry.imageUrl || entry.sketchUrl)).length} still to make</span>
                                        </div>
                                        <SplitWithInspector inspectorTitle={focusedStoryboardShot ? `Shot ${formatShotLabel(focusedStoryboardShot)}` : 'Inspector'} inspector={<>
                                            <div className="pp-insp-nav">
                                                <span>{storyboardVisibleShots.findIndex((entry) => entry.shot === focusedStoryboardShot?.shot) + 1 || 0} of {storyboardVisibleShots.length}</span>
                                                <span className="pk-actions">
                                                    <button type="button" className="edit-icon-btn" aria-label="Previous shot" title="Previous shot" disabled={!focusedStoryboardShot || storyboardVisibleShots.findIndex((entry) => entry.shot === focusedStoryboardShot.shot) <= 0} onClick={() => { const index = storyboardVisibleShots.findIndex((entry) => entry.shot === focusedStoryboardShot?.shot); if (index > 0) setStoryboardFocusShot(storyboardVisibleShots[index - 1].shot); }}>‹</button>
                                                    <button type="button" className="edit-icon-btn" aria-label="Next shot" title="Next shot" disabled={!focusedStoryboardShot || storyboardVisibleShots.findIndex((entry) => entry.shot === focusedStoryboardShot.shot) >= storyboardVisibleShots.length - 1} onClick={() => { const index = storyboardVisibleShots.findIndex((entry) => entry.shot === focusedStoryboardShot?.shot); if (index >= 0 && index < storyboardVisibleShots.length - 1) setStoryboardFocusShot(storyboardVisibleShots[index + 1].shot); }}>›</button>
                                                </span>
                                            </div>
                                            {focusedStoryboardShot ? ((shot: ShotPrompt) => {
                                                const cameraPreset = CAMERA_PRESETS.find(preset => preset.id === (shot.cameraPresetId || cameraPresetId));
                                                const lensPreset = LENS_PRESETS.find(preset => preset.id === (shot.lensPresetId || lensPresetId));
                                                const cameraLabel = cameraPreset?.label || 'Auto';
                                                const lensLabel = lensPreset?.label || 'Auto';
                                                const voiceMatches = getShotVoiceMatches(shot);
                                                const voiceCharacter = resolveShotVoiceCharacter(shot);
                                                const hasVoiceConflict = voiceMatches.length > 1 && !shot.voiceCharacterId;
                                                const hasVoiceOverrideMismatch = !!shot.voiceCharacterId && voiceMatches.length > 0 && !voiceMatches.some(match => match.id === shot.voiceCharacterId);
                                                const shotUploadId = `shot-upload-${shot.shot}`;
                                                const poseSourceUploadId = `pose-source-upload-${shot.shot}`;
                                                const poseMapUploadId = `pose-map-upload-${shot.shot}`;
                                                const contextReferences = shot.contextReferences || [];
                                                const geminiContextNote = (shot.analysisNotes || []).find((entry) => entry.startsWith('Gemini Context')) || null;
                                                const continuityAutoRefineNote = shot.continuityRefinementSummary || (shot.analysisNotes || []).find((entry) => entry.startsWith('Continuity Auto-Refine')) || null;
                                                const isAnglePanelOpen = activeAngleShotId === shot.shot;
                                                const angleKeepEverything = shot.angleKeepEverything ?? true;
                                                const downloadShotUrl = shot.imageUrl || shot.sketchUrl;
                                                const previousShot = previousShotMap.get(shot.shot);
                                                const continuitySuggestion = getContinuitySuggestion(shot, previousShot);
                                                const versionList = buildShotVersionList(shot);
                                                const hasCompare = versionList.length > 1;
                                                const shotLock = collaborativeLocks.find(
                                                    (lock) => lock.scope === 'storyboard_shot' && lock.key === String(shot.shot),
                                                );
                                                const wardrobeCandidates = getWardrobeCandidatesForShot(shot);
                                                const outfitLabels = getOutfitLabelsForShot(shot);
                                                const quickCharacterRefs = references.filter(ref => ref.type === 'character');
                                                const quickEnvironmentRefs = references.filter(ref => ref.type === 'environment');
                                                const quickObjectRefs = references.filter(ref => ref.type === 'product' || ref.type === 'prop');

                                                return (
                                                    <div key={shot.shot} className="bg-card rounded-xl overflow-hidden border border-line shadow-lg flex flex-col transition-all hover:border-accent/30">
                                                        <div className={`relative bg-black group shot-frame ${isPortraitAspect(resolveShotEffectiveAspectRatio(shot)) ? 'shot-frame--portrait' : ''}`} style={{ aspectRatio: aspectRatioToCss(resolveShotEffectiveAspectRatio(shot)) }}>
                                                            <input
                                                                id={shotUploadId}
                                                                type="file"
                                                                accept="image/*"
                                                                className="hidden"
                                                                onChange={(e) => {
                                                                    const file = e.target.files?.[0];
                                                                    if (!file) return;
                                                                    const applyUpload = async () => {
                                                                        const base64 = await fileToBase64(file);
                                                                        const mime = file.type || 'image/png';
                                                                        const dataUrl = `data:${mime};base64,${base64}`;
                                                                        setShotPrompts(prev => prev.map(s => s.shot === shot.shot
                                                                            ? { ...s, ...applyShotVersion(s, dataUrl, null) }
                                                                            : s
                                                                        ));
                                                                    };
                                                                    applyUpload();
                                                                    if (e.currentTarget) e.currentTarget.value = '';
                                                                }}
                                                            />
                                                            {shot.isSketching ? (
                                                                <div className="w-full h-full bg-panel relative">
                                                                    <SketchCanvas
                                                                        width={420}
                                                                        height={236}
                                                                        className="w-full h-full"
                                                                        initialImage={shot.sketchUrl || shot.imageUrl}
                                                                        onSave={(dataUrl) => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? { ...s, sketchUrl: dataUrl } : s))}
                                                                    />
                                                                    <button
                                                                        onClick={() => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? { ...s, isSketching: false } : s))}
                                                                        className="absolute top-2 right-2 text-xs bg-raised text-fg px-2 py-1 rounded"
                                                                    >
                                                                        Done
                                                                    </button>
                                                                    {shot.sketchUrl && (
                                                                        <button
                                                                            onClick={() => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? { ...s, sketchUrl: undefined, isSketching: false } : s))}
                                                                            className="absolute top-2 left-2 text-xs bg-raised text-danger px-2 py-1 rounded"
                                                                        >
                                                                            Remove sketch
                                                                        </button>
                                                                    )}
                                                                </div>
                                                            ) : (
                                                                <>
                                                                    {shot.imageUrl ? (
                                                                        <img
                                                                            src={shot.imageUrl}
                                                                            className="w-full h-full object-contain"
                                                                            onDoubleClick={() => setFullResView({ url: shot.imageUrl!, title: `Shot ${formatShotLabel(shot)}` })}
                                                                        />
                                                                    ) : shot.sketchUrl ? (
                                                                        <img
                                                                            src={shot.sketchUrl}
                                                                            className="w-full h-full object-contain bg-panel opacity-80"
                                                                            onDoubleClick={() => setFullResView({ url: shot.sketchUrl!, title: `Shot ${formatShotLabel(shot)} Sketch` })}
                                                                        />
                                                                    ) : (
                                                                        <div className="w-full h-full flex flex-col items-center justify-center text-fg-subtle bg-panel">
                                                                            <GridIcon className="w-12 h-12 opacity-20 mb-2" />
                                                                            <p className="text-xs font-medium uppercase tracking-widest opacity-50">Shot {formatShotLabel(shot)}</p>
                                                                        </div>
                                                                    )}

                                                                    {!shot.isGenerating && (
                                                                        <div className="absolute inset-0 z-10 bg-black/60 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex flex-wrap content-start gap-2 items-center justify-center p-2 overflow-y-auto pointer-events-auto">
                                                                            {canGenerateStoryboard && (
                                                                                <button onClick={() => handleGenerateShotImage(shot.shot)} className="bg-action hover:brightness-110 text-white font-bold py-2 px-6 rounded-full flex items-center gap-2 shadow-lg transform transition-transform hover:scale-110 pointer-events-auto">
                                                                                    <MagicWandIcon className="w-4 h-4" />
                                                                                    {shot.imageUrl ? 'Regenerate' : 'Generate Shot'}
                                                                                </button>
                                                                            )}
                                                                            <button
                                                                                onClick={() => document.getElementById(shotUploadId)?.click()}
                                                                                className="bg-card/90 hover:bg-raised text-fg text-xs font-bold py-1.5 px-4 rounded-full flex items-center gap-2 pointer-events-auto"
                                                                            >
                                                                                <PlayIcon className="w-3 h-3" />
                                                                                Upload Frame
                                                                            </button>
                                                                            <button
                                                                                onClick={() => openLibraryPicker({ kind: 'shot', shot: shot.shot })}
                                                                                className="bg-card/90 hover:bg-raised text-fg text-xs font-bold py-1.5 px-4 rounded-full flex items-center gap-2 pointer-events-auto"
                                                                            >
                                                                                <BoxIcon className="w-3 h-3" />
                                                                                Library
                                                                            </button>
                                                                            <button onClick={() => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? { ...s, isSketching: true } : s))} className="bg-raised hover:bg-raised-2 text-fg text-xs font-bold py-1.5 px-4 rounded-full flex items-center gap-2 pointer-events-auto">
                                                                                <BrushIcon className="w-3 h-3" />
                                                                                {shot.sketchUrl ? 'Edit Sketch' : 'Sketch Layout'}
                                                                            </button>
                                                                            {(shot.imageUrl || shot.sketchUrl) && (
                                                                                <button
                                                                                    onClick={() => setFullResView({ url: shot.imageUrl || shot.sketchUrl!, title: `Shot ${formatShotLabel(shot)}` })}
                                                                                    className="bg-raised hover:bg-raised-2 text-fg text-xs font-bold py-1.5 px-4 rounded-full pointer-events-auto"
                                                                                >
                                                                                    Full View
                                                                                </button>
                                                                            )}
                                                                            {downloadShotUrl && (
                                                                                <a
                                                                                    href={downloadShotUrl}
                                                                                    download
                                                                                    className="bg-raised hover:bg-raised-2 text-fg text-xs font-bold py-1.5 px-4 rounded-full flex items-center gap-2 pointer-events-auto"
                                                                                >
                                                                                    <DownloadIcon className="w-3 h-3" />
                                                                                    Download
                                                                                </a>
                                                                            )}
                                                                            <button
                                                                                onClick={() => setActiveInpaintShotId(shot.shot)}
                                                                                disabled={!shot.imageUrl}
                                                                                className="bg-card/90 hover:bg-raised disabled:opacity-50 disabled:cursor-not-allowed text-fg text-xs font-bold py-1.5 px-4 rounded-full flex items-center gap-2 pointer-events-auto"
                                                                            >
                                                                                <SparklesIcon className="w-3 h-3" />
                                                                                Inpaint Shot
                                                                            </button>
                                                                            <button
                                                                                onClick={() => openRelightForShot(shot.shot)}
                                                                                disabled={!shot.imageUrl}
                                                                                className="bg-card/90 hover:bg-raised disabled:opacity-50 disabled:cursor-not-allowed text-fg text-xs font-bold py-1.5 px-4 rounded-full flex items-center gap-2 pointer-events-auto"
                                                                            >
                                                                                <SparklesIcon className="w-3 h-3" />
                                                                                Relight
                                                                            </button>
                                                                        </div>
                                                                    )}

                                                                    {shot.isGenerating && (
                                                                        <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center">
                                                                            <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-accent mb-2"></div>
                                                                            <span className="text-xs font-bold text-accent">Creating...</span>
                                                                        </div>
                                                                    )}

                                                                    <ShotRunControls kind="image" shot={shot.shot} running={Boolean(shot.isGenerating)} batch={storyboardBatch} className="absolute bottom-3 left-3 z-20" />
                                                                    <div className="absolute top-3 left-3 flex flex-col items-start gap-2">
                                                                        <div className="bg-black/60 backdrop-blur-md text-white text-xs font-black px-2.5 py-1 rounded-md border border-fg/10">
                                                                            SHOT {formatShotLabel(shot)}
                                                                        </div>
                                                                        <div className="bg-black/60 backdrop-blur-md text-[10px] text-white px-2.5 py-1 rounded-md border border-fg/10">
                                                                            Director: {(directorPersonas.find((p) => p.id === (shot.directorPersonaOverride || directorPersona)) || directorPersonas[0]).label}
                                                                        </div>
                                                                        {shotLock && (
                                                                            <div className="bg-warn/15 backdrop-blur-md text-[10px] text-warn px-2.5 py-1 rounded-md border border-warn/30">
                                                                                Locked by {shotLock.claimedBy.name}
                                                                            </div>
                                                                        )}
                                                                        <button
                                                                            onClick={() => setActiveAngleShotId(prev => prev === shot.shot ? null : shot.shot)}
                                                                            disabled={shot.isGenerating}
                                                                            className={`text-[10px] font-bold px-2.5 py-1 rounded-md border border-fg/10 flex items-center gap-1 ${isAnglePanelOpen ? 'bg-action text-white' : 'bg-black/60 text-white hover:text-white'} disabled:opacity-50 disabled:cursor-not-allowed`}
                                                                            aria-expanded={isAnglePanelOpen}
                                                                        >
                                                                            <CameraIcon className="w-3 h-3" />
                                                                            Angle
                                                                        </button>
                                                                        {hasCompare && (
                                                                            <button
                                                                                onClick={() => openShotCompare(shot)}
                                                                                className="text-[10px] font-bold px-2.5 py-1 rounded-md border border-fg/10 bg-black/60 text-white hover:text-white"
                                                                            >
                                                                                Compare
                                                                            </button>
                                                                        )}
                                                                        {(shot.imageVersions?.length ?? 0) > 1 && (
                                                                            <div className="flex items-center gap-1 bg-black/60 backdrop-blur-md rounded-md border border-fg/10 p-0.5 pointer-events-auto">
                                                                                <button
                                                                                    onClick={() => setShotPrompts(prev => prev.map(s => {
                                                                                        if (s.shot !== shot.shot) return s;
                                                                                        const versions = s.imageVersions || [];
                                                                                        const idx = s.selectedVersionIndex ?? versions.length - 1;
                                                                                        const newIdx = Math.max(0, idx - 1);
                                                                                        return { ...s, selectedVersionIndex: newIdx, imageUrl: versions[newIdx] };
                                                                                    }))}
                                                                                    disabled={(shot.selectedVersionIndex ?? (shot.imageVersions!.length - 1)) === 0}
                                                                                    className="p-1 hover:text-fg text-fg-muted disabled:opacity-30"
                                                                                >
                                                                                    <ChevronLeftIcon className="w-3 h-3" />
                                                                                </button>
                                                                                <span className="text-[10px] font-bold text-fg-muted min-w-[20px] text-center">
                                                                                    v{(shot.selectedVersionIndex ?? (shot.imageVersions!.length - 1)) + 1}
                                                                                </span>
                                                                                <button
                                                                                    onClick={() => setShotPrompts(prev => prev.map(s => {
                                                                                        if (s.shot !== shot.shot) return s;
                                                                                        const versions = s.imageVersions || [];
                                                                                        const idx = s.selectedVersionIndex ?? versions.length - 1;
                                                                                        const newIdx = Math.min(versions.length - 1, idx + 1);
                                                                                        return { ...s, selectedVersionIndex: newIdx, imageUrl: versions[newIdx] };
                                                                                    }))}
                                                                                    disabled={(shot.selectedVersionIndex ?? (shot.imageVersions!.length - 1)) === shot.imageVersions!.length - 1}
                                                                                    className="p-1 hover:text-fg text-fg-muted disabled:opacity-30"
                                                                                >
                                                                                    <ChevronRightIcon className="w-3 h-3" />
                                                                                </button>
                                                                            </div>
                                                                        )}
                                                                        {shot.generatedBy && (
                                                                            <div className="bg-black/60 backdrop-blur-md text-[10px] text-white px-2 py-1 rounded-md border border-fg/10">
                                                                                {shot.generatedBy}
                                                                            </div>
                                                                        )}
                                                                    </div>
                                                                    {shot.sketchUrl && (
                                                                        <div className="absolute top-3 right-3 bg-accent-fill/80 backdrop-blur-md text-accent text-[10px] font-bold px-2 py-1 rounded border border-accent/30 flex items-center gap-1">
                                                                            <BrushIcon className="w-3 h-3" /> SKETCH REF
                                                                        </div>
                                                                    )}
                                                                    {shot.openPoseReferenceUrl && (
                                                                        <div className="absolute top-12 right-3 bg-success-fill/80 backdrop-blur-md text-success text-[10px] font-bold px-2 py-1 rounded border border-success/30">
                                                                            POSE MAP
                                                                        </div>
                                                                    )}
                                                                    {shot.endFrameUrl && (
                                                                        <button
                                                                            onClick={() => setFullResView({ url: shot.endFrameUrl!, title: `Shot ${formatShotLabel(shot)} End Frame` })}
                                                                            className="absolute bottom-3 right-3 flex items-center gap-2 rounded-md border border-fg/10 bg-black/60 px-2 py-1 text-[10px] text-white"
                                                                        >
                                                                            <img src={shot.endFrameUrl} className="h-8 w-12 rounded object-cover" alt={`Shot ${formatShotLabel(shot)} end frame`} />
                                                                            <span className="uppercase tracking-[0.18em]">End Frame</span>
                                                                        </button>
                                                                    )}

                                                                    {shot.aiFeedback && (
                                                                        <div className="absolute bottom-0 left-0 right-0 bg-warn-fill/90 text-warn text-xs p-2 border-t border-warn/50">
                                                                            <span className="font-bold mr-1">💡 Suggestion:</span> {shot.aiFeedback}
                                                                        </div>
                                                                    )}
                                                                    {isAnglePanelOpen && !shot.isGenerating && (
                                                                        <div className="absolute inset-x-3 bottom-3 z-30 bg-panel/95 border border-line rounded-lg p-3 shadow-xl backdrop-blur">
                                                                            <div className="flex items-center justify-between mb-2">
                                                                                <span className="text-[10px] uppercase tracking-widest text-fg-muted">Angle Edit (FAL)</span>
                                                                                <div className="flex items-center gap-2">
                                                                                    <button
                                                                                        onClick={() => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? { ...s, cameraYaw: 0, cameraPitch: 0 } : s))}
                                                                                        className="text-[10px] text-fg-muted hover:text-fg"
                                                                                    >
                                                                                        Reset
                                                                                    </button>
                                                                                    <button
                                                                                        onClick={() => setActiveAngleShotId(null)}
                                                                                        className="text-[10px] text-fg-muted hover:text-fg"
                                                                                    >
                                                                                        Close
                                                                                    </button>
                                                                                </div>
                                                                            </div>
                                                                            <div className="flex flex-wrap gap-2 mb-2">
                                                                                {STORYBOARD_ANGLE_PRESETS.map(preset => (
                                                                                    <button
                                                                                        key={preset.id}
                                                                                        type="button"
                                                                                        onClick={() => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? { ...s, cameraYaw: preset.yaw, cameraPitch: preset.pitch } : s))}
                                                                                        className="px-2 py-1 rounded bg-card text-[10px] text-fg hover:bg-raised"
                                                                                    >
                                                                                        {preset.label}
                                                                                    </button>
                                                                                ))}
                                                                            </div>
                                                                            <CameraAngleControl
                                                                                yaw={shot.cameraYaw}
                                                                                pitch={shot.cameraPitch}
                                                                                onChange={(next) => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? { ...s, ...next } : s))}
                                                                            />
                                                                            <div className="text-[10px] text-fg-subtle">
                                                                                {formatCameraAngleHintFromAngles(shot.cameraYaw ?? 0, shot.cameraPitch ?? 0)}
                                                                            </div>
                                                                            <label className="mt-2 flex items-center gap-2 text-[10px] text-fg-muted">
                                                                                <input
                                                                                    type="checkbox"
                                                                                    checked={angleKeepEverything}
                                                                                    onChange={(e) => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? { ...s, angleKeepEverything: e.target.checked } : s))}
                                                                                    className="h-3 w-3 rounded border-line-strong bg-card"
                                                                                />
                                                                                Angle only, keep everything
                                                                            </label>
                                                                            <button
                                                                                onClick={() => handleRegenerateShotAngle(shot.shot)}
                                                                                disabled={!shot.imageUrl || shot.isAngleGenerating}
                                                                                className="mt-2 w-full bg-action hover:brightness-110 disabled:bg-raised text-white font-bold py-2 rounded-lg text-xs"
                                                                            >
                                                                                {shot.isAngleGenerating ? 'Adjusting Angle...' : 'Regenerate with Angle (FAL)'}
                                                                            </button>
                                                                            <div className="text-[10px] text-fg-subtle mt-2">
                                                                                Requires a FAL API key and a base frame.
                                                                            </div>
                                                                        </div>
                                                                    )}
                                                                </>
                                                            )}
                                                        </div>

                                                        <div className="p-4 flex-grow flex flex-col">
                                                            <div className="flex justify-between items-start mb-2">
                                                                <h4 className="font-bold text-fg text-sm line-clamp-1">Action Description</h4>
                                                                <button
                                                                    onClick={() => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? { ...s, isEditing: !s.isEditing } : s))}
                                                                    className={`p-1 rounded hover:bg-raised ${shot.isEditing ? 'text-accent' : 'text-fg-subtle'}`}
                                                                >
                                                                    <EditIcon className="w-4 h-4" />
                                                                </button>
                                                            </div>
                                                            <div className="mb-3">
                                                                <label className="text-[10px] uppercase tracking-wider text-fg-subtle">Director Persona</label>
                                                                <select
                                                                    value={shot.directorPersonaOverride || ''}
                                                                    onChange={(e) => {
                                                                        const value = e.target.value || undefined;
                                                                        setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? { ...s, directorPersonaOverride: value } : s));
                                                                    }}
                                                                    className="mt-1 w-full bg-panel text-fg text-xs p-2 rounded border border-line focus:border-accent"
                                                                >
                                                                    <option value="">Project Default ({directorPersonaMeta.label})</option>
                                                                    {directorPersonas.map((persona) => (
                                                                        <option key={persona.id} value={persona.id}>{persona.label}</option>
                                                                    ))}
                                                                </select>
                                                            </div>

                                                            {shot.isEditing ? (
                                                                <div className="space-y-2 animate-fadeIn">
                                                                    <textarea
                                                                        value={shot.description}
                                                                        onChange={e => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? { ...s, description: e.target.value } : s))}
                                                                        className="w-full bg-panel text-fg text-xs p-2 rounded border border-line-strong focus:border-accent"
                                                                        rows={2}
                                                                    />
                                                                    <textarea
                                                                        value={shot.prompt}
                                                                        onChange={e => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? {
                                                                            ...s,
                                                                            prompt: e.target.value,
                                                                            continuityRefinedPrompt: undefined,
                                                                            continuityRefinementSummary: undefined,
                                                                            continuityRefinementPasses: undefined,
                                                                            continuityReview: undefined,
                                                                        } : s))}
                                                                        className="w-full bg-panel text-accent text-xs p-2 rounded border border-line-strong focus:border-accent font-mono"
                                                                        rows={3}
                                                                        placeholder="Image Prompt..."
                                                                    />
                                                                    <div>
                                                                        <label className="text-[10px] uppercase tracking-wide text-fg-subtle">Key Message (planning note, not rendered)</label>
                                                                        <textarea
                                                                            value={shot.keyMessage || ''}
                                                                            onChange={e => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? { ...s, keyMessage: e.target.value } : s))}
                                                                            placeholder="What this scene is meant to convey..."
                                                                            rows={1}
                                                                            className="w-full bg-panel text-fg text-xs p-2 rounded border border-line-strong focus:border-accent"
                                                                        />
                                                                    </div>
                                                                    <div>
                                                                        <label className="text-[10px] uppercase tracking-wide text-fg-subtle">Leave out (things this picture must not show)</label>
                                                                        <input
                                                                            value={shot.leaveOut || ''}
                                                                            onChange={e => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? { ...s, leaveOut: e.target.value } : s))}
                                                                            placeholder="e.g. text, a logo, a second person"
                                                                            aria-label="Leave out of the picture"
                                                                            title="Added to the end of the picture's prompt as 'Do not include: ...'"
                                                                            className="w-full bg-panel text-fg text-xs p-2 rounded border border-line-strong focus:border-accent"
                                                                        />
                                                                    </div>
                                                                    {cardTextOf(shot) && (
                                                                        <label className="flex items-center gap-2 text-xs text-fg-muted" title="The image shows only the background. The words are drawn by the app as a text clip held for the whole shot, so nothing extra is ever added.">
                                                                            <input
                                                                                type="checkbox"
                                                                                checked={usesAppTextCard(shot)}
                                                                                onChange={e => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? { ...s, textCardMode: e.target.checked ? 'app' : 'model', imageUrl: s.imageUrl } : s))}
                                                                            />
                                                                            Draw the card's words in the app ("{cardTextOf(shot)?.text}")
                                                                        </label>
                                                                    )}
                                                                    <div className="grid grid-cols-1 gap-2">
                                                                        <div>
                                                                            <label className="text-[10px] uppercase tracking-wide text-fg-subtle">Music cue (planned, used by Build soundtrack on the Filming page)</label>
                                                                            <MusicCueField
                                                                                value={shot.musicCue || ''}
                                                                                onChange={(next) => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? { ...s, musicCue: next } : s))}
                                                                            />
                                                                        </div>
                                                                        <div>
                                                                            <label className="text-[10px] uppercase tracking-wide text-fg-subtle">Sound effects and ambience (planned)</label>
                                                                            <textarea
                                                                                value={shot.sfxCue || ''}
                                                                                onChange={e => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? { ...s, sfxCue: e.target.value } : s))}
                                                                                placeholder="e.g. Light wind throughout, distant birdsong"
                                                                                rows={1}
                                                                                className="w-full bg-panel text-fg text-xs p-2 rounded border border-line-strong focus:border-accent"
                                                                            />
                                                                        </div>
                                                                        <div>
                                                                            <label className="text-[10px] uppercase tracking-wide text-fg-subtle">Transition into the next shot (planned)</label>
                                                                            <input
                                                                                value={shot.plannedTransition || ''}
                                                                                onChange={e => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? { ...s, plannedTransition: e.target.value } : s))}
                                                                                placeholder="e.g. cross fade, 1 s"
                                                                                className="w-full bg-panel text-fg text-xs p-2 rounded border border-line-strong focus:border-accent"
                                                                            />
                                                                        </div>
                                                                    </div>
                                                                    {(() => { const preview = previewStoryboardText(shot); return <PromptPreview modelId={referenceImageModel} modelLabel={referenceModelName(referenceImageModel)} prompt={preview.prompt} kind="image" final={{ later: preview.later }} />; })()}
                                                                    <div className="grid grid-cols-2 gap-2">
                                                                        <div>
                                                                            <label className="text-[10px] uppercase tracking-wide text-fg-subtle flex items-center gap-1">
                                                                                <CameraIcon className="w-3 h-3 text-fg-subtle" />
                                                                                Camera
                                                                            </label>
                                                                            <select
                                                                                value={shot.cameraPresetId || cameraPresetId}
                                                                                onChange={(e) => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? { ...s, cameraPresetId: e.target.value } : s))}
                                                                                className="w-full bg-panel text-fg text-xs p-2 rounded border border-line-strong focus:border-accent"
                                                                            >
                                                                                {CAMERA_PRESETS.map(preset => (
                                                                                    <option key={preset.id} value={preset.id}>{preset.label}</option>
                                                                                ))}
                                                                            </select>
                                                                        </div>
                                                                        <div>
                                                                            <label className="text-[10px] uppercase tracking-wide text-fg-subtle flex items-center gap-1">
                                                                                <ApertureIcon className="w-3 h-3 text-fg-subtle" />
                                                                                Lens
                                                                            </label>
                                                                            <select
                                                                                value={shot.lensPresetId || lensPresetId}
                                                                                onChange={(e) => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? { ...s, lensPresetId: e.target.value } : s))}
                                                                                className="w-full bg-panel text-fg text-xs p-2 rounded border border-line-strong focus:border-accent"
                                                                            >
                                                                                {LENS_PRESETS.map(preset => (
                                                                                    <option key={preset.id} value={preset.id}>{preset.label}</option>
                                                                                ))}
                                                                            </select>
                                                                        </div>
                                                                    </div>
                                                                    <div className="pt-2 border-t border-line/60 space-y-2">
                                                                        <div className="flex items-center justify-between">
                                                                            <span className="text-[10px] uppercase tracking-wide text-fg-subtle">Angle Edit (FAL)</span>
                                                                            <button
                                                                                onClick={() => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? { ...s, cameraYaw: 0, cameraPitch: 0 } : s))}
                                                                                className="text-[10px] text-fg-muted hover:text-fg"
                                                                            >
                                                                                Reset
                                                                            </button>
                                                                        </div>
                                                                        <div className="flex flex-wrap gap-2">
                                                                            {STORYBOARD_ANGLE_PRESETS.map(preset => (
                                                                                <button
                                                                                    key={preset.id}
                                                                                    type="button"
                                                                                    onClick={() => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? { ...s, cameraYaw: preset.yaw, cameraPitch: preset.pitch } : s))}
                                                                                    className="px-2 py-1 rounded bg-card text-[10px] text-fg hover:bg-raised"
                                                                                >
                                                                                    {preset.label}
                                                                                </button>
                                                                            ))}
                                                                        </div>
                                                                        <CameraAngleControl
                                                                            yaw={shot.cameraYaw}
                                                                            pitch={shot.cameraPitch}
                                                                            onChange={(next) => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? { ...s, ...next } : s))}
                                                                        />
                                                                        <div className="text-[10px] text-fg-subtle">
                                                                            {formatCameraAngleHintFromAngles(shot.cameraYaw ?? 0, shot.cameraPitch ?? 0)}
                                                                        </div>
                                                                        <label className="flex items-center gap-2 text-[10px] text-fg-muted">
                                                                            <input
                                                                                type="checkbox"
                                                                                checked={angleKeepEverything}
                                                                                onChange={(e) => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? { ...s, angleKeepEverything: e.target.checked } : s))}
                                                                                className="h-3 w-3 rounded border-line-strong bg-card"
                                                                            />
                                                                            Angle only, keep everything
                                                                        </label>
                                                                        <button
                                                                            onClick={() => handleRegenerateShotAngle(shot.shot)}
                                                                            disabled={!shot.imageUrl || shot.isAngleGenerating}
                                                                            className="w-full bg-action hover:brightness-110 disabled:bg-raised text-white font-bold py-2 rounded-lg text-xs"
                                                                        >
                                                                            {shot.isAngleGenerating ? 'Adjusting Angle...' : 'Regenerate with Angle (FAL)'}
                                                                        </button>
                                                                        <div className="text-[10px] text-fg-subtle">
                                                                            Requires a FAL API key and a base frame.
                                                                        </div>
                                                                    </div>
                                                                    <div className="pt-2 border-t border-line/60">
                                                                        <div className="flex items-center justify-between mb-2">
                                                                            <span className="text-[10px] uppercase tracking-wide text-fg-subtle">Continuity Context</span>
                                                                            <span className="text-[10px] text-fg-subtle">
                                                                                {shot.usePreviousShotContext === true ? 'Forced On' : shot.usePreviousShotContext === false ? 'Forced Off' : 'Auto'}
                                                                            </span>
                                                                        </div>
                                                                        <div className="flex gap-2">
                                                                            <button
                                                                                onClick={() => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? {
                                                                                    ...s,
                                                                                    usePreviousShotContext: undefined,
                                                                                    previousShotContextReason: undefined
                                                                                } : s))}
                                                                                className={`px-2 py-1 rounded text-[10px] font-bold ${shot.usePreviousShotContext === undefined ? 'bg-action text-white' : 'bg-raised text-fg hover:bg-raised-2'}`}
                                                                            >
                                                                                Auto
                                                                            </button>
                                                                            <button
                                                                                onClick={() => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? {
                                                                                    ...s,
                                                                                    usePreviousShotContext: true,
                                                                                    previousShotContextReason: 'Forced on by user'
                                                                                } : s))}
                                                                                className={`px-2 py-1 rounded text-[10px] font-bold ${shot.usePreviousShotContext === true ? 'bg-success-fill text-white' : 'bg-raised text-fg hover:bg-raised-2'}`}
                                                                            >
                                                                                Force On
                                                                            </button>
                                                                            <button
                                                                                onClick={() => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? {
                                                                                    ...s,
                                                                                    usePreviousShotContext: false,
                                                                                    previousShotContextReason: 'Forced off by user'
                                                                                } : s))}
                                                                                className={`px-2 py-1 rounded text-[10px] font-bold ${shot.usePreviousShotContext === false ? 'bg-raised-2 text-fg' : 'bg-raised text-fg hover:bg-raised-2'}`}
                                                                            >
                                                                                Force Off
                                                                            </button>
                                                                        </div>
                                                                        {continuitySuggestion && (
                                                                            <div className="mt-2 flex items-center justify-between gap-2 text-[10px] text-fg-muted">
                                                                                <span>
                                                                                    Smart Assist: {continuitySuggestion.shouldUse ? 'Suggest On' : 'Suggest Off'} — {continuitySuggestion.reason}
                                                                                </span>
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={() => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? {
                                                                                        ...s,
                                                                                        usePreviousShotContext: continuitySuggestion.shouldUse,
                                                                                        previousShotContextReason: continuitySuggestion.reason,
                                                                                    } : s))}
                                                                                    disabled={!continuitySuggestion.canApply || shot.usePreviousShotContext === continuitySuggestion.shouldUse}
                                                                                    className="text-[10px] text-accent hover:text-accent font-semibold disabled:text-fg-subtle"
                                                                                >
                                                                                    Apply
                                                                                </button>
                                                                            </div>
                                                                        )}
                                                                    </div>
                                                                    <div className="pt-2 border-t border-line/60 space-y-2">
                                                                        <div className="flex items-center justify-between">
                                                                            <span className="text-[10px] uppercase tracking-wide text-fg-subtle">Voiceover (ElevenLabs)</span>
                                                                            {shot.voiceoverUrl && (
                                                                                <button
                                                                                    onClick={() => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? { ...s, voiceoverUrl: undefined } : s))}
                                                                                    className="text-[10px] text-danger hover:text-danger font-semibold"
                                                                                >
                                                                                    Clear
                                                                                </button>
                                                                            )}
                                                                        </div>
                                                                        <textarea
                                                                            value={shot.voiceoverText || ''}
                                                                            onChange={(e) => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? { ...s, voiceoverText: e.target.value } : s))}
                                                                            placeholder="Voiceover text for this shot..."
                                                                            rows={3}
                                                                            className="w-full bg-panel text-fg text-xs p-2 rounded border border-line-strong focus:border-accent"
                                                                        />
                                                                        <div className="grid grid-cols-2 gap-2">
                                                                            <div>
                                                                                <label className="text-[10px] uppercase tracking-wide text-fg-subtle">Voice Character</label>
                                                                                <select
                                                                                    value={shot.voiceCharacterId || 'auto'}
                                                                                    onChange={(e) => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? {
                                                                                        ...s,
                                                                                        voiceCharacterId: e.target.value === 'auto' ? undefined : e.target.value
                                                                                    } : s))}
                                                                                    className="w-full bg-panel text-fg text-xs p-2 rounded border border-line-strong focus:border-accent"
                                                                                >
                                                                                    <option value="auto">Auto (match shot)</option>
                                                                                    {references.filter(r => r.type === 'character').map(ref => (
                                                                                        <option key={ref.id} value={ref.id}>{ref.name}</option>
                                                                                    ))}
                                                                                </select>
                                                                            </div>
                                                                            <label className="flex items-center gap-2 text-[10px] uppercase tracking-wide text-fg-subtle">
                                                                                <input
                                                                                    type="checkbox"
                                                                                    checked={shot.voiceChangerEnabled ?? true}
                                                                                    onChange={(e) => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? { ...s, voiceChangerEnabled: e.target.checked } : s))}
                                                                                />
                                                                                Use the character's voice for the generated voiceover
                                                                            </label>
                                                                        </div>
                                                                        <div className="grid grid-cols-2 gap-2">
                                                                            <div>
                                                                                <label className="text-[10px] uppercase tracking-wide text-fg-subtle">Speaker Type</label>
                                                                                <select
                                                                                    value={shot.speakerType || ''}
                                                                                    onChange={(e) => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? {
                                                                                        ...s,
                                                                                        speakerType: e.target.value === '' ? undefined : e.target.value as typeof s.speakerType,
                                                                                    } : s))}
                                                                                    className="w-full bg-panel text-fg text-xs p-2 rounded border border-line-strong focus:border-accent"
                                                                                >
                                                                                    <option value="">Unset</option>
                                                                                    <option value="narrator">Narrator</option>
                                                                                    <option value="character">Character</option>
                                                                                </select>
                                                                            </div>
                                                                            <ShotLookPanel shot={shot} onChange={(patch) => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? { ...s, ...patch } : s))} />
                                                                            <div className="col-span-2">
                                                                                <label className="text-[10px] uppercase tracking-wide text-fg-subtle">Sound policy (this shot)</label>
                                                                                <PolicySelect
                                                                                    value={shot.audioPolicy ?? 'auto'}
                                                                                    label={`Sound policy for shot ${shot.shot}`}
                                                                                    automationId={`shot.${shot.shot}.audioPolicy`}
                                                                                    inheritLabel="Like the scene or film"
                                                                                    onChange={(value) => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? { ...s, audioPolicy: value === 'auto' ? undefined : value } : s))}
                                                                                />
                                                                            </div>
                                                                            <div className="col-span-2">
                                                                                <label className="text-[10px] uppercase tracking-wide text-fg-subtle">Music and sound effects (this shot)</label>
                                                                                <MusicSourceSelect
                                                                                    value={shot.musicSource ?? 'auto'}
                                                                                    label={`Music for shot ${shot.shot}`}
                                                                                    automationId={`shot.${shot.shot}.musicSource`}
                                                                                    inheritLabel="Like the scene or film"
                                                                                    onChange={(value) => { void confirmMusicSource(value, [shot]).then((ok) => { if (ok) setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? { ...s, musicSource: value === 'auto' ? undefined : value } : s)); }); }}
                                                                                />
                                                                            </div>
                                                                            {shot.speakerType === 'character' && (
                                                                                <div className="col-span-2">
                                                                                    <label className="text-[10px] uppercase tracking-wide text-fg-subtle">Dialogue voice (this shot)</label>
                                                                                    <select
                                                                                        aria-label={`Dialogue voice for shot ${shot.shot}`}
                                                                                        title={DIALOGUE_VOICE_HINTS[resolveDialogueVoice(shot.dialogueVoice, storyBible.dialogueVoice)]}
                                                                                        value={shot.dialogueVoice || ''}
                                                                                        onChange={(e) => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? { ...s, dialogueVoice: e.target.value === '' ? undefined : e.target.value as typeof s.dialogueVoice } : s))}
                                                                                        className="w-full bg-panel text-fg text-xs p-2 rounded border border-line-strong focus:border-accent"
                                                                                    >
                                                                                        <option value="">Like the film ({DIALOGUE_VOICE_LABELS[resolveDialogueVoice(undefined, storyBible.dialogueVoice)]})</option>
                                                                                        {DIALOGUE_VOICES.map((choice) => <option key={choice} value={choice}>{DIALOGUE_VOICE_LABELS[choice]}</option>)}
                                                                                    </select>
                                                                                </div>
                                                                            )}
                                                                            <div className="col-span-2">
                                                                                <label className="text-[10px] uppercase tracking-wide text-fg-subtle">Film look</label>
                                                                                <select
                                                                                    aria-label={`Film look for shot ${shot.shot}`}
                                                                                    value={shot.filmLookOverride?.mode || ''}
                                                                                    onChange={(e) => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? {
                                                                                        ...s,
                                                                                        filmLookOverride: e.target.value === '' ? undefined : normalizeFilmLookOverride({
                                                                                            mode: e.target.value,
                                                                                            intensity: s.filmLookOverride?.intensity ?? projectFilmLookStrength(storyBible.filmLook),
                                                                                            reason: s.filmLookOverride?.reason,
                                                                                        }),
                                                                                    } : s))}
                                                                                    className="w-full bg-panel text-fg text-xs p-2 rounded border border-line-strong focus:border-accent"
                                                                                >
                                                                                    <option value="">Project film look{isFilmLookEmpty(storyBible.filmLook) ? ' (none set)' : ''}</option>
                                                                                    <option value="off">Off for this shot</option>
                                                                                    <option value="strength" disabled={isFilmLookEmpty(storyBible.filmLook)}>Other strength</option>
                                                                                </select>
                                                                                {shot.filmLookOverride?.mode === 'strength' && (
                                                                                    <label className="flex items-center gap-2 mt-1 text-[11px] text-fg-subtle">
                                                                                        Strength {shot.filmLookOverride.intensity}
                                                                                        <input
                                                                                            type="range"
                                                                                            min={1}
                                                                                            max={100}
                                                                                            aria-label={`Film look strength for shot ${shot.shot}`}
                                                                                            value={shot.filmLookOverride.intensity ?? 50}
                                                                                            onChange={(e) => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? { ...s, filmLookOverride: normalizeFilmLookOverride({ ...s.filmLookOverride, mode: 'strength', intensity: Number(e.target.value) }) } : s))}
                                                                                            className="flex-1"
                                                                                        />
                                                                                    </label>
                                                                                )}
                                                                                {shot.filmLookOverride && (
                                                                                    <input
                                                                                        type="text"
                                                                                        maxLength={160}
                                                                                        aria-label={`Why shot ${shot.shot} differs in film look`}
                                                                                        placeholder="Why? (for example: flashback, no look)"
                                                                                        value={shot.filmLookOverride.reason || ''}
                                                                                        onChange={(e) => setShotPrompts(prev => prev.map(s => s.shot === shot.shot && s.filmLookOverride ? { ...s, filmLookOverride: { ...s.filmLookOverride, reason: e.target.value.slice(0, 160) } } : s))}
                                                                                        className="w-full mt-1 bg-panel text-fg text-xs p-2 rounded border border-line-strong focus:border-accent"
                                                                                    />
                                                                                )}
                                                                                {shot.filmLookOverride && <p className="text-[10px] text-fg-subtle mt-1">{describeFilmLookOverride(shot.filmLookOverride)}</p>}
                                                                            </div>
<div className="col-span-2">
                                                                                <label className="text-[10px] uppercase tracking-wide text-fg-subtle">Voice Source</label>
                                                                                <select
                                                                                    aria-label={`Voice source for shot ${shot.shot}`}
                                                                                    value={shot.voiceSource || ''}
                                                                                    onChange={(e) => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? {
                                                                                        ...s,
                                                                                        voiceSource: e.target.value === '' ? undefined : e.target.value as VoiceSource,
                                                                                    } : s))}
                                                                                    className="w-full bg-panel text-fg text-xs p-2 rounded border border-line-strong focus:border-accent"
                                                                                >
                                                                                    <option value="">Project setting ({VOICE_SOURCE_LABELS[resolveVoiceSource(undefined, storyBible.voiceSource)]})</option>
                                                                                    {VOICE_SOURCES.map((source) => <option key={source} value={source}>{VOICE_SOURCE_LABELS[source]}</option>)}
                                                                                </select>
                                                                                {shot.videoUrl && projectPath && (
                                                                                    <>
                                                                                    <button
                                                                                        type="button"
                                                                                        className="app-button app-secondary text-xs mt-1"
                                                                                        title={shot.audioRemoved ? 'The sound is already removed. The original is kept next to the clip as .with-audio.' : 'Remove the sound from this clip file (the picture is not re-encoded; the original is kept as .with-audio)'}
                                                                                        disabled={Boolean(shot.audioRemoved)}
                                                                                        onClick={async () => {
                                                                                            const result = await stripClipAudio(projectPath, shot.videoUrl);
                                                                                            if (result.ok) {
                                                                                                setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? { ...s, audioRemoved: true, qa: clearAudioFlags(s.qa) } : s));
                                                                                                notify(`Shot ${shot.shot}: sound removed. Reload the clip if it still plays with sound.`, { tone: 'success' });
                                                                                            } else notify(`Shot ${shot.shot}: ${result.error}`, { tone: 'warning' });
                                                                                        }}
                                                                                    >
                                                                                        {shot.audioRemoved ? 'Sound removed' : 'Remove sound from this clip'}
                                                                                    </button>
                                                                                        <button
                                                                                            type="button"
                                                                                            className="app-button app-secondary text-xs mt-1 ml-2"
                                                                                            title="Make a steadier copy of this clip (it removes small camera shake). The original stays as it is; the steadier copy becomes a new version of the clip."
                                                                                            onClick={async () => {
                                                                                                notify(`Shot ${shot.shot}: steadying the clip...`, { tone: 'info' });
                                                                                                const result = await stabilizeClip(projectPath, shot.videoUrl);
                                                                                                if (result.ok) {
                                                                                                    setShotPrompts(prev => prev.map(s => {
                                                                                                        if (s.shot !== shot.shot) return s;
                                                                                                        const versions = Array.from(new Set([...(s.videoVersions || (s.videoUrl ? [s.videoUrl] : [])), result.fileUrl as string]));
                                                                                                        return { ...s, videoUrl: result.fileUrl as string, videoVersions: versions, selectedVideoIndex: versions.length - 1 };
                                                                                                    }));
                                                                                                    notify(`Shot ${shot.shot}: a steadier copy was made and is now the shown version.`, { tone: 'success' });
                                                                                                } else notify(`Shot ${shot.shot}: ${result.error}`, { tone: 'warning' });
                                                                                            }}
                                                                                        >
                                                                                            Stabilize this clip
                                                                                        </button>
                                                                                    </>
                                                                                )}
                                                                            </div>
                                                                            <div>
                                                                                <label className="text-[10px] uppercase tracking-wide text-fg-subtle">Voiceover Duration (s)</label>
                                                                                <input
                                                                                    type="number"
                                                                                    min={0}
                                                                                    step={0.1}
                                                                                    value={shot.voiceoverDurationSeconds ?? ''}
                                                                                    onChange={(e) => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? {
                                                                                        ...s,
                                                                                        voiceoverDurationSeconds: e.target.value === '' ? undefined : Math.max(0, Number(e.target.value)),
                                                                                    } : s))}
                                                                                    placeholder="Planned length"
                                                                                    className="w-full bg-panel text-fg text-xs p-2 rounded border border-line-strong focus:border-accent"
                                                                                />
                                                                            </div>
                                                                        </div>
                                                                        {hasVoiceConflict && (
                                                                            <p className="text-[10px] text-warn">Multiple cast matches: {voiceMatches.map(match => match.name).join(', ')}. Select a voice.</p>
                                                                        )}
                                                                        {hasVoiceOverrideMismatch && (
                                                                            <p className="text-[10px] text-warn">Selected voice is not in this shot’s cast.</p>
                                                                        )}
                                                                        {!hubVoiceEndpoint && !shot.voiceCharacterId && voiceMatches.length === 0 && (shot.voiceChangerEnabled ?? true) && (
                                                                            <p className="text-[10px] text-fg-subtle">No cast match — using default ElevenLabs voice.</p>
                                                                        )}
                                                                        {canGenerateStoryboard && endpointOptions('audio').length > 0 && (
                                                                            <select
                                                                                aria-label="Voice for shot voiceovers"
                                                                                className="w-full bg-panel text-fg text-xs p-2 rounded border border-line-strong focus:border-accent"
                                                                                value={hubVoiceEndpoint}
                                                                                onChange={(e) => { saveHubVoiceEndpoint(e.target.value); setHubVoiceEndpoint(e.target.value); }}
                                                                            >
                                                                                <option value="">Voice: ElevenLabs</option>
                                                                                {endpointOptions('audio').map((option) => <option key={option.id} value={option.id}>Voice: {option.label}</option>)}
                                                                            </select>
                                                                        )}
                                                                        {canGenerateStoryboard && (
                                                                            <button
                                                                                onClick={() => handleGenerateShotVoiceover(shot.shot)}
                                                                                disabled={!shot.voiceoverText?.trim() || shot.voiceoverIsGenerating}
                                                                                className="w-full bg-action hover:brightness-110 disabled:bg-raised text-white font-bold py-2 rounded-lg text-xs"
                                                                            >
                                                                                {shot.voiceoverIsGenerating ? 'Generating Voice...' : 'Generate Voiceover'}
                                                                            </button>
                                                                        )}
                                                                        {shot.voiceoverUrl && (
                                                                            <audio controls src={shot.voiceoverUrl} className="w-full" />
                                                                        )}
                                                                    </div>
                                                                    <div className="pt-2 border-t border-line/60">
                                                                        <div className="flex items-center justify-between mb-2">
                                                                            <span className="text-[10px] uppercase tracking-wide text-fg-subtle">Context References</span>
                                                                            <div className="flex items-center gap-3">
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={async () => {
                                                                                        try {
                                                                                            const result = await handleSuggestGeminiContextForShot(shot.shot);
                                                                                            setError(null);
                                                                                            if (result.addedCount > 0) {
                                                                                                pushUiStatus(`Shot ${formatShotLabel(shot)}: added ${result.addedCount} Gemini context reference(s).`);
                                                                                            } else {
                                                                                                pushUiStatus(`Shot ${formatShotLabel(shot)}: Gemini Context refreshed existing anchors.`);
                                                                                            }
                                                                                        } catch (contextError) {
                                                                                            const message = contextError instanceof Error ? contextError.message : 'Gemini Context failed.';
                                                                                            setError(message);
                                                                                        }
                                                                                    }}
                                                                                    disabled={geminiContextShotId === shot.shot || !isGeminiEmbedding2Configured()}
                                                                                    className="text-[10px] text-accent hover:text-accent font-semibold disabled:text-fg-subtle"
                                                                                >
                                                                                    {geminiContextShotId === shot.shot ? 'Matching...' : 'Gemini Context'}
                                                                                </button>
                                                                                <button
                                                                                    onClick={() => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? {
                                                                                        ...s,
                                                                                        contextReferences: [
                                                                                            ...(s.contextReferences || []),
                                                                                            { id: `ctx-${Date.now()}`, name: '', purpose: '', tag: 'other', imageUrl: undefined }
                                                                                        ]
                                                                                    } : s))}
                                                                                    className="text-[10px] text-accent hover:text-accent font-semibold"
                                                                                >
                                                                                    + Add
                                                                                </button>
                                                                            </div>
                                                                        </div>
                                                                        {geminiContextNote && (
                                                                            <div className="mb-2 rounded-md border border-accent/20 bg-accent/10 px-2 py-1 text-[10px] text-accent">
                                                                                {geminiContextNote}
                                                                            </div>
                                                                        )}
                                                                        {continuityAutoRefineNote && (
                                                                            <div className="mb-2 rounded-md border border-accent/20 bg-accent/10 px-2 py-1 text-[10px] text-accent">
                                                                                {continuityAutoRefineNote}
                                                                            </div>
                                                                        )}
                                                                        <div className="mb-2 grid grid-cols-1 gap-2">
                                                                            <select
                                                                                value=""
                                                                                onChange={(e) => {
                                                                                    const id = e.target.value;
                                                                                    if (id) handleAddConceptReferenceToShot(shot.shot, id, 'auto');
                                                                                    e.currentTarget.value = '';
                                                                                }}
                                                                                className="w-full bg-panel text-fg text-[10px] p-1.5 rounded border border-line focus:border-accent"
                                                                            >
                                                                                <option value="">+ Character</option>
                                                                                {quickCharacterRefs.map(ref => (
                                                                                    <option key={ref.id} value={ref.id}>{ref.name}</option>
                                                                                ))}
                                                                            </select>
                                                                            <select
                                                                                value=""
                                                                                onChange={(e) => {
                                                                                    const id = e.target.value;
                                                                                    if (id) {
                                                                                        const ref = quickEnvironmentRefs.find(item => item.id === id);
                                                                                        handleAddConceptReferenceToShot(shot.shot, id, ref?.worldThumbnailUrl || ref?.worldPanoramaUrl ? 'world' : 'auto');
                                                                                    }
                                                                                    e.currentTarget.value = '';
                                                                                }}
                                                                                className="w-full bg-panel text-fg text-[10px] p-1.5 rounded border border-line focus:border-accent"
                                                                            >
                                                                                <option value="">+ Environment / World</option>
                                                                                {quickEnvironmentRefs.map(ref => (
                                                                                    <option key={ref.id} value={ref.id}>
                                                                                        {ref.name}{ref.worldId ? ' (World)' : ''}
                                                                                    </option>
                                                                                ))}
                                                                            </select>
                                                                            <select
                                                                                value=""
                                                                                onChange={(e) => {
                                                                                    const id = e.target.value;
                                                                                    if (id) handleAddConceptReferenceToShot(shot.shot, id, 'auto');
                                                                                    e.currentTarget.value = '';
                                                                                }}
                                                                                className="w-full bg-panel text-fg text-[10px] p-1.5 rounded border border-line focus:border-warn"
                                                                            >
                                                                                <option value="">+ Prop / Product</option>
                                                                                {quickObjectRefs.map(ref => (
                                                                                    <option key={ref.id} value={ref.id}>{ref.name}</option>
                                                                                ))}
                                                                            </select>
                                                                        </div>
                                                                        <div className="space-y-2">
                                                                            {contextReferences.map((ref, index) => {
                                                                                const refUploadId = `ctx-upload-${shot.shot}-${ref.id}`;
                                                                                return (
                                                                                    <div key={ref.id} className="flex gap-2 bg-panel/60 border border-line rounded-lg p-2">
                                                                                        <input
                                                                                            id={refUploadId}
                                                                                            type="file"
                                                                                            accept="image/*"
                                                                                            className="hidden"
                                                                                            onChange={(e) => {
                                                                                                const file = e.target.files?.[0];
                                                                                                if (!file) return;
                                                                                                const attachFile = async () => {
                                                                                                    const base64 = await fileToBase64(file);
                                                                                                    const dataUrl = `data:${file.type};base64,${base64}`;
                                                                                                    setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? {
                                                                                                        ...s,
                                                                                                        contextReferences: (s.contextReferences || []).map(ctx => ctx.id === ref.id ? { ...ctx, imageUrl: dataUrl } : ctx)
                                                                                                    } : s));
                                                                                                };
                                                                                                attachFile();
                                                                                                if (e.currentTarget) e.currentTarget.value = '';
                                                                                            }}
                                                                                        />
                                                                                        <div className="w-16 h-16 bg-card rounded-md overflow-hidden flex items-center justify-center text-fg-subtle text-[10px]">
                                                                                            {ref.imageUrl ? (
                                                                                                <img src={ref.imageUrl} className="w-full h-full object-cover" alt={ref.name || `Context ${index + 1}`} />
                                                                                            ) : (
                                                                                                <span>No Image</span>
                                                                                            )}
                                                                                        </div>
                                                                                        <div className="flex-1 space-y-1">
                                                                                            {ref.matchedBy === 'text' && (
                                                                                                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-warn/15 text-warn border border-warn/30" title="Nothing was listed on this shot for this slot, so it was attached because this name appears in the shot's text - double-check it's actually needed here.">
                                                                                                    Auto-matched by text
                                                                                                </span>
                                                                                            )}
                                                                                            <input
                                                                                                value={ref.name}
                                                                                                onChange={(e) => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? {
                                                                                                    ...s,
                                                                                                    contextReferences: (s.contextReferences || []).map(ctx => ctx.id === ref.id ? { ...ctx, name: e.target.value } : ctx)
                                                                                                } : s))}
                                                                                                placeholder="Name (e.g., Wardrobe)"
                                                                                                className="w-full bg-card text-fg text-xs p-1.5 rounded border border-line-strong focus:border-accent"
                                                                                            />
                                                                                            <input
                                                                                                value={ref.purpose}
                                                                                                onChange={(e) => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? {
                                                                                                    ...s,
                                                                                                    contextReferences: (s.contextReferences || []).map(ctx => ctx.id === ref.id ? { ...ctx, purpose: e.target.value } : ctx)
                                                                                                } : s))}
                                                                                                placeholder="Purpose (e.g., match lighting)"
                                                                                                className="w-full bg-card text-fg text-xs p-1.5 rounded border border-line-strong focus:border-accent"
                                                                                            />
                                                                                            <select
                                                                                                value={ref.tag || 'other'}
                                                                                                onChange={(e) => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? {
                                                                                                    ...s,
                                                                                                    contextReferences: (s.contextReferences || []).map(ctx => ctx.id === ref.id ? { ...ctx, tag: e.target.value as any } : ctx)
                                                                                                } : s))}
                                                                                                className="w-full bg-card text-fg text-xs p-1.5 rounded border border-line-strong focus:border-accent"
                                                                                            >
                                                                                                {CONTEXT_TAG_OPTIONS.map(option => (
                                                                                                    <option key={option.value} value={option.value}>{option.label}</option>
                                                                                                ))}
                                                                                            </select>
                                                                                            <div className="flex flex-wrap gap-2">
                                                                                                <button
                                                                                                    onClick={() => document.getElementById(refUploadId)?.click()}
                                                                                                    className="text-[10px] px-2 py-1 rounded bg-raised text-fg hover:bg-raised-2"
                                                                                                >
                                                                                                    Upload
                                                                                                </button>
                                                                                                {ref.imageUrl && (
                                                                                                    <button
                                                                                                        onClick={() => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? {
                                                                                                            ...s,
                                                                                                            contextReferences: (s.contextReferences || []).map(ctx => ctx.id === ref.id ? { ...ctx, imageUrl: undefined } : ctx)
                                                                                                        } : s))}
                                                                                                        className="text-[10px] px-2 py-1 rounded bg-raised text-fg hover:bg-raised-2"
                                                                                                    >
                                                                                                        Clear
                                                                                                    </button>
                                                                                                )}
                                                                                                <button
                                                                                                    onClick={() => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? {
                                                                                                        ...s,
                                                                                                        contextReferences: (s.contextReferences || []).filter(ctx => ctx.id !== ref.id)
                                                                                                    } : s))}
                                                                                                    className="text-[10px] px-2 py-1 rounded bg-danger-fill/60 text-danger hover:brightness-110"
                                                                                                >
                                                                                                    Remove
                                                                                                </button>
                                                                                            </div>
                                                                                        </div>
                                                                                    </div>
                                                                                );
                                                                            })}
                                                                        </div>
                                                                    </div>
                                                                    <div className="pt-2 border-t border-line/60 space-y-2">
                                                                        <div className="flex items-center justify-between">
                                                                            <span className="text-[10px] uppercase tracking-wide text-fg-subtle">OpenPose Composition</span>
                                                                            {shot.openPoseReferenceUrl && (
                                                                                <button
                                                                                    onClick={() => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? { ...s, openPoseReferenceUrl: undefined } : s))}
                                                                                    className="text-[10px] text-fg-muted hover:text-fg"
                                                                                >
                                                                                    Clear Pose
                                                                                </button>
                                                                            )}
                                                                        </div>
                                                                        <p className="text-[10px] text-fg-subtle">Lock character position with a pose map. Upload a frame or pick a preset.</p>
                                                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                                                            <div className="bg-panel/60 border border-line rounded-lg p-2 space-y-2">
                                                                                <div className="flex items-center justify-between">
                                                                                    <span className="text-[10px] uppercase tracking-wide text-fg-subtle">Pose Source</span>
                                                                                    <div className="flex items-center gap-2">
                                                                                        <input
                                                                                            id={poseSourceUploadId}
                                                                                            type="file"
                                                                                            accept="image/*"
                                                                                            className="hidden"
                                                                                            onChange={(e) => {
                                                                                                const file = e.target.files?.[0];
                                                                                                if (!file) return;
                                                                                                const url = URL.createObjectURL(file);
                                                                                                setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? {
                                                                                                    ...s,
                                                                                                    openPoseSourceUrl: url,
                                                                                                    openPoseReferenceUrl: undefined,
                                                                                                    openPoseIsGenerating: false
                                                                                                } : s));
                                                                                                if (e.currentTarget) e.currentTarget.value = '';
                                                                                            }}
                                                                                        />
                                                                                        <button
                                                                                            onClick={() => document.getElementById(poseSourceUploadId)?.click()}
                                                                                            className="text-[10px] text-accent hover:text-accent font-semibold"
                                                                                        >
                                                                                            {shot.openPoseSourceUrl ? 'Replace' : 'Upload'}
                                                                                        </button>
                                                                                        {shot.openPoseSourceUrl && (
                                                                                            <button
                                                                                                onClick={() => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? {
                                                                                                    ...s,
                                                                                                    openPoseSourceUrl: undefined
                                                                                                } : s))}
                                                                                                className="text-[10px] text-fg-muted hover:text-fg"
                                                                                            >
                                                                                                Clear
                                                                                            </button>
                                                                                        )}
                                                                                    </div>
                                                                                </div>
                                                                                {shot.openPoseSourceUrl ? (
                                                                                    <img src={shot.openPoseSourceUrl} className="w-full h-24 object-cover rounded border border-line" alt={`Shot ${shot.shot} pose source`} />
                                                                                ) : (
                                                                                    <div className="w-full h-24 rounded border border-dashed border-line flex items-center justify-center text-[10px] text-fg-subtle">
                                                                                        Upload a pose source image
                                                                                    </div>
                                                                                )}
                                                                                {canGenerateStoryboard && (
                                                                                    <button
                                                                                        onClick={() => handleGenerateOpenPose(shot.shot)}
                                                                                        disabled={!shot.openPoseSourceUrl || shot.openPoseIsGenerating}
                                                                                        className="w-full bg-action hover:brightness-110 disabled:bg-raised text-white text-[10px] font-bold py-1.5 rounded"
                                                                                    >
                                                                                        {shot.openPoseIsGenerating ? 'Generating OpenPose...' : 'Generate OpenPose'}
                                                                                    </button>
                                                                                )}
                                                                            </div>
                                                                            <div className="bg-panel/60 border border-line rounded-lg p-2 space-y-2">
                                                                                <div className="flex items-center justify-between">
                                                                                    <span className="text-[10px] uppercase tracking-wide text-fg-subtle">Pose Map (OpenPose)</span>
                                                                                    <div className="flex items-center gap-2">
                                                                                        <input
                                                                                            id={poseMapUploadId}
                                                                                            type="file"
                                                                                            accept="image/*"
                                                                                            className="hidden"
                                                                                            onChange={(e) => {
                                                                                                const file = e.target.files?.[0];
                                                                                                if (!file) return;
                                                                                                const url = URL.createObjectURL(file);
                                                                                                setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? {
                                                                                                    ...s,
                                                                                                    openPoseReferenceUrl: url,
                                                                                                    openPoseIsGenerating: false
                                                                                                } : s));
                                                                                                if (e.currentTarget) e.currentTarget.value = '';
                                                                                            }}
                                                                                        />
                                                                                        <button
                                                                                            onClick={() => document.getElementById(poseMapUploadId)?.click()}
                                                                                            className="text-[10px] text-accent hover:text-accent font-semibold"
                                                                                        >
                                                                                            {shot.openPoseReferenceUrl ? 'Replace' : 'Upload'}
                                                                                        </button>
                                                                                        {shot.openPoseReferenceUrl && (
                                                                                            <button
                                                                                                onClick={() => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? {
                                                                                                    ...s,
                                                                                                    openPoseReferenceUrl: undefined
                                                                                                } : s))}
                                                                                                className="text-[10px] text-fg-muted hover:text-fg"
                                                                                            >
                                                                                                Clear
                                                                                            </button>
                                                                                        )}
                                                                                    </div>
                                                                                </div>
                                                                                {shot.openPoseReferenceUrl ? (
                                                                                    <img src={shot.openPoseReferenceUrl} className="w-full h-24 object-cover rounded border border-line" alt={`Shot ${shot.shot} pose map`} />
                                                                                ) : (
                                                                                    <div className="w-full h-24 rounded border border-dashed border-line flex items-center justify-center text-[10px] text-fg-subtle">
                                                                                        Upload a pose map or pick a preset
                                                                                    </div>
                                                                                )}
                                                                                {shot.openPoseReferenceUrl && (
                                                                                    <button
                                                                                        onClick={() => setFullResView({ url: shot.openPoseReferenceUrl!, title: `Shot ${shot.shot} Pose Map` })}
                                                                                        className="text-[10px] text-fg-muted hover:text-fg"
                                                                                    >
                                                                                        View Full
                                                                                    </button>
                                                                                )}
                                                                            </div>
                                                                        </div>
                                                                        <div className="flex flex-wrap gap-2">
                                                                            {POSE_PRESETS.map(preset => (
                                                                                <button
                                                                                    key={preset.id}
                                                                                    onClick={() => {
                                                                                        const url = renderPosePreset(preset);
                                                                                        if (!url) return;
                                                                                        setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? {
                                                                                            ...s,
                                                                                            openPoseReferenceUrl: url,
                                                                                            openPoseIsGenerating: false
                                                                                        } : s));
                                                                                    }}
                                                                                    className="text-[10px] px-2 py-1 rounded bg-raised text-fg hover:bg-raised-2"
                                                                                >
                                                                                    {preset.label}
                                                                                </button>
                                                                            ))}
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            ) : (
                                                                <div className="space-y-2">
                                                                    <p className="text-fg-muted text-sm leading-snug line-clamp-3">{shot.description}</p>
                                                                    <div className="mt-auto pt-3 border-t border-line/50">
                                                                        <p className="text-fg-subtle text--[10px] uppercase tracking-wider font-bold mb-1">Prompt</p>
                                                                        <p className="text-accent text-xs font-mono line-clamp-2">{shot.prompt}</p>
                                                                    </div>
                                                                    <div className="text-[10px] text-fg-subtle uppercase tracking-wider font-bold">
                                                                        Camera: <span className="text-fg-muted font-semibold">{cameraLabel}</span> · Lens: <span className="text-fg-muted font-semibold">{lensLabel}</span>
                                                                    </div>
                                                                    {shot.usePreviousShotContext && (
                                                                        <div className="text-[10px] text-success uppercase tracking-wider font-bold" title={shot.previousShotContextReason || ''}>
                                                                            Continuity: Using previous shot
                                                                        </div>
                                                                    )}
                                                                    {geminiContextNote && (
                                                                        <div className="text-[10px] text-accent uppercase tracking-wider font-bold" title={geminiContextNote}>
                                                                            Context: Gemini matched refs
                                                                        </div>
                                                                    )}
                                                                    {shot.voiceoverUrl && (
                                                                        <div className="text-[10px] text-warn uppercase tracking-wider font-bold">
                                                                            Voice: {voiceCharacter?.name || 'ElevenLabs'}
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            )}

                                                            {(() => {
                                                                const alignedPreview = alignShotToConcept(shot, references);
                                                                const previewRefs = resolveShotReferenceImages(shot, alignedPreview, resolveOutfitSelectionsForShot(shot, alignedPreview).selections);
                                                                if (previewRefs.length === 0) return null;
                                                                return (
                                                                    <div className="mt-3 flex items-center gap-1.5 flex-wrap" title="Concept references sent with this shot, most important first">
                                                                        <span className="text-[10px] uppercase tracking-wider text-fg-subtle mr-0.5">Refs</span>
                                                                        {previewRefs.map((item, index) => (
                                                                            <img
                                                                                key={item.url}
                                                                                src={item.url}
                                                                                alt={item.label}
                                                                                title={`${index + 1}. ${item.label}`}
                                                                                className="w-8 h-8 rounded object-cover border border-line"
                                                                                loading="lazy"
                                                                            />
                                                                        ))}
                                                                    </div>
                                                                );
                                                            })()}
                                                            <div className="mt-3 pt-2 flex flex-wrap gap-1">
                                                                {shot.characters.map((char, i) => (
                                                                    <span key={i} className="text-[10px] px-1.5 py-0.5 bg-accent/10 text-accent rounded border border-accent/20">{char}</span>
                                                                ))}
                                                                {shot.environment && (
                                                                    <span className="text-[10px] px-1.5 py-0.5 bg-accent/10 text-accent rounded border border-accent/20">{shot.environment}</span>
                                                                )}
                                                                {shot.products && shot.products.map((prod, i) => (
                                                                    <span key={i} className="text-[10px] px-1.5 py-0.5 bg-danger/10 text-danger rounded border border-danger/20">{prod}</span>
                                                                ))}
                                                            </div>
                                                            {wardrobeCandidates.length > 0 && (
                                                                <div className="mt-2 p-2 bg-panel/60 border border-line rounded space-y-2">
                                                                    <div className="text-[10px] text-warn uppercase tracking-wider font-bold">
                                                                        Wardrobe Override (Optional)
                                                                    </div>
                                                                    <div className="space-y-1.5">
                                                                        {wardrobeCandidates.map(({ character, outfits, selectedOutfitId, autoOutfitId, autoReason }) => {
                                                                            const effectiveAuto = autoOutfitId ? outfits.find((item) => item.id === autoOutfitId) : null;
                                                                            return (
                                                                                <div key={`${shot.shot}-wardrobe-${character.id}`} className="space-y-1">
                                                                                    <div className="flex items-center gap-2">
                                                                                        <span className="text-[10px] text-fg-muted min-w-[72px]">{character.name}</span>
                                                                                        <select
                                                                                            value={selectedOutfitId || '__auto__'}
                                                                                            onChange={(event) => {
                                                                                                const value = event.target.value;
                                                                                                updateShotWardrobeSelection(
                                                                                                    shot.shot,
                                                                                                    character.id,
                                                                                                    value === '__auto__' ? undefined : value
                                                                                                );
                                                                                            }}
                                                                                            className="flex-1 bg-card text-fg text-[10px] p-1.5 rounded border border-line-strong focus:border-warn"
                                                                                        >
                                                                                            <option value="__auto__">
                                                                                                {effectiveAuto ? `Auto (${effectiveAuto.name})` : 'Auto'}
                                                                                            </option>
                                                                                            {outfits.map((outfit) => (
                                                                                                <option key={`${shot.shot}-${character.id}-${outfit.id}`} value={outfit.id}>
                                                                                                    {outfit.name}
                                                                                                </option>
                                                                                            ))}
                                                                                        </select>
                                                                                    </div>
                                                                                    {!selectedOutfitId && autoReason && (
                                                                                        <div className="pl-[80px] text-[10px] text-warn">
                                                                                            {autoReason}
                                                                                        </div>
                                                                                    )}
                                                                                </div>
                                                                            );
                                                                        })}
                                                                    </div>
                                                                </div>
                                                            )}
                                                            {outfitLabels.length > 0 && (
                                                                <div className="mt-2 text-[10px] text-warn uppercase tracking-wider font-bold">
                                                                    Wardrobe: <span className="text-fg font-semibold normal-case tracking-normal">{outfitLabels.join(' · ')}</span>
                                                                </div>
                                                            )}

                                                            {/* Cinematography Score Badge */}
                                                            {shot.cinematographyCritique && (
                                                                <div className="mt-3 p-2 bg-panel rounded border border-line">
                                                                    <div className="flex items-center gap-2 mb-1">
                                                                        <ApertureIcon className="w-3 h-3 text-accent" />
                                                                        <span className="text-[10px] font-bold text-fg-muted uppercase">Cinematography Score</span>
                                                                    </div>
                                                                    <div className="flex gap-1 h-1 bg-raised rounded-full overflow-hidden">
                                                                        <div className="bg-action h-full" style={{ width: `${(shot.cinematographyCritique.lightingScore * 10)}%` }} title="Lighting"></div>
                                                                        <div className="bg-teal-500 h-full" style={{ width: `${(shot.cinematographyCritique.compositionScore * 10)}%` }} title="Composition"></div>
                                                                    </div>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                );
                                            })(focusedStoryboardShot) : null}
                                            </>}>
                                            <WindowedGrid items={storyboardVisibleShots} className={`shot-page__grid ${isPortraitAspect(referenceAspectRatio) ? "shot-page__grid--portrait" : ""}`} renderItem={(shot) => (
                                                    <ShotTile key={shot.shot} shot={shot} label={formatShotLabel(shot)} active={focusedStoryboardShot?.shot === shot.shot} mode="storyboard" aspect={aspectRatioToCss(resolveShotEffectiveAspectRatio(shot))} onSelect={() => setStoryboardFocusShot(shot.shot)} />
                                                )} />
                                        </SplitWithInspector>
                                        </div>
                                    ) : (
                                        <div className="flex flex-col items-center justify-center py-24 text-fg-subtle">
                                            <GridIcon className="w-24 h-24 mb-4 opacity-20" />
                                            <p className="text-lg">
                                                {storyboardSceneHasNoLinkedShots
                                                    ? 'No linked shots for this scene yet.'
                                                    : 'No shots match this filter.'}
                                            </p>
                                            <p className="text-sm">
                                                {storyboardSceneHasNoLinkedShots
                                                    ? 'Link shots in Scene Wall Inspector or run Sync from Context.'
                                                    : 'Switch persona or scene filter to widen the board.'}
                                            </p>
                                        </div>
                                    )
                                ) : (
                                    <div className="flex flex-col items-center justify-center py-24 text-fg-subtle">
                                        <FilmIcon className="w-24 h-24 mb-4 opacity-20" />
                                        <p className="text-lg">No storyboard shots available.</p>
                                        <p className="text-sm">Complete the storyboard phase first.</p>
                                    </div>
                                )}
                            </div>
);

export default StoryboardPhase;
