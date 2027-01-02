// Extracted from ProjectHubWorkspace.tsx (audit A-007, L-19): the FilmingPhase block of the render. Everything it reads comes in as props.
import { ShotTakesButton } from '../../components/ShotTakesButton';
import { withTakeInUse } from '../../utils/shotTakes';
import { priceChip } from '../../services/priceLine';
import { PriceLine } from '../../components/PriceLine';
import { filmingPrice } from './modelCatalogs';
import type { BatchRunController } from '../../hooks/useBatchRun';
import { ShotRunControls } from '../../components/ShotRunControls';
import RankingWeightsPanel from './RankingWeightsPanel';
import { focusSetupTarget, setupTargetForChip, type SetupTab } from './setupReveal';
import './pipelineF.css';
import { ActionBar, SetupChips, ToolGroup, ToolRow, type SetupChip } from '../../components/calm/CalmParts';
import { RANKING_MODELS, describeRankingSelection, rankingOptionValueToSelection, rankingSelectionToOptionValue, writeRankingDefault, type RankingSelection } from '../../services/rankingChoice';
import { VISION_REVIEW_MODELS, describeVisionReviewSelection, optionValueToSelection, selectionToOptionValue, writeVisionReviewDefault, type VisionReviewSelection } from '../../services/visionReviewChoice';
import { generateVeoStudioImage, getVeoStudioJobSummary } from '../../services/veoStudioImage';
import { isVeoModel } from '../../services/veoModelNames';
import { useModelPrefs } from '../../components/ModelPicker';
import { isTalkingPictureModel } from '../../data/talkingPictures';
import { ModelStopNote } from '../../components/ModelStopNote';
import { isModelOptionVisible } from '../../services/modelPrefs';
import { ModelDropdownBody } from '../../components/ModelDropdownBody';
import { storyboardFrameInstruction } from '../../services/storyboardFrameInstruction';
import { baseImageForRegeneration, forObjectLook, forObjectPicture, withoutTextCues } from '../../services/referencePromptRules';
import { buildObjectPicturePrompt } from '../../services/objectPicturePrompt';
import { handAddedContext, matchesReferenceInText, mergeShotContext, normalizeSearchText, tokenize } from '../../services/referenceTextMatch';
import React, { useState, useRef, useEffect, useMemo, useCallback, useSyncExternalStore } from 'react';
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
import MusicSourcePanel from '../../components/MusicSourcePanel';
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
import DialogueRoutePanel from '../../components/DialogueRoutePanel';
import { DIALOGUE_VOICES, DIALOGUE_VOICE_HINTS, DIALOGUE_VOICE_LABELS, resolveDialogueVoice } from '../../services/dialogueRoute';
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
import { ResolutionSelect } from './ResolutionSelect';
import { ShotLimitNote } from './ShotLimitNote';
import { describeShotLimitNote, withShotLimitNote } from '../../services/shotLimitNote';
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
import { FrameChainControls, FrameModeSwitch } from './FrameChainControls';
import { ownStartFramePatch, unchainedPatch, type ChainStatus } from '../../services/frameChain';
import { ShotTakeReviewPanel } from './ShotTakeReviewPanel';
import { StyleReferencePicker } from './StyleReferencePicker';
import MarketingPhase from './MarketingPhase';
import ReviewPhase from './ReviewPhase';
import WorldbuildingPhase from './WorldbuildingPhase';
import TeamPhase from './TeamPhase';
import DirectorPhase from './DirectorPhase';
import type { BatchSnapshot } from '../../services/batchRun';
import type { BatchFailure } from '../../services/batchRun';
import type { BatchCheckpoint } from '../../services/batchRun';
import type { BatchPlanMode } from '../../services/batchRun';
import type { BatchPlanOptions } from '../../services/batchRun';
import type { MovementPreset } from '../../services/customMovements';
import type { PresetOption } from '../../data/shotPresetIds';
import type { ReviewRenderedContinuityResult } from '../../services/geminiEmbeddingService';
import type { ShotContextReference } from '../../types';
import type { FilmingContextVideoSuggestion } from '../../services/geminiEmbeddingService';
import type { StudioToolContext } from '../../mcp/toolModules';
import { getModelDefaultSeconds, setModelDefaultSeconds } from '../../services/modelDefaultSeconds';
import { ShotLipSyncButton } from '../../components/ShotLipSyncButton';
import { ClipVideo } from './ClipVideo';

export type FilmingPhaseProps = {
  activeKlingPanelShotId: number;
  batchSceneScope: string;
  buildingKlingPanelShotIds: number[];
  canAutoResolveFilmingMotionReference: (shot: ShotPrompt) => boolean;
  canGenerateFilming: boolean;
  continuityPriorityRankMap: Map<number, number>;
  directorPersonaMeta: DirectorPersona;
  directorPersonas: DirectorPersona[];
  filmingBatch: BatchRunController;
  filmingBatchItems: BatchItem[];
  filmingChain: Map<number, ChainStatus>;
  filmingVisibleShots: ShotPrompt[];
  focusedFilmingShot: ShotPrompt;
  formatContinuityStatusLabel: (status?: ShotContinuityReview["status"]) => "Drift" | "Watch" | "Aligned";
  formatShotLabel: (shot: { shot: number; sceneNumber?: number; sceneShotNumber?: number; shotLabel?: string; }) => string;
  geminiContinuityReviewRunning: boolean;
  videoReviewRunningShots: number[];
  handleReviewShotVideos: (shotNumbers: number[], options?: { compareVersions?: boolean; force?: boolean }) => Promise<void>;
  selectShotTake: (shotNumber: number, videoUrl: string) => void;
  appendToMotionPrompt: (shotNumber: number, fix: string) => void;
  geminiFilmingContextShotId: number;
  LENS_PRESETS: LensPreset[];
  lensPresetId: string;
  previewFilmingPrompt: (shot: ShotPrompt) => { prompt: string; later: string[] };
  getCameraMovementPreset: (presetId?: string) => MovementPreset | (PresetOption & { prompt: string; group?: string; note?: string; caveat?: string; });
  getContinuityReviewTone: (status?: ShotContinuityReview["status"]) => { pill: string; text: string; accent: string; };
  getShotFrameGuideSourceUrl: (shot?: Pick<ShotPrompt, "imageUrl" | "startFrameUrl" | "sketchUrl"> | null) => string;
  getVideoDurationConfig: (model: FilmingVideoModel) => { supported: boolean; options: number[]; fallback: number; };
  resolveShotSeconds: (model: FilmingVideoModel, shot?: Pick<ShotPrompt, 'clipSeconds'> | null) => number;
  handleAttachExistingClip: (shotNumber: number, file: File) => Promise<void>;
  handleAutofillKlingMultiFramePanel: (shotNumber: number) => void;
  handleBuildKlingMultiFramePanel: (shotNumber: number) => Promise<void>;
  handleGenerateMotionPrompt: (shotNumber: number) => Promise<boolean>;
  handleGenerateShotVideo: (shotNumber: number) => Promise<boolean>;
  handleOpenKlingMultiFramePanel: (shotNumber: number) => void;
  handleRefilmContinuityPriorityShots: (shots?: ShotPrompt[]) => Promise<{ generatedCount: number; error: string; } | { generatedCount: number; error?: undefined; }>;
  handleRunGeminiContinuityReview: (targetShots?: number[], options?: { silent?: boolean; nextShots?: ShotPrompt[]; mode?: "rendered" | "storyboard"; }) => Promise<ReviewRenderedContinuityResult | { reviewedCount: number; summary: string; shotReviews: any[]; model: string; }>;
  handleSuggestGeminiFilmingContextForShot: (shotNumber: number) => Promise<{ addedCount: number; ok: boolean; model: string; imageSuggestions: ShotContextReference[]; videoSuggestions: FilmingContextVideoSuggestion[]; summary: string; error?: string; }>;
  isFilmingModelDropdownOpen: boolean;
  previewAutoVideoEngine: (shot: ShotPrompt) => string | null;
  isKlingFalV3Model: boolean;
  isKlingFalVideoModel: boolean;
  isSeedanceStoryboardPanelModel: boolean;
  isTextOnlyVideoModel: boolean;
  klingAspectRatio: "16:9" | "9:16" | "1:1";
  klingBindConceptElements: boolean;
  klingCfgScale: number;
  klingGenerateAudio: boolean;
  klingMultiFrameSourceMap: Map<number, ShotPrompt>;
  klingMultiFrameSourceShots: ShotPrompt[];
  klingMultiPromptText: string;
  klingNegativePrompt: string;
  klingShotType: "static" | "dynamic" | "customize" | "intelligent";
  klingUseReferenceVideoForO3: boolean;
  klingVoiceIdsText: string;
  ltxAspectRatio: "16:9" | "9:16";
  ltxCameraMotion: "none" | "low" | "medium" | "high";
  ltxFps: 24 | 25 | 48 | 50;
  ltxGenerateAudio: boolean;
  normalizeKlingMultiFrameShotNumbers: (values?: Array<number | null>) => number[];
  projectPath: string;
  pushUiStatus: (message: string) => void;
  pVideoAspectRatio: "16:9" | "9:16" | "1:1" | "4:3" | "3:4" | "3:2" | "2:3";
  pVideoDraftMode: boolean;
  pVideoFps: 24 | 48;
  pVideoPromptUpsampling: boolean;
  referenceAspectRatio: AspectRatioOption;
  references: ReferenceItem[];
  removeShotClipSound: (shotNumber: number) => Promise<void>;
  renderSceneStrip: (mode: "storyboard" | "filming") => JSX.Element;
  requiresShotAudio: boolean;
  resolveShotEffectiveAspectRatio: (shot: ShotPrompt) => AspectRatioOption;
  resolveVideoDurationSeconds: (model: FilmingVideoModel, requested: number) => number;
  setActivePhase: React.Dispatch<React.SetStateAction<ProductionPhase>>;
  setError: (value: string | null) => void;
  setFilmingFocusShot: React.Dispatch<React.SetStateAction<number>>;
  setStoryboardFocusShot: React.Dispatch<React.SetStateAction<number>>;
  setFullResView: React.Dispatch<React.SetStateAction<{ url: string; title?: string; }>>;
  setIsFilmingModelDropdownOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setKlingAspectRatio: React.Dispatch<React.SetStateAction<"16:9" | "9:16" | "1:1">>;
  setKlingBindConceptElements: React.Dispatch<React.SetStateAction<boolean>>;
  setKlingCfgScale: React.Dispatch<React.SetStateAction<number>>;
  setKlingGenerateAudio: React.Dispatch<React.SetStateAction<boolean>>;
  setKlingMultiPromptText: React.Dispatch<React.SetStateAction<string>>;
  setKlingNegativePrompt: React.Dispatch<React.SetStateAction<string>>;
  setKlingShotType: React.Dispatch<React.SetStateAction<"static" | "dynamic" | "customize" | "intelligent">>;
  setKlingUseReferenceVideoForO3: React.Dispatch<React.SetStateAction<boolean>>;
  setKlingVoiceIdsText: React.Dispatch<React.SetStateAction<string>>;
  setLtxAspectRatio: React.Dispatch<React.SetStateAction<"16:9" | "9:16">>;
  setLtxCameraMotion: React.Dispatch<React.SetStateAction<"none" | "low" | "medium" | "high">>;
  setLtxFps: React.Dispatch<React.SetStateAction<24 | 25 | 48 | 50>>;
  setLtxGenerateAudio: React.Dispatch<React.SetStateAction<boolean>>;
  setMediaItems: React.Dispatch<React.SetStateAction<MediaItem[]>>;
  setPVideoAspectRatio: React.Dispatch<React.SetStateAction<"16:9" | "9:16" | "1:1" | "4:3" | "3:4" | "3:2" | "2:3">>;
  setPVideoDraftMode: React.Dispatch<React.SetStateAction<boolean>>;
  setPVideoFps: React.Dispatch<React.SetStateAction<24 | 48>>;
  setPVideoPromptUpsampling: React.Dispatch<React.SetStateAction<boolean>>;
  setShotPersonaFilter: React.Dispatch<React.SetStateAction<string>>;
  setShotPrompts: React.Dispatch<React.SetStateAction<ShotPrompt[]>>;
  setStoryBible: React.Dispatch<React.SetStateAction<StoryBible>>;
  setUseFilmingContinuityAutoRefine: React.Dispatch<React.SetStateAction<boolean>>;
  setUseGeminiContextMemory: React.Dispatch<React.SetStateAction<boolean>>;
  setVeoBindConceptElements: React.Dispatch<React.SetStateAction<boolean>>;
  setVeoElementsText: React.Dispatch<React.SetStateAction<string>>;
  setVideoDurationSeconds: React.Dispatch<React.SetStateAction<number>>;
  setVideoModel: React.Dispatch<React.SetStateAction<FilmingVideoModel>>;
  shotPersonaFilter: string;
  shotPrompts: ShotPrompt[];
  storyBible: StoryBible;
  studioContext: StudioToolContext;
  updateBible: (updates: Partial<StoryBible>) => void;
  updateShotKlingMultiFrameSlot: (shotNumber: number, slotIndex: number, selectedShotNumber: number | null) => void;
  useFilmingContinuityAutoRefine: boolean;
  useGeminiContextMemory: boolean;
  visionReviewSelection: VisionReviewSelection;
  setVisionReviewSelection: (value: VisionReviewSelection) => void;
  visionReviewDefault: VisionReviewSelection;
  setVisionReviewDefault: (value: VisionReviewSelection) => void;
  rankingSelection: RankingSelection;
  setRankingSelection: (value: RankingSelection) => void;
  rankingDefault: RankingSelection;
  setRankingDefault: (value: RankingSelection) => void;
  veoBindConceptElements: boolean;
  veoElementsText: string;
  videoDurationSeconds: number;
  videoModel: FilmingVideoModel;
};

/** A change made on this page to what a clip is made from: the refined prompt and the review of the old choice no longer apply. */
const patchFilmingShot = (setShotPrompts: React.Dispatch<React.SetStateAction<ShotPrompt[]>>, shotNumber: number, patch: Partial<ShotPrompt>) => setShotPrompts(prev => prev.map(s => s.shot === shotNumber ? {
    ...s,
    ...patch,
    filmingContinuityRefinedPrompt: undefined,
    filmingContinuityRefinementSummary: undefined,
    filmingContinuityRefinementPasses: undefined,
    continuityReview: undefined,
} : s));

const FilmingPhase: React.FC<FilmingPhaseProps> = ({
  activeKlingPanelShotId,
  batchSceneScope,
  buildingKlingPanelShotIds,
  canAutoResolveFilmingMotionReference,
  canGenerateFilming,
  continuityPriorityRankMap,
  directorPersonaMeta,
  directorPersonas,
  filmingBatch,
  filmingBatchItems,
  filmingChain,
  filmingVisibleShots,
  focusedFilmingShot,
  formatContinuityStatusLabel,
  formatShotLabel,
  geminiContinuityReviewRunning,
  videoReviewRunningShots,
  handleReviewShotVideos,
  selectShotTake,
  appendToMotionPrompt,
  geminiFilmingContextShotId,
  LENS_PRESETS,
  lensPresetId,
  previewFilmingPrompt,
  getCameraMovementPreset,
  getContinuityReviewTone,
  getShotFrameGuideSourceUrl,
  getVideoDurationConfig,
  resolveShotSeconds,
  handleAttachExistingClip,
  handleAutofillKlingMultiFramePanel,
  handleBuildKlingMultiFramePanel,
  handleGenerateMotionPrompt,
  handleGenerateShotVideo,
  handleOpenKlingMultiFramePanel,
  handleRefilmContinuityPriorityShots,
  handleRunGeminiContinuityReview,
  handleSuggestGeminiFilmingContextForShot,
  isFilmingModelDropdownOpen,
  previewAutoVideoEngine,
  isKlingFalV3Model,
  isKlingFalVideoModel,
  isSeedanceStoryboardPanelModel,
  isTextOnlyVideoModel,
  klingAspectRatio,
  klingBindConceptElements,
  klingCfgScale,
  klingGenerateAudio,
  klingMultiFrameSourceMap,
  klingMultiFrameSourceShots,
  klingMultiPromptText,
  klingNegativePrompt,
  klingShotType,
  klingUseReferenceVideoForO3,
  klingVoiceIdsText,
  ltxAspectRatio,
  ltxCameraMotion,
  ltxFps,
  ltxGenerateAudio,
  normalizeKlingMultiFrameShotNumbers,
  projectPath,
  pushUiStatus,
  pVideoAspectRatio,
  pVideoDraftMode,
  pVideoFps,
  pVideoPromptUpsampling,
  referenceAspectRatio,
  references,
  removeShotClipSound,
  renderSceneStrip,
  requiresShotAudio,
  resolveShotEffectiveAspectRatio,
  resolveVideoDurationSeconds,
  setActivePhase,
  setError,
  setFilmingFocusShot,
  setStoryboardFocusShot,
  setFullResView,
  setIsFilmingModelDropdownOpen,
  setKlingAspectRatio,
  setKlingBindConceptElements,
  setKlingCfgScale,
  setKlingGenerateAudio,
  setKlingMultiPromptText,
  setKlingNegativePrompt,
  setKlingShotType,
  setKlingUseReferenceVideoForO3,
  setKlingVoiceIdsText,
  setLtxAspectRatio,
  setLtxCameraMotion,
  setLtxFps,
  setLtxGenerateAudio,
  setMediaItems,
  setPVideoAspectRatio,
  setPVideoDraftMode,
  setPVideoFps,
  setPVideoPromptUpsampling,
  setShotPersonaFilter,
  setShotPrompts,
  setStoryBible,
  setUseFilmingContinuityAutoRefine,
  setUseGeminiContextMemory,
  setVeoBindConceptElements,
  setVeoElementsText,
  setVideoDurationSeconds,
  setVideoModel,
  shotPersonaFilter,
  shotPrompts,
  storyBible,
  studioContext,
  updateBible,
  updateShotKlingMultiFrameSlot,
  useFilmingContinuityAutoRefine,
  useGeminiContextMemory,
  visionReviewSelection,
  setVisionReviewSelection,
  visionReviewDefault,
  setVisionReviewDefault,
  rankingSelection,
  setRankingSelection,
  rankingDefault,
  setRankingDefault,
  veoBindConceptElements,
  veoElementsText,
  videoDurationSeconds,
  videoModel,
}) => {
    const [drawerOpen, setDrawerOpen] = useState(false);
    const [setupTab, setSetupTab] = useState<SetupTab>('model');
    const [setupFocus, setSetupFocus] = useState<{ id: string; stamp: number } | null>(null);
    const drawerRef = useRef<HTMLDetailsElement | null>(null);
    const openSetup = (tab: SetupTab, focusId?: string) => {
        setSetupTab(tab);
        setDrawerOpen(true);
        if (focusId) setSetupFocus({ id: focusId, stamp: Date.now() });
    };
    // A chip opens the drawer on the right tab, then the control scrolls into view and takes focus.
    // The wait lets the drawer and the tab render first; the folds above the control are opened in focusSetupTarget.
    useEffect(() => {
        if (!setupFocus) return undefined;
        const timer = window.setTimeout(() => {
            const node = drawerRef.current?.querySelector(`[data-automation-id="${setupFocus.id}"]`) as HTMLElement | null;
            if (focusSetupTarget(node)) {
                window.setTimeout(() => node?.removeAttribute('data-setup-flash'), 1600);
            }
            setSetupFocus(null);
        }, 60);
        return () => window.clearTimeout(timer);
    }, [setupFocus]);
    // Explicit non-toggle reveal hook for studio_screenshot / MCP so controlled <details open={drawerOpen}>
    // and setupTab stay in sync without relying on DOM mutation (APP-1147).
    useEffect(() => {
        const onReveal = (event: Event) => {
            const targetId = (event as CustomEvent<{ targetId?: string | null }>).detail?.targetId;
            if (!targetId || !drawerRef.current) return;
            const node = drawerRef.current.querySelector(`[data-automation-id="${targetId}"]`);
            if (!node) return;
            setDrawerOpen(true);
            const pane = node.closest('[role="tabpanel"]');
            const tab = pane?.id?.replace(/^fl-pane-/, '') as SetupTab | undefined;
            if (tab && (tab === 'model' || tab === 'voice' || tab === 'sound' || tab === 'checks')) {
                setSetupTab(tab);
            }
        };
        window.addEventListener('studio-reveal-fold', onReveal);
        return () => window.removeEventListener('studio-reveal-fold', onReveal);
    }, []);
    const [, setSecondsDefaultTick] = React.useState(0);
    // With Auto, the length and the price are those of the engine it would use for the shot in the inspector (audit F-0211, F-0435).
    const autoShot = videoModel === 'auto' ? focusedFilmingShot || shotPrompts[0] : undefined;
    const autoPick = autoShot ? previewAutoVideoEngine(autoShot) : null;
    const pricedModel = (autoPick || videoModel) as typeof videoModel;
    const resolvedSeconds = resolveVideoDurationSeconds(pricedModel, Number(videoDurationSeconds) || 5);
    // What the chosen model will change about the length, said before anything is filmed (APP-877).
    const secondsLimitNote = describeShotLimitNote(videoModel, { durationSec: Number(videoDurationSeconds) || 5 });
    const labelOf = (id: string) => filmingModelOptions().find(o => o.id === id)?.label || id;
    const modelLabel = !autoShot ? labelOf(videoModel) : autoPick ? `Auto → ${labelOf(autoPick)}` : 'Auto: no model with a key';
    const voiceSourceLabel = VOICE_SOURCE_LABELS[resolveVoiceSource(undefined, storyBible.voiceSource)];
    const dialogueVoiceLabel = DIALOGUE_VOICE_LABELS[resolveDialogueVoice(undefined, storyBible.dialogueVoice)];
    const frameModeLabel = storyBible.frameMode === 'auto-chain' ? 'Auto-chain' : 'Manual';
    const setupChips: SetupChip[] = [
        { id: 'model', label: 'Model', value: modelLabel, on: drawerOpen && setupTab === 'model' },
        { id: 'seconds', label: 'Seconds', value: getVideoDurationConfig(pricedModel).supported ? `${resolvedSeconds}s` : `${resolvedSeconds}s (fixed)` },
        { id: 'cost', label: 'Cost', value: priceChip(filmingPrice(pricedModel, resolvedSeconds)) },
        { id: 'resolution', label: 'Resolution', value: storyBible.videoResolution ? String(storyBible.videoResolution) : 'engine default' },
        { id: 'frames', label: 'Frame mode', value: frameModeLabel },
        { id: 'voice', label: 'Voice', value: voiceSourceLabel, on: drawerOpen && setupTab === 'voice' },
        { id: 'characters', label: 'Characters on screen', value: dialogueVoiceLabel },
        { id: 'memory', label: 'Context memory', value: useGeminiContextMemory && isGeminiEmbedding2Configured() ? 'on' : 'off' },
        { id: 'director', label: 'Director', value: `${directorPersonaMeta.label} · edit` },
    ];
    const onSetupChip = (id: string) => {
        if (id === 'director') { setActivePhase('director'); return; }
        const target = setupTargetForChip(id);
        openSetup(target?.tab || 'model', target?.target);
    };
    const setupTabs = [
        { id: 'model', label: 'Model & frames' },
        { id: 'voice', label: 'Voice & dialogue' },
        { id: 'sound', label: 'Sound & music' },
        { id: 'checks', label: 'Checks' },
    ] as const;
    return (
<div className="space-y-6 fl-page">
    <ActionBar title="Principal Photography" hint="Turn your storyboard visuals into high-quality video clips using Veo, Grok (text), Seedance, Wan, Kling, or LTX.">
        {filmingBatchItems.some((item) => !item.done) && filmingBatchItems.every((item) => item.done || item.blocked === 'No storyboard frame yet') && (
            <>
                <span className="batch-controls__status" role="status">Make the storyboard frame first</span>
                <button type="button" className="app-button app-secondary" onClick={() => setActivePhase('storyboard')}>Open Storyboard</button>
            </>
        )}
        {canGenerateFilming && <BatchControls batch={filmingBatch} items={filmingBatchItems} verb="Film" laneKind="video" scope={batchSceneScope} />}
        <button
            onClick={() => setActivePhase('review')}
            className="app-button app-secondary phase-next"
        >
            Next: Review <span aria-hidden="true">→</span>
        </button>
    </ActionBar>
    <SetupChips chips={setupChips} onChip={onSetupChip} />
    {renderSceneStrip('filming')}
    <details ref={drawerRef} data-automation-id="filming.setup.drawer" className="ck-setup__drawer fl-drawer" open={drawerOpen} onToggle={(event) => setDrawerOpen((event.currentTarget as HTMLDetailsElement).open)}>
        <summary>Setup and tools<small>{modelLabel} · {resolvedSeconds}s · {frameModeLabel}</small></summary>
        <div className="ck-setup__body fl-body">
            <div className="settings-tabs" role="tablist" aria-label="Filming setup and tools">
                {setupTabs.map((tab) => (
                    <button key={tab.id} type="button" role="tab" id={`fl-tab-${tab.id}`} data-automation-id={`filming.setup.tab.${tab.id}`} aria-selected={setupTab === tab.id} aria-controls={`fl-pane-${tab.id}`} className={`settings-tab ${setupTab === tab.id ? 'settings-tab--on' : ''}`} onClick={() => setSetupTab(tab.id)}>{tab.label}</button>
                ))}
            </div>
            <div className="fl-pane" role="tabpanel" data-automation-id="filming.pane.model" id="fl-pane-model" aria-labelledby="fl-tab-model" hidden={setupTab !== 'model'}>
                <div className="fl-cols">
                    <div className="fl-col">
                                        <div className="flex items-center gap-2 bg-card p-1 rounded-lg border border-line" data-automation-id="filming.setup.model">
                                            <span className="text-xs font-bold text-fg-muted px-2">Video Model:</span>
                                            <div className={`relative w-full min-w-[260px] ${isFilmingModelDropdownOpen ? 'z-30' : ''}`}>
                                                <div
                                                    className="app-input cursor-pointer flex items-center justify-between bg-panel border-line hover:border-accent/50 py-1.5 px-2 rounded"
                                                    onClick={() => setIsFilmingModelDropdownOpen(!isFilmingModelDropdownOpen)}
                                                >
                                                    <div className="flex items-center gap-2">
                                                        {filmingModelOptions().find(o => o.id === videoModel)?.icon ? (
                                                            <img src={filmingModelOptions().find(o => o.id === videoModel)?.icon} className="w-4 h-4 rounded object-contain bg-inset" alt="" />
                                                        ) : (
                                                            <div className="w-4 h-4 rounded bg-card flex items-center justify-center border border-line">
                                                                <span className="text-[10px] uppercase font-bold text-fg-muted">{filmingModelOptions().find(o => o.id === videoModel)?.provider[0]}</span>
                                                            </div>
                                                        )}
                                                        <span className="text-fg text-xs font-bold">{filmingModelOptions().find(o => o.id === videoModel)?.label}</span>
                                                        {findModelCapability(videoModel, 'project-hub') && (
                                                            <span className="model-capability-status">{describeModelStatus(findModelCapability(videoModel, 'project-hub')!)}</span>
                                                        )}
                                                    </div>
                                                    <span className="text-fg-subtle text-[10px] ml-2" aria-hidden="true">▼</span>
                                                </div>
                                                {isFilmingModelDropdownOpen && (
                                                    <div className="absolute top-full left-0 mt-1 w-[340px] max-h-[340px] overflow-y-auto bg-panel border border-accent/30 rounded shadow-2xl shadow-indigo-900/10">
                                                        <ModelDropdownBody options={filmingModelOptions().filter((option) => isModelOptionVisible(option.id, 'project-hub', videoModel))} render={(option) => (
                                                            <div
                                                                key={option.id}
                                                                className={`p-2 cursor-pointer hover:bg-accent/40 border-b border-line/80 last:border-0 flex items-start gap-2 transition-colors ${videoModel === option.id ? 'bg-accent-fill/40' : ''}`}
                                                                onClick={() => {
                                                                    setVideoModel(option.id);
                                                                    setIsFilmingModelDropdownOpen(false);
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
                                                                        <span className={`text-[11px] font-bold ${videoModel === option.id ? 'text-accent' : 'text-fg'}`}>{option.label}</span>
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
                                            <ModelStopNote id={videoModel} className="px-2" />
                                            <PriceLine className="px-2" ask={filmingPrice(pricedModel, resolvedSeconds)} />
                                            {autoShot && <span className="text-[10px] text-fg-muted font-semibold px-2">{autoPick ? `Auto would use ${labelOf(autoPick)} for shot ${formatShotLabel(autoShot)}` : 'Auto needs a key for one of its models'}</span>}
                                            {videoModel === 'kling-motion' && (
                                                <span className="text-[10px] text-warn font-semibold px-2">Motion ref required</span>
                                            )}
                                            {videoModel === 'kling-o3-pro-fal' && klingUseReferenceVideoForO3 && (
                                                <span className="text-[10px] text-warn font-semibold px-2">O3 ref video enabled</span>
                                            )}
                                            {isTalkingPictureModel(videoModel) && (
                                                <span className="text-[10px] text-warn font-semibold px-2">Voiceover required</span>
                                            )}
                                            {videoModel === 'ltx-audio' && (
                                                <span className="text-[10px] text-warn font-semibold px-2">Voiceover required</span>
                                            )}
                                        {(videoModel === 'p-video' || videoModel === 'wan-v27-t2v-fal' || videoModel === 'wan-v27-i2v-fal' || (videoModel === 'seedance-2-omni-fal' || videoModel === 'seedance-25-ref-fal')) && (
                                                <span className="text-[10px] text-accent font-semibold px-2">Audio optional</span>
                                            )}
                                        </div>
                                        <div className="flex items-center gap-2 bg-card p-1 rounded-lg border border-line mr-2" data-automation-id="filming.setup.seconds">
                                            <span className="text-xs font-bold text-fg-muted px-2">Seconds:</span>
                                            <select
                                                value={resolveVideoDurationSeconds(videoModel, Number(videoDurationSeconds) || 5)}
                                                onChange={(e) => setVideoDurationSeconds(Number(e.target.value) || 5)}
                                                disabled={!getVideoDurationConfig(videoModel).supported}
                                                className="bg-raised text-fg text-xs font-bold py-1 px-2 rounded focus:outline-none disabled:opacity-60"
                                            >
                                                {getVideoDurationConfig(videoModel).options.map((seconds) => (
                                                    <option key={seconds} value={seconds}>{seconds}s</option>
                                                ))}
                                            </select>
                                            {!getVideoDurationConfig(videoModel).supported && (
                                                <span className="text-[10px] text-fg-subtle px-1">fixed</span>
                                            )}
                                            {getVideoDurationConfig(videoModel).supported && (
                                                getModelDefaultSeconds(videoModel) === resolvedSeconds ? (
                                                    <button type="button" className="text-[10px] text-fg-subtle px-1 underline" title="Forget your default seconds for this model" data-automation-id="filming.setup.seconds.clearDefault" onClick={() => { setModelDefaultSeconds(videoModel, null); setSecondsDefaultTick((n) => n + 1); }}>Default · clear</button>
                                                ) : (
                                                    <button type="button" className="text-[10px] text-accent px-1 underline" title="Start every project with this many seconds for this model" data-automation-id="filming.setup.seconds.setDefault" onClick={() => { setModelDefaultSeconds(videoModel, resolvedSeconds); setSecondsDefaultTick((n) => n + 1); }}>Set as default</button>
                                                )
                                            )}
                                        </div>
                                        <ShotLimitNote note={secondsLimitNote} id="setup-seconds" className="mr-2 mt-1" />
                    </div>
                    <div className="fl-col">
                                        <div className="flex items-center gap-2 bg-card p-1 rounded-lg border border-line mr-2" title={VOICE_SOURCE_HINTS[resolveVoiceSource(undefined, storyBible.voiceSource)]} data-automation-id="filming.setup.voiceSource">
                                            <span className="text-xs font-bold text-fg-muted px-2">Voice:</span>
                                            <select
                                                aria-label="Voice source for this project"
                                                value={resolveVoiceSource(undefined, storyBible.voiceSource)}
                                                onChange={(e) => updateBible({ voiceSource: e.target.value as VoiceSource })}
                                                className="bg-raised text-fg text-xs font-bold py-1 px-2 rounded focus:outline-none"
                                            >
                                                {VOICE_SOURCES.map((source) => <option key={source} value={source}>{VOICE_SOURCE_LABELS[source]}</option>)}
                                            </select>
                                        </div>
                                        <div className="flex items-center gap-2 bg-card p-1 rounded-lg border border-line mr-2" title={DIALOGUE_VOICE_HINTS[resolveDialogueVoice(undefined, storyBible.dialogueVoice)]} data-automation-id="filming.setup.dialogueVoice">
                                            <span className="text-xs font-bold text-fg-muted px-2">Characters on screen:</span>
                                            <select
                                                aria-label="Dialogue voice for this project"
                                                value={resolveDialogueVoice(undefined, storyBible.dialogueVoice)}
                                                onChange={(e) => updateBible({ dialogueVoice: e.target.value as typeof storyBible.dialogueVoice })}
                                                className="bg-raised text-fg text-xs font-bold py-1 px-2 rounded focus:outline-none"
                                            >
                                                {DIALOGUE_VOICES.map((choice) => <option key={choice} value={choice}>{DIALOGUE_VOICE_LABELS[choice]}</option>)}
                                            </select>
                                        </div>
                                    <p className="text-[11px] text-fg-subtle -mt-1">Voice: {VOICE_SOURCE_HINTS[resolveVoiceSource(undefined, storyBible.voiceSource)]} A shot can choose its own under its voiceover text.</p>
                        <div data-automation-id="filming.setup.frameMode"><FrameModeSwitch mode={storyBible.frameMode} onChange={(frameMode) => setStoryBible((previous) => ({ ...previous, frameMode }))} /></div>
                    </div>
                </div>
                                    <details className="phase-settings" data-automation-id="filming.setup.modelOptions">
                                        <summary>Model options<small>{filmingModelOptions().find(o => o.id === videoModel)?.label}{shotPersonaFilter !== "all" ? " · persona filter" : ""}</small></summary>
                                        <div className="phase-settings__body">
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
                                        {isKlingFalVideoModel && (
                                            <div className="flex flex-wrap items-center gap-2 bg-card p-2 rounded-lg border border-line mr-2">
                                                <span className="text-[10px] uppercase tracking-wider text-fg-muted">Kling</span>
                                                <select
                                                    value={klingAspectRatio}
                                                    onChange={(e) => setKlingAspectRatio(e.target.value as '16:9' | '9:16' | '1:1')}
                                                    className="bg-raised text-fg text-xs font-bold py-1 px-2 rounded focus:outline-none"
                                                >
                                                    <option value="16:9">16:9</option>
                                                    <option value="9:16">9:16</option>
                                                    <option value="1:1">1:1</option>
                                                </select>
                                                <select
                                                    value={klingShotType}
                                                    onChange={(e) => setKlingShotType(e.target.value as 'static' | 'dynamic' | 'customize' | 'intelligent')}
                                                    className="bg-raised text-fg text-xs font-bold py-1 px-2 rounded focus:outline-none"
                                                >
                                                    <option value="dynamic">dynamic</option>
                                                    <option value="static">static</option>
                                                    <option value="customize">customize</option>
                                                    <option value="intelligent">intelligent</option>
                                                </select>
                                                <label className="text-[10px] text-fg-muted flex items-center gap-1 px-1">
                                                    <input
                                                        type="checkbox"
                                                        checked={klingGenerateAudio}
                                                        onChange={(e) => setKlingGenerateAudio(e.target.checked)}
                                                    />
                                                    Audio
                                                </label>
                                                <label className="text-[10px] text-fg-muted flex items-center gap-1 px-1">
                                                    <input
                                                        type="checkbox"
                                                        checked={klingBindConceptElements}
                                                        onChange={(e) => setKlingBindConceptElements(e.target.checked)}
                                                    />
                                                    Bind Elements
                                                </label>
                                                {videoModel === 'kling-o3-pro-fal' && (
                                                    <label className="text-[10px] text-fg-muted flex items-center gap-1 px-1">
                                                        <input
                                                            type="checkbox"
                                                            checked={klingUseReferenceVideoForO3}
                                                            onChange={(e) => setKlingUseReferenceVideoForO3(e.target.checked)}
                                                        />
                                                        Use Reference Video
                                                    </label>
                                                )}
                                                <textarea
                                                    value={klingMultiPromptText}
                                                    onChange={(e) => setKlingMultiPromptText(e.target.value)}
                                                    placeholder="Multi-shot: one line per segment (optional), e.g. 2|Close-up tracking left"
                                                    className="w-full bg-panel text-fg text-[10px] p-2 rounded border border-line focus:outline-none focus:border-accent"
                                                    rows={2}
                                                />
                                                {isKlingFalV3Model && (
                                                    <>
                                                        <input
                                                            value={klingNegativePrompt}
                                                            onChange={(e) => setKlingNegativePrompt(e.target.value)}
                                                            placeholder="Negative prompt (V3)"
                                                            className="bg-panel text-fg text-[10px] p-2 rounded border border-line focus:outline-none focus:border-accent min-w-[180px]"
                                                        />
                                                        <input
                                                            type="number"
                                                            min={0}
                                                            max={1}
                                                            step={0.05}
                                                            value={klingCfgScale}
                                                            onChange={(e) => setKlingCfgScale(Number(e.target.value))}
                                                            className="bg-panel text-fg text-[10px] p-2 rounded border border-line focus:outline-none focus:border-accent w-24"
                                                            title="CFG scale (V3)"
                                                        />
                                                        <input
                                                            value={klingVoiceIdsText}
                                                            onChange={(e) => setKlingVoiceIdsText(e.target.value)}
                                                            placeholder="Voice IDs (comma-separated, V3 optional)"
                                                            className="bg-panel text-fg text-[10px] p-2 rounded border border-line focus:outline-none focus:border-accent min-w-[220px]"
                                                        />
                                                    </>
                                                )}
                                            </div>
                                        )}
                                        {(videoModel === 'ltx-23-fast' || videoModel === 'ltx-23-pro') && (
                                            <div className="flex flex-wrap items-center gap-2 bg-card p-2 rounded-lg border border-line mr-2">
                                                <span className="text-[10px] uppercase tracking-wider text-fg-muted">LTX 2.3</span>
                                                <select
                                                    value={ltxAspectRatio}
                                                    onChange={(e) => setLtxAspectRatio(e.target.value as '16:9' | '9:16')}
                                                    className="bg-raised text-fg text-xs font-bold py-1 px-2 rounded focus:outline-none"
                                                >
                                                    <option value="16:9">16:9</option>
                                                    <option value="9:16">9:16</option>
                                                </select>
                                                <select
                                                    value={ltxFps}
                                                    onChange={(e) => setLtxFps(Number(e.target.value) as 24 | 25 | 48 | 50)}
                                                    className="bg-raised text-fg text-xs font-bold py-1 px-2 rounded focus:outline-none"
                                                >
                                                    <option value={24}>24fps</option>
                                                    <option value={25}>25fps</option>
                                                    <option value={48}>48fps</option>
                                                    <option value={50}>50fps</option>
                                                </select>
                                                {videoModel === 'ltx-23-pro' && (
                                                    <>
                                                        <select
                                                            value={ltxCameraMotion}
                                                            onChange={(e) => setLtxCameraMotion(e.target.value as 'none' | 'low' | 'medium' | 'high')}
                                                            className="bg-raised text-fg text-xs font-bold py-1 px-2 rounded focus:outline-none"
                                                        >
                                                            <option value="none">No camera motion</option>
                                                            <option value="low">Low motion</option>
                                                            <option value="medium">Medium motion</option>
                                                            <option value="high">High motion</option>
                                                        </select>
                                                        <label className="text-[10px] text-fg-muted flex items-center gap-1 px-1">
                                                            <input
                                                                type="checkbox"
                                                                checked={ltxGenerateAudio}
                                                                onChange={(e) => setLtxGenerateAudio(e.target.checked)}
                                                            />
                                                            Audio
                                                        </label>
                                                    </>
                                                )}
                                            </div>
                                        )}
                                        {videoModel === 'ltx-audio' && (
                                            <div className="flex flex-wrap items-center gap-2 bg-card p-2 rounded-lg border border-line mr-2">
                                                <span className="text-[10px] uppercase tracking-wider text-fg-muted">LTX Audio</span>
                                            </div>
                                        )}
                                        {videoModel === 'p-video' && (
                                            <div className="flex flex-wrap items-center gap-2 bg-card p-2 rounded-lg border border-line mr-2">
                                                <span className="text-[10px] uppercase tracking-wider text-fg-muted">P-Video</span>
                                                <select
                                                    value={pVideoAspectRatio}
                                                    onChange={(e) => setPVideoAspectRatio(e.target.value as '16:9' | '9:16' | '4:3' | '3:4' | '3:2' | '2:3' | '1:1')}
                                                    className="bg-raised text-fg text-xs font-bold py-1 px-2 rounded focus:outline-none"
                                                >
                                                    <option value="16:9">16:9</option>
                                                    <option value="9:16">9:16</option>
                                                    <option value="4:3">4:3</option>
                                                    <option value="3:4">3:4</option>
                                                    <option value="3:2">3:2</option>
                                                    <option value="2:3">2:3</option>
                                                    <option value="1:1">1:1</option>
                                                </select>
                                                <select
                                                    value={pVideoFps}
                                                    onChange={(e) => setPVideoFps(Number(e.target.value) as 24 | 48)}
                                                    className="bg-raised text-fg text-xs font-bold py-1 px-2 rounded focus:outline-none"
                                                >
                                                    <option value={24}>24fps</option>
                                                    <option value={48}>48fps</option>
                                                </select>
                                                <label className="text-[10px] text-fg-muted flex items-center gap-1 px-1">
                                                    <input
                                                        type="checkbox"
                                                        checked={pVideoDraftMode}
                                                        onChange={(e) => setPVideoDraftMode(e.target.checked)}
                                                    />
                                                    Draft
                                                </label>
                                                <label className="text-[10px] text-fg-muted flex items-center gap-1 px-1">
                                                    <input
                                                        type="checkbox"
                                                        checked={pVideoPromptUpsampling}
                                                        onChange={(e) => setPVideoPromptUpsampling(e.target.checked)}
                                                    />
                                                    Upsample Prompt
                                                </label>
                                            </div>
                                        )}
                                        {isVeoModel(videoModel) && (
                                            <div className="flex flex-wrap items-center gap-2 bg-card p-2 rounded-lg border border-line mr-2">
                                                <span className="text-[10px] uppercase tracking-wider text-fg-muted">Veo Elements</span>
                                                <label className="text-[10px] text-fg-muted flex items-center gap-1 px-1">
                                                    <input
                                                        type="checkbox"
                                                        checked={veoBindConceptElements}
                                                        onChange={(e) => setVeoBindConceptElements(e.target.checked)}
                                                    />
                                                    Bind Concept Refs (max 3)
                                                </label>
                                                <textarea
                                                    value={veoElementsText}
                                                    onChange={(e) => setVeoElementsText(e.target.value)}
                                                    placeholder="Elements: one per line or comma-separated (e.g. red umbrella, neon sign, wet asphalt)"
                                                    className="w-full bg-panel text-fg text-[10px] p-2 rounded border border-line focus:outline-none focus:border-accent"
                                                    rows={2}
                                                />
                                            </div>
                                        )}
                                        <div className="flex flex-wrap items-center gap-2 bg-card p-2 rounded-lg border border-line mr-2" data-testid="hub-project-resolution" data-automation-id="filming.setup.resolution">
                                            <span className="text-[10px] uppercase tracking-wider text-fg-muted">Resolution</span>
                                            <ResolutionSelect
                                                engineId={videoModel}
                                                value={storyBible.videoResolution}
                                                ariaLabel="Project video resolution"
                                                onChange={(next) => updateBible({ videoResolution: next })}
                                            />
                                            <span className="text-[10px] text-fg-subtle">Every shot, unless it has its own. Each shot can change it below the film.</span>
                                        </div>
                                        </div>
                                    </details>
                                    <details className="phase-settings" data-automation-id="filming.setup.continuity">
                                        <summary>Continuity &amp; context memory<small>{useGeminiContextMemory && isGeminiEmbedding2Configured() ? "on" : "off"}</small></summary>
                                        <div className="phase-settings__body">
                                        <div className="flex flex-wrap items-center gap-3 bg-card p-1.5 rounded-lg border border-line">
                                            <div className="flex items-center gap-2 pl-1">
                                                <span className="text-xs font-bold text-fg">Ranking model</span>
                                            </div>
                                            <select
                                                value={rankingSelectionToOptionValue(rankingSelection)}
                                                onChange={(e) => setRankingSelection(rankingOptionValueToSelection(e.target.value))}
                                                aria-label="Reference ranking model for this project"
                                                className="rounded-md border border-line bg-panel px-2 py-1 text-xs text-fg"
                                            >
                                                <option value="inherit">Follow default: {describeRankingSelection(rankingDefault)}</option>
                                                <option value="embeddings">Gemini embeddings only</option>
                                                {RANKING_MODELS.map((option) => (
                                                    <option key={`${option.provider}:${option.model}`} value={`${option.provider}:${option.model}`}>{option.label}</option>
                                                ))}
                                            </select>
                                            <button
                                                type="button"
                                                disabled={rankingSelection === 'inherit'}
                                                onClick={() => {
                                                    writeRankingDefault(rankingSelection);
                                                    setRankingDefault(rankingSelection);
                                                }}
                                                className="rounded-md border border-line px-3 py-1 text-xs font-semibold text-fg disabled:opacity-50"
                                            >
                                                Use as default for all projects
                                            </button>
                                            <span className="text-[10px] text-fg-muted">
                                                Chosen: {describeRankingSelection(rankingSelection === 'inherit' ? rankingDefault : rankingSelection)}. Picks which references go into a shot. A large library is narrowed by Gemini embeddings first when a Gemini key is set; if the model cannot answer, references are matched by name.
                                            </span>
                                        </div>
                                        <RankingWeightsPanel />
                                        <div className="flex flex-wrap items-center gap-3 bg-card p-1.5 rounded-lg border border-line">
                                            <div className="flex items-center gap-2 pl-1">
                                                <span className="text-xs font-bold text-fg">Review model</span>
                                            </div>
                                            <select
                                                value={selectionToOptionValue(visionReviewSelection)}
                                                onChange={(e) => setVisionReviewSelection(optionValueToSelection(e.target.value))}
                                                aria-label="Vision review model for this project"
                                                className="rounded-md border border-line bg-panel px-2 py-1 text-xs text-fg"
                                            >
                                                <option value="inherit">Follow default: {describeVisionReviewSelection(visionReviewDefault)}</option>
                                                <option value="embeddings">Gemini embeddings only</option>
                                                {VISION_REVIEW_MODELS.map((option) => (
                                                    <option key={`${option.provider}:${option.model}`} value={`${option.provider}:${option.model}`}>{option.label}</option>
                                                ))}
                                            </select>
                                            <button
                                                type="button"
                                                disabled={visionReviewSelection === 'inherit'}
                                                onClick={() => {
                                                    writeVisionReviewDefault(visionReviewSelection);
                                                    setVisionReviewDefault(visionReviewSelection);
                                                }}
                                                className="rounded-md border border-line px-3 py-1 text-xs font-semibold text-fg disabled:opacity-50"
                                            >
                                                Use as default for all projects
                                            </button>
                                            <span className="text-[10px] text-fg-muted">
                                                Chosen: {describeVisionReviewSelection(visionReviewSelection === 'inherit' ? visionReviewDefault : visionReviewSelection)}. A clip saved in the project folder is checked by its own frames with this model; if the model cannot be reached, the still picture is checked instead. Each review is a paid call.
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-3 bg-card p-1.5 rounded-lg border border-line" data-automation-id="filming.setup.contextMemory">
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
                                                Auto-rank filming refs
                                            </label>
                                            <label className={`inline-flex items-center gap-2 rounded-md border px-3 py-1 text-xs font-semibold ${isGeminiEmbedding2Configured() && useGeminiContextMemory ? 'border-accent/30 bg-accent/10 text-accent' : 'border-line bg-panel text-fg-subtle'}`}>
                                                <input
                                                    type="checkbox"
                                                    checked={useFilmingContinuityAutoRefine}
                                                    onChange={(e) => setUseFilmingContinuityAutoRefine(e.target.checked)}
                                                    disabled={!isGeminiEmbedding2Configured() || !useGeminiContextMemory}
                                                    className="h-3.5 w-3.5 rounded border-line-strong bg-panel"
                                                />
                                                Self-refine filmed continuity (up to 2 extra films per shot)
                                            </label>
                                            <span className="text-[10px] text-fg-muted">
                                                {isGeminiEmbedding2Configured()
                                                    ? 'Ranks start frame, prior shots, motion refs, research and moodboard before render. Optional self-refine retries drifted renders up to two extra passes and keeps the best take; each extra pass spends video credits and a Gemini review.'
                                                    : 'Add a Gemini API key in Settings to enable multimodal filming context.'}
                                            </span>
                                        </div>
                </div>
            </details>
            </div>
            <div className="fl-pane" role="tabpanel" data-automation-id="filming.pane.voice" id="fl-pane-voice" aria-labelledby="fl-tab-voice" hidden={setupTab !== 'voice'}>
                {canGenerateFilming ? (
                    <div className="fl-cols">
                        <div className="fl-col">
                            <NarratorPanel film={projectPath || storyBible.title || ''} shots={shotPrompts} storyBible={storyBible} setStoryBible={setStoryBible} setShotPrompts={setShotPrompts} setMediaItems={setMediaItems} context={studioContext} references={references} shotClipSeconds={(shot) => resolveShotSeconds(videoModel, shot)} clipSeconds={resolveVideoDurationSeconds(videoModel, Number(videoDurationSeconds) || 5)} clipOptions={getVideoDurationConfig(videoModel).supported ? [...getVideoDurationConfig(videoModel).options] : []} onSetClipSeconds={(seconds) => setVideoDurationSeconds(seconds)} onOpenShotText={(shotNumber) => { setStoryboardFocusShot(shotNumber); setActivePhase('storyboard'); }} clipSourceUrl={(shot) => (shot.videoUrl && /^data:/i.test(shot.videoUrl) ? savedClipFileUrl(projectPath, shot.shot, clipVersionsOf(shot), shot.videoUrl) : undefined)} />
                        </div>
                        <div className="fl-col">
                            <DialogueRoutePanel shots={shotPrompts} storyBible={storyBible} setShotPrompts={setShotPrompts} setMediaItems={setMediaItems} context={studioContext} clipSeconds={resolveVideoDurationSeconds(videoModel, Number(videoDurationSeconds) || 5)} projectPath={projectPath} onOpenShotText={(shotNumber) => { setStoryboardFocusShot(shotNumber); setActivePhase('storyboard'); }} modelId={endpointSpeakingModel(videoModel)} modelName={filmingModelOptions().find((option) => option.id === videoModel)?.label || videoModel} references={references} speakingOptions={{ customProtocol: videoModel === 'custom-video' ? getCustomVideoAdapterConfig().protocol : undefined, klingAudio: klingGenerateAudio, ltxAudio: ltxGenerateAudio, catalogAudio: Boolean(getFalVideoCatalogEntry(videoModel)?.audioField) }} />
                        </div>
                    </div>
                ) : <p className="pk-hint">Filming is switched off here, so the voice tools are hidden.</p>}
            </div>
            <div className="fl-pane" role="tabpanel" data-automation-id="filming.pane.sound" id="fl-pane-sound" aria-labelledby="fl-tab-sound" hidden={setupTab !== 'sound'}>
                {canGenerateFilming ? (
                    <div className="fl-cols">
                        <div className="fl-col">
                            <h4 className="fl-h">Sound policy and music</h4>
                            <AudioPolicyPanel shots={shotPrompts} />
                            <MusicSourcePanel shots={shotPrompts} />
                        </div>
                        <div className="fl-col">
                            <CuePlanPanel shots={shotPrompts} context={studioContext} projectPath={projectPath} setShotPrompts={setShotPrompts} musicVolume={storyBible.musicMix?.volume} />
                        </div>
                    </div>
                ) : <p className="pk-hint">Filming is switched off here, so the sound tools are hidden.</p>}
            </div>
            <div className="fl-pane" role="tabpanel" data-automation-id="filming.pane.checks" id="fl-pane-checks" aria-labelledby="fl-tab-checks" hidden={setupTab !== 'checks'}>
                <div className="fl-cols">
                    <div className="fl-col">
                        <ToolGroup title="Quality checks">
                            {canGenerateFilming && (
                                <ToolRow name="Review grid" why="See every shot as a thumbnail with its progress, and compare a frame with its clip.">
                                    <ShotReviewButton label="Open Review grid" shots={shotPrompts} mode="clips" snapshot={filmingBatch.snapshot} title="Filming review" onUseTake={(shotNumber, kind, url) => setShotPrompts((previous) => previous.map((entry) => (entry.shot === shotNumber ? withTakeInUse(entry, kind, url) : entry)))} onRemoveSound={(shot) => { void removeShotClipSound(shot); }} onRetry={(shot) => { void filmingBatch.start('selected', { selectedIds: [String(shot)] }); }} />
                                </ToolRow>
                            )}
                            <div className="fl-checkbuttons">
                                        <button
                                            onClick={() => { void handleRunGeminiContinuityReview(filmingVisibleShots.map((shot) => shot.shot)).catch((error) => setError(error instanceof Error ? error.message : 'Continuity review failed.')); }}
                                            disabled={geminiContinuityReviewRunning || filmingVisibleShots.every((shot) => !shot.videoUrl && !shot.imageUrl && !shot.startFrameUrl)}
                                            className="app-button app-secondary"
                                        >
                                            <BrainIcon className="w-5 h-5" /> {geminiContinuityReviewRunning ? 'Reviewing...' : 'Run Continuity Review'}
                                        </button>
                                        <button
                                            onClick={() => handleReviewShotVideos(filmingVisibleShots.filter((shot) => shot.videoUrl).map((shot) => shot.shot))}
                                            disabled={videoReviewRunningShots.length > 0 || !filmingVisibleShots.some((shot) => shot.videoUrl)}
                                            className="app-button app-secondary"
                                            title="Gemini watches every filmed take with sound, scores it and picks the best take per shot."
                                        >
                                            <FilmIcon className="w-5 h-5" /> {videoReviewRunningShots.length > 0 ? 'Watching takes…' : 'Review all takes'}
                                        </button>
                                        {canGenerateFilming && (
                                            <button
                                                onClick={() => handleRefilmContinuityPriorityShots(
                                                    filmingVisibleShots.filter((shot) => continuityPriorityRankMap.has(shot.shot)),
                                                )}
                                                disabled={!filmingVisibleShots.some((shot) => continuityPriorityRankMap.has(shot.shot))}
                                                className="app-button app-secondary"
                                            >
                                                <PlayIcon className="w-5 h-5" /> Re-Film Drift Queue
                                            </button>
                                        )}
                            </div>
                        </ToolGroup>
                    </div>
                    <div className="fl-col">
                        {canGenerateFilming && <QaPanel shots={shotPrompts} references={references} projectPath={projectPath} setShotPrompts={setShotPrompts} />}
                    </div>
                </div>
            </div>
        </div>
    </details>

                                <div className="shot-page">
                                    {shotPrompts.length > 0 ? (
                                        filmingVisibleShots.length > 0 ? (
                                            <>
                                            <WindowedGrid items={filmingVisibleShots} className={`shot-page__grid ${isPortraitAspect(referenceAspectRatio) ? "shot-page__grid--portrait" : ""}`} renderItem={(shot) => (
                                                    <ShotTile key={shot.shot} chain={filmingChain.get(shot.shot)} shot={shot} label={formatShotLabel(shot)} active={focusedFilmingShot?.shot === shot.shot} mode="filming" aspect={aspectRatioToCss(resolveShotEffectiveAspectRatio(shot))} onSelect={() => setFilmingFocusShot(shot.shot)} />
                                                )} />
                                            <aside className="shot-page__inspector">
                                            <div className="shot-page__inspector-head">
                                                <span>{focusedFilmingShot ? `Shot ${formatShotLabel(focusedFilmingShot)}` : 'Inspector'}</span>
                                                <span className="pk-actions">
                                                    <button type="button" className="edit-icon-btn" aria-label="Previous shot" title="Previous shot" disabled={!focusedFilmingShot || filmingVisibleShots.findIndex((entry) => entry.shot === focusedFilmingShot.shot) <= 0} onClick={() => { const index = filmingVisibleShots.findIndex((entry) => entry.shot === focusedFilmingShot?.shot); if (index > 0) setFilmingFocusShot(filmingVisibleShots[index - 1].shot); }}>‹</button>
                                                    <button type="button" className="edit-icon-btn" aria-label="Next shot" title="Next shot" disabled={!focusedFilmingShot || filmingVisibleShots.findIndex((entry) => entry.shot === focusedFilmingShot.shot) >= filmingVisibleShots.length - 1} onClick={() => { const index = filmingVisibleShots.findIndex((entry) => entry.shot === focusedFilmingShot?.shot); if (index >= 0 && index < filmingVisibleShots.length - 1) setFilmingFocusShot(filmingVisibleShots[index + 1].shot); }}>›</button>
                                                </span>
                                            </div>
                                            {focusedFilmingShot ? ((shot: ShotPrompt) => {
                                                const motionRefUploadId = `motion-ref-upload-${shot.shot}`;
                                                const startFrameUploadId = `start-frame-upload-${shot.shot}`;
                                                const endFrameUploadId = `end-frame-upload-${shot.shot}`;
                                                const geminiFilmingContextNote = (shot.analysisNotes || []).find((entry) => entry.startsWith('Gemini Filming Context')) || null;
                                                const filmingContinuityAutoRefineNote = shot.filmingContinuityRefinementSummary || (shot.analysisNotes || []).find((entry) => entry.startsWith('Filming Continuity Auto-Refine')) || null;
                                                const continuityReview = shot.continuityReview;
                                                const continuityTone = getContinuityReviewTone(continuityReview?.status);
                                                const continuityPriorityRank = continuityPriorityRankMap.get(shot.shot) || null;
                                                const storyboardReference = shot.imageUrl || shot.startFrameUrl;
                                                const storyboardLabel = shot.imageUrl ? 'STORYBOARD' : shot.startFrameUrl ? 'START FRAME' : 'STORYBOARD';
                                                const hasImplicitMotionRef = canAutoResolveFilmingMotionReference(shot);
                                                const needsMotionRef = (
                                                    videoModel === 'kling-motion'
                                                    || (videoModel === 'kling-o3-pro-fal' && klingUseReferenceVideoForO3)
                                                ) && !shot.motionReferenceUrl && !hasImplicitMotionRef;
                                                const supportsFrameGuides = !(isTextOnlyVideoModel || videoModel === 'ltx-audio');
                                                const baseFrameReady = supportsFrameGuides ? Boolean(storyboardReference) : true;
                                                const audioReady = !requiresShotAudio || Boolean(shot.voiceoverUrl);
                                                const isReadyToFilm = baseFrameReady && !needsMotionRef && audioReady;
                                                // What this model will change or cannot do for this shot, before the money is spent (APP-877).
                                                const shotLimitNote = describeShotLimitNote(videoModel, {
                                                    startFrame: supportsFrameGuides ? Boolean(storyboardReference) : undefined,
                                                    endFrame: supportsFrameGuides ? Boolean(shot.endFrameUrl) : undefined,
                                                    durationSec: shot.clipSeconds && shot.clipSeconds > 0 ? shot.clipSeconds : Number(videoDurationSeconds) || 5,
                                                    aspectRatio: String(resolveShotEffectiveAspectRatio(shot) || ''),
                                                });
                                                const supportsStoryboardMultiFramePanel = (videoModel === 'kling-o3-pro-fal' || videoModel === 'kling-v3-pro-i2v-fal' || isSeedanceStoryboardPanelModel) && supportsFrameGuides;
                                                const multiFramePanelLabel = isSeedanceStoryboardPanelModel ? 'Seedance Multi-Shot Panel' : 'Kling Multi-Shot Panel';
                                                const multiFramePanelDescription = isSeedanceStoryboardPanelModel
                                                    ? 'Create one 2x2 start frame from four shots to push Seedance into a storyboard-style multi-shot composition.'
                                                    : 'Create one 2x2 start frame from four shots for Kling O3 / v3 multi-shot input.';
                                                const isKlingPanelBuilderOpen = activeKlingPanelShotId === shot.shot;
                                                const normalizedMultiFrameShotNumbers = normalizeKlingMultiFrameShotNumbers(shot.multiFrameShotNumbers);
                                                const isBuildingKlingPanel = buildingKlingPanelShotIds.includes(shot.shot);
                                                return (
                                                    <div key={shot.shot} className="bg-card rounded-xl overflow-hidden border border-line shadow-lg flex flex-col md:flex-row h-auto md:min-h-[16rem] transition-all hover:border-accent/30">
                                                        {/* Storyboard Reference (Left) */}
                                                        <div className="w-full md:w-1/3 bg-black relative flex-shrink-0 border-r border-line">
                                                            {storyboardReference ? (
                                                                <img src={storyboardReference} className="w-full h-full object-cover opacity-80" alt={`Storyboard Shot ${formatShotLabel(shot)}`} />
                                                            ) : (
                                                                <div className="w-full h-full flex items-center justify-center text-fg-subtle bg-panel">
                                                                    <GridIcon className="w-12 h-12 opacity-20" />
                                                                </div>
                                                            )}
                                                            <div className="absolute top-2 left-2 bg-black/60 backdrop-blur-md text-white text-[10px] font-bold px-2 py-1 rounded">
                                                                {storyboardLabel}
                                                            </div>
                                                        </div>

                                                        {/* Action/Video Area (Middle/Right) */}
                                                        <div className="flex-grow flex flex-col md:flex-row">
                                                            {/* Shot Details */}
                                                            <div className="p-4 flex-grow flex flex-col justify-between border-r border-line min-w-[200px]">
                                                                <div>
                                                                    <h4 className="font-bold text-fg mb-2">Shot {formatShotLabel(shot)}</h4>
                                                                    <div className="mb-2">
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
                                                                    <div className="mb-2" data-automation-id={`filming.shot.${shot.shot}.seconds`}>
                                                                        <label className="text-[10px] uppercase tracking-wider text-fg-subtle">Length</label>
                                                                        <select
                                                                            aria-label={`Seconds for shot ${formatShotLabel(shot)}`}
                                                                            value={shot.clipSeconds && getVideoDurationConfig(videoModel).supported ? String(resolveShotSeconds(videoModel, shot)) : ''}
                                                                            disabled={!getVideoDurationConfig(videoModel).supported}
                                                                            onChange={(e) => patchFilmingShot(setShotPrompts, shot.shot, { clipSeconds: e.target.value ? Number(e.target.value) : undefined })}
                                                                            className="mt-1 w-full bg-panel text-fg text-xs p-2 rounded border border-line focus:border-accent disabled:opacity-60"
                                                                        >
                                                                            <option value="">Film setting ({resolvedSeconds}s)</option>
                                                                            {getVideoDurationConfig(videoModel).options.map((seconds) => (
                                                                                <option key={seconds} value={seconds}>{seconds}s</option>
                                                                            ))}
                                                                        </select>
                                                                        {shot.clipSeconds && getVideoDurationConfig(videoModel).supported && resolveShotSeconds(videoModel, shot) !== shot.clipSeconds && (
                                                                            <p className="mt-1 text-[10px] text-warn">Planned {shot.clipSeconds}s; {modelLabel} gives {resolveShotSeconds(videoModel, shot)}s.</p>
                                                                        )}
                                                                    </div>
                                                                    <p className="text-fg-muted text-xs line-clamp-3 mb-3">{shot.description}</p>
                                                                    {geminiFilmingContextNote && (
                                                                        <div className="mb-3 rounded-md border border-accent/20 bg-accent/10 px-2 py-1 text-[10px] text-accent">
                                                                            {geminiFilmingContextNote}
                                                                        </div>
                                                                    )}
                                                                    {filmingContinuityAutoRefineNote && (
                                                                        <div className="mb-3 rounded-md border border-accent/20 bg-accent/10 px-2 py-1 text-[10px] text-accent">
                                                                            {filmingContinuityAutoRefineNote}
                                                                        </div>
                                                                    )}
                                                                    {continuityReview && (
                                                                        <div className={`mb-3 rounded-md border px-2 py-2 text-[10px] ${continuityTone.pill}`}>
                                                                            <div className="flex items-center justify-between gap-2">
                                                                                <span className="font-bold uppercase tracking-wide">Gemini Continuity Review</span>
                                                                                <span className="font-bold">{formatContinuityStatusLabel(continuityReview.status)} {continuityReview.score}%</span>
                                                                            </div>
                                                                            <div className={`mt-1 ${continuityTone.text}`}>{continuityReview.summary}</div>
                                                                            {continuityPriorityRank && continuityReview.status !== 'aligned' && (
                                                                                <div className={`mt-1 font-semibold ${continuityTone.accent}`}>
                                                                                    Re-film priority #{continuityPriorityRank}
                                                                                </div>
                                                                            )}
                                                                        </div>
                                                                    )}
                                                                    <div className="bg-panel/60 border border-line/60 rounded-lg p-3 space-y-3">
                                                                        <div className="space-y-1">
                                                                            <span className="text-[10px] uppercase tracking-wider text-fg-subtle">Prompt</span>
                                                                            <textarea
                                                                                value={shot.prompt}
                                                                                onChange={(e) => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? {
                                                                                    ...s,
                                                                                    prompt: e.target.value,
                                                                                    continuityRefinedPrompt: undefined,
                                                                                    continuityRefinementSummary: undefined,
                                                                                    continuityRefinementPasses: undefined,
                                                                                    continuityReview: undefined,
                                                                                } : s))}
                                                                                rows={2}
                                                                                className="w-full bg-panel text-accent text-xs font-mono p-2 rounded border border-accent/20 focus:border-accent"
                                                                            />
                                                                        </div>
                                                                        <div className="space-y-2">
                                                                            <div className="flex items-center justify-between">
                                                                                <span className="text-[10px] uppercase tracking-wider text-fg-subtle">Motion Prompt</span>
                                                                                {canGenerateFilming && (
                                                                                    <button
                                                                                        onClick={() => handleGenerateMotionPrompt(shot.shot)}
                                                                                        disabled={shot.motionPromptIsGenerating}
                                                                                        className="text-[10px] text-accent hover:text-accent font-semibold disabled:text-fg-subtle"
                                                                                    >
                                                                                        {shot.motionPrompt ? 'Regenerate' : 'Generate'}
                                                                                    </button>
                                                                                )}
                                                                            </div>
                                                                            <textarea
                                                                                value={shot.motionPrompt || ''}
                                                                                onChange={(e) => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? {
                                                                                    ...s,
                                                                                    motionPrompt: e.target.value,
                                                                                    filmingContinuityRefinedPrompt: undefined,
                                                                                    filmingContinuityRefinementSummary: undefined,
                                                                                    filmingContinuityRefinementPasses: undefined,
                                                                                    continuityReview: undefined,
                                                                                } : s))}
                                                                                placeholder="Edit or generate a motion prompt..."
                                                                                rows={2}
                                                                                className="w-full bg-panel text-fg text-xs p-2 rounded border border-line focus:border-accent"
                                                                            />
                                                                                {(() => {
                                                                                    const final = previewFilmingPrompt(shot);
                                                                                    return <PromptPreview modelId={videoModel} modelLabel={filmingModelOptions().find((option) => option.id === videoModel)?.label} prompt={final.prompt} kind="video" final={final} emptyHint="The motion prompt is written automatically when you film this shot; Generate above writes it now." />;
                                                                                })()}
                                                                            {shot.motionPromptIsGenerating && (
                                                                                <div className="text-[10px] text-warn">Generating motion prompt...</div>
                                                                            )}
                                                                        </div>
                                                                        <CinematicPresetPicker
                                                                            shot={shot}
                                                                            genre={storyBible.worldbuilding?.genre}
                                                                            onApply={(patch) => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? {
                                                                                ...s,
                                                                                ...patch,
                                                                                filmingContinuityRefinedPrompt: undefined,
                                                                                filmingContinuityRefinementSummary: undefined,
                                                                                filmingContinuityRefinementPasses: undefined,
                                                                                continuityReview: undefined,
                                                                            } : s))}
                                                                        />
                                                                        <details className="phase-settings" data-automation-id={`shot.${shot.shot}.filming.lens`}>
                                                                            <summary>
                                                                                <span>Lens and framing</span>
                                                                                <small>{LENS_PRESETS.find((preset) => preset.id === (shot.lensPresetId || lensPresetId))?.label || 'Auto'}</small>
                                                                            </summary>
                                                                            <div className="phase-settings__body space-y-2">
                                                                                <label className="block space-y-1">
                                                                                    <span className="text-[10px] uppercase tracking-wider text-fg-subtle">Lens</span>
                                                                                    <select
                                                                                        value={shot.lensPresetId || lensPresetId}
                                                                                        onChange={(e) => patchFilmingShot(setShotPrompts, shot.shot, { lensPresetId: e.target.value })}
                                                                                        className="w-full bg-panel text-fg text-xs p-2 rounded border border-line focus:outline-none focus:border-accent"
                                                                                        data-automation-id={`shot.${shot.shot}.filming.lens.select`}
                                                                                    >
                                                                                        {LENS_PRESETS.map((preset) => <option key={preset.id} value={preset.id}>{preset.label}</option>)}
                                                                                    </select>
                                                                                </label>
                                                                                <ShotLookPanel shot={shot} onChange={(patch) => patchFilmingShot(setShotPrompts, shot.shot, patch)} />
                                                                                <p className="pk-hint">The same values as on Storyboard. They go into the video prompt; a new lens also marks the storyboard frame as out of date.</p>
                                                                                {!(isTextOnlyVideoModel || videoModel === 'ltx-audio') && (shot.startFrameUrl || shot.imageUrl) && (
                                                                                    <p className="text-[11px] text-warn" role="note" data-automation-id={`shot.${shot.shot}.filming.lens.picture-note`}>
                                                                                        This shot starts from a picture, and the picture decides the lens look. To change it, make the storyboard frame again (or use another start picture) after choosing the lens.
                                                                                    </p>
                                                                                )}
                                                                            </div>
                                                                        </details>
                                                                        <div className="space-y-1" data-testid="hub-shot-resolution">
                                                                            <span className="text-[10px] uppercase tracking-wider text-fg-subtle">Video Resolution</span>
                                                                            <ResolutionSelect
                                                                                engineId={videoModel}
                                                                                value={shot.videoResolution}
                                                                                inheritedValue={storyBible.videoResolution ?? null}
                                                                                inheritedLabel={storyBible.videoResolution ? `Project: ${storyBible.videoResolution}` : undefined}
                                                                                ariaLabel={`Video resolution for shot ${shot.shot}`}
                                                                                onChange={(next) => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? { ...s, videoResolution: next } : s))}
                                                                                className="w-full bg-panel text-fg text-xs p-2 rounded border border-line focus:outline-none focus:border-accent"
                                                                            />
                                                                        </div>
                                                                        <ShotLimitNote note={shotLimitNote} id={`shot-${shot.shot}`} />
                                                                        <div className="space-y-1">
                                                                            <span className="text-[10px] uppercase tracking-wider text-fg-subtle">Camera Movement Preset</span>
                                                                            <select
                                                                                value={getCameraMovementPreset(shot.cameraMovementPreset) ? (shot.cameraMovementPreset || 'none') : 'none'}
                                                                                onChange={(e) => {
                                                                                    const presetId = e.target.value;
                                                                                    const preset = getCameraMovementPreset(presetId);
                                                                                    setShotPrompts(prev => prev.map(s => {
                                                                                        if (s.shot !== shot.shot) return s;
                                                                                        // Replaces the line the earlier choice added; No Movement removes it (APP-183).
                                                                                        // A second movement ("then ...") stays with the new first one; without a first movement there is no second (APP-190).
                                                                                        const keepSecond = presetId !== 'none' ? s.cameraMovementPreset2 : undefined;
                                                                                        const nextPrompt = applyCameraMovementsToPrompt(s.motionPrompt || '', preset?.prompt || '', getCameraMovementPreset(keepSecond)?.prompt || '', mergedMovementPresets(CAMERA_MOVEMENT_PRESETS, loadCustomMovements()));
                                                                                        return {
                                                                                            ...s,
                                                                                            cameraMovementPreset: presetId,
                                                                                            cameraMovementPreset2: keepSecond || undefined,
                                                                                            motionPrompt: nextPrompt,
                                                                                            filmingContinuityRefinedPrompt: undefined,
                                                                                            filmingContinuityRefinementSummary: undefined,
                                                                                            filmingContinuityRefinementPasses: undefined,
                                                                                            continuityReview: undefined,
                                                                                        };
                                                                                    }));
                                                                                }}
                                                                                className="w-full bg-panel text-fg text-xs p-2 rounded border border-line focus:border-accent"
                                                                            >
                                                                                {[...new Set(mergedMovementPresets(CAMERA_MOVEMENT_PRESETS, loadCustomMovements()).map(preset => preset.group || 'Other'))].map(groupName => (
                                                                                    <optgroup key={groupName} label={groupName}>
                                                                                        {mergedMovementPresets(CAMERA_MOVEMENT_PRESETS, loadCustomMovements()).filter(preset => (preset.group || 'Other') === groupName).map(preset => (
                                                                                            <option key={preset.id} value={preset.id} title={preset.note}>{preset.caveat ? `${preset.label} (${preset.caveat})` : preset.note ? `${preset.label} (may not work)` : preset.label}</option>
                                                                                        ))}
                                                                                    </optgroup>
                                                                                ))}
                                                                            </select>
                                                                            <MyMovementsControl
                                                                                selectedId={shot.cameraMovementPreset}
                                                                                onSelect={(presetId) => setShotPrompts(prev => prev.map(s => s.shot !== shot.shot ? s : { ...s, cameraMovementPreset: presetId, cameraMovementPreset2: presetId !== 'none' ? s.cameraMovementPreset2 : undefined, motionPrompt: applyCameraMovementsToPrompt(s.motionPrompt || '', getCameraMovementPreset(presetId)?.prompt || '', presetId !== 'none' ? (getCameraMovementPreset(s.cameraMovementPreset2)?.prompt || '') : '', mergedMovementPresets(CAMERA_MOVEMENT_PRESETS, loadCustomMovements())), filmingContinuityRefinedPrompt: undefined, filmingContinuityRefinementSummary: undefined, filmingContinuityRefinementPasses: undefined, continuityReview: undefined }))}
                                                                            />
                                                                            {shot.cameraMovementPreset && shot.cameraMovementPreset !== 'none' && getCameraMovementPreset(shot.cameraMovementPreset) && (
                                                                                <div className="space-y-1">
                                                                                    <span className="text-[10px] text-fg-subtle">Then...</span>
                                                                                    <select
                                                                                        value={getCameraMovementPreset(shot.cameraMovementPreset2) && shot.cameraMovementPreset2 !== 'none' ? (shot.cameraMovementPreset2 || '') : ''}
                                                                                        onChange={(e) => {
                                                                                            const secondId = e.target.value;
                                                                                            setShotPrompts(prev => prev.map(s => {
                                                                                                if (s.shot !== shot.shot) return s;
                                                                                                return {
                                                                                                    ...s,
                                                                                                    cameraMovementPreset2: secondId || undefined,
                                                                                                    motionPrompt: applyCameraMovementsToPrompt(s.motionPrompt || '', getCameraMovementPreset(s.cameraMovementPreset)?.prompt || '', getCameraMovementPreset(secondId)?.prompt || '', mergedMovementPresets(CAMERA_MOVEMENT_PRESETS, loadCustomMovements())),
                                                                                                    filmingContinuityRefinedPrompt: undefined,
                                                                                                    filmingContinuityRefinementSummary: undefined,
                                                                                                    filmingContinuityRefinementPasses: undefined,
                                                                                                    continuityReview: undefined,
                                                                                                };
                                                                                            }));
                                                                                        }}
                                                                                        className="w-full bg-panel text-fg text-xs p-2 rounded border border-line focus:border-accent"
                                                                                    >
                                                                                        <option value="">No second movement</option>
                                                                                        {[...new Set(mergedMovementPresets(CAMERA_MOVEMENT_PRESETS, loadCustomMovements()).filter(preset => preset.id !== 'none').map(preset => preset.group || 'Other'))].map(groupName => (
                                                                                            <optgroup key={groupName} label={groupName}>
                                                                                                {mergedMovementPresets(CAMERA_MOVEMENT_PRESETS, loadCustomMovements()).filter(preset => preset.id !== 'none' && (preset.group || 'Other') === groupName).map(preset => (
                                                                                                    <option key={preset.id} value={preset.id} title={preset.note}>{preset.caveat ? `${preset.label} (${preset.caveat})` : preset.note ? `${preset.label} (may not work)` : preset.label}</option>
                                                                                                ))}
                                                                                            </optgroup>
                                                                                        ))}
                                                                                    </select>
                                                                                    {movementPairWarnings(shot.cameraMovementPreset, shot.cameraMovementPreset2).map((note, noteIndex) => (
                                                                                        <p key={noteIndex} className="text-[10px] text-fg-subtle">{note}</p>
                                                                                    ))}
                                                                                </div>
                                                                            )}
                                                                        </div>
                                                                        <CameraAdviceNotes
                                                                            shot={shot}
                                                                            allShots={shotPrompts}
                                                                            onUseMovement={(presetId) => setShotPrompts(prev => prev.map(s => {
                                                                                if (s.shot !== shot.shot) return s;
                                                                                const keepSecond = s.cameraMovementPreset2;
                                                                                return {
                                                                                    ...s,
                                                                                    cameraMovementPreset: presetId,
                                                                                    motionPrompt: applyCameraMovementsToPrompt(s.motionPrompt || '', getCameraMovementPreset(presetId)?.prompt || '', getCameraMovementPreset(keepSecond)?.prompt || '', mergedMovementPresets(CAMERA_MOVEMENT_PRESETS, loadCustomMovements())),
                                                                                    filmingContinuityRefinedPrompt: undefined,
                                                                                    filmingContinuityRefinementSummary: undefined,
                                                                                    filmingContinuityRefinementPasses: undefined,
                                                                                    continuityReview: undefined,
                                                                                };
                                                                            }))}
                                                                        />
                                                                        <CameraFeelControls
                                                                            shot={shot}
                                                                            genre={storyBible.worldbuilding?.genre}
                                                                            behavior={storyBible.creativeDNA?.cameraBehavior}
                                                                            onChange={(patch) => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? { ...s, ...patch } : s))}
                                                                        />
                                                                        <div className="space-y-2">
                                                                            <div className="flex items-center justify-between">
                                                                                <span className="text-[10px] uppercase tracking-wider text-fg-subtle">Frame Guides</span>
                                                                                {!supportsFrameGuides && (
                                                                                    <span className="text-[10px] text-fg-subtle">Not used by this model</span>
                                                                                )}
                                                                            </div>
                                                                            <div className="grid grid-cols-2 gap-2">
                                                                                <div className="space-y-1">
                                                                                    <div className="flex items-center justify-between">
                                                                                        <span className="text-[10px] text-fg-subtle">Start Frame</span>
                                                                                        <div className="flex items-center gap-2">
                                                                                            <input
                                                                                                id={startFrameUploadId}
                                                                                                type="file"
                                                                                                accept="image/*"
                                                                                                className="hidden"
                                                                                                onChange={(e) => {
                                                                                                    const file = e.target.files?.[0];
                                                                                                    if (!file) return;
                                                                                                    const url = URL.createObjectURL(file);
                                                                                                    setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? { ...s, ...ownStartFramePatch(s, url, storyBible.frameMode) } : s));
                                                                                                    if (e.currentTarget) e.currentTarget.value = '';
                                                                                                }}
                                                                                            />
                                                                                            <button
                                                                                                onClick={() => document.getElementById(startFrameUploadId)?.click()}
                                                                                                className="text-[10px] text-accent hover:text-accent font-semibold"
                                                                                            >
                                                                                                {shot.startFrameUrl ? 'Replace' : 'Upload'}
                                                                                            </button>
                                                                                            {shot.startFrameUrl && (
                                                                                                <button
                                                                                                    onClick={() => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? { ...s, ...unchainedPatch(s), startFrameUrl: undefined, frameChain: s.frameChain === 'pinned' ? undefined : s.frameChain } : s))}
                                                                                                    className="text-[10px] text-fg-muted hover:text-fg"
                                                                                                >
                                                                                                    Clear
                                                                                                </button>
                                                                                            )}
                                                                                        </div>
                                                                                    </div>
                                                                                    {shot.startFrameUrl ? (
                                                                                        <img
                                                                                            src={shot.startFrameUrl}
                                                                                            className="h-16 w-full rounded border border-line object-cover"
                                                                                            alt={`Shot ${formatShotLabel(shot)} start frame`}
                                                                                            onDoubleClick={() => setFullResView({ url: shot.startFrameUrl!, title: `Shot ${formatShotLabel(shot)} Start Frame` })}
                                                                                        />
                                                                                    ) : (
                                                                                        <div className="h-16 w-full rounded border border-dashed border-line text-[10px] text-fg-subtle flex items-center justify-center">
                                                                                            Optional start frame
                                                                                        </div>
                                                                                    )}
                                                                                </div>
                                                                                <div className="space-y-1">
                                                                                    <div className="flex items-center justify-between">
                                                                                        <span className="text-[10px] text-fg-subtle">End Frame</span>
                                                                                        <div className="flex items-center gap-2">
                                                                                            <input
                                                                                                id={endFrameUploadId}
                                                                                                type="file"
                                                                                                accept="image/*"
                                                                                                className="hidden"
                                                                                                onChange={(e) => {
                                                                                                    const file = e.target.files?.[0];
                                                                                                    if (!file) return;
                                                                                                    const url = URL.createObjectURL(file);
                                                                                                    setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? { ...s, endFrameUrl: url } : s));
                                                                                                    if (e.currentTarget) e.currentTarget.value = '';
                                                                                                }}
                                                                                            />
                                                                                            <button
                                                                                                onClick={() => document.getElementById(endFrameUploadId)?.click()}
                                                                                                className="text-[10px] text-accent hover:text-accent font-semibold"
                                                                                            >
                                                                                                {shot.endFrameUrl ? 'Replace' : 'Upload'}
                                                                                            </button>
                                                                                            {shot.endFrameUrl && (
                                                                                                <button
                                                                                                    onClick={() => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? { ...s, endFrameUrl: undefined } : s))}
                                                                                                    className="text-[10px] text-fg-muted hover:text-fg"
                                                                                                >
                                                                                                    Clear
                                                                                                </button>
                                                                                            )}
                                                                                        </div>
                                                                                    </div>
                                                                                    {shot.endFrameUrl ? (
                                                                                        <img
                                                                                            src={shot.endFrameUrl}
                                                                                            className="h-16 w-full rounded border border-line object-cover"
                                                                                            alt={`Shot ${formatShotLabel(shot)} end frame`}
                                                                                            onDoubleClick={() => setFullResView({ url: shot.endFrameUrl!, title: `Shot ${formatShotLabel(shot)} End Frame` })}
                                                                                        />
                                                                                    ) : (
                                                                                        <div className="h-16 w-full rounded border border-dashed border-line text-[10px] text-fg-subtle flex items-center justify-center">
                                                                                            Optional end frame
                                                                                        </div>
                                                                                    )}
                                                                                </div>
                                                                            </div>
                                                                            <p className="text-[10px] text-fg-subtle">
                                                                                Start frame is used as the base image. End frame is stored for review and applied when supported.
                                                                            </p>
                                                                            <FrameChainControls shot={shot} shots={shotPrompts} mode={storyBible.frameMode} formatShotLabel={formatShotLabel} setShotPrompts={setShotPrompts} />
                                                                            {supportsStoryboardMultiFramePanel && (
                                                                                <div className="rounded-lg border border-accent/20 bg-accent/5 p-3 space-y-3">
                                                                                    <div className="flex items-center justify-between gap-3">
                                                                                        <div>
                                                                                            <div className="text-[10px] uppercase tracking-wider text-accent font-bold">{multiFramePanelLabel}</div>
                                                                                            <p className="text-[10px] text-fg-muted mt-1">
                                                                                                {multiFramePanelDescription}
                                                                                            </p>
                                                                                        </div>
                                                                                        <button
                                                                                            type="button"
                                                                                            onClick={() => handleOpenKlingMultiFramePanel(shot.shot)}
                                                                                            className="text-[10px] px-2.5 py-1 rounded bg-card text-fg hover:bg-raised"
                                                                                        >
                                                                                            {isKlingPanelBuilderOpen ? 'Hide Builder' : 'Open Builder'}
                                                                                        </button>
                                                                                    </div>
                                                                                    {isKlingPanelBuilderOpen && (
                                                                                        klingMultiFrameSourceShots.length > 0 ? (
                                                                                            <>
                                                                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                                                                                    {normalizedMultiFrameShotNumbers.map((sourceShotNumber, slotIndex) => {
                                                                                                        const slotShot = typeof sourceShotNumber === 'number'
                                                                                                            ? klingMultiFrameSourceMap.get(sourceShotNumber) || null
                                                                                                            : null;
                                                                                                        const slotUrl = getShotFrameGuideSourceUrl(slotShot);
                                                                                                        const slotName = ['Top Left', 'Top Right', 'Bottom Left', 'Bottom Right'][slotIndex] || `Slot ${slotIndex + 1}`;
                                                                                                        return (
                                                                                                            <div key={`${shot.shot}-kling-panel-slot-${slotIndex}`} className="rounded-lg border border-line bg-surface/50 p-2 space-y-2">
                                                                                                                <div className="flex items-center justify-between">
                                                                                                                    <span className="text-[10px] uppercase tracking-wider text-fg-subtle">{slotName}</span>
                                                                                                                    {slotShot && (
                                                                                                                        <span className="text-[10px] text-fg-muted">Shot {formatShotLabel(slotShot)}</span>
                                                                                                                    )}
                                                                                                                </div>
                                                                                                                {slotUrl ? (
                                                                                                                    <img
                                                                                                                        src={slotUrl}
                                                                                                                        className="h-20 w-full rounded border border-line object-cover"
                                                                                                                        alt={`${slotName} source`}
                                                                                                                    />
                                                                                                                ) : (
                                                                                                                    <div className="h-20 w-full rounded border border-dashed border-line flex items-center justify-center text-[10px] text-fg-subtle">
                                                                                                                        Select a shot source
                                                                                                                    </div>
                                                                                                                )}
                                                                                                                <select
                                                                                                                    value={sourceShotNumber ?? ''}
                                                                                                                    onChange={(e) => {
                                                                                                                        const nextValue = e.target.value ? Number(e.target.value) : null;
                                                                                                                        updateShotKlingMultiFrameSlot(
                                                                                                                            shot.shot,
                                                                                                                            slotIndex,
                                                                                                                            typeof nextValue === 'number' && Number.isFinite(nextValue) ? nextValue : null
                                                                                                                        );
                                                                                                                    }}
                                                                                                                    className="w-full bg-panel text-fg text-xs p-2 rounded border border-line focus:border-accent"
                                                                                                                >
                                                                                                                    <option value="">Select shot...</option>
                                                                                                                    {klingMultiFrameSourceShots.map((candidate) => (
                                                                                                                        <option key={`${shot.shot}-kling-panel-source-${candidate.shot}`} value={candidate.shot}>
                                                                                                                            Shot {formatShotLabel(candidate)}{candidate.description ? ` · ${candidate.description.slice(0, 36)}` : ''}
                                                                                                                        </option>
                                                                                                                    ))}
                                                                                                                </select>
                                                                                                            </div>
                                                                                                        );
                                                                                                    })}
                                                                                                </div>
                                                                                                <div className="flex flex-wrap items-center gap-2">
                                                                                                    <button
                                                                                                        type="button"
                                                                                                        onClick={() => handleAutofillKlingMultiFramePanel(shot.shot)}
                                                                                                        className="text-[10px] px-2.5 py-1 rounded bg-card text-fg hover:bg-raised"
                                                                                                    >
                                                                                                        Current + Nearby
                                                                                                    </button>
                                                                                                    <button
                                                                                                        type="button"
                                                                                                        onClick={() => handleBuildKlingMultiFramePanel(shot.shot)}
                                                                                                        disabled={isBuildingKlingPanel}
                                                                                                        className="text-[10px] px-2.5 py-1 rounded bg-action text-white hover:brightness-110 disabled:bg-raised"
                                                                                                    >
                                                                                                        {isBuildingKlingPanel ? 'Building Panel...' : 'Build 2x2 Panel'}
                                                                                                    </button>
                                                                                                    <button
                                                                                                        type="button"
                                                                                                        onClick={() => setShotPrompts((prev) => prev.map((entry) => (
                                                                                                            entry.shot === shot.shot
                                                                                                                ? { ...entry, multiFrameShotNumbers: normalizeKlingMultiFrameShotNumbers() }
                                                                                                                : entry
                                                                                                        )))}
                                                                                                        className="text-[10px] px-2.5 py-1 rounded bg-panel text-fg-muted hover:bg-card"
                                                                                                    >
                                                                                                        Clear Slots
                                                                                                    </button>
                                                                                                </div>
                                                                                                <p className="text-[10px] text-fg-subtle">
                                                                                                    Panel order is top-left, top-right, bottom-left, bottom-right. Building the panel overwrites the Start Frame above.
                                                                                                </p>
                                                                                            </>
                                                                                        ) : (
                                                                                            <div className="text-[10px] text-fg-subtle">
                                                                                                Generate or upload storyboard frames first. The builder only lists shots that already have an image, start frame, or sketch.
                                                                                            </div>
                                                                                        )
                                                                                    )}
                                                                                </div>
                                                                            )}
                                                                        </div>
                                                                        {(videoModel === 'kling-motion' || videoModel === 'kling-o3-pro-fal' || (videoModel === 'seedance-2-omni-fal' || videoModel === 'seedance-25-ref-fal')) && (
                                                                            <div className="space-y-2">
                                                                                <div className="flex items-center justify-between">
                                                                                    <span className="text-[10px] uppercase tracking-wider text-fg-subtle">
                                                                                        {(videoModel === 'seedance-2-omni-fal' || videoModel === 'seedance-25-ref-fal') ? 'Reference Video' : 'Motion Reference Video'}
                                                                                    </span>
                                                                                    <div className="flex items-center gap-2">
                                                                                        <button
                                                                                            type="button"
                                                                                            onClick={async () => {
                                                                                                try {
                                                                                                    const result = await handleSuggestGeminiFilmingContextForShot(shot.shot);
                                                                                                    setError(null);
                                                                                                    if (result.addedCount > 0) {
                                                                                                        pushUiStatus(`Shot ${formatShotLabel(shot)}: added ${result.addedCount} Gemini filming image reference(s).`);
                                                                                                    } else {
                                                                                                        pushUiStatus(`Shot ${formatShotLabel(shot)}: Gemini filming context refreshed.`);
                                                                                                    }
                                                                                                } catch (contextError) {
                                                                                                    const message = contextError instanceof Error ? contextError.message : 'Gemini filming context failed.';
                                                                                                    setError(message);
                                                                                                }
                                                                                            }}
                                                                                            disabled={geminiFilmingContextShotId === shot.shot || !isGeminiEmbedding2Configured()}
                                                                                            className="text-[10px] text-accent hover:text-accent font-semibold disabled:text-fg-subtle"
                                                                                        >
                                                                                            {geminiFilmingContextShotId === shot.shot ? 'Matching...' : 'Gemini Context'}
                                                                                        </button>
                                                                                        <input
                                                                                            id={motionRefUploadId}
                                                                                            type="file"
                                                                                            accept="video/*"
                                                                                            className="hidden"
                                                                                            onChange={(e) => {
                                                                                                const file = e.target.files?.[0];
                                                                                                if (!file) return;
                                                                                                const url = URL.createObjectURL(file);
                                                                                                setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? { ...s, motionReferenceUrl: url } : s));
                                                                                                if (e.currentTarget) e.currentTarget.value = '';
                                                                                            }}
                                                                                        />
                                                                                        <button
                                                                                            onClick={() => document.getElementById(motionRefUploadId)?.click()}
                                                                                            className="text-[10px] text-accent hover:text-accent font-semibold"
                                                                                        >
                                                                                            {shot.motionReferenceUrl ? 'Replace' : 'Upload'}
                                                                                        </button>
                                                                                        {shot.motionReferenceUrl && (
                                                                                            <button
                                                                                                onClick={() => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? { ...s, motionReferenceUrl: undefined } : s))}
                                                                                                className="text-[10px] text-fg-muted hover:text-fg"
                                                                                            >
                                                                                                Clear
                                                                                            </button>
                                                                                        )}
                                                                                    </div>
                                                                                </div>
                                                                                {shot.motionReferenceUrl ? (
                                                                                    <video src={shot.motionReferenceUrl} controls className="w-full h-20 rounded border border-line object-cover" />
                                                                                ) : (
                                                                                    <div className="w-full h-20 rounded border border-dashed border-line flex items-center justify-center text-[10px] text-fg-subtle">
                                                                                        {videoModel === 'kling-motion'
                                                                                            ? 'Reference video required for motion control'
                                                                                            : (videoModel === 'seedance-2-omni-fal' || videoModel === 'seedance-25-ref-fal')
                                                                                                ? 'Optional extra video reference for Seedance Omni'
                                                                                                : (klingUseReferenceVideoForO3 ? 'Reference video required for Kling O3 mode' : 'Optional reference video for Kling O3')}
                                                                                    </div>
                                                                                )}
                                                                                {!shot.motionReferenceUrl && hasImplicitMotionRef && (
                                                                                    <div className="rounded-md border border-accent/20 bg-accent/10 px-2 py-1 text-[10px] text-accent">
                                                                                        Gemini can auto-supply a ranked prior-shot video reference for this render.
                                                                                    </div>
                                                                                )}
                                                                                {videoModel === 'kling-motion' && (
                                                                                    <>
                                                                                        <div className="grid grid-cols-2 gap-2">
                                                                                            <div>
                                                                                                <span className="text-[10px] uppercase tracking-wider text-fg-subtle">Mode</span>
                                                                                                <select
                                                                                                    value={shot.motionControlMode || 'std'}
                                                                                                    onChange={(e) => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? { ...s, motionControlMode: e.target.value as 'std' | 'pro' } : s))}
                                                                                                    className="w-full bg-panel text-fg text-xs p-2 rounded border border-line focus:border-accent"
                                                                                                >
                                                                                                    <option value="std">Standard</option>
                                                                                                    <option value="pro">Pro</option>
                                                                                                </select>
                                                                                            </div>
                                                                                            <div>
                                                                                                <span className="text-[10px] uppercase tracking-wider text-fg-subtle">Character Orientation</span>
                                                                                                <select
                                                                                                    value={shot.motionControlOrientation || 'image'}
                                                                                                    onChange={(e) => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? { ...s, motionControlOrientation: e.target.value as 'image' | 'video' } : s))}
                                                                                                    className="w-full bg-panel text-fg text-xs p-2 rounded border border-line focus:border-accent"
                                                                                                >
                                                                                                    <option value="image">Match Image</option>
                                                                                                    <option value="video">Match Video</option>
                                                                                                </select>
                                                                                            </div>
                                                                                        </div>
                                                                                        <label className="flex items-center gap-2 text-[10px] uppercase tracking-wider text-fg-subtle">
                                                                                            <input
                                                                                                type="checkbox"
                                                                                                checked={shot.motionControlKeepSound ?? false}
                                                                                                onChange={(e) => setShotPrompts(prev => prev.map(s => s.shot === shot.shot ? { ...s, motionControlKeepSound: e.target.checked } : s))}
                                                                                            />
                                                                                            Keep reference audio
                                                                                        </label>
                                                                                    </>
                                                                                )}
                                                                            </div>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                                <div className="mt-4">
                                                                    <ShotRunControls kind="video" shot={shot.shot} running={Boolean(shot.isFilming)} batch={filmingBatch} className="mb-2" />
                                                                    {shot.isFilming ? (
                                                                        <div className="flex items-center gap-2 text-warn text-xs font-bold animate-pulse">
                                                                            <div className="w-2 h-2 bg-yellow-400 rounded-full"></div>
                                                                            Filming in progress...
                                                                        </div>
                                                                    ) : shot.videoUrl ? (
                                                                        <div className="flex items-center gap-2 text-success text-xs font-bold">
                                                                            <div className="w-2 h-2 bg-green-400 rounded-full"></div>
                                                                            Filming Complete
                                                                        </div>
                                                                    ) : !isReadyToFilm ? (
                                                                        <div className="flex items-center gap-2 text-fg-subtle text-xs font-bold">
                                                                            <div className="w-2 h-2 bg-line-strong rounded-full"></div>
                                                                            Missing required inputs
                                                                        </div>
                                                                    ) : (
                                                                        <div className="flex items-center gap-2 text-fg-subtle text-xs font-bold">
                                                                            <div className="w-2 h-2 bg-line-strong rounded-full"></div>
                                                                            Ready to Film
                                                                        </div>
                                                                    )}
                                                                    <div className="mt-2 flex items-center gap-2">
                                                                        <input
                                                                            id={`attach-existing-clip-${shot.shot}`}
                                                                            type="file"
                                                                            accept="video/*"
                                                                            className="hidden"
                                                                            onChange={(event) => {
                                                                                const file = event.target.files?.[0];
                                                                                event.currentTarget.value = '';
                                                                                if (file) void handleAttachExistingClip(shot.shot, file);
                                                                            }}
                                                                        />
                                                                        <button
                                                                            type="button"
                                                                            className="text-[10px] text-accent hover:text-accent font-semibold"
                                                                            onClick={() => document.getElementById(`attach-existing-clip-${shot.shot}`)?.click()}
                                                                        >
                                                                            {shot.videoUrl ? 'Attach another existing clip' : 'Attach existing clip'}
                                                                        </button>
                                                                        <span className="text-[10px] text-fg-subtle">Copies into the project; no generation or approval change.</span>
                                                                        {!shot.isFilming && <ShotLipSyncButton shot={shot} setShotPrompts={setShotPrompts} />}
                                                                    </div>
                                                                </div>
                                                                {shot.videoUrl && !shot.isFilming && (
                                                                    <ShotTakeReviewPanel
                                                                        shot={shot}
                                                                        running={videoReviewRunningShots.includes(shot.shot)}
                                                                        onReview={({ compareVersions, force }) => { void handleReviewShotVideos([shot.shot], { compareVersions, force }); }}
                                                                        onUseTake={(url) => selectShotTake(shot.shot, url)}
                                                                        onApplyFix={(fix) => appendToMotionPrompt(shot.shot, fix)}
                                                                    />
                                                                )}
                                                            </div>

                                                            {/* Video Result / Action Button */}
                                                            <div className="w-full md:w-1/2 bg-black relative flex items-center justify-center">
                                                                {shot.videoUrl ? (
                                                                    <div className="w-full h-full relative group">
                                                                        <ClipVideo src={shot.videoUrl} controls className="w-full h-full object-cover" shotLabel={`Shot ${shot.shot}`} />
                                                                        <div className="absolute top-2 right-2 bg-danger-fill text-white text-[10px] font-bold px-2 py-0.5 rounded animate-pulse pointer-events-none">REC</div>
                                                                        <div className="absolute top-9 left-2 z-10 flex gap-1">
                                                                            {(['Large view', 'Compare takes'] as const).map((label) => (
                                                                                <ShotTakesButton key={label} shot={shot} kind="video" compare={label === 'Compare takes'} label={label} className="text-[10px] font-bold px-2 py-0.5 rounded bg-black/60 text-white" onUse={(url) => setShotPrompts((previous) => previous.map((entry) => (entry.shot === shot.shot ? withTakeInUse(entry, 'video', url) : entry)))} />
                                                                            ))}
                                                                        </div>
                                                                        {(shot.videoVersions?.length ?? 0) > 1 && (
                                                                            <div className="absolute top-2 left-2 flex items-center gap-1 bg-black/60 backdrop-blur-md rounded-md border border-fg/10 p-0.5 z-10">
                                                                                <button
                                                                                    onClick={() => setShotPrompts(prev => prev.map(s => {
                                                                                        if (s.shot !== shot.shot) return s;
                                                                                        const versions = s.videoVersions || [];
                                                                                        const idx = s.selectedVideoIndex ?? versions.length - 1;
                                                                                        const newIdx = Math.max(0, idx - 1);
                                                                                        return { ...s, selectedVideoIndex: newIdx, videoUrl: versions[newIdx] };
                                                                                    }))}
                                                                                    disabled={(shot.selectedVideoIndex ?? (shot.videoVersions!.length - 1)) === 0}
                                                                                    className="p-1 hover:text-fg text-fg-muted disabled:opacity-30"
                                                                                >
                                                                                    <ChevronLeftIcon className="w-3 h-3" />
                                                                                </button>
                                                                                <span className="text-[10px] font-bold text-fg-muted min-w-[20px] text-center">
                                                                                    v{(shot.selectedVideoIndex ?? (shot.videoVersions!.length - 1)) + 1}
                                                                                </span>
                                                                                <button
                                                                                    onClick={() => setShotPrompts(prev => prev.map(s => {
                                                                                        if (s.shot !== shot.shot) return s;
                                                                                        const versions = s.videoVersions || [];
                                                                                        const idx = s.selectedVideoIndex ?? versions.length - 1;
                                                                                        const newIdx = Math.min(versions.length - 1, idx + 1);
                                                                                        return { ...s, selectedVideoIndex: newIdx, videoUrl: versions[newIdx] };
                                                                                    }))}
                                                                                    disabled={(shot.selectedVideoIndex ?? (shot.videoVersions!.length - 1)) === shot.videoVersions!.length - 1}
                                                                                    className="p-1 hover:text-fg text-fg-muted disabled:opacity-30"
                                                                                >
                                                                                    <ChevronRightIcon className="w-3 h-3" />
                                                                                </button>
                                                                            </div>
                                                                        )}
                                                                        {canGenerateFilming && (
                                                                            <button
                                                                                onClick={() => handleGenerateShotVideo(shot.shot)}
                                                                                disabled={!isReadyToFilm}
                                                                                title={withShotLimitNote('Film this shot again.', shotLimitNote)}
                                                                                className="absolute bottom-2 right-2 bg-card/80 hover:brightness-110 disabled:bg-card/80 text-fg text-xs px-3 py-1 rounded backdrop-blur opacity-0 group-hover:opacity-100 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed"
                                                                            >
                                                                                Re-Film
                                                                            </button>
                                                                        )}
                                                                    </div>
                                                                ) : (
                                                                    <div className="w-full h-full flex flex-col items-center justify-center bg-panel/50 p-6">
                                                                        {shot.isFilming ? (
                                                                            <div className="flex flex-col items-center">
                                                                                <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-accent mb-2"></div>
                                                                                <span className="text-xs text-accent font-mono">Generative Video Rendering...</span>
                                                                            </div>
                                                                        ) : (
                                                                            canGenerateFilming ? (
                                                                                <button
                                                                                    onClick={() => handleGenerateShotVideo(shot.shot)}
                                                                                    disabled={!isReadyToFilm}
                                                                                    title={withShotLimitNote('Film this shot.', shotLimitNote)}
                                                                                    className="group flex flex-col items-center gap-2 text-fg-subtle hover:text-fg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                                                                >
                                                                                    <div className="w-16 h-16 rounded-full border-2 border-line-strong group-hover:border-accent flex items-center justify-center transition-all group-hover:scale-110 group-hover:shadow-lg group-hover:shadow-indigo-500/20">
                                                                                        <CameraIcon className="w-8 h-8" />
                                                                                    </div>
                                                                                    <span className="text-sm font-bold">Film Shot</span>
                                                                                </button>
                                                                            ) : null
                                                                        )}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                );
                                            })(focusedFilmingShot) : null}
                                            </aside>
                                            </>
                                        ) : (
                                            <div className="col-span-full flex flex-col items-center justify-center py-24 text-fg-subtle">
                                                <FilmIcon className="w-24 h-24 mb-4 opacity-20" />
                                                <p className="text-lg">No shots match this persona filter.</p>
                                                <p className="text-sm">Switch to "All Personas" to see the full list.</p>
                                            </div>
                                        )
                                    ) : (
                                        <div className="col-span-full flex flex-col items-center justify-center py-24 text-fg-subtle">
                                            <FilmIcon className="w-24 h-24 mb-4 opacity-20" />
                                            <p className="text-lg">No storyboard shots available.</p>
                                            <p className="text-sm">Complete the storyboard phase first.</p>
                                        </div>
                                    )}
                                </div>
                            </div>
);
};

export default FilmingPhase;
