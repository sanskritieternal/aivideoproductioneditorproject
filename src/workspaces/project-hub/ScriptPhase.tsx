// Extracted from ProjectHubWorkspace.tsx (audit A-007, L-19): the ScriptPhase block of the render. Everything it reads comes in as props.
import { VersionsButton } from '../../components/VersionsButton';
import { generateVeoStudioImage, getVeoStudioJobSummary } from '../../services/veoStudioImage';
import { useModelPrefs } from '../../components/ModelPicker';
import { isModelOptionVisible } from '../../services/modelPrefs';
import { MAX_SCRIPT_MINUTES, SCRIPT_MINUTE_CHOICES, parseScriptMinutes, scriptWordTarget } from '../../services/scriptMinutes';
import { storyboardFrameInstruction } from '../../services/storyboardFrameInstruction';
import { baseImageForRegeneration, forObjectLook, forObjectPicture, withoutTextCues } from '../../services/referencePromptRules';
import { buildObjectPicturePrompt } from '../../services/objectPicturePrompt';
import { handAddedContext, matchesReferenceInText, mergeShotContext, normalizeSearchText, tokenize } from '../../services/referenceTextMatch';
import React, { useState, useRef, useEffect, useMemo, useCallback, useSyncExternalStore } from 'react';
import { SetupChips, SplitWithInspector, type SetupChip } from '../../components/calm/CalmParts';
import './pipelineF.css';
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
import { SavedLooksBar } from '../../components/SavedLooksBar';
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
import type { SceneWallState } from '../../types';
import type { StyleLock } from '../../services/styleLock';
import type { WorldLook } from '../../services/styleLock';

export type ScriptPhaseProps = {
  /** Fills the empty Setup fields from an imported package (seconds, picture size, aspect ratio, video size, style); returns what it did. */
  applyPackageToSetup?: (pkg: import('../../services/projectPackage').ParsedProjectPackage) => import('../../services/projectSetup').ImportRow[];
  addPreset: (preset: string) => void;
  apiKeyReady: boolean;
  autoLinkMoodboardToConcept: (items?: Array<{ id: string; url: string; label?: string; }>) => Promise<void>;
  cameraPresetId: string;
  canAnalyzeScript: boolean;
  canGenerateScript: boolean;
  canUseSceneWall: boolean;
  directorPersona: string;
  directorPersonaMeta: DirectorPersona;
  directorPersonaPromptOverride: string;
  directorPersonas: DirectorPersona[];
  editInstruction: string;
  handleAnalyzeScript: () => Promise<void>;
  handleAnalyzeScriptQuality: () => Promise<void>;
  handleAppendBeat: (beat: string) => void;
  handleApplyPersonaPreset: (preset: { directorPersonaId: string; cameraPresetId: string; lensPresetId: string; lightingPresetId: string; }) => void;
  handleApplyScriptDoctor: () => Promise<void>;
  handleApproveMoodboardLink: (itemId: string) => void;
  handleDeletePersonaPreset: (id: string) => void;
  handleEditScriptSelection: () => Promise<void>;
  handleGenerateScript: (minutes?: number) => Promise<void>;
  handleLoadPersonaPreset: (preset: { directorPersonaId: string; cameraPresetId: string; lensPresetId: string; lightingPresetId: string; label: string; }) => void;
  handleMoodboardClear: () => void;
  handleMoodboardRemove: (id: string) => void;
  handleMoodboardUpload: (files: FileList | null) => Promise<void>;
  handleOneClickSceneWallPdfImport: (e: React.ChangeEvent<HTMLInputElement>) => Promise<void>;
  handlePdfMoodboardExtract: (e: React.ChangeEvent<HTMLInputElement>) => Promise<void>;
  handleRejectMoodboardLink: (itemId: string) => void;
  handleSavePersonaPreset: () => void;
  handleScriptImageUpload: (e: React.ChangeEvent<HTMLInputElement>) => Promise<void>;
  handleScriptSelect: (e: React.SyntheticEvent<HTMLTextAreaElement>) => void;
  handleScriptUpload: (e: React.ChangeEvent<HTMLInputElement>) => Promise<void>;
  handleSuggestNextBeats: () => Promise<void>;
  isApplyingScriptDoctor: boolean;
  LENS_PRESETS: LensPreset[];
  lensPresetId: string;
  moodboardFileInputRef: React.MutableRefObject<HTMLInputElement>;
  moodboardItems: { id: string; url: string; label?: string; }[];
  moodboardLinkProgress: { phase: "analyzing" | "mapping"; processed: number; total: number; };
  moodboardLinkReport: MoodboardLinkReportEntry[];
  moodboardLinkSummary: string;
  onChangeSceneWallState: (next: SceneWallState) => void;
  pdfMoodboardInputRef: React.MutableRefObject<HTMLInputElement>;
  personaImportError: string;
  personaImportOpen: boolean;
  personaImportText: string;
  personaPresetCameraId: string;
  personaPresetLensId: string;
  personaPresetLightingId: string;
  personaPresetName: string;
  personaPresetPersonaId: string;
  personaPresets: { id: string; label: string; directorPersonaId: string; cameraPresetId: string; lensPresetId: string; lightingPresetId: string; }[];
  plotSuggestions: string[];
  references: ReferenceItem[];
  sceneWallState: SceneWallState;
  scriptDoctorPreview: ScriptDoctorImprovement;
  scriptDoctorStatus: string;
  scriptFileInputRef: React.MutableRefObject<HTMLInputElement>;
  scriptGenerationPrompt: string;
  scriptImageInputRef: React.MutableRefObject<HTMLInputElement>;
  scriptInputMode: "paste" | "generate";
  scriptLength: ScriptLength;
  scriptReport: ScriptQualityReport;
  scriptSceneWallPdfInputRef: React.MutableRefObject<HTMLInputElement>;
  scriptTextAreaRef: React.MutableRefObject<HTMLTextAreaElement>;
  scriptWritingMode: "fast" | "slow";
  selectedScriptText: string;
  setDirectorPersona: React.Dispatch<React.SetStateAction<string>>;
  setDirectorPersonaPromptOverride: React.Dispatch<React.SetStateAction<string>>;
  setEditInstruction: React.Dispatch<React.SetStateAction<string>>;
  setPersonaImportError: React.Dispatch<React.SetStateAction<string>>;
  setPersonaImportOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setPersonaImportText: React.Dispatch<React.SetStateAction<string>>;
  setPersonaPresetCameraId: React.Dispatch<React.SetStateAction<string>>;
  setPersonaPresetLensId: React.Dispatch<React.SetStateAction<string>>;
  setPersonaPresetLightingId: React.Dispatch<React.SetStateAction<string>>;
  setPersonaPresetName: React.Dispatch<React.SetStateAction<string>>;
  setPersonaPresetPersonaId: React.Dispatch<React.SetStateAction<string>>;
  setPlotSuggestions: React.Dispatch<React.SetStateAction<string[]>>;
  setReferences: React.Dispatch<React.SetStateAction<ReferenceItem[]>>;
  setScriptGenerationPrompt: React.Dispatch<React.SetStateAction<string>>;
  setScriptInputMode: React.Dispatch<React.SetStateAction<"paste" | "generate">>;
  setScriptLength: React.Dispatch<React.SetStateAction<ScriptLength>>;
  setScriptReport: React.Dispatch<React.SetStateAction<ScriptQualityReport>>;
  setScriptWritingMode: React.Dispatch<React.SetStateAction<"fast" | "slow">>;
  setShotPrompts: React.Dispatch<React.SetStateAction<ShotPrompt[]>>;
  setShowEditPopup: React.Dispatch<React.SetStateAction<boolean>>;
  setShowMoodboard: React.Dispatch<React.SetStateAction<boolean>>;
  setShowPresets: React.Dispatch<React.SetStateAction<boolean>>;
  setStoryBible: React.Dispatch<React.SetStateAction<StoryBible>>;
  setStyleTab: React.Dispatch<React.SetStateAction<"art" | "film">>;
  setVisualStyle: React.Dispatch<React.SetStateAction<string>>;
  shotPrompts: ShotPrompt[];
  showEditPopup: boolean;
  showMoodboard: boolean;
  showPresets: boolean;
  projectPath?: string | null;
  storyBible: StoryBible;
  styleLock: StyleLock;
  styleSuggestions: string[];
  styleTab: "art" | "film";
  updateBible: (updates: Partial<StoryBible>) => void;
  visualStyle: string;
  worldLook: WorldLook;
};

const ScriptPhase: React.FC<ScriptPhaseProps> = ({
  applyPackageToSetup,
  addPreset,
  apiKeyReady,
  autoLinkMoodboardToConcept,
  cameraPresetId,
  canAnalyzeScript,
  canGenerateScript,
  canUseSceneWall,
  directorPersona,
  directorPersonaMeta,
  directorPersonaPromptOverride,
  directorPersonas,
  editInstruction,
  handleAnalyzeScript,
  handleAnalyzeScriptQuality,
  handleAppendBeat,
  handleApplyPersonaPreset,
  handleApplyScriptDoctor,
  handleApproveMoodboardLink,
  handleDeletePersonaPreset,
  handleEditScriptSelection,
  handleGenerateScript,
  handleLoadPersonaPreset,
  handleMoodboardClear,
  handleMoodboardRemove,
  handleMoodboardUpload,
  handleOneClickSceneWallPdfImport,
  handlePdfMoodboardExtract,
  handleRejectMoodboardLink,
  handleSavePersonaPreset,
  handleScriptImageUpload,
  handleScriptSelect,
  handleScriptUpload,
  handleSuggestNextBeats,
  isApplyingScriptDoctor,
  LENS_PRESETS,
  lensPresetId,
  moodboardFileInputRef,
  moodboardItems,
  moodboardLinkProgress,
  moodboardLinkReport,
  moodboardLinkSummary,
  onChangeSceneWallState,
  pdfMoodboardInputRef,
  personaImportError,
  personaImportOpen,
  personaImportText,
  personaPresetCameraId,
  personaPresetLensId,
  personaPresetLightingId,
  personaPresetName,
  personaPresetPersonaId,
  personaPresets,
  plotSuggestions,
  references,
  sceneWallState,
  scriptDoctorPreview,
  scriptDoctorStatus,
  scriptFileInputRef,
  scriptGenerationPrompt,
  scriptImageInputRef,
  scriptInputMode,
  scriptLength,
  scriptReport,
  scriptSceneWallPdfInputRef,
  scriptTextAreaRef,
  scriptWritingMode,
  selectedScriptText,
  setDirectorPersona,
  setDirectorPersonaPromptOverride,
  setEditInstruction,
  setPersonaImportError,
  setPersonaImportOpen,
  setPersonaImportText,
  setPersonaPresetCameraId,
  setPersonaPresetLensId,
  setPersonaPresetLightingId,
  setPersonaPresetName,
  setPersonaPresetPersonaId,
  setPlotSuggestions,
  setReferences,
  setScriptGenerationPrompt,
  setScriptInputMode,
  setScriptLength,
  setScriptReport,
  setScriptWritingMode,
  setShotPrompts,
  setShowEditPopup,
  setShowMoodboard,
  setShowPresets,
  setStoryBible,
  setStyleTab,
  setVisualStyle,
  shotPrompts,
  showEditPopup,
  showMoodboard,
  showPresets,
  projectPath,
  storyBible,
  styleLock,
  styleSuggestions,
  styleTab,
  updateBible,
  visualStyle,
  worldLook,
}) => {
    const [inspTab, setInspTab] = useState<'story' | 'art' | 'film' | 'moodboard'>('story');
    // Script length in minutes typed for the AI Writer; empty means the length type decides.
    const [scriptMinutesText, setScriptMinutesText] = useState('');
    const selectInspTab = (tab: 'story' | 'art' | 'film' | 'moodboard') => {
        setInspTab(tab);
        if (tab === 'art' || tab === 'film') setStyleTab(tab);
    };
    const setupChips: SetupChip[] = [
        { id: 'persona', label: 'Persona', value: directorPersona && directorPersona !== 'none' ? directorPersona : 'None' },
        { id: 'art', label: 'Art style', value: (visualStyle || '').trim() ? (visualStyle.length > 28 ? `${visualStyle.slice(0, 28)}…` : visualStyle) : 'not set' },
        { id: 'film', label: 'Film look', value: isFilmLookEmpty(storyBible.filmLook) ? 'none' : 'set' },
        { id: 'moodboard', label: 'Moodboard', value: `${moodboardItems.length} ${moodboardItems.length === 1 ? 'item' : 'items'}` },
    ];
    const onSetupChip = (id: string) => {
        if (id === 'moodboard' || id === 'art' || id === 'film') selectInspTab(id);
        else selectInspTab('story');
    };
    return (
<div className="script-page">
                                <div className="script-page__bar">
                                    <div className="script-page__bar-left">
                                        <div className="toolbar-segmented" role="radiogroup" aria-label="Script mode">
                                            <button type="button" role="radio" aria-checked={scriptInputMode === 'paste'} onClick={() => setScriptInputMode('paste')} className={`inline-flex items-center gap-1.5 toolbar-segmented__item ${scriptInputMode === 'paste' ? 'toolbar-segmented__item--active' : ''}`}><EditIcon className="w-3.5 h-3.5" /> Editor</button>
                                            {canGenerateScript && (
                                                <button type="button" role="radio" aria-checked={scriptInputMode === 'generate'} onClick={() => setScriptInputMode('generate')} className={`inline-flex items-center gap-1.5 toolbar-segmented__item ${scriptInputMode === 'generate' ? 'toolbar-segmented__item--active' : ''}`}><MagicWandIcon className="w-3.5 h-3.5" /> AI Writer</button>
                                            )}
                                        </div>
                                        <span className="script-page__stats">
                                            {(storyBible.script || '').trim() ? `${(storyBible.script || '').trim().split(/\s+/).length.toLocaleString()} words · ${((storyBible.script || '').match(/^\s*(INT\.|EXT\.|INT\/EXT\.|EXT\/INT\.|I\/E\.)/gim) || []).length} scenes` : 'No script yet'}
                                        </span>
                                    </div>
                                    <div className="script-page__bar-right">
                                        <details className="script-page__menu">
                                            <summary className="toolbar-button" title="Choose a text connection for this project">
                                                <SparklesIcon className="w-3.5 h-3.5" /> Text: {storyBible.pipelineTextOverride?.enabled ? 'Project' : 'Global'}
                                            </summary>
                                            <div className="app-menu script-page__menu-panel pipeline-text-project-menu">
                                                <label className="pk-stack">
                                                    <span>Project text connection</span>
                                                    <select
                                                        className="app-select"
                                                        aria-label="Project text provider"
                                                        value={storyBible.pipelineTextOverride?.enabled ? storyBible.pipelineTextOverride.selection.providerId : 'global'}
                                                        onChange={(event) => {
                                                            const providerId = event.target.value as PipelineTextProviderId | 'global';
                                                            updateBible({ pipelineTextOverride: providerId === 'global' ? undefined : {
                                                                enabled: true,
                                                                selection: {
                                                                    providerId,
                                                                    ...(providerId === 'local-server' && getLocalLlmConfig().model ? { modelId: getLocalLlmConfig().model } : {}),
                                                                },
                                                            } });
                                                        }}
                                                    >
                                                        <option value="global">Use global setting</option>
                                                        {PIPELINE_TEXT_PROVIDERS.map(provider => <option key={provider.id} value={provider.id}>{provider.label} · {provider.connectionType}</option>)}
                                                    </select>
                                                    <small className="model-capability-status">
                                                        {describePipelineTextSelection(storyBible.pipelineTextOverride?.enabled ? storyBible.pipelineTextOverride.selection : getPipelineTextSelection())}
                                                    </small>
                                                    {!getPipelineTextAvailability(storyBible.pipelineTextOverride?.enabled ? storyBible.pipelineTextOverride.selection : getPipelineTextSelection()).available && (
                                                        <small className="pk-hint">{getPipelineTextAvailability(storyBible.pipelineTextOverride?.enabled ? storyBible.pipelineTextOverride.selection : getPipelineTextSelection()).reason}</small>
                                                    )}
                                                    <small className="pk-hint">Saved with this project without credentials. Image and video providers are unchanged. No automatic paid fallback.</small>
                                                </label>
                                            </div>
                                        </details>
                                        <input type="file" ref={scriptFileInputRef} onChange={handleScriptUpload} className="hidden" accept=".pdf,.docx,.xlsx,.xls,.csv,.txt,.md,.json" />
                                        <input type="file" ref={scriptSceneWallPdfInputRef} onChange={handleOneClickSceneWallPdfImport} className="hidden" accept=".pdf,application/pdf" />
                                        <input type="file" ref={scriptImageInputRef} onChange={handleScriptImageUpload} className="hidden" accept="image/*" multiple />
                                        <input type="file" ref={pdfMoodboardInputRef} onChange={handlePdfMoodboardExtract} className="hidden" accept=".pdf" />
                                        <details className="script-page__menu">
                                            <summary className="toolbar-button"><PdfIcon className="w-3.5 h-3.5" /> Import</summary>
                                            <div className="app-menu script-page__menu-panel" role="menu">
                                                <div className="app-menu__section app-menu__section--list">
                                                    <button type="button" className="app-menu-item" onClick={(event) => { scriptFileInputRef.current?.click(); (event.currentTarget.closest('details') as HTMLDetailsElement | null)?.removeAttribute('open'); }}>Script file (PDF, DOCX, TXT…)</button>
                                                    <PackageImportButton storyBible={storyBible} setStoryBible={setStoryBible} references={references} setReferences={setReferences} shotPrompts={shotPrompts} setShotPrompts={setShotPrompts} sceneWallState={sceneWallState} onChangeSceneWallState={onChangeSceneWallState} onSetupFromPackage={applyPackageToSetup} onDone={() => { document.querySelector('.script-page__menu')?.removeAttribute('open'); }} />
                                                    {canUseSceneWall && (
                                                        <button type="button" className="app-menu-item" onClick={(event) => { scriptSceneWallPdfInputRef.current?.click(); (event.currentTarget.closest('details') as HTMLDetailsElement | null)?.removeAttribute('open'); }}>PDF → Scene Wall (1 click)</button>
                                                    )}
                                                    <button type="button" className="app-menu-item" disabled={!canGenerateScript} onClick={(event) => { scriptImageInputRef.current?.click(); (event.currentTarget.closest('details') as HTMLDetailsElement | null)?.removeAttribute('open'); }}>Images → Script</button>
                                                    <button type="button" className="app-menu-item" onClick={(event) => { pdfMoodboardInputRef.current?.click(); (event.currentTarget.closest('details') as HTMLDetailsElement | null)?.removeAttribute('open'); }}>PDF → Moodboard</button>
                                                </div>
                                            </div>
                                        </details>
                                        {storyBible.script && canAnalyzeScript && (
                                            <>
                                                <VersionsButton kind="script" projectPath={projectPath} storyBible={storyBible} updateBible={updateBible} className="toolbar-button" />
                                                <button type="button" onClick={handleSuggestNextBeats} className="toolbar-button" title="Suggest the next story beats"><BrainIcon className="w-3.5 h-3.5" /> What's next?</button>
                                                <button type="button" onClick={handleAnalyzeScriptQuality} className="toolbar-button" title="Plot holes, dialogue notes, golden shots"><ClipboardCheckIcon className="w-3.5 h-3.5" /> Script Doctor</button>
                                            </>
                                        )}
                                        {canAnalyzeScript && (
                                            <button
                                                type="button"
                                                onClick={handleAnalyzeScript}
                                                disabled={!(storyBible.script || '').trim()}
                                                className="app-button app-primary text-xs script-page__analyze"
                                                title="Extract characters, locations and assets from the script"
                                            >
                                                <SparklesIcon className="w-3.5 h-3.5" /> Analyze Script
                                            </button>
                                        )}
                                    </div>
                                </div>
                                <SetupChips chips={setupChips} onChip={onSetupChip} />
                                <div className="pf-split">
                                <SplitWithInspector inspectorTitle="Story, look and moodboard" inspector={<div className="script-page__inspector">
                                    <div className="script-insp-tabs" role="tablist" aria-label="Story, look and moodboard">
                                        <button type="button" role="tab" id="script-insp-tab-story" title="Story Bible: title, logline, personas" aria-selected={inspTab === 'story'} onClick={() => selectInspTab('story')} className={`script-insp-tabs__tab${inspTab === 'story' ? ' script-insp-tabs__tab--on' : ''}`}>Story</button>
                                        <button type="button" role="tab" id="script-insp-tab-art" aria-selected={inspTab === 'art'} onClick={() => selectInspTab('art')} className={`script-insp-tabs__tab${inspTab === 'art' ? ' script-insp-tabs__tab--on' : ''}`}>Art style</button>
                                        <button type="button" role="tab" id="script-insp-tab-film" aria-selected={inspTab === 'film'} onClick={() => selectInspTab('film')} className={`script-insp-tabs__tab${inspTab === 'film' ? ' script-insp-tabs__tab--on' : ''}`}>Film look{!isFilmLookEmpty(storyBible.filmLook) ? ' ●' : ''}</button>
                                        <button type="button" role="tab" id="script-insp-tab-moodboard" aria-selected={inspTab === 'moodboard'} onClick={() => selectInspTab('moodboard')} className={`script-insp-tabs__tab${inspTab === 'moodboard' ? ' script-insp-tabs__tab--on' : ''}`}>Moodboard</button>
                                    </div>
                                    <section className={`script-section${inspTab === 'moodboard' ? ' hidden' : ''}`} role="tabpanel" aria-labelledby={`script-insp-tab-${inspTab}`}>
                                        <div className={`space-y-4${inspTab === 'moodboard' ? ' hidden' : ''}`}>
{inspTab === 'story' && (<>
                                            <div>
                                                <label className="block text-xs font-bold text-fg-muted uppercase tracking-wider mb-1">Project Title</label>
                                                <input
                                                    type="text"
                                                    value={storyBible.title || ''}
                                                    onChange={e => updateBible({ title: e.target.value })}
                                                    className="w-full bg-panel border border-line rounded-lg p-3 text-sm focus:ring-2 focus:ring-accent transition-shadow font-bold text-fg"
                                                    placeholder="Enter project title..."
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-xs font-bold text-fg-muted uppercase tracking-wider mb-1">Logline</label>
                                                <textarea
                                                    value={storyBible.logline}
                                                    onChange={e => updateBible({ logline: e.target.value })}
                                                    className="w-full bg-panel border border-line rounded-lg p-3 text-sm focus:ring-2 focus:ring-accent transition-shadow"
                                                    rows={3}
                                                    placeholder="In a world where..."
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-xs font-bold text-fg-muted uppercase tracking-wider mb-1">Director Persona</label>
                                                <select aria-label="Director persona"
                                                    value={directorPersona}
                                                    onChange={(e) => {
                                                        const next = e.target.value;
                                                        setDirectorPersona(next);
                                                        updateBible({ directorPersona: next });
                                                    }}
                                                    className="w-full bg-panel border border-line rounded-lg p-3 text-sm focus:ring-2 focus:ring-accent transition-shadow"
                                                >
                                                    {directorPersonas.map((persona) => (
                                                        <option key={persona.id} value={persona.id}>{persona.label}</option>
                                                    ))}
                                                </select>
                                                <div className="mt-2 text-[10px] text-fg-subtle">
                                                    <span className="block">Style inspiration only. {directorPersonaMeta.summary}</span>
                                                </div>
                                                <details className="script-more">
                                                    <summary>Persona import, stacks and custom prompt</summary>
                                                    <div className="mt-2 flex items-center gap-3">
                                                        <button
                                                            type="button"
                                                            onClick={() => setPersonaImportOpen((prev) => !prev)}
                                                            className="text-[10px] text-accent hover:text-fg"
                                                        >
                                                            {personaImportOpen ? 'Hide JSON Import' : 'Import Personas (JSON)'}
                                                        </button>
                                                        {storyBible.directorPersonas && storyBible.directorPersonas.length > 0 && (
                                                            <button
                                                                type="button"
                                                                onClick={() => updateBible({ directorPersonas: [] })}
                                                                className="text-[10px] text-fg-muted hover:text-fg"
                                                            >
                                                                Clear Custom
                                                            </button>
                                                        )}
                                                    </div>
                                                    {personaImportOpen && (
                                                        <div className="mt-3 space-y-2">
                                                            <textarea
                                                                value={personaImportText}
                                                                onChange={(e) => {
                                                                    setPersonaImportText(e.target.value);
                                                                    setPersonaImportError(null);
                                                                }}
                                                                className="w-full bg-panel border border-line rounded-lg p-2 text-xs focus:ring-2 focus:ring-accent transition-shadow"
                                                                rows={4}
                                                                placeholder='Paste JSON: {"id":"precision-thriller","label":"Precision Thriller","summary":"Precision + cold lighting","prompt":"cool palette, precise blocking, slow push-ins"}'
                                                            />
                                                            {personaImportError && (
                                                                <div className="text-[10px] text-danger">{personaImportError}</div>
                                                            )}
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    try {
                                                                        const parsed = JSON.parse(personaImportText);
                                                                        const incoming = normalizeCustomPersonas(parsed);
                                                                        if (incoming.length === 0) {
                                                                            setPersonaImportError('No valid personas found. Ensure label + prompt are set.');
                                                                            return;
                                                                        }
                                                                        const existing = normalizeCustomPersonas(storyBible.directorPersonas || []);
                                                                        const byId = new Map(existing.map((p) => [p.id, p]));
                                                                        incoming.forEach((p) => {
                                                                            if (!byId.has(p.id)) {
                                                                                byId.set(p.id, p);
                                                                            }
                                                                        });
                                                                        updateBible({ directorPersonas: Array.from(byId.values()) });
                                                                        setPersonaImportText('');
                                                                        setPersonaImportError(null);
                                                                    } catch (e) {
                                                                        setPersonaImportError('Invalid JSON. Paste an object or array.');
                                                                    }
                                                                }}
                                                                className="bg-card hover:brightness-110 text-fg text-xs px-3 py-2 rounded-lg"
                                                            >
                                                                Add Personas
                                                            </button>
                                                        </div>
                                                    )}
                                                    {directorPersona === 'custom' && (
                                                        <div className="mt-3">
                                                            <label className="block text-[10px] font-bold text-fg-subtle uppercase tracking-wider mb-1">Custom Persona Prompt</label>
                                                            <textarea
                                                                value={directorPersonaPromptOverride}
                                                                onChange={(e) => {
                                                                    const next = e.target.value;
                                                                    setDirectorPersonaPromptOverride(next);
                                                                    updateBible({ directorPersonaPrompt: next });
                                                                }}
                                                                className="w-full bg-panel border border-line rounded-lg p-2 text-xs focus:ring-2 focus:ring-accent transition-shadow"
                                                                rows={3}
                                                                placeholder="e.g., minimalist framing, clinical lighting, slow push-ins, restrained color"
                                                            />
                                                        </div>
                                                    )}
                                                    <div className="mt-4 bg-panel/60 border border-line rounded-lg p-3">
                                                        <div className="flex items-center justify-between mb-2">
                                                            <span className="text-[10px] uppercase tracking-wider text-fg-subtle">Persona Stacks</span>
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setPersonaPresetPersonaId(directorPersona);
                                                                    setPersonaPresetCameraId(cameraPresetId);
                                                                    setPersonaPresetLensId(lensPresetId);
                                                                    setPersonaPresetLightingId(personaPresetLightingId || (LIGHTING_PRESETS[0]?.id || 'golden'));
                                                                }}
                                                                className="text-[10px] text-accent hover:text-fg"
                                                            >
                                                                Use Current
                                                            </button>
                                                        </div>
                                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                                            <input
                                                                type="text"
                                                                value={personaPresetName}
                                                                onChange={(e) => setPersonaPresetName(e.target.value)}
                                                                placeholder="Stack name"
                                                                className="w-full bg-panel border border-line rounded-lg p-2 text-xs focus:ring-2 focus:ring-accent"
                                                            />
                                                            <select
                                                                value={personaPresetPersonaId}
                                                                onChange={(e) => setPersonaPresetPersonaId(e.target.value)}
                                                                className="w-full bg-panel border border-line rounded-lg p-2 text-xs focus:ring-2 focus:ring-accent"
                                                            >
                                                                {directorPersonas.map((persona) => (
                                                                    <option key={persona.id} value={persona.id}>{persona.label}</option>
                                                                ))}
                                                            </select>
                                                            <select
                                                                value={personaPresetCameraId}
                                                                onChange={(e) => setPersonaPresetCameraId(e.target.value)}
                                                                className="w-full bg-panel border border-line rounded-lg p-2 text-xs focus:ring-2 focus:ring-accent"
                                                            >
                                                                {CAMERA_PRESETS.map((preset) => (
                                                                    <option key={preset.id} value={preset.id}>{preset.label}</option>
                                                                ))}
                                                            </select>
                                                            <select
                                                                value={personaPresetLensId}
                                                                onChange={(e) => setPersonaPresetLensId(e.target.value)}
                                                                className="w-full bg-panel border border-line rounded-lg p-2 text-xs focus:ring-2 focus:ring-accent"
                                                            >
                                                                {LENS_PRESETS.map((preset) => (
                                                                    <option key={preset.id} value={preset.id}>{preset.label}</option>
                                                                ))}
                                                            </select>
                                                            <select
                                                                value={personaPresetLightingId}
                                                                onChange={(e) => setPersonaPresetLightingId(e.target.value)}
                                                                className="w-full bg-panel border border-line rounded-lg p-2 text-xs focus:ring-2 focus:ring-accent md:col-span-2"
                                                            >
                                                                {LIGHTING_PRESETS.map((preset) => (
                                                                    <option key={preset.id} value={preset.id}>{preset.label}</option>
                                                                ))}
                                                            </select>
                                                        </div>
                                                        <div className="mt-2 flex items-center gap-2">
                                                            <button
                                                                type="button"
                                                                onClick={handleSavePersonaPreset}
                                                                className="bg-card hover:brightness-110 text-fg text-xs px-3 py-2 rounded-lg"
                                                            >
                                                                Save Stack
                                                            </button>
                                                        </div>
                                                        {personaPresets.length > 0 && (
                                                            <div className="mt-3 space-y-2">
                                                                {personaPresets.map((preset) => (
                                                                    <div key={preset.id} className="flex flex-col gap-2 bg-panel border border-line rounded-lg p-2">
                                                                        <div className="text-xs font-semibold text-fg">{preset.label}</div>
                                                                        <div className="text-[10px] text-fg-muted">
                                                                            Director: {(directorPersonas.find((p) => p.id === preset.directorPersonaId) || directorPersonas[0]).label}
                                                                            {' · '}Camera: {(CAMERA_PRESETS.find((p) => p.id === preset.cameraPresetId) || CAMERA_PRESETS[0]).label}
                                                                            {' · '}Lens: {(LENS_PRESETS.find((p) => p.id === preset.lensPresetId) || LENS_PRESETS[0]).label}
                                                                            {' · '}Light: {(LIGHTING_PRESETS.find((p) => p.id === preset.lightingPresetId) || LIGHTING_PRESETS[0]).label}
                                                                        </div>
                                                                        <div className="flex items-center gap-2">
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => handleApplyPersonaPreset(preset)}
                                                                                className="text-[10px] text-success hover:text-success font-semibold"
                                                                            >
                                                                                Apply to All Shots
                                                                            </button>
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => handleLoadPersonaPreset(preset)}
                                                                                className="text-[10px] text-accent hover:text-accent font-semibold"
                                                                            >
                                                                                Load
                                                                            </button>
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => handleDeletePersonaPreset(preset.id)}
                                                                                className="text-[10px] text-danger hover:text-danger font-semibold"
                                                                            >
                                                                                Delete
                                                                            </button>
                                                                        </div>
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        )}
                                                <details className="script-more">
                                                    <summary>Project group and subgroup</summary>
                                                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                                                    <div>
                                                        <label className="block text-xs font-bold text-fg-muted uppercase tracking-wider mb-1">Project Group</label>
                                                        <input
                                                            type="text"
                                                            value={storyBible.projectGroup || ''}
                                                            onChange={e => updateBible({ projectGroup: e.target.value })}
                                                            className="w-full bg-panel border border-line rounded-lg p-3 text-sm focus:ring-2 focus:ring-accent transition-shadow text-fg"
                                                            placeholder="Client / Show / Franchise"
                                                        />
                                                    </div>
                                                    <div>
                                                        <label className="block text-xs font-bold text-fg-muted uppercase tracking-wider mb-1">Subgroup</label>
                                                        <input
                                                            type="text"
                                                            value={storyBible.projectSubgroup || ''}
                                                            onChange={e => updateBible({ projectSubgroup: e.target.value })}
                                                            className="w-full bg-panel border border-line rounded-lg p-3 text-sm focus:ring-2 focus:ring-accent transition-shadow text-fg"
                                                            placeholder="Campaign / Season / Batch"
                                                        />
                                                    </div>
                                                </div>
                                                </details>
                                                    </div>
                                                </details>
                                            </div>
</>)}
{(inspTab === 'art' || inspTab === 'film') && (<>
                                            <SavedLooksBar
                                                visualStyle={visualStyle}
                                                filmLook={storyBible.filmLook}
                                                filmLookLocked={Boolean(storyBible.filmLook?.locked)}
                                                onApply={(look) => {
                                                    setVisualStyle(look.visualStyle);
                                                    updateBible(storyBible.filmLook?.locked ? { selectedStyle: look.visualStyle } : { selectedStyle: look.visualStyle, filmLook: look.filmLook });
                                                }}
                                            />
                                            {styleTab === 'film' && (
                                                <FilmLookPanel
                                                    settings={storyBible.filmLook}
                                                    onChange={(next) => updateBible({ filmLook: next })}
                                                    artStyleIsNotPhotographic={Boolean(styleLock)}
                                                />
                                            )}
                                            {styleTab === 'film' && !isFilmLookEmpty(storyBible.filmLook) && (
                                                <FilmLookDriftCheck shots={shotPrompts.map((s) => ({ shot: s.shot, imageUrl: s.imageUrl }))} />
                                            )}
                                            <div className={styleTab === 'art' ? '' : 'hidden'}>
                                                <div className="flex justify-between items-center mb-1">
                                                    <label className="block text-xs font-bold text-fg-muted uppercase tracking-wider">Visual Style</label>
                                                    <button onClick={() => setShowPresets(!showPresets)} className="text-xs text-accent hover:text-fg flex items-center gap-1">
                                                        <PaletteIcon className="w-3 h-3" /> Presets
                                                    </button>
                                                </div>

                                                {showPresets && (
                                                    <div className="mb-3 bg-panel p-3 rounded-lg border border-line animate-fadeIn">
                                                        <div className="space-y-3">
                                                            <div>
                                                                <span className="text-xs text-fg-subtle block mb-2">Visual Style Presets</span>
                                                                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2 max-h-[300px] overflow-y-auto pr-1">
                                                                    {RICH_STYLE_PRESETS.map(preset => (
                                                                        <button
                                                                            key={preset.id}
                                                                            onClick={() => {
                                                                                addPreset(preset.prompt);
                                                                                setVisualStyle(preset.prompt);
                                                                                setShowPresets(false);
                                                                            }}
                                                                            className="relative group rounded-lg overflow-hidden border border-line hover:border-accent hover:ring-2 hover:ring-accent/50 transition-all aspect-video flex-shrink-0 bg-card"
                                                                        >
                                                                            <img src={preset.image} alt={preset.label} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                                                                            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent flex flex-col justify-end p-2">
                                                                                <span className="text-[10px] font-bold text-fg leading-tight drop-shadow-md">{preset.label}</span>
                                                                            </div>
                                                                        </button>
                                                                    ))}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>
                                                )}

                                                <textarea
                                                    value={visualStyle}
                                                    onChange={e => {
                                                        const next = e.target.value;
                                                        setVisualStyle(next);
                                                        updateBible({ selectedStyle: next });
                                                    }}
                                                    className="w-full bg-panel border border-line rounded-lg p-3 text-sm focus:ring-2 focus:ring-accent transition-shadow"
                                                    rows={3}
                                                    placeholder="e.g., Cyberpunk, Neo-Noir..."
                                                />
                                                {styleLock && (
                                                    <p className="mt-1 text-xs text-fg-muted">
                                                        Style lock on: {styleLock.medium}. Photo wording (camera body, lens, “studio”, “photo of”) is left out of image prompts.
                                                    </p>
                                                )}
                                                {(worldLook.style || worldLook.never.length > 0) && (
                                                    <p className="mt-1 text-xs text-fg-muted">
                                                        World → Look is added to every image prompt{worldLook.never.length > 0 ? `, with ${worldLook.never.length} thing${worldLook.never.length === 1 ? '' : 's'} to keep out` : ''}.
                                                    </p>
                                                )}
                                            </div>
                                            {styleTab === 'art' && styleSuggestions.length > 0 && (
                                                <div>
                                                    <span className="text-xs font-bold text-accent block mb-2">AI Suggested Styles:</span>
                                                    <div className="flex flex-wrap gap-2">
                                                        {styleSuggestions.map(style => (
                                                            <button key={style} onClick={() => addPreset(style)} className="flex items-center gap-1 text-[10px] bg-accent-fill/50 hover:brightness-110 text-accent px-2 py-1 rounded-full border border-indigo-700 transition-colors">
                                                                <SparklesIcon className="w-3 h-3" /> {style}
                                                            </button>
                                                        ))}
                                                    </div>
                                                </div>
                                            )}
</>)}
                                        </div>
                                    </section>
                                    {inspTab === 'moodboard' && (<div className="script-section">
                                        <div className="flex items-start justify-between gap-3">
                                            <div>
                                                <p className="text-xs text-fg-muted">Collect style references for preproduction.</p>
                                            </div>
                                            <button
                                                onClick={() => setShowMoodboard(prev => !prev)}
                                                className="text-xs text-accent hover:text-fg font-semibold"
                                            >
                                                {showMoodboard ? 'Hide' : 'Create'}
                                            </button>
                                        </div>
                                        {!showMoodboard ? (
                                            <div className="mt-4 text-sm text-fg-muted">
                                                Add a moodboard when you want visual direction before concepting.
                                            </div>
                                        ) : (
                                            <div className="mt-4 space-y-3">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <input
                                                        type="file"
                                                        ref={moodboardFileInputRef}
                                                        onChange={(e) => {
                                                            handleMoodboardUpload(e.target.files);
                                                            if (e.currentTarget) e.currentTarget.value = '';
                                                        }}
                                                        className="hidden"
                                                        accept="image/*"
                                                        multiple
                                                    />
                                                    <button
                                                        onClick={() => moodboardFileInputRef.current?.click()}
                                                        className="text-xs bg-action hover:brightness-110 text-white px-3 py-2 rounded flex items-center gap-2"
                                                    >
                                                        <UploadIcon className="w-3 h-3" /> Upload Images
                                                    </button>
                                                    <button
                                                        onClick={() => autoLinkMoodboardToConcept()}
                                                        disabled={moodboardItems.length === 0 || !apiKeyReady}
                                                        className="text-xs bg-success-fill hover:brightness-110 disabled:bg-raised disabled:text-fg-muted disabled:cursor-not-allowed text-white px-3 py-2 rounded flex items-center gap-2"
                                                    >
                                                        <SparklesIcon className="w-3 h-3" /> Auto-Link to Concept
                                                    </button>
                                                    {moodboardItems.length > 0 && (
                                                        <button
                                                            onClick={handleMoodboardClear}
                                                            className="text-xs bg-raised hover:bg-raised-2 text-fg px-3 py-2 rounded flex items-center gap-2"
                                                        >
                                                            <TrashIcon className="w-3 h-3" /> Clear
                                                        </button>
                                                    )}
                                                    <span className="text-xs text-fg-subtle">{moodboardItems.length} items</span>
                                                </div>
                                                {moodboardLinkSummary && (
                                                    <div className="text-xs text-success bg-success/20 border border-success/40 rounded-lg px-3 py-2">
                                                        {moodboardLinkSummary}
                                                    </div>
                                                )}
                                                {moodboardLinkProgress && (
                                                    <div className="text-xs text-accent bg-accent/20 border border-accent/40 rounded-lg px-3 py-2">
                                                        {moodboardLinkProgress.phase === 'analyzing' ? 'Analyzing' : 'Mapping'}{' '}
                                                        {moodboardLinkProgress.processed}/{moodboardLinkProgress.total}
                                                    </div>
                                                )}
                                                {moodboardLinkReport.length > 0 && (
                                                    <div className="border border-line rounded-lg p-3 bg-panel/40 space-y-2">
                                                        <div className="text-[10px] uppercase tracking-wider text-fg-muted">Auto-Link Report</div>
                                                        <div className="max-h-40 overflow-y-auto space-y-1 pr-1">
                                                            {moodboardLinkReport.map((entry) => (
                                                                <div key={`${entry.itemId}-${entry.action}-${entry.targetName || 'none'}`} className="flex items-start justify-between gap-3 text-[11px] border border-line rounded px-2 py-1 bg-panel/60">
                                                                    <div className="min-w-0">
                                                                        <div className="text-fg truncate">{entry.label}</div>
                                                                        <div className="text-fg-subtle truncate">
                                                                            {entry.type}
                                                                            {entry.targetName ? ` -> ${entry.targetName}` : ''}
                                                                            {` (${Math.round(entry.confidence * 100)}%)`}
                                                                        </div>
                                                                    </div>
                                                                    <div className="text-right">
                                                                        <div className={
                                                                            entry.action === 'linked'
                                                                                ? 'text-success'
                                                                                : entry.action === 'created'
                                                                                    ? 'text-accent'
                                                                                    : 'text-warn'
                                                                        }>
                                                                            {entry.action}
                                                                        </div>
                                                                        <div className="text-fg-subtle">{entry.reason}</div>
                                                                        {(entry.action === 'linked' || entry.action === 'created') && entry.decision === 'pending' && (
                                                                            <div className="mt-1 flex items-center justify-end gap-1">
                                                                                <button
                                                                                    onClick={() => handleApproveMoodboardLink(entry.itemId)}
                                                                                    className="text-[10px] px-2 py-1 rounded bg-success-fill hover:brightness-110 text-white"
                                                                                >
                                                                                    Approve
                                                                                </button>
                                                                                <button
                                                                                    onClick={() => handleRejectMoodboardLink(entry.itemId)}
                                                                                    className="text-[10px] px-2 py-1 rounded bg-danger-fill hover:brightness-110 text-white"
                                                                                >
                                                                                    Reject
                                                                                </button>
                                                                            </div>
                                                                        )}
                                                                        {(entry.action === 'linked' || entry.action === 'created') && entry.decision !== 'pending' && (
                                                                            <div className={entry.decision === 'approved' ? 'text-[10px] text-success mt-1' : 'text-[10px] text-danger mt-1'}>
                                                                                {entry.decision}
                                                                            </div>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    </div>
                                                )}
                                                {moodboardItems.length === 0 ? (
                                                    <div className="text-xs text-fg-subtle border border-dashed border-line rounded-lg p-4 text-center">
                                                        Upload references if you want a moodboard.
                                                    </div>
                                                ) : (
                                                    <div className="grid grid-cols-2 gap-3">
                                                        {moodboardItems.map(item => (
                                                            <div key={item.id} className="relative aspect-video bg-panel rounded-lg overflow-hidden border border-line">
                                                                <img src={item.url} alt="Moodboard" className="w-full h-full object-cover" />
                                                                <button
                                                                    onClick={() => handleMoodboardRemove(item.id)}
                                                                    className="absolute top-2 right-2 bg-black/60 text-white text-[10px] px-2 py-1 rounded"
                                                                >
                                                                    Remove
                                                                </button>
                                                            </div>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>)}
                                </div>}>
                                <div className="script-page__editor">
                                    <div className="bg-card rounded-xl border border-line flex-grow flex flex-col overflow-hidden shadow-xl relative">
                                        <div className="pf-card-head">
                                            <h3 className="pf-card-head__title">Script</h3>
                                            <span className="pf-badge">{scriptInputMode === 'generate' && canGenerateScript ? 'AI Writer' : 'Editor'}</span>
                                            {!(storyBible.script || '').trim() && scriptInputMode !== 'generate' ? <span className="pf-card-head__hint">Type or paste your script below, or use Import above.</span> : null}
                                        </div>

                                        {scriptInputMode === 'generate' && canGenerateScript && (
                                            <div className="p-4 bg-panel border-b border-line">
                                                <div className="flex flex-col gap-2">
                                                    <textarea
                                                        value={scriptGenerationPrompt}
                                                        onChange={e => setScriptGenerationPrompt(e.target.value)}
                                                        placeholder="Describe your story idea: who it is about, what happens, the tone, anything the script must include..."
                                                        rows={6}
                                                        aria-label="Story idea"
                                                        className="w-full bg-card border border-line-strong rounded-lg p-3 text-sm leading-relaxed resize-y min-h-[120px] focus:ring-1 focus:ring-accent"
                                                    />
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <select
                                                            value={scriptLength}
                                                            onChange={(e) => {
                                                                const val = e.target.value as ScriptLength;
                                                                setScriptLength(val);
                                                                updateBible({ projectType: val });
                                                            }}
                                                            className="bg-card border border-line-strong rounded-lg p-2 text-sm text-fg-muted"
                                                        >
                                                            <option value="teaser">Teaser (30s)</option>
                                                            <option value="social-short">Social / Reels Short (15-60s)</option>
                                                            <option value="micro-drama">Micro Drama (45-120s)</option>
                                                            <option value="reelshort">ReelShort Episode (2-4m)</option>
                                                            <option value="commercial">Commercial / Ad (30-60s)</option>
                                                            <option value="trailer">Trailer (60s)</option>
                                                            <option value="explainer">Explainer / Educational (2-5m)</option>
                                                            <option value="short">Short (5-10m)</option>
                                                            <option value="documentary-treatment">Documentary Treatment (5-20m)</option>
                                                            <option value="audiobook">Audiobook / Narration</option>
                                                            <option value="feature">Feature Treatment</option>
                                                            <option value="series-pilot">Series Pilot</option>
                                                        </select>
                                                        <label className="flex items-center gap-1 text-sm text-fg-muted">
                                                            <span>Minutes</span>
                                                            <input
                                                                type="number" inputMode="numeric" min={1} max={MAX_SCRIPT_MINUTES} step={1}
                                                                value={scriptMinutesText}
                                                                onChange={(e) => setScriptMinutesText(e.target.value)}
                                                                placeholder="Auto"
                                                                list="script-minute-choices"
                                                                aria-label="Script length in minutes (empty: use the length type)"
                                                                className="w-20 bg-card border border-line-strong rounded-lg p-2 text-sm"
                                                            />
                                                            <datalist id="script-minute-choices">{SCRIPT_MINUTE_CHOICES.map((value) => <option key={value} value={value} />)}</datalist>
                                                        </label>
                                                        <select
                                                            value={scriptWritingMode}
                                                            onChange={(e) => setScriptWritingMode(e.target.value as 'fast' | 'slow')}
                                                            className="bg-card border border-line-strong rounded-lg p-2 text-sm text-fg-muted"
                                                        >
                                                            <option value="fast">Fast Mode</option>
                                                            <option value="slow">Slow Quality</option>
                                                        </select>
                                                    </div>
                                                    <button onClick={() => { void handleGenerateScript(parseScriptMinutes(scriptMinutesText) ?? undefined); }} className="bg-action hover:brightness-110 text-white font-bold py-2 rounded-lg text-sm w-full">
                                                        {scriptWritingMode === 'fast' ? 'Generate (Fast)' : 'Generate (Quality)'}
                                                    </button>
                                                    {scriptMinutesText.trim() && parseScriptMinutes(scriptMinutesText) === null && <p className="text-[11px] text-fg-muted" role="status">Minutes must be a number from 1 to {MAX_SCRIPT_MINUTES}. Until then the length type above is used.</p>}
                                                    {parseScriptMinutes(scriptMinutesText) !== null && <p className="text-[11px] text-fg-muted" role="status">The writer is asked for about {parseScriptMinutes(scriptMinutesText)} minutes (about {scriptWordTarget(parseScriptMinutes(scriptMinutesText)!)} words). The length type above then only sets the kind of script. A very long script may come out shorter than asked; use Script Doctor or write it in parts.</p>}
                                                    <p className="text-[11px] text-fg-muted">
                                                        Tip: use <span className="text-accent">Image -&gt; Script</span> above to generate from visual references.
                                                    </p>
                                                </div>
                                            </div>
                                        )}

                                        <div className="relative flex-grow script-page__text">
                                            <textarea
                                                ref={scriptTextAreaRef}
                                                value={storyBible.script}
                                                onChange={e => updateBible({ script: e.target.value })}
                                                onSelect={handleScriptSelect}
                                                className="w-full h-full bg-panel p-8 font-mono text-sm text-fg-muted leading-relaxed resize-none focus:outline-none"
                                                placeholder="INT. SCENE - DAY..."
                                                spellCheck={false}
                                            />

                                            {/* Interactive Edit Popup */}
                                            {showEditPopup && selectedScriptText && (
                                                <div className="absolute bottom-4 right-4 left-4 bg-card border border-accent rounded-lg shadow-2xl p-4 animate-slideUp z-20">
                                                    <div className="flex justify-between items-start mb-2">
                                                        <h4 className="text-sm font-bold text-fg flex items-center gap-2"><MagicWandIcon className="w-4 h-4 text-accent" /> Edit Selection</h4>
                                                        <button onClick={() => setShowEditPopup(false)} className="text-fg-muted hover:text-fg">&times;</button>
                                                    </div>
                                                    <p className="text-xs text-fg-muted mb-2 truncate italic border-l-2 border-line-strong pl-2">"{selectedScriptText}"</p>
                                                    <div className="flex gap-2">
                                                        <input
                                                            type="text"
                                                            value={editInstruction}
                                                            onChange={e => setEditInstruction(e.target.value)}
                                                            placeholder="e.g., Make dialogue funnier, add more tension..."
                                                            className="flex-grow bg-panel border border-line-strong rounded p-2 text-sm text-fg"
                                                            onKeyDown={e => e.key === 'Enter' && handleEditScriptSelection()}
                                                        />
                                                        <button onClick={handleEditScriptSelection} className="bg-action hover:brightness-110 text-white px-4 py-2 rounded text-xs font-bold">Rewrite</button>
                                                    </div>
                                                </div>
                                            )}

                                            {/* Plot Suggestions Overlay */}
                                            {plotSuggestions.length > 0 && (
                                                <div className="absolute top-4 right-4 w-64 bg-card border border-accent rounded-lg shadow-xl p-3 z-20 animate-fadeIn">
                                                    <div className="flex justify-between items-center mb-2">
                                                        <h4 className="text-xs font-bold text-accent">Plot Suggestions</h4>
                                                        <button onClick={() => setPlotSuggestions([])} className="text-fg-subtle hover:text-fg">&times;</button>
                                                    </div>
                                                    <div className="space-y-2">
                                                        {plotSuggestions.map((s, i) => (
                                                            <button key={i} onClick={() => handleAppendBeat(s)} className="w-full text-left text-xs p-2 bg-raised hover:bg-accent-fill/50 rounded border border-line-strong hover:border-accent transition-colors">
                                                                {s}
                                                            </button>
                                                        ))}
                                                    </div>
                                                </div>
                                            )}

                                            {/* Script Report Modal */}
                                            {scriptReport && (
                                                <div className="absolute inset-0 bg-panel/95 backdrop-blur-md z-30 p-8 overflow-y-auto">
                                                    <div className="max-w-3xl mx-auto bg-card border border-line rounded-xl shadow-2xl overflow-hidden">
                                                        <div className="p-6 border-b border-line flex justify-between items-center bg-panel/50">
                                                            <h3 className="text-xl font-bold text-fg flex items-center gap-2">
                                                                <ClipboardCheckIcon className="w-6 h-6 text-accent" /> Script Doctor Report
                                                            </h3>
                                                            <div className="flex items-center gap-2">
                                                                <button
                                                                    onClick={handleApplyScriptDoctor}
                                                                    disabled={isApplyingScriptDoctor}
                                                                    className="bg-teal-600 hover:bg-teal-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold px-3 py-2 rounded"
                                                                >
                                                                    {isApplyingScriptDoctor ? 'Applying...' : 'Apply Improvements'}
                                                                </button>
                                                                <button onClick={() => setScriptReport(null)} className="text-fg-muted hover:text-fg font-bold text-xl">&times;</button>
                                                            </div>
                                                        </div>
                                                        <div className="p-6 grid grid-cols-1 md:grid-cols-3 gap-6">
                                                            <div className="md:col-span-1 text-center border-r border-line pr-6">
                                                                <h4 className="text-xs uppercase font-bold text-fg-subtle mb-2">Overall Quality</h4>
                                                                <div className="relative inline-flex items-center justify-center mb-4">
                                                                    <svg className="w-32 h-32 transform -rotate-90">
                                                                        <circle className="text-line-strong" strokeWidth="8" stroke="currentColor" fill="transparent" r="58" cx="64" cy="64" />
                                                                        <circle className={`${scriptReport.score > 80 ? 'text-success' : scriptReport.score > 60 ? 'text-warn' : 'text-danger'}`} strokeWidth="8" strokeDasharray={365} strokeDashoffset={365 - (365 * scriptReport.score) / 100} strokeLinecap="round" stroke="currentColor" fill="transparent" r="58" cx="64" cy="64" />
                                                                    </svg>
                                                                    <span className="absolute text-4xl font-black text-fg">{scriptReport.score}</span>
                                                                </div>
                                                                <div className="text-left space-y-4">
                                                                    <div>
                                                                        <h5 className="text-xs font-bold text-accent uppercase">Pacing</h5>
                                                                        <p className="text-sm text-fg-muted">{scriptReport.pacingAnalysis}</p>
                                                                    </div>
                                                                    <div>
                                                                        <h5 className="text-xs font-bold text-accent uppercase">Consistency</h5>
                                                                        <p className="text-sm text-fg-muted">{scriptReport.characterConsistency}</p>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                            <div className="md:col-span-2 space-y-6">
                                                                {scriptDoctorStatus && (
                                                                    <div className="text-xs text-accent bg-accent/30 border border-accent/30 rounded-lg px-3 py-2">
                                                                        {scriptDoctorStatus}
                                                                    </div>
                                                                )}
                                                                <div>
                                                                    <h4 className="text-sm font-bold text-fg mb-2 flex items-center gap-2"><ListIcon className="w-4 h-4 text-danger" /> Plot Holes & Logic Gaps</h4>
                                                                    <ul className="list-disc list-inside space-y-1">
                                                                        {scriptReport.plotHoles.map((hole, i) => (
                                                                            <li key={i} className="text-sm text-fg-muted">{hole}</li>
                                                                        ))}
                                                                        {scriptReport.plotHoles.length === 0 && <li className="text-sm text-fg-subtle italic">No major plot holes detected.</li>}
                                                                    </ul>
                                                                </div>
                                                                <div>
                                                                    <h4 className="text-sm font-bold text-fg mb-2 flex items-center gap-2"><SparklesIcon className="w-4 h-4 text-warn" /> Golden Shots (Visual Enhancements)</h4>
                                                                    <div className="space-y-3">
                                                                        {scriptReport.goldenShots.map((shot, i) => (
                                                                            <div key={i} className="bg-raised/50 p-3 rounded-lg border border-line-strong">
                                                                                <div className="flex justify-between mb-1">
                                                                                    <span className="text-xs font-bold text-fg bg-raised-2 px-2 py-0.5 rounded">{shot.sceneHeader}</span>
                                                                                </div>
                                                                                <p className="text-xs text-fg-muted mb-1">{shot.description}</p>
                                                                                <p className="text-sm text-warn font-medium">✨ {shot.visualEnhancement}</p>
                                                                            </div>
                                                                        ))}
                                                                    </div>
                                                                </div>
                                                                <div>
                                                                    <h4 className="text-sm font-bold text-fg mb-2">Dialogue Notes</h4>
                                                                    <ul className="list-disc list-inside space-y-1">
                                                                        {scriptReport.dialogueNotes.map((note, i) => (
                                                                            <li key={i} className="text-sm text-fg-muted">{note}</li>
                                                                        ))}
                                                                    </ul>
                                                                </div>
                                                                {scriptDoctorPreview && (
                                                                    <div className="space-y-3">
                                                                        <div>
                                                                            <h4 className="text-sm font-bold text-fg mb-2">Applied Changes</h4>
                                                                            <ul className="list-disc list-inside space-y-1">
                                                                                {scriptDoctorPreview.summary.map((item, i) => (
                                                                                    <li key={i} className="text-sm text-fg-muted">{item}</li>
                                                                                ))}
                                                                            </ul>
                                                                        </div>
                                                                        <div>
                                                                            <div className="flex items-center justify-between mb-2">
                                                                                <h5 className="text-xs font-bold text-fg-muted uppercase">Diff</h5>
                                                                                <button
                                                                                    onClick={() => navigator.clipboard.writeText(scriptDoctorPreview.diff)}
                                                                                    className="text-[10px] text-accent hover:text-accent"
                                                                                >
                                                                                    Copy Diff
                                                                                </button>
                                                                            </div>
                                                                            <pre className="text-[11px] text-fg-muted bg-panel/60 border border-line rounded-lg p-3 max-h-64 overflow-auto whitespace-pre-wrap">
                                                                                {scriptDoctorPreview.diff}
                                                                            </pre>
                                                                        </div>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                                </SplitWithInspector>
                                </div>
                            </div>
);
};

export default ScriptPhase;
