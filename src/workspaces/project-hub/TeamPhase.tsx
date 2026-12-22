// Extracted from ProjectHubWorkspace.tsx (audit A-007, L-19): the TeamPhase block of the render. Everything it reads comes in as props.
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
import ReviewPhase from './ReviewPhase';
import WorldbuildingPhase from './WorldbuildingPhase';
import type { ProjectChatMessage } from '../../types';
import type { ProjectCollaborator } from '../../types';
import type { ProjectMeetingLink } from '../../types';
import type { ProjectCollaboration } from '../../types';
import type { ProjectStorageLink } from '../../types';

import type { ProjectSyncStatus } from '../../sdk/storyProjectDefaults';

export type TeamPhaseProps = {
  activeChatThreadId: string;
  activeProfileName: string;
  addCollaborator: () => void;
  addMeetingLink: () => void;
  addStorageLink: () => void;
  canSelectSyncFolder: boolean;
  chatAttachments: ProjectChatAttachment[];
  chatFileInputRef: React.MutableRefObject<HTMLInputElement>;
  chatMessage: string;
  chatMessages: ProjectChatMessage[];
  collaborators: ProjectCollaborator[];
  formatMeetingProvider: (provider: ProjectMeetingProvider) => "Google Meet" | "Microsoft Teams" | "Zoom";
  formatStorageProvider: (provider: ProjectStorageProvider) => "Google Drive" | "OneDrive" | "Dropbox" | "Shared Link";
  handleChatAttachmentUpload: (files: FileList | null) => Promise<void>;
  handlePickSyncFolder: () => Promise<void>;
  handleSelectChatThread: (value: string) => void;
  handleSendChatMessage: () => void;
  handleSyncProviderChange: (value: string) => void;
  insertMention: (name: string) => void;
  isInSyncRoot: boolean;
  isSyncConfigured: boolean;
  meetingLabel: string;
  meetingLinks: ProjectMeetingLink[];
  meetingProvider: ProjectMeetingProvider;
  meetingUrl: string;
  mentionSuggestions: string[];
  newCollaboratorName: string;
  newCollaboratorRole: ProjectCollaboratorRole;
  onPullFromCloud: () => void;
  onPushToCloud: () => void;
  onReloadProject: () => void;
  projectCollaboration: ProjectCollaboration;
  projectPath: string;
  projectSync: ProjectSyncConfig;
  removeChatAttachment: (id: string) => void;
  removeCollaborator: (id: string) => void;
  removeMeetingLink: (id: string) => void;
  removeStorageLink: (id: string) => void;
  renderChatMessageBody: (body: string) => JSX.Element[];
  setChatMessage: React.Dispatch<React.SetStateAction<string>>;
  setMeetingLabel: React.Dispatch<React.SetStateAction<string>>;
  setMeetingProvider: React.Dispatch<React.SetStateAction<ProjectMeetingProvider>>;
  setMeetingUrl: React.Dispatch<React.SetStateAction<string>>;
  setNewCollaboratorName: React.Dispatch<React.SetStateAction<string>>;
  setNewCollaboratorRole: React.Dispatch<React.SetStateAction<ProjectCollaboratorRole>>;
  setProjectSync: React.Dispatch<React.SetStateAction<ProjectSyncConfig>>;
  setStorageLabel: React.Dispatch<React.SetStateAction<string>>;
  setStorageProvider: React.Dispatch<React.SetStateAction<ProjectStorageProvider>>;
  setStorageUrl: React.Dispatch<React.SetStateAction<string>>;
  shotPrompts: ShotPrompt[];
  storageLabel: string;
  storageLinks: ProjectStorageLink[];
  storageProvider: ProjectStorageProvider;
  storageUrl: string;
  syncProviderLabel: "Google Drive" | "Dropbox" | "Not configured";
  syncStatus: ProjectSyncStatus;
  updateCollaborator: (id: string, updates: Partial<{ name: string; role: ProjectCollaboratorRole; }>) => void;
};

const TeamPhase: React.FC<TeamPhaseProps> = ({
  activeChatThreadId,
  activeProfileName,
  addCollaborator,
  addMeetingLink,
  addStorageLink,
  canSelectSyncFolder,
  chatAttachments,
  chatFileInputRef,
  chatMessage,
  chatMessages,
  collaborators,
  formatMeetingProvider,
  formatStorageProvider,
  handleChatAttachmentUpload,
  handlePickSyncFolder,
  handleSelectChatThread,
  handleSendChatMessage,
  handleSyncProviderChange,
  insertMention,
  isInSyncRoot,
  isSyncConfigured,
  meetingLabel,
  meetingLinks,
  meetingProvider,
  meetingUrl,
  mentionSuggestions,
  newCollaboratorName,
  newCollaboratorRole,
  onPullFromCloud,
  onPushToCloud,
  onReloadProject,
  projectCollaboration,
  projectPath,
  projectSync,
  removeChatAttachment,
  removeCollaborator,
  removeMeetingLink,
  removeStorageLink,
  renderChatMessageBody,
  setChatMessage,
  setMeetingLabel,
  setMeetingProvider,
  setMeetingUrl,
  setNewCollaboratorName,
  setNewCollaboratorRole,
  setProjectSync,
  setStorageLabel,
  setStorageProvider,
  setStorageUrl,
  shotPrompts,
  storageLabel,
  storageLinks,
  storageProvider,
  storageUrl,
  syncProviderLabel,
  syncStatus,
  updateCollaborator,
}) => (
<div className="team-page">
                                <div className="phase-bar flex justify-between items-end">
                                    <div>
                                        <h2 className="text-2xl font-bold text-fg">Team</h2>
                                        <p className="text-fg-muted text-sm mt-1">Keep the crew in sync: shared folder, collaborators, chat and meeting links live here instead of the script.</p>
                                    </div>
                                </div>
                                <div className="team-page__grid">
                                        <details className="script-section" open>
                                            <summary className="script-section__summary"><span>Cloud Sync</span><small>Shared folder and collaborators</small></summary>
                                            <div className="flex items-start justify-between gap-3">
                                                <div>
                                                    <p className="text-xs text-fg-muted">Link a shared folder to keep everyone up to date.</p>
                                                </div>
                                                <div className="text-[10px] text-fg-subtle uppercase tracking-wider">
                                                    {activeProfileName ? `You: ${activeProfileName}` : 'No profile'}
                                                </div>
                                            </div>
                                            <div className="mt-4 space-y-4">
                                                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                                                    <div>
                                                        <label className="block text-xs font-bold text-fg-muted uppercase tracking-wider mb-1">Provider</label>
                                                        <select aria-label="Cloud sync provider"
                                                            value={projectSync.provider || ''}
                                                            onChange={(e) => handleSyncProviderChange(e.target.value)}
                                                            className="w-full bg-panel border border-line rounded-lg p-3 text-sm focus:ring-2 focus:ring-accent transition-shadow text-fg"
                                                        >
                                                            <option value="">Not configured</option>
                                                            <option value="dropbox">Dropbox</option>
                                                            <option value="google-drive">Google Drive</option>
                                                        </select>
                                                    </div>
                                                    <div>
                                                        <label className="block text-xs font-bold text-fg-muted uppercase tracking-wider mb-1">Sync Folder</label>
                                                        <div className="flex gap-2">
                                                            <input
                                                                type="text"
                                                                value={projectSync.rootPath || ''}
                                                                readOnly
                                                                className="flex-1 bg-panel border border-line rounded-lg p-3 text-xs text-fg-muted"
                                                                placeholder="Choose a shared folder"
                                                            />
                                                            <button
                                                                onClick={handlePickSyncFolder}
                                                                disabled={!canSelectSyncFolder}
                                                                className="text-xs bg-raised hover:bg-raised-2 disabled:bg-card disabled:text-fg-subtle text-fg px-3 rounded-lg"
                                                            >
                                                                Browse
                                                            </button>
                                                        </div>
                                                    </div>
                                                </div>
                                                <label className="flex items-center gap-2 text-xs text-fg-muted">
                                                    <input
                                                        type="checkbox"
                                                        checked={projectSync.autoSync !== false}
                                                        onChange={(e) => setProjectSync(prev => ({ ...prev, autoSync: e.target.checked }))}
                                                    />
                                                    Auto-sync in the background
                                                </label>
                                                <div className="flex flex-wrap items-center gap-2 text-xs text-fg-muted">
                                                    <span className="px-2 py-1 rounded-full bg-panel border border-line">
                                                        {syncProviderLabel}
                                                    </span>
                                                    {projectPath ? (
                                                        <span className={`px-2 py-1 rounded-full border ${isInSyncRoot || !projectSync.rootPath ? 'border-success/40 text-success' : 'border-warn/40 text-warn'}`}>
                                                            {projectSync.rootPath
                                                                ? (isInSyncRoot ? 'Project in sync folder' : 'Project outside sync folder')
                                                                : 'No sync folder selected'}
                                                        </span>
                                                    ) : (
                                                        <span className="px-2 py-1 rounded-full border border-line text-fg-subtle">Save the project to enable sync</span>
                                                    )}
                                                </div>
                                                <div className="flex items-center justify-between bg-panel/60 border border-line rounded-lg p-3">
                                                    <div>
                                                        <div className="text-xs font-semibold text-fg-muted">Status</div>
                                                        <div className="text-[10px] text-fg-subtle">
                                                            {syncStatus.message || (isSyncConfigured ? 'Checking for updates...' : 'Sync not configured')}
                                                        </div>
                                                        {projectCollaboration.lastModifiedBy && (
                                                            <div className="text-[10px] text-fg-subtle mt-1">
                                                                Last saved by {projectCollaboration.lastModifiedBy} - {formatTimestamp(projectCollaboration.lastModifiedAt)}
                                                            </div>
                                                        )}
                                                        {projectSync.remoteModifiedAt && (
                                                            <div className="text-[10px] text-fg-subtle mt-1">
                                                                Cloud updated - {formatTimestamp(projectSync.remoteModifiedAt)}
                                                            </div>
                                                        )}
                                                        {syncStatus.lock?.by && (
                                                            <div className={`text-[10px] mt-1 ${syncStatus.lock.isActive ? 'text-warn' : 'text-success'}`}>
                                                                {syncStatus.lock.isActive
                                                                    ? `Editing lock: ${syncStatus.lock.by} - ${formatTimestamp(syncStatus.lock.at)}`
                                                                    : `Your editing lock is active - ${formatTimestamp(syncStatus.lock.at)}`}
                                                            </div>
                                                        )}
                                                        {syncStatus.incoming?.by && (
                                                            <div className="text-[10px] text-accent mt-1">
                                                                Latest: {syncStatus.incoming.by} - {formatTimestamp(syncStatus.incoming.at)}
                                                            </div>
                                                        )}
                                                    </div>
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        {syncStatus.state === 'incoming' && projectPath && (
                                                            <button
                                                                onClick={onReloadProject}
                                                                className="text-xs bg-action hover:brightness-110 text-white px-3 py-2 rounded-lg"
                                                            >
                                                                Reload
                                                            </button>
                                                        )}
                                                        <button
                                                            onClick={onPushToCloud}
                                                            disabled={!projectPath || !projectSync.provider}
                                                            className="text-xs bg-raised hover:bg-raised-2 disabled:bg-card disabled:text-fg-subtle text-fg px-3 py-2 rounded-lg"
                                                        >
                                                            Push
                                                        </button>
                                                        <button
                                                            onClick={onPullFromCloud}
                                                            disabled={!projectPath || !projectSync.provider}
                                                            className="text-xs bg-raised hover:bg-raised-2 disabled:bg-card disabled:text-fg-subtle text-fg px-3 py-2 rounded-lg"
                                                        >
                                                            Pull
                                                        </button>
                                                    </div>
                                                </div>
                                                <div>
                                                    <div className="flex items-center justify-between mb-2">
                                                        <span className="text-xs font-bold text-fg-muted uppercase tracking-wider">Collaborators</span>
                                                        <span className="text-[10px] text-fg-subtle">{collaborators.length} people</span>
                                                    </div>
                                                    {collaborators.length === 0 ? (
                                                        <div className="text-xs text-fg-subtle border border-dashed border-line rounded-lg p-3 text-center">
                                                            Add collaborators to share this project.
                                                        </div>
                                                    ) : (
                                                        <div className="space-y-2">
                                                            {collaborators.map(collab => (
                                                                <div key={collab.id} className="flex items-center gap-2 bg-panel/60 border border-line rounded-lg p-2">
                                                                    <input
                                                                        value={collab.name}
                                                                        onChange={(e) => updateCollaborator(collab.id, { name: e.target.value })}
                                                                        className="flex-1 bg-transparent text-xs text-fg outline-none"
                                                                    />
                                                                    <select aria-label="Collaborator role"
                                                                        value={collab.role}
                                                                        onChange={(e) => updateCollaborator(collab.id, { role: e.target.value as ProjectCollaboratorRole })}
                                                                        className="bg-panel border border-line rounded px-2 py-1 text-[10px] text-fg-muted"
                                                                    >
                                                                        <option value="owner">Owner</option>
                                                                        <option value="admin">Admin</option>
                                                                        <option value="editor">Editor</option>
                                                                        <option value="viewer">Viewer</option>
                                                                    </select>
                                                                    <button
                                                                        onClick={() => removeCollaborator(collab.id)}
                                                                        className="text-[10px] text-fg-muted hover:text-danger"
                                                                    >
                                                                        Remove
                                                                    </button>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                    <div className="mt-3 flex flex-wrap gap-2">
                                                        <input
                                                            value={newCollaboratorName}
                                                            onChange={(e) => setNewCollaboratorName(e.target.value)}
                                                            placeholder="Add name or email"
                                                            className="flex-1 min-w-[180px] bg-panel border border-line rounded-lg p-2 text-xs text-fg"
                                                        />
                                                        <select aria-label="New collaborator role"
                                                            value={newCollaboratorRole}
                                                            onChange={(e) => setNewCollaboratorRole(e.target.value as ProjectCollaboratorRole)}
                                                            className="bg-panel border border-line rounded-lg p-2 text-xs text-fg"
                                                        >
                                                            <option value="owner">Owner</option>
                                                            <option value="admin">Admin</option>
                                                            <option value="editor">Editor</option>
                                                            <option value="viewer">Viewer</option>
                                                        </select>
                                                        <button
                                                            onClick={addCollaborator}
                                                            className="text-xs bg-action hover:brightness-110 text-white px-3 py-2 rounded-lg"
                                                        >
                                                            Add
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        </details>
                                        <details className="script-section" open>
                                            <summary className="script-section__summary"><span>Team Chat</span><small>Updates, meeting links, shared drives</small></summary>
                                            <div className="flex items-start justify-between gap-3">
                                                <div>
                                                    <p className="text-xs text-fg-muted">Save quick updates, meeting links, and shared drives inside the project.</p>
                                                </div>
                                            </div>
                                            <div className="mt-4 space-y-5">
                                                <div>
                                                    <div className="flex items-center justify-between mb-2">
                                                        <span className="text-xs font-bold text-fg-muted uppercase tracking-wider">Meeting Links</span>
                                                        <span className="text-[10px] text-fg-subtle">{meetingLinks.length} links</span>
                                                    </div>
                                                    {meetingLinks.length === 0 ? (
                                                        <div className="text-xs text-fg-subtle border border-dashed border-line rounded-lg p-3 text-center">
                                                            Add Zoom, Google Meet, or Microsoft Teams links.
                                                        </div>
                                                    ) : (
                                                        <div className="space-y-2">
                                                            {meetingLinks.map(link => (
                                                                <div key={link.id} className="flex flex-wrap items-center gap-2 bg-panel/60 border border-line rounded-lg p-2 text-xs text-fg-muted">
                                                                    <span className="px-2 py-1 rounded-full bg-card text-[10px] text-fg-muted">
                                                                        {formatMeetingProvider(link.provider)}
                                                                    </span>
                                                                    <a href={link.url} target="_blank" rel="noreferrer" className="text-accent hover:text-accent truncate max-w-[220px]">
                                                                        {link.label || link.url}
                                                                    </a>
                                                                    <span className="text-[10px] text-fg-subtle">{formatTimestamp(link.createdAt)}</span>
                                                                    <button
                                                                        onClick={() => removeMeetingLink(link.id)}
                                                                        className="ml-auto text-[10px] text-fg-muted hover:text-danger"
                                                                    >
                                                                        Remove
                                                                    </button>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                    <div className="mt-3 flex flex-wrap gap-2">
                                                        <select aria-label="Meeting provider"
                                                            value={meetingProvider}
                                                            onChange={(e) => setMeetingProvider(e.target.value as ProjectMeetingProvider)}
                                                            className="bg-panel border border-line rounded-lg p-2 text-xs text-fg"
                                                        >
                                                            <option value="google-meet">Google Meet</option>
                                                            <option value="zoom">Zoom</option>
                                                            <option value="microsoft-teams">Microsoft Teams</option>
                                                        </select>
                                                        <input
                                                            value={meetingUrl}
                                                            onChange={(e) => setMeetingUrl(e.target.value)}
                                                            placeholder="https://..."
                                                            className="flex-1 min-w-[180px] bg-panel border border-line rounded-lg p-2 text-xs text-fg"
                                                        />
                                                        <input
                                                            value={meetingLabel}
                                                            onChange={(e) => setMeetingLabel(e.target.value)}
                                                            placeholder="Label (optional)"
                                                            className="flex-1 min-w-[160px] bg-panel border border-line rounded-lg p-2 text-xs text-fg"
                                                        />
                                                        <button
                                                            onClick={addMeetingLink}
                                                            className="text-xs bg-action hover:brightness-110 text-white px-3 py-2 rounded-lg"
                                                        >
                                                            Add
                                                        </button>
                                                    </div>
                                                </div>
                                                <div>
                                                    <div className="flex items-center justify-between mb-2">
                                                        <span className="text-xs font-bold text-fg-muted uppercase tracking-wider">Shared Storage Links</span>
                                                        <span className="text-[10px] text-fg-subtle">{storageLinks.length} links</span>
                                                    </div>
                                                    {storageLinks.length === 0 ? (
                                                        <div className="text-xs text-fg-subtle border border-dashed border-line rounded-lg p-3 text-center">
                                                            Add a shared Dropbox, Google Drive, or OneDrive folder link.
                                                        </div>
                                                    ) : (
                                                        <div className="space-y-2">
                                                            {storageLinks.map(link => (
                                                                <div key={link.id} className="flex flex-wrap items-center gap-2 bg-panel/60 border border-line rounded-lg p-2 text-xs text-fg-muted">
                                                                    <span className="px-2 py-1 rounded-full bg-card text-[10px] text-fg-muted">
                                                                        {formatStorageProvider(link.provider)}
                                                                    </span>
                                                                    <a href={link.url} target="_blank" rel="noreferrer" className="text-accent hover:text-accent truncate max-w-[220px]">
                                                                        {link.label || link.url}
                                                                    </a>
                                                                    <span className="text-[10px] text-fg-subtle">{formatTimestamp(link.createdAt)}</span>
                                                                    <button
                                                                        onClick={() => removeStorageLink(link.id)}
                                                                        className="ml-auto text-[10px] text-fg-muted hover:text-danger"
                                                                    >
                                                                        Remove
                                                                    </button>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                    <div className="mt-3 flex flex-wrap gap-2">
                                                        <select aria-label="Shared folder provider"
                                                            value={storageProvider}
                                                            onChange={(e) => setStorageProvider(e.target.value as ProjectStorageProvider)}
                                                            className="bg-panel border border-line rounded-lg p-2 text-xs text-fg"
                                                        >
                                                            <option value="one-drive">OneDrive</option>
                                                            <option value="google-drive">Google Drive</option>
                                                            <option value="dropbox">Dropbox</option>
                                                            <option value="other">Other</option>
                                                        </select>
                                                        <input
                                                            value={storageUrl}
                                                            onChange={(e) => setStorageUrl(e.target.value)}
                                                            placeholder="Shared folder link"
                                                            className="flex-1 min-w-[180px] bg-panel border border-line rounded-lg p-2 text-xs text-fg"
                                                        />
                                                        <input
                                                            value={storageLabel}
                                                            onChange={(e) => setStorageLabel(e.target.value)}
                                                            placeholder="Label (optional)"
                                                            className="flex-1 min-w-[160px] bg-panel border border-line rounded-lg p-2 text-xs text-fg"
                                                        />
                                                        <button
                                                            onClick={addStorageLink}
                                                            className="text-xs bg-raised hover:bg-raised-2 text-fg px-3 py-2 rounded-lg"
                                                        >
                                                            Add
                                                        </button>
                                                    </div>
                                                </div>
                                                <div>
                                                    <div className="flex items-center justify-between mb-2">
                                                        <span className="text-xs font-bold text-fg-muted uppercase tracking-wider">Project Chat</span>
                                                        <select aria-label="Shared folder scope"
                                                            value={activeChatThreadId}
                                                            onChange={(e) => handleSelectChatThread(e.target.value)}
                                                            className="bg-panel border border-line rounded-lg px-2 py-1 text-[10px] text-fg-muted"
                                                        >
                                                            <option value="project">Project</option>
                                                            {shotPrompts.map(shot => (
                                                                <option key={shot.shot} value={`shot-${shot.shot}`}>
                                                                    Shot {shot.shot}
                                                                </option>
                                                            ))}
                                                        </select>
                                                    </div>
                                                    <div className="bg-panel/60 border border-line rounded-lg p-3 h-56 overflow-y-auto space-y-3">
                                                        {chatMessages.length === 0 ? (
                                                            <div className="text-xs text-fg-subtle border border-dashed border-line rounded-lg p-3 text-center">
                                                                Start the conversation for this thread.
                                                            </div>
                                                        ) : (
                                                            chatMessages.map(message => (
                                                                <div key={message.id} className="text-xs text-fg-muted">
                                                                    <div className="flex flex-wrap items-center gap-2 text-[10px] text-fg-subtle">
                                                                        <span className="text-fg font-semibold">{message.authorName}</span>
                                                                        <span>{formatTimestamp(message.createdAt)}</span>
                                                                        {message.mentions && message.mentions.length > 0 && (
                                                                            <span className="text-accent">Mentions: {message.mentions.join(', ')}</span>
                                                                        )}
                                                                    </div>
                                                                    {message.body && (
                                                                        <div className="mt-1 text-xs text-fg">{renderChatMessageBody(message.body)}</div>
                                                                    )}
                                                                    {message.attachments && message.attachments.length > 0 && (
                                                                        <div className="mt-2 flex flex-wrap gap-2">
                                                                            {message.attachments.map(attachment => {
                                                                                const isImage = attachment.mime.startsWith('image/');
                                                                                return (
                                                                                    <a
                                                                                        key={attachment.id}
                                                                                        href={attachment.url}
                                                                                        download={attachment.name}
                                                                                        className="bg-card border border-line rounded-lg p-2 text-[10px] text-fg-muted hover:border-accent/60"
                                                                                    >
                                                                                        {isImage ? (
                                                                                            <img src={attachment.url} alt={attachment.name} className="w-16 h-16 object-cover rounded" />
                                                                                        ) : (
                                                                                            <div className="w-16 h-16 flex items-center justify-center text-fg-subtle">
                                                                                                File
                                                                                            </div>
                                                                                        )}
                                                                                        <div className="mt-1 truncate max-w-[80px]">{attachment.name}</div>
                                                                                    </a>
                                                                                );
                                                                            })}
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            ))
                                                        )}
                                                    </div>
                                                    {chatAttachments.length > 0 && (
                                                        <div className="mt-3 flex flex-wrap gap-2">
                                                            {chatAttachments.map(attachment => (
                                                                <div key={attachment.id} className="flex items-center gap-2 bg-panel border border-line rounded-lg px-2 py-1 text-[10px] text-fg-muted">
                                                                    <span className="truncate max-w-[140px]">{attachment.name}</span>
                                                                    <button
                                                                        onClick={() => removeChatAttachment(attachment.id)}
                                                                        className="text-fg-muted hover:text-danger"
                                                                    >
                                                                        Remove
                                                                    </button>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                    <div className="mt-3">
                                                        <textarea
                                                            value={chatMessage}
                                                            onChange={(e) => setChatMessage(e.target.value)}
                                                            placeholder="Write a message, use @ to mention"
                                                            className="w-full bg-panel border border-line rounded-lg p-2 text-xs text-fg min-h-[72px]"
                                                        />
                                                        {mentionSuggestions.length > 0 && (
                                                            <div className="mt-2 flex flex-wrap gap-2">
                                                                {mentionSuggestions.map(name => (
                                                                    <button
                                                                        key={name}
                                                                        onClick={() => insertMention(name)}
                                                                        className="text-[10px] bg-raised hover:bg-raised-2 text-fg px-2 py-1 rounded-full"
                                                                    >
                                                                        @{name}
                                                                    </button>
                                                                ))}
                                                            </div>
                                                        )}
                                                        <div className="mt-2 flex flex-wrap items-center gap-2">
                                                            <input
                                                                type="file"
                                                                ref={chatFileInputRef}
                                                                className="hidden"
                                                                onChange={(e) => handleChatAttachmentUpload(e.target.files)}
                                                                multiple
                                                            />
                                                            <button
                                                                onClick={() => chatFileInputRef.current?.click()}
                                                                className="text-xs bg-raised hover:bg-raised-2 text-fg px-3 py-2 rounded-lg flex items-center gap-1"
                                                            >
                                                                <UploadIcon className="w-3 h-3" /> Attach
                                                            </button>
                                                            <button
                                                                onClick={handleSendChatMessage}
                                                                className="text-xs bg-action hover:brightness-110 text-white px-3 py-2 rounded-lg"
                                                            >
                                                                Send
                                                            </button>
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        </details>
                                </div>
                            </div>
);

export default TeamPhase;
