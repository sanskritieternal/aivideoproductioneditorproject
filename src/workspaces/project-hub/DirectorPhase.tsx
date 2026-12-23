// Extracted from ProjectHubWorkspace.tsx (audit A-007, L-19): the DirectorPhase block of the render. Everything it reads comes in as props.
import { formatDayTime } from '../../utils/formatDay';
import { generateVeoStudioImage, getVeoStudioJobSummary } from '../../services/veoStudioImage';
import { useModelPrefs } from '../../components/ModelPicker';
import { isModelOptionVisible } from '../../services/modelPrefs';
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
import { ActionBar, EmptyState, SplitWithInspector } from '../../components/calm/CalmParts';
import './pipelineB.css';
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

export type DirectorPhaseProps = {
  activeDirectorSnapshotId: string;
  apiKeyReady: boolean;
  applyDirectorTranscriptToScript: (mode: "replace" | "append") => void;
  canRunDirector: boolean;
  detectedScriptSceneCount: number;
  directorAudioInputRef: React.MutableRefObject<HTMLInputElement>;
  directorAudioSourceName: string;
  directorAudioStatus: string;
  directorAudioTranscript: string;
  directorPersona: string;
  directorPersonas: DirectorPersona[];
  directorPlanInputRef: React.MutableRefObject<HTMLInputElement>;
  directorSceneListInput: string;
  directorSceneRangeEnd: string;
  directorSceneRangeStart: string;
  directorSceneScope: { isScoped: boolean; scopedScript: string; selectedSceneNumbers: number[]; localToGlobalSceneMap: Map<number, number>; summary: string; parseError: string | null; };
  directorSceneSelectionEnabled: boolean;
  directorSceneTargetMode: DirectorSceneTargetMode;
  directorSnapshotName: string;
  directorStoryboardSnapshots: DirectorStoryboardSnapshot[];
  directorTreatment: DirectorTreatment;
  handleApplyDirectorToStoryboard: (explicitTreatment?: DirectorTreatment | unknown) => { shotCount: number; pending?: undefined; } | { shotCount: number; pending: boolean; };
  handleDeleteDirectorSnapshot: (snapshotId: string) => void;
  handleDirectorAudioUpload: (e: React.ChangeEvent<HTMLInputElement>) => Promise<void>;
  handleDirectorPlanImport: (event: React.ChangeEvent<HTMLInputElement>) => Promise<void>;
  handleLoadDirectorSnapshot: (snapshotId: string) => void;
  handleRunDirector: (runOptions?: { background?: boolean; onProgress?: (message: string) => void; }) => Promise<DirectorTreatment>;
  handleSaveCurrentDirectorSnapshot: () => void;
  handleUseMissingShotSceneScope: () => void;
  isDirecting: boolean;
  isDirectorAudioTranscribing: boolean;
  missingStoryboardSceneNumbers: number[];
  setActiveDirectorSnapshotId: React.Dispatch<React.SetStateAction<string>>;
  setDirectorAudioSourceName: React.Dispatch<React.SetStateAction<string>>;
  setDirectorAudioStatus: React.Dispatch<React.SetStateAction<string>>;
  setDirectorAudioTranscript: React.Dispatch<React.SetStateAction<string>>;
  setDirectorPersona: React.Dispatch<React.SetStateAction<string>>;
  setDirectorSceneListInput: React.Dispatch<React.SetStateAction<string>>;
  setDirectorSceneRangeEnd: React.Dispatch<React.SetStateAction<string>>;
  setDirectorSceneRangeStart: React.Dispatch<React.SetStateAction<string>>;
  setDirectorSceneTargetMode: React.Dispatch<React.SetStateAction<DirectorSceneTargetMode>>;
  setDirectorSnapshotName: React.Dispatch<React.SetStateAction<string>>;
  setDirectorTreatment: React.Dispatch<React.SetStateAction<DirectorTreatment>>;
  setIsDirectorVoiceOpen: React.Dispatch<React.SetStateAction<boolean>>;
  updateBible: (updates: Partial<StoryBible>) => void;
};

const DirectorPhase: React.FC<DirectorPhaseProps> = ({
  activeDirectorSnapshotId,
  apiKeyReady,
  applyDirectorTranscriptToScript,
  canRunDirector,
  detectedScriptSceneCount,
  directorAudioInputRef,
  directorAudioSourceName,
  directorAudioStatus,
  directorAudioTranscript,
  directorPersona,
  directorPersonas,
  directorPlanInputRef,
  directorSceneListInput,
  directorSceneRangeEnd,
  directorSceneRangeStart,
  directorSceneScope,
  directorSceneSelectionEnabled,
  directorSceneTargetMode,
  directorSnapshotName,
  directorStoryboardSnapshots,
  directorTreatment,
  handleApplyDirectorToStoryboard,
  handleDeleteDirectorSnapshot,
  handleDirectorAudioUpload,
  handleDirectorPlanImport,
  handleLoadDirectorSnapshot,
  handleRunDirector,
  handleSaveCurrentDirectorSnapshot,
  handleUseMissingShotSceneScope,
  isDirecting,
  isDirectorAudioTranscribing,
  missingStoryboardSceneNumbers,
  setActiveDirectorSnapshotId,
  setDirectorAudioSourceName,
  setDirectorAudioStatus,
  setDirectorAudioTranscript,
  setDirectorPersona,
  setDirectorSceneListInput,
  setDirectorSceneRangeEnd,
  setDirectorSceneRangeStart,
  setDirectorSceneTargetMode,
  setDirectorSnapshotName,
  setDirectorTreatment,
  setIsDirectorVoiceOpen,
  updateBible,
}) => (
<div className="pp-page">
                                {!canRunDirector ? (
                                    <EmptyState title="AI Director Mode is disabled" text="AI Director Mode is disabled for this integration." />
                                ) : (
                                    <>
<ActionBar title="AI Director Mode" hint="Turn your script into a shot list with cinematic direction.">
                                                {isDirecting && PIPELINE_TEXT_PROVIDERS.find((provider) => provider.id === getResolvedPipelineTextSelection().selection.providerId)?.cancellation && (
                                                    <button type="button" className="app-button app-danger" onClick={() => { void cancelActivePipelineTextRequests(); }}>
                                                        Cancel text request
                                                    </button>
                                                )}
                                                <input ref={directorPlanInputRef} type="file" accept=".json,application/json" className="hidden" onChange={handleDirectorPlanImport} />
                                                <button
                                                    type="button"
                                                    onClick={() => directorPlanInputRef.current?.click()}
                                                    className="app-button app-secondary"
                                                    title="Import and validate a JSON shot plan without calling a model"
                                                >
                                                    Import plan
                                                </button>
                                                <div className="pp-field">
                                                    <select
                                                        value={directorPersona}
                                                        onChange={(e) => {
                                                            const next = e.target.value;
                                                            setDirectorPersona(next);
                                                            updateBible({ directorPersona: next });
                                                        }}
                                                        className="app-input" aria-label="Director persona"
                                                    >
                                                        {directorPersonas.map((persona) => (
                                                            <option key={persona.id} value={persona.id}>{persona.label}</option>
                                                        ))}
                                                    </select>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => setIsDirectorVoiceOpen(true)}
                                                    disabled={!apiKeyReady}
                                                    className="app-button app-secondary"
                                                >
                                                    <AudioIcon className="w-4 h-4" />
                                                    Talk to Director
                                                </button>
                                                {!directorTreatment ? (
                                                    <button
                                                        onClick={() => { void handleRunDirector(); }}
                                                        disabled={isDirecting}
                                                        className="app-button app-primary"
                                                    >
                                                        {isDirecting ? (
                                                            <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent"></div>
                                                        ) : (
                                                            <MagicWandIcon className="w-5 h-5" />
                                                        )}
                                                        {isDirecting
                                                            ? 'Analyzing...'
                                                            : (directorSceneSelectionEnabled && directorSceneScope.isScoped
                                                                ? 'Auto-Direct Selected Scenes'
                                                                : 'Auto-Direct Scenes')}
                                                    </button>
                                                ) : (
                                                    <>
                                                        <button
                                                            onClick={handleSaveCurrentDirectorSnapshot}
                                                            className="app-button app-secondary"
                                                        >
                                                            Save
                                                        </button>
                                                        <button
                                                            onClick={handleApplyDirectorToStoryboard}
                                                            className="app-button app-primary"
                                                        >
                                                            <GridIcon className="w-5 h-5" /> {directorSceneScope.isScoped ? `Apply to ${directorSceneScope.summary}` : 'Apply to Storyboard'}
                                                        </button>
                                                    </>
                                                )}
</ActionBar>

                                        {directorSceneSelectionEnabled && (
                                            <div className="pp-scope">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className="text-[11px] uppercase tracking-wider text-fg-muted">Storyboard Scope</span>
                                                    <button
                                                        type="button"
                                                        onClick={() => setDirectorSceneTargetMode('all')}
                                                        className={`text-xs px-3 py-1 rounded border ${directorSceneTargetMode === 'all' ? 'bg-accent-fill/80 text-white border-accent' : 'bg-panel text-fg-muted border-line hover:border-line-strong'}`}
                                                    >
                                                        All
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setDirectorSceneTargetMode('range')}
                                                        className={`text-xs px-3 py-1 rounded border ${directorSceneTargetMode === 'range' ? 'bg-accent-fill/80 text-white border-accent' : 'bg-panel text-fg-muted border-line hover:border-line-strong'}`}
                                                    >
                                                        Range
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setDirectorSceneTargetMode('list')}
                                                        className={`text-xs px-3 py-1 rounded border ${directorSceneTargetMode === 'list' ? 'bg-accent-fill/80 text-white border-accent' : 'bg-panel text-fg-muted border-line hover:border-line-strong'}`}
                                                    >
                                                        List
                                                    </button>
                                                    <span className="text-[11px] text-fg-subtle ml-auto">{detectedScriptSceneCount} scenes detected</span>
                                                </div>
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={handleUseMissingShotSceneScope}
                                                        className="text-xs px-3 py-1 rounded border bg-panel text-success border-success/60 hover:border-success"
                                                    >
                                                        Missing Shots
                                                    </button>
                                                    <span className="text-[11px] text-fg-subtle">
                                                        {missingStoryboardSceneNumbers.length > 0
                                                            ? `${missingStoryboardSceneNumbers.length} scenes without shots`
                                                            : 'All detected scenes already covered'}
                                                    </span>
                                                </div>

                                                {directorSceneTargetMode === 'range' && (
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <input
                                                            type="number"
                                                            min={1}
                                                            max={Math.max(1, detectedScriptSceneCount)}
                                                            value={directorSceneRangeStart}
                                                            onChange={(e) => setDirectorSceneRangeStart(e.target.value)}
                                                            className="w-24 bg-card border border-line rounded px-2 py-1 text-xs text-fg"
                                                        />
                                                        <span className="text-xs text-fg-muted">to</span>
                                                        <input
                                                            type="number"
                                                            min={1}
                                                            max={Math.max(1, detectedScriptSceneCount)}
                                                            value={directorSceneRangeEnd}
                                                            onChange={(e) => setDirectorSceneRangeEnd(e.target.value)}
                                                            className="w-24 bg-card border border-line rounded px-2 py-1 text-xs text-fg"
                                                        />
                                                        <span className="text-[11px] text-fg-subtle">Example: 12 to 34</span>
                                                    </div>
                                                )}

                                                {directorSceneTargetMode === 'list' && (
                                                    <div className="flex flex-col gap-2">
                                                        <input
                                                            type="text"
                                                            value={directorSceneListInput}
                                                            onChange={(e) => setDirectorSceneListInput(e.target.value)}
                                                            placeholder="1,2,7-10,33"
                                                            className="w-full bg-card border border-line rounded px-3 py-2 text-xs text-fg"
                                                        />
                                                        <span className="text-[11px] text-fg-subtle">Comma list and ranges are supported.</span>
                                                    </div>
                                                )}

                                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                                    <span className="px-2 py-1 rounded bg-card border border-line text-fg">{directorSceneScope.summary}</span>
                                                    <span className="text-fg-subtle">Applies to Director and Generate Storyboard from Script.</span>
                                                </div>
                                                {directorSceneScope.parseError && (
                                                    <p className="text-xs text-danger">{directorSceneScope.parseError}</p>
                                                )}
                                                {directorTreatment && (
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <input
                                                            type="text"
                                                            value={directorSnapshotName}
                                                            onChange={(e) => setDirectorSnapshotName(e.target.value)}
                                                            placeholder="Snapshot name (optional)"
                                                            className="flex-1 min-w-[220px] bg-card border border-line rounded px-3 py-2 text-xs text-fg"
                                                        />
                                                        <button
                                                            type="button"
                                                            onClick={handleSaveCurrentDirectorSnapshot}
                                                            className="text-xs px-3 py-2 rounded border bg-raised hover:bg-raised-2 text-fg border-line-strong"
                                                        >
                                                            Save Snapshot
                                                        </button>
                                                    </div>
                                                )}
                                                <div className="space-y-2">
                                                    <div className="text-[11px] uppercase tracking-wide text-fg-subtle">
                                                        Saved Storyboards ({directorStoryboardSnapshots.length})
                                                    </div>
                                                    {directorStoryboardSnapshots.length === 0 ? (
                                                        <p className="text-xs text-fg-subtle">No saved director storyboards yet.</p>
                                                    ) : (
                                                        <div className="max-h-44 overflow-y-auto space-y-2 pr-1">
                                                            {directorStoryboardSnapshots.map((entry) => (
                                                                <div
                                                                    key={entry.id}
                                                                    className={`p-2 rounded border ${activeDirectorSnapshotId === entry.id ? 'bg-accent-fill/40 border-accent/60' : 'bg-panel/70 border-line'}`}
                                                                >
                                                                    <div className="flex items-center justify-between gap-2">
                                                                        <div className="min-w-0">
                                                                            <p className="text-xs font-semibold text-fg truncate">{entry.name}</p>
                                                                            <p className="text-[10px] text-fg-subtle">
                                                                                {(entry.sceneSelection?.summary || 'All scenes')} · {(entry.treatment?.shots || []).length} shots · {formatDayTime(entry.createdAt)}
                                                                            </p>
                                                                        </div>
                                                                        <div className="flex items-center gap-1">
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => handleLoadDirectorSnapshot(entry.id)}
                                                                                className="text-[10px] px-2 py-1 rounded border border-accent/60 text-accent hover:bg-accent-fill/50"
                                                                            >
                                                                                Load
                                                                            </button>
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => handleDeleteDirectorSnapshot(entry.id)}
                                                                                className="text-[10px] px-2 py-1 rounded border border-danger/60 text-danger hover:bg-danger-fill/40"
                                                                            >
                                                                                Delete
                                                                            </button>
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        )}

                                        <div className="pp-scope">
                                            <div className="flex flex-wrap items-start justify-between gap-3">
                                                <div>
                                                    <div className="flex items-center gap-2 text-fg font-semibold">
                                                        <AudioIcon className="w-4 h-4 text-accent" />
                                                        Director Voice & Transcript
                                                    </div>
                                                    <p className="text-xs text-fg-muted mt-1">
                                                        Speak live with Director Mode or import audio, podcasts, interviews, or video clips and turn them into a transcript for Script.
                                                    </p>
                                                </div>
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <input
                                                        type="file"
                                                        ref={directorAudioInputRef}
                                                        onChange={handleDirectorAudioUpload}
                                                        className="hidden"
                                                        accept="audio/*,video/*,.mp3,.wav,.m4a,.aac,.ogg,.flac,.mp4,.mov,.m4v,.webm,.avi,.mkv"
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() => setIsDirectorVoiceOpen(true)}
                                                        disabled={!apiKeyReady}
                                                        className="text-xs px-3 py-2 rounded-lg border border-accent/40 bg-accent/20 text-accent hover:bg-accent/30 disabled:bg-panel disabled:text-fg-subtle disabled:border-line disabled:cursor-not-allowed"
                                                    >
                                                        Live Talk
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => directorAudioInputRef.current?.click()}
                                                        disabled={!apiKeyReady || isDirectorAudioTranscribing}
                                                        className="text-xs px-3 py-2 rounded-lg border border-accent/40 bg-accent/20 text-accent hover:bg-accent/30 disabled:bg-panel disabled:text-fg-subtle disabled:border-line disabled:cursor-not-allowed flex items-center gap-1"
                                                    >
                                                        <UploadIcon className="w-3 h-3" />
                                                        {isDirectorAudioTranscribing ? 'Transcribing...' : 'Import Audio / Video'}
                                                    </button>
                                                </div>
                                            </div>

                                            {directorAudioStatus && (
                                                <div className="text-xs text-fg-muted bg-surface/70 border border-line rounded-lg px-3 py-2">
                                                    {directorAudioStatus}
                                                </div>
                                            )}

                                            {directorAudioTranscript && (
                                                <div className="space-y-3">
                                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                                        <div className="min-w-0">
                                                            <div className="text-[11px] uppercase tracking-wider text-fg-subtle">Last Transcript</div>
                                                            <div className="text-xs text-fg-muted truncate">
                                                                {directorAudioSourceName || 'Audio transcript'}
                                                            </div>
                                                        </div>
                                                        <div className="flex flex-wrap gap-2">
                                                            <button
                                                                type="button"
                                                                onClick={() => applyDirectorTranscriptToScript('replace')}
                                                                className="text-xs px-3 py-2 rounded-lg bg-success-fill hover:brightness-110 text-fg font-semibold"
                                                            >
                                                                Use as Script
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => applyDirectorTranscriptToScript('append')}
                                                                className="text-xs px-3 py-2 rounded-lg bg-raised hover:bg-raised-2 text-fg"
                                                            >
                                                                Append to Script
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setDirectorAudioTranscript('');
                                                                    setDirectorAudioSourceName('');
                                                                    setDirectorAudioStatus(null);
                                                                }}
                                                                className="text-xs px-3 py-2 rounded-lg border border-line bg-panel text-fg-muted hover:border-line-strong"
                                                            >
                                                                Clear
                                                            </button>
                                                        </div>
                                                    </div>
                                                    <pre className="text-[11px] text-fg bg-surface/80 border border-line rounded-lg p-3 max-h-64 overflow-auto whitespace-pre-wrap">
                                                        {directorAudioTranscript}
                                                    </pre>
                                                    <p className="text-[11px] text-fg-subtle">
                                                        Tip: this imports the transcript into Script. If you want screenplay formatting afterwards, use AI Writer or Script Doctor in the Script phase.
                                                    </p>
                                                </div>
                                            )}
                                        </div>

                                        {isDirecting && (
                                            <div className="pp-direct-state animate-pulse">
                                                <ClapperboardIcon className="w-16 h-16 text-fg-subtle mb-4" />
                                                <p className="pp-direct-state__title">The Director is reading your script...</p>
                                                <p>Analyzing mood, pacing, and visual symbolism.</p>
                                            </div>
                                        )}

                                        {!isDirecting && !directorTreatment && (
                                            <EmptyState title="Nothing proposed yet" text={'Ready to direct. Click "Auto-Direct Scenes" to begin.'} />
                                        )}

                                        {!isDirecting && directorTreatment && (
                                            <SplitWithInspector inspectorTitle="Director's Notes" inspector={
                                                <div className="pp-notes">
                                                    <div>
                                                        <span className="pp-notes__label">Mood</span>
                                                        <p className="pp-notes__mood">"{directorTreatment.analysis.mood}"</p>
                                                    </div>
                                                    <div>
                                                        <span className="pp-notes__label">Visual Theme</span>
                                                        <p>{directorTreatment.analysis.visualTheme}</p>
                                                    </div>
                                                    <div>
                                                        <span className="pp-notes__label">Pacing</span>
                                                        <p>{directorTreatment.analysis.pacing}</p>
                                                    </div>
                                                    <div>
                                                        <span className="pp-notes__label">Key Symbols</span>
                                                        <div className="pp-chips pp-chips--start">
                                                            {directorTreatment.analysis.keySymbols.map((sym, i) => (
                                                                <span key={i}>{sym}</span>
                                                            ))}
                                                        </div>
                                                    </div>
                                                </div>
                                            }>
                                                <div className="pp-direct">
                                                    <div className="pp-direct__head">
                                                        <h3>Proposed Shot List ({directorTreatment.shots.length})</h3>
                                                        <button
                                                            onClick={() => {
                                                                setDirectorTreatment(null);
                                                                setActiveDirectorSnapshotId(null);
                                                            }}
                                                            className="app-button app-quiet"
                                                        >
                                                            Discard & Retry
                                                        </button>
                                                    </div>
                                                    <div className="pp-direct__grid">
                                                        {directorTreatment.shots.map((shot) => (
                                                            <div key={shot.shotNumber} className="pp-dshot">
                                                                <div className="pp-dshot__top">
                                                                    <span className="pp-dshot__num">
                                                                        Shot {shot.shotLabel || (Number.isFinite(shot.sceneNumber) && Number.isFinite(shot.sceneShotNumber)
                                                                            ? `${shot.sceneNumber}.${shot.sceneShotNumber}`
                                                                            : shot.shotNumber)}
                                                                    </span>
                                                                    <span className="pp-dshot__type">{shot.shotTypePresetId}</span>
                                                                </div>
                                                                <p className="pp-dshot__desc" title={shot.description}>
                                                                    {shot.description}
                                                                </p>
                                                                <div className="pp-dshot__meta">
                                                                    <div>
                                                                        <CameraIcon className="w-3 h-3" />
                                                                        <span>{shot.cameraAngle}</span>
                                                                    </div>
                                                                    <div>
                                                                        <SparklesIcon className="w-3 h-3" />
                                                                        <span>{shot.lightingPresetId}</span>
                                                                    </div>
                                                                </div>
                                                                <p className="pp-dshot__why">
                                                                    " {shot.rationale} "
                                                                </p>
                                                            </div>
                                                        ))}
                                                    </div>
                                                </div>
                                            </SplitWithInspector>
                                        )}
                                    </>
                                )}
                            </div>
);

export default DirectorPhase;
