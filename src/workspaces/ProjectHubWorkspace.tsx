import { usableRefinement } from '../services/refinedPrompt';
import { shapeFor } from '../data/videoShape';
import { fitResolution, resolveWantedResolution } from '../config/videoResolutions';
import { projectSerial } from '../services/lateResults';
import { ScrollStrip } from '../components/calm/CalmParts';
import { chosenPlatforms } from '../services/publishPlan';
import { videoResolutionSpecForEngine } from '../services/videoResolutionForEngine';
import type { FalFlux3VideoResolution, FalMinimaxH3Resolution } from '../services/falAiService';
import { generateVeoStudioImage, getVeoStudioJobSummary } from '../services/veoStudioImage';
import { useModelPrefs } from '../components/ModelPicker';
import { isTalkingPictureModel } from '../data/talkingPictures';
import { isModelOptionVisible } from '../services/modelPrefs';
import { storyboardFrameInstruction } from '../services/storyboardFrameInstruction';
import { baseImageForRegeneration, forObjectLook, forObjectPicture, withoutTextCues } from '../services/referencePromptRules';
import { buildObjectPicturePrompt } from '../services/objectPicturePrompt';
import { handAddedContext, matchesReferenceInText, mergeShotContext, normalizeSearchText, tokenize } from '../services/referenceTextMatch';

import React, { useState, useRef, useEffect, useMemo, useCallback, useSyncExternalStore } from 'react';
import BurstFrameShotModal, { shotStartFrame, type BurstSave } from '../components/BurstFrameShotModal';
import { conceptReferenceToBurst, sceneConceptReferences, type BurstReference } from '../services/burstReferences';
import WindowedGrid from '../components/WindowedGrid';
import ShotLookPanel from '../components/ShotLookPanel';
import CoverageReviewPanel from '../components/CoverageReviewPanel';
import AnimaticButton from './project-hub/AnimaticPlayer';
import { takeSpend } from '../services/spendGuard';
import { isStructuredShotPrompt } from '../utils/shotVideoPrompt';
import { isProtected, lockedMessage } from '../services/referenceApproval';
import AudioPolicyPanel, { PolicySelect } from '../components/AudioPolicyPanel';
import { applyAudioPolicyToPrompt, audioPolicyEffects, getProjectAudioPolicies, resolveAudioPolicy } from '../services/audioPolicy';
import { applyMusicSourceToEffects, getProjectMusicSources, resolveMusicSource } from '../services/musicSource';
import { buildSoundtrackFromCues } from '../services/cueBuild';
import { setProjectLanes } from '../services/generationLanes';
import { assembleRoughCutForRun, finalRenderStatus, narrationStatus, recordNarrationForRun, renderFinalForRun, roughCutStatus, type FinishDeps } from '../services/autonomousFinish';
import { shotSpans } from '../services/cueTimeline';
import { makeCueSound } from './sound-pro/audioServices';
import { BURST_ASPECT_RATIOS, BURST_FRAME_SETTINGS, BURST_REFERENCE_VIDEO_MODELS, burstPromptFromArgs, checkBurstFramePrompt } from '../services/burstFrame';
import { registerLiveCommands } from '../mcp/liveCommands';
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
} from '../types';
import { PRODUCTION_FORMATS, getProductionFormat } from '../data/productionFormats';
import { formatSuggestionLines } from '../data/productionFormatHints';
import { COMMERCIAL_SUBJECTS, getCommercialSubject } from '../data/commercialSubjects';
import { CAMERA_MOVEMENT_PRESETS } from '../data/shotPresetIds';
import CinematicPresetPicker from '../components/CinematicPresetPicker';
import { establishingShotOf, nextInScreenOrder, previousInScreenOrder, screenOrder, shotsBeforeInScreenOrder } from '../utils/shotOrder';
import { buildVisualContinuityPrompt, cameraNoteForShot, toShotContinuityReview, type ContinuityImageRole } from '../utils/visualContinuity';
import { buildTakeComparisonPrompt, buildVideoReviewPrompt, extractDialogueLine, isPopulatedShot, mergeVideoReviews, pickBestTake, shotTakes, videoReviewFor, VIDEO_REVIEW_DIMENSIONS, VIDEO_REVIEW_DIMENSION_LABELS, type VideoReviewShotInput } from '../utils/videoReview';
import { analyzeImage, analyzeImages, reviewShotVideoWithGemini, compareShotVideoTakesWithGemini } from '../services/geminiService';
import { withUsageTag, type UsageTag } from '../utils/usageTracker';
import type { ShotVideoReview, ShotVideoTakeComparison } from '../types';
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
} from '../services/geminiService';
import { buildLoreSuggestionPrompt, parseLoreSuggestions } from '../data/loreGuide';
import { summarizeWorld } from '../data/worldbuildingPresets';
import { generateSpeechWithElevenLabs } from '../services/elevenLabsService';
import { describeResolved, resolveVoice } from '../services/resolveVoice';
import { describeNarratedClips, effectiveAudioPolicy } from '../services/narrationClipSound';
import { SOUND_NOTE_PREFIX, silenceClip, silenceNote } from '../services/silentClip';
import { currentHubVoiceEndpoint, settingsVoiceDefault, speakResolved } from '../services/speakResolved';
import { isNarratorVoice } from '../services/narratorVoice';
import { dialogueCapability, isOnScreenSpeaker } from '../services/dialogueRoute';
import { completeSpeakerFromVoice } from '../services/voiceTraits';
import { lockedVoiceFacts } from '../services/lockedVoiceFacts';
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
    generateImageWithRunwayGen4Turbo,
    generateImageWithZTurboImg2Img,
    generateVideoWithKling26,
} from '../services/replicateService';
import { generateImageWithGrok, generateVideoWithGrok } from '../services/xaiService';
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
    generateImageWithFalGptImage25,
    generateImageWithFalFlux3Klein,
    editImageWithFalFlux3Klein,
    generateVideoWithFalHappyHorseText,
    generateVideoWithFalHappyHorseImage,
    generateVideoWithFalFlux3Text,
    generateVideoWithFalFlux3Image,
    generate3dWithFalHunyuan3dV3,
    generate3dWithFalRodinV25,
    generate3dWithFalTrellis2,
} from '../services/falAiService';
import { getMidjourneyConcurrency, generateImagesWithMidjourney, type MidjourneyReference } from '../services/midjourneyAgentService';
import { useGenerationLanes } from '../hooks/useGenerationLanes';
import { dropContextOfReference } from '../services/projectAgentTools';
import { confirmAction, getPendingConfirmations, notify, notifyRemoved } from '../services/appDialogs';
import { keepReplacedCopy } from '../services/keepWork';
import { writesRules } from '../services/wordRules';
import { forgetApproval, gatePrompt, reviewBatch } from '../services/wordRulesGate';
import { setFilmWordMode, withWritingRules } from '../services/wordRulesStore';
import { takeOut } from '../utils/removed';
import { findNameCollision, renameReferenceInShots } from '../services/referenceRename';
import { directorMovementFields } from '../utils/directorAgent';
import { shotStaleness } from '../services/shotIdentity';
import { appendShotKnowledge, shotKnowledgePrompt, shotVideoLensWords } from '../knowledge/registry';
import type { CharacterAgeVariant } from '../types';
import { getLocalModel, runLocalModel, sizeForAspect } from '../services/localModelService';
import { generateImageWithDrawThings, isDrawThingsEditModel, probeDrawThings } from '../services/drawThingsService';
import { generateImageWithMachgen, generateVideoWithMachgen, MACHGEN_VIDEO_MODELS } from '../services/machgenService';
import { VEO_API_MODEL, isVeoModel, isVeoPageModel } from '../services/veoModelNames';
import { getPreferredImageModel } from '../services/localSetupService';
import { getDefaultHubImageModel, getDefaultHubVideoModel, subscribeAiProviderDefaults } from '../services/aiProviderDefaults';
import { describeModelStatus, findModelCapability, isModelTaskSupported } from '../services/modelCapabilityRegistry';
import { generateWithCustomVideoAdapter, getCustomVideoAdapterConfig, getCustomVideoDurationConfig } from '../services/customVideoAdapter';
import { adaptPromptForModel, lockVideoPrompt, promptStyleGuide } from '../services/promptStyle';
import { filmingLooksLine } from '../services/filmingLooks';
import { missingStartFrameMessage, unreadableStartFrameMessage } from '../services/filmingStartFrame';
import { applyCameraMovementToPrompt, applyCameraMovementsToPrompt, movementHintForWriter } from '../services/cameraMovementPrompt';
import { movementPairWarnings } from '../services/cameraLint';
import { planFindings, ruleShotOf, type RuleFinding } from '../services/cameraRuleChecks';
import { loadCustomMovements, mergedMovementPresets, resolveMovementPreset } from '../services/customMovements';
import MyMovementsControl from '../components/MyMovementsControl';
import CameraFeelControls from '../components/CameraFeelControls';
import CameraAdviceNotes from '../components/CameraAdviceNotes';
import MyLensesControl from '../components/MyLensesControl';
import { loadCustomLenses, mergedLensPresets } from '../services/customLenses';
import { importProjectCustomCamera, sameCustomCamera, usedCustomCamera } from '../services/projectCustomCamera';
import { applyCameraFeelToPrompt } from '../services/cameraFeelPrompt';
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
} from '../services/videoNarrationPrompt';
import type { BatchItem } from '../services/batchRun';
import { CuePlanPanel } from '../components/CuePlanPanel';
import { NarratorPanel } from '../components/NarratorPanel';
import { QaPanel } from '../components/QaPanel';
import { PublishPanel } from '../components/PublishPanel';
import { PublishingView } from '../components/PublishingView';
import { withoutExtraDocument } from '../services/extraDocuments';
import { PackageImportButton } from '../components/PackageImportButton';
import { ShotReviewButton } from '../components/ShotReviewGrid';
import { clipVersionsOf, relativeClipPath, savedClipFileUrl, stripClipAudio } from '../services/stripClipAudio';
import { reviewFilmedClip } from '../services/visionClipReview';
import { rankingBatchWarning, readRankingDefault, resolveRanking, type EffectiveRanking, type RankingSelection } from '../services/rankingChoice';
import { rankReferences } from '../services/referenceRanking';
import { readRankingConfig } from '../services/rankingConfig';
import { askRankingModel, textProviderKeyStorage, type TextProviderId } from '../services/referenceRankingProviders';
import { createVisionReviewHistory } from '../services/visionReviewHistory';
import type { VisionProviderId, VisionReference } from '../services/visionReview';
import type { VisionTransport } from '../services/visionReviewProviders';
import { stabilizeClip } from '../services/stabilizeClip';
import { buildExpressionPrompt, buildPosePrompt, buildScaleReferencePrompt, buildSwatchPrompt, buildTurnaroundPrompt } from '../services/characterSheetPrompts';
import { CARD_PLATE_CLEAN_PROMPT, cardTextOf, framePromptForShot, usesAppTextCard } from '../services/textCard';
import { filmingGeminiWarning, geminiNoticeTone, geminiQuotaActive, geminiStepAnnouncer, isGeminiLimitError, localRankReferences, markGeminiQuotaHit } from '../services/filmingRefine';
import { CHAIN_NOTE_PREFIX, chainSourceOf, chainStatuses, chainedPatch, ownStartFramePatch, planStartFrame, unchainedPatch, type ChainPatch } from '../services/frameChain';
import { pickChainFrame } from '../services/chainFrameRead';
import { VISION_REVIEW_MODELS, describeVisionReviewSelection, optionValueToSelection, readVisionReviewDefault, resolveVisionReview, selectionToOptionValue, writeVisionReviewDefault, type VisionReviewSelection } from '../services/visionReviewChoice';
import { continuityAnchorSentence, stripContinuityAnchors } from '../services/filmingAnchors';
import { clearAudioFlags } from '../services/shotChecks';
import { useBatchRun } from '../hooks/useBatchRun';
import { BatchControls } from '../components/BatchControls';
import { SceneRunControls } from '../components/SceneRunControls';
import { ConceptAreaHelp } from '../components/ConceptAreaHelp';
import { ConceptBrandKitPanel } from '../components/ConceptBrandKitPanel';
import { buildWorldLook, joinStyleParts, MOODBOARD_LOOK_ONLY_CATEGORIES, moodboardLook, resolveStyleLock, styleLockWriterNote } from '../services/styleLock';
import { asQuotaErrorIfExhausted, isGeminiQuotaError } from '../services/geminiRetry';
import PromptPreview from '../components/PromptPreview';
import { getFalVideoCatalogEntry, isFalCatalogVideoModel, pickCatalogAspect } from '../services/falVideoCatalog';
import { generateCatalogVideo } from '../services/videoCatalogRouter';
import { startTask } from '../services/taskCenter';
import { calculateProjectProgress, type ProjectProgressMetric } from '../services/projectProgress';
import { getExportState, subscribeExportState } from './export-pro/exportStore';
import { DOP_ENTRY, generateImageWithHiggsfield, higgsfieldHostsVideoModel, isHiggsfieldImageModel } from '../services/higgsfieldService';
import { pickImageModel, pickVideoModel } from '../utils/modelAutoSelect';
import { generateWorldFromImageUrl, generateWorldFromImageViews, generateWorldFromText, getWorldAssetUrls, hasWorldLabsApiKey, MarbleModel } from '../services/worldLabsService';
import { DEFAULT_WORLD_MODEL_ID, getWorldModelGeneratedBy, getWorldModelLabel, getWorldModelOptionsForProvider, normalizeWorldModelId } from '../services/worldModelProviderRegistry';
import { collectMediaIntoProject, loadProjectFromFolder, selectProjectFolder } from '../services/projectService';
import { isReplicateGoogleProvider } from '../services/googleModelProvider';
import {
    ScriptIcon, MagicWandIcon, PdfIcon, UserCircleIcon, LandscapeIcon,
    FilmIcon, CameraIcon, ListIcon, GridIcon, EditIcon, PaletteIcon, BrushIcon, ClipboardCheckIcon, SparklesIcon, BrainIcon, ApertureIcon, BoxIcon, PlayIcon, FolderIcon, ChevronLeftIcon, ChevronRightIcon, UploadIcon, TrashIcon, DownloadIcon, ClapperboardIcon, AudioIcon, ExportIcon
} from '../components/icons';
// Camera images
// Lens images
import { parsePdfScript, extractPdfPageImages } from '../services/pdfParsingService';
import { parseScriptDocument } from '../services/documentParsingService';
import { getBase64FromUrl, fileToBase64, getVideoDuration } from '../utils/helpers';
import { mergeShotsIntoScenes, shotsReplacedByMerge, splitScriptIntoScenes as splitScriptIntoSceneBlocks } from '../utils/directorScenes';
import { preserveShotProductionData, validateDirectorTreatment } from '../utils/directorPlanValidation';
import { applyGeneratedWorldToEnvironmentReference, buildEnvironmentWorldPrompt, buildSetDesignAssetForEnvironmentBlockout, buildSetDesignAssetForEnvironmentWorld, MARBLE_VIEW_AZIMUTH, describeLocationView, environmentPeopleClause, pickEnvironmentViews, pickReferenceAngleForYaw, pickReferenceImageForYaw, yawDistance } from '../utils/environmentWorldModel';
import type { EnvironmentViewSlot } from '../utils/environmentWorldModel';
import { appendConceptReferenceToShotContext } from '../utils/shotContextComposer';
import { RELIGHT_DIRECTIONS, RELIGHT_PRESETS, buildRelightPrompt } from '../utils/relight';
import type { RelightSettings } from '../utils/relight';
import { buildFcpxmlFromShotPrompts, downloadTextFile } from '../utils/fcpxmlExport';
import { STYLE_PRESETS } from '../constants';
import { STYLE_PRESETS as RICH_STYLE_PRESETS } from '../data/styleData';
import { MusicCueField } from '../components/MusicCueField';
import { SHOT_TYPE_PRESETS } from '../data/shotTypeData';
import { LIGHTING_PRESETS } from '../data/lightingData';
import { FilmLookPanel } from '../components/FilmLookPanel';
import { FilmLookDriftCheck } from '../components/FilmLookDriftCheck';
import { characterMotionLinesForShot, characterRuleLinesForShot } from '../services/characterPromptNotes';
import { leaveOutLine } from '../services/shotLeaveOut';
import { relationshipLinesForShot } from '../services/characterRelationships';
import { buildFilmLookPrompt, describeFilmLook, isFilmLookEmpty, normalizeFilmLook } from '../services/filmLook';
import { buildShotFilmLookPrompt, describeFilmLookOverride, normalizeFilmLookOverride, projectFilmLookStrength } from '../services/shotFilmLook';
import SketchCanvas from '../components/SketchCanvas';
import LiveConversation from '../components/LiveConversation';
import { STORY_PROJECT_FEATURES, type StoryProjectFeature } from '../sdk/storyProjectDefaults';
import ExtraAssetsSection from '../components/ExtraAssetsSection';
import ProjectWorldbuildingPanel from '../components/ProjectWorldbuildingPanel';
import { buildExtraAssetPrompt } from '../data/extraAssetTypes';
import SceneWallWorkspace from './SceneWallWorkspace';
import { buildSceneWallFromProjectContext, type SceneWallContextEntry, parseSluglinesFromScript } from '../data/sceneWallTypes';
import BurstScenePanel from '../components/BurstScenePanel';
import { listBurstScenes } from '../services/burstStoryboard';
import { isGeminiEmbedding2Configured, reviewGeminiContinuityForRenderedShots, suggestGeminiContextForShot, suggestGeminiFilmingContextForShot } from '../services/geminiEmbeddingService';
import { getLocalLlmConfig } from '../services/localLlmService';
import { planStoryboardPdfDetailPages } from '../services/storyboardPdfLayout';
import {
    PIPELINE_TEXT_PROVIDERS,
    cancelActivePipelineTextRequests,
    describePipelineTextSelection,
    getPipelineTextAvailability,
    getPipelineTextSelection,
    getResolvedPipelineTextSelection,
    type PipelineTextProviderId,
} from '../services/pipelineTextService';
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
} from './project-hub/types';
import { type ProductionPhase, ALL_PHASES, getPhaseMeta, PHASE_DESCRIPTIONS } from './project-hub/phases';
import { ProviderErrorText } from '../components/ProviderErrorText';
import { recordError } from '../services/errorLog';
import { buildStepPanelSteps, EXPORT_STEP_ID, projectPanelTitle } from './project-hub/stepPanel';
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
} from './project-hub/aspectRatio';
import { COMMON_MODEL_RATIOS, isOffShape, marketingShape } from '../services/marketingShape';
import { veoStudioAspectRatios } from '../services/veoStudioOnline';
import { resolveShotTypePresetId, resolveLightingPresetId } from './project-hub/shotPresetAliases';
import { type LensPreset, CAMERA_PRESETS, LENS_PRESETS_BUILT_IN } from './project-hub/cameraPresets';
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
} from './project-hub/anglePresets';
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
} from './project-hub/outfitAngleModels';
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
    ADDED_IMAGE_MODELS,
    ADDED_IMAGE_MODELS_WITH_REFERENCES,
    MACHGEN_HUB_VIDEO_IDS,
    pickAddedVideoAspect,
    picturePrice,
} from './project-hub/modelCatalogs';
import {
    type DirectorPersona,
    type DirectorSceneTargetMode,
    BASE_DIRECTOR_PERSONAS,
    buildDirectorPersonaPrompt,
    normalizeCustomPersonas,
    parseSceneListInput,
    formatSceneNumberRanges,
} from './project-hub/directorPersonas';
import {
    DIRECTOR_SNAPSHOT_LIMIT,
    STORYBOARD_CONTINUITY_AUTO_REFINE_MAX_ATTEMPTS,
    FILMING_CONTINUITY_AUTO_REFINE_MAX_ATTEMPTS,
    isReferenceImageModel,
    isMarketingImageModel,
    isFilmingVideoModel,
    readProjectHubUiPrefs,
    writeProjectHubUiPrefs,
    writeProjectSetupPrefs,
} from './project-hub/hubPrefs';
import { formatTimestamp, isPathWithinRoot } from './project-hub/formatting';
import {
    type PosePreset,
    POSE_PRESETS,
    CHARACTER_BACKGROUND_OPTIONS,
    CHARACTER_PERSPECTIVE_OPTIONS,
    ENVIRONMENT_TIME_OPTIONS,
    CONTEXT_TAG_OPTIONS,
    GARMENT_CATEGORY_OPTIONS,
    getGarmentCategoryLabel,
} from './project-hub/referenceOptions';
import { composeReferencePrompt, resolveBaseReferenceMode, composeCharacterBaseReferencePrompt, isLikelyChildReference, stabilizeReferenceImageUrl } from './project-hub/referencePrompts';
import { OutfitModelSelect, AngleModelSelect } from './project-hub/ModelSelects';
import { CUSTOM_ENDPOINT_PREFIX, subscribeCustomEndpoints } from '../services/customEndpoints';
import { generateWithEndpoint } from '../services/endpointGenerate';
import { endpointPickerSignature, endpointDurations, endpointFrames, endpointImageInput, endpointOptions, endpointReferenceLimit, endpointSpeakingModel, endpointVideoInput, loadHubVoiceEndpoint, saveHubVoiceEndpoint } from '../services/endpointPages';
import { CameraAngleControl } from './project-hub/CameraAngleControl';
import { ReferenceCard } from './project-hub/ReferenceCard';
import { AspectRatioPicker } from './project-hub/AspectRatioPicker';
import { FullResModal } from './project-hub/FullResModal';
import { LibraryPickerModal } from './project-hub/LibraryPickerModal';
import { type SheetPictureSpec, CharacterSheetModal, DEFAULT_CLAY_MODEL, DEFAULT_SHEET_MODEL } from './project-hub/CharacterSheetModal';
import type { CreatureStep } from '../components/CharacterSheetTabs';
import { buildCharacterSheetPrompt, buildClaySculptPrompt, buildClaySheetPrompt, buildCreatureCombinePrompt, buildCreatureFacePrompt, buildMaterialSwatchPrompt } from '../utils/characterSheet';
import { hasHiggsfieldApiKey } from '../services/higgsfieldService';
import { ShotInpaintModal } from './project-hub/ShotInpaintModal';
import { DEFAULT_RELIGHT_SETTINGS, RelightModal } from './project-hub/RelightModal';
import { ShotTile } from './project-hub/ShotTile';
import { StyleReferencePicker } from './project-hub/StyleReferencePicker';
import MarketingPhase from './project-hub/MarketingPhase';
import ReviewPhase from './project-hub/ReviewPhase';
import type { LookTools } from '../components/ProjectWorldbuildingPanel';
import { avoidList, comparePrompt, parseLookReading, READ_LOOK_PROMPT } from '../services/lookCompare';
import WorldbuildingPhase from './project-hub/WorldbuildingPhase';
import TeamPhase from './project-hub/TeamPhase';
import { useTeamPhase } from './project-hub/useTeamPhase';
import DirectorPhase from './project-hub/DirectorPhase';
import { useConceptPhase } from './project-hub/useConceptPhase';
import { useShotImageGeneration } from './project-hub/useShotImageGeneration';
import { useShotVideoGeneration } from './project-hub/useShotVideoGeneration';
import { defaultShotSeconds, nextImportedSecondsPin, type ImportedSecondsPin } from '../services/defaultShotSeconds';
import { getModelDefaultSeconds } from '../services/modelDefaultSeconds';
import { useDirectorPhase } from './project-hub/useDirectorPhase';
import { useWardrobeMatching } from './project-hub/useWardrobeMatching';
import { useLibraryPicker } from './project-hub/useLibraryPicker';
import { useMoodboard } from './project-hub/useMoodboard';
import { useProjectExports } from './project-hub/useProjectExports';
import { useMarketingImages } from './project-hub/useMarketingImages';
import { useScriptBreakdown } from './project-hub/useScriptBreakdown';
import { normalizeRefName, matchesRefName, alignShotToConcept, buildContextReferencesFromConcept } from './project-hub/conceptMatching';
import FilmingPhase from './project-hub/FilmingPhase';
import ScriptPhase from './project-hub/ScriptPhase';
import { SetupPhase } from './project-hub/SetupPhase';
import { extractSetupFromPackage, planImport, readMyDefaults, type ImportRow, type ProjectSetupPrefs, type SetupValues } from '../services/projectSetup';
import { applySetupValues } from './project-hub/setupApply';
import { initialSceneView } from './project-hub/sceneView';
import { isAutonomousLocked, subscribeAutonomousLock } from '../services/autonomousLock';
import { getConceptRun, runConcepts, stopConceptRun, subscribeConceptRun, type ConceptRunState } from '../services/conceptRun';
import { generationSlotsFor } from '../services/generationSlots';
import ConceptPhase from './project-hub/ConceptPhase';
import SceneWallPhase from './project-hub/SceneWallPhase';
import StoryboardPhase from './project-hub/StoryboardPhase';
import { storyboardBatchCreditsLatch } from './project-hub/storyboardBatchGuards';

export type { ProjectHubStudioAutomationBindings, ProjectHubModelOption, ProjectHubModelCatalog } from './project-hub/types';

const SHOT_LIST_MESSAGE = 'Generating Context-Aware Shot List';
const BACKGROUND_MESSAGES = ['Generating Concept Art', SHOT_LIST_MESSAGE, 'Generating angles for all', 'Generating outfits', 'Generating required character angles'];
/** The long waits that must not cover the page. */
const runsInBackground = (message: string) => BACKGROUND_MESSAGES.some((start) => message.startsWith(start)) || /^Generating \d+ missing age variant/.test(message);
const conceptRunLabel = (run: ConceptRunState) => {
    if (run.stopping) return `Stopping… finishing ${run.names.length} already asked for`;
    const names = run.names.slice(0, 3).join(', ') + (run.names.length > 3 ? ', …' : '');
    return `Generating Concept Art… ${run.done} of ${run.total} done${names ? ` — ${names}` : ''}`;
};

const ProjectHubWorkspace: React.FC<ProjectHubWorkspaceProps> = ({
    storyBible,
    setStoryBible,
    projectPath,
    projectName,
    projectSync,
    setProjectSync,
    projectCollaboration,
    setProjectCollaboration,
    syncStatus,
    activeProfileName,
    onReloadProject,
    onPushToCloud,
    onPullFromCloud,
    shotPrompts,
    timelineClipCount = 0,
    setShotPrompts,
    onRoughCutReady,
    studioContext,
    mediaItems,
    setMediaItems,
    references,
    setReferences,
    apiKeyReady,
    setApiKeyReady,
    recentProjects,
    onOpenProjectPicker,
    onCreateNewProject,
    onOpenSettings,
    onOpenWorkspace,
    onRunAutonomous,
    onSendPicturesToUpscale,
    canUseSceneWall = false,
    sceneWallEnabled = false,
    sceneWallState = null,
    onChangeSceneWallState,
    onToggleSceneWallFeature,
    onBuildSceneWallFromContext,
    allowedPhases,
    initialPhase,
    requestedPhase = null,
    collaborativeLocks = [],
    onActivityChange,
    onBindStudioAutomation,
    allowedFeatures,
    disabledFeatures,
    onSendWorldMeshToSetDesign,
    onAskAssistant,
    teamMode = false,
    chatPanel,
}) => {
    useModelPrefs();
    useSyncExternalStore(subscribeCustomEndpoints, endpointPickerSignature, endpointPickerSignature);
    const phaseCatalog = useMemo(
        () => ALL_PHASES.filter((phase) => (teamMode ? phase.id === 'team' : phase.id !== 'team' && (phase.id !== 'scene_wall' || canUseSceneWall))),
        [canUseSceneWall, teamMode],
    );
    const getPhaseLabel = useCallback(
        (phase: ProductionPhase) => phaseCatalog.find((entry) => entry.id === phase)?.label || phase,
        [phaseCatalog],
    );

    const allowedPhaseIds = useMemo(() => {
        if (!allowedPhases || allowedPhases.length === 0) {
            return phaseCatalog.map((phase) => phase.id);
        }
        const allowedSet = new Set(allowedPhases);
        const filtered = phaseCatalog.map((phase) => phase.id).filter((id) => allowedSet.has(id));
        return filtered.length > 0 ? filtered : phaseCatalog.map((phase) => phase.id);
    }, [allowedPhases, phaseCatalog]);

    // The breakdown just created cast, sets and props, so land on Concept; World stays one click away and optional.
    const postScriptPhase = useMemo<ProductionPhase>(() => {
        if (allowedPhaseIds.includes('concept')) return 'concept';
        if (allowedPhaseIds.includes('worldbuilding')) return 'worldbuilding';
        if (allowedPhaseIds.includes('storyboard')) return 'storyboard';
        return allowedPhaseIds[0] || 'script';
    }, [allowedPhaseIds]);
    const backFromWorldbuildingPhase = useMemo<ProductionPhase>(() => {
        if (allowedPhaseIds.includes('script')) return 'script';
        return allowedPhaseIds[0] || 'script';
    }, [allowedPhaseIds]);
    const nextFromWorldbuildingPhase = useMemo<ProductionPhase>(() => {
        if (allowedPhaseIds.includes('concept')) return 'concept';
        if (allowedPhaseIds.includes('storyboard')) return 'storyboard';
        return allowedPhaseIds[0] || 'script';
    }, [allowedPhaseIds]);
    const conceptLandingPhase: ProductionPhase = allowedPhaseIds.includes('concept')
        ? 'concept'
        : nextFromWorldbuildingPhase;

    const initialPhaseValue = useMemo<ProductionPhase>(() => {
        const preferred = initialPhase || 'script';
        if (allowedPhaseIds.includes(preferred)) return preferred;
        return allowedPhaseIds[0] || 'script';
    }, [allowedPhaseIds, initialPhase]);

    const enabledFeatures = useMemo(() => {
        if (!allowedFeatures || allowedFeatures.length === 0) {
            const all = new Set(STORY_PROJECT_FEATURES);
            (disabledFeatures || []).forEach((feature) => all.delete(feature));
            return all;
        }
        const allowedSet = new Set(allowedFeatures);
        (disabledFeatures || []).forEach((feature) => allowedSet.delete(feature));
        return allowedSet;
    }, [allowedFeatures, disabledFeatures]);

    const isFeatureEnabled = useCallback(
        (feature: StoryProjectFeature) => enabledFeatures.has(feature),
        [enabledFeatures],
    );

    const canGenerateScript = isFeatureEnabled('script-generation');
    const canAnalyzeScript = isFeatureEnabled('script-analysis');
    const canRunDirector = isFeatureEnabled('director-mode');
    const canGenerateConcepts = isFeatureEnabled('concept-generation');
    const canGenerateStoryboard = isFeatureEnabled('storyboard-generation');
    const canGenerateFilming = isFeatureEnabled('filming-generation');
    const canAnalyzeReview = isFeatureEnabled('review-analysis');
    const uiPrefsScope = useMemo(
        () => (projectPath || storyBible.title || 'default').trim().toLowerCase(),
        [projectPath, storyBible.title],
    );
    const storedUiPrefs = useMemo(() => readProjectHubUiPrefs(uiPrefsScope), [uiPrefsScope]);
    const lastSavedPrefsScope = useRef(uiPrefsScope);
    // Project Setup page: this project's preset, export target, run mode and last import (kept next to the other hub prefs).
    const [setupPrefs, setSetupPrefs] = useState<ProjectSetupPrefs>(() => storedUiPrefs.setup || {});
    const updateSetupPrefs = useCallback((patch: ProjectSetupPrefs) => {
        writeProjectSetupPrefs(uiPrefsScope, patch);
        setSetupPrefs(readProjectHubUiPrefs(uiPrefsScope).setup || {});
    }, [uiPrefsScope]);
    const autonomousLocked = useSyncExternalStore(subscribeAutonomousLock, isAutonomousLocked);
    // Pictures and clips at once for this project only (Project Setup): applied while the project is open, saved with its Setup prefs.
    useEffect(() => {
        setProjectLanes(setupPrefs.lanes || {}, (next) => updateSetupPrefs({ lanes: next }));
        return () => setProjectLanes({}, null);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [uiPrefsScope, JSON.stringify(setupPrefs.lanes || {})]);
    // The first run of the "seconds by model" default keeps a length this project saved; see the effect near handleGenerateShotVideo.
    const keepStoredSecondsRef = useRef(typeof storedUiPrefs.videoSeconds === 'number');
    // Seconds set by a package or defaults import must not be put back to the format's own length by the format change that comes with the import (APP-1128).
    const importedSecondsRef = useRef<ImportedSecondsPin>(null);
    const lastSecondsModelRef = useRef<string | null>(null);

    const [activePhase, setActivePhase] = useState<ProductionPhase>(() => {
        if (teamMode) return 'team';
        const preferred = storedUiPrefs.activePhase;
        if (preferred && allowedPhaseIds.includes(preferred)) return preferred;
        // A brand-new project (no script, no shots, nothing chosen yet) opens on Project Setup; an old project keeps opening where it did.
        if (!initialPhase && !storyBible.script?.trim() && shotPrompts.length === 0 && !storedUiPrefs.setup?.confirmed && allowedPhaseIds.includes('setup')) return 'setup';
        return initialPhaseValue;
    });
    // The project's AI chat is not a production step: it opens over the current step and closes
    // again as soon as any step is opened, from the list or by an agent.
    const [chatOpen, setChatOpen] = useState(false);
    // The step panel can be folded to a strip of numbers by hand; below 1280 px it does that by itself (CSS).
    const [stepPanelFolded, setStepPanelFolded] = useState(() => {
        try { return window.localStorage.getItem('project_hub_step_panel_folded') === '1'; } catch { return false; }
    });
    const toggleStepPanel = () => setStepPanelFolded((folded) => {
        const next = !folded;
        try { window.localStorage.setItem('project_hub_step_panel_folded', next ? '1' : '0'); } catch { /* not saved */ }
        return next;
    });
    useEffect(() => { setChatOpen(false); }, [activePhase]);
    const lastAppliedRequestedPhaseRef = useRef<ProductionPhase | null>(null);
    const [storyboardFocusShot, setStoryboardFocusShot] = useState<number | null>(null);
    /** Shot shown in the Burst Frame dialog (Storyboard → "Burst Frame"). */
    const [burstShotNumber, setBurstShotNumber] = useState<number | null>(null);
    /** Scene whose "Fill scene with Burst Frame" panel is open. */
    const [burstSceneNumber, setBurstSceneNumber] = useState<number | null>(null);
    const [hubSceneNumber, setHubSceneNumber] = useState<number | null>(() => (typeof storedUiPrefs.selectedSceneNumber === 'number' ? storedUiPrefs.selectedSceneNumber : null));
    const phaseScrollRef = useRef<HTMLDivElement>(null);
    const [styleRefsOpen, setStyleRefsOpen] = useState(false);
    const styleFrameCacheRef = useRef<{ url: string; image: { base64: string; mimeType: string } } | null>(null);
    const [filmingFocusShot, setFilmingFocusShot] = useState<number | null>(null);
    const [conceptEntityTab, setConceptEntityTab] = useState<ConceptEntityTab>(() => storedUiPrefs.conceptEntityTab || 'characters');
    const [conceptCharacterSubtab, setConceptCharacterSubtab] = useState<ConceptCharacterSubtab>(() => storedUiPrefs.conceptCharacterSubtab || 'base_ref');
    const [conceptEnvironmentSubtab, setConceptEnvironmentSubtab] = useState<ConceptEnvironmentSubtab>(() => storedUiPrefs.conceptEnvironmentSubtab || 'base_ref');
    const [conceptPropSubtab, setConceptPropSubtab] = useState<ConceptPropSubtab>(() => storedUiPrefs.conceptPropSubtab || 'base_ref');
    const [conceptBrandingSubtab, setConceptBrandingSubtab] = useState<ConceptBrandingSubtab>(() => storedUiPrefs.conceptBrandingSubtab || 'base_ref');
    // While references render one after another the page used to stay on its tab, so it looked stuck.
    // Follow the work: if nothing on the open tab is rendering but something on another tab is, open that tab.
    // Once the person has picked a tab themselves, the page stops following until the rendering is over, or the tab would snap back after every click.
    const personPickedConceptTabRef = useRef(false);
    const pickConceptEntityTab = (tab: ConceptEntityTab) => { personPickedConceptTabRef.current = true; setConceptEntityTab(tab); };
    useEffect(() => {
        const tabFor = (type: string): ConceptEntityTab | null => (type === 'character' ? 'characters' : type === 'environment' ? 'environments' : type === 'prop' ? 'props' : type === 'product' ? 'branding' : null);
        const busy = references.filter((ref) => ref.isGenerating).map((ref) => tabFor(ref.type)).filter((tab): tab is ConceptEntityTab => Boolean(tab));
        if (busy.length === 0) { personPickedConceptTabRef.current = false; return; }
        if (personPickedConceptTabRef.current || busy.includes(conceptEntityTab)) return;
        setConceptEntityTab(busy[0]);
    }, [references, conceptEntityTab]);
    const [isLoading, setIsLoading] = useState<string | boolean>(false);
    const conceptRun = useSyncExternalStore(subscribeConceptRun, getConceptRun);
    // Counts shot list requests: Stop moves it on, and an answer for an older one is thrown away.
    const shotListRunRef = useRef(0);
    // The references as they are now, for a picture run that outlives many renders.
    const latestReferencesRef = useRef(references);
    latestReferencesRef.current = references;
    const [error, setErrorState] = useState<string | null>(null);
    // The latest error, readable right away: agent bindings report it instead of a silent "done".
    const lastErrorRef = useRef<string | null>(null);
    const pendingReverseRendersRef = useRef<Set<number>>(new Set());
    const setError = useCallback((value: string | null) => {
        lastErrorRef.current = value;
        setErrorState(value);
        // Kept for the Error log page; a hint such as "No pending shots" is not a failure.
        if (value && /fail|error|HTTP \d{3}|could not|did not|refused/i.test(value)) recordError({ source: 'Project work', reason: value, project: projectPath || undefined });
        // The error banner is at the top of the page; scrolled down, a failure was invisible.
        if (value) requestAnimationFrame(() => phaseScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' }));
    }, [projectPath]);
    // An error belongs to the project it happened in.
    useEffect(() => { setError(null); }, [projectPath, setError]);
    const [scriptInputMode, setScriptInputMode] = useState<'paste' | 'generate'>('paste');
    const [scriptGenerationPrompt, setScriptGenerationPrompt] = useState('');

    useEffect(() => {
        if (!canGenerateScript && scriptInputMode === 'generate') {
            setScriptInputMode('paste');
        }
    }, [canGenerateScript, scriptInputMode]);

    // Initialize with persisted type or default to trailer
    const [scriptLength, setScriptLength] = useState<ScriptLength>(storyBible.projectType || 'trailer');
    const [scriptWritingMode, setScriptWritingMode] = useState<'fast' | 'slow'>('fast');

    const [referenceImageModel, setReferenceImageModel] = useState<ReferenceImageModel>(() => {
        if (storedUiPrefs.referenceImageModel) return storedUiPrefs.referenceImageModel;
        const preferred = getPreferredImageModel();
        return preferred && isReferenceImageModel(preferred) ? preferred : getDefaultHubImageModel();
    });
    const [environmentWorldModel, setEnvironmentWorldModel] = useState<MarbleModel>(DEFAULT_WORLD_MODEL_ID);
    const environmentWorldModelOptions = useMemo(() => getWorldModelOptionsForProvider('worldlabs'), []);
    const [isReferenceModelDropdownOpen, setIsReferenceModelDropdownOpen] = useState(false);
    const [isStoryboardModelDropdownOpen, setIsStoryboardModelDropdownOpen] = useState(false);
    const [isFilmingModelDropdownOpen, setIsFilmingModelDropdownOpen] = useState(false);
    const [marketingImageModel, setMarketingImageModel] = useState<MarketingImageModel>(() => storedUiPrefs.marketingImageModel || getDefaultHubImageModel());
    const [videoModel, setVideoModel] = useState<FilmingVideoModel>(() => storedUiPrefs.videoModel || getDefaultHubVideoModel());
    const [videoDurationSeconds, setVideoDurationSeconds] = useState<number>(() => typeof storedUiPrefs.videoSeconds === 'number' ? storedUiPrefs.videoSeconds : videoModel === 'custom-video' && getCustomVideoAdapterConfig().protocol === 'veo-studio' ? 8 : 5);
    const [ltxAspectRatio, setLtxAspectRatio] = useState<'16:9' | '9:16'>('16:9');
    const [ltxFps, setLtxFps] = useState<24 | 25 | 48 | 50>(24);
    const [ltxCameraMotion, setLtxCameraMotion] = useState<'none' | 'low' | 'medium' | 'high'>('medium');
    const [ltxGenerateAudio, setLtxGenerateAudio] = useState<boolean>(true);
    const [pVideoAspectRatio, setPVideoAspectRatio] = useState<'16:9' | '9:16' | '4:3' | '3:4' | '3:2' | '2:3' | '1:1'>('16:9');
    const [pVideoFps, setPVideoFps] = useState<24 | 48>(24);
    const [pVideoDraftMode, setPVideoDraftMode] = useState<boolean>(false);
    const [pVideoPromptUpsampling, setPVideoPromptUpsampling] = useState<boolean>(true);
    const [klingAspectRatio, setKlingAspectRatio] = useState<'16:9' | '9:16' | '1:1'>('16:9');
    const [klingGenerateAudio, setKlingGenerateAudio] = useState<boolean>(true);
    const [klingShotType, setKlingShotType] = useState<'static' | 'dynamic' | 'customize' | 'intelligent'>('dynamic');
    const [klingNegativePrompt, setKlingNegativePrompt] = useState<string>('');
    const [klingCfgScale, setKlingCfgScale] = useState<number>(0.5);
    const [klingVoiceIdsText, setKlingVoiceIdsText] = useState<string>('');
    const [klingMultiPromptText, setKlingMultiPromptText] = useState<string>('');
    const [klingBindConceptElements, setKlingBindConceptElements] = useState<boolean>(true);
    const [klingUseReferenceVideoForO3, setKlingUseReferenceVideoForO3] = useState<boolean>(false);
    const [veoElementsText, setVeoElementsText] = useState<string>('');
    const [veoBindConceptElements, setVeoBindConceptElements] = useState<boolean>(true);
    const [referenceLoraUrl, setReferenceLoraUrl] = useState<string>('');
    const [referenceLoraScale, setReferenceLoraScale] = useState<number>(0.75);
    const [customCoverageZoneDrafts, setCustomCoverageZoneDrafts] = useState<Record<string, string>>({});
    const isKlingFalVideoModel = videoModel === 'kling-o3-pro-fal' || videoModel === 'kling-v3-pro-i2v-fal' || videoModel === 'kling-v3-pro-t2v-fal';
    const isKlingFalV3Model = videoModel === 'kling-v3-pro-i2v-fal' || videoModel === 'kling-v3-pro-t2v-fal';
    const isTextOnlyVideoModel = videoModel === 'grok-video' || videoModel === 'seedance-25-t2v-fal' || videoModel === 'kling-v3-pro-t2v-fal' || videoModel === 'wan-v27-t2v-fal' || videoModel === 'flux-3-t2v-fal' || videoModel === 'happy-horse-t2v-fal' || videoModel === 'p-video' || (videoModel.startsWith(CUSTOM_ENDPOINT_PREFIX) && !endpointFrames(videoModel).start);
    const supportsAudioDrivenFilmingModel = isTalkingPictureModel(videoModel) || videoModel === 'ltx-audio' || videoModel === 'p-video' || videoModel === 'ltx-23-pro' || videoModel === 'wan-v27-t2v-fal' || videoModel === 'wan-v27-i2v-fal' || (videoModel === 'seedance-2-omni-fal' || videoModel === 'seedance-25-ref-fal');
    const requiresShotAudio = isTalkingPictureModel(videoModel) || videoModel === 'ltx-audio';
    const isSeedanceStoryboardPanelModel = videoModel === 'seedance' || videoModel === 'seedance-2-fal' || videoModel === 'seedance-25-i2v-fal';
    const [referenceAspectRatio, setReferenceAspectRatio] = useState<AspectRatioOption>(() => (storedUiPrefs.aspectRatio as AspectRatioOption | undefined) || '16:9');
    // The Kling, LTX and P-Video shape choices follow the project's frame until one is picked by hand (audit F-0104).
    useEffect(() => {
        const upright = referenceAspectRatio === '9:16' || referenceAspectRatio === '3:4';
        setKlingAspectRatio(upright ? '9:16' : referenceAspectRatio === '1:1' ? '1:1' : '16:9');
        setLtxAspectRatio(upright ? '9:16' : '16:9');
        setPVideoAspectRatio(shapeFor(referenceAspectRatio, ['16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '1:1'] as const));
    }, [referenceAspectRatio]);
    // A production format brings its frame: Microdrama storyboards in 9:16, a feature in 16:9.
    useEffect(() => {
        if (!storyBible.productionFormat) return;
        const formatAspect = getProductionFormat(storyBible.productionFormat).aspectRatio as AspectRatioOption | undefined;
        if (formatAspect) setReferenceAspectRatio(formatAspect);
    }, [storyBible.productionFormat]);
    const [imageSize, setImageSize] = useState<'1K' | '2K' | '4K'>(() => storedUiPrefs.imageSize || '1K');
    const seedreamSize = imageSize === '4K' ? '4K' : '2K';
    const [useGeminiContextMemory, setUseGeminiContextMemory] = useState<boolean>(() => storedUiPrefs.useGeminiContextMemory ?? true);
    // Which model does the vision review (APP-502). 'inherit' follows the default saved for all projects.
    const [visionReviewSelection, setVisionReviewSelection] = useState<VisionReviewSelection>(() => storedUiPrefs.visionReviewSelection ?? 'inherit');
    const [visionReviewDefault, setVisionReviewDefault] = useState<VisionReviewSelection>(() => readVisionReviewDefault());
    // Which model ranks a shot's references (APP-502 phase 2). 'inherit' follows the default saved for all projects.
    const [rankingSelection, setRankingSelection] = useState<RankingSelection>(() => storedUiPrefs.rankingSelection ?? 'inherit');
    const [rankingDefault, setRankingDefault] = useState<RankingSelection>(() => readRankingDefault());
    const [useStoryboardContinuityAutoRefine, setUseStoryboardContinuityAutoRefine] = useState<boolean>(() => storedUiPrefs.useStoryboardContinuityAutoRefine ?? false);
    const [useFilmingContinuityAutoRefine, setUseFilmingContinuityAutoRefine] = useState<boolean>(() => storedUiPrefs.useFilmingContinuityAutoRefine ?? true);
    const [geminiContextShotId, setGeminiContextShotId] = useState<number | null>(null);
    const [geminiFilmingContextShotId, setGeminiFilmingContextShotId] = useState<number | null>(null);
    const [geminiContinuityReviewRunning, setGeminiContinuityReviewRunning] = useState(false);
    const [videoReviewRunningShots, setVideoReviewRunningShots] = useState<number[]>([]);
    const [visualStyle, setVisualStyleState] = useState(storyBible.selectedStyle || '');
    // Every way of setting the style saves it on the project, so it is still there after another page (audit F-0062).
    const setVisualStyle = (update: React.SetStateAction<string>) => setVisualStyleState(prev => {
        const next = typeof update === 'function' ? update(prev) : update;
        if (next !== prev) updateBible({ selectedStyle: next });
        return next;
    });
    const [directorPersona, setDirectorPersona] = useState(storyBible.directorPersona || 'none');
    const [directorPersonaPromptOverride, setDirectorPersonaPromptOverride] = useState(storyBible.directorPersonaPrompt || '');
    const [shotPersonaFilter, setShotPersonaFilter] = useState<string>('all');
    const [storyboardSceneView, setStoryboardSceneView] = useState<'selected' | 'all'>(() => initialSceneView(storedUiPrefs.selectedSceneNumber));
    const [directorSceneTargetMode, setDirectorSceneTargetMode] = useState<DirectorSceneTargetMode>(() => storedUiPrefs.directorSceneTargetMode || 'all');
    const [directorSceneRangeStart, setDirectorSceneRangeStart] = useState(() => storedUiPrefs.directorSceneRangeStart || '1');
    const [directorSceneRangeEnd, setDirectorSceneRangeEnd] = useState(() => storedUiPrefs.directorSceneRangeEnd || '1');
    const [directorSceneListInput, setDirectorSceneListInput] = useState(() => storedUiPrefs.directorSceneListInput || '');
    const [personaImportOpen, setPersonaImportOpen] = useState(false);
    const [personaImportText, setPersonaImportText] = useState('');
    const [personaImportError, setPersonaImportError] = useState<string | null>(null);
    const [showPresets, setShowPresets] = useState(false);
    const [reviewFeedback, setReviewFeedback] = useState<ReviewFeedback | null>(null);
    const [cameraPresetId, setCameraPresetId] = useState('auto');
    const [lensPresetId, setLensPresetId] = useState('auto');
    const [personaPresetName, setPersonaPresetName] = useState('');
    const [personaPresetPersonaId, setPersonaPresetPersonaId] = useState(directorPersona || 'none');
    const [personaPresetCameraId, setPersonaPresetCameraId] = useState(cameraPresetId);
    const [personaPresetLensId, setPersonaPresetLensId] = useState(lensPresetId);
    // "My lenses" (APP-195): the built-in lenses plus the ones saved on this computer; a project also keeps the ones its shots use.
    const [customLensList, setCustomLensList] = useState(() => loadCustomLenses());
    const LENS_PRESETS = useMemo(() => mergedLensPresets(LENS_PRESETS_BUILT_IN, customLensList) as LensPreset[], [customLensList]);
    useEffect(() => {
        if (importProjectCustomCamera(storyBible.customCamera)) setCustomLensList(loadCustomLenses());
    }, [storyBible.customCamera]);
    useEffect(() => {
        const used = usedCustomCamera(shotPrompts, loadCustomMovements(), loadCustomLenses());
        const kept = used.movements.length || used.lenses.length ? used : undefined;
        if (!sameCustomCamera(kept, storyBible.customCamera)) setStoryBible(prev => ({ ...prev, customCamera: kept }));
    }, [shotPrompts, storyBible.customCamera, customLensList, setStoryBible]);
    const [personaPresetLightingId, setPersonaPresetLightingId] = useState(LIGHTING_PRESETS[0]?.id || 'golden');
    const [activeInpaintShotId, setActiveInpaintShotId] = useState<number | null>(null);
    const [activeKlingPanelShotId, setActiveKlingPanelShotId] = useState<number | null>(null);
    const [buildingKlingPanelShotIds, setBuildingKlingPanelShotIds] = useState<number[]>([]);

    useEffect(() => {
        if (!allowedPhaseIds.includes(activePhase)) {
            setActivePhase(initialPhaseValue);
        }
    }, [activePhase, allowedPhaseIds, initialPhaseValue]);

    useEffect(() => {
        if (teamMode) return;
        if (!requestedPhase) {
            lastAppliedRequestedPhaseRef.current = null;
            return;
        }
        if (!allowedPhaseIds.includes(requestedPhase)) {
            return;
        }
        if (lastAppliedRequestedPhaseRef.current === requestedPhase) {
            return;
        }
        lastAppliedRequestedPhaseRef.current = requestedPhase;
        if (requestedPhase !== activePhase) {
            setActivePhase(requestedPhase);
        }
    }, [activePhase, allowedPhaseIds, requestedPhase]);

    useEffect(() => {
        const prefs = readProjectHubUiPrefs(uiPrefsScope);
        // Explicit navigation (including Studio Connect / MCP) takes precedence over
        // the page remembered for an ordinary project reopen.
        if (!requestedPhase && prefs.activePhase && allowedPhaseIds.includes(prefs.activePhase)) {
            setActivePhase(prefs.activePhase);
        }
        if (prefs.conceptEntityTab) {
            setConceptEntityTab(prefs.conceptEntityTab);
        }
        if (prefs.conceptCharacterSubtab) {
            setConceptCharacterSubtab(prefs.conceptCharacterSubtab);
        }
        if (prefs.conceptEnvironmentSubtab) {
            setConceptEnvironmentSubtab(prefs.conceptEnvironmentSubtab);
        }
        if (prefs.conceptPropSubtab) {
            setConceptPropSubtab(prefs.conceptPropSubtab);
        }
        if (prefs.conceptBrandingSubtab) {
            setConceptBrandingSubtab(prefs.conceptBrandingSubtab);
        }
        const preferredImageModel = getPreferredImageModel();
        // A project that has saved nothing yet starts from "my defaults" (Project Setup), then from the provider defaults.
        const mine = readMyDefaults();
        const isNewScope = Object.keys(prefs).length === 0;
        const mineImage = mine?.values.referenceImageModel && isReferenceImageModel(mine.values.referenceImageModel) ? mine.values.referenceImageModel : undefined;
        const mineMarketing = mine?.values.marketingImageModel && isMarketingImageModel(mine.values.marketingImageModel) ? mine.values.marketingImageModel : undefined;
        const mineVideo = mine?.values.videoModel && isFilmingVideoModel(mine.values.videoModel) ? mine.values.videoModel : undefined;
        setReferenceImageModel(prefs.referenceImageModel || mineImage || (preferredImageModel && isReferenceImageModel(preferredImageModel) ? preferredImageModel : getDefaultHubImageModel()));
        setMarketingImageModel(prefs.marketingImageModel || mineMarketing || getDefaultHubImageModel());
        setVideoModel(prefs.videoModel || mineVideo || getDefaultHubVideoModel());
        setSetupPrefs(prefs.setup || (isNewScope && mine ? { ...mine.prefs } : {}));
        if (prefs.imageSize) setImageSize(prefs.imageSize);
        else if (isNewScope && mine?.values.imageSize) setImageSize(mine.values.imageSize);
        if (typeof prefs.videoSeconds === 'number') setVideoDurationSeconds(prefs.videoSeconds);
        else if (isNewScope && typeof mine?.values.videoSeconds === 'number') { keepStoredSecondsRef.current = true; setVideoDurationSeconds(mine.values.videoSeconds); }
        if (prefs.aspectRatio) setReferenceAspectRatio(prefs.aspectRatio as AspectRatioOption);
        else if (isNewScope && mine?.values.aspectRatio && (ASPECT_RATIO_VALUES as string[]).includes(mine.values.aspectRatio)) setReferenceAspectRatio(mine.values.aspectRatio as AspectRatioOption);
        if (isNewScope && mine?.values.videoResolution) setStoryBible((previous) => ({ ...previous, videoResolution: mine.values.videoResolution as StoryBible['videoResolution'] }));
        if (isNewScope && mine) {
            if (typeof mine.flags.contextMemory === 'boolean') setUseGeminiContextMemory(mine.flags.contextMemory);
            if (typeof mine.flags.storyboardAutoRefine === 'boolean') setUseStoryboardContinuityAutoRefine(mine.flags.storyboardAutoRefine);
            if (typeof mine.flags.filmingAutoRefine === 'boolean') setUseFilmingContinuityAutoRefine(mine.flags.filmingAutoRefine);
        }
        if (prefs.directorSceneTargetMode) {
            setDirectorSceneTargetMode(prefs.directorSceneTargetMode);
        }
        if (typeof prefs.directorSceneRangeStart === 'string') {
            setDirectorSceneRangeStart(prefs.directorSceneRangeStart);
        }
        if (typeof prefs.directorSceneRangeEnd === 'string') {
            setDirectorSceneRangeEnd(prefs.directorSceneRangeEnd);
        }
        if (typeof prefs.directorSceneListInput === 'string') {
            setDirectorSceneListInput(prefs.directorSceneListInput);
        }
        if (prefs.visionReviewSelection) {
            setVisionReviewSelection(prefs.visionReviewSelection);
        }
        if (prefs.rankingSelection) {
            setRankingSelection(prefs.rankingSelection);
        }
        if (typeof prefs.useGeminiContextMemory === 'boolean') {
            setUseGeminiContextMemory(prefs.useGeminiContextMemory);
        }
        if (typeof prefs.useStoryboardContinuityAutoRefine === 'boolean') {
            setUseStoryboardContinuityAutoRefine(prefs.useStoryboardContinuityAutoRefine);
        }
        if (typeof prefs.useFilmingContinuityAutoRefine === 'boolean') {
            setUseFilmingContinuityAutoRefine(prefs.useFilmingContinuityAutoRefine);
        }
    }, [allowedPhaseIds, uiPrefsScope]);

    useEffect(() => subscribeAiProviderDefaults(() => {
        const savedModels = readProjectHubUiPrefs(uiPrefsScope);
        const preferredImageModel = getPreferredImageModel();
        if (!savedModels.referenceImageModel) {
            setReferenceImageModel(preferredImageModel && isReferenceImageModel(preferredImageModel) ? preferredImageModel : getDefaultHubImageModel());
        }
        if (!savedModels.marketingImageModel) setMarketingImageModel(getDefaultHubImageModel());
        if (!savedModels.videoModel) setVideoModel(getDefaultHubVideoModel());
    }), [uiPrefsScope]);

    useEffect(() => {
        if (teamMode) return;
        if (lastSavedPrefsScope.current !== uiPrefsScope) {
            lastSavedPrefsScope.current = uiPrefsScope;
            return;
        }
        const savedModels = readProjectHubUiPrefs(uiPrefsScope);
        const preferredImageModel = getPreferredImageModel();
        const initialReferenceModel = preferredImageModel && isReferenceImageModel(preferredImageModel) ? preferredImageModel : getDefaultHubImageModel();
        writeProjectHubUiPrefs(uiPrefsScope, {
            activePhase,
            conceptEntityTab,
            conceptCharacterSubtab,
            conceptEnvironmentSubtab,
            conceptPropSubtab,
            conceptBrandingSubtab,
            ...((savedModels.referenceImageModel || referenceImageModel !== initialReferenceModel) ? { referenceImageModel } : {}),
            ...((savedModels.marketingImageModel || marketingImageModel !== getDefaultHubImageModel()) ? { marketingImageModel } : {}),
            ...((savedModels.videoModel || videoModel !== getDefaultHubVideoModel()) ? { videoModel } : {}),
            directorSceneTargetMode,
            directorSceneRangeStart,
            directorSceneRangeEnd,
            directorSceneListInput,
            useGeminiContextMemory,
            useStoryboardContinuityAutoRefine,
            useFilmingContinuityAutoRefine,
            visionReviewSelection,
            rankingSelection,
            imageSize,
            videoSeconds: videoDurationSeconds,
            aspectRatio: referenceAspectRatio,
            selectedSceneNumber: hubSceneNumber,
        });
    }, [
        hubSceneNumber,
        activePhase,
        conceptBrandingSubtab,
        conceptCharacterSubtab,
        conceptEntityTab,
        conceptEnvironmentSubtab,
        conceptPropSubtab,
        marketingImageModel,
        referenceImageModel,
        uiPrefsScope,
        videoModel,
        directorSceneTargetMode,
        directorSceneRangeStart,
        directorSceneRangeEnd,
        directorSceneListInput,
        useGeminiContextMemory,
        useStoryboardContinuityAutoRefine,
        useFilmingContinuityAutoRefine,
        visionReviewSelection,
        rankingSelection,
        imageSize,
        videoDurationSeconds,
        referenceAspectRatio,
    ]);
    const [activeRelight, setActiveRelight] = useState<{ target: RelightTarget; imageUrl: string; title: string } | null>(null);
    const [relightModel, setRelightModel] = useState<RelightModel>('gemini');
    const [veoJobStatus, setVeoJobStatus] = useState('');
    const [relightPresetId, setRelightPresetId] = useState(RELIGHT_PRESETS[0]?.id || 'neutral');
    const [relightDirectionId, setRelightDirectionId] = useState(RELIGHT_DIRECTIONS[0]?.id || 'front');
    const [relightIntensity, setRelightIntensity] = useState(0.7);
    const [relightSoftness, setRelightSoftness] = useState(0.6);
    const [relightColor, setRelightColor] = useState('#ffffff');
    const [relightEnvironment, setRelightEnvironment] = useState('');
    const [relightNotes, setRelightNotes] = useState('');
    const [relightStatus, setRelightStatus] = useState<string | null>(null);
    const [relightIsRunning, setRelightIsRunning] = useState(false);
    const [activeAngleShotId, setActiveAngleShotId] = useState<number | null>(null);
    const [extraShotIdea, setExtraShotIdea] = useState('');
    const [extraShotInsertAfter, setExtraShotInsertAfter] = useState<number>(1);
    const [extraShotSuggestions, setExtraShotSuggestions] = useState<ReferenceSuggestion[]>([]);
    const [isGeneratingExtraShot, setIsGeneratingExtraShot] = useState(false);
    const [fullResView, setFullResView] = useState<{ url: string; title?: string } | null>(null);
    const [compareState, setCompareState] = useState<{ shotId: number; leftIndex: number; rightIndex: number } | null>(null);
    const [hubVoiceEndpoint, setHubVoiceEndpoint] = useState(() => loadHubVoiceEndpoint());
    const [activeCharacterSheetId, setActiveCharacterSheetId] = useState<string | null>(null);
    const activeShotActivity = useMemo<number | null>(() => {
        if (typeof activeAngleShotId === 'number') return activeAngleShotId;
        if (typeof activeKlingPanelShotId === 'number') return activeKlingPanelShotId;
        if (typeof activeInpaintShotId === 'number') return activeInpaintShotId;
        if (activeRelight?.target.kind === 'shot') return activeRelight.target.shot;
        return null;
    }, [activeAngleShotId, activeInpaintShotId, activeKlingPanelShotId, activeRelight]);

    useEffect(() => {
        onActivityChange?.({
            activePhase,
            activeShotNumber: activeShotActivity,
        });
    }, [activePhase, activeShotActivity, onActivityChange]);

    const scriptSceneBlocks = useMemo(() => splitScriptIntoSceneBlocks(storyBible.script || ''), [storyBible.script]);
    const burstScenes = useMemo(() => listBurstScenes(shotPrompts, scriptSceneBlocks).filter((scene) => scene.shotCount > 0), [shotPrompts, scriptSceneBlocks]);
    const detectedScriptSceneCount = scriptSceneBlocks.length;
    const directorSceneSelectionEnabled = detectedScriptSceneCount > 1;
    const directorSceneScope = useMemo(() => {
        const fullScript = (storyBible.script || '').trim();
        const allSummary = detectedScriptSceneCount > 0
            ? `All scenes (${detectedScriptSceneCount})`
            : 'All scenes';

        if (!directorSceneSelectionEnabled || directorSceneTargetMode === 'all') {
            return {
                isScoped: false,
                scopedScript: fullScript,
                selectedSceneNumbers: scriptSceneBlocks.map((scene) => scene.sceneNumber),
                localToGlobalSceneMap: new Map<number, number>(),
                summary: allSummary,
                parseError: null as string | null,
            };
        }

        if (detectedScriptSceneCount === 0) {
            return {
                isScoped: false,
                scopedScript: fullScript,
                selectedSceneNumbers: [] as number[],
                localToGlobalSceneMap: new Map<number, number>(),
                summary: allSummary,
                parseError: 'No scenes detected in the script. Use "All scenes" or add scene headings.',
            };
        }

        let sceneNumbers: number[] = [];
        if (directorSceneTargetMode === 'range') {
            const start = Number.parseInt(directorSceneRangeStart, 10);
            const end = Number.parseInt(directorSceneRangeEnd, 10);
            if (!Number.isFinite(start) || !Number.isFinite(end)) {
                return {
                    isScoped: false,
                    scopedScript: fullScript,
                    selectedSceneNumbers: [] as number[],
                    localToGlobalSceneMap: new Map<number, number>(),
                    summary: allSummary,
                    parseError: 'Scene range is invalid. Example: 12 to 34.',
                };
            }
            const min = Math.min(start, end);
            const max = Math.max(start, end);
            if (min <= 0 || max > detectedScriptSceneCount) {
                return {
                    isScoped: false,
                    scopedScript: fullScript,
                    selectedSceneNumbers: [] as number[],
                    localToGlobalSceneMap: new Map<number, number>(),
                    summary: allSummary,
                    parseError: `Scene range must stay between 1 and ${detectedScriptSceneCount}.`,
                };
            }
            sceneNumbers = Array.from({ length: max - min + 1 }, (_, i) => min + i);
        } else {
            const parsedList = parseSceneListInput(directorSceneListInput, detectedScriptSceneCount);
            if (parsedList.invalidTokens.length > 0) {
                return {
                    isScoped: false,
                    scopedScript: fullScript,
                    selectedSceneNumbers: [] as number[],
                    localToGlobalSceneMap: new Map<number, number>(),
                    summary: allSummary,
                    parseError: `Invalid scene list tokens: ${parsedList.invalidTokens.join(', ')}`,
                };
            }
            if (parsedList.outOfRange.length > 0) {
                return {
                    isScoped: false,
                    scopedScript: fullScript,
                    selectedSceneNumbers: [] as number[],
                    localToGlobalSceneMap: new Map<number, number>(),
                    summary: allSummary,
                    parseError: `Some scenes are out of range (max ${detectedScriptSceneCount}).`,
                };
            }
            sceneNumbers = parsedList.sceneNumbers;
        }

        if (sceneNumbers.length === 0) {
            return {
                isScoped: false,
                scopedScript: fullScript,
                selectedSceneNumbers: [] as number[],
                localToGlobalSceneMap: new Map<number, number>(),
                summary: allSummary,
                parseError: 'Select at least one scene.',
            };
        }

        const selectedSet = new Set(sceneNumbers);
        const selectedBlocks = scriptSceneBlocks.filter((scene) => selectedSet.has(scene.sceneNumber));
        const orderedSceneNumbers = selectedBlocks.map((scene) => scene.sceneNumber);
        const scopedScript = selectedBlocks
            .map((scene) => scene.text.trim())
            .filter(Boolean)
            .join('\n\n')
            .trim();
        if (!scopedScript) {
            return {
                isScoped: false,
                scopedScript: fullScript,
                selectedSceneNumbers: [] as number[],
                localToGlobalSceneMap: new Map<number, number>(),
                summary: allSummary,
                parseError: 'Could not build a scoped script from the selected scenes.',
            };
        }

        const localToGlobalSceneMap = new Map<number, number>();
        orderedSceneNumbers.forEach((sceneNumber, index) => {
            localToGlobalSceneMap.set(index + 1, sceneNumber);
        });

        return {
            isScoped: true,
            scopedScript,
            selectedSceneNumbers: orderedSceneNumbers,
            localToGlobalSceneMap,
            summary: `Scenes ${formatSceneNumberRanges(orderedSceneNumbers)} (${orderedSceneNumbers.length}/${detectedScriptSceneCount})`,
            parseError: null as string | null,
        };
    }, [
        detectedScriptSceneCount,
        directorSceneListInput,
        directorSceneRangeEnd,
        directorSceneRangeStart,
        directorSceneSelectionEnabled,
        directorSceneTargetMode,
        scriptSceneBlocks,
        storyBible.script,
    ]);
    const mapDirectorScopedSceneNumber = useCallback((sceneNumber?: number) => {
        if (!Number.isFinite(sceneNumber)) return undefined;
        const normalized = Number(sceneNumber);
        if (!directorSceneScope.isScoped) return normalized;
        return directorSceneScope.localToGlobalSceneMap.get(normalized) || normalized;
    }, [directorSceneScope]);

    useEffect(() => {
        if (detectedScriptSceneCount <= 0) return;
        setDirectorSceneRangeStart((prev) => {
            const parsed = Number.parseInt(prev, 10);
            if (!Number.isFinite(parsed) || parsed <= 0 || parsed > detectedScriptSceneCount) return '1';
            return prev;
        });
        setDirectorSceneRangeEnd((prev) => {
            const parsed = Number.parseInt(prev, 10);
            if (!Number.isFinite(parsed) || parsed <= 0 || parsed > detectedScriptSceneCount) {
                return String(detectedScriptSceneCount);
            }
            return prev;
        });
    }, [detectedScriptSceneCount]);

    useEffect(() => {
        if (directorSceneTargetMode !== 'range') return;
        if (detectedScriptSceneCount <= 1) return;
        if (directorSceneRangeStart === '1' && directorSceneRangeEnd === '1') {
            setDirectorSceneRangeEnd(String(detectedScriptSceneCount));
        }
    }, [detectedScriptSceneCount, directorSceneRangeEnd, directorSceneRangeStart, directorSceneTargetMode]);

    useEffect(() => {
        if (!directorSceneSelectionEnabled && directorSceneTargetMode !== 'all') {
            setDirectorSceneTargetMode('all');
        }
    }, [directorSceneSelectionEnabled, directorSceneTargetMode]);

    const directorPersonas = useMemo(() => {
        const custom = normalizeCustomPersonas(storyBible.directorPersonas || []);
        const byId = new Map<string, DirectorPersona>();
        BASE_DIRECTOR_PERSONAS.forEach((persona) => byId.set(persona.id, persona));
        custom.forEach((persona) => {
            if (!byId.has(persona.id)) {
                byId.set(persona.id, persona);
            }
        });
        return Array.from(byId.values());
    }, [storyBible.directorPersonas]);
    const personaPresets = storyBible.directorPersonaPresets || [];
    const previousShotMap = useMemo(() => {
        const sorted = screenOrder(shotPrompts);
        const map = new Map<number, ShotPrompt | undefined>();
        let prev: ShotPrompt | undefined;
        sorted.forEach((shot) => {
            map.set(shot.shot, prev);
            prev = shot;
        });
        return map;
    }, [shotPrompts]);
    const directorPersonaMeta = directorPersonas.find((item) => item.id === directorPersona) || directorPersonas[0];
    const directorPersonaPrompt = buildDirectorPersonaPrompt(directorPersonas, directorPersona, directorPersonaPromptOverride);
    // World → Look (style presets + art direction notes) is part of the project's style, not a separate note.
    const worldLook = useMemo(() => {
        const base = buildWorldLook(storyBible.worldbuilding, RICH_STYLE_PRESETS);
        // The Moodboard's palette, lighting and composition notes are part of the look too.
        const mood = moodboardLook(storyBible.categorizedMoodboard);
        if (mood.direction.length === 0 && mood.never.length === 0) return base;
        return { style: joinStyleParts(base.style, mood.direction.join(', ')), never: Array.from(new Set([...base.never, ...mood.never])) };
    }, [storyBible.worldbuilding, storyBible.categorizedMoodboard]);
    // The film look sits between the art style and the world look: how the picture is rendered, never what it shows.
    const filmLookPrompt = useMemo(() => buildFilmLookPrompt(storyBible.filmLook), [storyBible.filmLook]);
    // A film look locked before its text was stored is frozen the first time the project is open (APP-206).
    useEffect(() => {
        const stored = storyBible.filmLook;
        if (stored?.locked && !stored.lockedPrompt) {
            const frozen = normalizeFilmLook(stored);
            if (frozen.lockedPrompt) updateBible({ filmLook: frozen });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [storyBible.filmLook]);
    const projectStyle = joinStyleParts(buildStylePrompt(visualStyle), filmLookPrompt, worldLook.style);
    const styleLock = useMemo(() => resolveStyleLock(visualStyle, worldLook.style), [visualStyle, worldLook.style]);
    const [styleTab, setStyleTab] = useState<'art' | 'film'>('art');
    const stylePrompt = [projectStyle, directorPersonaPrompt].filter(Boolean).join(', ');
    // A shot can leave the project film look or change its strength (APP-150): its style is built with its own film look text.
    // With the project's scene switch on (APP-150, part 2) every shot gets its own film look text, with a sentence for its kind of scene.
    const shotFilmLookDiffers = (shot: ShotPrompt) => Boolean(shot.filmLookOverride) || Boolean(storyBible.filmLook?.sceneAdapt);
    const projectStyleForShot = (shot: ShotPrompt) => shotFilmLookDiffers(shot)
        ? joinStyleParts(buildStylePrompt(visualStyle), buildShotFilmLookPrompt(storyBible.filmLook, shot.filmLookOverride, shot), worldLook.style)
        : projectStyle;
    const stylePromptForShot = (shot: ShotPrompt) => shotFilmLookDiffers(shot)
        ? [projectStyleForShot(shot), directorPersonaPrompt].filter(Boolean).join(', ')
        : stylePrompt;
    /**
     * The style sentence for a picture of one character or one object: the look and the palette, without the Moodboard's
     * lighting and composition notes. Those describe a scene ("close cosy details in the bell room"), and with them a
     * picture of a bell or a handbell came back dressed as that room, with people and birds in it.
     */
    const referenceStylePrompt = (type: ReferenceItem['type']): string => {
        // A place picture gets the look without the words that make the model add people ("family animation", "characters with large expressive eyes").
        if (type === 'environment') return forObjectPicture(stylePrompt) || stylePrompt;
        const lookOnly = moodboardLook(storyBible.categorizedMoodboard, MOODBOARD_LOOK_ONLY_CATEGORIES).direction;
        const world = buildWorldLook(storyBible.worldbuilding, RICH_STYLE_PRESETS);
        const style = joinStyleParts(buildStylePrompt(visualStyle), filmLookPrompt, lookOnly.length ? joinStyleParts(world.style, lookOnly.join(', ')) : world.style);
        // A picture of an object also leaves out the parts of the style line that talk about characters.
        return [type === 'character' ? withoutTextCues(style) : forObjectLook(style), directorPersonaPrompt].filter(Boolean).join(', ');
    };
    /** The text a prop or product picture is made from; undefined for other references. */
    const finalReferencePrompt = (reference: ReferenceItem): string | undefined =>
        reference.type === 'prop' || reference.type === 'product' ? buildObjectPicturePrompt(reference, { look: referenceStylePrompt(reference.type) }) : undefined;
    /** What the LLMs that write image prompts get as "Visual Style": the look, how the model reads prompts, what to keep out. */
    const neverShowLine = worldLook.never.length > 0 ? `Never show: ${worldLook.never.join('; ')}.` : '';
    const imagePromptBrief = (model: string) => [stylePrompt, promptStyleGuide(model, 'image', styleLock), neverShowLine].filter(Boolean).join('\n');
    /** The same for writers that are not tied to one image model (shot lists, the Director). The lock travels as the writer note. */
    const styleForWriters = (style: string) => [style, styleLock ? styleLockWriterNote(styleLock) : '', neverShowLine].filter(Boolean).join('\n');
    const getShotPersonaId = useCallback(
        (shot: ShotPrompt) => shot.directorPersonaOverride || directorPersona,
        [directorPersona],
    );
    const filteredPersonaShots = useMemo(() => {
        if (shotPersonaFilter === 'all') return shotPrompts;
        return shotPrompts.filter((shot) => getShotPersonaId(shot) === shotPersonaFilter);
    }, [shotPersonaFilter, shotPrompts, getShotPersonaId]);
    const continuityReviewedShots = useMemo(
        () => shotPrompts.filter((shot) => Boolean(shot.continuityReview)),
        [shotPrompts],
    );
    const continuityPriorityQueue = useMemo(
        () => [...shotPrompts]
            .filter((shot) => shot.continuityReview && shot.continuityReview.status !== 'aligned')
            .sort((a, b) => {
                const priorityDelta = (b.continuityReview?.priority || 0) - (a.continuityReview?.priority || 0);
                if (priorityDelta !== 0) return priorityDelta;
                return a.shot - b.shot;
            }),
        [shotPrompts],
    );
    const continuityPriorityRankMap = useMemo(
        () => new Map(continuityPriorityQueue.map((shot, index) => [shot.shot, index + 1])),
        [continuityPriorityQueue],
    );
    const continuityReviewStats = useMemo(() => {
        const aligned = continuityReviewedShots.filter((shot) => shot.continuityReview?.status === 'aligned').length;
        const watch = continuityReviewedShots.filter((shot) => shot.continuityReview?.status === 'watch').length;
        const drift = continuityReviewedShots.filter((shot) => shot.continuityReview?.status === 'drift').length;
        const averageScore = continuityReviewedShots.length > 0
            ? Math.round(
                continuityReviewedShots.reduce((sum, shot) => sum + (shot.continuityReview?.score || 0), 0) / continuityReviewedShots.length,
            )
            : null;
        const latestReviewedAt = continuityReviewedShots
            .map((shot) => shot.continuityReview?.reviewedAt || '')
            .filter(Boolean)
            .sort()
            .pop() || null;
        return {
            aligned,
            watch,
            drift,
            averageScore,
            latestReviewedAt,
        };
    }, [continuityReviewedShots]);
    const selectedSceneWallScene = useMemo(() => {
        if (!canUseSceneWall || !sceneWallEnabled || !sceneWallState?.scenes?.length) return null;
        const selected = sceneWallState.scenes.find((scene) => scene.id === sceneWallState.selectedSceneId);
        if (selected) return selected;
        return sceneWallState.scenes.find((scene) => !scene.parked) || sceneWallState.scenes[0] || null;
    }, [canUseSceneWall, sceneWallEnabled, sceneWallState]);
    const sceneWallShotSceneMap = useMemo(() => {
        const map = new Map<number, { sceneNumber: number; sceneShotNumber: number }>();
        if (!canUseSceneWall || !sceneWallEnabled || !sceneWallState?.scenes?.length) return map;
        const orderedScenes = [...sceneWallState.scenes]
            .filter((scene) => !scene.parked)
            .sort((a, b) => {
                if (a.order !== b.order) return a.order - b.order;
                return a.sceneNumber - b.sceneNumber;
            });
        orderedScenes.forEach((scene) => {
            const linked = new Set<number>();
            (scene.linkedShotNumbers || []).forEach((value) => {
                if (Number.isFinite(value)) linked.add(Number(value));
            });
            (scene.shotCards || []).forEach((card) => {
                if (Number.isFinite(card.linkedShotNumber)) linked.add(Number(card.linkedShotNumber));
            });
            const orderedLinked = Array.from(linked).sort((a, b) => a - b);
            orderedLinked.forEach((shotNumber, index) => {
                if (!map.has(shotNumber)) {
                    map.set(shotNumber, {
                        sceneNumber: scene.sceneNumber,
                        sceneShotNumber: index + 1,
                    });
                }
            });
        });
        return map;
    }, [canUseSceneWall, sceneWallEnabled, sceneWallState]);
    const storyboardCoveredSceneNumbers = useMemo(() => {
        const covered = new Set<number>();
        shotPrompts.forEach((shot) => {
            if (Number.isFinite(shot.sceneNumber)) {
                covered.add(Number(shot.sceneNumber));
                return;
            }
            const linked = sceneWallShotSceneMap.get(shot.shot);
            if (linked?.sceneNumber) covered.add(Number(linked.sceneNumber));
        });
        return covered;
    }, [sceneWallShotSceneMap, shotPrompts]);
    const missingStoryboardSceneNumbers = useMemo(() => {
        if (detectedScriptSceneCount <= 0) return [] as number[];
        const allSceneNumbers = scriptSceneBlocks.length > 0
            ? scriptSceneBlocks.map((scene) => scene.sceneNumber)
            : Array.from({ length: detectedScriptSceneCount }, (_, index) => index + 1);
        return allSceneNumbers.filter((sceneNumber) => !storyboardCoveredSceneNumbers.has(sceneNumber));
    }, [detectedScriptSceneCount, scriptSceneBlocks, storyboardCoveredSceneNumbers]);
    const selectedSceneNumber = Number.isFinite(selectedSceneWallScene?.sceneNumber)
        ? Number(selectedSceneWallScene?.sceneNumber)
        : null;
    const selectedSceneShotNumbers = useMemo(() => {
        if (!selectedSceneWallScene) return [];
        const linked = new Set<number>();
        (selectedSceneWallScene.linkedShotNumbers || []).forEach((value) => {
            if (Number.isFinite(value)) linked.add(value);
        });
        (selectedSceneWallScene.shotCards || []).forEach((card) => {
            if (Number.isFinite(card.linkedShotNumber)) linked.add(Number(card.linkedShotNumber));
        });
        return Array.from(linked).sort((a, b) => a - b);
    }, [selectedSceneWallScene]);
    const inferredSceneShotIndexByShotNumber = useMemo(() => {
        const map = new Map<number, { sceneNumber: number; sceneShotNumber: number }>();
        const byScene = new Map<number, ShotPrompt[]>();

        shotPrompts.forEach((shot) => {
            if (!Number.isFinite(shot.sceneNumber)) return;
            const sceneNumber = Number(shot.sceneNumber);
            const list = byScene.get(sceneNumber) || [];
            list.push(shot);
            byScene.set(sceneNumber, list);
        });

        byScene.forEach((sceneShots, sceneNumber) => {
            const ordered = [...sceneShots].sort((a, b) => a.shot - b.shot);
            ordered.forEach((shot, index) => {
                const sceneShotNumber = Number.isFinite(shot.sceneShotNumber)
                    ? Number(shot.sceneShotNumber)
                    : index + 1;
                map.set(shot.shot, { sceneNumber, sceneShotNumber });
            });
        });

        sceneWallShotSceneMap.forEach((value, shotNumber) => {
            if (!map.has(shotNumber)) map.set(shotNumber, value);
        });

        return map;
    }, [sceneWallShotSceneMap, shotPrompts]);
    const formatShotLabel = useCallback((shot: {
        shot: number;
        sceneNumber?: number;
        sceneShotNumber?: number;
        shotLabel?: string;
    }) => {
        if (shot.shotLabel && shot.shotLabel.trim()) return shot.shotLabel.trim();
        if (Number.isFinite(shot.sceneNumber) && Number.isFinite(shot.sceneShotNumber)) {
            return `${Number(shot.sceneNumber)}.${Number(shot.sceneShotNumber)}`;
        }
        const inferred = inferredSceneShotIndexByShotNumber.get(shot.shot);
        if (inferred) {
            return `${inferred.sceneNumber}.${inferred.sceneShotNumber}`;
        }
        return String(shot.shot);
    }, [inferredSceneShotIndexByShotNumber]);
    /** Scenes for the chapter strip: Scene Wall cards when active, otherwise the script's scene headings, plus whatever the shots reference. */
    const projectScenes = useMemo(() => {
        type SceneEntry = { sceneNumber: number; slugline: string; sceneId?: string; shotCount: number; frameCount: number; videoCount: number };
        const map = new Map<number, SceneEntry>();
        const add = (sceneNumber: number, slugline: string, sceneId?: string) => {
            if (!Number.isFinite(sceneNumber)) return;
            if (!map.has(sceneNumber)) map.set(sceneNumber, { sceneNumber, slugline, sceneId, shotCount: 0, frameCount: 0, videoCount: 0 });
        };
        const usingWall = Boolean(canUseSceneWall && sceneWallEnabled && sceneWallState?.scenes?.length);
        if (usingWall) {
            [...(sceneWallState?.scenes || [])]
                .filter((scene) => !scene.parked)
                .sort((a, b) => (a.order !== b.order ? a.order - b.order : a.sceneNumber - b.sceneNumber))
                .forEach((scene) => add(scene.sceneNumber, scene.slugline || scene.sceneCode || `Scene ${scene.sceneNumber}`, scene.id));
        } else {
            scriptSceneBlocks.forEach((block) => add(block.sceneNumber, block.slugline));
        }
        shotPrompts.forEach((shot) => {
            const sceneNumber = Number.isFinite(shot.sceneNumber) ? Number(shot.sceneNumber) : sceneWallShotSceneMap.get(shot.shot)?.sceneNumber;
            if (!Number.isFinite(sceneNumber)) return;
            add(Number(sceneNumber), shot.sceneSlugline || `Scene ${sceneNumber}`);
            const entry = map.get(Number(sceneNumber))!;
            entry.shotCount += 1;
            if (shot.imageUrl) entry.frameCount += 1;
            if (shot.videoUrl) entry.videoCount += 1;
        });
        const list = Array.from(map.values());
        return usingWall ? list : list.sort((a, b) => a.sceneNumber - b.sceneNumber);
    }, [canUseSceneWall, sceneWallEnabled, sceneWallState, scriptSceneBlocks, shotPrompts, sceneWallShotSceneMap]);
    const sceneNavigationAvailable = projectScenes.length > 1;
    const unassignedShotCount = useMemo(
        () => shotPrompts.filter((shot) => !Number.isFinite(shot.sceneNumber) && !sceneWallShotSceneMap.has(shot.shot)).length,
        [shotPrompts, sceneWallShotSceneMap],
    );
    /** null = whole script. Storyboard, Filming, Director and "Generate from Script" all follow this. */
    const effectiveSceneNumber: number | null = !sceneNavigationAvailable || storyboardSceneView === 'all'
        ? null
        : (hubSceneNumber ?? selectedSceneNumber ?? null);
    const selectScene = useCallback((sceneNumber: number | null) => {
        // Switching scenes (not least "All", whose shot grid is many times taller than a
        // single scene's) kept whatever scroll position the previous view was at - scrolled
        // down browsing shots, then picking a different tab left "Generate All Shots" and
        // the rest of the toolbar off-screen above instead of landing back at the top.
        phaseScrollRef.current?.scrollTo({ top: 0 });
        if (sceneNumber === null) {
            setStoryboardSceneView('all');
            setHubSceneNumber(null);
            setDirectorSceneTargetMode('all');
            return;
        }
        setHubSceneNumber(sceneNumber);
        setStoryboardSceneView('selected');
        const wallSceneId = projectScenes.find((scene) => scene.sceneNumber === sceneNumber)?.sceneId;
        if (wallSceneId && onChangeSceneWallState && sceneWallState && sceneWallState.selectedSceneId !== wallSceneId) {
            onChangeSceneWallState({ ...sceneWallState, selectedSceneId: wallSceneId, updatedAt: new Date().toISOString() });
        }
        if (scriptSceneBlocks.some((block) => block.sceneNumber === sceneNumber)) {
            setDirectorSceneTargetMode('list');
            setDirectorSceneListInput(String(sceneNumber));
        }
    }, [onChangeSceneWallState, projectScenes, sceneWallState, scriptSceneBlocks]);
    const filterShotsToScene = useCallback((shots: ShotPrompt[]) => {
        if (effectiveSceneNumber === null) return shots;
        const wallSelected = selectedSceneWallScene && selectedSceneWallScene.sceneNumber === effectiveSceneNumber && selectedSceneShotNumbers.length > 0;
        if (wallSelected) {
            const linkedSet = new Set<number>(selectedSceneShotNumbers);
            return shots.filter((shot) => linkedSet.has(shot.shot) || (Number.isFinite(shot.sceneNumber) && Number(shot.sceneNumber) === effectiveSceneNumber));
        }
        return shots.filter((shot) => {
            if (Number.isFinite(shot.sceneNumber)) return Number(shot.sceneNumber) === effectiveSceneNumber;
            return sceneWallShotSceneMap.get(shot.shot)?.sceneNumber === effectiveSceneNumber;
        });
    }, [effectiveSceneNumber, selectedSceneWallScene, selectedSceneShotNumbers, sceneWallShotSceneMap]);
    const storyboardSceneFilteringAvailable = sceneNavigationAvailable;
    const storyboardVisibleShots = useMemo(() => filterShotsToScene(filteredPersonaShots), [filterShotsToScene, filteredPersonaShots]);
    const filmingVisibleShots = storyboardVisibleShots;
    const focusedFilmingShot = filmingVisibleShots.find((entry) => entry.shot === filmingFocusShot) || filmingVisibleShots[0] || null;
    const focusedStoryboardShot = storyboardVisibleShots.find((entry) => entry.shot === storyboardFocusShot) || storyboardVisibleShots[0] || null;
    const storyboardSceneHasNoLinkedShots = storyboardSceneFilteringAvailable
        && storyboardSceneView === 'selected'
        && storyboardVisibleShots.length === 0;
    const selectedLensPreset = LENS_PRESETS.find(preset => preset.id === lensPresetId);
    const isMultiAngleModel = referenceImageModel === 'qwen-multiangle' || referenceImageModel === 'qwen-max-fal-edit';
    const styleReferences = storyBible.styleReferences || [];
    const styleRefsButton = (
        <button type="button" className="style-refs-btn" onClick={() => setStyleRefsOpen(true)} title="Style references: the first one is the style frame sent with every image (Midjourney: --sref)">
            <span className="style-refs-btn__thumbs">
                {styleReferences.slice(0, 4).map((ref) => <img key={ref.id} src={ref.url} alt="" />)}
                {styleReferences.length === 0 && <span className="style-refs-btn__empty">+</span>}
            </span>
            <span>Style{styleReferences.length ? ` · ${styleReferences.length}` : ''}</span>
        </button>
    );
    const midjourneyStyleRefs = (): MidjourneyReference[] => {
        const picked = styleReferences.map((ref) => ({ url: ref.url, name: `${ref.label || ref.source}.png`, role: 'style' as const }));
        if (picked.length > 0) return picked;
        const fallback = (storyBible.categorizedMoodboard?.items || []).find((item) => item.url)?.url || (storyBible.moodboard || []).find((item) => item.url)?.url;
        return fallback ? [{ url: fallback, name: 'moodboard.png', role: 'style' }] : [];
    };
    // The first style reference is the project's style frame: it rides along with every image a
    // reference-capable model renders, because models follow an image far more than a style sentence.
    const styleFrameUrl = styleReferences[0]?.url || '';
    const loadStyleFrame = async (): Promise<{ base64: string; mimeType: string } | null> => {
        if (!styleFrameUrl) return null;
        if (styleFrameCacheRef.current?.url === styleFrameUrl) return styleFrameCacheRef.current.image;
        try {
            const image = await getBase64FromUrl(styleFrameUrl);
            styleFrameCacheRef.current = { url: styleFrameUrl, image };
            return image;
        } catch (error) {
            console.warn('The style frame could not be loaded; rendering without it.', error);
            return null;
        }
    };
    const useFalMultiAngle = referenceImageModel === 'qwen-max-fal-edit';
    const referenceModelLabel = referenceModelName(referenceImageModel);
    const isReferenceModelMultiAngleMode = useCallback((model: ReferenceImageModel) => (
        model === 'qwen-multiangle' || model === 'qwen-max-fal-edit'
    ), []);
    const isReferenceModelBaseImageOnly = useCallback((model: ReferenceImageModel) => (
        model === 'qwen-2511' || isReferenceModelMultiAngleMode(model)
    ), [isReferenceModelMultiAngleMode]);
    const getAgentConceptFallbackModel = useCallback((): ReferenceImageModel => 'gemini-flash', []);
    const KLING_MULTI_FRAME_SLOT_COUNT = 4;
    const getShotFrameGuideSourceUrl = useCallback((shot?: Pick<ShotPrompt, 'imageUrl' | 'startFrameUrl' | 'sketchUrl'> | null) => {
        if (!shot) return undefined;
        return shot.imageUrl || shot.startFrameUrl || shot.sketchUrl || undefined;
    }, []);
    const klingMultiFrameSourceShots = useMemo(() => {
        return [...shotPrompts]
            .sort((a, b) => a.shot - b.shot)
            .filter((shot) => Boolean(getShotFrameGuideSourceUrl(shot)));
    }, [getShotFrameGuideSourceUrl, shotPrompts]);
    const klingMultiFrameSourceMap = useMemo(() => {
        return new Map(klingMultiFrameSourceShots.map((shot) => [shot.shot, shot]));
    }, [klingMultiFrameSourceShots]);

    // Interactive Script Editing States
    const [selectedScriptText, setSelectedScriptText] = useState('');
    const [editInstruction, setEditInstruction] = useState('');
    const [showEditPopup, setShowEditPopup] = useState(false);
    const [plotSuggestions, setPlotSuggestions] = useState<string[]>([]);
    const [styleSuggestions, setStyleSuggestions] = useState<string[]>([]);
    const [scriptReport, setScriptReport] = useState<ScriptQualityReport | null>(null);
    const [scriptDoctorPreview, setScriptDoctorPreview] = useState<ScriptDoctorImprovement | null>(null);
    const [scriptDoctorStatus, setScriptDoctorStatus] = useState<string | null>(null);
    const [isApplyingScriptDoctor, setIsApplyingScriptDoctor] = useState(false);
    const {
        activeChatThreadId, addCollaborator, addMeetingLink, addStorageLink, canSelectSyncFolder, chatAttachments, chatFileInputRef,
        chatMessage, chatMessages, collaborators, formatMeetingProvider, formatStorageProvider, handleChatAttachmentUpload,
        handlePickSyncFolder, handleSelectChatThread, handleSendChatMessage, handleSyncProviderChange, insertMention,
        isInSyncRoot, isSyncConfigured, meetingLabel, meetingLinks, meetingProvider, meetingUrl, mentionSuggestions,
        newCollaboratorName, newCollaboratorRole, removeChatAttachment, removeCollaborator, removeMeetingLink,
        removeStorageLink, renderChatMessageBody, setChatMessage, setMeetingLabel, setMeetingProvider, setMeetingUrl,
        setNewCollaboratorName, setNewCollaboratorRole, setStorageLabel, setStorageProvider, setStorageUrl,
        storageLabel, storageLinks, storageProvider, storageUrl, syncProviderLabel, updateCollaborator,
    } = useTeamPhase({ projectPath, projectSync, setProjectSync, projectCollaboration, setProjectCollaboration, activeProfileName });

    useEffect(() => {
        setVisualStyleState((prev) => {
            const next = storyBible.selectedStyle || '';
            return prev === next ? prev : next;
        });
    }, [storyBible.selectedStyle]);

    useEffect(() => {
        setDirectorPersona((prev) => {
            const next = storyBible.directorPersona || 'none';
            return prev === next ? prev : next;
        });
    }, [storyBible.directorPersona]);

    useEffect(() => {
        setDirectorPersonaPromptOverride((prev) => {
            const next = storyBible.directorPersonaPrompt || '';
            return prev === next ? prev : next;
        });
    }, [storyBible.directorPersonaPrompt]);

    useEffect(() => {
        if (!directorPersonas.some((persona) => persona.id === directorPersona)) {
            setDirectorPersona('none');
            updateBible({ directorPersona: 'none' });
        }
    }, [directorPersonas, directorPersona]);

    useEffect(() => {
        if (shotPersonaFilter !== 'all' && !directorPersonas.some((persona) => persona.id === shotPersonaFilter)) {
            setShotPersonaFilter('all');
        }
    }, [directorPersonas, shotPersonaFilter]);

    useEffect(() => {
        if (!storyboardSceneFilteringAvailable) {
            setStoryboardSceneView('all');
            return;
        }
        setStoryboardSceneView('selected');
    }, [sceneWallState?.selectedSceneId, storyboardSceneFilteringAvailable]);

    const scriptFileInputRef = useRef<HTMLInputElement>(null);
    const scriptSceneWallPdfInputRef = useRef<HTMLInputElement>(null);
    const scriptImageInputRef = useRef<HTMLInputElement>(null);
    const scriptTextAreaRef = useRef<HTMLTextAreaElement>(null);
    const moodboardFileInputRef = useRef<HTMLInputElement>(null);
    const pdfMoodboardInputRef = useRef<HTMLInputElement>(null);
    const moodboardItems = storyBible.moodboard || [];
    const categorizedMoodboardItems = storyBible.categorizedMoodboard?.items || [];
    const moodboardCount = Math.max(moodboardItems.length, categorizedMoodboardItems.length);

    const exportState = useSyncExternalStore(subscribeExportState, getExportState, getExportState);
    const timelineName = useMemo(() => {
        const base = projectPath ? projectPath.replace(/[/\\]+$/, '').split(/[/\\]/).pop() : '';
        return base || 'Sequence 01';
    }, [projectPath]);
    const projectProgress = useMemo(() => calculateProjectProgress({
        hasProvider: apiKeyReady,
        referenceCount: Math.max(moodboardCount, references.filter((reference) => Boolean(reference.imageUrl)).length),
        referencesWithoutImage: references.filter((reference) => !reference.voiceOnly && !reference.imageUrl).length,
        shots: shotPrompts,
        timelineClipCount,
        deliveryJobs: exportState.queue,
        timelineName,
    }), [apiKeyReady, exportState.queue, moodboardCount, references, shotPrompts, timelineClipCount, timelineName]);
    const sceneWallCharacterRefs = useMemo(
        () => references.filter((ref) => ref.type === 'character'),
        [references],
    );
    const sceneWallCharactersWithBaseImage = useMemo(
        () => sceneWallCharacterRefs.filter((ref) => Boolean(ref.imageUrl)).length,
        [sceneWallCharacterRefs],
    );
    const sceneWallCharactersWithOutfits = useMemo(
        () => sceneWallCharacterRefs.filter((ref) => (ref.outfits || []).length > 0).length,
        [sceneWallCharacterRefs],
    );

    useEffect(() => {
        if (shotPrompts.length === 0) return;
        setExtraShotInsertAfter(prev => {
            if (!prev || prev < 1) return shotPrompts.length;
            if (prev > shotPrompts.length) return shotPrompts.length;
            return prev;
        });
    }, [shotPrompts.length]);

    const activeCharacter = activeCharacterSheetId
        ? references.find(ref => ref.id === activeCharacterSheetId && ref.type === 'character')
        : undefined;

    useEffect(() => {
        if (activeCharacterSheetId && !activeCharacter) {
            setActiveCharacterSheetId(null);
        }
    }, [activeCharacter, activeCharacterSheetId]);

    const handleReferenceUpload = async (id: string, file: File) => {
        const locked = references.find(ref => ref.id === id);
        if (locked && isProtected(locked)) { setError(lockedMessage(locked)); return; }
        const base64 = await fileToBase64(file);
        const mime = file.type || 'image/png';
        const dataUrl = `data:${mime};base64,${base64}`;
        setReferences(prev => prev.map(ref => ref.id === id
            ? { ...ref, ...applyReferenceVersion(ref, dataUrl, [], null) }
            : ref
        ));
    };

    const generatedVideos: MediaItem[] = shotPrompts
        .filter(s => s.videoUrl)
        .map(s => ({
            id: `video-shot-${s.shot}-${Date.now()}`,
            name: `Shot ${s.shot}: ${s.description.slice(0, 30)}...`,
            type: 'video',
            url: s.videoUrl!,
            source: 'generated',
            duration: 5,
            ...(s.aiChange ? { aiChange: s.aiChange } : {})
        }));
    const activeInpaintShot = activeInpaintShotId
        ? shotPrompts.find(s => s.shot === activeInpaintShotId) || null
        : null;

    // Helpers
    const updateBible = (updates: Partial<StoryBible>) =>
        setStoryBible(prev => ({ ...prev, ...updates }));
    // A status line ("auto-refined to 85%", "Saved storyboard") shows in the same banner as an error but is not one: the agent tools read
    // lastErrorRef, and a status must not turn a finished render into ok:false (APP-213). It also clears only itself, never a real error.
    const pushUiStatus = (message: string) => {
        setErrorState(message);
        requestAnimationFrame(() => phaseScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' }));
        window.setTimeout(() => setErrorState((current) => (current === message ? '' : current)), 2600);
    };
    // Built-in movements plus the user's own ("My movements", APP-189), read from storage on each call so a new one is found at once.
    const getCameraMovementPreset = (presetId?: string) => resolveMovementPreset(presetId, mergedMovementPresets(CAMERA_MOVEMENT_PRESETS, loadCustomMovements()));
    const { extractCharacterWardrobeMomentsFromScript, resolveShotReferenceImages, resolveOutfitSelectionsForShot, getWardrobeCandidatesForShot, updateShotWardrobeSelection, getOutfitLabelsForShot } = useWardrobeMatching({ storyBible, shotPrompts, formatShotLabel, references, setShotPrompts });
    const getContinuitySuggestion = (shot: ShotPrompt, previousShot?: ShotPrompt) => {
        if (!previousShot) {
            return { canApply: false, shouldUse: false, reason: 'No previous shot found.' };
        }
        if (!previousShot.imageUrl) {
            return { canApply: false, shouldUse: false, reason: 'Previous shot has no frame yet.' };
        }
        const currentCharacters = shot.characters || [];
        const previousCharacters = previousShot.characters || [];
        const sharedCharacters = currentCharacters.filter((name) =>
            previousCharacters.some((prev) => matchesRefName(prev, name))
        );
        const environmentMatch = Boolean(
            shot.environment && previousShot.environment && matchesRefName(shot.environment, previousShot.environment)
        );
        if (sharedCharacters.length === 0 && !environmentMatch) {
            return {
                canApply: true,
                shouldUse: false,
                reason: 'No shared characters or environment detected.',
            };
        }
        const reasons: string[] = [];
        if (sharedCharacters.length > 0) {
            reasons.push(`Shared characters: ${sharedCharacters.join(', ')}`);
        }
        if (environmentMatch) {
            reasons.push('Same environment');
        }
        return {
            canApply: true,
            shouldUse: true,
            reason: reasons.join('. '),
        };
    };
    const getContinuityReviewTone = (status?: ShotContinuityReview['status']) => {
        switch (status) {
            case 'drift':
                return {
                    pill: 'border-danger/30 bg-danger/10 text-danger',
                    text: 'text-danger',
                    accent: 'text-danger',
                };
            case 'watch':
                return {
                    pill: 'border-warn/30 bg-warn/10 text-warn',
                    text: 'text-warn',
                    accent: 'text-warn',
                };
            default:
                return {
                    pill: 'border-success/30 bg-success/10 text-success',
                    text: 'text-success',
                    accent: 'text-success',
                };
        }
    };
    const formatContinuityStatusLabel = (status?: ShotContinuityReview['status']) => {
        if (status === 'drift') return 'Drift';
        if (status === 'watch') return 'Watch';
        return 'Aligned';
    };
    const appendPromptClause = (prompt: string, clause?: string) => {
        const cleanPrompt = (prompt || '').trim();
        const cleanClause = (clause || '').trim();
        if (!cleanClause) return cleanPrompt;
        if (cleanPrompt.toLowerCase().includes(cleanClause.toLowerCase())) {
            return cleanPrompt;
        }
        const normalizedPrompt = cleanPrompt.replace(/[.\s]+$/, '');
        return normalizedPrompt ? `${normalizedPrompt}. ${cleanClause}` : cleanClause;
    };
    const resolveShotLensPreset = (shot: ShotPrompt) =>
        LENS_PRESETS.find((preset) => preset.id === (shot.lensPresetId || lensPresetId));
    // The camera, lens, shot-type and lighting words of one shot, read the same way by every path that builds a prompt (L-18): a choice on the shot
    // wins over the project's default, a wording is snapped to the library id, and a painted project leaves the camera body out.
    const shotLookWords = (shot: ShotPrompt, options?: { omitCameraBody?: boolean }) => {
        const cameraPreset = CAMERA_PRESETS.find((preset) => preset.id === (shot.cameraPresetId || cameraPresetId));
        const lensPreset = resolveShotLensPreset(shot);
        const shotTypeId = resolveShotTypePresetId(shot.shotTypePresetId) || shot.shotTypePresetId;
        const lightingId = resolveLightingPresetId(shot.lightingPresetId) || shot.lightingPresetId;
        return {
            cameraPreset,
            lensPreset,
            shotTypePrompt: SHOT_TYPE_PRESETS.find((preset) => preset.id === shotTypeId)?.prompt || '',
            lightingPrompt: LIGHTING_PRESETS.find((preset) => preset.id === lightingId)?.prompt || '',
            cameraLensPrompt: [options?.omitCameraBody ? '' : cameraPreset?.prompt, lensPreset?.prompt].filter(Boolean).join(', '),
        };
    };
    const resolveShotEffectiveAspectRatio = (shot: ShotPrompt): AspectRatioOption =>
        resolveShotLensPreset(shot)?.aspectRatioOverride || referenceAspectRatio;
    const resolveFilmingDeliveryAspectRatio = () => {
        if (isKlingFalVideoModel) return klingAspectRatio;
        if (videoModel === 'ltx-23-fast' || videoModel === 'ltx-23-pro') return ltxAspectRatio;
        if (videoModel === 'p-video') return pVideoAspectRatio;
        return undefined;
    };
    const buildFilmingAspectRatioGuidance = (shot: ShotPrompt) => {
        const lensPreset = resolveShotLensPreset(shot);
        const effectiveAspectRatio = lensPreset?.aspectRatioOverride || referenceAspectRatio;
        const deliveryAspectRatio = resolveFilmingDeliveryAspectRatio();
        if (deliveryAspectRatio === '9:16') {
            return 'deliver as native 9:16 vertical cinema, keep the subject centered on the X-axis with disciplined headroom, favor top-to-bottom motion or centered push-ins, avoid lateral drift that clips faces or limbs, and keep critical action inside the centered safe zone';
        }
        if (isCinemascopeRatio(effectiveAspectRatio)) {
            return `${buildAspectRatioPromptHint(effectiveAspectRatio, lensPreset?.aspectRatioHint)}, preserve widescreen blocking, panoramic staging, side negative space, and horizontal travel even if the render container is standard 16:9`;
        }
        return '';
    };
    const applyFilmingAspectRatioToPrompt = (prompt: string, shot: ShotPrompt) =>
        appendPromptClause(prompt, buildFilmingAspectRatioGuidance(shot));
    const getShotPersonaPrompt = (shot: ShotPrompt) => {
        const personaId = getShotPersonaId(shot);
        return buildDirectorPersonaPrompt(directorPersonas, personaId, directorPersonaPromptOverride);
    };
    const buildShotStylePrompt = (shot: ShotPrompt) =>
        [projectStyleForShot(shot), getShotPersonaPrompt(shot)].filter(Boolean).join(', ');
    const applyPersonaToPrompt = (prompt: string, shot: ShotPrompt) => {
        const personaPrompt = getShotPersonaPrompt(shot);
        if (!personaPrompt) return prompt;
        const lowerPrompt = prompt.toLowerCase();
        const lowerPersona = personaPrompt.toLowerCase();
        if (lowerPrompt.includes(lowerPersona)) return prompt;
        return `${prompt}. Style notes: ${personaPrompt}.`;
    };
    const buildShotMotionPromptContext = (shot: ShotPrompt) => {
        const refinedPrompt = shot.continuityRefinedPrompt?.trim();
        const relationshipLines = relationshipLinesForShot(shot.characters || [], references);
        const relationshipText = relationshipLines.length ? `Relationships between the characters in this shot (let their movement and distance show it): ${relationshipLines.join('; ')}` : '';
        // How the characters in frame play it and move, for the characters whose notes are switched on (APP-205).
        const performanceLines = characterMotionLinesForShot(shot.characters || [], references);
        const performanceText = performanceLines.length ? `Character performance (let the movement show it): ${performanceLines.join('; ')}` : '';
        return refinedPrompt
            ? [shot.description, `Refined storyboard continuity prompt: ${refinedPrompt}`, relationshipText, performanceText].filter(Boolean).join('\n')
            : [shot.description, relationshipText, performanceText].filter(Boolean).join('\n');
    };
    const handleSavePersonaPreset = () => {
        const label = personaPresetName.trim();
        if (!label) {
            setError('Name your persona stack before saving.');
            return;
        }
        const preset = {
            id: `persona-preset-${Date.now()}`,
            label,
            directorPersonaId: personaPresetPersonaId || directorPersona,
            cameraPresetId: personaPresetCameraId || cameraPresetId,
            lensPresetId: personaPresetLensId || lensPresetId,
            lightingPresetId: personaPresetLightingId || (LIGHTING_PRESETS[0]?.id || 'golden'),
        };
        updateBible({ directorPersonaPresets: [...personaPresets, preset] });
        setPersonaPresetName('');
    };
    const handleApplyPersonaPreset = (preset: {
        directorPersonaId: string;
        cameraPresetId: string;
        lensPresetId: string;
        lightingPresetId: string;
    }) => {
        setDirectorPersona(preset.directorPersonaId);
        updateBible({ directorPersona: preset.directorPersonaId });
        setCameraPresetId(preset.cameraPresetId);
        setLensPresetId(preset.lensPresetId);
        if (shotPrompts.length > 0) {
            setShotPrompts(prev => prev.map(shot => ({
                ...shot,
                cameraPresetId: preset.cameraPresetId,
                lensPresetId: preset.lensPresetId,
                lightingPresetId: preset.lightingPresetId,
            })));
        }
    };
    const handleLoadPersonaPreset = (preset: {
        directorPersonaId: string;
        cameraPresetId: string;
        lensPresetId: string;
        lightingPresetId: string;
        label: string;
    }) => {
        setPersonaPresetName(preset.label);
        setPersonaPresetPersonaId(preset.directorPersonaId);
        setPersonaPresetCameraId(preset.cameraPresetId);
        setPersonaPresetLensId(preset.lensPresetId);
        setPersonaPresetLightingId(preset.lightingPresetId);
    };
    const handleDeletePersonaPreset = (id: string) => {
        const removed = takeOut(personaPresets, id);
        updateBible({ directorPersonaPresets: removed.rest });
        if (removed.item) notifyRemoved(`Preset "${removed.item.label}" removed.`, () => setStoryBible((prev) => ({ ...prev, directorPersonaPresets: removed.putBack(prev.directorPersonaPresets || []) })));
    };
    const renderPosePreset = (preset: PosePreset, size: number = 512) => {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return '';
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, size, size);
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = Math.max(2, Math.round(size * 0.012));
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        preset.links.forEach(([from, to]) => {
            const start = preset.joints[from];
            const end = preset.joints[to];
            if (!start || !end) return;
            ctx.beginPath();
            ctx.moveTo(start.x * size, start.y * size);
            ctx.lineTo(end.x * size, end.y * size);
            ctx.stroke();
        });
        ctx.fillStyle = '#38bdf8';
        const radius = Math.max(3, Math.round(size * 0.015));
        Object.values(preset.joints).forEach(({ x, y }) => {
            ctx.beginPath();
            ctx.arc(x * size, y * size, radius, 0, Math.PI * 2);
            ctx.fill();
        });
        return canvas.toDataURL('image/png');
    };
    const getReferenceKey = (ref: { type: string; name: string }) => `${ref.type}:${ref.name.toLowerCase()}`;

    const addReferenceSuggestions = (items: ReferenceSuggestion[]) => {
        if (items.length === 0) return;
        const now = Date.now();
        setReferences(prev => {
            const existing = new Set(prev.map(ref => getReferenceKey(ref)));
            const additions = items
                .filter(item => !existing.has(getReferenceKey(item)))
                .map((item, index) => ({
                    id: `${item.type}-${now}-${index}`,
                    type: item.type,
                    name: item.name,
                    description: item.description,
                    prompt: '',
                    imageUrl: null,
                    isGenerating: false,
                    tags: []
                }));
            return additions.length > 0 ? [...prev, ...additions] : prev;
        });
        const addedKeys = new Set(items.map(item => getReferenceKey(item)));
        setExtraShotSuggestions(prev => prev.filter(item => !addedKeys.has(getReferenceKey(item))));
    };

    const handleError = (e: unknown) => {
        const msg = e instanceof Error ? e.message : String(e);
        setError(msg);
        if (msg.includes('403') || msg.includes('PERMISSION_DENIED') || msg.includes('permission')) {
            setApiKeyReady(false);
        }
        setIsLoading(false);
    };

    const getShotVoiceMatches = (shot: ShotPrompt) => {
        if (!shot.characters?.length) return [];
        const normalized = shot.characters.map(name => name.toLowerCase());
        return references.filter(ref => ref.type === 'character' && normalized.some(name => name.includes(ref.name.toLowerCase()) || ref.name.toLowerCase().includes(name)));
    };

    const resolveShotVoiceCharacter = (shot: ShotPrompt) => {
        if (shot.voiceCharacterId) {
            return references.find(ref => ref.id === shot.voiceCharacterId);
        }
        const matches = getShotVoiceMatches(shot);
        if (matches.length > 0) return matches[0];
        return references.find(ref => ref.type === 'character');
    };

    const handleGenerateShotVoiceover = async (shotNumber: number) => {
        const shot = shotPrompts.find(s => s.shot === shotNumber);
        if (!shot) return false;
        const voiceText = shot.voiceoverText?.trim();
        if (!voiceText) {
            setError('Add voiceover text before generating audio.');
            return false;
        }
        setShotPrompts(prev => prev.map(s => s.shot === shotNumber ? { ...s, voiceoverIsGenerating: true } : s));
        try {
            const character = (shot.voiceChangerEnabled || shot.voiceCharacterId)
                ? resolveShotVoiceCharacter(shot)
                : undefined;
            // One rule picks the voice (plan 55): a picked voice endpoint, the shot's character, the narrator, then the Settings default.
            const resolved = resolveVoice({
                character,
                characters: references.filter(ref => ref.type === 'character'),
                narrator: isNarratorVoice(storyBible.narratorVoice) ? storyBible.narratorVoice : undefined,
                hubEndpoint: currentHubVoiceEndpoint(),
                defaults: settingsVoiceDefault(),
            });
            const audioItem = await speakResolved(voiceText, resolved);
            const spokenBy = resolved.via === 'engine' ? resolved.characterName : undefined;
            const voiceLabel = spokenBy ? `${spokenBy} Voiceover` : resolved.source === 'narrator' ? 'Narrator Voiceover' : 'Voiceover';
            // When a choice was passed over (a character with no voice chosen, say) the shot says which voice was used instead.
            if (resolved.notes.length > 0) {
                const voiceNote = `Voice: ${describeResolved(resolved)}`;
                setShotPrompts(prev => prev.map(s => s.shot === shotNumber ? { ...s, analysisNotes: [...(s.analysisNotes || []).filter((note) => !note.startsWith('Voice: ')), voiceNote] } : s));
            }
            const namedItem = { ...audioItem, name: `Shot ${shotNumber} ${voiceLabel}` };
            setMediaItems(prev => [...prev, namedItem]);
            setShotPrompts(prev => prev.map(s => s.shot === shotNumber ? {
                ...s,
                voiceoverUrl: namedItem.url,
                voiceoverIsGenerating: false,
            } : s));
        } catch (e) {
            setShotPrompts(prev => prev.map(s => s.shot === shotNumber ? { ...s, voiceoverIsGenerating: false } : s));
            handleError(e);
        }
    };

    const editMultiAngleImages = async (
        prompt: string,
        baseImage: { base64: string; mimeType: string } | Array<{ base64: string; mimeType: string }>,
        opts?: { numOutputs?: number }
    ) => {
        if (useFalMultiAngle) {
            return editImageWithFalQwenMultiAngle(prompt, baseImage, opts);
        }
        const [firstImage] = Array.isArray(baseImage) ? baseImage : [baseImage];
        if (!firstImage) {
            throw new Error('Qwen Multi-Angle requires at least one reference image.');
        }
        return editImageWithQwenMultiAngle(prompt, firstImage, opts);
    };

    const projectPictureReferences = async (baseImageUrl?: string) => {
        const refs: { base64: string; mimeType: string }[] = [];
        if (baseImageUrl) {
            refs.push(await getBase64FromUrl(baseImageUrl));
        }
        // Right after the subject's own image, so models with only a few image slots still get it.
        const styleFrame = styleFrameUrl && styleFrameUrl !== baseImageUrl ? await loadStyleFrame() : null;
        if (styleFrame) refs.push(styleFrame);
        if (moodboardItems.length === 0) return refs;
        const moodboardRefs = await Promise.all(
            moodboardItems.map(item => getBase64FromUrl(item.url))
        );
        return [...refs, ...moodboardRefs];
    };

    const projectPictureFallback = async () => {
        if (moodboardItems.length === 0) return undefined;
        return getBase64FromUrl(moodboardItems[0].url);
    };

    const generateReferenceImage = async (
        prompt: string,
        aspectRatio: AspectRatioOption,
        baseImageUrl?: string,
        modelOverride?: ReferenceImageModel,
        opts?: { keepBaseAsIdentity?: boolean; objectPicture?: boolean; /** The prompt alone decides the look: nothing of the project's own look goes along. */ plain?: { never: string[] }; /** What a word rules approval belongs to, and whether a window may be opened. */ wordKey?: string; unattended?: boolean },
    ): Promise<MediaItem> => {
        const plain = opts?.plain;
        const buildMoodboardReferences = plain ? async (base?: string) => (base ? [await getBase64FromUrl(base)] : []) : projectPictureReferences;
        const getMoodboardFallback = plain ? async () => undefined : projectPictureFallback;
        const frameUrl = plain ? '' : styleFrameUrl;
        const modelAspectRatio = resolveModelAspectRatio(aspectRatio);
        const requestedReferenceModel = modelOverride || referenceImageModel;
        // Auto picks a model per prompt, like the Storyboard render. With a style frame set it only
        // considers models that can be shown that frame.
        const autoCandidates = REFERENCE_MODEL_OPTIONS.map((option) => option.id).filter((id) => id !== 'auto');
        const styleFrameCandidates = frameUrl ? autoCandidates.filter((id) => STYLE_FRAME_CONCEPT_MODELS.has(id)) : [];
        const selectedReferenceModel = requestedReferenceModel === 'auto'
            ? pickImageModel({ prompt, hasReferences: Boolean(baseImageUrl) || styleFrameCandidates.length > 0 }, styleFrameCandidates.length > 0 ? styleFrameCandidates : autoCandidates, 'seedream-v5-pro-fal', (id, task) => isModelTaskSupported(id, task, 'auto-routing')).model
            : requestedReferenceModel;
        if (requestedReferenceModel === 'auto') console.info(`Auto model: ${selectedReferenceModel}`);
        const selectedIsMultiAngleModel = isReferenceModelMultiAngleMode(selectedReferenceModel);
        const sendsStyleFrame = STYLE_FRAME_CONCEPT_MODELS.has(selectedReferenceModel) && Boolean(frameUrl) && frameUrl !== baseImageUrl && Boolean(await loadStyleFrame());
        // Every model reads prompts differently (Midjourney params vs. Gemini prose vs. Seedream directives…).
        prompt = adaptPromptForModel(selectedReferenceModel, prompt, { kind: 'image', aspectRatio, hasReferences: Boolean(baseImageUrl) || sendsStyleFrame, styleLock: plain ? resolveStyleLock(prompt.split('Visual style: ').pop()) : opts?.objectPicture ? null : styleLock, asWritten: Boolean(opts?.objectPicture), negatives: plain ? plain.never : opts?.objectPicture ? [] : worldLook.never, styleAnchor: sendsStyleFrame });
        // Listed words are changed here, after the person says yes (plan 105).
        if (!opts?.wordKey) forgetApproval('reference');
        prompt = await gatePrompt(prompt, { modelId: selectedReferenceModel, key: opts?.wordKey || 'reference', label: 'This picture', unattended: opts?.unattended });
        const loraOptions = referenceLoraUrl.trim()
            ? { loraUrl: referenceLoraUrl.trim(), loraScale: Number.isFinite(referenceLoraScale) ? referenceLoraScale : 0.75 }
            : undefined;
        // Every Concept picture passes here: held to the spending limits and counted (audit F-0087, F-0088).
        await takeSpend(referenceModelName(selectedReferenceModel), { unattended: opts?.unattended });
        let image: MediaItem;
        if (selectedReferenceModel.startsWith(CUSTOM_ENDPOINT_PREFIX)) {
            const references = endpointReferenceLimit(selectedReferenceModel) ? await buildMoodboardReferences(baseImageUrl) : [];
            image = await generateWithEndpoint(selectedReferenceModel, 'image', endpointImageInput(selectedReferenceModel, { prompt, aspectRatio: modelAspectRatio, references }));
        } else if (selectedReferenceModel === 'veo-studio-image') {
            image = await generateVeoStudioImage({ prompt, aspectRatio: modelAspectRatio, images: await buildMoodboardReferences(baseImageUrl) });
        } else if (selectedReferenceModel === 'midjourney') {
            // Concept renders are fresh takes: only the style references go along — unless the caller derives from the base (ages, outfits).
            const mjRefs: MidjourneyReference[] = [
                ...(opts?.keepBaseAsIdentity && baseImageUrl ? [{ url: baseImageUrl, name: 'identity.png', role: 'character' as const }] : []),
                ...(plain ? [] : midjourneyStyleRefs()),
            ];
            const images = await generateImagesWithMidjourney(prompt, { aspectRatio, references: mjRefs, folderPath: projectPath, styleWeight: storyBible.styleWeight, defaultParams: storyBible.midjourneyParams });
            if (!images.length) throw new Error('Midjourney returned no images.');
            image = images[0];
        } else if (isHiggsfieldImageModel(selectedReferenceModel)) {
            image = await generateImageWithHiggsfield(selectedReferenceModel, prompt, { aspectRatio });
        } else if (selectedReferenceModel === 'imagen') {
            image = await generateImageWithNanoBanana3(prompt, modelAspectRatio);
        } else if (selectedReferenceModel === 'gemini-pro') {
            const refs = await buildMoodboardReferences(baseImageUrl);
            image = refs.length > 0
                ? await generateImageWithReferences(
                    prompt,
                    refs,
                    undefined,
                    'gemini-3-pro-image',
                    { aspectRatio: modelAspectRatio, imageSize }
                )
                : await generateImageWithGemini3Pro(prompt, modelAspectRatio, imageSize);
        } else if (selectedReferenceModel === 'grok-image') {
            image = await generateImageWithGrok(prompt);
        } else if (selectedReferenceModel === 'grok-image-fal') {
            image = await generateImageWithFalGrokImagine(prompt, { aspectRatio: modelAspectRatio });
        } else if (selectedReferenceModel === 'wan-v27-image-pro-replicate') {
            const refs = await buildMoodboardReferences(baseImageUrl);
            image = await generateImageWithWan27ImagePro(
                prompt,
                modelAspectRatio,
                imageSize,
                refs.length > 0 ? refs : undefined
            );
        } else if (selectedReferenceModel === 'wan-v27-pro-fal') {
            const refs = await buildMoodboardReferences(baseImageUrl);
            if (refs.length > 0) {
                const edited = await editImageWithFalWanV27Pro(prompt, refs.slice(0, 4), {
                    aspectRatio: modelAspectRatio,
                    numOutputs: 1,
                });
                if (!edited.length) {
                    throw new Error('FAL WAN 2.7 Pro Edit returned no images.');
                }
                image = edited[0];
            } else {
                image = await generateImageWithFalWanV27Pro(prompt, { aspectRatio: modelAspectRatio });
            }
        } else if (selectedReferenceModel === 'nano-banana-2-fal' || selectedReferenceModel === 'nano-banana-21-fal') {
            const version = selectedReferenceModel === 'nano-banana-21-fal' ? '2.1' : '2';
            const refs = await buildMoodboardReferences(baseImageUrl);
            if (refs.length > 0) {
                const edited = await editImageWithFalNanoBanana2(prompt, refs, {
                    aspectRatio: modelAspectRatio,
                    resolution: imageSize,
                    numOutputs: 1,
                    version,
                });
                if (!edited.length) {
                    throw new Error(`FAL Nano Banana ${version} Edit returned no images.`);
                }
                image = edited[0];
            } else {
                image = await generateImageWithFalNanoBanana2(prompt, {
                    aspectRatio: modelAspectRatio,
                    resolution: imageSize,
                    version,
                });
            }
        } else if (selectedReferenceModel === 'firered') {
            const refs = await buildMoodboardReferences(baseImageUrl);
            if (refs.length === 0) {
                throw new Error('FireRed Edit requires a base image or at least one moodboard reference.');
            }
            image = await editImageWithFireRed(prompt, refs, { aspectRatio: modelAspectRatio });
        } else if (selectedReferenceModel === 'z-image') {
            image = await generateImageWithZImage(prompt, modelAspectRatio, loraOptions);
        } else if (selectedReferenceModel === 'qwen-21-fal') {
            image = await renderQwenImage21(prompt, await buildMoodboardReferences(baseImageUrl), modelAspectRatio);
        } else if (selectedReferenceModel === 'machgen-flux2-dev' || selectedReferenceModel === 'machgen-hidream-o1') {
            image = await renderMachgenImage(selectedReferenceModel, prompt, await buildMoodboardReferences(baseImageUrl), modelAspectRatio);
        } else if (isLocalImageModel(selectedReferenceModel)) {
            const baseRef = baseImageUrl ? [await getBase64FromUrl(baseImageUrl)] : [];
            image = await generateWithLocalImageModel(selectedReferenceModel, prompt, modelAspectRatio, baseRef);
        } else if (selectedReferenceModel === 'gemini-flash' || selectedReferenceModel === 'nano-21') {
            const nanoModel = selectedReferenceModel === 'nano-21' ? GEMINI_NANO_BANANA_21_IMAGE_MODEL : 'gemini-3.1-flash-image';
            const refs = await buildMoodboardReferences(baseImageUrl);
            image = refs.length > 0
                ? await generateImageWithReferences(
                    prompt,
                    refs,
                    undefined,
                    nanoModel,
                    { aspectRatio: modelAspectRatio, imageSize }
                )
                : await generateImageWithNano(prompt, { aspectRatio: modelAspectRatio, imageSize, model: nanoModel });
        } else if (selectedReferenceModel === 'qwen-2512') {
            const baseImage = baseImageUrl ? await getBase64FromUrl(baseImageUrl) : await getMoodboardFallback();
            image = await generateImageWithQwenImage(prompt, modelAspectRatio, baseImage);
        } else if (selectedReferenceModel === 'qwen-max-fal-t2i') {
            image = await generateImageWithFalQwenImageMax(prompt, { aspectRatio: modelAspectRatio });
        } else if (selectedIsMultiAngleModel) {
            if (!baseImageUrl) {
                throw new Error('Qwen Multi-Angle requires a base image. Upload or generate an image first.');
            }
            const baseImage = await getBase64FromUrl(baseImageUrl);
            const images = await editMultiAngleImages(prompt, baseImage);
            image = images[0];
        } else if (selectedReferenceModel === 'qwen-2511') {
            if (!baseImageUrl) {
                throw new Error('Qwen 2511 requires a base image. Upload or generate an image first.');
            }
            const baseImage = await getBase64FromUrl(baseImageUrl);
            image = await editImageWithQwen(prompt, baseImage, { aspectRatio: modelAspectRatio });
        } else if (selectedReferenceModel === 'z-turbo') {
            image = await generateImageWithZTurbo(prompt, modelAspectRatio, loraOptions);
        } else if (selectedReferenceModel === 'flux-pro') {
            image = await generateImageWithFlux(prompt, modelAspectRatio, loraOptions);
        } else if (selectedReferenceModel === 'flux-2-klein') {
            const baseImage = baseImageUrl ? await getBase64FromUrl(baseImageUrl) : await getMoodboardFallback();
            image = await generateImageWithFluxKlein(prompt, modelAspectRatio, baseImage, loraOptions);
        } else if (selectedReferenceModel === 'flux-2-turbo') {
            const baseImage = baseImageUrl ? await getBase64FromUrl(baseImageUrl) : await getMoodboardFallback();
            image = await generateImageWithFlux2Turbo(prompt, modelAspectRatio, baseImage, loraOptions);
        } else if (selectedReferenceModel === 'gpt-image-2-fal-edit') {
            const refs = await buildMoodboardReferences(baseImageUrl);
            if (refs.length === 0) {
                throw new Error('GPT Image 2 needs a base image or at least one moodboard reference for concept generation.');
            }
            const edited = await editImageWithFalGptImage2(prompt, refs.slice(0, 4), {
                aspectRatio: modelAspectRatio,
                numOutputs: 1,
                quality: 'high',
                outputFormat: 'png',
            });
            if (!edited.length) {
                throw new Error('FAL GPT Image 2 returned no concept images.');
            }
            image = edited[0];
        } else if (selectedReferenceModel === 'gpt-image-1-5') {
            image = await generateImageWithGptImage15(prompt, modelAspectRatio);
        } else if (selectedReferenceModel === 'seedream-v5-lite-fal') {
            image = await generateImageWithFalSeedreamV5Lite(prompt, { aspectRatio: modelAspectRatio });
        } else if (selectedReferenceModel === 'seedream') {
            const refs = await buildMoodboardReferences(baseImageUrl);
            image = refs.length > 0
                ? await generateImageWithSeedreamReferences(prompt, refs, modelAspectRatio, seedreamSize)
                : await generateImageWithSeedream(prompt, modelAspectRatio, seedreamSize);
        } else if (selectedReferenceModel === 'gpt-image-2-fal') {
            image = await generateImageWithFalGptImage2(prompt, {
                aspectRatio: modelAspectRatio,
                numOutputs: 1,
                quality: 'high',
                outputFormat: 'png',
            });
        } else if (selectedReferenceModel === 'seedream-v5-pro-fal') {
            image = await generateImageWithFalSeedreamV5Pro(prompt, { aspectRatio: modelAspectRatio, resolution: imageSize === '1K' ? '1K' : '2K', outputFormat: 'png' });
        } else if (selectedReferenceModel === 'seedream-v5-pro-fal-edit') {
            const refs = await buildMoodboardReferences(baseImageUrl);
            if (refs.length > 0) {
                const edited = await editImageWithFalSeedreamV5Pro(prompt, refs.slice(0, 10), { aspectRatio: modelAspectRatio, numOutputs: 1, outputFormat: 'png' });
                if (!edited.length) {
                    throw new Error('FAL Seedream 5.0 Pro Edit returned no images.');
                }
                image = edited[0];
            } else {
                image = await generateImageWithFalSeedreamV5Pro(prompt, { aspectRatio: modelAspectRatio, resolution: imageSize === '1K' ? '1K' : '2K', outputFormat: 'png' });
            }
        } else if (selectedReferenceModel === 'krea-2-large-fal' || selectedReferenceModel === 'krea-2-turbo-fal') {
            const kreaAspect = modelAspectRatio === '3:4' ? '4:5' : modelAspectRatio;
            const styleRefs = selectedReferenceModel === 'krea-2-large-fal' ? (await buildMoodboardReferences(baseImageUrl)).slice(0, 3) : [];
            image = await generateImageWithFalKrea2(prompt, {
                variant: selectedReferenceModel === 'krea-2-large-fal' ? 'large' : 'turbo',
                aspectRatio: kreaAspect,
                styleReferences: styleRefs.length > 0 ? styleRefs : undefined,
            });
        } else if (selectedReferenceModel === 'ideogram-v4-fal') {
            image = await generateImageWithFalIdeogramV4(prompt, { aspectRatio: modelAspectRatio, renderingSpeed: imageSize === '1K' ? 'TURBO' : 'QUALITY' });
        } else if (selectedReferenceModel === 'krea-3-fal' || selectedReferenceModel === 'krea-3-fal-edit') {
            const krea3Options = { aspectRatio: modelAspectRatio, variant: imageSize === '1K' ? 'jam' as const : 'berry' as const };
            const refs = selectedReferenceModel === 'krea-3-fal-edit' ? await buildMoodboardReferences(baseImageUrl) : [];
            if (refs.length > 0) {
                const edited = await editImageWithFalKrea3(prompt, refs.slice(0, 8), krea3Options);
                if (!edited.length) {
                    throw new Error('FAL Krea 3 Edit returned no images.');
                }
                image = edited[0];
            } else {
                image = await generateImageWithFalKrea3(prompt, krea3Options);
            }
        } else if (selectedReferenceModel === 'flux-3-fal' || selectedReferenceModel === 'flux-3-fal-edit') {
            const refs = selectedReferenceModel === 'flux-3-fal-edit' ? await buildMoodboardReferences(baseImageUrl) : [];
            if (refs.length > 0) {
                const edited = await editImageWithFalFlux3(prompt, refs.slice(0, 10), toFlux3Options(aspectRatio, imageSize));
                if (!edited.length) {
                    throw new Error('FAL FLUX.3 Edit returned no images.');
                }
                image = edited[0];
            } else {
                image = await generateImageWithFalFlux3(prompt, toFlux3Options(aspectRatio, imageSize));
            }
        } else if (ADDED_IMAGE_MODELS.has(selectedReferenceModel)) {
            const refs = ADDED_IMAGE_MODELS_WITH_REFERENCES.has(selectedReferenceModel) ? await buildMoodboardReferences(baseImageUrl) : [];
            image = await renderAddedImageModel(selectedReferenceModel, prompt, refs, modelAspectRatio, loraOptions);
        } else {
            image = await generateImageWithNano(prompt, { aspectRatio: modelAspectRatio, imageSize });
        }
        return await applyCinemascopeCrop(image, aspectRatio);
    };

    const lookTools: LookTools = {
        scene: (storyBible.logline || '').trim(),
        price: picturePrice(referenceImageModel),
        visualStyle,
        render: async (scene, look) => {
            return (await generateReferenceImage(comparePrompt(scene, look), referenceAspectRatio, undefined, undefined, { plain: { never: avoidList(look) } })).url;
        },
        keepPicture: async (url, label) => {
            const id = `look-${Date.now()}`;
            const stable = await stabilizeReferenceImageUrl({ id, name: label, type: 'environment' } as ReferenceItem, url);
            setStoryBible((prev) => ({ ...prev, styleReferences: [{ id, url: stable, label, source: 'project' as const }, ...(prev.styleReferences || [])] }));
        },
        read: async (picture) => {
            const look = parseLookReading(await analyzeImage(READ_LOOK_PROMPT, picture));
            if (!look) throw new Error('The model did not describe a look. Try again or use another picture.');
            return look;
        },
    };

    const finalizeReferenceImage = async (
        reference: ReferenceItem,
        image: MediaItem,
        angleUrls?: string[]
    ): Promise<Pick<ReferenceItem, 'imageUrl' | 'multiAngleUrls'> & { extraVersions?: string[] }> => {
        const stableUrl = await stabilizeReferenceImageUrl(reference, image.url);
        const stableAngles = angleUrls
            ? await Promise.all(angleUrls.map(url => stabilizeReferenceImageUrl(reference, url)))
            : undefined;
        // Models that return a grid (Midjourney) hand the remaining images over as versions.
        const extras = (image.imageVersions || []).filter((url) => url && url !== image.url);
        const extraVersions = extras.length
            ? await Promise.all(extras.map((url) => stabilizeReferenceImageUrl(reference, url)))
            : undefined;
        return {
            imageUrl: stableUrl,
            multiAngleUrls: stableAngles,
            extraVersions,
        };
    };

    const generateReferenceImageWithAngles = async (
        reference: ReferenceItem,
        prompt: string,
        aspectRatio: AspectRatioOption,
        baseImageUrl?: string,
        modelOverride?: ReferenceImageModel,
        words?: { unattended?: boolean },
    ): Promise<{ image: MediaItem; angleUrls?: string[] }> => {
        const selectedReferenceModel = modelOverride || referenceImageModel;
        const selectedIsMultiAngleModel = isReferenceModelMultiAngleMode(selectedReferenceModel);
        if (!selectedIsMultiAngleModel) {
            // The world's "never show" rules name things ("danger to the birds"); on a picture of one object, naming them draws them.
            const image = await generateReferenceImage(prompt, aspectRatio, baseImageUrl, selectedReferenceModel, { objectPicture: reference.type === 'prop' || reference.type === 'product', wordKey: `reference:${reference.id}`, unattended: words?.unattended });
            return { image };
        }
        if (!baseImageUrl) {
            throw new Error('Qwen Multi-Angle requires a base image. Upload or generate an image first.');
        }

        const baseImage = await getBase64FromUrl(baseImageUrl);
        await takeSpend(referenceModelName(selectedReferenceModel), { unattended: words?.unattended });
        const images = await editMultiAngleImages(prompt, baseImage);
        if (images.length === 0) {
            throw new Error('Qwen multi-angle returned no images.');
        }
        if (!isCinemascopeRatio(aspectRatio)) {
            return { image: images[0], angleUrls: images.map(img => img.url) };
        }
        const croppedAngles = await Promise.all(
            images.map(img => applyCinemascopeCrop(img, aspectRatio))
        );
        return {
            image: croppedAngles[0],
            angleUrls: croppedAngles.map(img => img.url)
        };
    };

    const applyCinemascopeCropToImages = async (images: MediaItem[], aspectRatio: AspectRatioOption) => {
        if (!isCinemascopeRatio(aspectRatio)) return images;
        return Promise.all(images.map(img => applyCinemascopeCrop(img, aspectRatio)));
    };

    const buildVersionList = (versions: string[] | undefined, currentUrl?: string | null) => {
        const list = (versions || []).filter(Boolean);
        if (currentUrl && !list.includes(currentUrl)) {
            list.push(currentUrl);
        }
        return list;
    };

    const buildVersionNotes = (notes: string[] | undefined, versions: string[]) => {
        return versions.map((_, index) => notes?.[index] ?? '');
    };

    const applyReferenceVersion = (
        reference: ReferenceItem,
        nextUrl: string | null,
        nextAngles?: string[],
        modelLabel?: string | null,
        nextAngleMeta?: AngleMetadata[],
        extraVersions?: string[]
    ): Pick<ReferenceItem, 'imageUrl' | 'imageVersions' | 'selectedVersionIndex' | 'multiAngleUrls' | 'multiAngleMeta' | 'generatedBy' | 'imageVersionNotes'> => {
        const generatedBy = modelLabel === null ? undefined : modelLabel ?? reference.generatedBy;
        const resolvedAngleMeta = nextAngleMeta
            ? nextAngleMeta
            : nextAngles
                ? reference.multiAngleMeta && reference.multiAngleMeta.length > 0
                    ? reference.multiAngleMeta.map((meta, index) => ({
                        ...meta,
                        url: nextAngles[index] || meta.url,
                    }))
                    : buildAngleMetaFromUrls(nextAngles)
                : reference.multiAngleMeta;
        const resolvedAngleUrls = nextAngleMeta
            ? nextAngleMeta.map((meta) => meta.url)
            : nextAngles ?? reference.multiAngleUrls;
        if (!nextUrl) {
            const list = buildVersionList(reference.imageVersions, reference.imageUrl);
            return {
                imageUrl: null,
                imageVersions: reference.imageVersions,
                selectedVersionIndex: reference.selectedVersionIndex,
                multiAngleUrls: resolvedAngleUrls,
                multiAngleMeta: resolvedAngleMeta,
                generatedBy,
                imageVersionNotes: buildVersionNotes(reference.imageVersionNotes, list),
            };
        }
        const list = buildVersionList(reference.imageVersions, reference.imageUrl);
        const withMain = list.includes(nextUrl) ? list : [...list, nextUrl];
        const nextList = (extraVersions || []).reduce((acc, url) => (url && !acc.includes(url) ? [...acc, url] : acc), withMain);
        return {
            imageUrl: nextUrl,
            imageVersions: nextList,
            selectedVersionIndex: nextList.indexOf(nextUrl),
            multiAngleUrls: resolvedAngleUrls,
            multiAngleMeta: resolvedAngleMeta,
            generatedBy,
            imageVersionNotes: buildVersionNotes(reference.imageVersionNotes, nextList),
        };
    };

    const applyShotVersion = (
        shot: ShotPrompt,
        nextUrl: string,
        modelLabel?: string | null
    ): Pick<ShotPrompt, 'imageUrl' | 'imageVersions' | 'selectedVersionIndex' | 'generatedBy'> => {
        const generatedBy = modelLabel === null ? undefined : modelLabel ?? shot.generatedBy;
        const list = buildVersionList(shot.imageVersions, shot.imageUrl);
        const nextList = list.includes(nextUrl) ? list : [...list, nextUrl];
        return {
            imageUrl: nextUrl,
            imageVersions: nextList,
            selectedVersionIndex: nextList.indexOf(nextUrl),
            generatedBy,
        };
    };
    const { libraryAssets, libraryPicker, libraryStatus, libraryError, librarySearch, setLibrarySearch, filteredLibraryAssets, openLibraryPicker, closeLibraryPicker, handleLibrarySelect } = useLibraryPicker({ references, setReferences, applyReferenceVersion, setShotPrompts, applyShotVersion, recentProjects });
    const buildShotVersionList = (shot: ShotPrompt) => buildVersionList(shot.imageVersions, shot.imageUrl);
    const openShotCompare = (shot: ShotPrompt) => {
        const versions = buildShotVersionList(shot);
        if (versions.length < 2) return;
        const currentIndex = typeof shot.selectedVersionIndex === 'number'
            ? shot.selectedVersionIndex
            : Math.max(0, versions.indexOf(shot.imageUrl || versions[versions.length - 1]));
        const leftIndex = Math.max(0, Math.min(currentIndex, versions.length - 1));
        const rightIndex = leftIndex === versions.length - 1 ? Math.max(0, leftIndex - 1) : leftIndex + 1;
        setCompareState({ shotId: shot.shot, leftIndex, rightIndex });
    };
    const compareShot = compareState
        ? shotPrompts.find((shot) => shot.shot === compareState.shotId) || null
        : null;
    const compareVersions = compareShot ? buildShotVersionList(compareShot) : [];
    const compareLeftIndex = compareState
        ? Math.max(0, Math.min(compareState.leftIndex, compareVersions.length - 1))
        : 0;
    const compareRightIndex = compareState
        ? Math.max(0, Math.min(compareState.rightIndex, compareVersions.length - 1))
        : 0;
    const compareLeftUrl = compareVersions[compareLeftIndex];
    const compareRightUrl = compareVersions[compareRightIndex];

    const buildRelightSettings = (): RelightSettings => ({
        presetId: relightPresetId,
        directionId: relightDirectionId,
        intensity: relightIntensity,
        softness: relightSoftness,
        color: relightColor,
        environment: relightEnvironment,
        notes: relightNotes,
    });

    const applyRelightSettingsToState = (settings?: RelightSettings, model?: RelightModel) => {
        const next = settings || DEFAULT_RELIGHT_SETTINGS;
        setRelightPresetId(next.presetId || DEFAULT_RELIGHT_SETTINGS.presetId);
        setRelightDirectionId(next.directionId || DEFAULT_RELIGHT_SETTINGS.directionId);
        setRelightIntensity(typeof next.intensity === 'number' ? next.intensity : DEFAULT_RELIGHT_SETTINGS.intensity);
        setRelightSoftness(typeof next.softness === 'number' ? next.softness : DEFAULT_RELIGHT_SETTINGS.softness);
        setRelightColor(next.color || DEFAULT_RELIGHT_SETTINGS.color);
        setRelightEnvironment(next.environment || DEFAULT_RELIGHT_SETTINGS.environment);
        setRelightNotes(next.notes || DEFAULT_RELIGHT_SETTINGS.notes);
        if (model) {
            setRelightModel(model);
        }
    };

    const openRelightForReference = (id: string) => {
        const ref = references.find(item => item.id === id);
        if (!ref?.imageUrl) {
            setError('Generate or upload a reference image before relighting.');
            return false;
        }
        if (referenceImageModel === 'veo-studio-image') setRelightModel('veo-studio');
        setRelightStatus(null);
        setActiveRelight({ target: { kind: 'reference', id }, imageUrl: ref.imageUrl, title: `Relight: ${ref.name || 'Reference'}` });
    };

    const openRelightForShot = (shotNumber: number) => {
        const shot = shotPrompts.find(item => item.shot === shotNumber);
        if (!shot?.imageUrl) {
            setError('Generate or upload a storyboard frame before relighting.');
            return;
        }
        applyRelightSettingsToState(shot.relightSettings, shot.relightModel || (referenceImageModel === 'veo-studio-image' ? 'veo-studio' : undefined));
        setRelightStatus(null);
        setActiveRelight({ target: { kind: 'shot', shot: shotNumber }, imageUrl: shot.imageUrl, title: `Relight: Shot ${shotNumber}` });
    };

    const handleRelightApply = async () => {
        if (!activeRelight) return;
        setRelightIsRunning(true);
        setRelightStatus('Relighting...');
        try {
            const baseImage = await getBase64FromUrl(activeRelight.imageUrl);
            const relightPrompt = buildRelightPrompt(buildRelightSettings());
            const modelLabel = relightModel === 'veo-studio' ? 'VEO Studio Nano Banana Pro' : relightModel === 'gemini' ? 'Gemini 3 Pro' : 'Replicate (Qwen Edit)';
            const item = relightModel === 'veo-studio'
                ? await applyCinemascopeCrop(await generateVeoStudioImage({ prompt: relightPrompt, aspectRatio: resolveModelAspectRatio(referenceAspectRatio), images: [baseImage] }), referenceAspectRatio)
                : relightModel === 'gemini'
                ? await relightImageWithGemini3Pro(relightPrompt, baseImage, referenceAspectRatio, imageSize)
                : await relightImageWithReplicate(relightPrompt, baseImage, { aspectRatio: referenceAspectRatio });
            if (activeRelight.target.kind === 'reference') {
                const targetId = (activeRelight.target as { id: string }).id;
                setReferences(prev => prev.map(ref => ref.id === targetId
                    ? { ...ref, ...applyReferenceVersion(ref, item.url, undefined, `Relight (${modelLabel})`) }
                    : ref));
            } else {
                const targetShot = (activeRelight.target as { shot: number }).shot;
                const nextSettings = buildRelightSettings();
                setShotPrompts(prev => prev.map(shot => shot.shot === targetShot
                    ? { ...shot, ...applyShotVersion(shot, item.url, `Relight (${modelLabel})`), relightSettings: nextSettings, relightModel }
                    : shot));
            }
            setRelightStatus('Relight complete.');
        } catch (e) {
            handleError(e);
            setRelightStatus(e instanceof Error ? e.message : 'Relight failed.');
        } finally {
            setRelightIsRunning(false);
        }
    };

    const fetchStyleSuggestions = async (scriptText: string) => {
        try {
            const styles = await suggestVisualStyles(scriptText);
            setStyleSuggestions(styles);
        } catch (e) { console.error("Style suggestion failed", e); }
    };

    // --- Script Phase Logic ---
    const runWriteProjectScript = useCallback(async ({
        prompt,
        length,
        mode,
        minutes,
    }: {
        prompt: string;
        length?: ScriptLength;
        mode?: 'fast' | 'slow';
        minutes?: number;
    }) => {
        const trimmedPrompt = prompt.trim();
        if (!trimmedPrompt) {
            throw new Error('Please enter an idea.');
        }

        const resolvedLength = length || scriptLength;
        const resolvedMode = mode || scriptWritingMode;
        setIsLoading(
            resolvedMode === 'fast'
                ? 'Writing Script (Fast Mode)...'
                : 'Writing Script (Slow Quality Mode)...'
        );
        try {
            // "While writing" (Project Setup): the writer is given the word rules of this film's two models (plan 105).
            const written = writesRules(storyBible.wordRulesMode) ? withWritingRules(trimmedPrompt, [referenceImageModel, videoModel]) : trimmedPrompt;
            const generatedScript = await generateScriptWithMode(written, resolvedLength, resolvedMode, { minutes });
            updateBible({ script: generatedScript, title: trimmedPrompt.slice(0, 30) });
            setScriptInputMode('paste');
            fetchStyleSuggestions(generatedScript);
            return {
                detail: `Script draft written to the script panel with ${generatedScript.length} characters.`,
                script: generatedScript,
            };
        } catch (e) {
            handleError(e);
            throw e;
        } finally {
            setIsLoading(false);
        }
    }, [fetchStyleSuggestions, scriptLength, scriptWritingMode, updateBible, storyBible.wordRulesMode, referenceImageModel, videoModel]);

    const handleGenerateScript = async (minutes?: number) => {
        try {
            await runWriteProjectScript({
                prompt: scriptGenerationPrompt,
                length: scriptLength,
                mode: scriptWritingMode,
                minutes,
            });
        } catch {
            // Error is already surfaced via handleError.
        }
    };

    const commitScriptRevision = useCallback((
        originalScript: string,
        revisedScript: string,
        options?: {
            diff?: string;
            summary?: string[];
        },
    ) => {
        const createdAt = new Date().toISOString();
        const existingRevisions = storyBible.scriptRevisions || [];
        const hasOriginal = existingRevisions.some((rev) => rev.label === 'Original');
        const baseRevisions = hasOriginal
            ? existingRevisions
            : [
                ...existingRevisions,
                {
                    id: `rev-${Date.now()}-original`,
                    label: 'Original',
                    createdAt,
                    script: originalScript,
                },
            ];
        const revisionCount = baseRevisions.filter((rev) => rev.label.startsWith('Revision ')).length;
        const nextRevisionLabel = `Revision ${revisionCount + 1}`;
        updateBible({
            script: revisedScript,
            scriptRevisions: [
                ...baseRevisions,
                {
                    id: `rev-${Date.now()}`,
                    label: nextRevisionLabel,
                    createdAt,
                    script: revisedScript,
                    diff: options?.diff,
                    summary: options?.summary,
                },
            ],
        });
        return nextRevisionLabel;
    }, [storyBible.scriptRevisions, updateBible]);

    const runImproveProjectScript = useCallback(async (payload?: {
        instruction?: string;
        targetScore?: number;
        maxPasses?: number;
    }) => {
        const initialScript = (storyBible.script || '').trim();
        if (!initialScript) {
            throw new Error('Write or generate a script first.');
        }

        const rewriteInstruction = payload?.instruction?.trim() || '';
        const targetScore = Math.max(50, Math.min(100, Math.round(payload?.targetScore || 82)));
        const maxPasses = Math.max(1, Math.min(3, Math.round(payload?.maxPasses || 2)));
        let workingScript = initialScript;
        let latestReport: ScriptQualityReport | null = null;
        let latestImprovement: ScriptDoctorImprovement | null = null;
        let passesApplied = 0;
        const extraSummary: string[] = [];

        setIsLoading('Studio Agent is refining the script...');
        setScriptDoctorStatus('Analyzing script quality...');
        try {
            if (rewriteInstruction) {
                const rewrittenScript = await editScriptSelection(workingScript, workingScript, rewriteInstruction);
                if (rewrittenScript.trim()) {
                    workingScript = rewrittenScript.trim();
                    extraSummary.push(`Assistant rewrite: ${rewriteInstruction}`);
                }
            }

            while (passesApplied < maxPasses) {
                latestReport = await analyzeScriptQuality(workingScript);
                setScriptReport(latestReport);
                if (latestReport.score >= targetScore) {
                    break;
                }
                setScriptDoctorStatus(`Applying Script Doctor pass ${passesApplied + 1}/${maxPasses}...`);
                latestImprovement = await applyScriptDoctorImprovements(workingScript, latestReport);
                workingScript = latestImprovement.revisedScript;
                passesApplied += 1;
            }

            const revisionSummary = [
                ...extraSummary,
                ...(latestImprovement?.summary || []),
                latestReport ? `Final score: ${latestReport.score}/100` : null,
            ].filter(Boolean) as string[];

            if (workingScript !== initialScript) {
                const revisionLabel = commitScriptRevision(initialScript, workingScript, {
                    diff: latestImprovement?.diff,
                    summary: revisionSummary.length > 0 ? revisionSummary : undefined,
                });
                fetchStyleSuggestions(workingScript);
                setScriptDoctorStatus(`${revisionLabel} created.`);
            } else {
                updateBible({ script: workingScript });
                fetchStyleSuggestions(workingScript);
                setScriptDoctorStatus(latestReport ? `Script already meets the target score (${latestReport.score}/100).` : 'Script checked.');
            }

            setScriptDoctorPreview(latestImprovement);
            return {
                detail: latestReport
                    ? `Script refined. Final quality score ${latestReport.score}/100 after ${passesApplied} Script Doctor pass${passesApplied === 1 ? '' : 'es'}.`
                    : 'Script refined.',
                score: latestReport?.score,
                passesApplied,
            };
        } catch (e) {
            handleError(e);
            setScriptDoctorStatus(e instanceof Error ? e.message : 'Failed to improve script.');
            throw e;
        } finally {
            setIsLoading(false);
        }
    }, [commitScriptRevision, fetchStyleSuggestions, storyBible.script, updateBible]);

    const prepareScriptImagePayload = async (file: File): Promise<{ base64: string; mimeType: string }> => {
        const base64 = await fileToBase64(file);
        const mimeType = file.type || 'image/jpeg';
        if (typeof document === 'undefined') return { base64, mimeType };

        const src = `data:${mimeType};base64,${base64}`;
        const loaded = await new Promise<HTMLImageElement>((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = () => reject(new Error(`Failed to read image "${file.name}".`));
            img.src = src;
        });

        const maxSide = 1600;
        const largestSide = Math.max(loaded.width, loaded.height);
        if (!largestSide || largestSide <= maxSide) {
            return { base64, mimeType };
        }

        const ratio = maxSide / largestSide;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(loaded.width * ratio));
        canvas.height = Math.max(1, Math.round(loaded.height * ratio));
        const context = canvas.getContext('2d');
        if (!context) return { base64, mimeType };
        context.drawImage(loaded, 0, 0, canvas.width, canvas.height);

        const outMimeType = 'image/jpeg';
        const dataUrl = canvas.toDataURL(outMimeType, 0.78);
        const [, outBase64 = base64] = dataUrl.split(',');
        return { base64: outBase64, mimeType: outMimeType };
    };

    const handleScriptImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(e.target.files || []).filter(file => file.type.startsWith('image/'));
        if (files.length === 0) return;
        if (!apiKeyReady) {
            setError('Add your API key first to generate a script from images.');
            e.target.value = '';
            return;
        }

        setError(null);
        setIsLoading(`Analyzing ${Math.min(files.length, 6)} image(s) and writing script...`);
        try {
            const payload = await Promise.all(files.slice(0, 6).map(prepareScriptImagePayload));
            const generatedScript = await generateScriptFromImages({
                images: payload,
                length: scriptLength,
                prompt: scriptGenerationPrompt,
            });
            const titleBase = scriptGenerationPrompt.trim() || files[0]?.name.replace(/\.[^/.]+$/, '') || 'Image-based Script';
            updateBible({ script: generatedScript, title: titleBase.slice(0, 60) });
            setScriptInputMode('paste');
            fetchStyleSuggestions(generatedScript);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to generate script from images.');
        } finally {
            setIsLoading(false);
            e.target.value = '';
        }
    };

    const resolveAudioMimeType = (file: File) => {
        if (file.type) return file.type;
        const lower = file.name.toLowerCase();
        if (lower.endsWith('.mp3')) return 'audio/mpeg';
        if (lower.endsWith('.m4a')) return 'audio/mp4';
        if (lower.endsWith('.aac')) return 'audio/aac';
        if (lower.endsWith('.ogg')) return 'audio/ogg';
        if (lower.endsWith('.flac')) return 'audio/flac';
        if (lower.endsWith('.wav')) return 'audio/wav';
        return 'audio/mpeg';
    };

    const focusScriptEditorSoon = () => {
        window.setTimeout(() => {
            scriptTextAreaRef.current?.focus();
        }, 0);
    };

    const { directorTreatment, setDirectorTreatment, pendingDirectorApply, setPendingDirectorApply, activeDirectorSnapshotId, setActiveDirectorSnapshotId, directorSnapshotName, setDirectorSnapshotName, isDirecting, isDirectorVoiceOpen, setIsDirectorVoiceOpen, isDirectorAudioTranscribing, directorAudioTranscript, setDirectorAudioTranscript, directorAudioSourceName, setDirectorAudioSourceName, directorAudioStatus, setDirectorAudioStatus, directorStoryboardSnapshots, directorAudioInputRef, directorPlanInputRef, handleSaveCurrentDirectorSnapshot, handleLoadDirectorSnapshot, handleDeleteDirectorSnapshot, handleUseMissingShotSceneScope, applyDirectorTranscriptToScript, handleDirectorAudioUpload, handleRunDirector, handleApplyDirectorToStoryboard, handleDirectorPlanImport } = useDirectorPhase({ directorSceneRangeStart, directorSceneRangeEnd, directorSceneSelectionEnabled, directorSceneTargetMode, directorSceneListInput, directorSceneScope, directorPersona, visualStyle, stylePrompt, storyBible, setStoryBible, pushUiStatus, directorPersonas, setDirectorPersona, updateBible, setDirectorSceneTargetMode, setDirectorSceneRangeStart, setDirectorSceneRangeEnd, setDirectorSceneListInput, missingStoryboardSceneNumbers, setScriptInputMode, setActivePhase, fetchStyleSuggestions, focusScriptEditorSoon, apiKeyReady, setError, setIsLoading, resolveAudioMimeType, handleError, styleForWriters, references, referenceAspectRatio, mapDirectorScopedSceneNumber, cameraPresetId, lensPresetId, shotPrompts });
    const directorLiveSystemInstruction = useMemo(() => {
        const trimmedScript = (storyBible.script || '').trim();
        const scriptExcerpt = trimmedScript
            ? trimmedScript.slice(0, 8000)
            : 'No script has been written yet.';
        const shotPreview = directorTreatment?.shots?.slice(0, 10).map((shot) => {
            const label = shot.shotLabel || shot.shotNumber;
            return `Shot ${label}: ${shot.description}`;
        }).join('\n') || 'No shot treatment exists yet.';
        const personaSummary = directorPersonaMeta?.summary || 'No persona selected.';
        const styleSummary = (stylePrompt || visualStyle || storyBible.selectedStyle || 'No explicit style set.').trim();

        return [
            'You are the live Director Mode assistant inside an AI video production app.',
            'Speak naturally, keep answers concise, and help the user shape scenes, pacing, shot ideas, and cinematic intent.',
            'If the user dictates scene ideas or story beats, help turn them into clean script language they can paste into the project.',
            `Project title: ${storyBible.title || 'Untitled Project'}.`,
            `Director persona: ${directorPersonaMeta?.label || 'Default'} - ${personaSummary}`,
            `Visual style: ${styleSummary}`,
            `Current script:\n${scriptExcerpt}`,
            `Current director treatment preview:\n${shotPreview}`,
        ].join('\n\n');
    }, [
        directorPersonaMeta,
        directorTreatment,
        storyBible.script,
        storyBible.selectedStyle,
        storyBible.title,
        stylePrompt,
        visualStyle,
    ]);

    const handleScriptSelect = (e: React.SyntheticEvent<HTMLTextAreaElement>) => {
        const target = e.target as HTMLTextAreaElement;
        const start = target.selectionStart;
        const end = target.selectionEnd;
        if (start !== end) {
            setSelectedScriptText(target.value.substring(start, end));
            setShowEditPopup(true);
        } else {
            setShowEditPopup(false);
        }
    };

    const handleEditScriptSelection = async () => {
        if (!selectedScriptText || !editInstruction) return;
        setIsLoading("Rewriting selection...");
        try {
            const rewritten = await editScriptSelection(storyBible.script, selectedScriptText, editInstruction);
            const newScript = storyBible.script.replace(selectedScriptText, rewritten);
            updateBible({ script: newScript });
            setShowEditPopup(false);
            setEditInstruction('');
            setSelectedScriptText('');
        } catch (e) { handleError(e); } finally { setIsLoading(false); }
    };

    const handleSuggestNextBeats = async () => {
        setIsLoading("Brainstorming plot twists...");
        try {
            const suggestions = await suggestNextPlotPoints(storyBible.script);
            setPlotSuggestions(suggestions);
        } catch (e) { handleError(e); } finally { setIsLoading(false); }
    };

    const handleAppendBeat = (beat: string) => {
        const newScript = `${storyBible.script}\n\n[SUGGESTED BEAT]\n${beat}\n`;
        updateBible({ script: newScript });
        setPlotSuggestions([]);
    };

    const handleAnalyzeScriptQuality = async () => {
        if (!storyBible.script) return setError("No script to analyze.");
        setIsLoading("AI Script Doctor is analyzing...");
        try {
            const report = await analyzeScriptQuality(storyBible.script);
            setScriptReport(report);
            setScriptDoctorPreview(null);
            setScriptDoctorStatus(null);
        } catch (e) { handleError(e); } finally { setIsLoading(false); }
    };

    const handleApplyScriptDoctor = async () => {
        if (!storyBible.script || !scriptReport) return;
        setIsApplyingScriptDoctor(true);
        setScriptDoctorStatus('Applying Script Doctor improvements...');
        try {
            const originalScript = storyBible.script;
            const result = await applyScriptDoctorImprovements(originalScript, scriptReport);
            const createdAt = new Date().toISOString();
            const existingRevisions = storyBible.scriptRevisions || [];
            const hasOriginal = existingRevisions.some((rev) => rev.label === 'Original');
            const baseRevisions = hasOriginal
                ? existingRevisions
                : [
                    ...existingRevisions,
                    {
                        id: `rev-${Date.now()}-original`,
                        label: 'Original',
                        createdAt,
                        script: originalScript,
                    },
                ];
            const revisionCount = baseRevisions.filter((rev) => rev.label.startsWith('Revision ')).length;
            const nextRevisionLabel = `Revision ${revisionCount + 1}`;
            updateBible({
                script: result.revisedScript,
                scriptRevisions: [
                    ...baseRevisions,
                    {
                        id: `rev-${Date.now()}`,
                        label: nextRevisionLabel,
                        createdAt,
                        script: result.revisedScript,
                        diff: result.diff,
                        summary: result.summary,
                    },
                ],
            });
            setScriptDoctorPreview(result);
            setScriptDoctorStatus(`${nextRevisionLabel} created.`);
        } catch (e) {
            handleError(e);
            setScriptDoctorStatus(e instanceof Error ? e.message : 'Failed to apply improvements.');
        } finally {
            setIsApplyingScriptDoctor(false);
        }
    };

    const handleScriptUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setIsLoading('Reading Script...');
        try {
            const lowerName = file.name.toLowerCase();
            if (lowerName.endsWith('.pdf')) setIsLoading('Parsing PDF...');
            else if (lowerName.endsWith('.docx')) setIsLoading('Parsing DOCX...');
            else if (lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls') || lowerName.endsWith('.csv')) setIsLoading('Parsing spreadsheet...');
            else setIsLoading('Reading document...');

            const scriptContent = await parseScriptDocument(file);
            updateBible({ script: scriptContent, title: file.name.replace(/\.[^/.]+$/, "") });
            fetchStyleSuggestions(scriptContent);
        } catch (err) { setError((err as Error).message); } finally { setIsLoading(false); }
    };

    const handleOneClickSceneWallPdfImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        e.target.value = '';

        if (!file.name.toLowerCase().endsWith('.pdf')) {
            setError('Please select a PDF file for Scene Wall one-click import.');
            return;
        }

        setError(null);
        setIsLoading('Importing PDF, analyzing script and building Scene Wall...');
        try {
            const scriptContent = await parsePdfScript(file);
            const sourceName = file.name;
            updateBible({
                script: scriptContent,
                title: file.name.replace(/\.[^/.]+$/, ''),
            });
            fetchStyleSuggestions(scriptContent);

            await runScriptBreakdown(scriptContent, {
                syncSceneWall: true,
                forceEnableSceneWall: true,
                sceneWallSourceName: sourceName,
            });

            onToggleSceneWallFeature?.(true);
            setActivePhase('scene_wall');
        } catch (err) {
            handleError(err);
        } finally {
            setIsLoading(false);
        }
    };

    const { runScriptBreakdown } = useScriptBreakdown({ storyBible, updateBible, getReferenceKey, onChangeSceneWallState, sceneWallState, references, setReferences, shotPrompts, setShotPrompts, setIsLoading });
    const { showMoodboard, setShowMoodboard, moodboardLinkSummary, moodboardLinkProgress, moodboardLinkReport, handleMoodboardUpload, handleMoodboardRemove, handleMoodboardClear, handleApproveMoodboardLink, handleRejectMoodboardLink, autoLinkMoodboardToConcept, handlePdfMoodboardExtract } = useMoodboard({ projectPath, setStoryBible, shotPrompts, setShotPrompts, setReferences, moodboardItems, setError, apiKeyReady, setIsLoading, references, storyBible, applyReferenceVersion, setActivePhase, handleError, updateBible, setScriptInputMode, fetchStyleSuggestions, canAnalyzeScript, runScriptBreakdown, canUseSceneWall, sceneWallEnabled });
    const handleAnalyzeScript = async () => {
        if (!storyBible.script) return setError("No script to analyze.");
        setIsLoading("Analyzing Script for Breakdown...");
        try {
            await runScriptBreakdown(storyBible.script, {
                syncSceneWall: canUseSceneWall && sceneWallEnabled,
                sceneWallSourceName: sceneWallState?.scriptSourceName || 'Script Analysis',
            });
            setActivePhase(postScriptPhase);
        } catch (e) {
            handleError(e);
        } finally {
            setIsLoading(false);
        }
    };

    const handleDeepSyncSceneWallFromScript = async (sourceName?: string) => {
        if (!storyBible.script?.trim()) {
            setError('Add or upload a script in Script phase first.');
            return;
        }
        setIsLoading('Running deep Scene Wall sync (chunked LLM analysis)...');
        try {
            await runScriptBreakdown(storyBible.script, {
                syncSceneWall: true,
                forceEnableSceneWall: true,
                sceneWallSourceName: sourceName || sceneWallState?.scriptSourceName || 'Script Analysis',
            });
            onToggleSceneWallFeature?.(true);
            setActivePhase('scene_wall');
        } catch (e) {
            handleError(e);
        } finally {
            setIsLoading(false);
        }
    };

    const handleOpenSceneInStoryboard = useCallback((sceneId: string) => {
        if (sceneId && onChangeSceneWallState && sceneWallState) {
            onChangeSceneWallState({
                ...sceneWallState,
                selectedSceneId: sceneId,
                updatedAt: new Date().toISOString(),
            });
        }
        const wallScene = sceneWallState?.scenes?.find((scene) => scene.id === sceneId);
        setHubSceneNumber(Number.isFinite(wallScene?.sceneNumber) ? Number(wallScene?.sceneNumber) : null);
        setStoryboardSceneView('selected');
        setActivePhase('storyboard');
    }, [onChangeSceneWallState, sceneWallState]);

    const addPreset = (preset: string) => {
        const cleanPreset = preset.replace(/,/g, ';');
        setVisualStyle(prev => {
            const next = prev ? `${prev}; ${cleanPreset}` : cleanPreset;
            return next;
        });
    };

    // --- Concept Phase Logic ---
    const generateAllConceptsInternal = async (
        sourceReferences?: ReferenceItem[],
        options?: { allowModelFallback?: boolean; isCancelled?: () => boolean }
    ) => {
        // A voice-only character (narrator or similar, heard but never shown) has nothing to
        // generate a base-ref image for - without this, "Generate All" gave them a generated
        // body anyway, which then got attached as unrelated visual context to other shots.
        const referencesToProcess = (sourceReferences || references).filter((ref) => !ref.voiceOnly);
        if (referencesToProcess.length === 0) {
            return { generatedCount: 0, error: 'No concept references available.' };
        }
        const pendingReferences = referencesToProcess.filter((ref) => !ref.imageUrl);
        if (pendingReferences.length === 0) {
            return {
                generatedCount: 0,
                reusedCount: referencesToProcess.length,
                alreadyComplete: true,
            };
        }
        if (getConceptRun().running) {
            return { generatedCount: 0, error: 'Concept pictures are already being made. Wait for them, or press Stop.' };
        }
        const totalToGenerate = pendingReferences.length;
        setIsLoading(`Generating Concept Art… (0/${totalToGenerate})`);
        let generatedCount = 0;
        let fallbackCount = 0;
        let blockedError: string | null = null;
        await runConcepts({
            items: pendingReferences,
            nameOf: (ref) => ref.name || ref.type,
            projectKey: projectPath || '',
            pool: generationSlotsFor('image'),
            work: async (ref) => {
                // The person can work while this runs: take the reference as it is now, and leave out one that got a picture or is being made.
                const latest = latestReferencesRef.current.find((r) => r.id === ref.id) || ref;
                if (latest.imageUrl || latest.isGenerating || options?.isCancelled?.()) return;
                let currentRef = latest;
                if (!currentRef.prompt) {
                    const { prompt, tags } = await generateReferenceDetails(
                        ref.type,
                        ref.name,
                        ref.description,
                        storyBible.script,
                        imagePromptBrief(referenceImageModel)
                    );
                    currentRef = { ...currentRef, prompt: stylePrompt ? `${stylePrompt}. ${prompt}` : prompt, tags };
                    setReferences(prev => prev.map(r => r.id === ref.id && !r.prompt ? { ...r, prompt: currentRef.prompt, tags } : r));
                }
                const needsBaseImage = isReferenceModelBaseImageOnly(referenceImageModel) && !currentRef.imageUrl;
                const effectiveModel = needsBaseImage && options?.allowModelFallback
                    ? getAgentConceptFallbackModel()
                    : referenceImageModel;
                const usedFallbackModel = effectiveModel !== referenceImageModel;
                if (needsBaseImage && !options?.allowModelFallback) {
                    blockedError = `${referenceModelLabel} needs a base image for concept generation. Upload a reference image or switch to ${REFERENCE_MODEL_LABELS[getAgentConceptFallbackModel()]}.`;
                    setError(blockedError);
                    return;
                }
                setReferences(prev => prev.map(r => r.id === ref.id ? { ...r, isGenerating: true } : r));
                const useCameraPrompt = isReferenceModelMultiAngleMode(effectiveModel);
                const imagePrompt = currentRef.type === 'character'
                    ? composeCharacterBaseReferencePrompt(currentRef, { includeCamera: useCameraPrompt, stylePrompt: referenceStylePrompt('character') })
                    : currentRef.type === 'prop' || currentRef.type === 'product'
                        ? buildObjectPicturePrompt(currentRef, { look: referenceStylePrompt(currentRef.type) })
                        : composeReferencePrompt(currentRef, { includeCamera: useCameraPrompt });
                const { image, angleUrls } = await generateReferenceImageWithAngles(
                    currentRef,
                    imagePrompt,
                    referenceAspectRatio,
                    currentRef.imageUrl || undefined,
                    effectiveModel,
                );
                const finalImage = await finalizeReferenceImage(currentRef, image, angleUrls);
                const effectiveModelLabel = referenceModelName(effectiveModel);
                setReferences(prev => prev.map(r => r.id === ref.id ? { ...r, ...applyReferenceVersion(r, finalImage.imageUrl, finalImage.multiAngleUrls, effectiveModelLabel, undefined, finalImage.extraVersions), isGenerating: false } : r));
                if (usedFallbackModel) {
                    fallbackCount += 1;
                }
                generatedCount += 1;
            },
            onError: (ref, e) => {
                console.error(e);
                setReferences(prev => prev.map(r => r.id === ref.id ? { ...r, isGenerating: false } : r));
                const msg = e instanceof Error ? e.message : String(e);
                blockedError = blockedError || msg;
                if (msg.includes('403') || msg.includes('PERMISSION_DENIED')) {
                    handleError(e);
                    return 'stop';
                }
            },
        });
        setIsLoading(false);
        return { generatedCount, fallbackCount, error: generatedCount === 0 ? blockedError || 'No concept images were generated.' : undefined };
    };

    const handleGenerateAllConcepts = async () => generateAllConceptsInternal();

    const runGenerateProjectConcepts = useCallback(async (payload?: { limit?: number; isCancelled?: () => boolean }) => {
        const scriptText = (storyBible.script || '').trim();
        if (!scriptText) {
            throw new Error('Write or generate a script first.');
        }

        setActivePhase('concept');

        let sourceReferences = references;
        if (sourceReferences.length === 0) {
            setIsLoading('Creating concept references from the script...');
            sourceReferences = await runScriptBreakdown(scriptText, {
                syncSceneWall: canUseSceneWall && sceneWallEnabled,
                sceneWallSourceName: sceneWallState?.scriptSourceName || 'Script Analysis',
            });
        }

        const limit = typeof payload?.limit === 'number' && payload.limit > 0
            ? Math.max(1, Math.floor(payload.limit))
            : null;
        const scopedReferences = limit ? sourceReferences.slice(0, limit) : sourceReferences;
        const result = await generateAllConceptsInternal(scopedReferences, { allowModelFallback: true, isCancelled: payload?.isCancelled });
        if (result.alreadyComplete) {
            const reusedCount = result.reusedCount || scopedReferences.length;
            return {
                detail: `Concept phase already has ${reusedCount} reference image${reusedCount === 1 ? '' : 's'}.`,
                generatedCount: reusedCount,
            };
        }
        if (!result.generatedCount && !payload?.isCancelled?.()) {
            throw new Error(result.error || 'No concept images were generated.');
        }
        const fallbackCount = result.fallbackCount || 0;
        const fallbackDetail = fallbackCount > 0
            ? ` Used ${REFERENCE_MODEL_LABELS[getAgentConceptFallbackModel()]} as a fallback for ${fallbackCount} reference${fallbackCount === 1 ? '' : 's'} because ${referenceModelLabel} requires a base image first.`
            : '';
        return {
            detail: `Concept phase generated ${result.generatedCount} reference image${result.generatedCount === 1 ? '' : 's'}.${fallbackDetail}`,
            generatedCount: result.generatedCount,
        };
    }, [
        canUseSceneWall,
        generateAllConceptsInternal,
        getAgentConceptFallbackModel,
        referenceModelLabel,
        references,
        runScriptBreakdown,
        sceneWallEnabled,
        sceneWallState?.scriptSourceName,
        storyBible.script,
    ]);

    const handleGenerateAllPrompts = async () => {
        setIsLoading("Writing prompts for all assets...");
        const startedIn = projectSerial();
        for (const ref of references) {
            if (projectSerial() !== startedIn) break;
            if (!ref.prompt || ref.prompt === ref.description) {
                try {
                    const { prompt, tags } = await generateReferenceDetails(
                        ref.type,
                        ref.name,
                        ref.description,
                        storyBible.script,
                        imagePromptBrief(referenceImageModel)
                    );
                    setReferences(prev => prev.map(r => r.id === ref.id ? { ...r, prompt, tags } : r));
                } catch (e) { console.error(e); }
            }
        }
        setIsLoading(false);
    };

    const { updateCharacterOutfit, updateCharacterReference, updateReferenceItem, AGE_PRESETS, addAgeVariant, removeAgeVariant, generateAgeVariant, generateAllAgeVariants, ensureReferencePrompt, updateReferenceFields, regenerateReferenceImage, buildEnvironment3d, handleBuildEnvironment3d, askAgentToBuildEnvironment, handleGenerateEnvironmentWorld, normalizeCoverageZoneLabel, toggleEnvironmentCoverageZone, addCustomEnvironmentCoverageZone, generateAndStoreReferenceAngles, handleGenerateReferenceAngles, handleGenerateAllReferenceAngles, fileToDataUrl, appendOutfitReferenceFiles, removeOutfitReference, upsertOutfitGarmentPiece, appendGarmentPieceReferenceFiles, removeGarmentPieceReference, setGarmentPieceSelectedReference, buildOutfitRenderPrompt, outfitImageModel, setOutfitImageModel, resolveOutfitModel, angleImageModel, setAngleImageModel, resolveAngleModel, angleSameLabel, environment3dEngine, setEnvironment3dEngine, sameAsImageModelLabel, renderQwenImage21, renderAddedImageModel, renderMachgenImage, generateWithLocalImageModel, editAngleImages, generateMarketingImage, handleGenerateOutfitGarmentPiece, generateOutfitImage, handleGenerateCharacterProfile, handleGenerateCharacterSwimsuitBase, handleGenerateCharacterOutfits, handleRegenerateOutfitImage, sheetImageModel, setSheetImageModel, clayImageModel, setClayImageModel, renderCharacterSheet, handleGenerateCharacterSheet, runCreatureStep, handleCreatureStep, handleGenerateCharacterAngles, handleMakeSheetPicture, handleGenerateOutfitAngles, handleGenerateSceneWallOutfits, handleGenerateAllCharacterAngles, charactersMissingBase, charactersMissingOutfits, missingAgeCount, handleGenerateAllCharacterBases, handleGenerateAllCharacterOutfits, handleGenerateAllCharacterAges } = useConceptPhase({ projectPath, setReferences, references, setError, referenceStylePrompt, generateReferenceImage, referenceAspectRatio, referenceModelLabel, handleError, apiKeyReady, storyBible, imagePromptBrief, referenceImageModel, setShotPrompts, isMultiAngleModel, generateReferenceImageWithAngles, finalizeReferenceImage, applyReferenceVersion, setMediaItems, environmentWorldModel, stylePrompt, pushUiStatus, onAskAssistant, onOpenSettings, customCoverageZoneDrafts, setCustomCoverageZoneDrafts, applyCinemascopeCropToImages, setIsLoading, seedreamSize, imageSize, shotPrompts, marketingImageModel, editMultiAngleImages, styleReferences, extractCharacterWardrobeMomentsFromScript, onBuildSceneWallFromContext, generateAllConceptsInternal });
    // --- Storyboard Phase Logic ---
    const handleGenerateExtraShot = async () => {
        if (!storyBible.script) {
            setError("No script available for context.");
            return;
        }
        const idea = extraShotIdea.trim();
        if (!idea) {
            setError("Add a short idea or shot type first.");
            return;
        }
        if (isGeneratingExtraShot) return;

        const orderedShots = screenOrder(shotPrompts);
        const afterShot = orderedShots.find(s => s.shot === extraShotInsertAfter);
        const beforeShot = orderedShots.find(s => s.shot === extraShotInsertAfter + 1);
        const inferredSceneNumber = Number.isFinite(afterShot?.sceneNumber)
            ? Number(afterShot?.sceneNumber)
            : (Number.isFinite(selectedSceneNumber) ? Number(selectedSceneNumber) : undefined);
        const inferredSceneShotNumber = Number.isFinite(afterShot?.sceneShotNumber)
            ? Number(afterShot?.sceneShotNumber) + 1
            : undefined;

        setIsGeneratingExtraShot(true);
        setIsLoading("Generating extra shot...");
        try {
            const result = await generateExtraShotPrompt({
                script: storyBible.script,
                productionGuidelines: storyBible.productionGuidelines,
                stylePrompt: styleForWriters(stylePrompt),
                aspectRatio: referenceAspectRatio,
                idea,
                afterShot: afterShot ? { shot: afterShot.shot, description: afterShot.description, prompt: afterShot.prompt } : undefined,
                beforeShot: beforeShot ? { shot: beforeShot.shot, description: beforeShot.description, prompt: beforeShot.prompt } : undefined,
            });

            const newShot: ShotPrompt = {
                shot: 0,
                sceneNumber: inferredSceneNumber,
                sceneShotNumber: inferredSceneShotNumber,
                shotLabel: Number.isFinite(inferredSceneNumber) && Number.isFinite(inferredSceneShotNumber)
                    ? `${Number(inferredSceneNumber)}.${Number(inferredSceneShotNumber)}`
                    : undefined,
                description: result.shot.description,
                prompt: result.shot.prompt,
                characters: result.shot.characters || [],
                environment: result.shot.environment ?? null,
                products: result.shot.products || [],
                cameraPresetId,
                lensPresetId,
                cameraYaw: 0,
                cameraPitch: 0,
                angleKeepEverything: true,
                isAngleGenerating: false,
                cameraMovementPreset: 'none',
                contextReferences: [],
                motionPrompt: '',
                motionPromptIsGenerating: false,
                motionReferenceUrl: undefined,
                motionControlMode: 'std',
                motionControlOrientation: 'image',
                motionControlKeepSound: false,
                openPoseSourceUrl: undefined,
                openPoseReferenceUrl: undefined,
                openPoseIsGenerating: false,
                voiceoverText: '',
                voiceCharacterId: undefined,
                voiceChangerEnabled: true,
                voiceoverUrl: undefined,
                voiceoverIsGenerating: false,
            };
            const alignedShot = alignShotToConcept(newShot, references);
            const finalShot = {
                ...alignedShot,
                contextReferences: buildContextReferencesFromConcept(alignedShot, references),
            };

            const insertIndex = afterShot
                ? orderedShots.findIndex(s => s.shot === afterShot.shot)
                : orderedShots.length - 1;
            const updatedShots = [...orderedShots];
            if (updatedShots.length === 0) {
                updatedShots.push(finalShot);
            } else if (insertIndex >= 0) {
                updatedShots.splice(insertIndex + 1, 0, finalShot);
            } else {
                updatedShots.push(finalShot);
            }
            const renumbered = updatedShots.map((shot, index) => ({ ...shot, shot: index + 1 }));
            const sceneCounters = new Map<number, number>();
            const renumberedWithSceneLabels = renumbered.map((shot) => {
                if (!Number.isFinite(shot.sceneNumber)) return { ...shot, shotLabel: undefined };
                const sceneNumber = Number(shot.sceneNumber);
                const nextSceneShot = (sceneCounters.get(sceneNumber) || 0) + 1;
                sceneCounters.set(sceneNumber, nextSceneShot);
                return {
                    ...shot,
                    sceneShotNumber: nextSceneShot,
                    shotLabel: `${sceneNumber}.${nextSceneShot}`,
                };
            });

            setShotPrompts(renumberedWithSceneLabels);
            setActiveInpaintShotId(null);
            setExtraShotIdea('');
            if (result.references?.length) {
                setExtraShotSuggestions(result.references);
            } else {
                setExtraShotSuggestions([]);
            }

            const insertedShotNumber = insertIndex >= 0 ? insertIndex + 2 : renumberedWithSceneLabels.length;
            setExtraShotInsertAfter(Math.min(insertedShotNumber, renumberedWithSceneLabels.length));
        } catch (e) {
            handleError(e);
        } finally {
            setIsGeneratingExtraShot(false);
            setIsLoading(false);
        }
    };

    const handleGenerateStoryboard = async () => {
        const scopedForFeature = directorSceneSelectionEnabled && directorSceneScope.isScoped;
        if (directorSceneSelectionEnabled && directorSceneScope.parseError) {
            setError(directorSceneScope.parseError);
            return;
        }
        const scriptForStoryboard = scopedForFeature
            ? directorSceneScope.scopedScript
            : (storyBible.script || '').trim();
        if (!scriptForStoryboard) {
            setError('Please write or generate a script first.');
            return;
        }

        const replaced = scopedForFeature
            ? shotPrompts.filter((shot) => directorSceneScope.selectedSceneNumbers.includes(shot.sceneNumber ?? 1))
            : shotPrompts;
        if (replaced.length > 0) {
            const question = scopedForFeature
                ? `Replace the ${replaced.length} shot${replaced.length === 1 ? '' : 's'} of ${directorSceneScope.summary}? Their frames, videos and text are dropped from the list. A copy of the old list is kept in the project folder.`
                : 'Regenerate the whole shot list? Existing shots, frames and videos will be dropped from the list. A copy of the old list is kept in the project folder. Select a scene in the strip first to redo only that scene.';
            // A second click while the question is open must not queue a second regeneration.
            if (getPendingConfirmations().some((pending) => pending.message === question)) return;
            if (!(await confirmAction(question, { confirmLabel: 'Replace shot list', danger: true }))) return;
            try {
                await keepReplacedCopy(projectPath, 'shot-list', shotPrompts);
            } catch (error) {
                setError(`The old shot list could not be copied, so nothing was replaced: ${error instanceof Error ? error.message : String(error)}`);
                return;
            }
        }
        const shotListRun = ++shotListRunRef.current;
        setIsLoading(scopedForFeature
            ? `Generating Context-Aware Shot List for ${directorSceneScope.summary}...`
            : 'Generating Context-Aware Shot List...');
        try {
            const prompts = await generateShotImagePrompts(
                scriptForStoryboard,
                storyBible.productionGuidelines,
                styleForWriters(stylePrompt),
                referenceAspectRatio
            );
            if (shotListRunRef.current !== shotListRun) return;
            const normalized = prompts.map((p, index) => ({
                ...p,
                shot: Number.isFinite(p.shot) ? p.shot : index + 1,
            }));
            let aiMatches: Map<number, { characterIds: string[]; environmentId: string | null; productIds: string[]; propIds: string[] }> | null = null;
            if (apiKeyReady && references.length > 0) {
                try {
                    const aiResult = await matchConceptReferencesForShots({
                        shots: normalized.map((shot) => ({
                            shot: shot.shot,
                            description: shot.description || '',
                            prompt: shot.prompt || '',
                        })),
                        // A voice-only character has no base reference image to attach as
                        // context, so never offer it to the AI matcher as a candidate.
                        references: references.filter((ref) => !ref.voiceOnly),
                    });
                    aiMatches = new Map(aiResult.shots.map(entry => [entry.shot, entry]));
                } catch (e) {
                    console.warn('AI concept matching failed, falling back to local matching.', e);
                }
            }
            const refById = new Map(references.map(ref => [ref.id, ref]));
            const uniqueNames = (ids: string[]) => {
                const names = ids
                    .map(id => refById.get(id)?.name || '')
                    .map(name => name.trim())
                    .filter(Boolean);
                return Array.from(new Set(names));
            };
            const used = new Set<number>();
            const hasDuplicates = normalized.some((p) => {
                if (used.has(p.shot)) return true;
                used.add(p.shot);
                return false;
            });
            const finalized = hasDuplicates
                ? normalized.map((p, index) => ({ ...p, shot: index + 1 }))
                : normalized;
            const nextShotPrompts: ShotPrompt[] = finalized.map((p): ShotPrompt => {
                const mappedFromModel = mapDirectorScopedSceneNumber(
                    Number.isFinite(p.sceneNumber) ? Number(p.sceneNumber) : undefined,
                );
                const mappedSceneNumber = Number.isFinite(mappedFromModel)
                    ? mappedFromModel
                    : (scopedForFeature ? directorSceneScope.selectedSceneNumbers[0] : undefined);
                const mappedSceneShotNumber = Number.isFinite(p.sceneShotNumber)
                    ? Number(p.sceneShotNumber)
                    : undefined;
                const normalizedShot = {
                    ...p,
                    sceneNumber: mappedSceneNumber,
                    sceneShotNumber: mappedSceneShotNumber,
                    characters: p.characters || [],
                    environment: p.environment ?? null,
                    products: p.products || [],
                    description: p.description || p.prompt || '',
                };
                const inferredSceneMeta = sceneWallShotSceneMap.get(normalizedShot.shot);
                const aiMatch = aiMatches?.get(normalizedShot.shot);
                const aiCharacters = aiMatch ? uniqueNames(aiMatch.characterIds || []) : [];
                const aiProducts = aiMatch ? uniqueNames([...(aiMatch.productIds || []), ...(aiMatch.propIds || [])]) : [];
                const aiEnvironment = aiMatch?.environmentId ? (refById.get(aiMatch.environmentId)?.name?.trim() || null) : null;
                const alignedShot = alignShotToConcept(normalizedShot, references);
                const resolvedCharacters = aiMatch ? aiCharacters : alignedShot.characters;
                const resolvedProducts = aiMatch ? aiProducts : alignedShot.products;
                const resolvedEnvironment = aiMatch ? aiEnvironment : alignedShot.environment;
                return {
                    ...normalizedShot,
                    sceneNumber: Number.isFinite(normalizedShot.sceneNumber)
                        ? Number(normalizedShot.sceneNumber)
                        : inferredSceneMeta?.sceneNumber,
                    sceneShotNumber: Number.isFinite(normalizedShot.sceneShotNumber)
                        ? Number(normalizedShot.sceneShotNumber)
                        : inferredSceneMeta?.sceneShotNumber,
                    shotLabel: normalizedShot.shotLabel || (
                        Number.isFinite(normalizedShot.sceneNumber) && Number.isFinite(normalizedShot.sceneShotNumber)
                            ? `${Number(normalizedShot.sceneNumber)}.${Number(normalizedShot.sceneShotNumber)}`
                            : inferredSceneMeta
                                ? `${inferredSceneMeta.sceneNumber}.${inferredSceneMeta.sceneShotNumber}`
                                : undefined
                    ),
                    characters: resolvedCharacters,
                    environment: resolvedEnvironment,
                    products: resolvedProducts,
                    cameraPresetId,
                    lensPresetId,
                    cameraYaw: 0,
                    cameraPitch: 0,
                    angleKeepEverything: true,
                    isAngleGenerating: false,
                    cameraMovementPreset: 'none',
                    // Initialize empty contextReferences (manual list starts empty)
                    // Auto-matches are handled via characters/products/environment fields
                    contextReferences: [],
                    motionPrompt: '',
                    motionPromptIsGenerating: false,
                    motionReferenceUrl: undefined,
                    motionControlMode: 'std' as const,
                    motionControlOrientation: 'image' as const,
                    motionControlKeepSound: false,
                    openPoseSourceUrl: undefined,
                    openPoseReferenceUrl: undefined,
                    openPoseIsGenerating: false,
                    voiceoverText: p.voiceoverText || '',
                    voiceCharacterId: undefined,
                    voiceChangerEnabled: true,
                    voiceoverUrl: undefined,
                    voiceoverIsGenerating: false,
                };
            });
            // The run takes a while and the person works on: merge into the list as it is now, not as it was at the click (F-0061).
            setShotPrompts(scopedForFeature ? (latest) => mergeShotsIntoScenes(latest, nextShotPrompts, directorSceneScope.selectedSceneNumbers) : nextShotPrompts);
            if (canUseSceneWall && sceneWallEnabled && onChangeSceneWallState) {
                const nextSceneWall = buildSceneWallFromProjectContext({
                    scriptText: storyBible.script || '',
                    shotPrompts: nextShotPrompts,
                    references,
                    existing: sceneWallState || null,
                    enabled: true,
                    vfxPrefix: sceneWallState?.vfxPrefix,
                    autoLinkStoryboard: sceneWallState?.autoLinkStoryboard,
                    autoLinkConcept: sceneWallState?.autoLinkConcept,
                    autoSyncFromScriptContext: sceneWallState?.autoSyncFromScriptContext,
                    scriptSourceName: sceneWallState?.scriptSourceName || 'Storyboard Generation',
                });
                onChangeSceneWallState(nextSceneWall);
            }
            if (storyboardSceneFilteringAvailable) {
                setStoryboardSceneView('selected');
            }
            setIsLoading(false);
        } catch (e) { handleError(e); }
    };

    const handleSyncContextWithConcept = () => {
        setShotPrompts(prev => prev.map((shot) => {
            const alignedShot = alignShotToConcept(shot, references);
            return {
                ...shot,
                characters: alignedShot.characters,
                environment: alignedShot.environment,
                products: alignedShot.products,
                contextReferences: buildContextReferencesFromConcept(alignedShot, references),
            };
        }));
        setError('Context references synced with Concept.');
        window.setTimeout(() => setError(''), 2500);
    };

    const handleSyncContextWithConceptAI = async () => {
        if (!apiKeyReady) {
            setError('Add API keys in Settings to use AI matching.');
            return;
        }
        if (references.length === 0 || shotPrompts.length === 0) {
            setError('Add concept references and storyboard shots first.');
            return;
        }
        setIsLoading('AI matching concept references...');
        try {
            const response = await matchConceptReferencesForShots({
                shots: shotPrompts.map((shot) => ({
                    shot: shot.shot,
                    description: shot.description || '',
                    prompt: shot.prompt || '',
                })),
                references: references.filter((ref) => !ref.voiceOnly),
            });
            const refById = new Map(references.map(ref => [ref.id, ref]));
            const matchesByShot = new Map(response.shots.map(entry => [entry.shot, entry]));

            setShotPrompts(prev => prev.map((shot) => {
                const match = matchesByShot.get(shot.shot);
                if (!match) return shot;
                const uniqueNames = (ids: string[]) => {
                    const names = ids
                        .map(id => refById.get(id)?.name || '')
                        .map(name => name.trim())
                        .filter(Boolean);
                    return Array.from(new Set(names));
                };
                const matchedCharacters = uniqueNames(match.characterIds || []);
                const matchedProducts = uniqueNames([...(match.productIds || []), ...(match.propIds || [])]);
                const characters = matchedCharacters.length > 0 ? matchedCharacters : shot.characters;
                const products = matchedProducts.length > 0 ? matchedProducts : (shot.products || []);
                const environment = match.environmentId ? (refById.get(match.environmentId)?.name?.trim() || shot.environment || null) : shot.environment;
                const alignedShot = {
                    ...shot,
                    characters,
                    products,
                    environment,
                };
                return {
                    ...shot,
                    characters,
                    products,
                    environment,
                    contextReferences: buildContextReferencesFromConcept(alignedShot, references),
                };
            }));
            setError('AI context sync complete.');
            window.setTimeout(() => setError(''), 2500);
        } catch (e) {
            const msg = e instanceof Error ? e.message : 'AI context matching failed.';
            setError(msg);
        } finally {
            setIsLoading(false);
        }
    };

    const handleAddConceptReferenceToShot = (
        shotNumber: number,
        referenceId: string,
        mode: 'auto' | 'world' = 'auto',
    ) => {
        const reference = references.find(ref => ref.id === referenceId);
        if (!reference) return;
        setShotPrompts(prev => prev.map(shot => (
            shot.shot === shotNumber
                ? appendConceptReferenceToShotContext(shot, reference, mode)
                : shot
        )));
        pushUiStatus(`Added ${reference.name || 'reference'} to Shot ${formatShotLabel({ shot: shotNumber } as ShotPrompt)} context.`);
    };

    const handleGenerateOpenPose = async (shotNumber: number) => {
        const shot = shotPrompts.find(s => s.shot === shotNumber);
        if (!shot?.openPoseSourceUrl) {
            setError('Upload a pose source image first.');
            return;
        }
        setShotPrompts(prev => prev.map(s => s.shot === shotNumber ? { ...s, openPoseIsGenerating: true } : s));
        try {
            const source = await getBase64FromUrl(shot.openPoseSourceUrl);
            const pose = await generateOpenPose(source);
            setShotPrompts(prev => prev.map(s => s.shot === shotNumber ? {
                ...s,
                openPoseReferenceUrl: pose.url,
                openPoseIsGenerating: false
            } : s));
        } catch (e) {
            setShotPrompts(prev => prev.map(s => s.shot === shotNumber ? { ...s, openPoseIsGenerating: false } : s));
            handleError(e);
        }
    };

    const mergeShotContextReferences = useCallback((existing: ShotPrompt['contextReferences'], additions: ShotPrompt['contextReferences']) => {
        const next = [...(existing || [])];
        const seen = new Set(
            next.map((ref) => `${(ref.imageUrl || '').trim()}|${(ref.name || '').trim().toLowerCase()}`),
        );

        (additions || []).forEach((ref, index) => {
            const key = `${(ref.imageUrl || '').trim()}|${(ref.name || '').trim().toLowerCase()}`;
            if (seen.has(key)) return;
            seen.add(key);
            next.push({
                ...ref,
                id: ref.id || `ctx-${Date.now()}-${index}`,
            });
        });

        return next;
    }, []);

    const upsertGeminiContextNote = useCallback((notes: string[] | undefined, note: string) => {
        const cleaned = (notes || []).filter((entry) => !entry.startsWith('Gemini Context'));
        return [note, ...cleaned].slice(0, 6);
    }, []);

    const upsertGeminiFilmingContextNote = useCallback((notes: string[] | undefined, note: string) => {
        const cleaned = (notes || []).filter((entry) => !entry.startsWith('Gemini Filming Context'));
        return [note, ...cleaned].slice(0, 6);
    }, []);

    const upsertGeminiContinuityReviewNote = useCallback((notes: string[] | undefined, note: string) => {
        const cleaned = (notes || []).filter((entry) => !entry.startsWith('Gemini Continuity Review'));
        return [note, ...cleaned].slice(0, 7);
    }, []);

    const upsertContinuityAutoRefineNote = useCallback((notes: string[] | undefined, note: string) => {
        const cleaned = (notes || []).filter((entry) => !entry.startsWith('Continuity Auto-Refine'));
        return [note, ...cleaned].slice(0, 7);
    }, []);

    const upsertFilmingContinuityAutoRefineNote = useCallback((notes: string[] | undefined, note: string) => {
        const cleaned = (notes || []).filter((entry) => !entry.startsWith('Filming Continuity Auto-Refine'));
        return [note, ...cleaned].slice(0, 7);
    }, []);

    const applyGeminiContinuityReviewToShots = useCallback((
        shots: ShotPrompt[],
        reviews: Array<{ shot: number; review: ShotContinuityReview }>,
        targetShots?: number[],
    ) => {
        const reviewMap = new Map(reviews.map((entry) => [entry.shot, entry.review]));
        const targetSet = targetShots?.length ? new Set(targetShots) : null;

        return shots.map((entry) => {
            if (targetSet && !targetSet.has(entry.shot)) {
                return entry;
            }

            const review = reviewMap.get(entry.shot);
            const cleanedNotes = (entry.analysisNotes || []).filter((item) => !item.startsWith('Gemini Continuity Review'));

            if (!review) {
                return {
                    ...entry,
                    continuityReview: undefined,
                    analysisNotes: cleanedNotes,
                };
            }

            return {
                ...entry,
                continuityReview: review,
                analysisNotes: upsertGeminiContinuityReviewNote(
                    cleanedNotes,
                    `Gemini Continuity Review (${review.model || 'gemini'}): ${review.summary}`,
                ),
            };
        });
    }, [upsertGeminiContinuityReviewNote]);

    const handleSuggestGeminiContextForShot = useCallback(async (shotNumber: number) => {
        const shot = shotPrompts.find((entry) => entry.shot === shotNumber);
        if (!shot) {
            throw new Error(`Shot ${shotNumber} was not found.`);
        }

        if (!isGeminiEmbedding2Configured()) {
            throw new Error('Add a Gemini API key in Settings to enable Gemini Context Memory.');
        }

        const previousShot = previousInScreenOrder(shotPrompts, shotNumber);

        setGeminiContextShotId(shotNumber);
        try {
            const result = await suggestGeminiContextForShot({
                storyBible,
                references,
                shotPrompts,
                shot,
                previousShot,
            });

            if (!result.ok) {
                throw new Error(result.error || 'Gemini Context Memory failed.');
            }

            const mergedReferences = mergeShotContextReferences(shot.contextReferences, result.suggestions);
            const addedCount = Math.max(0, mergedReferences.length - (shot.contextReferences || []).length);
            const analysisNote = `Gemini Context (${result.model}): ${result.summary}`;

            setShotPrompts((prev) => prev.map((entry) => {
                if (entry.shot !== shotNumber) return entry;
                return {
                    ...entry,
                    contextReferences: mergeShotContextReferences(entry.contextReferences, result.suggestions),
                    analysisNotes: upsertGeminiContextNote(entry.analysisNotes, analysisNote),
                };
            }));

            return {
                addedCount,
                summary: result.summary,
                model: result.model,
                suggestions: result.suggestions,
            };
        } finally {
            setGeminiContextShotId(null);
        }
    }, [mergeShotContextReferences, references, setShotPrompts, shotPrompts, storyBible, upsertGeminiContextNote]);

    const canAutoResolveFilmingMotionReference = useCallback((shot: ShotPrompt) => {
        if (!useGeminiContextMemory || !isGeminiEmbedding2Configured()) return false;
        return shotsBeforeInScreenOrder(shotPrompts, shot.shot).some((entry) => Boolean(entry.motionReferenceUrl || entry.videoUrl));
    }, [shotPrompts, useGeminiContextMemory]);

    const handleSuggestGeminiFilmingContextForShot = useCallback(async (shotNumber: number) => {
        const shot = shotPrompts.find((entry) => entry.shot === shotNumber);
        if (!shot) {
            throw new Error(`Shot ${shotNumber} was not found.`);
        }

        if (!isGeminiEmbedding2Configured()) {
            throw new Error('Add a Gemini API key in Settings to enable Gemini Filming Context.');
        }

        const previousShot = previousShotMap.get(shotNumber) || null;
        setGeminiFilmingContextShotId(shotNumber);
        try {
            const result = await suggestGeminiFilmingContextForShot({
                storyBible,
                references,
                shotPrompts,
                shot,
                previousShot,
            });

            if (!result.ok) {
                throw new Error(result.error || 'Gemini Filming Context failed.');
            }

            const mergedReferences = mergeShotContextReferences(shot.contextReferences, result.imageSuggestions);
            const addedCount = Math.max(0, mergedReferences.length - (shot.contextReferences || []).length);
            const analysisNote = `Gemini Filming Context (${result.model}): ${result.summary}`;

            setShotPrompts((prev) => prev.map((entry) => {
                if (entry.shot !== shotNumber) return entry;
                return {
                    ...entry,
                    contextReferences: mergeShotContextReferences(entry.contextReferences, result.imageSuggestions),
                    analysisNotes: upsertGeminiFilmingContextNote(entry.analysisNotes, analysisNote),
                };
            }));

            return {
                ...result,
                addedCount,
            };
        } finally {
            setGeminiFilmingContextShotId(null);
        }
    }, [mergeShotContextReferences, previousShotMap, references, setShotPrompts, shotPrompts, storyBible, upsertGeminiFilmingContextNote]);

    /**
     * Visual continuity review of one frame (the shot's own or a candidate): Gemini looks at it next to
     * the frames before and after it ON SCREEN and the cast / outfit / location references.
     */
    /**
     * Rank a shot's references with the chosen text model (APP-502 phase 2). A large library is narrowed by Gemini embeddings first
     * when a Gemini key is set and Gemini is not over its limit. If the model cannot answer, the references are matched by name and a note says so.
     */
    const rankFilmingReferencesWithModel = async (
        shot: ShotPrompt,
        previousShot: ShotPrompt | null,
        choice: { provider: TextProviderId; model: string },
    ): Promise<NonNullable<ShotPrompt['contextReferences']>> => {
        const aligned = alignShotToConcept(shot, references);
        const transport: VisionTransport = async (url, init) => {
            const response = await fetch(url, init);
            return { status: response.status, text: () => response.text() };
        };
        const outcome = await rankReferences(
            references.map((ref) => ({ id: ref.id, name: ref.name, type: ref.type, description: ref.description, imageUrl: ref.imageUrl, approval: ref.approval, priority: ref.priority })),
            { description: shot.description, prompt: shot.prompt, characters: aligned.characters || [], environment: aligned.environment, products: aligned.products || [] },
            {
                askModel: (prompt) => askRankingModel(choice.provider, choice.model, readTextProviderKey(choice.provider), prompt, { transport }),
                retrieveCandidates: isGeminiEmbedding2Configured() && !geminiQuotaActive()
                    ? async (_rankShot, candidateRefs) => {
                        const ids = new Set(candidateRefs.map((entry) => entry.id));
                        const result = await suggestGeminiContextForShot({ storyBible, references: references.filter((ref) => ids.has(ref.id)), shotPrompts, shot, previousShot });
                        if (!result.ok) throw new Error(result.error || 'Gemini context search failed.');
                        return result.suggestions.filter((entry) => entry.sourceKind === 'reference').map((entry) => entry.id);
                    }
                    : undefined,
            },
            readRankingConfig(),
        );
        if (outcome.source === 'local-fallback') {
            notify(`Shot ${shot.shot}: the ranking model did not answer (${outcome.fallbackReason || 'no reason given'}), so references were matched by name.`, { tone: 'info' });
        }
        const byId = new Map(references.map((ref) => [ref.id, ref]));
        return outcome.ranked.map((entry) => ({
            id: entry.id,
            name: entry.name,
            purpose: entry.reasons.length ? entry.reasons.join('; ') : `Ranked ${entry.score} of 100 for this shot`,
            imageUrl: byId.get(entry.id)?.imageUrl || undefined,
            sourceKind: 'reference' as const,
            similarityScore: entry.score / 100,
            generatedBy: outcome.source === 'model' ? `${choice.provider}:${choice.model}` : 'name match',
        }));
    };

    /** The key for one vision provider, from the same storage the Settings key cards write to. */
    const readTextProviderKey = (provider: TextProviderId): string => {
        try { return localStorage.getItem(textProviderKeyStorage(provider)) || ''; } catch { return ''; }
    };
    const readVisionProviderKey = (provider: VisionProviderId): string => readTextProviderKey(provider);
    const visionHistoryStorage = {
        read: () => { try { return localStorage.getItem('vision-review-history'); } catch { return null; } },
        write: (value: string) => { try { localStorage.setItem('vision-review-history', value); } catch { /* storage full: the review still runs, it is just not reused */ } },
    };

    /** Judge a saved clip by its own frames with the chosen vision model (APP-502). Null when it does not apply, so the still-picture review runs instead. */
    const tryClipFrameReview = async (
        shot: ShotPrompt,
        references: Array<{ base64: string; mimeType: string; label: string; role: ContinuityImageRole }>,
        shotLabel: string,
    ): Promise<ShotContinuityReview | null> => {
        const effective = resolveVisionReview(visionReviewSelection, visionReviewDefault);
        if (effective.mode !== 'vision') return null;
        const analysis = window.electron?.analysisTools;
        // A clip not yet saved in the project folder has no file to read frames from.
        const relative = projectPath ? relativeClipPath(projectPath, shot.videoUrl, shot.shot) : null;
        if (!projectPath || !relative || !analysis?.extractFrames) return null;
        const root = String(projectPath).replace(/[\\/]+$/, '');
        const transport: VisionTransport = async (url, init) => {
            const response = await fetch(url, init);
            return { status: response.status, text: () => response.text() };
        };
        try {
            const outcome = await reviewFilmedClip({
                filePath: `${root}/${relative}`,
                // The app does not store the real clip length; six seconds is safe for every filming model and frames past the end are skipped.
                durationSec: 6,
                shotDescription: shot.description || shot.prompt || shotLabel,
                references: references
                    .filter((entry) => entry.role !== 'current')
                    .map((entry) => ({ name: entry.label, mimeType: entry.mimeType as VisionReference['mimeType'], base64: entry.base64 })),
                provider: effective.provider,
                model: effective.model,
            }, {
                extractFrames: analysis.extractFrames,
                transport,
                readKey: readVisionProviderKey,
                history: createVisionReviewHistory(visionHistoryStorage),
            });
            return toShotContinuityReview(outcome.verdict, { model: `${effective.provider}:${effective.model} (clip frames${outcome.cached ? ', reused' : ''})` });
        } catch (error) {
            console.warn(`Clip frame review did not run for shot ${shot.shot}; the still picture is reviewed instead.`, error);
            return null;
        }
    };

    const reviewShotFrameVisually = async (shotNumber: number, options?: { candidateUrl?: string; shots?: ShotPrompt[]; clipFrames?: boolean; usage?: UsageTag }): Promise<ShotContinuityReview> => {
        const list = options?.shots || shotPrompts;
        const shot = list.find((entry) => entry.shot === shotNumber);
        const frameUrl = options?.candidateUrl || shot?.imageUrl;
        if (!shot || !frameUrl) throw new Error(`Shot ${shotNumber} has no frame to review.`);
        const label = (entry: ShotPrompt) => entry.shotLabel || (Number.isFinite(entry.sceneNumber) ? `${entry.sceneNumber}.${entry.sceneShotNumber ?? entry.shot}` : String(entry.shot));
        const hasFrame = (entry: ShotPrompt) => Boolean(entry.imageUrl) && entry.shot !== shotNumber;
        const previous = previousInScreenOrder(list, shotNumber, { where: hasFrame });
        const next = nextInScreenOrder(list, shotNumber, { where: hasFrame, sameScene: true });
        const aligned = alignShotToConcept(shot, references);
        const sources: Array<{ role: ContinuityImageRole; url: string; label: string }> = [{ role: 'current', url: frameUrl, label: `current frame — shot ${label(shot)}` }];
        if (previous?.imageUrl) sources.push({ role: 'previous', url: previous.imageUrl, label: `previous shot on screen — ${label(previous)}` });
        if (next?.imageUrl) sources.push({ role: 'next', url: next.imageUrl, label: `next shot on screen — ${label(next)}` });
        const establishing = establishingShotOf(list, shotNumber, hasFrame);
        if (establishing?.imageUrl && establishing.shot !== previous?.shot && establishing.shot !== next?.shot) {
            sources.push({ role: 'establishing', url: establishing.imageUrl, label: `establishing wide shot of this scene — ${label(establishing)}: the geography every shot must match` });
        }
        resolveShotReferenceImages(shot, aligned, shot.outfitSelections).slice(0, 6).forEach((item) => {
            sources.push({ role: item.kind === 'environment' ? 'location' : item.kind, url: item.url, label: `${item.kind} reference — ${item.label}` });
        });
        const loaded = (await Promise.all(sources.map(async (source) => {
            try {
                const image = await getBase64FromUrl(source.url);
                return { ...source, base64: image.base64, mimeType: image.mimeType };
            } catch {
                return null;
            }
        }))).filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));
        if (!loaded.some((entry) => entry.role === 'current')) throw new Error('Could not load the frame for review.');
        if (options?.clipFrames) {
            const clipReview = await tryClipFrameReview(shot, loaded, label(shot));
            if (clipReview) return clipReview;
        }
        const scene = splitScriptIntoSceneBlocks(storyBible.script || '').find((block) => block.sceneNumber === shot.sceneNumber);
        const prompt = buildVisualContinuityPrompt({
            shot: {
                label: label(shot),
                description: shot.description,
                prompt: shot.prompt,
                shotType: shot.shotTypePresetId,
                cameraAngle: shot.cameraAngle,
                cameraYaw: shot.cameraYaw,
                characters: aligned.characters || [],
                environment: aligned.environment,
                props: aligned.products,
                wardrobe: getOutfitLabelsForShot(shot),
                ...cameraNoteForShot(shot),
            },
            previous: previous ? { label: label(previous), description: previous.description, sameScene: previous.sceneNumber === shot.sceneNumber, shotType: previous.shotTypePresetId, characters: previous.characters, ...cameraNoteForShot(previous) } : null,
            next: next ? { label: label(next), description: next.description, sameScene: true, ...cameraNoteForShot(next) } : null,
            sceneText: scene?.text,
            relationships: relationshipLinesForShot(aligned.characters || [], references),
            aspectRatio: referenceAspectRatio,
            images: loaded.map(({ role, label: imageLabel }) => ({ role, label: imageLabel })),
        });
        const { verdict, model } = await reviewShotVisualContinuity(prompt, loaded.map(({ base64, mimeType, label: imageLabel }) => ({ base64, mimeType, label: imageLabel })), options?.usage);
        return toShotContinuityReview(verdict, { comparedShot: previous?.shot, model: `${model} (visual)` });
    };

    /** One new view of a reference from a camera yaw (e.g. 180° = the reverse side of a room), stored with its angles. */
    const generateReferenceAngleForYaw = async (reference: ReferenceItem, yaw: number, note?: string) => {
        if (!reference.imageUrl) throw new Error(`${reference.name} has no base image yet.`);
        const baseImage = await getBase64FromUrl(reference.imageUrl);
        const reverse = Math.abs(yaw) >= 135;
        const prompt = [
            composeReferencePrompt(reference, { includeCamera: false }),
            formatCameraAngleHintFromAngles(yaw, 0),
            reverse
                ? 'reverse angle: the camera has turned around to show the opposite side of the same space — what was behind the camera in the reference'
                : 'the camera has moved around the same space to this new direction',
            note || '',
            reference.type === 'environment'
                ? environmentPeopleClause([reference.description, reference.prompt, note].filter(Boolean).join(' '))
                : 'same character, same outfit',
            'same exact identity, architecture, materials, colours and lighting as the reference',
            stylePrompt,
        ].filter(Boolean).join('. ');
        const images = await editAngleImages(prompt, baseImage, { numOutputs: 1 });
        const url = images[0]?.url;
        if (!url) throw new Error(`No ${yaw}° view came back for ${reference.name}.`);
        const meta: AngleMetadata = {
            id: `angle-${Date.now()}`, url, yaw, pitch: 0,
            label: reverse ? `Reverse (${yaw}°)` : `${yaw}°`,
            description: note?.trim() || undefined,
        };
        // A new view for (nearly) the same angle replaces the old one instead of piling up beside it.
        setReferences((prev) => prev.map((ref) => {
            if (ref.id !== reference.id) return ref;
            const replaced = (ref.multiAngleMeta || []).filter((angle) => typeof angle.yaw === 'number' && Math.abs(angle.pitch ?? 0) <= 25 && yawDistance(angle.yaw, yaw) <= 10);
            const replacedUrls = new Set(replaced.map((angle) => angle.url));
            return {
                ...ref,
                multiAngleUrls: [...(ref.multiAngleUrls || []).filter((entry) => !replacedUrls.has(entry)), url],
                multiAngleMeta: [...(ref.multiAngleMeta || []).filter((angle) => !replaced.includes(angle)), meta],
            };
        }));
        return url;
    };

    const handleRunGeminiContinuityReview = useCallback(async (
        targetShots?: number[],
        options?: { silent?: boolean; nextShots?: ShotPrompt[]; mode?: 'rendered' | 'storyboard' },
    ) => {
        // A chosen vision model can review without a Gemini key; the Gemini check still needs one (as the fallback).
        if (!isGeminiEmbedding2Configured() && resolveVisionReview(visionReviewSelection, visionReviewDefault).mode !== 'vision') {
            throw new Error('Add a Gemini API key in Settings to enable Gemini Continuity Review.');
        }

        const sourceShots = options?.nextShots || shotPrompts;
        const reviewableShots = sourceShots.filter((shot) =>
            (targetShots?.length ? targetShots.includes(shot.shot) : true) && Boolean(shot.videoUrl || shot.imageUrl || shot.startFrameUrl),
        );

        if (reviewableShots.length === 0) {
            return {
                reviewedCount: 0,
                summary: 'No rendered shots available for Gemini Continuity Review.',
                shotReviews: [],
                model: 'gemini-embedding-2',
            };
        }

        setGeminiContinuityReviewRunning(true);
        if (!options?.silent) {
            setIsLoading('Running Gemini Continuity Review...');
        }
        // A review of a whole film is a task of its own in the Activity panel, with its progress and a way to stop it (APP-112).
        let reviewStopped = false;
        const reviewTask = options?.silent ? null : startTask({
            label: 'Gemini Continuity Review',
            kind: 'analysis',
            provider: 'gemini',
            message: 'Starting...',
            progress: 0,
            cancel: () => { reviewStopped = true; },
            cancelLabel: 'Stop review',
            cancelMessage: 'Stopped',
        });

        try {
            // Visual review (looks at the frames); the embedding similarity review is only the fallback.
            let result: Awaited<ReturnType<typeof reviewGeminiContinuityForRenderedShots>>;
            try {
                const shotReviews: Array<{ shot: number; review: ShotContinuityReview }> = [];
                const withFrame = reviewableShots.filter((entry) => entry.imageUrl);
                const continuityJobId = `continuity-review:${Date.now().toString(36)}`;
                for (const [position, entry] of withFrame.entries()) {
                    if (reviewStopped) break;
                    reviewTask?.update({ progress: position / withFrame.length, message: `Shot ${position + 1} of ${withFrame.length}` });
                    if (!options?.silent) setIsLoading(`Running Gemini Continuity Review... shot ${position + 1} of ${withFrame.length}`);
                    try {
                        const usage: UsageTag = { sceneNumber: entry.sceneNumber, shot: entry.shot, jobId: continuityJobId, attempt: position + 1 };
                        shotReviews.push({ shot: entry.shot, review: await reviewShotFrameVisually(entry.shot, { shots: sourceShots, clipFrames: options?.mode !== 'storyboard', usage }) });
                    } catch (shotError) {
                        // A key whose quota has run out fails every shot the same way: stop now and say so (APP-109).
                        if (isGeminiQuotaError(shotError)) throw shotError;
                        console.warn(`Visual continuity review failed for shot ${entry.shot}`, shotError);
                    }
                }
                if (shotReviews.length === 0) throw new Error(reviewStopped ? 'The review was stopped.' : 'No frames for the visual review.');
                const drifting = shotReviews.filter((entry) => entry.review.status !== 'aligned').length;
                result = {
                    ok: true,
                    model: shotReviews[0].review.model || 'gemini (visual)',
                    reviewedCount: shotReviews.length,
                    summary: drifting ? `${drifting} of ${shotReviews.length} shot(s) need attention.` : `All ${shotReviews.length} shot(s) cut cleanly.`,
                    shotReviews,
                };
            } catch (visualError) {
                // The embedding review uses the same key, so it would run into the same wall.
                if (isGeminiQuotaError(visualError) || reviewStopped) throw visualError;
                console.warn('Visual continuity review unavailable, using embedding similarity.', visualError);
                try {
                    result = await reviewGeminiContinuityForRenderedShots({
                        storyBible,
                        references,
                        shotPrompts: sourceShots,
                        targetShots,
                        mode: options?.mode,
                    });
                } catch (fallbackError) {
                    throw asQuotaErrorIfExhausted(fallbackError);
                }
            }

            if (!result.ok) {
                throw new Error(result.error || 'Gemini Continuity Review failed.');
            }

            if (!options?.nextShots) {
                setShotPrompts((prev) => applyGeminiContinuityReviewToShots(prev, result.shotReviews, targetShots));
            }

            if (!reviewStopped) reviewTask?.complete(result.summary);
            return result;
        } catch (reviewError) {
            if (!reviewStopped) reviewTask?.fail(reviewError);
            throw reviewError;
        } finally {
            setGeminiContinuityReviewRunning(false);
            if (!options?.silent) {
                setIsLoading(false);
            }
        }
    }, [applyGeminiContinuityReviewToShots, references, setShotPrompts, shotPrompts, storyBible]);

    const { handleGenerateShotImage, handleRegenerateShotAngle, handleGenerateAllShotImages, applyCameraLensToAllShots, handleGenerateMotionPrompt } = useShotImageGeneration({ shotPrompts, setShotPrompts, storyBible, useGeminiContextMemory, handleSuggestGeminiContextForShot, mergeShotContextReferences, references, resolveOutfitSelectionsForShot, resolveShotReferenceImages, shotLookWords, styleLock, referenceAspectRatio, referenceImageModel, styleFrameUrl, loadStyleFrame, referenceLoraUrl, referenceLoraScale, getOutfitLabelsForShot, useStoryboardContinuityAutoRefine, stylePromptForShot, worldLook, midjourneyStyleRefs, projectPath, imageSize, styleReferences, isMultiAngleModel, editMultiAngleImages, useFalMultiAngle, renderQwenImage21, renderMachgenImage, generateWithLocalImageModel, seedreamSize, renderAddedImageModel, handleRunGeminiContinuityReview, generateReferenceAngleForYaw, pendingReverseRendersRef, projectStyle, pushUiStatus, formatShotLabel, generateReferenceImage, buildVersionList, upsertGeminiContinuityReviewNote, referenceModelLabel, upsertContinuityAutoRefineNote, handleError, setError, applyShotVersion, setActivePhase, cameraPresetId, lensPresetId, setIsLoading, getCameraMovementPreset, buildShotMotionPromptContext, videoModel, buildShotStylePrompt, buildFilmingAspectRatioGuidance, applyFilmingAspectRatioToPrompt });
    const { normalizeKlingMultiFrameShotNumbers, updateShotKlingMultiFrameSlot, handleOpenKlingMultiFramePanel, handleAutofillKlingMultiFramePanel, handleBuildKlingMultiFramePanel, getVideoDurationConfig, resolveVideoDurationSeconds, resolveShotSeconds, buildVeoElementsHintForShot, saveShotBurstFrame, shapeFilmingPrompt, lockFilmingPrompt, filmingVoiceFor, finishFilmingPrompt, filmingAudioFor, handleGenerateShotVideo } = useShotVideoGeneration({ KLING_MULTI_FRAME_SLOT_COUNT, klingMultiFrameSourceShots, setShotPrompts, setActiveKlingPanelShotId, klingAspectRatio, shotPrompts, setError, setBuildingKlingPanelShotIds, klingMultiFrameSourceMap, getShotFrameGuideSourceUrl, formatShotLabel, storyBible, pushUiStatus, handleError, videoModel, klingBindConceptElements, references, veoElementsText, veoBindConceptElements, getCameraMovementPreset, appendPromptClause, applyPersonaToPrompt, applyFilmingAspectRatioToPrompt, resolveFilmingDeliveryAspectRatio, resolveShotEffectiveAspectRatio, videoDurationSeconds, styleLock, klingGenerateAudio, ltxGenerateAudio, resolveShotVoiceCharacter, lensPresetId, LENS_PRESETS, useGeminiContextMemory, isTextOnlyVideoModel, useFilmingContinuityAutoRefine, previousShotMap, buildShotMotionPromptContext, buildShotStylePrompt, buildFilmingAspectRatioGuidance, klingMultiPromptText, klingVoiceIdsText, isKlingFalVideoModel, klingNegativePrompt, klingCfgScale, handleSuggestGeminiFilmingContextForShot, rankingSelection, rankingDefault, rankFilmingReferencesWithModel, referenceAspectRatio, klingShotType, ltxAspectRatio, ltxFps, ltxCameraMotion, pVideoAspectRatio, pVideoFps, pVideoDraftMode, pVideoPromptUpsampling, klingUseReferenceVideoForO3, handleRunGeminiContinuityReview, projectStyle, getOutfitLabelsForShot, upsertFilmingContinuityAutoRefineNote, applyGeminiContinuityReviewToShots, mediaItems: mediaItems || [], setMediaItems });
    // Seconds default (APP-933): when the video model or the project format changes, start from the project shot length snapped to the model, else the model default.
    useEffect(() => {
        // The first run keeps the length this project saved (Project Setup); a later model or format change starts from the default again.
        const modelChanged = lastSecondsModelRef.current !== null && lastSecondsModelRef.current !== String(videoModel);
        lastSecondsModelRef.current = String(videoModel);
        if (keepStoredSecondsRef.current) { keepStoredSecondsRef.current = false; return; }
        const pinned = nextImportedSecondsPin(importedSecondsRef.current, { modelChanged, seconds: videoDurationSeconds, config: getVideoDurationConfig(videoModel) });
        importedSecondsRef.current = pinned.pin;
        if (pinned.keep) return;
        const modelDefault = videoModel === 'custom-video' && getCustomVideoAdapterConfig().protocol === 'veo-studio' ? 8 : null;
        const projectSeconds = storyBible.productionFormat ? getProductionFormat(storyBible.productionFormat).shotDuration : null;
        setVideoDurationSeconds(defaultShotSeconds(getVideoDurationConfig(videoModel), projectSeconds, modelDefault, getModelDefaultSeconds(videoModel)));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [videoModel, storyBible.productionFormat]);
    // Director Mode Handlers
    // MCP (project_burst_frame_* tools): read / set / clear a shot's Burst Frame while the Project Space is open.
    const burstLiveRef = useRef({ shotPrompts, references, save: saveShotBurstFrame, film: handleGenerateShotVideo, open: setBurstShotNumber });
    burstLiveRef.current = { shotPrompts, references, save: saveShotBurstFrame, film: handleGenerateShotVideo, open: setBurstShotNumber };
    useEffect(() => registerLiveCommands({
        'project.burst.get': (args) => {
            const list = burstLiveRef.current.shotPrompts;
            const wanted = typeof args.shot === 'number' ? list.filter((entry) => entry.shot === args.shot) : list;
            return {
                shots: wanted.map((entry) => ({
                    shot: entry.shot,
                    label: entry.shotLabel || `Shot ${entry.shot}`,
                    hasFrame: Boolean(shotStartFrame(entry)),
                    sceneReferences: sceneConceptReferences(entry, list, burstLiveRef.current.references).map((ref) => ref.name),
                    burst: entry.burstFrame ? { source: entry.burstFrame.source ?? 'start-frame', references: (entry.burstFrame.references || []).map((ref) => ref.name), aspectRatio: entry.burstFrame.aspectRatio ?? null, updatedAt: entry.burstFrame.updatedAt ?? null, promptChars: entry.burstFrame.prompt.length, check: checkBurstFramePrompt(entry.burstFrame.prompt) } : null,
                })),
            };
        },
        'project.burst.set': (args) => {
            const shotNumber = Number(args.shot);
            const target = burstLiveRef.current.shotPrompts.find((entry) => entry.shot === shotNumber);
            if (!target) throw new Error(`Shot ${String(args.shot)} not found (see project_list_shots).`);
            if (args.clear === true) {
                burstLiveRef.current.save(shotNumber, null);
                return { shot: shotNumber, burst: null };
            }
            const projectRefs = burstLiveRef.current.references;
            let refs: BurstReference[];
            if (Array.isArray(args.references)) {
                refs = (args.references as unknown[]).map((key) => {
                    const wanted = String(key).trim().toLowerCase();
                    const ref = projectRefs.find((entry) => entry.id === key || entry.name.trim().toLowerCase() === wanted);
                    const burst = ref ? conceptReferenceToBurst(ref) : null;
                    if (!burst) throw new Error(`Reference "${String(key)}" not found or has no image (see project_list_references).`);
                    return burst;
                });
            } else {
                refs = sceneConceptReferences(target, burstLiveRef.current.shotPrompts, projectRefs);
            }
            const source = args.source === 'references' ? 'references' as const : 'start-frame' as const;
            if (source === 'references' && refs.length === 0) throw new Error('source "references" needs at least one reference image.');
            if (source === 'start-frame' && !shotStartFrame(target) && refs.length === 0) throw new Error(`Shot ${shotNumber} has no frame: pass source "references" with references.`);
            const { prompt, aspectRatio } = burstPromptFromArgs({ ...args, referenceNames: undefined, references: undefined });
            const finalPrompt = typeof args.prompt === 'string' && args.prompt.trim()
                ? prompt
                : burstPromptFromArgs({ ...args, source, referenceRefs: refs }).prompt;
            burstLiveRef.current.save(shotNumber, { prompt: finalPrompt, aspectRatio, references: refs, source });
            if (args.showDialog === true) burstLiveRef.current.open(shotNumber);
            return { shot: shotNumber, source, hasFrame: Boolean(shotStartFrame(target)), references: refs.map((ref) => ref.name), promptChars: finalPrompt.length, check: checkBurstFramePrompt(finalPrompt), aspectRatio: aspectRatio ?? null };
        },
        'project.burst.dialog': (args) => {
            burstLiveRef.current.open(typeof args.shot === 'number' ? args.shot : burstLiveRef.current.shotPrompts[0]?.shot ?? null);
            return { open: true };
        },
    }), []);


    const [directingScene, setDirectingScene] = useState<number | null>(null);
    /** Storyboard bar: direct only the selected scene, in the background, then merge the shots. Without a matching scene block the Director page opens instead. */
    const handleDirectScene = async () => {
        if (effectiveSceneNumber === null || !directorSceneScope.isScoped || !directorSceneScope.selectedSceneNumbers.includes(effectiveSceneNumber)) {
            setActivePhase('director');
            return;
        }
        if (directingScene !== null) return;
        setDirectingScene(effectiveSceneNumber);
        const task = startTask({ label: `Director · scene ${effectiveSceneNumber}`, kind: 'agent', provider: getResolvedPipelineTextSelection().selection.providerId, estimatedMs: 90_000, message: 'Reading the scene…' });
        try {
            const treatment = await handleRunDirector({ background: true, onProgress: (message) => task.update({ message }) });
            if (!treatment) { task.fail('The Director returned no treatment.'); return; }
            const applied = handleApplyDirectorToStoryboard(treatment);
            task.complete(`${applied.shotCount} validated shots ready for review`);
        } catch (error) {
            task.fail(error instanceof Error ? error.message : String(error));
        } finally {
            setDirectingScene(null);
        }
    };

    const handleGenerateAllVideos = async (shots?: ShotPrompt[]) => {
        const requiresStoryboardFrame = !(isTextOnlyVideoModel || videoModel === 'ltx-audio');
        const sourceShots = shots ?? shotPrompts;
        if (sourceShots.length === 0) {
            const message = 'No shots match the selected director persona.';
            setError(message);
            return { generatedCount: 0, error: message };
        }
        const unfilmed = requiresStoryboardFrame
            ? sourceShots.filter(s => (s.imageUrl || s.startFrameUrl || chainSourceOf(shotPrompts, s.shot, storyBible.frameMode)) && !s.videoUrl)
            : sourceShots.filter(s => !s.videoUrl);
        const readyShots = storyBible.frameMode === 'auto-chain' ? screenOrder(unfilmed) : unfilmed;
        if (readyShots.length === 0) {
            const hasVideos = sourceShots.some(s => s.videoUrl);
            const message = hasVideos
                ? "All ready shots have already been filmed."
                : (requiresStoryboardFrame ? "No storyboard or start frames to film." : "No shots available to film.");
            setError(message);
            return { generatedCount: 0, error: message };
        }
        if (videoModel === 'kling-motion' && readyShots.some(s => !s.motionReferenceUrl && !canAutoResolveFilmingMotionReference(s))) {
            const message = "Kling Motion Control requires a reference video for each shot.";
            setError(message);
            return { generatedCount: 0, error: message };
        }
        if (videoModel === 'kling-o3-pro-fal' && klingUseReferenceVideoForO3 && readyShots.some(s => !s.motionReferenceUrl && !canAutoResolveFilmingMotionReference(s))) {
            const message = "Kling O3 reference mode requires a reference video for each shot.";
            setError(message);
            return { generatedCount: 0, error: message };
        }
        if (requiresShotAudio && readyShots.some(s => !s.voiceoverUrl)) {
            const message = `${filmingModelOptions().find(option => option.id === videoModel)?.label || 'This model'} requires a voiceover audio track for each shot.`;
            setError(message);
            return { generatedCount: 0, error: message };
        }

        setIsLoading("Production in progress... Filming scenes sequentially.");

        // We iterate and wait to avoid overwhelming the API if rate limits exist,
        // but also to provide progress updates.
        let generatedCount = 0;
        let failedCount = 0;
        let cancelled = false;
        const batchTask = startTask({
            key: `project:${projectPath || storyBible.title || 'unsaved'}:filming`,
            label: `Filming · ${readyShots.length} shots`,
            kind: 'video',
            provider: videoModel,
            projectId: projectPath || storyBible.title || 'unsaved',
            workspaceId: 'project.filming',
            originLabel: 'Project · Filming',
            progress: 0,
            message: `0 of ${readyShots.length} shots filmed`,
            cancel: () => { cancelled = true; },
            cancelLabel: 'Stop batch',
            cancelMessage: 'Filming batch stopped. The active provider job may still finish.',
            retry: () => handleGenerateAllVideos(readyShots),
            open: () => setActivePhase('filming'),
        });
        const startedIn = projectSerial();
        for (const shot of readyShots) {
            if (cancelled || projectSerial() !== startedIn) break;
            try {
                batchTask.update({ message: `Filming ${formatShotLabel(shot)} · ${generatedCount + failedCount + 1} of ${readyShots.length}` });
                const generated = await handleGenerateShotVideo(shot.shot);
                if (generated) generatedCount += 1;
                else failedCount += 1;
            } catch (e) {
                failedCount += 1;
                console.error("Shot filming failed", e);
            } finally {
                batchTask.update({
                    progress: (generatedCount + failedCount) / readyShots.length,
                    message: `${generatedCount} filmed · ${failedCount} failed · ${Math.max(0, readyShots.length - generatedCount - failedCount)} remaining`,
                });
            }
        }
        setIsLoading(false);
        if (cancelled) batchTask.cancel();
        else if (failedCount > 0) batchTask.fail(`${failedCount} shot${failedCount === 1 ? '' : 's'} failed; ${generatedCount} filmed.`);
        else batchTask.complete(`${generatedCount} shot${generatedCount === 1 ? '' : 's'} filmed`);
        return { generatedCount, failedCount, cancelled };
    };

    const handleAttachExistingClip = async (shotNumber: number, file: File) => {
        if (!projectPath) {
            setError('Save the project to a folder before attaching a clip so the file can be preserved on disk.');
            return;
        }
        if (!file.type.startsWith('video/')) {
            setError('Choose a video file to attach to this shot.');
            return;
        }
        const objectUrl = URL.createObjectURL(file);
        try {
            const saved = await collectMediaIntoProject({
                folderPath: projectPath,
                item: { id: `shot-${shotNumber}-existing-${Date.now()}`, name: file.name, type: 'video', url: objectUrl, source: 'upload' },
            });
            setShotPrompts((current) => current.map((shot) => {
                if (shot.shot !== shotNumber) return shot;
                const versions = Array.from(new Set([...(shot.videoVersions || []), saved.url]));
                return { ...shot, ...unchainedPatch(shot), videoUrl: saved.url, videoVersions: versions, selectedVideoIndex: versions.length - 1 };
            }));
            pushUiStatus(`Attached ${file.name} to shot ${shotNumber}. Other shots were not changed.`);
            setError(null);
        } catch (error) {
            setError(`Could not attach the clip. ${error instanceof Error ? error.message : String(error)}`);
        } finally {
            URL.revokeObjectURL(objectUrl);
        }
    };

    const handleRefilmContinuityPriorityShots = async (shots?: ShotPrompt[]) => {
        const sourceShots = shots ?? continuityPriorityQueue;
        const requiresStoryboardFrame = !(isTextOnlyVideoModel || videoModel === 'ltx-audio');
        const readyShots = sourceShots.filter((shot) => {
            if (!shot.continuityReview || shot.continuityReview.status === 'aligned') return false;
            const hasAudio = !requiresShotAudio || Boolean(shot.voiceoverUrl);
            const hasMotionRef = videoModel !== 'kling-motion'
                && !(videoModel === 'kling-o3-pro-fal' && klingUseReferenceVideoForO3)
                ? true
                : Boolean(shot.motionReferenceUrl) || canAutoResolveFilmingMotionReference(shot);
            const hasFrame = requiresStoryboardFrame ? Boolean(shot.imageUrl || shot.startFrameUrl || chainSourceOf(shotPrompts, shot.shot, storyBible.frameMode)) : true;
            return hasFrame && hasAudio && hasMotionRef;
        });

        if (readyShots.length === 0) {
            const message = 'No continuity-priority shots are ready for re-filming.';
            setError(message);
            return { generatedCount: 0, error: message };
        }

        setIsLoading(`Re-filming ${readyShots.length} continuity-priority shots...`);
        let generatedCount = 0;
        const startedIn = projectSerial();
        for (const shot of readyShots) {
            if (projectSerial() !== startedIn) break;
            try {
                await handleGenerateShotVideo(shot.shot);
                generatedCount += 1;
            } catch (error) {
                console.error('Continuity re-film queue interrupted', error);
                break;
            }
        }
        setIsLoading(false);
        return { generatedCount };
    };

    // The list is a parameter so a step that runs after filming can export the shots as they are then, not as they were when the step began.
    const exportRoughCutFrom = async (shotList: ShotPrompt[]) => {
        try {
            const videos = await Promise.all(shotList
                .filter(s => s.videoUrl)
                .map(async s => ({
                    id: `video-shot-${s.shot}-${Date.now()}`,
                    name: `Shot ${s.shot}: ${s.description.slice(0, 20)}...`,
                    type: 'video' as const,
                    url: s.videoUrl!,
                    // A clip that was just filmed is still held as video data; the exporter reads the saved file instead.
                    ...(/^data:/i.test(s.videoUrl!) ? { sourceUrl: savedClipFileUrl(projectPath, s.shot, clipVersionsOf(s), s.videoUrl) } : {}),
                    source: 'generated' as const,
                    ...(s.aiChange ? { aiChange: s.aiChange } : {}),
                    duration: await getVideoDuration(s.videoUrl!)
                })));

            if (videos.length === 0) return setError("No filmed content to export.");
            if (videos.some(video => !Number.isFinite(video.duration) || video.duration <= 0)) {
                throw new Error('A filmed shot has no usable duration. Check its video before exporting.');
            }
            onRoughCutReady(videos);
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Could not export filmed shots to the timeline.');
        }
    };
    const handleExportRoughCut = () => exportRoughCutFrom(shotPrompts);

    const findEnvironmentTargets = (environmentName?: string) => {
        const environments = references.filter((ref) => ref.type === 'environment' && ref.imageUrl);
        const query = environmentName?.trim().toLowerCase();
        const targets = query
            ? environments.filter((ref) => (ref.name || '').toLowerCase().includes(query))
            : environments;
        if (targets.length === 0) {
            const available = environments.map((ref) => ref.name).filter(Boolean).join(', ');
            throw new Error(query
                ? `No environment with a base image matches "${environmentName}". Available: ${available || 'none'}.`
                : 'No environment has a base image yet. Generate the environment concepts first.');
        }
        return targets;
    };

    // --- Batch controls (Concept, Storyboard, Filming): start, pause, stop, regenerate ---
    // A batch can outlive this render by hours, so each item is run through the handlers and
    // state of the render that is current when its turn comes.
    // Takes the video model's own sound off one clip (used by the Review grid's compare view).
    const removeShotClipSound = async (shotNumber: number) => {
        const shot = shotPrompts.find((entry) => entry.shot === shotNumber);
        if (!shot?.videoUrl) return;
        const result = await stripClipAudio(projectPath, shot.videoUrl);
        if (result.ok) {
            setShotPrompts(prev => prev.map(entry => entry.shot === shotNumber ? { ...entry, audioRemoved: true, qa: clearAudioFlags(entry.qa) } : entry));
            notify(`Shot ${shotNumber}: sound removed. The original is kept next to the clip as .with-audio.`, { tone: 'success' });
        } else notify(`Shot ${shotNumber}: ${result.error}`, { tone: 'warning' });
    };
    const contextMemoryOn = useGeminiContextMemory && isGeminiEmbedding2Configured();
    const selfRefineOn = useFilmingContinuityAutoRefine && contextMemoryOn;
    const rankingEffectiveForBatch: EffectiveRanking = useGeminiContextMemory ? resolveRanking(rankingSelection, rankingDefault) : { mode: 'embeddings' };
    const batchLiveRef = useRef({ resolveShotSeconds, videoModel, references, handleGenerateShotImage, handleGenerateShotVideo, regenerateReferenceImage, storyBible, shotPrompts, setStoryBible, selfRefineOn, contextMemoryOn, rankingEffectiveForBatch });
    batchLiveRef.current = { resolveShotSeconds, videoModel, references, handleGenerateShotImage, handleGenerateShotVideo, regenerateReferenceImage, storyBible, shotPrompts, setStoryBible, selfRefineOn, contextMemoryOn, rankingEffectiveForBatch };
    const batchProjectKey = projectPath || '';
    // The batch review shows each shot's prompt; the previews are made further down and put here.
    const promptPreviewRef = useRef<{ image: (shot: ShotPrompt) => string; video: (shot: ShotPrompt) => string }>({ image: () => '', video: () => '' });
    // Pages outside Project work follow the open film's word rules choice (plan 105).
    useEffect(() => { setFilmWordMode(storyBible.wordRulesMode); }, [storyBible.wordRulesMode]);
    // The per-item handlers report a failure on the page (setError) and return false. The batch
    // keeps that message with the item, so the list of failures says why each one failed.
    const batchOutcome = (ok: unknown) => {
        if (ok) { return true; }
        return { ok: false, error: lastErrorRef.current || 'The provider gave no reason.' };
    };
    const batchSceneScope = effectiveSceneNumber !== null ? `in scene ${effectiveSceneNumber}` : undefined;
    const batchVideoModelLabel = filmingModelOptions().find((option) => option.id === videoModel)?.label || videoModel;
    const storyboardBatchItems = useMemo<BatchItem[]>(() => storyboardVisibleShots.map((shot) => ({
        id: String(shot.shot),
        label: formatShotLabel(shot),
        group: shot.sceneNumber ? `Scene ${shot.sceneNumber}` : undefined,
        done: Boolean(shot.imageUrl),
        stale: shotStaleness(shot).image,
    })), [storyboardVisibleShots, formatShotLabel]);
    // Auto-chain films a scene in screen order, and a clip whose start frame came from a replaced clip counts as out of date.
    const filmingChain = useMemo(() => chainStatuses(shotPrompts), [shotPrompts]);
    const filmingBatchItems = useMemo<BatchItem[]>(() => (storyBible.frameMode === 'auto-chain' ? screenOrder(filmingVisibleShots) : filmingVisibleShots).map((shot) => {
        const needsFrame = !(isTextOnlyVideoModel || videoModel === 'ltx-audio');
        const needsMotionRef = videoModel === 'kling-motion' || (videoModel === 'kling-o3-pro-fal' && klingUseReferenceVideoForO3);
        const blocked = needsFrame && !(shot.imageUrl || shot.startFrameUrl || chainSourceOf(shotPrompts, shot.shot, storyBible.frameMode)) ? 'No storyboard frame yet'
            : requiresShotAudio && !shot.voiceoverUrl ? 'Needs a recorded voiceover for this model'
            : needsMotionRef && !shot.motionReferenceUrl && !canAutoResolveFilmingMotionReference(shot) ? 'Needs a reference video for this model'
            : undefined;
        return {
            id: String(shot.shot),
            label: formatShotLabel(shot),
            group: shot.sceneNumber ? `Scene ${shot.sceneNumber}` : undefined,
            done: Boolean(shot.videoUrl),
            stale: shotStaleness(shot).video || Boolean(shot.videoUrl && filmingChain.get(shot.shot)?.outOfDate),
            blocked,
        };
    }), [filmingVisibleShots, shotPrompts, filmingChain, storyBible.frameMode, formatShotLabel, isTextOnlyVideoModel, videoModel, klingUseReferenceVideoForO3, requiresShotAudio, canAutoResolveFilmingMotionReference]);
    const conceptBatchItems = useMemo<BatchItem[]>(() => {
        const groupOf: Record<string, string> = { character: 'Characters', environment: 'Environments', product: 'Products', prop: 'Props' };
        return references.filter((reference) => !reference.voiceOnly).map((reference) => ({
            id: reference.id,
            label: reference.name || reference.type,
            group: groupOf[reference.type] || 'Other',
            done: Boolean(reference.imageUrl),
            blocked: !reference.imageUrl && isReferenceModelBaseImageOnly(referenceImageModel) ? `${referenceModelLabel} needs an uploaded base image` : undefined,
        }));
    }, [references, referenceImageModel, referenceModelLabel, isReferenceModelBaseImageOnly]);
    // How many pictures or clips a batch makes at the same time (Settings of the provider plan); chained shots still run in order.
    const [pictureLanes] = useGenerationLanes('image');
    const [clipLanes] = useGenerationLanes('video');
    const storyboardBatch = useBatchRun({
        page: 'storyboard', projectKey: batchProjectKey, folderPath: projectPath, items: storyboardBatchItems,
        // Midjourney renders several jobs at once (its own setting); API models get the shared "generations at the same time" lanes.
        parallel: referenceImageModel === 'midjourney' ? getMidjourneyConcurrency() : pictureLanes, sharedLanes: referenceImageModel !== 'midjourney', stopOnRateLimit: setupPrefs.limitHitMode === 'stop',
        nouns: { one: 'frame', many: 'frames' }, title: 'Storyboard', kind: 'image', shotKind: 'image', provider: referenceModelLabel,
        // One word rules window for the whole batch, before anything is sent (plan 105).
        beforeStartAsk: (queue) => reviewBatch(queue.flatMap((id) => {
            const live = batchLiveRef.current;
            const shot = (live.shotPrompts as ShotPrompt[]).find((candidate) => candidate.shot === Number(id));
            return shot ? [{ key: `image:${id}`, label: `Shot ${id}`, prompt: promptPreviewRef.current.image(shot), modelId: referenceImageModel }] : [];
        })),
        workspaceId: 'project.storyboard', open: () => setActivePhase('storyboard'),
        runItem: async (id) => { lastErrorRef.current = null; return batchOutcome(await batchLiveRef.current.handleGenerateShotImage(Number(id), { batch: true })); },
        // Frames take their look from the reference images. Without them every frame invents its
        // own version of a character or place, so say so before credits are spent.
        beforeStart: () => {
            storyboardBatchCreditsLatch.reset();
            const missing = batchLiveRef.current.references.filter((reference) => !reference.voiceOnly && !reference.imageUrl);
            if (missing.length === 0) return null;
            const names = missing.slice(0, 5).map((reference) => reference.name || reference.type).join(', ');
            return `${missing.length} ${missing.length === 1 ? 'reference has' : 'references have'} no image yet (${names}${missing.length > 5 ? ', …' : ''}). Frames made now cannot use ${missing.length === 1 ? 'it' : 'them'}, so ${missing.length === 1 ? 'it' : 'they'} may look different from shot to shot. Generate the images in Concept first, or continue without ${missing.length === 1 ? 'it' : 'them'}.`;
        },
    });
    // When filming ends and a shot's Music is "Build from my cues": put the clips on the Timeline (if the person ticked that), then build the soundtrack (plan 70).
    const afterFilmingRef = useRef<() => Promise<void>>(async () => {});
    const soundtrackCancelRef = useRef(false);
    afterFilmingRef.current = async () => {
        // The last clip's state lands a moment after the batch reports it.
        await new Promise((resolve) => setTimeout(resolve, 1500));
        const sources = getProjectMusicSources();
        const wantsCues = (list: ShotPrompt[]) => list.filter((shot) => resolveMusicSource(shot, sources).source === 'cues' && (shot.musicCue?.trim() || shot.sfxCue?.trim()) && shot.videoUrl);
        const first = batchLiveRef.current.shotPrompts as ShotPrompt[];
        if (wantsCues(first).length === 0 || !studioContext) return;
        if (!sources.approved) {
            notify('Filming finished. Music is set to Build from my cues, but the soundtrack was not approved to build by itself. Press "Build soundtrack from cues" on this page to build it.', { tone: 'info' });
            return;
        }
        const missingClips = () => wantsCues(batchLiveRef.current.shotPrompts as ShotPrompt[]).some((shot) => !shotSpans(studioContext.getState(), [shot]).has(shot.shot));
        if (missingClips()) {
            if (!sources.placeClips) {
                notify('Filming finished. Put the clips on the Timeline to build the soundtrack.', {
                    tone: 'info', sticky: true,
                    actions: [{ label: 'Put the clips on the Timeline, then build', onSelect: () => { void (async () => { await exportRoughCutFrom(batchLiveRef.current.shotPrompts as ShotPrompt[]); for (let i = 0; i < 40 && missingClips(); i += 1) await new Promise((resolve) => setTimeout(resolve, 500)); soundtrackCancelRef.current = false; await buildSoundtrackFromCues({ shots: batchLiveRef.current.shotPrompts as ShotPrompt[], context: studioContext, projectPath, setShotPrompts, mode: 'auto', cancel: soundtrackCancelRef, musicVolume: (batchLiveRef.current.storyBible as StoryBible).musicMix?.volume, makeSound: makeCueSound }); })(); } }],
                });
                return;
            }
            await exportRoughCutFrom(batchLiveRef.current.shotPrompts as ShotPrompt[]);
            // The export answers a "replace or add" question and then places the clips; wait for them to appear.
            for (let i = 0; i < 60 && missingClips(); i += 1) await new Promise((resolve) => setTimeout(resolve, 500));
            if (missingClips()) { notify('The clips are not on the Timeline yet, so the soundtrack was not built. Put them there and press "Build soundtrack from cues".', { tone: 'warning' }); return; }
        }
        soundtrackCancelRef.current = false;
        await buildSoundtrackFromCues({
            shots: batchLiveRef.current.shotPrompts as ShotPrompt[], context: studioContext, projectPath, setShotPrompts, mode: 'auto', cancel: soundtrackCancelRef, musicVolume: (batchLiveRef.current.storyBible as StoryBible).musicMix?.volume,
            makeSound: makeCueSound,
        });
    };
    const filmingBatch = useBatchRun({
        onFinished: () => { void afterFilmingRef.current().catch((error) => notify(`The soundtrack step stopped: ${error instanceof Error ? error.message : String(error)}`, { tone: 'warning' })); },
        page: 'filming', projectKey: batchProjectKey, folderPath: projectPath, items: filmingBatchItems, parallel: clipLanes, sharedLanes: true, stopOnRateLimit: setupPrefs.limitHitMode === 'stop',
        // In Auto-chain a shot starts from the end of the clip before it, so it waits for that clip; every other shot runs at the same time.
        dependsOn: (id: string) => {
            const live = batchLiveRef.current;
            const source = chainSourceOf(live.shotPrompts as ShotPrompt[], Number(id), live.storyBible?.frameMode);
            return source ? String(source.shot) : null;
        },
        // A timeout or a busy video server gets 5 more tries per shot; if it still fails the batch pauses at once instead of burning through the shots.
        retries: 5, pauseAfterFailures: 1,
        // The estimate shown before the batch is saved per shot with the project, so the cost screen can set it beside the real cost (APP-822).
        estimateTarget: (id: string) => {
            const shot = (batchLiveRef.current.shotPrompts as ShotPrompt[]).find((candidate) => candidate.shot === Number(id));
            return shot ? { sceneNumber: shot.sceneNumber, shot: shot.shot } : null;
        },
        nouns: { one: 'clip', many: 'clips' }, title: 'Filming', kind: 'video', shotKind: 'video', provider: batchVideoModelLabel,
        // Each clip is priced at its own length: the shot's Length, else the Seconds setting (APP-933).
        secondsOf: (id: string) => { const live = batchLiveRef.current; return live.resolveShotSeconds(live.videoModel, (live.shotPrompts as ShotPrompt[]).find((candidate) => candidate.shot === Number(id))); },
        // A new project may have asked to be asked who speaks the narration; the first filming batch asks.
        beforeStartAsk: async (queue) => {
            const live = batchLiveRef.current;
            const approved = await reviewBatch(queue.flatMap((id) => {
                const shot = (live.shotPrompts as ShotPrompt[]).find((candidate) => candidate.shot === Number(id));
                return shot ? [{ key: `video:${id}`, label: `Shot ${id}`, prompt: promptPreviewRef.current.video(shot), modelId: live.videoModel }] : [];
            }));
            if (!approved) return false;
            // A voice chosen on this page (such as "No voice") already answers the question.
            if (!shouldAskWhoSpeaks(live.storyBible, live.shotPrompts.some((shot: ShotPrompt) => shot.voiceoverText?.trim()))) {
                if (live.storyBible?.voiceChoicePending && live.storyBible?.voiceSource) live.setStoryBible((previous: StoryBible) => ({ ...previous, voiceChoicePending: false }));
                return true;
            }
            const narratedClips = describeNarratedClips(live.storyBible?.narrationClipSound);
            const record = await confirmAction(
                `Some shots have narration. Who should speak it?\n\nRecord it once: one voice in every shot. ${narratedClips}. It needs a voice provider key and uses voice credits.\n\nVideo model speaks: free with each clip, but each clip is made on its own, so the voice can change from clip to clip.\n\nClosing this window picks "Video model speaks". You can change it later on this page.`,
                { title: 'Who speaks the narration?', confirmLabel: 'Record it once', cancelLabel: 'Video model speaks' },
            );
            live.setStoryBible((previous: StoryBible) => ({ ...previous, voiceSource: record ? 'provider' : 'model', voiceChoicePending: false }));
            if (record) notify(`${narratedClips}. When they are done, use "Record narrator" on this page to add the one voice.`, { tone: 'info' });
            return true;
        },
        // The context memory (ranking and review) and self-refine call Gemini, and self-refine can film a clip up to three times: say so before the batch starts.
        beforeStart: (queue: unknown[]) => [filmingGeminiWarning(batchLiveRef.current.contextMemoryOn, batchLiveRef.current.selfRefineOn, queue.length), rankingBatchWarning(batchLiveRef.current.rankingEffectiveForBatch, queue.length), batchLiveRef.current.storyBible?.frameMode === 'auto-chain' && batchLiveRef.current.contextMemoryOn ? 'Auto-chain also asks Gemini to choose each starting frame: one more call for each chained shot.' : ''].filter(Boolean).join('\n\n'),
        workspaceId: 'project.filming', open: () => setActivePhase('filming'),
        runItem: async (id) => {
            lastErrorRef.current = null;
            const sink: { message?: string } = {};
            const ok = await batchLiveRef.current.handleGenerateShotVideo(Number(id), { errorSink: sink });
            return ok ? true : { ok: false, error: sink.message || lastErrorRef.current || 'The provider gave no reason.' };
        },
        // A try the batch is about to repeat is not shown as an error: the batch list says why a clip finally failed.
        onItemRetry: () => { setError(null); },
    });
    const conceptBatch = useBatchRun({
        page: 'concept', projectKey: batchProjectKey, folderPath: projectPath, items: conceptBatchItems, parallel: pictureLanes, sharedLanes: true, stopOnRateLimit: setupPrefs.limitHitMode === 'stop',
        nouns: { one: 'reference', many: 'references' }, title: 'Concept', kind: 'image', shotKind: 'image', provider: referenceModelLabel, countsInside: true,
        workspaceId: 'project.concept', open: () => setActivePhase('concept'),
        beforeStartAsk: (queue) => reviewBatch(queue.flatMap((id) => {
            const reference = batchLiveRef.current.references.find((candidate) => candidate.id === id);
            return reference ? [{ key: `reference:${id}`, label: reference.name || reference.type, prompt: [reference.prompt, reference.description].filter(Boolean).join('. '), modelId: referenceImageModel }] : [];
        })),
        runItem: async (id) => {
            const imageBefore = batchLiveRef.current.references.find((reference) => reference.id === id)?.imageUrl;
            lastErrorRef.current = null;
            await batchLiveRef.current.regenerateReferenceImage(id, { batch: true });
            // The handler reports a failure on the page instead of throwing, so success is read
            // from the reference itself once the new state has rendered.
            for (let attempt = 0; attempt < 20; attempt += 1) {
                await new Promise((resolve) => setTimeout(resolve, 50));
                const imageNow = batchLiveRef.current.references.find((reference) => reference.id === id)?.imageUrl;
                if (imageNow && imageNow !== imageBefore) return true;
            }
            return { ok: false, error: lastErrorRef.current || 'No image came back and the provider gave no reason.' };
        },
    });

    // Shots whose review asked for a reverse angle re-render once their current render is done.
    useEffect(() => {
        for (const shotNumber of [...pendingReverseRendersRef.current]) {
            const entry = shotPrompts.find((item) => item.shot === shotNumber);
            if (!entry) { pendingReverseRendersRef.current.delete(shotNumber); continue; }
            if (entry.isGenerating) continue;
            pendingReverseRendersRef.current.delete(shotNumber);
            void handleGenerateShotImage(shotNumber);
        }
    }, [shotPrompts]);
    const storyboardOptionsRef = useRef({ autoRefine: useStoryboardContinuityAutoRefine });
    storyboardOptionsRef.current = { autoRefine: useStoryboardContinuityAutoRefine };
    const filmingOptionsRef = useRef({ autoRefine: useFilmingContinuityAutoRefine });
    filmingOptionsRef.current = { autoRefine: useFilmingContinuityAutoRefine };
    /**
     * Gemini watches a shot's takes (video + sound) and reviews them against the concept references and
     * the dialogue line; with compareVersions every take (up to the last six) is reviewed and compared
     * side by side. Reviews are stored per take on the shot; already reviewed takes are reused unless forced.
     */
    const reviewShotVideoTakes = async (
        shotNumber: number,
        options: { compareVersions?: boolean; selectBest?: boolean; force?: boolean; isCancelled?: () => boolean } = {},
    ): Promise<{ shot: number; error?: string; takes: string[]; reviews: ShotVideoReview[]; comparison: ShotVideoTakeComparison | null; selectedVideoUrl?: string }> => {
        const shot = shotPrompts.find((entry) => entry.shot === shotNumber);
        if (!shot) throw new Error(`No shot ${shotNumber}.`);
        const takes = shotTakes(shot);
        if (!takes.length) throw new Error(`Shot ${shotNumber} has no video yet; film it first.`);
        const targets = options.compareVersions ? takes.slice(-6) : [shot.videoUrl || takes[takes.length - 1]];
        const aligned = alignShotToConcept(shot, references);
        const referenceSources = resolveShotReferenceImages(shot, aligned, shot.outfitSelections)
            .filter((item) => item.kind === 'character' || item.kind === 'outfit')
            .slice(0, 4);
        const referenceImages = (await Promise.all(referenceSources.map(async (item) => {
            try {
                const image = await getBase64FromUrl(item.url);
                return { base64: image.base64, mimeType: image.mimeType, label: `${item.kind} reference — ${item.label}` };
            } catch {
                return null;
            }
        }))).filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));
        const input: VideoReviewShotInput = {
            label: formatShotLabel(shot),
            description: shot.description,
            videoPrompt: shot.filmingContinuityRefinedPrompt || shot.motionPrompt || shot.prompt,
            cameraMove: shot.cameraMovementPreset,
            characters: aligned.characters || shot.characters || [],
            environment: aligned.environment ?? shot.environment,
            dialogue: extractDialogueLine(shot),
            populated: isPopulatedShot(shot),
            aspectRatio: resolveShotEffectiveAspectRatio(shot),
        };
        const referenceLabels = referenceImages.map(({ label }) => ({ label }));
        const prompt = buildVideoReviewPrompt(input, referenceLabels);
        const version = (url: string) => takes.indexOf(url) + 1;
        setVideoReviewRunningShots((prev) => (prev.includes(shotNumber) ? prev : [...prev, shotNumber]));
        try {
            const reviews: ShotVideoReview[] = [];
            const errors: string[] = [];
            // Each paid review call is its own job of this shot, tagged for the cost-by-scene view (claimed after the call, only while it is the one open call).
            const reviewJobId = `take-review:${shotNumber}:${Date.now().toString(36)}`;
            let reviewCount = 0;
            for (const url of targets) {
                if (options.isCancelled?.()) break;
                const existing = options.force ? null : videoReviewFor(shot, url);
                if (existing) { reviews.push(existing); continue; }
                try {
                    const usage = { sceneNumber: shot.sceneNumber, shot: shot.shot, jobId: reviewJobId, attempt: reviewCount += 1 };
                    reviews.push(await withUsageTag(
                        usage,
                        () => reviewShotVideoWithGemini({ video: url, videoUrl: url, prompt, references: referenceImages, usage }),
                    ));
                } catch (reviewError) {
                    errors.push(`v${version(url)}: ${reviewError instanceof Error ? reviewError.message : String(reviewError)}`);
                }
            }
            let comparison: ShotVideoTakeComparison | null = null;
            const reviewed = targets.filter((url) => reviews.some((review) => review.videoUrl === url));
            if (options.compareVersions && reviewed.length > 1 && !options.isCancelled?.()) {
                let parsed: Awaited<ReturnType<typeof compareShotVideoTakesWithGemini>> | null = null;
                try {
                    const usage = { sceneNumber: shot.sceneNumber, shot: shot.shot, jobId: `${reviewJobId}:compare`, attempt: 1 };
                    parsed = await withUsageTag(
                        usage,
                        () => compareShotVideoTakesWithGemini({
                            takes: reviewed,
                            prompt: buildTakeComparisonPrompt(input, reviewed.map((url) => `take v${version(url)}${url === shot.videoUrl ? ' (currently selected)' : ''}`), referenceLabels),
                            references: referenceImages,
                            usage,
                        }),
                    );
                } catch (compareError) {
                    errors.push(`comparison: ${compareError instanceof Error ? compareError.message : String(compareError)}`);
                }
                // A failed comparison call keeps an earlier side-by-side verdict over the same takes.
                const earlier = shot.videoTakeComparison;
                comparison = !parsed && earlier?.decidedBy === 'comparison' && earlier.ranking.every((entry) => reviewed.includes(entry.videoUrl)) && earlier.ranking.length === reviewed.length
                    ? earlier
                    : pickBestTake(reviewed, reviews, parsed?.comparison ?? null, { model: parsed?.model });
            }
            if (!reviews.length) throw new Error(errors.join(' · ') || 'No take was reviewed.');
            const selectBest = Boolean(options.selectBest && comparison);
            setShotPrompts((prev) => prev.map((entry) => {
                if (entry.shot !== shotNumber) return entry;
                const entryTakes = shotTakes(entry);
                const next: ShotPrompt = { ...entry, videoReviews: mergeVideoReviews(entry.videoReviews, reviews, entryTakes) };
                if (comparison) next.videoTakeComparison = comparison;
                if (selectBest && comparison && entryTakes.includes(comparison.bestVideoUrl)) {
                    const index = (entry.videoVersions || []).indexOf(comparison.bestVideoUrl);
                    next.videoUrl = comparison.bestVideoUrl;
                    if (index >= 0) next.selectedVideoIndex = index;
                }
                return next;
            }));
            return { shot: shotNumber, takes, reviews, comparison, selectedVideoUrl: selectBest && comparison ? comparison.bestVideoUrl : shot.videoUrl, error: errors.length ? errors.join(' · ') : undefined };
        } finally {
            setVideoReviewRunningShots((prev) => prev.filter((entry) => entry !== shotNumber));
        }
    };

    /** Filming UI: review takes of one or more shots, errors go to the error banner. */
    const handleReviewShotVideos = async (shotNumbers: number[], options: { compareVersions?: boolean; force?: boolean } = {}) => {
        setError(null);
        const failures: string[] = [];
        const startedIn = projectSerial();
        for (const shotNumber of shotNumbers) {
            if (projectSerial() !== startedIn) break;
            const entry = shotPrompts.find((item) => item.shot === shotNumber);
            try {
                const result = await videoReviewAgentRef.current.reviewShotVideoTakes(shotNumber, {
                    compareVersions: options.compareVersions ?? (entry ? shotTakes(entry).length > 1 : false),
                    force: options.force,
                });
                if (result.error) failures.push(`Shot ${shotNumber} — ${result.error}`);
            } catch (reviewError) {
                failures.push(`Shot ${shotNumber} — ${reviewError instanceof Error ? reviewError.message : String(reviewError)}`);
            }
        }
        if (failures.length) setError(`Take review: ${failures.join(' · ')}`);
    };

    const selectShotTake = (shotNumber: number, videoUrl: string) => setShotPrompts((prev) => prev.map((entry) => {
        if (entry.shot !== shotNumber) return entry;
        const index = (entry.videoVersions || []).indexOf(videoUrl);
        return { ...entry, videoUrl, ...(index >= 0 ? { selectedVideoIndex: index } : {}) };
    }));

    const appendToMotionPrompt = (shotNumber: number, fix: string) => setShotPrompts((prev) => prev.map((entry) => {
        if (entry.shot !== shotNumber) return entry;
        const base = (entry.motionPrompt || '').trim();
        if (base.includes(fix.trim())) return entry;
        // The must-have leads: models tend to ignore sentences appended at the end of a prompt.
        return { ...entry, motionPrompt: base ? `${fix.trim()} ${base}` : fix.trim(), filmingContinuityRefinedPrompt: undefined };
    }));

    const continuityAgentRef = useRef({ reviewShotFrameVisually, generateReferenceAngleForYaw, references });
    const sheetAgentRef = useRef({ references, renderCharacterSheet, runCreatureStep });
    sheetAgentRef.current = { references, renderCharacterSheet, runCreatureStep };
    continuityAgentRef.current = { reviewShotFrameVisually, generateReferenceAngleForYaw, references };
    const videoReviewAgentRef = useRef({ reviewShotVideoTakes });
    videoReviewAgentRef.current = { reviewShotVideoTakes };
    const agentHandlersRef = useRef({ handleGenerateShotImage, handleGenerateShotVideo, regenerateReferenceImage, referenceImageModel, videoModel, referenceAspectRatio, outfitImageModel, resolveOutfitModel, references, generateOutfitImage, buildOutfitRenderPrompt, updateCharacterOutfit, handleGenerateCharacterOutfits, logline: storyBible.logline });
    agentHandlersRef.current = { handleGenerateShotImage, handleGenerateShotVideo, regenerateReferenceImage, referenceImageModel, videoModel, referenceAspectRatio, outfitImageModel, resolveOutfitModel, references, generateOutfitImage, buildOutfitRenderPrompt, updateCharacterOutfit, handleGenerateCharacterOutfits, logline: storyBible.logline };

    // The finishing steps of an Autonomous run read the latest project state through this ref (autonomousFinish.ts).
    const finishLiveRef = useRef<FinishDeps | null>(null);
    finishLiveRef.current = {
        shots: shotPrompts, storyBible, references,
        setShotPrompts: (update) => setShotPrompts(update), setMediaItems: (update) => setMediaItems(update), setStoryBible: (update) => setStoryBible(update),
        context: studioContext,
        exportTarget: setupPrefs.exportTarget,
        clipSourceUrl: (shot) => (shot.videoUrl && /^data:/i.test(shot.videoUrl) ? savedClipFileUrl(projectPath, shot.shot, clipVersionsOf(shot), shot.videoUrl) : undefined),
    };
    /** Run a hub action and turn the error it would only show in the UI into a thrown error. */
    const runReportingErrors = async (action: () => Promise<unknown>) => {
        lastErrorRef.current = null;
        await action();
        if (lastErrorRef.current) throw new Error(lastErrorRef.current);
    };

    useEffect(() => {
        if (!onBindStudioAutomation) return undefined;

        const toOption = (option: { id: string; label: string; provider: string; goodFor?: string }) => {
            const capability = findModelCapability(option.id, 'project-hub');
            return {
                id: option.id,
                label: option.label,
                provider: option.provider,
                goodFor: option.goodFor,
                tasks: capability?.tasks || [],
                availability: capability?.availability.kind,
                verification: capability ? describeModelStatus(capability) : 'Capability not recorded',
            };
        };
        onBindStudioAutomation({
            getModels: () => ({
                image: { current: agentHandlersRef.current.referenceImageModel, options: referenceModelOptions().map(toOption) },
                video: { current: agentHandlersRef.current.videoModel, options: filmingModelOptions().map(toOption) },
                aspectRatio: { current: agentHandlersRef.current.referenceAspectRatio, options: ASPECT_RATIO_VALUES },
            }),
            setModels: ({ imageModel, videoModel: nextVideoModel, aspectRatio }) => {
                if (aspectRatio !== undefined) {
                    if (!ASPECT_RATIO_VALUES.includes(aspectRatio as AspectRatioOption)) throw new Error(`Unknown aspect ratio: ${aspectRatio}. Use one of ${ASPECT_RATIO_VALUES.join(', ')}.`);
                    setReferenceAspectRatio(aspectRatio as AspectRatioOption);
                }
                if (imageModel !== undefined) {
                    if (!referenceModelOptions().some((option) => option.id === imageModel)) throw new Error(`Unknown image model: ${imageModel}. Use project_list_models.`);
                    setReferenceImageModel(imageModel as ReferenceImageModel);
                }
                if (nextVideoModel !== undefined) {
                    if (!filmingModelOptions().some((option) => option.id === nextVideoModel)) throw new Error(`Unknown video model: ${nextVideoModel}. Use project_list_models.`);
                    setVideoModel(nextVideoModel as FilmingVideoModel);
                }
                return {
                    imageModel: imageModel ?? agentHandlersRef.current.referenceImageModel,
                    videoModel: nextVideoModel ?? agentHandlersRef.current.videoModel,
                    aspectRatio: aspectRatio ?? agentHandlersRef.current.referenceAspectRatio,
                };
            },
            generateShotImage: async ({ shot }) => {
                // An agent cannot answer the word rules window, so a listed word stops the shot with a message.
                await runReportingErrors(() => agentHandlersRef.current.handleGenerateShotImage(shot, { unattended: true }));
                return { detail: `Shot ${shot} rendered with ${referenceModelName(agentHandlersRef.current.referenceImageModel)}.` };
            },
            generateShotVideo: async ({ shot }) => {
                await runReportingErrors(() => agentHandlersRef.current.handleGenerateShotVideo(shot, { unattended: true }));
                return { detail: `Shot ${shot} filmed with ${filmingModelOptions().find((option) => option.id === agentHandlersRef.current.videoModel)?.label || agentHandlersRef.current.videoModel}.` };
            },
            reviewVideos: async ({ shots, compareVersions, selectBest, force, isCancelled }) => {
                const results: Array<{ shot: number; error?: string; takes?: string[]; reviews?: ShotVideoReview[]; comparison?: ShotVideoTakeComparison | null; selectedVideoUrl?: string }> = [];
                for (const shotNumber of shots) {
                    if (isCancelled?.()) break;
                    try {
                        results.push(await videoReviewAgentRef.current.reviewShotVideoTakes(shotNumber, { compareVersions, selectBest, force, isCancelled }));
                    } catch (reviewError) {
                        results.push({ shot: shotNumber, error: reviewError instanceof Error ? reviewError.message : String(reviewError) });
                    }
                    // Let React commit the stored review before the next shot reads shotPrompts.
                    await new Promise((resolve) => setTimeout(resolve, 0));
                }
                return results;
            },
            reviewContinuity: async ({ shots }) => {
                const results: Array<{ shot: number; review?: ShotContinuityReview; error?: string }> = [];
                const continuityJobId = `agent-continuity-review:${Date.now().toString(36)}`;
                for (const [position, shotNumber] of shots.entries()) {
                    let review: ShotContinuityReview;
                    try {
                        const entry = shotPrompts.find((item) => item.shot === shotNumber);
                        const usage: UsageTag = { sceneNumber: entry?.sceneNumber, shot: shotNumber, jobId: continuityJobId, attempt: position + 1 };
                        review = await continuityAgentRef.current.reviewShotFrameVisually(shotNumber, { usage });
                    } catch (reviewError) {
                        results.push({ shot: shotNumber, error: reviewError instanceof Error ? reviewError.message : String(reviewError) });
                        continue;
                    }
                    results.push({ shot: shotNumber, review });
                    setShotPrompts((prev) => prev.map((entry) => (entry.shot === shotNumber ? { ...entry, continuityReview: review } : entry)));
                }
                return results;
            },
            generateCharacterSheet: async ({ referenceId, model }) => {
                const reference = sheetAgentRef.current.references.find((ref) => ref.id === referenceId);
                if (!reference) throw new Error('Unknown reference.');
                const url = await sheetAgentRef.current.renderCharacterSheet(reference, model);
                setReferences((prev) => prev.map((ref) => (ref.id === referenceId
                    ? { ...ref, characterSheetUrl: url, characterSheetVersions: [...(ref.characterSheetVersions || []), url] }
                    : ref)));
                return { url };
            },
            runCreatureStep: async ({ referenceId, creature, step, materialId }) => {
                const reference = sheetAgentRef.current.references.find((ref) => ref.id === referenceId);
                if (!reference) throw new Error('Unknown reference.');
                return sheetAgentRef.current.runCreatureStep(reference, creature, step, { materialId });
            },
            generateReferenceAngle: async ({ referenceId, yaw, note }) => {
                const reference = continuityAgentRef.current.references.find((ref) => ref.id === referenceId);
                if (!reference) throw new Error('Unknown reference.');
                return { url: await continuityAgentRef.current.generateReferenceAngleForYaw(reference, yaw, note) };
            },
            getStoryboardOptions: () => ({ ...storyboardOptionsRef.current }),
            setStoryboardOptions: ({ autoRefine }) => {
                if (typeof autoRefine === 'boolean') setUseStoryboardContinuityAutoRefine(autoRefine);
            },
            getFilmingOptions: () => ({ ...filmingOptionsRef.current }),
            setFilmingOptions: ({ autoRefine }) => {
                if (typeof autoRefine === 'boolean') setUseFilmingContinuityAutoRefine(autoRefine);
            },
            getOutfitModels: () => ({
                current: agentHandlersRef.current.outfitImageModel,
                resolved: agentHandlersRef.current.resolveOutfitModel(),
                options: OUTFIT_MODEL_OPTIONS.map((option) => ({ id: option.id, label: option.label, group: option.group || 'auto' })),
            }),
            setOutfitModel: (model) => {
                if (!OUTFIT_MODEL_OPTIONS.some((option) => option.id === model)) throw new Error(`Unknown outfit model: ${model}. Use project_list_outfit_models.`);
                setOutfitImageModel(model as OutfitImageModel);
            },
            renderOutfit: async ({ characterId, outfitId }) => {
                const handlers = agentHandlersRef.current;
                const character = handlers.references.find((ref) => ref.id === characterId);
                const outfit = character?.outfits?.find((item) => item.id === outfitId);
                if (!character || !outfit) throw new Error('Unknown character or outfit.');
                if (!character.imageUrl) throw new Error(`${character.name} has no base reference image yet; render it first.`);
                handlers.updateCharacterOutfit(characterId, outfitId, { isGenerating: true });
                try {
                    const basePrompt = composeReferencePrompt({ ...character, characterPerspective: 'full_body' }, { includeCamera: false });
                    const contextNotes = [
                        character.designNotes ? `Design notes: ${character.designNotes}` : '',
                    ].filter(Boolean).join('. ');
                    const outfitPrompt = handlers.buildOutfitRenderPrompt(character, outfit, basePrompt, contextNotes);
                    const imageMedia = await handlers.generateOutfitImage(character, outfit, outfitPrompt);
                    handlers.updateCharacterOutfit(characterId, outfitId, { imageUrl: imageMedia.url, isGenerating: false, multiAngleUrls: undefined, multiAngleMeta: undefined });
                } catch (error) {
                    handlers.updateCharacterOutfit(characterId, outfitId, { isGenerating: false });
                    throw error;
                }
                return { detail: `${outfit.name} rendered from ${character.name}'s base reference with ${outfitModelLabel(handlers.resolveOutfitModel())}.` };
            },
            planOutfits: async ({ characterId, count }) => {
                let outcome: unknown;
                await runReportingErrors(async () => { outcome = await agentHandlersRef.current.handleGenerateCharacterOutfits(characterId, { count }); });
                return { detail: outcome === 'cancelled' ? 'Nothing changed: the user kept the outfits that are there.' : 'Outfits planned from the script and rendered.' };
            },
            generateReferenceImage: async ({ referenceId, instruction }) => {
                await runReportingErrors(() => agentHandlersRef.current.regenerateReferenceImage(referenceId, { promptSuffix: instruction || undefined, unattended: true }));
                return { detail: `Reference image rendered with ${referenceModelName(agentHandlersRef.current.referenceImageModel)}.` };
            },
            writeProjectScript: async ({ prompt, length, mode }) => {
                const result = await runWriteProjectScript({ prompt, length, mode });
                return result;
            },
            improveProjectScript: async (payload) => {
                return runImproveProjectScript(payload);
            },
            generateProjectConcepts: async (payload) => {
                return runGenerateProjectConcepts(payload);
            },
            generateEnvironmentAngles: async (payload) => {
                const targets = findEnvironmentTargets(payload?.environmentName);
                let generatedCount = 0;
                const failures: string[] = [];
                for (const reference of targets) {
                    try {
                        generatedCount += await generateAndStoreReferenceAngles(reference);
                    } catch (error) {
                        failures.push(`${reference.name}: ${error instanceof Error ? error.message : String(error)}`);
                    }
                }
                if (generatedCount === 0) throw new Error(failures.join('; ') || 'No environment angles were generated.');
                return {
                    detail: `Generated ${generatedCount} angles for ${targets.length - failures.length} environment(s) with ${angleModelLabel(resolveAngleModel())}.${failures.length ? ` Failed: ${failures.join('; ')}` : ''}`,
                    generatedCount,
                };
            },
            buildEnvironment3d: async (payload) => {
                const engine = ENVIRONMENT_3D_ENGINES.find((item) => item.id === payload?.engine)?.id || environment3dEngine;
                const targets = findEnvironmentTargets(payload?.environmentName);
                const details: string[] = [];
                const failures: string[] = [];
                for (const reference of targets) {
                    const flag = engine === 'marble-views' ? 'isGeneratingWorld' : 'isGeneratingBlockout';
                    setReferences(prev => prev.map(ref => ref.id === reference.id ? { ...ref, [flag]: true } : ref));
                    try {
                        details.push(await buildEnvironment3d(reference, engine));
                    } catch (error) {
                        failures.push(`${reference.name}: ${error instanceof Error ? error.message : String(error)}`);
                    } finally {
                        setReferences(prev => prev.map(ref => ref.id === reference.id ? { ...ref, [flag]: false } : ref));
                    }
                }
                if (details.length === 0) throw new Error(failures.join('; ') || 'No environment was built.');
                return {
                    detail: [...details, failures.length ? `Failed: ${failures.join('; ')}` : ''].filter(Boolean).join(' '),
                    builtCount: details.length,
                };
            },
            runDirectorPass: async () => {
                const treatment = await handleRunDirector();
                if (!treatment) {
                    throw new Error('Director pass did not produce a treatment.');
                }
                return {
                    detail: `Director treatment prepared with ${treatment.shots.length || 0} shots.`,
                    shotCount: treatment.shots.length || 0,
                };
            },
            applyDirectorTreatment: async () => {
                const result = handleApplyDirectorToStoryboard();
                if (!result.shotCount) {
                    throw new Error('Director treatment could not be applied.');
                }
                return {
                    detail: `Prepared a validated ${result.shotCount}-shot preview. The user must choose Apply validated plan before the storyboard changes.`,
                    shotCount: result.shotCount,
                    requiresUserReview: true,
                };
            },
            generateStoryboardImages: async (payload) => {
                const limit = typeof payload?.limit === 'number' && payload.limit > 0
                    ? Math.max(1, Math.floor(payload.limit))
                    : null;
                const sourceShots = limit
                    ? shotPrompts.filter((shot) => !shot.imageUrl && !shot.isGenerating).slice(0, limit)
                    : undefined;
                const result = await handleGenerateAllShotImages(sourceShots);
                if (!result.generatedCount) {
                    if (result.error === 'No pending shots to generate.') {
                        setError(null);
                        return {
                            detail: 'Storyboard images are already generated for all pending shots.',
                            generatedCount: 0,
                        };
                    }
                    throw new Error(result.error || 'No storyboard shots were generated.');
                }
                return {
                    detail: `Queued storyboard generation for ${result.generatedCount} shots.`,
                    generatedCount: result.generatedCount,
                };
            },
            recordNarration: async ({ check, isCancelled }) => {
                const deps = finishLiveRef.current!;
                if (check) return narrationStatus(deps);
                const done = await recordNarrationForRun(deps, isCancelled);
                return { pending: done.problem ? narrationStatus(deps).pending : 0, ...done };
            },
            renderFinalVideo: async ({ check }) => {
                const deps = finishLiveRef.current!;
                if (check) return finalRenderStatus(deps);
                const done = await renderFinalForRun(deps);
                return { pending: done.problem ? 1 : 0, ...done };
            },
            assembleRoughCut: async ({ check }) => {
                const deps = finishLiveRef.current!;
                if (check) return roughCutStatus(deps);
                const done = await assembleRoughCutForRun(deps);
                return { pending: 0, ...done };
            },
            buildSoundtrack: async ({ check, isCancelled }) => {
                const live = batchLiveRef.current;
                const shots = live.shotPrompts as ShotPrompt[];
                const sources = getProjectMusicSources();
                const wanted = shots.filter((shot) => resolveMusicSource(shot, sources).source === 'cues' && (shot.musicCue?.trim() || shot.sfxCue?.trim()) && shot.videoUrl);
                if (wanted.length === 0) return { pending: 0, detail: 'no filmed shot builds its music from cues' };
                if (!studioContext) return { pending: 0, problem: 'The Timeline is not available here, so the soundtrack cannot be built.' };
                if (!sources.approved) return { pending: 0, problem: 'Music is set to "Build from my cues" but the soundtrack was not approved to build by itself. Approve it on Filming (Music) or set the Music source to "Model music", then press Resume.' };
                const missingClips = () => wanted.some((shot) => !shotSpans(studioContext.getState(), [shot]).has(shot.shot));
                if (check) return { pending: wanted.length };
                if (missingClips()) {
                    await exportRoughCutFrom(batchLiveRef.current.shotPrompts as ShotPrompt[]);
                    for (let i = 0; i < 60 && missingClips(); i += 1) await new Promise((resolve) => setTimeout(resolve, 500));
                    if (missingClips()) return { pending: wanted.length, problem: 'The filmed clips are not on the Timeline yet, so the soundtrack was not built. Put them there (Filming, Assemble rough cut), then press Resume.' };
                }
                soundtrackCancelRef.current = false;
                const watchStop = window.setInterval(() => { if (isCancelled?.()) soundtrackCancelRef.current = true; }, 200);
                try {
                    await buildSoundtrackFromCues({
                        shots: batchLiveRef.current.shotPrompts as ShotPrompt[], context: studioContext, projectPath, setShotPrompts, mode: 'auto', cancel: soundtrackCancelRef, musicVolume: (batchLiveRef.current.storyBible as StoryBible).musicMix?.volume,
                        makeSound: makeCueSound,
                    });
                } finally {
                    window.clearInterval(watchStop);
                }
                return { pending: 0, detail: `${wanted.length} shot${wanted.length === 1 ? '' : 's'} built from their cues` };
            },
            generateStoryboardVideos: async (payload) => {
                const limit = typeof payload?.limit === 'number' && payload.limit > 0
                    ? Math.max(1, Math.floor(payload.limit))
                    : null;
                const sourceShots = limit
                    ? shotPrompts
                        .filter((shot) => (shot.imageUrl || shot.startFrameUrl) && !shot.videoUrl)
                        .slice(0, limit)
                    : undefined;
                const result = await handleGenerateAllVideos(sourceShots);
                if (!result.generatedCount) {
                    if (result.error === 'All ready shots have already been filmed.') {
                        setError(null);
                        return {
                            detail: 'Storyboard videos already exist for all ready shots.',
                            generatedCount: 0,
                        };
                    }
                    throw new Error(result.error || 'No storyboard videos were generated.');
                }
                return {
                    detail: `Queued video generation for ${result.generatedCount} storyboard shots.`,
                    generatedCount: result.generatedCount,
                };
            },
        });

        return () => {
            onBindStudioAutomation(null);
        };
    }, [
        handleGenerateAllShotImages,
        handleGenerateAllVideos,
        handleRunDirector,
        onBindStudioAutomation,
        references,
        angleImageModel,
        environment3dEngine,
        runGenerateProjectConcepts,
        runImproveProjectScript,
        runWriteProjectScript,
        shotPrompts,
        handleApplyDirectorToStoryboard,
    ]);

    const { handleExportXml, handleExportStoryboardPdf } = useProjectExports({ storyboardVisibleShots, storyBible, storyboardSceneFilteringAvailable, storyboardSceneView, selectedSceneWallScene, visualStyle, cameraPresetId, LENS_PRESETS, lensPresetId, directorPersonas, getShotPersonaId, directorPersonaMeta, formatShotLabel, shotPrompts, setError, setIsLoading, projectPath, pushUiStatus, handleError });
    // --- Review Phase Logic ---
    const handleAnalyzeDraft = async () => {
        setIsLoading("Analyzing Project Draft for Consistency...");
        try {
            const draftData = shotPrompts.map(s => ({
                shot: s.shot,
                description: s.description,
                prompt: s.prompt,
                imageUrl: s.imageUrl
            }));

            const feedback = await analyzeProjectDraft(storyBible.script, storyBible.productionGuidelines, draftData);
            setReviewFeedback(feedback);

            if (feedback.shotSpecificFeedback) {
                setShotPrompts(prev => prev.map(shot => {
                    const specific = feedback.shotSpecificFeedback.find(f => f.shot === shot.shot);
                    return specific ? { ...shot, aiFeedback: specific.feedback } : shot;
                }));
            }

        } catch (e) {
            handleError(e);
        } finally {
            setIsLoading(false);
        }
    };

    const handleCreatePoster = async () => {
        setIsLoading("Designing Movie Poster...");
        try {
            const poster = await generateMoviePoster(storyBible, references, stylePrompt);
            updateBible({ posterUrl: poster.url });
        } catch (e) { handleError(e); } finally { setIsLoading(false); }
    };

    const phases = phaseCatalog.filter((phase) => allowedPhaseIds.includes(phase.id) && (teamMode || phase.kind === 'step'));
    const activePhaseMeta = getPhaseMeta(activePhase);
    const isToolPhase = !teamMode && activePhaseMeta?.kind === 'tool';
    const activeToolParent: ProductionPhase | null = isToolPhase
        ? (activePhaseMeta?.parent && allowedPhaseIds.includes(activePhaseMeta.parent) ? activePhaseMeta.parent : (phases[0]?.id ?? null))
        : null;
    const activePhaseLabel = getPhaseLabel(activePhase);
    const hasWorldbuildingContent = (() => {
        const value = storyBible.worldbuilding as unknown;
        if (!value || typeof value !== 'object') return false;
        return Object.values(value as Record<string, unknown>).some((entry) => {
            if (typeof entry === 'string') return entry.trim().length > 0;
            if (Array.isArray(entry)) return entry.length > 0;
            if (entry && typeof entry === 'object') return Object.keys(entry as object).length > 0;
            return false;
        });
    })();
    /** Content-based, not positional: a step is done when it produced something. */
    const phaseDone: Partial<Record<ProductionPhase, boolean>> = {
        setup: Boolean(setupPrefs.confirmed),
        script: Boolean(storyBible.script?.trim()),
        worldbuilding: hasWorldbuildingContent,
        concept: references.some((ref) => Boolean(ref.imageUrl)),
        storyboard: shotPrompts.some((shot) => Boolean(shot.imageUrl)),
        filming: shotPrompts.some((shot) => Boolean(shot.videoUrl)),
        review: Boolean(reviewFeedback),
        marketing: (storyBible.extraAssets?.assets || []).some((asset) => Boolean(asset.imageUrl)),
        publishing: chosenPlatforms(storyBible.publishPlan).length > 0,
    };
    const canOpenExportStep = !teamMode && Boolean(onOpenWorkspace);
    const stepPanelSteps = buildStepPanelSteps({ phases, phaseDone, deliveryState: projectProgress.delivery.state, canOpenExport: canOpenExportStep });
    const stepTotal = stepPanelSteps.length;
    const projectLabel = projectPanelTitle(projectName, storyBible.title, projectPath);
    const readinessItems: Array<{
        id: string;
        label: string;
        detail: string;
        complete: boolean;
        actionLabel?: string;
        onAction?: () => void;
    }> = [
        {
            id: 'provider',
            label: projectProgress.setup.checks[0].label,
            detail: projectProgress.setup.checks[0].detail,
            complete: projectProgress.setup.checks[0].complete,
            actionLabel: 'Open Settings',
            onAction: () => onOpenSettings?.(),
        },
        {
            id: 'references',
            label: projectProgress.setup.checks[1].label,
            detail: projectProgress.setup.checks[1].detail,
            complete: projectProgress.setup.checks[1].complete,
            actionLabel: 'Add References',
            onAction: () => setActivePhase('concept'),
        },
        {
            id: 'shot-plan',
            label: projectProgress.setup.checks[2].label,
            detail: projectProgress.setup.checks[2].detail,
            complete: projectProgress.setup.checks[2].complete,
            actionLabel: 'Open Storyboard',
            onAction: () => setActivePhase('storyboard'),
        },
        {
            id: 'storyboard',
            label: projectProgress.setup.checks[3].label,
            detail: projectProgress.setup.checks[3].detail,
            complete: projectProgress.setup.checks[3].complete,
            actionLabel: 'Complete Storyboard',
            onAction: () => setActivePhase('storyboard'),
        },
    ];
    const nextReadinessItem = readinessItems.find((item) => !item.complete);
    const currentPhaseIndex = Math.max(0, phases.findIndex((phase) => phase.id === (activeToolParent || activePhase)));
    const nextPhase = phases[currentPhaseIndex + 1] || null;

    /** Same parts as the storyboard generation prompt, for the inspector preview. */
    const previewStoryboardPrompt = (shot: ShotPrompt) => {
        const { lensPreset, shotTypePrompt, lightingPrompt, cameraLensPrompt } = shotLookWords(shot);
        return [
            stylePrompt,
            usableRefinement(shot, [cameraPresetId, lensPresetId, referenceAspectRatio, storyBible.directorPersona, storyBible.selectedStyle]) || shot.prompt || shot.description || '',
            shotTypePrompt,
            lightingPrompt,
            shot.cameraAngle ? `camera angle: ${shot.cameraAngle}` : '',
            cameraLensPrompt,
            buildAspectRatioPromptHint(referenceAspectRatio, lensPreset?.aspectRatioHint),
            shot.visualTriggers && shot.visualTriggers.length > 0 ? `visual triggers: ${shot.visualTriggers.join(', ')}` : '',
            leaveOutLine(shot.leaveOut),
        ].filter(Boolean).join('. ');
    };

    /** The text Film would send for this shot now, built by the same steps. `later` lists what is only known while filming. */
    const previewFilmingPrompt = (shot: ShotPrompt): { prompt: string; later: string[] } => {
        const burstPrompt = shot.burstFrame?.prompt?.trim() || '';
        const base = stripContinuityAnchors(burstPrompt || shot.filmingContinuityRefinedPrompt?.trim() || shot.motionPrompt?.trim());
        if (!base) return { prompt: '', later: [] };
        const hasRecording = !burstPrompt && Boolean(shot.voiceoverUrl);
        const { recordedOnScreenSpeaker, audioFx } = filmingAudioFor(shot, hasRecording);
        const shaped = shapeFilmingPrompt(shot, base, { burstPrompt, anchorText: '', hasReferences: Boolean(shot.startFrameUrl || shot.imageUrl) });
        const { voicePlan, narrationSpeaker, speakerWords } = filmingVoiceFor(shot, videoModel, { burstPrompt, audioFx, recordedOnScreenSpeaker, hasRecording });
        const prompt = lockFilmingPrompt(shot, [
            finishFilmingPrompt(shot, shaped, { burstPrompt, voicePlan, speaker: speakerWords, audioFx }),
            isVeoModel(videoModel) ? buildVeoElementsHintForShot(shot) : '',
        ].filter(Boolean).join(' '), burstPrompt);
        const later = [
            !burstPrompt && useGeminiContextMemory ? 'a line about matching references, when any are found' : '',
            narrationSpeaker && !narrationSpeaker.voiceOnly && speakerWords.type === 'character' ? 'details of the locked voice' : '',
            videoModel === 'auto' ? 'changes for the model that Auto picks' : '',
            videoModel === 'minimax-h3-reference-fal' ? 'the list of reference pictures' : '',
        ].filter(Boolean);
        return { prompt, later };
    };
    promptPreviewRef.current = { image: previewStoryboardPrompt, video: (shot) => previewFilmingPrompt(shot).prompt };

    const renderSceneStrip = (mode: 'storyboard' | 'filming') => {
        if (!sceneNavigationAvailable) return null;
        const all = effectiveSceneNumber === null;
        const sceneBatch = mode === 'storyboard' ? storyboardBatch : filmingBatch;
        const runScenes = projectScenes.map((scene) => ({ sceneNumber: scene.sceneNumber, shotIds: shotPrompts.filter((entry) => entry.sceneNumber === scene.sceneNumber).map((entry) => String(entry.shot)) }));
        return (
            <>
            <ScrollStrip className="scene-strip" label="Scenes">
                <button type="button" className={`scene-strip__chip ${all ? 'scene-strip__chip--active' : ''}`} onClick={() => selectScene(null)}>
                    <span>All</span>
                    <small>{mode === 'storyboard' ? projectProgress.production.framed : projectProgress.production.rendered}/{shotPrompts.length} {mode === 'storyboard' ? 'framed' : 'rendered'}</small>
                </button>
                {projectScenes.map((scene) => {
                    const active = !all && scene.sceneNumber === effectiveSceneNumber;
                    const progress = mode === 'storyboard' ? scene.frameCount : scene.videoCount;
                    const done = scene.shotCount > 0 && progress >= scene.shotCount;
                    return (
                        <button
                            key={scene.sceneNumber}
                            type="button"
                            className={`scene-strip__chip ${active ? 'scene-strip__chip--active' : ''} ${done ? 'scene-strip__chip--done' : ''}`}
                            title={scene.slugline}
                            onClick={() => selectScene(scene.sceneNumber)}
                        >
                            <span>Sc {scene.sceneNumber}</span>
                            <small>{scene.shotCount === 0 ? 'no shots' : `${progress}/${scene.shotCount}`}</small>
                        </button>
                    );
                })}
                {unassignedShotCount > 0 && <span className="scene-strip__note">{unassignedShotCount} without scene</span>}
                {(() => {
                    if (all) return null;
                    const index = projectScenes.findIndex((scene) => scene.sceneNumber === effectiveSceneNumber);
                    const current = projectScenes[index];
                    const next = projectScenes[index + 1];
                    if (!current || !next) return null;
                    const progress = mode === 'storyboard' ? current.frameCount : current.videoCount;
                    if (current.shotCount === 0 || progress < current.shotCount) return null;
                    return (
                        <button type="button" className="scene-strip__chip scene-strip__chip--next" onClick={() => selectScene(next.sceneNumber)}>
                            <span>Next: Sc {next.sceneNumber} ›</span>
                            <small>scene {current.sceneNumber} is done</small>
                        </button>
                    );
                })()}
            </ScrollStrip>
            <SceneRunControls batch={sceneBatch} scenes={runScenes} noun={mode === 'storyboard' ? 'frame' : 'clip'} />
            </>
        );
    };

    // The built-in start values of Setup: what a field holds until the person chooses one.
    function setupBuiltInValues(): SetupValues {
        return { referenceImageModel: (() => { const preferred = getPreferredImageModel(); return preferred && isReferenceImageModel(preferred) ? preferred : getDefaultHubImageModel(); })(), marketingImageModel: getDefaultHubImageModel(), videoModel: getDefaultHubVideoModel(), imageSize: '1K', aspectRatio: '16:9', visualStyle: '', videoSeconds: defaultShotSeconds(getVideoDurationConfig(videoModel), storyBible.productionFormat ? getProductionFormat(storyBible.productionFormat).shotDuration : null, videoModel === 'custom-video' && getCustomVideoAdapterConfig().protocol === 'veo-studio' ? 8 : null, getModelDefaultSeconds(videoModel)) };
    }
    // A script package imported on the Script page also fills the Setup page's empty fields (seconds per clip, picture size, aspect ratio, video size, style),
    // the same way the Setup page's own package drop does with "Fill empty only"; what the person already chose is kept (APP-1100).
    const applyPackageToSetup = (pkg: Parameters<typeof extractSetupFromPackage>[0]): ImportRow[] => {
        const facts = extractSetupFromPackage(pkg);
        if (Object.keys(facts).length === 0) return [];
        const now: SetupValues = {
            referenceImageModel, marketingImageModel, videoModel, imageSize, videoResolution: storyBible.videoResolution, videoSeconds: videoDurationSeconds,
            aspectRatio: referenceAspectRatio, visualStyle: visualStyle || undefined,
        };
        const stored = readMyDefaults();
        const { apply, rows } = planImport(now, facts, 'fill-empty', { ...setupBuiltInValues(), ...(stored?.values || {}) });
        if (typeof apply.videoSeconds === 'number') importedSecondsRef.current = 'fresh';
        applySetupValues(apply, { setReferenceImageModel, setMarketingImageModel, setVideoModel, setImageSize, updateBible, setVideoDurationSeconds, setReferenceAspectRatio, setVisualStyle });
        updateSetupPrefs({ lastImport: { at: new Date().toISOString(), source: 'Script package import', mode: 'fill-empty', rows } });
        return rows;
    };


    return (
        <div className={`project-hub h-full flex flex-col ${teamMode ? 'project-hub--team' : ''}`}>
            {/* Main Workspace Area */}
            <div className="flex-grow overflow-hidden relative">
                <StyleReferencePicker open={styleRefsOpen} onClose={() => setStyleRefsOpen(false)} storyBible={storyBible} setStoryBible={setStoryBible} libraryAssets={libraryAssets} references={references} shotPrompts={shotPrompts} />
                {/* Long picture runs and the shot list show a small bar, so the person can go on working; short text steps still cover the page. */}
                {(conceptRun.running || (typeof isLoading === 'string' && runsInBackground(isLoading))) ? (
                    <div className="project-hub__runbar" role="status" aria-live="polite">
                        <span className="pk-spinner" />
                        <span className="min-w-0 truncate">{conceptRun.running ? conceptRunLabel(conceptRun) : isLoading}</span>
                        {conceptRun.running && (
                            <button type="button" className="app-button app-secondary text-xs" disabled={conceptRun.stopping} onClick={stopConceptRun}>Stop</button>
                        )}
                        {!conceptRun.running && typeof isLoading === 'string' && isLoading.startsWith(SHOT_LIST_MESSAGE) && (
                            <button type="button" className="app-button app-secondary text-xs" onClick={() => { shotListRunRef.current += 1; setIsLoading(false); }}>Stop</button>
                        )}
                    </div>
                ) : isLoading ? (
                    <div className="project-hub__loading" role="status" aria-live="polite">
                        <span className="pk-spinner" />
                        <span>{typeof isLoading === 'string' ? isLoading : 'Working…'}</span>
                    </div>
                ) : null}

                <div key={activePhase} ref={phaseScrollRef} className="h-full overflow-y-auto project-hub__scroll custom-scrollbar">
                    <div className={`project-hub__inner pw-inner ${stepPanelFolded ? 'pw-inner--folded' : ''} ${chatOpen && chatPanel ? 'project-hub__inner--chat' : ''}`}>
                        {error && (
                            <div className="pk-alert pk-alert--danger mb-4 flex justify-between items-start gap-3" role="alert">
                                <ProviderErrorText className="min-w-0 break-words" error={error} />
                                <button type="button" onClick={() => setError(null)} className="edit-icon-btn" aria-label="Dismiss">&times;</button>
                            </div>
                        )}

                        <aside className="project-hub__nav pw-panel" aria-label="Project navigation">
                            <div className="pw-head">
                                <span className="pw-head__label">Project work</span>
                                <button type="button" className="pw-fold-btn" onClick={toggleStepPanel} aria-pressed={stepPanelFolded} title={stepPanelFolded ? 'Open the step panel' : 'Fold the step panel to numbers'}>{stepPanelFolded ? '»' : '«'}</button>
                            </div>
                            <div className="project-hub__nav-head pw-x">
                                <div className="project-hub-kicker">Project</div>
                                <h2 className="project-hub__title">{projectLabel}</h2>
                                {!teamMode && onOpenWorkspace && (
                                    <button type="button" className="project-hub__switch" onClick={() => onOpenWorkspace('PROJECTS')}>Switch project ›</button>
                                )}
                            </div>
                            <details className="pw-fold pw-x">
                                <summary>Progress &amp; format <span className="pw-fold__meta">{getProductionFormat(storyBible.productionFormat).label}</span></summary>
                                <div className="pw-fold__body">
                                <div className="project-hub__progress-grid" aria-label="Project progress">
                                    {([
                                        ['Setup', projectProgress.setup, () => setActivePhase('concept')],
                                        ['Production', projectProgress.production, () => setActivePhase('filming')],
                                        ['Delivery', projectProgress.delivery, onOpenWorkspace ? () => onOpenWorkspace('EXPORT') : undefined],
                                    ] as Array<[string, ProjectProgressMetric, (() => void) | undefined]>).map(([label, metric, action]) => (
                                        <button key={label} type="button" className={`project-hub__progress-card project-hub__progress-card--${metric.state}`} onClick={action} disabled={!action} title={metric.detail}>
                                            <span className="project-hub__progress-card-head"><strong>{label}</strong><span>{metric.percent === null ? '—' : `${metric.percent}%`}</span></span>
                                            <span className="project-hub__progress" aria-hidden="true"><span style={{ width: `${metric.percent ?? 0}%` }} /></span>
                                            <span className="project-hub__progress-label">{metric.label}{metric.total > 0 && label !== 'Setup' ? ` · ${metric.completed}/${metric.total}` : ''}</span>
                                        </button>
                                    ))}
                                </div>

                            <label className="project-hub__format">
                                <span className="project-hub-kicker">Format</span>
                                <select
                                    className="app-select app-select--compact"
                                    value={storyBible.productionFormat || 'feature'}
                                    onChange={(event) => {
                                        const nextId = event.target.value as typeof PRODUCTION_FORMATS[number]['id'];
                                        setStoryBible((prev) => ({ ...prev, productionFormat: nextId }));
                                    }}
                                >
                                    {PRODUCTION_FORMATS.map((format) => (
                                        <option key={format.id} value={format.id}>{format.label}</option>
                                    ))}
                                </select>
                                <span className="project-hub__format-hint">{getProductionFormat(storyBible.productionFormat).tagline} — {getProductionFormat(storyBible.productionFormat).description} Typical shot: about {getProductionFormat(storyBible.productionFormat).shotDuration} s.</span>
                            </label>

                            {storyBible.productionFormat === 'commercial' && (
                                <label className="project-hub__format">
                                    <span className="project-hub-kicker">Commercial subject</span>
                                    <select
                                        className="app-select app-select--compact"
                                        value={storyBible.commercialSubject || ''}
                                        aria-label="Commercial subject"
                                        onChange={(event) => {
                                            const next = event.target.value as typeof COMMERCIAL_SUBJECTS[number]['id'] | '';
                                            setStoryBible((prev) => ({ ...prev, commercialSubject: next || undefined }));
                                        }}
                                    >
                                        <option value="">None (general commercial)</option>
                                        {COMMERCIAL_SUBJECTS.map((subject) => (
                                            <option key={subject.id} value={subject.id}>{subject.label}</option>
                                        ))}
                                    </select>
                                    <span className="project-hub__format-hint">{getCommercialSubject(storyBible.commercialSubject)?.hint || 'Optional: adds a camera guide line for product, fashion, food, sports, car or property films.'}</span>
                                </label>
                            )}
                                </div>
                            </details>

                            {chatPanel && !teamMode && (
                                <button
                                    type="button"
                                    onClick={() => setChatOpen((open) => !open)}
                                    data-studio-action="project-chat"
                                    aria-pressed={chatOpen}
                                    className={`project-hub__phase project-hub__phase--chat pw-step pw-step--chat ${chatOpen ? 'project-hub__phase--active' : ''}`}
                                    title="Chat with the AI about this project. Optional."
                                >
                                    <span className="project-hub__phase-step" aria-hidden="true">·</span>
                                    <SparklesIcon className="project-hub__phase-icon" />
                                    <span className="project-hub__phase-text">
                                        <span className="project-hub__phase-label">AI Chat</span>
                                        <span className="project-hub__phase-hint">This project's conversations · optional</span>
                                    </span>
                                </button>
                            )}

                            <ol className="project-hub__phases pw-steps" role="list">
                                {phases.map((phase, index) => {
                                    const isActive = !chatOpen && (activePhase === phase.id || activeToolParent === phase.id);
                                    const isPast = Boolean(phaseDone[phase.id]);
                                    const emphasised = getProductionFormat(storyBible.productionFormat).emphasisPhases.includes(phase.id);
                                    return (
                                        <li key={phase.id}>
                                            <button
                                                type="button"
                                                onClick={() => { setChatOpen(false); setActivePhase(phase.id as ProductionPhase); }}
                                                data-studio-action={`project-phase:${phase.id}`}
                                                className={`project-hub__phase pw-step ${isActive ? 'project-hub__phase--active' : ''} ${isPast && !isActive ? 'project-hub__phase--done' : ''}`}
                                                title={`${phase.label}: ${PHASE_DESCRIPTIONS[phase.id]}`}
                                                aria-label={`Step ${index + 1}: ${phase.label}${isPast ? ' (done)' : ''}`}
                                            >
                                                <span className="project-hub__phase-step">{isPast && !isActive ? '✓' : index + 1}</span>
                                                <phase.icon className="project-hub__phase-icon" />
                                                <span className="project-hub__phase-text">
                                                    <span className="project-hub__phase-label">{phase.label}</span>
                                                    <span className="project-hub__phase-hint">{PHASE_DESCRIPTIONS[phase.id]}</span>
                                                </span>
                                                {emphasised && <span className="project-hub__phase-dot" title="Key phase for this format" />}
                                            </button>
                                        </li>
                                    );
                                })}
                                {canOpenExportStep && (() => {
                                    const exportStep = stepPanelSteps.find((step) => step.id === EXPORT_STEP_ID);
                                    if (!exportStep) return null;
                                    return (
                                        <li key={EXPORT_STEP_ID}>
                                            <button
                                                type="button"
                                                onClick={() => { setChatOpen(false); onOpenWorkspace?.('EXPORT'); }}
                                                data-studio-action="project-phase:export"
                                                className={`project-hub__phase pw-step ${exportStep.done ? 'project-hub__phase--done' : ''}`}
                                                title={`Export: ${projectProgress.delivery.label}. Opens the Export page.`}
                                                aria-label={`Step ${exportStep.number}: Export${exportStep.done ? ' (done)' : ''}`}
                                            >
                                                <span className="project-hub__phase-step">{exportStep.done ? '✓' : exportStep.number}</span>
                                                <ExportIcon className="project-hub__phase-icon" />
                                                <span className="project-hub__phase-text">
                                                    <span className="project-hub__phase-label">Export</span>
                                                    <span className="project-hub__phase-hint">{projectProgress.delivery.label} · opens Export</span>
                                                </span>
                                            </button>
                                        </li>
                                    );
                                })()}
                            </ol>

                            <div className={`pw-x project-hub__next ${nextReadinessItem ? 'project-hub__next--attention' : 'project-hub__next--ready'}`}>
                                <div className="project-hub-kicker">{nextReadinessItem ? 'Next step' : 'Ready to produce'}</div>
                                <div className="project-hub__next-title">{nextReadinessItem ? nextReadinessItem.label : 'Foundation is ready'}</div>
                                <p className="project-hub__next-text">
                                    {nextReadinessItem
                                        ? nextReadinessItem.detail
                                        : nextPhase
                                            ? `Continue with ${nextPhase.label}.`
                                            : 'Review the final pass or export when the cut is ready.'}
                                </p>
                                <div className="project-hub__next-actions">
                                    {nextReadinessItem?.onAction && (
                                        <button type="button" className="app-button app-primary text-xs" onClick={nextReadinessItem.onAction}>
                                            {nextReadinessItem.actionLabel}
                                        </button>
                                    )}
                                    {nextPhase && (
                                        <button type="button" className="app-button app-tertiary text-xs" onClick={() => setActivePhase(nextPhase.id)}>
                                            Open {nextPhase.label}
                                        </button>
                                    )}
                                </div>
                            </div>

                            <details className="project-hub__checklist pw-x">
                                <summary>Setup checklist · {readinessItems.filter((item) => item.complete).length}/{readinessItems.length}</summary>
                                <ul role="list">
                                    {readinessItems.map((item) => (
                                        <li key={item.id}>
                                            <button type="button" className={`project-hub__check ${item.complete ? 'project-hub__check--done' : ''}`} onClick={item.onAction} disabled={!item.onAction}>
                                                <span className="project-hub__check-state">{item.complete ? '✓' : '○'}</span>
                                                <span className="project-hub__check-text">
                                                    <span>{item.label}</span>
                                                    <small>{item.complete && !/no image yet/.test(item.detail) ? 'Ready' : item.detail}</small>
                                                </span>
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            </details>

                            {(getProductionFormat(storyBible.productionFormat).tips.length > 0 || formatSuggestionLines(getProductionFormat(storyBible.productionFormat)).length > 0) && (
                                <details className="project-hub__tips pw-x">
                                    <summary>Tips for {getProductionFormat(storyBible.productionFormat).label}</summary>
                                    <ul>
                                        {[...getProductionFormat(storyBible.productionFormat).tips, ...formatSuggestionLines(getProductionFormat(storyBible.productionFormat))].map((tip) => <li key={tip}>{tip}</li>)}
                                    </ul>
                                </details>
                            )}

                            {!teamMode && allowedPhaseIds.includes('team') && (
                                <div className="project-hub__tools pw-x">
                                    <button type="button" className={`app-button app-tertiary text-xs ${activePhase === 'team' ? 'is-active' : ''}`} onClick={() => setActivePhase('team')}>Team &amp; sync</button>
                                </div>
                            )}
                        </aside>

                        {chatOpen && chatPanel && (
                            <section className="project-hub__chat" aria-label="Project AI chat">{chatPanel}</section>
                        )}

                        <header className="project-hub__phase-head">
                            <div>
                                <div className="project-hub-kicker">{isToolPhase && activeToolParent ? `${getPhaseLabel(activeToolParent)} · tool` : `Step ${currentPhaseIndex + 1} of ${stepTotal}`}</div>
                                <h3>{activePhaseLabel}</h3>
                                <p>{PHASE_DESCRIPTIONS[activePhase]}</p>
                            </div>
                            <div className="project-hub__phase-nav">
                                {isToolPhase && activeToolParent ? (
                                    <button type="button" className="toolbar-button" onClick={() => setActivePhase(activeToolParent)}>‹ Back to {getPhaseLabel(activeToolParent)}</button>
                                ) : (
                                    <>
                                        {currentPhaseIndex > 0 && (
                                            <button type="button" className="toolbar-button" onClick={() => setActivePhase(phases[currentPhaseIndex - 1].id as ProductionPhase)}>‹ {phases[currentPhaseIndex - 1].label}</button>
                                        )}
                                        {nextPhase && (
                                            <button type="button" className="toolbar-button toolbar-button--text" onClick={() => setActivePhase(nextPhase.id)}>{nextPhase.label} ›</button>
                                        )}
                                        {!nextPhase && canOpenExportStep && (
                                            <button type="button" className="toolbar-button toolbar-button--text" onClick={() => onOpenWorkspace?.('EXPORT')}>Export ›</button>
                                        )}
                                    </>
                                )}
                            </div>
                        </header>


                        {/* Library Phase */}
                        {/* Script Phase */}
                        {(activePhase === 'script' || activePhase === 'worldbuilding') && <h1 className="sr-only">{activePhase === 'script' ? 'Script' : 'World'}</h1>}
                        {activePhase === 'script' && (
                            <ScriptPhase {...{ addPreset, applyPackageToSetup, apiKeyReady, autoLinkMoodboardToConcept, cameraPresetId, canAnalyzeScript, canGenerateScript, canUseSceneWall, directorPersona, directorPersonaMeta, directorPersonaPromptOverride, directorPersonas, editInstruction, handleAnalyzeScript, handleAnalyzeScriptQuality, handleAppendBeat, handleApplyPersonaPreset, handleApplyScriptDoctor, handleApproveMoodboardLink, handleDeletePersonaPreset, handleEditScriptSelection, handleGenerateScript, handleLoadPersonaPreset, handleMoodboardClear, handleMoodboardRemove, handleMoodboardUpload, handleOneClickSceneWallPdfImport, handlePdfMoodboardExtract, handleRejectMoodboardLink, handleSavePersonaPreset, handleScriptImageUpload, handleScriptSelect, handleScriptUpload, handleSuggestNextBeats, isApplyingScriptDoctor, LENS_PRESETS, lensPresetId, moodboardFileInputRef, moodboardItems, moodboardLinkProgress, moodboardLinkReport, moodboardLinkSummary, onChangeSceneWallState, pdfMoodboardInputRef, personaImportError, personaImportOpen, personaImportText, personaPresetCameraId, personaPresetLensId, personaPresetLightingId, personaPresetName, personaPresetPersonaId, personaPresets, plotSuggestions, references, sceneWallState, scriptDoctorPreview, scriptDoctorStatus, scriptFileInputRef, scriptGenerationPrompt, scriptImageInputRef, scriptInputMode, scriptLength, scriptReport, scriptSceneWallPdfInputRef, scriptTextAreaRef, scriptWritingMode, selectedScriptText, setDirectorPersona, setDirectorPersonaPromptOverride, setEditInstruction, setPersonaImportError, setPersonaImportOpen, setPersonaImportText, setPersonaPresetCameraId, setPersonaPresetLensId, setPersonaPresetLightingId, setPersonaPresetName, setPersonaPresetPersonaId, setPlotSuggestions, setReferences, setScriptGenerationPrompt, setScriptInputMode, setScriptLength, setScriptReport, setScriptWritingMode, setShotPrompts, setShowEditPopup, setShowMoodboard, setShowPresets, setStoryBible, setStyleTab, setVisualStyle, shotPrompts, showEditPopup, showMoodboard, showPresets, storyBible, styleLock, styleSuggestions, styleTab, updateBible, visualStyle, worldLook }} />
                        )}

                        {activePhase === 'team' && (
                            <TeamPhase {...{ activeChatThreadId, activeProfileName, addCollaborator, addMeetingLink, addStorageLink, canSelectSyncFolder, chatAttachments, chatFileInputRef, chatMessage, chatMessages, collaborators, formatMeetingProvider, formatStorageProvider, handleChatAttachmentUpload, handlePickSyncFolder, handleSelectChatThread, handleSendChatMessage, handleSyncProviderChange, insertMention, isInSyncRoot, isSyncConfigured, meetingLabel, meetingLinks, meetingProvider, meetingUrl, mentionSuggestions, newCollaboratorName, newCollaboratorRole, onPullFromCloud, onPushToCloud, onReloadProject, projectCollaboration, projectPath, projectSync, removeChatAttachment, removeCollaborator, removeMeetingLink, removeStorageLink, renderChatMessageBody, setChatMessage, setMeetingLabel, setMeetingProvider, setMeetingUrl, setNewCollaboratorName, setNewCollaboratorRole, setProjectSync, setStorageLabel, setStorageProvider, setStorageUrl, shotPrompts, storageLabel, storageLinks, storageProvider, storageUrl, syncProviderLabel, syncStatus, updateCollaborator }} />
                        )}

                        {/* Project Setup (plan 100): the settings that the pipeline pages share */}
                        {activePhase === 'setup' && (
                            <SetupPhase
                                projectPath={projectPath}
                                storyBible={storyBible}
                                updateBible={updateBible}
                                references={references}
                                shotPrompts={shotPrompts}
                                hasScript={Boolean(storyBible.script?.trim())}
                                uiPrefsScope={uiPrefsScope}
                                setActivePhase={setActivePhase}
                                referenceImageModel={referenceImageModel} setReferenceImageModel={setReferenceImageModel}
                                marketingImageModel={marketingImageModel} setMarketingImageModel={setMarketingImageModel}
                                videoModel={videoModel} setVideoModel={setVideoModel}
                                imageSize={imageSize} setImageSize={setImageSize}
                                referenceAspectRatio={referenceAspectRatio} setReferenceAspectRatio={setReferenceAspectRatio}
                                videoDurationSeconds={videoDurationSeconds} setVideoDurationSeconds={setVideoDurationSeconds} onSecondsImported={() => { importedSecondsRef.current = 'fresh'; }}
                                getVideoDurationConfig={getVideoDurationConfig}
                                visualStyle={visualStyle} setVisualStyle={setVisualStyle}
                                useGeminiContextMemory={useGeminiContextMemory} setUseGeminiContextMemory={setUseGeminiContextMemory}
                                useStoryboardContinuityAutoRefine={useStoryboardContinuityAutoRefine} setUseStoryboardContinuityAutoRefine={setUseStoryboardContinuityAutoRefine}
                                useFilmingContinuityAutoRefine={useFilmingContinuityAutoRefine} setUseFilmingContinuityAutoRefine={setUseFilmingContinuityAutoRefine}
                                visionReviewSelection={visionReviewSelection} setVisionReviewSelection={setVisionReviewSelection} visionReviewDefault={visionReviewDefault} setVisionReviewDefault={setVisionReviewDefault}
                                rankingSelection={rankingSelection} setRankingSelection={setRankingSelection} rankingDefault={rankingDefault} setRankingDefault={setRankingDefault}
                                builtInValues={setupBuiltInValues()}
                                setupPrefs={setupPrefs}
                                updateSetupPrefs={updateSetupPrefs}
                                onRunAutonomous={onRunAutonomous}
                                onShrinkPictures={async (target) => {
                                    const { shrinkPicture } = await import('../services/pictureShrink');
                                    let changed = 0;
                                    const cache = new Map<string, string>();
                                    const shrink = async (url?: string | null) => {
                                        if (!url) return url;
                                        if (cache.has(url)) return cache.get(url);
                                        const next = await shrinkPicture(url, target).catch(() => url);
                                        if (next !== url) changed += 1;
                                        cache.set(url, next);
                                        return next;
                                    };
                                    const nextShots = await Promise.all(shotPrompts.map(async (shot) => ({
                                        ...shot,
                                        imageUrl: (await shrink(shot.imageUrl)) ?? shot.imageUrl,
                                        startFrameUrl: (await shrink(shot.startFrameUrl)) ?? shot.startFrameUrl,
                                        endFrameUrl: (await shrink(shot.endFrameUrl)) ?? shot.endFrameUrl,
                                    })));
                                    const nextReferences = await Promise.all(references.map(async (reference) => ({ ...reference, imageUrl: (await shrink(reference.imageUrl)) ?? reference.imageUrl })));
                                    if (changed > 0) { setShotPrompts(nextShots); setReferences(nextReferences); }
                                    return changed;
                                }}
                                onSendPicturesToUpscale={onSendPicturesToUpscale}
                                onOpenProjects={onOpenWorkspace ? () => onOpenWorkspace('PROJECTS') : undefined}
                                autonomousLocked={autonomousLocked}
                            />
                        )}

                        {/* Worldbuilding Phase */}
                        {activePhase === 'worldbuilding' && (
                            <WorldbuildingPhase {...{ backFromWorldbuildingPhase, conceptLandingPhase, getPhaseLabel, lookTools, nextFromWorldbuildingPhase, references, setActivePhase, storyBible, updateBible }} />
                        )}


                        {/* Director Phase */}
                        {activePhase === 'director' && (
                            <DirectorPhase {...{ activeDirectorSnapshotId, apiKeyReady, applyDirectorTranscriptToScript, canRunDirector, detectedScriptSceneCount, directorAudioInputRef, directorAudioSourceName, directorAudioStatus, directorAudioTranscript, directorPersona, directorPersonas, directorPlanInputRef, directorSceneListInput, directorSceneRangeEnd, directorSceneRangeStart, directorSceneScope, directorSceneSelectionEnabled, directorSceneTargetMode, directorSnapshotName, directorStoryboardSnapshots, directorTreatment, handleApplyDirectorToStoryboard, handleDeleteDirectorSnapshot, handleDirectorAudioUpload, handleDirectorPlanImport, handleLoadDirectorSnapshot, handleRunDirector, handleSaveCurrentDirectorSnapshot, handleUseMissingShotSceneScope, isDirecting, isDirectorAudioTranscribing, missingStoryboardSceneNumbers, setActiveDirectorSnapshotId, setDirectorAudioSourceName, setDirectorAudioStatus, setDirectorAudioTranscript, setDirectorPersona, setDirectorSceneListInput, setDirectorSceneRangeEnd, setDirectorSceneRangeStart, setDirectorSceneTargetMode, setDirectorSnapshotName, setDirectorTreatment, setIsDirectorVoiceOpen, updateBible }} />
                        )}

                        {/* Concept Phase */}
                        {activePhase === 'concept' && (
                            <ConceptPhase {...{ addAgeVariant, addCustomEnvironmentCoverageZone, AGE_PRESETS, angleImageModel, angleSameLabel, appendGarmentPieceReferenceFiles, appendOutfitReferenceFiles, applyReferenceVersion, askAgentToBuildEnvironment, canGenerateConcepts, canGenerateStoryboard, charactersMissingBase, charactersMissingOutfits, conceptBatch, conceptBatchItems, conceptBrandingSubtab, conceptCharacterSubtab, conceptEntityTab, conceptEnvironmentSubtab, conceptPropSubtab, customCoverageZoneDrafts, ensureReferencePrompt, environment3dEngine, environmentWorldModel, environmentWorldModelOptions, fileToDataUrl, finalizeReferenceImage, finalReferencePrompt, generateAgeVariant, generateAllAgeVariants, generateReferenceImageWithAngles, handleBuildEnvironment3d, handleError, handleGenerateAllCharacterAges, handleGenerateAllCharacterAngles, handleGenerateAllCharacterBases, handleGenerateAllCharacterOutfits, handleGenerateAllPrompts, handleGenerateAllReferenceAngles, handleGenerateCharacterOutfits, handleGenerateCharacterProfile, handleGenerateCharacterSwimsuitBase, handleGenerateEnvironmentWorld, handleGenerateOutfitAngles, handleGenerateOutfitGarmentPiece, handleGenerateReferenceAngles, handleGenerateStoryboard, handleReferenceUpload, handleRegenerateOutfitImage, imagePromptBrief, imageSize, isLoading: isLoading || conceptRun.running, isMultiAngleModel, isReferenceModelDropdownOpen, missingAgeCount, normalizeCoverageZoneLabel, onAskAssistant, onOpenWorkspace, onSendWorldMeshToSetDesign, openLibraryPicker, openRelightForReference, outfitImageModel, referenceAspectRatio, referenceImageModel, referenceLoraScale, referenceLoraUrl, referenceModelLabel, references, referenceStylePrompt, regenerateReferenceImage, removeAgeVariant, removeGarmentPieceReference, removeOutfitReference, sameAsImageModelLabel, setActiveCharacterSheetId, setActivePhase, setAngleImageModel, setConceptBrandingSubtab, setConceptCharacterSubtab, setConceptEntityTab: pickConceptEntityTab, setConceptEnvironmentSubtab, setConceptPropSubtab, setCustomCoverageZoneDrafts, setEnvironment3dEngine, setEnvironmentWorldModel, setFullResView, setGarmentPieceSelectedReference, setImageSize, setIsReferenceModelDropdownOpen, setOutfitImageModel, setReferenceAspectRatio, setReferenceImageModel, setReferenceLoraScale, setReferenceLoraUrl, setReferences, setVeoJobStatus, setVisualStyle, shotPrompts, storyBible, styleRefsButton, styleSuggestions, toggleEnvironmentCoverageZone, updateBible, updateCharacterOutfit, updateCharacterReference, updateReferenceFields, updateReferenceItem, upsertOutfitGarmentPiece, veoJobStatus }} />
                        )}

                        {/* Scene Wall Phase (Pro) */}
                        {activePhase === 'scene_wall' && canUseSceneWall && (
                            <SceneWallPhase {...{ handleDeepSyncSceneWallFromScript, handleGenerateSceneWallOutfits, handleOpenSceneInStoryboard, onChangeSceneWallState, onToggleSceneWallFeature, references, sceneWallCharacterRefs, sceneWallCharactersWithBaseImage, sceneWallEnabled, sceneWallState, setActivePhase, shotPrompts, storyBible }} />
                        )}

                        {/* Storyboard Phase */}
                        {activePhase === 'storyboard' && (
                            <StoryboardPhase {...{ activeAngleShotId, addReferenceSuggestions, alignShotToConcept, allowedPhaseIds, apiKeyReady, applyCameraLensToAllShots, applyShotVersion, batchSceneScope, buildShotVersionList, burstSceneNumber, burstScenes, burstShotNumber, cameraPresetId, canGenerateFilming, canGenerateStoryboard, canRunDirector, canUseSceneWall, collaborativeLocks, directingScene, directorPersona, directorPersonaMeta, directorPersonas, directorSceneScope, effectiveSceneNumber, extraShotIdea, extraShotInsertAfter, extraShotSuggestions, focusedStoryboardShot, formatShotLabel, geminiContextShotId, getContinuitySuggestion, getOutfitLabelsForShot, getShotVoiceMatches, getWardrobeCandidatesForShot, handleAddConceptReferenceToShot, handleDirectScene, handleExportStoryboardPdf, handleGenerateExtraShot, handleGenerateOpenPose, handleGenerateShotImage, handleGenerateShotVideo, handleGenerateShotVoiceover, handleGenerateStoryboard, handleRegenerateShotAngle, handleSuggestGeminiContextForShot, handleSyncContextWithConceptAI, hubVoiceEndpoint, imageSize, isGeneratingExtraShot, isStoryboardModelDropdownOpen, isTextOnlyVideoModel, LENS_PRESETS, lensPresetId, openLibraryPicker, openRelightForShot, openShotCompare, previewStoryboardPrompt, previousShotMap, projectPath, pushUiStatus, referenceAspectRatio, referenceImageModel, referenceLoraScale, referenceLoraUrl, references, removeShotClipSound, renderPosePreset, renderSceneStrip, resolveOutfitSelectionsForShot, resolveShotEffectiveAspectRatio, resolveShotReferenceImages, resolveShotVoiceCharacter, saveShotBurstFrame, scriptSceneBlocks, selectedLensPreset, setActiveAngleShotId, setActiveInpaintShotId, setActivePhase, setBurstSceneNumber, setBurstShotNumber, setCameraPresetId, setCustomLensList, setError, setExtraShotIdea, setExtraShotInsertAfter, setFullResView, setHubVoiceEndpoint, setImageSize, setIsStoryboardModelDropdownOpen, setLensPresetId, setMediaItems, setReferenceAspectRatio, setReferenceImageModel, setReferenceLoraScale, setReferenceLoraUrl, setShotPersonaFilter, setShotPrompts, setStoryboardFocusShot, setUseGeminiContextMemory, setUseStoryboardContinuityAutoRefine, setVideoModel, shotPersonaFilter, shotPrompts, storyBible, storyboardBatch, storyboardBatchItems, storyboardSceneHasNoLinkedShots, storyboardVisibleShots, styleRefsButton, updateShotWardrobeSelection, useGeminiContextMemory, useStoryboardContinuityAutoRefine, videoModel }} />
                        )}

                        {/* Filming Phase */}
                        {activePhase === 'filming' && (
                            <FilmingPhase {...{ LENS_PRESETS, lensPresetId, previewFilmingPrompt, activeKlingPanelShotId, batchSceneScope, buildingKlingPanelShotIds, canAutoResolveFilmingMotionReference, canGenerateFilming, continuityPriorityRankMap, directorPersonaMeta, directorPersonas, filmingBatch, filmingBatchItems, filmingChain, filmingVisibleShots, focusedFilmingShot, formatContinuityStatusLabel, formatShotLabel, geminiContinuityReviewRunning, videoReviewRunningShots, handleReviewShotVideos, selectShotTake, appendToMotionPrompt, geminiFilmingContextShotId, getCameraMovementPreset, getContinuityReviewTone, getShotFrameGuideSourceUrl, getVideoDurationConfig, handleAttachExistingClip, handleAutofillKlingMultiFramePanel, handleBuildKlingMultiFramePanel, handleGenerateMotionPrompt, handleGenerateShotVideo, handleOpenKlingMultiFramePanel, handleRefilmContinuityPriorityShots, handleRunGeminiContinuityReview, handleSuggestGeminiFilmingContextForShot, isFilmingModelDropdownOpen, isKlingFalV3Model, isKlingFalVideoModel, isSeedanceStoryboardPanelModel, isTextOnlyVideoModel, klingAspectRatio, klingBindConceptElements, klingCfgScale, klingGenerateAudio, klingMultiFrameSourceMap, klingMultiFrameSourceShots, klingMultiPromptText, klingNegativePrompt, klingShotType, klingUseReferenceVideoForO3, klingVoiceIdsText, ltxAspectRatio, ltxCameraMotion, ltxFps, ltxGenerateAudio, normalizeKlingMultiFrameShotNumbers, projectPath, pushUiStatus, pVideoAspectRatio, pVideoDraftMode, pVideoFps, pVideoPromptUpsampling, referenceAspectRatio, references, removeShotClipSound, renderSceneStrip, requiresShotAudio, resolveShotEffectiveAspectRatio, resolveVideoDurationSeconds, resolveShotSeconds, setActivePhase, setError, setFilmingFocusShot, setFullResView, setIsFilmingModelDropdownOpen, setKlingAspectRatio, setKlingBindConceptElements, setKlingCfgScale, setKlingGenerateAudio, setKlingMultiPromptText, setKlingNegativePrompt, setKlingShotType, setKlingUseReferenceVideoForO3, setKlingVoiceIdsText, setLtxAspectRatio, setLtxCameraMotion, setLtxFps, setLtxGenerateAudio, setMediaItems, setPVideoAspectRatio, setPVideoDraftMode, setPVideoFps, setPVideoPromptUpsampling, setShotPersonaFilter, setShotPrompts, setStoryBible, setStoryboardFocusShot, setUseFilmingContinuityAutoRefine, setUseGeminiContextMemory, setVeoBindConceptElements, setVeoElementsText, setVideoDurationSeconds, setVideoModel, shotPersonaFilter, shotPrompts, storyBible, studioContext, updateBible, updateShotKlingMultiFrameSlot, useFilmingContinuityAutoRefine, useGeminiContextMemory, veoBindConceptElements, veoElementsText, videoDurationSeconds, videoModel, visionReviewDefault, visionReviewSelection, setVisionReviewDefault, setVisionReviewSelection, rankingDefault, rankingSelection, setRankingDefault, setRankingSelection }} />
                        )}



                        {activePhase === 'publishing' && (
                            <PublishingView storyBible={storyBible} setStoryBible={setStoryBible} projectPath={projectPath || undefined} projectName={storyBible.title || undefined} onEdit={() => setActivePhase('marketing')} onRemoveExtra={(id) => setStoryBible((prev) => ({ ...prev, extraDocuments: withoutExtraDocument(prev.extraDocuments, id) }))} />
                        )}

                        {activePhase === 'marketing' && (
                            <MarketingPhase {...{ apiKeyReady, generateMarketingImage, handleError, imageSize, marketingImageModel, references, sceneWallState, setImageSize, setMarketingImageModel, setStoryBible, shotPrompts, storyBible }} />
                        )}
                        {activePhase === 'review' && (
                            <ReviewPhase {...{ setActivePhase, canAnalyzeReview, canGenerateFilming, continuityPriorityQueue, continuityPriorityRankMap, continuityReviewedShots, continuityReviewStats, formatContinuityStatusLabel, formatShotLabel, geminiContinuityReviewRunning, getContinuityReviewTone, handleAnalyzeDraft, handleExportRoughCut, handleExportXml, handleRefilmContinuityPriorityShots, handleRunGeminiContinuityReview, reviewFeedback, setError, shotPrompts }} />
                        )}
                    </div>
                </div>
            </div>
            {pendingDirectorApply && (
                <div className="fixed inset-0 z-[80] bg-black/70 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="director-plan-preview-title">
                    <div className="app-dialog w-full max-w-4xl max-h-[min(46rem,calc(100vh-2rem))] flex flex-col overflow-hidden">
                        <div className="app-dialog__header">
                            <div>
                                <h3 id="director-plan-preview-title">Review shot-plan changes</h3>
                                <p>Nothing changes until you apply this validated preview.</p>
                            </div>
                            <button type="button" className="edit-text-btn edit-text-btn--outline" onClick={() => setPendingDirectorApply(null)}>Close</button>
                        </div>
                        <div className="app-dialog__body overflow-y-auto">
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-4">
                                <div className="project-stat"><strong>{pendingDirectorApply.shots.length}</strong><span>proposed shots</span></div>
                                <div className="project-stat"><strong>{pendingDirectorApply.replacedCount}</strong><span>existing affected</span></div>
                                <div className="project-stat"><strong>{pendingDirectorApply.preservedCount}</strong><span>media records preserved</span></div>
                                <div className="project-stat"><strong>{pendingDirectorApply.treatmentScenes.length || 'All'}</strong><span>scene coverage</span></div>
                            </div>
                            {pendingDirectorApply.replacedWithMedia > 0 && (
                                <div className="pk-alert pk-alert--info mb-3">{pendingDirectorApply.replacedWithMedia} affected existing shot{pendingDirectorApply.replacedWithMedia === 1 ? '' : 's'} contain frames or videos. Matching stable scene/shot slots keep their production media; unmatched items remain unchanged outside this coverage.</div>
                            )}
                            {pendingDirectorApply.ruleFindings.length > 0 && (
                                <div className="pk-alert pk-alert--info mb-3" data-automation-id="director.apply.rule-findings">
                                    <strong>{pendingDirectorApply.ruleFindings.length} camera note{pendingDirectorApply.ruleFindings.length === 1 ? '' : 's'} on this plan.</strong> They are warnings; you can still apply.
                                    <ul className="list-disc pl-5">{pendingDirectorApply.ruleFindings.map((finding) => <li key={`${finding.code}:${finding.text}`}>{finding.text} <span className="pk-chip">{finding.code}</span></li>)}</ul>
                                </div>
                            )}
                            <div className="space-y-2">
                                {pendingDirectorApply.shots.map((shot) => (
                                    <article key={`${shot.sceneNumber || 0}:${shot.sceneShotNumber || shot.shot}`} className="settings-provider">
                                        <div className="settings-provider__head">
                                            <div className="settings-provider__name"><strong>{shot.shotLabel || `Shot ${shot.shot}`}</strong><span className="pk-chip">{shot.shotTypePresetId || 'shot'}</span></div>
                                        </div>
                                        <p>{shot.description}</p>
                                        <p className="pk-hint">{shot.prompt}</p>
                                        {(shot.imageUrl || shot.videoUrl) && <span className="model-capability-status">Existing {shot.videoUrl ? 'video' : 'frame'} retained</span>}
                                    </article>
                                ))}
                            </div>
                        </div>
                        <div className="app-dialog__footer">
                            <button type="button" className="edit-text-btn edit-text-btn--outline" onClick={() => setPendingDirectorApply(null)}>Keep current plan</button>
                            {(pendingDirectorApply.mergedFromPlan ? ['keep', 'plan'] as const : ['keep'] as const).map((choice) => (
                                <button key={choice} type="button" className={choice === 'keep' ? 'app-button app-primary' : 'edit-text-btn edit-text-btn--outline'} onClick={() => {
                                    setShotPrompts(choice === 'plan' ? pendingDirectorApply.mergedFromPlan! : pendingDirectorApply.merged);
                                    if (pendingDirectorApply.scoped && pendingDirectorApply.treatmentScenes.length > 0) selectScene(pendingDirectorApply.treatmentScenes[0]);
                                    setPendingDirectorApply(null);
                                    setActivePhase('storyboard');
                                }}>{!pendingDirectorApply.mergedFromPlan ? 'Apply validated plan' : choice === 'keep' ? 'Apply, keep my settings' : 'Apply, use the new plan'}</button>
                            ))}
                        </div>
                    </div>
                </div>
            )}
            <ShotInpaintModal
                shot={activeInpaintShot}
                onClose={() => setActiveInpaintShotId(null)}
                onApply={(url, shotId) => setShotPrompts(prev => prev.map(s => s.shot === shotId ? { ...s, ...applyShotVersion(s, url, null) } : s))}
            />
            {activeRelight && (
                <RelightModal
                    isOpen={!!activeRelight}
                    imageUrl={activeRelight.imageUrl}
                    title={activeRelight.title}
                    model={relightModel}
                    presetId={relightPresetId}
                    directionId={relightDirectionId}
                    intensity={relightIntensity}
                    softness={relightSoftness}
                    color={relightColor}
                    environment={relightEnvironment}
                    notes={relightNotes}
                    status={relightStatus}
                    isRunning={relightIsRunning}
                    onModelChange={setRelightModel}
                    onPresetChange={setRelightPresetId}
                    onDirectionChange={setRelightDirectionId}
                    onIntensityChange={setRelightIntensity}
                    onSoftnessChange={setRelightSoftness}
                    onColorChange={setRelightColor}
                    onEnvironmentChange={setRelightEnvironment}
                    onNotesChange={setRelightNotes}
                    onClose={() => {
                        setActiveRelight(null);
                        setRelightStatus(null);
                    }}
                    onApply={handleRelightApply}
                    onViewFull={(url, title) => setFullResView({ url, title })}
                />
            )}
            {compareState && compareShot && compareVersions.length > 1 && (
                <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-6">
                    <div className="w-full max-w-6xl bg-panel border border-line-strong rounded-2xl shadow-2xl overflow-hidden">
                        <div className="flex items-center justify-between px-4 py-3 border-b border-line">
                            <div>
                                <h3 className="text-lg font-bold text-fg">Compare Versions — Shot {compareShot.shot}</h3>
                                <p className="text-xs text-fg-muted">Pick two versions to compare side by side.</p>
                            </div>
                            <div className="flex items-center gap-2">
                                <button
                                    onClick={() => setCompareState(prev => prev ? {
                                        ...prev,
                                        leftIndex: prev.rightIndex,
                                        rightIndex: prev.leftIndex,
                                    } : prev)}
                                    className="text-xs text-fg bg-card hover:bg-raised px-3 py-1 rounded"
                                >
                                    Swap
                                </button>
                                <button
                                    onClick={() => setCompareState(null)}
                                    className="text-xl text-fg-muted hover:text-fg"
                                >
                                    &times;
                                </button>
                            </div>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-0">
                            <div className="p-4 border-b md:border-b-0 md:border-r border-line space-y-3">
                                <div className="flex items-center justify-between">
                                    <select
                                        value={compareLeftIndex}
                                        onChange={(e) => setCompareState(prev => prev ? { ...prev, leftIndex: Number(e.target.value) } : prev)}
                                        className="bg-card text-fg text-xs font-semibold py-1 px-2 rounded"
                                    >
                                        {compareVersions.map((_, index) => (
                                            <option key={`left-${index}`} value={index}>
                                                Version {index + 1}{compareShot.selectedVersionIndex === index ? ' (current)' : ''}
                                            </option>
                                        ))}
                                    </select>
                                    <div className="flex items-center gap-2">
                                        <button
                                            onClick={() => {
                                                if (!compareLeftUrl) return;
                                                setShotPrompts(prev => prev.map(s => s.shot === compareShot.shot ? {
                                                    ...s,
                                                    ...applyShotVersion(s, compareLeftUrl),
                                                } : s));
                                            }}
                                            className="text-[10px] text-success hover:text-success font-semibold"
                                        >
                                            Set Current
                                        </button>
                                        {compareLeftUrl && (
                                            <button
                                                onClick={() => setFullResView({ url: compareLeftUrl, title: `Shot ${compareShot.shot} v${compareLeftIndex + 1}` })}
                                                className="text-[10px] text-accent hover:text-accent font-semibold"
                                            >
                                                Full View
                                            </button>
                                        )}
                                    </div>
                                </div>
                                <div className="bg-black rounded-lg overflow-hidden border border-line">
                                    {compareLeftUrl ? (
                                        <img src={compareLeftUrl} className="w-full h-full object-contain" />
                                    ) : (
                                        <div className="h-64 flex items-center justify-center text-fg-subtle">No image</div>
                                    )}
                                </div>
                            </div>
                            <div className="p-4 space-y-3">
                                <div className="flex items-center justify-between">
                                    <select
                                        value={compareRightIndex}
                                        onChange={(e) => setCompareState(prev => prev ? { ...prev, rightIndex: Number(e.target.value) } : prev)}
                                        className="bg-card text-fg text-xs font-semibold py-1 px-2 rounded"
                                    >
                                        {compareVersions.map((_, index) => (
                                            <option key={`right-${index}`} value={index}>
                                                Version {index + 1}{compareShot.selectedVersionIndex === index ? ' (current)' : ''}
                                            </option>
                                        ))}
                                    </select>
                                    <div className="flex items-center gap-2">
                                        <button
                                            onClick={() => {
                                                if (!compareRightUrl) return;
                                                setShotPrompts(prev => prev.map(s => s.shot === compareShot.shot ? {
                                                    ...s,
                                                    ...applyShotVersion(s, compareRightUrl),
                                                } : s));
                                            }}
                                            className="text-[10px] text-success hover:text-success font-semibold"
                                        >
                                            Set Current
                                        </button>
                                        {compareRightUrl && (
                                            <button
                                                onClick={() => setFullResView({ url: compareRightUrl, title: `Shot ${compareShot.shot} v${compareRightIndex + 1}` })}
                                                className="text-[10px] text-accent hover:text-accent font-semibold"
                                            >
                                                Full View
                                            </button>
                                        )}
                                    </div>
                                </div>
                                <div className="bg-black rounded-lg overflow-hidden border border-line">
                                    {compareRightUrl ? (
                                        <img src={compareRightUrl} className="w-full h-full object-contain" />
                                    ) : (
                                        <div className="h-64 flex items-center justify-center text-fg-subtle">No image</div>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}
            {activeCharacter && (
                <CharacterSheetModal
                    character={activeCharacter}
                    onMakeSheetPicture={handleMakeSheetPicture}
                    onClose={() => setActiveCharacterSheetId(null)}
                    onUpdate={updateReferenceFields}
                    onUpdateOutfit={updateCharacterOutfit}
                    onGenerateOutfits={handleGenerateCharacterOutfits}
                    onGenerateSwimsuitBase={handleGenerateCharacterSwimsuitBase}
                    onRegenerateOutfit={handleRegenerateOutfitImage}
                    onGenerateCharacterAngles={handleGenerateCharacterAngles}
                    onGenerateOutfitAngles={handleGenerateOutfitAngles}
                    onViewFull={(url, title) => setFullResView({ url, title })}
                    showCameraControls={isMultiAngleModel}
                    outfitModel={outfitImageModel}
                    onOutfitModelChange={setOutfitImageModel}
                    outfitSameLabel={sameAsImageModelLabel}
                    angleModel={angleImageModel}
                    onAngleModelChange={setAngleImageModel}
                    angleSameLabel={angleSameLabel}
                    sheetModel={sheetImageModel}
                    onSheetModelChange={setSheetImageModel}
                    onGenerateSheet={handleGenerateCharacterSheet}
                    clayModel={clayImageModel}
                    onClayModelChange={setClayImageModel}
                    onCreatureStep={handleCreatureStep}
                    otherCharacterNames={references.filter((ref) => ref.type === 'character' && ref.id !== activeCharacter.id && ref.name.trim()).map((ref) => ref.name)}
                />
            )}
            {fullResView && (
                <FullResModal
                    url={fullResView.url}
                    title={fullResView.title}
                    onClose={() => setFullResView(null)}
                />
            )}
            <LibraryPickerModal
                isOpen={libraryPicker.isOpen}
                assets={filteredLibraryAssets}
                isLoading={libraryStatus === 'loading'}
                error={libraryStatus === 'error' ? libraryError : null}
                search={librarySearch}
                onSearch={setLibrarySearch}
                onSelect={handleLibrarySelect}
                onClose={closeLibraryPicker}
            />
            {isDirectorVoiceOpen && (
                <LiveConversation
                    apiKeyReady={apiKeyReady}
                    onClose={() => setIsDirectorVoiceOpen(false)}
                    systemInstruction={directorLiveSystemInstruction}
                />
            )}
        </div>
    );
};

export default ProjectHubWorkspace;
