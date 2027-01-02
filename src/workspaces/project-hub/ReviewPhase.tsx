// Extracted from ProjectHubWorkspace.tsx (audit A-007, L-19): the ReviewPhase block of the render. Everything it reads comes in as props.
import { withTakeInUse } from '../../utils/shotTakes';
import { ShotTakesButton } from '../../components/ShotTakesButton';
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
import { ActionBar, EmptyState, SplitWithInspector, ToolGroup, ToolRow } from '../../components/calm/CalmParts';
import { StripboardPanel } from '../../production/StripboardPanel';
import type { BreakdownScene, SceneSetting, SceneTime } from '../../production/stripboard';
import './pipelineB.css';
import type { ReviewRenderedContinuityResult } from '../../services/geminiEmbeddingService';

export type ReviewPhaseProps = {
  canAnalyzeReview: boolean;
  canGenerateFilming: boolean;
  continuityPriorityQueue: ShotPrompt[];
  continuityPriorityRankMap: Map<number, number>;
  continuityReviewedShots: ShotPrompt[];
  continuityReviewStats: { aligned: number; watch: number; drift: number; averageScore: number; latestReviewedAt: string; };
  formatContinuityStatusLabel: (status?: ShotContinuityReview["status"]) => "Drift" | "Watch" | "Aligned";
  formatShotLabel: (shot: { shot: number; sceneNumber?: number; sceneShotNumber?: number; shotLabel?: string; }) => string;
  geminiContinuityReviewRunning: boolean;
  getContinuityReviewTone: (status?: ShotContinuityReview["status"]) => { pill: string; text: string; accent: string; };
  handleAnalyzeDraft: () => Promise<void>;
  handleExportRoughCut: () => Promise<void>;
  handleExportXml: (target: "premiere" | "resolve") => Promise<void>;
  handleRefilmContinuityPriorityShots: (shots?: ShotPrompt[]) => Promise<{ generatedCount: number; error: string; } | { generatedCount: number; error?: undefined; }>;
  handleRunGeminiContinuityReview: (targetShots?: number[], options?: { silent?: boolean; nextShots?: ShotPrompt[]; mode?: "rendered" | "storyboard"; }) => Promise<ReviewRenderedContinuityResult | { reviewedCount: number; summary: string; shotReviews: any[]; model: string; }>;
  reviewFeedback: ReviewFeedback;
  setError: (value: string | null) => void;
  setActivePhase: (phase: ProductionPhase) => void;
  setShotPrompts: React.Dispatch<React.SetStateAction<ShotPrompt[]>>;
  shotPrompts: ShotPrompt[];
};

const ReviewPhase: React.FC<ReviewPhaseProps> = ({
  canAnalyzeReview,
  canGenerateFilming,
  continuityPriorityQueue,
  continuityPriorityRankMap,
  continuityReviewedShots,
  continuityReviewStats,
  formatContinuityStatusLabel,
  formatShotLabel,
  geminiContinuityReviewRunning,
  getContinuityReviewTone,
  handleAnalyzeDraft,
  handleExportRoughCut,
  handleExportXml,
  handleRefilmContinuityPriorityShots,
  handleRunGeminiContinuityReview,
  reviewFeedback,
  setError,
  setActivePhase,
  setShotPrompts,
  shotPrompts,
}) => (
<div className="space-y-6">
<ActionBar title="Project Review & Analysis" hint="AI-powered continuity checks and quality assurance.">
                                    <button
                                        onClick={() => { void handleRunGeminiContinuityReview().catch((error) => setError(error instanceof Error ? error.message : 'Continuity review failed.')); }}
                                        disabled={geminiContinuityReviewRunning || shotPrompts.every((shot) => !shot.videoUrl && !shot.imageUrl && !shot.startFrameUrl)}
                                        className="app-button app-secondary"
                                    >
                                        <BrainIcon className="w-5 h-5" /> {geminiContinuityReviewRunning ? 'Reviewing...' : 'Gemini Continuity Review'}
                                    </button>
                                    {canAnalyzeReview && reviewFeedback && (
                                        <button
                                            onClick={handleAnalyzeDraft}
                                            className="app-button app-primary"
                                        >
                                            <MagicWandIcon className="w-5 h-5" /> Analyze Project
                                        </button>
                                    )}
                                </ActionBar>

                                <SplitWithInspector inspectorTitle="Next steps" inspector={
                                    <>
                                <ToolGroup title="Send the cut on" count={`${shotPrompts.filter(s => s.videoUrl).length} filmed clips`}>
                                    <ToolRow name="Timeline" why="Put the filmed clips on the Edit timeline, in shot order.">
                                        <button
                                            onClick={handleExportRoughCut}
                                            disabled={shotPrompts.filter(s => s.videoUrl).length === 0}
                                            className="app-button app-secondary phase-next"
                                        >
                                            <ListIcon className="w-5 h-5" /> Export to Timeline
                                        </button>
                                    </ToolRow>
                                    <ToolRow name="Premiere" why="Write an XML file of the filmed clips for Adobe Premiere.">
                                        <button
                                            onClick={() => handleExportXml('premiere')}
                                            disabled={shotPrompts.filter(s => s.videoUrl).length === 0}
                                            className="app-button app-secondary"
                                        >
                                            <PdfIcon className="w-5 h-5" /> XML for Premiere
                                        </button>
                                    </ToolRow>
                                    <ToolRow name="DaVinci Resolve" why="Write an XML file of the filmed clips for DaVinci Resolve.">
                                        <button
                                            onClick={() => handleExportXml('resolve')}
                                            disabled={shotPrompts.filter(s => s.videoUrl).length === 0}
                                            className="app-button app-secondary"
                                        >
                                            <PdfIcon className="w-5 h-5" /> XML for Resolve
                                        </button>
                                    </ToolRow>
                                </ToolGroup>
                                        {canGenerateFilming && (
                                        <ToolGroup title="Fix drift" count={`${continuityPriorityQueue.length} in the queue`}>
                                            <ToolRow name="Re-Film Drift Queue" why="Films the queued shots again, one new take each.">
                                                <button
                                                    onClick={() => handleRefilmContinuityPriorityShots()}
                                                    disabled={continuityPriorityQueue.length === 0}
                                                    className="app-button app-secondary"
                                                >
                                                    <PlayIcon className="w-5 h-5" /> Re-Film Drift Queue
                                                </button>
                                            </ToolRow>
                                        </ToolGroup>
                                        )}
                                    </>
                                }>
                                <div className="pp-review">
                                <div className="pk-card pk-card--accent">
                                    <div className="flex flex-wrap items-start justify-between gap-4">
                                        <div className="max-w-2xl">
                                            <div className="flex items-center gap-2 text-accent">
                                                <BrainIcon className="w-5 h-5 text-accent" />
                                                <h3 className="text-lg font-bold">Gemini Continuity Review</h3>
                                            </div>
                                            <p className="mt-2 text-sm text-fg-muted">
                                                Uses Gemini Embedding 2 after render to compare each filmed shot against start frames, prior shots, motion refs, concept anchors, moodboard and research context.
                                            </p>
                                            {continuityReviewedShots.length > 0 ? (
                                                <p className="mt-2 text-xs text-accent">
                                                    Reviewed {continuityReviewedShots.length} shots.
                                                    {continuityReviewStats.latestReviewedAt ? ` Last pass: ${formatDayTime(continuityReviewStats.latestReviewedAt)}.` : ''}
                                                </p>
                                            ) : (
                                                <p className="mt-2 text-xs text-fg-muted">
                                                    Run the continuity review once you have rendered shots to surface drift and create a re-film priority queue.
                                                </p>
                                            )}
                                        </div>
                                        <div className="pp-stats">
                                            <div className="pp-stat">
                                                <div className="pp-stat__label">Average</div>
                                                <div className="pp-stat__value">{continuityReviewStats.averageScore ?? '--'}</div>
                                            </div>
                                            <div className="pp-stat pp-stat--ok">
                                                <div className="pp-stat__label">Aligned</div>
                                                <div className="pp-stat__value">{continuityReviewStats.aligned}</div>
                                            </div>
                                            <div className="pp-stat pp-stat--warn">
                                                <div className="pp-stat__label">Watch</div>
                                                <div className="pp-stat__value">{continuityReviewStats.watch}</div>
                                            </div>
                                            <div className="pp-stat pp-stat--bad">
                                                <div className="pp-stat__label">Drift</div>
                                                <div className="pp-stat__value">{continuityReviewStats.drift}</div>
                                            </div>
                                        </div>
                                    </div>
                                    {continuityPriorityQueue.length > 0 && (
                                        <div className="pp-queue">
                                            {continuityPriorityQueue.slice(0, 3).map((shot) => (
                                                <div key={`continuity-priority-${shot.shot}`} className="rounded-xl border border-warn/20 bg-panel/70 px-4 py-3">
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="text-sm font-bold text-fg">Shot {formatShotLabel(shot)}</span>
                                                        <span className="text-[10px] font-bold uppercase text-warn">Priority #{continuityPriorityRankMap.get(shot.shot)}</span>
                                                    </div>
                                                    <div className="mt-2 text-xs text-warn">
                                                        {shot.continuityReview?.summary}
                                                    </div>
                                                    <div className="mt-2 text-[10px] text-fg-muted">
                                                        Score {shot.continuityReview?.score ?? '--'}% · Queue {shot.continuityReview?.priority ?? '--'}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                {reviewFeedback ? (
                                    <div className="pp-results animate-fadeIn">
                                        {/* Score Card */}
                                        <div className="pp-results__side">
                                            <div className="bg-card p-6 rounded-xl border border-line shadow-lg text-center">
                                                <h3 className="text-fg-muted font-bold uppercase text-xs mb-2">Overall Quality Score</h3>
                                                <div className="relative inline-flex items-center justify-center">
                                                    <svg className="w-32 h-32 transform -rotate-90">
                                                        <circle className="text-line-strong" strokeWidth="8" stroke="currentColor" fill="transparent" r="58" cx="64" cy="64" />
                                                        <circle className={`${reviewFeedback.overallScore > 7 ? 'text-success' : reviewFeedback.overallScore > 4 ? 'text-warn' : 'text-danger'} transition-all duration-1000 ease-out`} strokeWidth="8" strokeDasharray={365} strokeDashoffset={365 - (365 * reviewFeedback.overallScore) / 10} strokeLinecap="round" stroke="currentColor" fill="transparent" r="58" cx="64" cy="64" />
                                                    </svg>
                                                    <span className="absolute text-4xl font-black text-fg">{reviewFeedback.overallScore}</span>
                                                </div>
                                                <p className="mt-4 text-sm text-fg-muted italic">"{reviewFeedback.summary}"</p>
                                            </div>

                                            <div className="bg-card p-6 rounded-xl border border-line shadow-lg">
                                                <h4 className="font-bold text-fg mb-3 flex items-center gap-2"><ClipboardCheckIcon className="w-4 h-4 text-accent" /> Critical Feedback</h4>

                                                <div className="space-y-4">
                                                    <div>
                                                        <span className="text-success text-xs font-bold uppercase">Strengths</span>
                                                        <ul className="list-disc list-inside text-sm text-fg-muted mt-1 space-y-1">
                                                            {reviewFeedback.strengths.map((s, i) => <li key={i}>{s}</li>)}
                                                        </ul>
                                                    </div>
                                                    <div>
                                                        <span className="text-danger text-xs font-bold uppercase">Weaknesses</span>
                                                        <ul className="list-disc list-inside text-sm text-fg-muted mt-1 space-y-1">
                                                            {reviewFeedback.weaknesses.map((w, i) => <li key={i}>{w}</li>)}
                                                        </ul>
                                                    </div>
                                                    <div>
                                                        <span className="text-warn text-xs font-bold uppercase">Continuity Issues</span>
                                                        <ul className="list-disc list-inside text-sm text-fg-muted mt-1 space-y-1">
                                                            {reviewFeedback.continuityIssues.length > 0 ? reviewFeedback.continuityIssues.map((c, i) => <li key={i}>{c}</li>) : <li className="text-fg-subtle italic">None detected.</li>}
                                                        </ul>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Detailed Breakdown */}
                                        <div className="pp-results__shots">
                                            <div className="p-4 border-b border-line bg-panel/50">
                                                <h3 className="font-bold text-fg">Shot-by-Shot Analysis</h3>
                                            </div>
                                            <div className="pp-shotlist custom-scrollbar">
                                                {shotPrompts.map(shot => {
                                                    const feedbackItem = reviewFeedback.shotSpecificFeedback.find(f => f.shot === shot.shot);
                                                    const continuityReview = shot.continuityReview;
                                                    const continuityTone = getContinuityReviewTone(continuityReview?.status);
                                                    return (
                                                        <div key={shot.shot} className="pp-shotrow">
                                                            <div className="w-32 h-20 bg-black rounded flex-shrink-0 overflow-hidden relative group">
                                                                {shot.imageUrl ? <img src={shot.imageUrl} className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center text-fg-subtle font-bold text-xs">NO IMG</div>}
                                                                {shot.videoUrl && <div className="absolute top-1 right-1 w-2 h-2 bg-success rounded-full"></div>}
                                                            </div>
                                                            <div className="flex-grow">
                                                                <div className="flex justify-between mb-1">
                                                                    <h4 className="font-bold text-fg text-sm">Shot {formatShotLabel(shot)}</h4>
                                                                    {continuityReview && (
                                                                        <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${continuityTone.pill}`}>
                                                                            {formatContinuityStatusLabel(continuityReview.status)} {continuityReview.score}%
                                                                        </span>
                                                                    )}
                                                                </div>
                                                                <p className="text-fg-muted text-xs mb-2 line-clamp-2">{shot.description}</p>
                                                                <div className="flex flex-wrap gap-2 mb-2">
                                                                    <ShotTakesButton shot={shot} kind={shot.videoUrl ? 'video' : 'image'} label="Large view" />
                                                                    <ShotTakesButton shot={shot} kind={shot.videoUrl ? 'video' : 'image'} compare label="Compare takes" onUse={(url) => setShotPrompts((previous) => previous.map((entry) => (entry.shot === shot.shot ? withTakeInUse(entry, shot.videoUrl ? 'video' : 'image', url) : entry)))} />
                                                                </div>
                                                                {continuityReview && (
                                                                    <div className={`mb-2 rounded-md border px-2 py-1 text-[10px] ${continuityTone.pill}`}>
                                                                        {continuityReview.summary}
                                                                    </div>
                                                                )}
                                                                {feedbackItem ? (
                                                                    <div className="text-xs bg-accent/30 text-accent p-2 rounded border-l-2 border-accent">
                                                                        <span className="font-bold">AI Critique:</span> {feedbackItem.feedback}
                                                                    </div>
                                                                ) : <span className="text-xs text-fg-subtle italic">No specific feedback.</span>}
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    </div>
                                ) : (
                                    <EmptyState title={shotPrompts.some((shot) => shot.videoUrl) ? 'Ready for Review' : 'Film shots first'} text={shotPrompts.some((shot) => shot.videoUrl) ? 'Check continuity, pacing and visual consistency before export.' : 'There are no filmed clips yet. The analysis can still read your draft.'}>
                                        <div className="pp-chips">
                                            <span>Continuity Check</span>
                                            <span>Pacing Analysis</span>
                                            <span>Visual Consistency</span>
                                            <span>Shot-by-Shot Feedback</span>
                                        </div>
                                        {!shotPrompts.some((shot) => shot.videoUrl) && (
                                            <button type="button" onClick={() => setActivePhase('filming')} className="app-button app-secondary">
                                                Go to Filming
                                            </button>
                                        )}
                                        {canAnalyzeReview && (
                                            <button onClick={handleAnalyzeDraft} className={shotPrompts.some((shot) => shot.videoUrl) ? 'app-button app-primary' : 'app-button app-secondary'}>
                                                Run Analysis
                                            </button>
                                        )}
                                    </EmptyState>
                                )}
                                </div>
                                </SplitWithInspector>
                                {shotPrompts.length > 0 && (
                                    <details className="app-panel mt-3 p-3">
                                        <summary className="cursor-pointer text-xs font-semibold text-white select-none">
                                            Production Stripboard &amp; Call Sheet ({shotPrompts.length} shot{shotPrompts.length === 1 ? '' : 's'})
                                        </summary>
                                        <div className="mt-3">
                                            <StripboardPanel
                                                scenes={shotPrompts.map((shot, idx): BreakdownScene => {
                                                    const env = String(shot.environment || '');
                                                    const envUpper = env.toUpperCase();
                                                    const setting: SceneSetting = /\bEXT\b/.test(envUpper) ? 'EXT' : 'INT';
                                                    const time: SceneTime = /\bNIGHT\b/.test(envUpper)
                                                        ? 'NIGHT'
                                                        : /\bDAWN\b/.test(envUpper)
                                                            ? 'DAWN'
                                                            : /\bDUSK\b/.test(envUpper)
                                                                ? 'DUSK'
                                                                : 'DAY';
                                                    return {
                                                        sceneNumber: Number(shot.sceneNumber ?? idx + 1),
                                                        title: String(shot.description || `Shot ${shot.shot ?? idx + 1}`).slice(0, 60),
                                                        setting,
                                                        time,
                                                        location: env || 'Main location',
                                                        characters: Array.isArray(shot.characters) ? shot.characters : [],
                                                        estimatedMinutes: 3,
                                                        props: Array.isArray(shot.products) ? shot.products : [],
                                                    };
                                                })}
                                            />
                                        </div>
                                    </details>
                                )}
                            </div>
);

export default ReviewPhase;
