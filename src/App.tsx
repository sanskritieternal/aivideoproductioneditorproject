
import { copyCardFor, nameTaken } from './services/reuseCard';
import { modelMayApprove, userMessageSerial } from './services/agentCall';
import { forgetKept } from './services/pageDrafts';
import { storageKeyFor } from './workspaces/fusion-shared/compPersist';
import { formatDayTime } from './utils/formatDay';
import { draftProjectKey, setDraftProject } from './services/pageDrafts';
import { runState } from './services/runStatus';
import { LIKENESS_ANSWERS, checkLikeness } from './services/aiChange';
import { setPriceRates } from './services/priceLine';
import { GEMINI_MODEL } from './data/modelLifecycle';
import { OMNI_DURATIONS, omniSeconds } from './services/geminiInteractions';
import { photoEditor } from './workspaces/photo-pro/editorStore';
import { photoDocs } from './workspaces/photo-pro/photoDocs';
import { rememberDesign, replaceQuestion } from './services/designUndo';
import { SAVE_SOON_EVENT, SNAPSHOT_EVENT, requestProjectSnapshot, requestSaveSoon, type SnapshotRequest } from './services/saveSoon';
import { isSvgPicture } from './services/convertToSvg';
import ProjectHistoryDialog from './components/ProjectHistoryDialog';
import MediaHealthDialog from './components/MediaHealthDialog';
import { bindBulkQueueToProject } from './services/bulkQueue';
import { getBulkRunState, stopBulkQueue } from './services/bulkQueueRunner';
import { setCheckpointMirror } from './services/batchRun';
import { CHECKPOINTS_LOADED_EVENT, attachCheckpointFile } from './services/projectQueueFiles';
import { reconcileShotTracking } from './services/shotIdentity';
import { resolveSourceEditTrack } from './workspaces/cut-pro/sourceEditTrack';
import { reconcileReferenceLinks, referenceNameMap, type ReferenceNames } from './services/referenceLinks';
import { sourceSeconds } from './services/clipLength';
import { dragStepKey } from './services/dragStep';
import { remapLinkedShotNumbers, remapReviewShotLinks, remapPrevisShotNumbers, shotNumberChanges } from './services/shotLinks';
import { waitUntil } from './utils/waitUntil';
import { FAL_VIDEO_CATALOG } from './services/falVideoCatalog';
import { isCustomVideoAdapterReady } from './services/customVideoAdapter';
import React, { useState, useEffect, useCallback, useRef, useMemo, lazy, Suspense } from 'react';
import {
    Workspace,
    MediaItem,
    TimelineClip,
    TimelineTrack,
    EffectType,
    Effect,
    ReferenceItem,
    StoryBible,
    ProjectCollaboration,
    ProjectCollaborationPresence,
    ProjectCollaborativeLock,
    ProjectCollaborator,
    ProjectSyncConfig,
    ScriptLength,
    ShotPrompt,
    StudioAgentApprovalMode,
    StudioAgentApprovalBundle,
    StudioAgentApprovalRequest,
    StudioAgentCapabilityId,
    StudioAgentControlMode,
    StudioAgentSnapshot,
    StudioAgentTask,
    WaveformCache,
    TransitionType,
    EditPlan,
    EditPlanApplyResult,
    EditPlanOperation,
    EditPlanPreview,
    EditPlanTextPosition,
    EditPlanClipSnapshot,
    AgentApplyBatchSummary,
    AgentReviewPassResult,
    Keyframe,
    ClipEffectLayer,
    User,
    RecentProject,
    AvatarProfile,
    NeurocinematicsAnalysisResult,
    UserProfile,
    ReviewData,
    ReviewFeedback,
    NamingTemplate,
    UsageLedger,
    CostSettings,
    CostRate,
    UsageKind,
    UsageProvider,
    Theme,
    ShortcutMap,
    ShortcutAction,
    NodeGraphState,
    DesignCanvasState,
    SetDesignState,
    WorldGenerationState,
    SetDesignAsset,
    SceneMapState,
    SceneWallState,
    SubtitleWordTiming,
    TitleMotionPreset,
} from './types';
import { useHistoryState } from './hooks/useHistoryState';
import { selectAppHistoryDomain, type AppHistoryDomain } from './utils/appHistoryDomain';
import { setActiveFrameRate, subscribeFrameRate } from './utils/timecode';
import { setProjectAudioPolicies, subscribeAudioPolicies } from './services/audioPolicy';
import { setProjectMusicSources, subscribeMusicSources } from './services/musicSource';
import { setContinuityOverrides, subscribeContinuityOverrides } from './services/continuityDefects';
import Header from './components/Header';
import PresenceBar from './components/PresenceBar';
import RemoteCursorOverlay from './components/RemoteCursorOverlay';
import StudioAgentStrip from './components/StudioAgentStrip';
import AppSidebar from './components/AppSidebar';
import { resolveWorkspaceNav } from './config/workspaceNav';
import { hueOfWorkspace } from './config/pageColour';
import { STUDIO_AGENT_STATUS_STYLES } from './components/StudioAgentStrip';
import ActivityCenter from './components/ActivityCenter';
import { useTaskCenter } from './hooks/useTaskCenter';
import { useAgentTaskBridge } from './hooks/useAgentTaskBridge';
import { estimateProgress, setTaskCenterContext, startTask, summarizeTasks } from './services/taskCenter';
import { createLateResults, hasPendingWork, mediaKeeper, projectSerial, type LateResults, type ProjectOwner } from './services/lateResults';
import { writeLateResults } from './services/lateResultsWrite';
import { useBackgroundRuns } from './hooks/useBackgroundRuns';
import { runBridge } from './services/runBridge.ts';
import { setAssistantHost } from './services/assistantRunner';
import { useRemoteAutonomous } from './hooks/useRemoteAutonomous';
import { savedParts, writeSavedParts } from './services/lateResultsWrite';
import { samePath as sameFolder } from './services/runEditor.ts';
import RunBanner from './components/RunBanner';
import { hasRunningBatch, holdBatchesOf } from './hooks/useBatchRun';
import { getConceptRun } from './services/conceptRun';
import { getRunningShotKeys } from './services/shotRunControl';
import { applyFolderChoice, decideClose, hasAddedWork, withRecentProject, type CloseAnswer } from './services/projectSafety';
import { REMOVED_NOTICE_KEY, chooseAction, confirmAction, dismissNoticesByKey, getPendingConfirmations, notify } from './services/appDialogs';
import { setRunBudget, setSpendAsker, setSpendProject } from './services/spendGuard';
import { PAID_PROJECT_TOOLS, gatePaidTool } from './mcp/paidApproval';
import WorkspaceErrorBoundary from './components/WorkspaceErrorBoundary';
import { earlierRoughCutClips, replaceRoughCutClips, roughCutShotOf } from './services/roughCutReplace';
import AppDialogHost from './components/AppDialogHost';
import WordReviewHost from './components/WordReviewHost';
import MusicChoiceDialog from './components/MusicChoiceDialog';
import GuideSyncPrompt from './components/GuideSyncPrompt';
import KitAutoWriter from './workspaces/script-generator/KitAutoWriter';
import { SelectSearchEnhancer } from './components/SelectSearchEnhancer';
import ApiKeyModal, { type SettingsSection } from './components/ApiKeyModal';
import OnboardingModal from './components/OnboardingModal';
import FloatingActionButton from './components/FloatingActionButton';
import AIAssistant from './components/AIAssistant';
import { registerStudioTools } from './services/localAgentsService';
import { setCurrentProjectTextOverride } from './services/pipelineTextService';
import { calculateProjectProgress } from './services/projectProgress';
import { getExportState } from './workspaces/export-pro/exportStore';
import { useSceneMapBridge } from './shotdesigner/useSceneMapBridge';
import { connectSetDesignHistory, connectSetDesignSelection } from './shotdesigner/setDesignSelectionSync';
import { createProjectAgentExecutor, describeAgentTool, loadImageAsJpeg, PROJECT_AGENT_TOOL_DECLARATIONS, type ProjectAgentState } from './services/projectAgentTools';
import { pollUntilReady } from './services/pollUntilReady';
import { measureImageFrame } from './services/filmLookDriftBrowser';
import { onStudioConnectActivity } from './services/studioConnectService';
import LiveConversation from './components/LiveConversation';
import type { ProjectHubStudioAutomationBindings } from './workspaces/ProjectHubWorkspace';
import { normalizeMarkers, type SequenceMarker } from './workspaces/edit-pro/markers';
import { freeAudioTrack } from './workspaces/cut-pro/editOps';
import { linkedPartners, splitLinkedClips } from './workspaces/edit-pro/editOps';
import { isLinkedSelectionEnabled } from './workspaces/edit-pro/linkedSelection';
import { collectStudioTools, subscribeStudioToolModules, type StudioState, type StudioToolContext } from './mcp/toolModules';
import type { AnalysisExtra } from './mcp/projectExtras';
import { setWorkspaceGate } from './mcp/liveCommands';

// MCP tool modules (src/mcp/modules/*Tools.ts) register themselves on import and are
// published to the "ai-video-studio" MCP server next to the assistant tools.
import.meta.glob('./mcp/modules/*Tools.ts', { eager: true });
import { makeUpscaleBatchSeed, makeUpscaleSeed, type UpscaleSeed } from './config/upscaleHandoff';
import type { PrevisState } from './previs/types.ts';
import { withLipSyncTake } from './services/shotTakes';
import type { SwapSeed } from './workspaces/avatar/SwapTab';
import { EMPTY_CUE_TIMELINE_STATE, type CueTimelineState } from './cueTimeline/types.ts';
import { EMPTY_CHOREOGRAPHY_STATE, type ChoreographyState } from './choreography/types.ts';
import { EMPTY_AUTEUR_SCRIPT_STATE, type AuteurScriptState } from './auteurScript/types.ts';
import { libraryEntryNamed, saveIntoLibrary, selectLibraryScript } from './series/auteurSave.ts';

/** Pages that edit the shared sequence and therefore share the editor shortcuts. */
const EDITOR_PAGE_WORKSPACES: Workspace[] = ['EDIT', 'TRIM', 'POST', 'COMPOSITING'];
/** Pages whose body draws no heading of its own (plan 96 leftovers, L-31): the shell adds a hidden one, so every page has exactly one h1. */
const PAGES_WITHOUT_OWN_HEADING: ReadonlySet<Workspace> = new Set<Workspace>(['EDIT', 'PHOTO', 'UPSCALE', 'COMPOSITING', 'TRIM', 'POST', 'NODES', 'SET_DESIGN', 'SCENE_MAP', 'PREVIS', 'EXPORT']);
import { useAutonomousRun } from './hooks/useAutonomousRun';
import { stopConceptRunForOtherProject } from './services/conceptRun';
import { setActiveBrandKitId } from './services/brandKitStore';
import StudioToolHost from './workspaces/StudioToolHost';
import { findStudioTool } from './workspaces/studioToolsRegistry';
import ScriptGeneratorLibraryWorkspace from './workspaces/script-generator/LibraryWorkspace';
import ScriptGeneratorRunsWorkspace from './workspaces/script-generator/RunsWorkspace';
import ScriptGeneratorTopicsWorkspace from './workspaces/script-generator/TopicsWorkspace';
import ScriptGeneratorWizardWorkspace from './workspaces/script-generator/WizardWorkspace';
import ScriptGeneratorSettingsWorkspace from './workspaces/script-generator/SettingsWorkspace';
import { applyDesignStyle, readDesignStyle, useDesignLayout } from './services/designStyle';
import VividSidebar from './components/VividSidebar';
import SingleSidebar from './components/SingleSidebar';
import { startJobHistory } from './services/jobHistory';

import PostPageBar, { POST_PAGES, isPostPage } from './components/PostPageBar';
import PricingScreen from './components/PricingScreen';
import OptionsModal, { EstimateResult, OptionsModalConfig, PricingResult } from './components/OptionsModal';
import AuthScreen from './components/AuthScreen';
import StudioLogin from './components/StudioLogin';
import AboutModal from './components/AboutModal';
import { useStudioAgentRuntime } from './hooks/useStudioAgentRuntime';
import {
    buildStudioAgentProjectRunTask,
    getNextStudioAgentTaskStep,
    patchStudioAgentTask,
    patchStudioAgentTaskStep,
    summarizeStudioAgentTask,
} from './services/studioAgentTaskService';
import { DEFAULT_SHORTCUTS, SHORTCUT_DEFINITIONS, matchesShortcut } from './utils/shortcuts';
import { estimateGenerationCost, formatUnitSummary } from './utils/generationPricing';
import {
    generateVideoWithVeo,
    generateSpeechWithTTS,
    generateImageWithNanoBanana3,
    generateImageWithGemini3Pro,
    analyzeProjectDraft,
    analyzeVideoWithNeurocinematics,
} from './services/geminiService';
import { transcribeAudioWithSelectedProvider } from './services/transcriptionService';
import { generateSpeechWithElevenLabs } from './services/elevenLabsService';
import {
    selectProjectFolder,
    selectProjectFile,
    probeProjectFolder,
    initializeProjectFolder,
    saveProjectToFolder,
    describeMissingFiles,
    loadProjectFromFolder,
    snapshotProjectNow,
    openProjectFolder,
    statProjectFile,
    readProjectMetaFile,
    writeProjectMetaFile,
    deleteProjectMetaFile,
    trashProjectFolder,
    renameProjectFolder,
    duplicateProjectFolder,
    readProjectBinaryFile,
    writeProjectBinaryFile,
    statProjectAsset,
    collectMediaIntoProject,
} from './services/projectService';
import { chooseRecentProjects, readSavedRecentProjects, writeSavedRecentProjects } from './services/recentProjectsStore';
import {
    generateImageWithFlux,
    editImageWithFlux,
    editImageWithQwen,
    upscaleImage,
    generateImageWithSeedream,
    generateVideoWithOmniHuman,
    generateVideoWithWanAnimateReplace,
    generateVideoWithWanI2V,
    generateVideoWithKling26,
    generateVideoWithKlingMotionControl
} from './services/replicateService';
import { registerMediaFile } from './services/mediaSourceService';
import { inferImportedMediaType, prepareDesktopVideoForEditing, prepareLocalVideoUrlForEditing, shouldCreateDesktopVideoProxy } from './services/videoIngestService';
import { bakeFxForExport, clipsNeedingBake } from './fx/bake';
import { bindSessionMediaForExport } from './services/exportSessionMedia';
import { getVideoDuration, generateWaveformData, fileToBase64, getBase64FromUrl, revokeMediaItemObjectUrls } from './utils/helpers';
import { normalizeFilters } from './utils/colorGrading';
import { normalizeDesignState } from './utils/designCanvas';
import { getClipEffectLayers, normalizeEffectLayer, syncClipEffectsLegacyField } from './utils/effects';
import { applyWorldCameraSnapshotToShot } from './utils/storyboardWorldCamera';
import {
    applyOpenTimelineIOImportToProject,
    parseOpenTimelineIOToTimeline,
    type OpenTimelineIOImportMode,
} from './utils/openTimelineIOImport';
import { appendUsageEntry, applyUsageUpdate, subscribeUsage, subscribeUsageUpdates, usageEntryKey } from './utils/usageTracker';
import { mergeCostEstimates, subscribeCostEstimates } from './utils/costEstimates';
import { FunctionDeclaration, Type } from '@google/genai';
import { EFFECT_STACK_PRESETS, TRANSITIONS } from './constants';
import { handleCloudOAuthCallback } from './services/cloudAuthService';
import { getSupabase } from './lib/supabase';
import {
    createProjectRealtimeSession,
    type ProjectRealtimeSession,
    type ProjectRealtimeStatus,
} from './services/realtimeCollaborationService';
import {
    collaborativeSnapshotSignature as buildCollaborativeSnapshotSignature,
    createCollaborativeProjectSession,
    isCollaborationServerConfigured,
    type CollaborativeProjectSession as StructuredCollaborativeProjectSession,
    toProjectSnapshot,
} from './services/collaborativeProjectService';
import { loginWithEmail, loginWithProvider, logoutStudio, onStudioAuthChange, resolveStudioUser } from './services/studioAuth';
import { downloadProjectJsonFromCloud, fetchCloudProjectMeta, uploadProjectJsonToCloud, uploadProjectAssetToCloud, downloadProjectAssetFromCloud } from './services/cloudSyncService';
import { collectAssetPathsFromProjectJson } from './services/projectAssetService';
import { createDefaultCategorizedMoodboard } from './data/moodboardTypes';
import {
    buildSceneWallFromProjectContext,
    normalizeSceneWallState,
} from './data/sceneWallTypes';
import { createDefaultWorldbuildingState } from './data/worldbuildingTypes';
import {
    UIMode,
    UI_MODE_STORAGE_KEY,
    UI_MODE_META,
    normalizeUIMode,
    getAllowedWorkspacesForMode,
    filterWorkspacesForRole,
} from './config/uiModes';
import {
    extractFramesFromVideoUrl,
    isLikelyVideoUrl,
    resolveImageFromWebUrl,
    searchWikimediaCommonsImages
} from './services/moodboardResearchService';
import { buildReviewDrivenObjective, buildTimelineDraftShotList, generateEditPlan } from './services/editorAgentService';
import { searchBrave } from './services/braveSearchService';
import { analyzeImageAsset, resolveLookAgentSource, runLookAgentTool } from './services/lookAgentService';
import { findCreativeDNASceneOverride, resolveCreativeDNAProfile } from './services/creativeDnaService';
import { env } from './config/env';
import type { LibraryAsset } from './hooks/useLibraryAssets';
import { useSetDesignAppBridge } from './setdesign/useSetDesignAppBridge';
import {
    ASSISTANT_UNSAVED_ID_KEY,
    getUnsavedAssistantProjectId,
    hashAssistantProjectPath,
    loadAssistantConversationStore,
    saveAssistantConversationStore,
    transferAssistantProject,
} from './services/assistantConversations';
import {
    cancelStudioAgentTask,
    loadStudioAgentHandoffRecord,
    saveStudioAgentHandoffRecord,
    transferStudioAgentHandoffs,
} from './services/studioAgentHandoffStore';
import { DEFAULT_COST_RATES, DEFAULT_MODEL_RATES, mergeSavedRates } from './data/defaultCostRates';
import { noteWorkspace } from './services/healthProbe';

// Audit A-023: each page is its own chunk, loaded the first time it is opened. Only the open page is mounted (see renderWorkspace), so nothing needs the page code before then.
const TeamWorkspace = lazy(() => import('./workspaces/TeamWorkspace'));
const OutfitWorkspace = lazy(() => import('./workspaces/OutfitWorkspace'));
const ImportWorkspace = lazy(() => import('./workspaces/ImportWorkspace'));
const EditWorkspace = lazy(() => import('./workspaces/EditWorkspace'));
const AssetLibraryWorkspace = lazy(() => import('./workspaces/AssetLibraryWorkspace'));
const DesignWorkspace = lazy(() => import('./workspaces/DesignWorkspace'));
const ImageGenerationWorkspace = lazy(() => import('./workspaces/ImageGenerationWorkspace'));
const VideoGenerationWorkspace = lazy(() => import('./workspaces/VideoGenerationWorkspace'));
const NodeWorkspace = lazy(() => import('./workspaces/NodeWorkspace'));
const SetDesignWorkspace = lazy(() => import('./workspaces/SetDesignWorkspace'));
const SceneMapWorkspace = lazy(() => import('./workspaces/SceneMapWorkspace'));
const WorldGenerationWorkspace = lazy(() => import('./workspaces/WorldGenerationWorkspace'));
const UpscaleWorkspace = lazy(() => import('./workspaces/UpscaleWorkspace'));
const PhotoWorkspace = lazy(() => import('./workspaces/PhotoWorkspace'));
const PrevisWorkspace = lazy(() => import('./workspaces/PrevisWorkspace'));
const SoundWorkspace = lazy(() => import('./workspaces/SoundWorkspace'));
const TrimWorkspace = lazy(() => import('./workspaces/TrimWorkspace'));
const PostWorkspace = lazy(() => import('./workspaces/GradingWorkspace'));
const ExportWorkspace = lazy(() => import('./workspaces/ExportWorkspace'));
const ScriptWorkspace = lazy(() => import('./workspaces/ScriptWorkspace'));
const AvatarWorkspace = lazy(() => import('./workspaces/AvatarWorkspace'));
const AnalysisWorkspace = lazy(() => import('./workspaces/AnalysisWorkspace'));
const ReviewWorkspace = lazy(() => import('./workspaces/ReviewWorkspace'));
const RequestsWorkspace = lazy(() => import('./workspaces/RequestsWorkspace'));
const RunsWorkspace = lazy(() => import('./workspaces/RunsWorkspace'));
const CompositingWorkspace = lazy(() => import('./workspaces/CompositingWorkspace'));
const DashboardWorkspace = lazy(() => import('./workspaces/DashboardWorkspace'));
const ProjectsTableView = lazy(() => import('./workspaces/ProjectsTableView'));
const DistributionWorkspace = lazy(() => import('./workspaces/DistributionWorkspace'));
const MoodboardWorkspace = lazy(() => import('./workspaces/MoodboardWorkspace'));
const BrandKitWorkspace = lazy(() => import('./workspaces/BrandKitWorkspace'));
const NotebookLMWorkspace = lazy(() => import('./workspaces/NotebookLMWorkspace'));
const ScriptFlowWorkspace = lazy(() => import('./workspaces/ScriptFlowWorkspace'));
import { addChangeRequest } from './services/reviewLogic';
import { extractSetupFromPackage } from './services/projectSetup';
import { readProjectHubUiPrefs, writeProjectHubUiPrefs } from './workspaces/project-hub/hubPrefs';
import { setupPrefsPatchFromPackage } from './workspaces/project-hub/setupPatch';
const ScriptCueTimelineWorkspace = lazy(() => import('./workspaces/ScriptCueTimelineWorkspace'));
const ChoreographySketchbookWorkspace = lazy(() => import('./workspaces/ChoreographySketchbookWorkspace'));
const AuteurScriptStudioWorkspace = lazy(() => import('./workspaces/AuteurScriptStudioWorkspace'));
const ShotTakeManagerWorkspace = lazy(() => import('./workspaces/ShotTakeManagerWorkspace'));
const VoiceStudioWorkspace = lazy(() => import('./workspaces/VoiceStudioWorkspace'));
const BulkQueueWorkspace = lazy(() => import('./workspaces/BulkQueueWorkspace'));
const MicrodramaWorkspace = lazy(() => import('./workspaces/MicrodramaWorkspace'));
const SeriesWorkspace = lazy(() => import('./workspaces/SeriesWorkspace'));
import type { SeriesProject } from './series/SeriesBuilder';
// plan 108 follow-up: intro and end card on the real timeline
import { packagedClips, packKey, packMediaItem, packPending, packTimelineClip, planForEpisode } from './series/timelineBridge';
import type { PackagingPlan } from './series/packaging';
import { getSeriesStore } from './series/useSeries';
import { heldReason, waitForAutonomousEnd, waitForBackgroundEnd } from './series/autonomousWait.ts';
const PluginsWorkspace = lazy(() => import('./workspaces/PluginsWorkspace'));
const GuideWorkspace = lazy(() => import('./workspaces/GuideWorkspace'));
const ChangelogWorkspace = lazy(() => import('./workspaces/ChangelogWorkspace'));
const ErrorLogWorkspace = lazy(() => import('./workspaces/ErrorLogWorkspace'));
const McpWorkspace = lazy(() => import('./workspaces/McpWorkspace'));
const DesignSystemWorkspace = lazy(() => import('./workspaces/DesignSystemWorkspace'));
const ProjectHubWorkspace = lazy(() => import('./workspaces/ProjectHubWorkspace'));

type ProjectSyncStatus = {
    state: 'idle' | 'checking' | 'up-to-date' | 'incoming' | 'error';
    message?: string;
    lastCheckedAt?: string;
    incoming?: { by?: string; at?: string };
    lock?: { by?: string; at?: string; isActive?: boolean };
};

type ProjectHubPhase =
    | 'setup'
    | 'script'
    | 'worldbuilding'
    | 'director'
    | 'concept'
    | 'scene_wall'
    | 'storyboard'
    | 'filming'
    | 'review'
    | 'marketing'
    | 'publishing'
    | 'team';

const PROJECT_HUB_PHASES: ProjectHubPhase[] = [
    'setup',
    'script',
    'worldbuilding',
    'director',
    'concept',
    'scene_wall',
    'storyboard',
    'filming',
    'review',
    'marketing',
    'publishing',
    'team',
];

type BillingStatus = {
    mode: string;
    plan_id: string | null;
    credit_balance_cents: number | null;
    byo_entitled?: boolean | null;
    trial_started_at?: string | null;
    trial_ends_at?: string | null;
    trial_active?: boolean | null;
    status?: string | null;
    last_usage_at?: string | null;
};

type StartupPreferences = {
    startupWorkspace: Workspace;
    autoOpenAssistant: boolean;
    studioAgentMode: StudioAgentControlMode;
    studioAgentApprovalMode: StudioAgentApprovalMode;
};

type StudioAgentTaskRunResult = {
    success: boolean;
    message: string;
    taskId?: string;
    needsApproval?: boolean;
};

type LibraryImportOptions = {
    addToTimeline?: boolean;
    collectToProject?: boolean;
    trackId?: string;
    startTime?: number;
    sourceIn?: number;
    sourceOut?: number;
    timelineIn?: number;
    timelineOut?: number;
    mode?: 'insert' | 'overwrite';
};

type StandaloneTextClipOptions = {
    content?: string;
    font?: string;
    size?: number;
    color?: string;
    position?: NonNullable<TimelineClip['textConfig']>['position'];
    autoContrast?: boolean;
    motionPreset?: Exclude<TitleMotionPreset, 'clear'> | null;
    background?: NonNullable<TimelineClip['textConfig']>['background'];
    duration?: number;
    startTime?: number;
    trackId?: string;
    transform?: TimelineClip['transform'];
    keyframes?: Keyframe[];
};

const DEFAULT_SUBTITLE_BACKGROUND: NonNullable<NonNullable<TimelineClip['textConfig']>['background']> = {
    enabled: true,
    color: '#020617',
    opacity: 0.72,
    paddingX: 20,
    paddingY: 10,
    radius: 18,
    style: 'plate',
};

const INITIAL_TRACKS: TimelineTrack[] = [
    { id: 'video-1', type: 'video', isLocked: false, isMuted: false, isTargeted: true, isSolo: false },
    { id: 'audio-1', type: 'audio', isLocked: false, isMuted: false, isTargeted: true, isSolo: false },
];

const buildDefaultSetDesignState = (): SetDesignState => ({
    assets: [],
    lights: [
        { id: 'light-ambient', type: 'ambient', color: '#ffffff', intensity: 0.6 },
        { id: 'light-key', type: 'directional', color: '#ffffff', intensity: 1.2, position: { x: 5, y: 8, z: 5 } },
    ],
    grid: { enabled: true, size: 30, divisions: 30, snapEnabled: true, snap: 0.5 },
    camera: { position: { x: 6, y: 4, z: 6 }, target: { x: 0, y: 1, z: 0 }, fov: 45 },
});

const INITIAL_BIBLE: StoryBible = {
    logline: '',
    characters: [],
    plotBeats: '',
    script: '',
    productionGuidelines: '',
    worldbuilding: createDefaultWorldbuildingState(),
    directorPersona: 'none',
    directorPersonaPrompt: '',
    directorPersonas: [],
    directorPersonaPresets: [],
};

const DEFAULT_PROJECT_COLLABORATION: ProjectCollaboration = {
    collaborators: [],
    chatThreads: [],
    meetingLinks: [],
    storageLinks: [],
};

const DEFAULT_PROJECT_SYNC: ProjectSyncConfig = {
    provider: undefined,
    rootPath: '',
    autoSync: true,
};

const INITIAL_REVIEW_DATA: ReviewData = {
    reviewSets: [],
    variants: [],
    comments: [],
    decisions: [],
    tasks: [],
    directorFeedback: [],
    changeRequests: [],
    shotTasks: [],
    shotAnnotations: [],
};

type SmartFillStyle = 'bridge' | 'cutaway' | 'montage' | 'atmosphere';

type SmartFillGap = {
    id: string;
    trackId: string;
    trackLabel: string;
    start: number;
    end: number;
    duration: number;
    prevLabel: string;
    nextLabel: string;
};

const SMART_FILL_MIN_GAP_SECONDS = 0.5;
/** Suffix that keeps timeline track ids unique within one millisecond. */
let timelineTrackSeq = 0;

const SMART_FILL_STYLE_OPTIONS: Array<{ value: SmartFillStyle; label: string; guidance: string }> = [
    {
        value: 'bridge',
        label: 'Bridge Scene',
        guidance: 'Show a connective shot that naturally carries the viewer from the previous setup into the next one.',
    },
    {
        value: 'cutaway',
        label: 'Cutaway Insert',
        guidance: 'Use a motivated insert, reaction, or detail shot that supports the surrounding action without breaking continuity.',
    },
    {
        value: 'montage',
        label: 'Montage Insert',
        guidance: 'Create a punchy editorial insert with clear motion and visual rhythm that still matches the sequence tone.',
    },
    {
        value: 'atmosphere',
        label: 'Atmosphere / B-roll',
        guidance: 'Focus on environmental mood, texture, and scene-setting details while preserving the story world.',
    },
];

const formatSmartFillTimecode = (seconds: number) => {
    const totalTenths = Math.max(0, Math.round(seconds * 10));
    const mins = Math.floor(totalTenths / 600);
    const secs = Math.floor((totalTenths % 600) / 10);
    const tenths = totalTenths % 10;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
};

const summarizeSmartFillText = (value: string | null | undefined, fallback: string, maxLength = 96) => {
    const compact = (value || '').replace(/\s+/g, ' ').trim();
    if (!compact) return fallback;
    if (compact.length <= maxLength) return compact;
    return `${compact.slice(0, maxLength - 3).trimEnd()}...`;
};

const buildSmartFillGapLabel = (gap: SmartFillGap) =>
    `${gap.trackLabel} | ${formatSmartFillTimecode(gap.start)}-${formatSmartFillTimecode(gap.end)} | ${gap.duration.toFixed(1)}s | ${gap.prevLabel} -> ${gap.nextLabel}`;

const buildSmartFillPrompt = (opts: {
    gap: SmartFillGap;
    fillStyle: SmartFillStyle;
    projectTitle?: string;
    projectLogline?: string;
    styleNotes?: string;
}) => {
    const style = SMART_FILL_STYLE_OPTIONS.find((option) => option.value === opts.fillStyle) || SMART_FILL_STYLE_OPTIONS[0];
    const promptParts = [
        `Create a cinematic ${style.label.toLowerCase()} that fills an editorial gap in a timeline.`,
        `Target duration: about ${opts.gap.duration.toFixed(1)} seconds.`,
        `Previous shot context: ${opts.gap.prevLabel}.`,
        `Next shot context: ${opts.gap.nextLabel}.`,
        opts.projectTitle ? `Project title: ${summarizeSmartFillText(opts.projectTitle, '', 80)}.` : '',
        opts.projectLogline ? `Story context: ${summarizeSmartFillText(opts.projectLogline, '', 180)}.` : '',
        opts.styleNotes ? `Visual direction: ${summarizeSmartFillText(opts.styleNotes, '', 220)}.` : '',
        style.guidance,
        'Maintain continuity in subject, lighting, geography, and screen direction.',
        'Make it editorially useful and production-ready. No captions, subtitles, logos, or on-screen text.',
    ];
    return promptParts.filter(Boolean).join(' ');
};

const INITIAL_USAGE_LEDGER: UsageLedger = {
    entries: [],
};

const DEFAULT_COST_SETTINGS: CostSettings = {
    currency: 'USD',
    usdToEurRate: 0.92,
    visibility: {
        artist: true,
        director: true,
    },
    includeSoftwareFee: true,
    softwareFee: 10,
    softwareLabel: 'AI Video Production Editor License',
    rates: [...DEFAULT_MODEL_RATES, ...DEFAULT_COST_RATES],
    extraLineItems: [],
    invoiceNotes: '',
};

const normalizeReviewData = (value?: ReviewData | null): ReviewData => ({
    reviewSets: value?.reviewSets ?? [],
    variants: value?.variants ?? [],
    comments: value?.comments ?? [],
    decisions: value?.decisions ?? [],
    tasks: value?.tasks ?? [],
    directorFeedback: value?.directorFeedback ?? [],
    changeRequests: value?.changeRequests ?? [],
    shotTasks: value?.shotTasks ?? [],
    shotAnnotations: value?.shotAnnotations ?? [],
});

const normalizeShotPromptList = (shots?: ShotPrompt[]) => {
    if (!Array.isArray(shots)) return [];
    const used = new Set<number>();
    let needsRenumber = false;
    const normalized = shots.map((shot, index) => {
        const numericShot = Number.isFinite(shot.shot) ? shot.shot : index + 1;
        if (used.has(numericShot)) {
            needsRenumber = true;
        }
        used.add(numericShot);
        return { ...shot, shot: numericShot };
    });
    if (!needsRenumber) return normalized;
    return normalized.map((shot, index) => ({ ...shot, shot: index + 1 }));
};

const normalizeCostSettings = (value?: CostSettings | null): CostSettings => ({
    ...DEFAULT_COST_SETTINGS,
    ...value,
    usdToEurRate: value?.usdToEurRate ?? DEFAULT_COST_SETTINGS.usdToEurRate,
    visibility: {
        ...DEFAULT_COST_SETTINGS.visibility,
        ...(value?.visibility || {}),
    },
    rates: mergeSavedRates(value?.rates, DEFAULT_COST_SETTINGS.rates),
    extraLineItems: value?.extraLineItems ?? [],
    invoiceNotes: value?.invoiceNotes ?? '',
});

type AutosaveSettings = {
    enabled: boolean;
    debounceMs: number;
    minIntervalMs: number;
    recoverOnCrash: boolean;
};

const DEFAULT_AUTOSAVE_SETTINGS: AutosaveSettings = {
    enabled: true,
    debounceMs: 20000,
    minIntervalMs: 60000,
    recoverOnCrash: true,
};

const clampAutosaveMs = (value: number, min: number, max: number, fallback: number) => {
    if (!Number.isFinite(value)) return fallback;
    return Math.min(max, Math.max(min, Math.round(value)));
};

const normalizeAutosaveSettings = (value?: Partial<AutosaveSettings> | null): AutosaveSettings => ({
    enabled: value?.enabled !== false,
    debounceMs: clampAutosaveMs(value?.debounceMs ?? DEFAULT_AUTOSAVE_SETTINGS.debounceMs, 3000, 180000, DEFAULT_AUTOSAVE_SETTINGS.debounceMs),
    minIntervalMs: clampAutosaveMs(value?.minIntervalMs ?? DEFAULT_AUTOSAVE_SETTINGS.minIntervalMs, 15000, 900000, DEFAULT_AUTOSAVE_SETTINGS.minIntervalMs),
    recoverOnCrash: value?.recoverOnCrash !== false,
});

const SYNC_POLL_INTERVAL_MS = 12000;
const LOCK_HEARTBEAT_MS = 30000;
const LOCK_STALE_AFTER_MS = 120000;
const LOCK_FILE_NAME = '.aivp-lock.json';
const SESSION_ACTIVE_KEY = 'session_active_v1';
const AUTOSAVE_META_KEY = 'autosave_meta_v1';
const AUTOSAVE_SETTINGS_KEY = 'autosave_settings_v1';
const THEME_STORAGE_KEY = 'ui_theme_v1';
const SHORTCUT_STORAGE_KEY = 'ui_shortcuts_v1';
const STARTUP_PREFERENCES_KEY = 'startup_preferences_v1';
const ONBOARDING_COMPLETED_KEY = 'studio_onboarding_completed_v1';
const SIDEBAR_COLLAPSED_KEY = 'studio_sidebar_collapsed_v1';
const WEB_TEAM_STORAGE_KEY = 'bw_active_team_id';
const THEME_OPTIONS: Theme[] = ['dark', 'light'];
const DEFAULT_STARTUP_PREFERENCES: StartupPreferences = {
    startupWorkspace: 'PROJECT',
    autoOpenAssistant: false,
    studioAgentMode: 'agent',
    studioAgentApprovalMode: 'important_only',
};
const TOKEN_BUDGETS = {
    video: 500,
    image: 1000,
};

const estimatePromptTokens = (prompt: string) => {
    const trimmed = prompt.trim();
    if (!trimmed) return 0;
    return Math.ceil(trimmed.length / 4);
};

const buildCostEstimate = (prompt: string, budget: number, multiplier = 1): EstimateResult => {
    const tokens = estimatePromptTokens(prompt);
    const adjusted = Math.ceil(tokens * multiplier);
    const severity: EstimateResult['severity'] = adjusted >= budget ? 'high' : adjusted >= budget * 0.6 ? 'medium' : 'low';
    const detail = multiplier !== 1 ? `Quality multiplier ${multiplier.toFixed(1)}x → ${adjusted} tokens` : undefined;
    return { tokens, budget, severity, detail, adjustedTokens: adjusted };
};

const getInitialTheme = (): Theme => {
    if (typeof window === 'undefined') return 'dark';
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored && THEME_OPTIONS.includes(stored as Theme)) return stored as Theme;
    // Legacy themes (fantasy, cyberpunk, studio, cinematic) collapse onto the two supported looks.
    if (stored === 'studio') return 'light';
    if (stored) return 'dark';
    const prefersLight = window.matchMedia?.('(prefers-color-scheme: light)').matches;
    return prefersLight ? 'light' : 'dark';
};

const getInitialShortcuts = (): ShortcutMap => {
    if (typeof window === 'undefined') return DEFAULT_SHORTCUTS;
    const stored = window.localStorage.getItem(SHORTCUT_STORAGE_KEY);
    if (!stored) return DEFAULT_SHORTCUTS;
    try {
        const parsed = JSON.parse(stored) as Partial<ShortcutMap>;
        return { ...DEFAULT_SHORTCUTS, ...parsed };
    } catch {
        return DEFAULT_SHORTCUTS;
    }
};

const getInitialAutosaveSettings = (): AutosaveSettings => {
    if (typeof window === 'undefined') return DEFAULT_AUTOSAVE_SETTINGS;
    const stored = window.localStorage.getItem(AUTOSAVE_SETTINGS_KEY);
    if (!stored) return DEFAULT_AUTOSAVE_SETTINGS;
    try {
        const parsed = JSON.parse(stored) as Partial<AutosaveSettings>;
        return normalizeAutosaveSettings(parsed);
    } catch {
        return DEFAULT_AUTOSAVE_SETTINGS;
    }
};

const getInitialStartupPreferences = (): StartupPreferences => {
    if (typeof window === 'undefined') return DEFAULT_STARTUP_PREFERENCES;
    const stored = window.localStorage.getItem(STARTUP_PREFERENCES_KEY);
    if (!stored) return DEFAULT_STARTUP_PREFERENCES;
    try {
        const parsed = JSON.parse(stored) as Partial<StartupPreferences>;
        const workspace = parsed.startupWorkspace;
        const isWorkspaceValid = typeof workspace === 'string' && workspace.length > 0;
        return {
            startupWorkspace: isWorkspaceValid ? workspace as Workspace : DEFAULT_STARTUP_PREFERENCES.startupWorkspace,
            autoOpenAssistant: parsed.autoOpenAssistant === true,
            studioAgentMode: parsed.studioAgentMode === 'manual' ? 'manual' : DEFAULT_STARTUP_PREFERENCES.studioAgentMode,
            studioAgentApprovalMode: parsed.studioAgentApprovalMode === 'every_action'
                ? 'every_action'
                : DEFAULT_STARTUP_PREFERENCES.studioAgentApprovalMode,
        };
    } catch {
        return DEFAULT_STARTUP_PREFERENCES;
    }
};

const getInitialUIMode = (): UIMode => {
    if (typeof window === 'undefined') return normalizeUIMode(null);
    return normalizeUIMode(window.localStorage.getItem(UI_MODE_STORAGE_KEY));
};

const isProjectHubPhase = (value: string): value is ProjectHubPhase =>
    PROJECT_HUB_PHASES.includes(value as ProjectHubPhase);

const BACKGROUND_SAFE_STUDIO_AGENT_CAPABILITIES = new Set<StudioAgentCapabilityId>([
    'write_project_script',
    'improve_project_script',
    'run_director_pass',
    'apply_director_treatment',
    'generate_project_concepts',
    'generate_environment_angles',
    'build_environment_3d',
    'generate_storyboard_images',
    'generate_storyboard_videos',
    'research_web',
    'analyze_image_asset',
    'edit_image_asset',
    'relight_image_asset',
]);

const BACKGROUND_SAFE_STUDIO_AGENT_STATUSES = new Set([
    'planning',
    'acting',
    'verifying',
]);

const mapProfileToCollaboratorRole = (
    role?: UserProfile['role'],
): ProjectCollaborator['role'] => {
    if (role === 'director') return 'admin';
    return 'editor';
};

const clampRatio = (value: number) => Math.max(0, Math.min(1, value));

const hasAnyLocalApiKey = () => {
    if (typeof window === 'undefined') return false;
    return Boolean(
        localStorage.getItem('gemini_api_key') ||
        localStorage.getItem('replicate_api_key') ||
        localStorage.getItem('elevenlabs_api_key') ||
        localStorage.getItem('fal_api_key') ||
        localStorage.getItem('ltx_api_key') ||
        localStorage.getItem('xai_api_key') ||
        localStorage.getItem('worldlabs_api_key') ||
        localStorage.getItem('sonauto_api_key') ||
        localStorage.getItem('sonilo_api_key') ||
        localStorage.getItem('machgen_api_key') ||
        localStorage.getItem('unsplash_access_key') ||
        isCustomVideoAdapterReady()
    );
};

const isTypingTarget = (target: EventTarget | null) => {
    if (!target || !(target instanceof HTMLElement)) return false;
    if (target.isContentEditable) return true;
    const tag = target.tagName.toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select';
};

const fileToPayload = async (file: File) => {
    const base64 = await fileToBase64(file);
    return { base64, mimeType: file.type || 'application/octet-stream' };
};

const urlToImagePayload = async (url: string) => {
    const { base64, mimeType } = await getBase64FromUrl(url);
    return { base64, mimeType: mimeType || 'image/png' };
};

const nextPaint = () =>
    new Promise<void>((resolve) => {
        if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
            setTimeout(resolve, 0);
            return;
        }
        // A hidden or occluded window gets no animation frames; agents drive the app from the background.
        const fallback = window.setTimeout(resolve, 120);
        window.requestAnimationFrame(() => { window.clearTimeout(fallback); resolve(); });
    });

function App() {
    // Authentication State
    const [user, setUser] = useState<User | null>(null);
    const [authStatus, setAuthStatus] = useState<'checking' | 'signed_in' | 'signed_out'>('checking');
    const [teamId, setTeamId] = useState<string | null>(null);
    const [billingStatus, setBillingStatus] = useState<BillingStatus | null>(null);
    const [showAbout, setShowAbout] = useState(false);
    const [showSettings, setShowSettings] = useState(false);
    // First run (no key yet) keeps the small popup; every other time Settings is a page in the main area.
    const [settingsPopup, setSettingsPopup] = useState(false);
    // The sidebar's Local AI entry and the Activity drawer open Settings on a section (APP-429); the count remounts the page so it lands there.
    const [settingsSection, setSettingsSection] = useState<SettingsSection | undefined>(undefined);
    const [settingsRequest, setSettingsRequest] = useState(0);
    const openSettingsAt = useCallback((section: SettingsSection) => {
        setSettingsSection(section);
        setSettingsRequest((count) => count + 1);
        setShowSettings(true);
    }, []);
    useEffect(() => { if (!showSettings) setSettingsSection(undefined); }, [showSettings]);

    // A spending limit with a model of unknown price stops and asks here (audit F-0010).
    useEffect(() => {
        setSpendAsker((question) => confirmAction(question, { title: /price of/.test(question) ? 'Price not known' : 'Spending limit reached', confirmLabel: 'Run it' }));
        return () => setSpendAsker(null);
    }, []);
    // The 3D library panel (Set Design) links to its key fields in Settings.
    useEffect(() => {
        const open = (event: Event) => openSettingsAt((event as CustomEvent<SettingsSection | undefined>).detail || 'libraries3d');
        window.addEventListener('avpe:open-settings', open);
        return () => window.removeEventListener('avpe:open-settings', open);
    }, [openSettingsAt]);
    const [showPricing, setShowPricing] = useState(false);
    const [recentProjects, setRecentProjects] = useState<RecentProject[]>([]);

    // Application State
    const lastHistoryDomainRef = useRef<AppHistoryDomain | null>(null);
    const [activeWorkspace, setActiveWorkspaceState] = useState<Workspace>('DASHBOARD');
    const settingsOpenedOnWorkspace = useRef<Workspace | null>(null);
    // Settings is a page that replaces the workspace: picking another workspace in the sidebar leaves it.
    useEffect(() => {
        if (!showSettings || settingsPopup) { settingsOpenedOnWorkspace.current = null; return; }
        if (settingsOpenedOnWorkspace.current === null) { settingsOpenedOnWorkspace.current = activeWorkspace; return; }
        if (settingsOpenedOnWorkspace.current !== activeWorkspace) { settingsOpenedOnWorkspace.current = null; setShowSettings(false); }
    }, [showSettings, settingsPopup, activeWorkspace]);
    // APP-228: a page change nobody clicked (the Script Generator wizard once jumped away during AI steps) is hard to trace after the fact.
    // Every change is logged as a console warning, which the main process copies to diagnostics.log, with the cause when the caller names one.
    const workspaceCauseRef = useRef<{ cause: string; at: number } | null>(null);
    const previousWorkspaceRef = useRef<Workspace>('DASHBOARD');
    const hiddenPageReasonRef = useRef<(workspace: Workspace) => string | null>(() => null);
    const setActiveWorkspace = useCallback((next: Workspace | ((previous: Workspace) => Workspace), cause?: unknown) => {
        // Local AI has no page of its own any more: every way in (the sidebar, the Activity drawer, an agent tool) opens Settings, On this computer.
        if (next === 'LOCAL_AI') { openSettingsAt('local'); return; }
        if (typeof cause === 'string' && cause) workspaceCauseRef.current = { cause, at: Date.now() };
        // A page the mode hides is not opened and then left again: say which mode has it (audit F-0469).
        if (typeof next === 'string') {
            const reason = hiddenPageReasonRef.current(next);
            if (reason) { notify(reason, { tone: 'warning', key: 'page-hidden' }); return; }
        }
        setActiveWorkspaceState(next);
    }, [openSettingsAt]);
    useEffect(() => {
        const from = previousWorkspaceRef.current;
        if (from === activeWorkspace) return;
        previousWorkspaceRef.current = activeWorkspace;
        const named = workspaceCauseRef.current;
        workspaceCauseRef.current = null;
        const cause = named && Date.now() - named.at < 3000 ? named.cause : 'a button on a page, or a path that is not named';
        console.warn(`[workspace] ${from} -> ${activeWorkspace} by ${cause}`);
        noteWorkspace(String(activeWorkspace));
    }, [activeWorkspace]);
    const mainSurfaceRef = useRef<HTMLElement | null>(null);
    const assistantReturnWorkspaceRef = useRef<Workspace>('PROJECT');
    const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
        if (typeof window === 'undefined') return false;
        try {
            return window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === 'true';
        } catch {
            return false;
        }
    });
    const [activityDrawerOpen, setActivityDrawerOpen] = useState(false);
    const [projectMenuOpen, setProjectMenuOpen] = useState(false);
    const taskCenterTasks = useTaskCenter();
    useAgentTaskBridge();
    useEffect(() => {
        window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
        document.documentElement.scrollTop = 0;
        document.body.scrollTop = 0;
        document.getElementById('root')?.scrollTo({ top: 0, left: 0, behavior: 'auto' });
        document.querySelector<HTMLElement>('.app-shell')?.scrollTo({ top: 0, left: 0, behavior: 'auto' });
        document.querySelector<HTMLElement>('.app-frame')?.scrollTo({ top: 0, left: 0, behavior: 'auto' });
        mainSurfaceRef.current?.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    }, [activeWorkspace]);
    useEffect(() => {
        if (activeWorkspace !== 'AI_ASSISTANT') assistantReturnWorkspaceRef.current = activeWorkspace;
    }, [activeWorkspace]);
    const [
        mediaItems,
        setMediaItemsWithHistory,
        undoMediaItems,
        redoMediaItems,
        canUndoMediaItems,
        canRedoMediaItems,
        resetMediaItems,
    ] = useHistoryState<MediaItem[]>([]);
    const [
        timelineClips,
        setTimelineClipsWithHistory,
        undoTimelineClips,
        redoTimelineClips,
        canUndoTimelineClips,
        canRedoTimelineClips,
        resetTimelineClips,
    ] = useHistoryState<TimelineClip[]>([], undefined, 1000, dragStepKey);
    const [timelineTracks, setTimelineTracks] = useState<TimelineTrack[]>(INITIAL_TRACKS);
    const [sequenceMarkers, setSequenceMarkers] = useState<SequenceMarker[]>([]);
    /** Module data published to MCP and saved with the project (compositions, soundMix …). */
    const [mcpExtras, setMcpExtras] = useState<Record<string, unknown>>({});
    // The project's frame rate lives in the saved module data (timelineFrameRate, timelineDropFrame); the timecode helpers read it from a small store.
    useEffect(() => { setActiveFrameRate(mcpExtras.timelineFrameRate, mcpExtras.timelineDropFrame === true); }, [mcpExtras.timelineFrameRate, mcpExtras.timelineDropFrame]);
    useEffect(() => subscribeFrameRate((id, dropFrame, source) => {
        if (source !== 'user') return;
        setMcpExtras(prev => (prev.timelineFrameRate === id && (prev.timelineDropFrame === true) === dropFrame ? prev : { ...prev, timelineFrameRate: id, timelineDropFrame: dropFrame }));
    }), []);
    // Audio policy (project, scene, shot): the project and scene levels are saved as audioPolicy and sceneAudioPolicies.
    useEffect(() => { setProjectAudioPolicies(mcpExtras.audioPolicy, mcpExtras.sceneAudioPolicies); }, [mcpExtras.audioPolicy, mcpExtras.sceneAudioPolicies]);
    useEffect(() => subscribeAudioPolicies((value, source) => {
        if (source !== 'user') return;
        setMcpExtras(prev => ({ ...prev, audioPolicy: value.global, sceneAudioPolicies: value.scenes }));
    }), []);
    // Where the music and sound effects come from (plan 70): the film and scene levels are saved as musicSource and sceneMusicSources.
    useEffect(() => { setProjectMusicSources(mcpExtras.musicSource, mcpExtras.sceneMusicSources, { placeClips: mcpExtras.musicPlaceClips, approved: mcpExtras.musicAutoApproved }); }, [mcpExtras.musicSource, mcpExtras.sceneMusicSources, mcpExtras.musicPlaceClips, mcpExtras.musicAutoApproved]);
    useEffect(() => subscribeMusicSources((value, source) => {
        if (source !== 'user') return;
        setMcpExtras(prev => ({ ...prev, musicSource: value.global, sceneMusicSources: value.scenes, musicPlaceClips: value.placeClips, musicAutoApproved: value.approved }));
    }), []);
    // Continuity defects the person marked as intended are saved with the project (continuityOverrides).
    useEffect(() => { setContinuityOverrides(mcpExtras.continuityOverrides); }, [mcpExtras.continuityOverrides]);
    useEffect(() => subscribeContinuityOverrides((value, source) => {
        if (source !== 'user') return;
        setMcpExtras(prev => ({ ...prev, continuityOverrides: value }));
    }), []);
    const handleCampaignsChange = useCallback((change: (saved: unknown) => unknown) => setMcpExtras(prev => ({ ...prev, brandCampaigns: change(prev.brandCampaigns) })), []);
    const handleSoundMixChange = useCallback((mix: unknown) => setMcpExtras(prev => ({ ...prev, soundMix: mix })), []);
    const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
    const [activeTrackId, setActiveTrackId] = useState<string | null>(INITIAL_TRACKS[0]?.id || null);
    const [playheadPosition, setPlayheadPosition] = useState(0);
    const [isSnappingEnabled, setIsSnappingEnabled] = useState(true);
    const [editTrimMode, setEditTrimMode] = useState<'normal' | 'ripple' | 'roll' | 'slip' | 'slide'>('normal');
    // Typing in the script is one undo step per pause, not one per letter.
    const [
        storyBible,
        setStoryBibleWithHistory,
        undoStoryBible,
        redoStoryBible,
        canUndoStoryBible,
        canRedoStoryBible,
        resetStoryBible,
        amendStoryBible,
    ] = useHistoryState<StoryBible>(INITIAL_BIBLE, undefined, 1200);
    useEffect(() => {
        setCurrentProjectTextOverride(storyBible.pipelineTextOverride);
        return () => setCurrentProjectTextOverride(null);
    }, [storyBible.pipelineTextOverride]);
    const [projectCollaboration, setProjectCollaboration] = useState<ProjectCollaboration>(DEFAULT_PROJECT_COLLABORATION);
    const [projectSync, setProjectSync] = useState<ProjectSyncConfig>(DEFAULT_PROJECT_SYNC);
    const [projectSyncStatus, setProjectSyncStatus] = useState<ProjectSyncStatus>({ state: 'idle' });
    const [realtimePresence, setRealtimePresence] = useState<ProjectCollaborationPresence[]>([]);
    const [realtimeStatus, setRealtimeStatus] = useState<'DISCONNECTED' | ProjectRealtimeStatus>('DISCONNECTED');
    const [collaborationDocStatus, setCollaborationDocStatus] = useState<'disabled' | 'idle' | 'connecting' | 'connected' | 'disconnected' | 'error'>('disabled');
    const [collaborativeLocks, setCollaborativeLocks] = useState<ProjectCollaborativeLock[]>([]);
    const [projectHubActivePhase, setProjectHubActivePhase] = useState<ProjectHubPhase | null>(null);
    const [projectHubRequestedPhase, setProjectHubRequestedPhase] = useState<ProjectHubPhase | null>(null);
    const [projectHubActiveShotNumber, setProjectHubActiveShotNumber] = useState<number | null>(null);
    const [studioAgentAssistantControlActive, setStudioAgentAssistantControlActive] = useState(false);
    const [studioAgentTasks, setStudioAgentTasks] = useState<StudioAgentTask[]>([]);
    const [studioAgentActiveTaskId, setStudioAgentActiveTaskId] = useState<string | null>(null);
    const [studioAgentApprovalBundle, setStudioAgentApprovalBundle] = useState<StudioAgentApprovalBundle | null>(null);
    const [latestAgentActivity, setLatestAgentActivity] = useState<{
        actorName: string;
        detail: string;
        createdAt: string;
    } | null>(null);
    const [
        references,
        setReferencesWithHistory,
        undoReferences,
        redoReferences,
        canUndoReferences,
        canRedoReferences,
        resetReferences,
    ] = useHistoryState<ReferenceItem[]>([]);
    const [avatars, setAvatars] = useState<AvatarProfile[]>([]);
    const [profiles, setProfiles] = useState<UserProfile[]>([]);
    const [activeProfileId, setActiveProfileId] = useState<string | null>(null);
    const [
        shotPrompts,
        setShotPromptsWithHistory,
        undoShotPrompts,
        redoShotPrompts,
        canUndoShotPrompts,
        canRedoShotPrompts,
        resetShotPrompts,
    ] = useHistoryState<ShotPrompt[]>([]);
    const [reviewData, setReviewData] = useState<ReviewData>(INITIAL_REVIEW_DATA);
    const [namingTemplates, setNamingTemplates] = useState<NamingTemplate[]>([]);
    const [usageLedger, setUsageLedger] = useState<UsageLedger>(INITIAL_USAGE_LEDGER);
    /** The job attempts already in the ledger, so a repeated completion is stopped before it is added or sent to the cloud. */
    const usageAttemptKeys = useRef<Set<string>>(new Set());
    useEffect(() => {
        usageAttemptKeys.current = new Set(usageLedger.entries.map((entry) => usageEntryKey(entry)).filter((key): key is string => key !== null));
    }, [usageLedger]);
    // The scene, shot, job and outcome that a route claims for an entry after its call (plan 98, stage 3).
    useEffect(() => {
        const unsubscribe = subscribeUsageUpdates((id, patch) => {
            setUsageLedger((prev) => {
                const entries = applyUsageUpdate(prev.entries, id, patch);
                return entries === prev.entries ? prev : { ...prev, entries };
            });
        });
        return () => { unsubscribe(); };
    }, []);
    // Estimates made before a batch are saved with the ledger, so the cost screen can show them beside the real cost (APP-822).
    useEffect(() => {
        const unsubscribe = subscribeCostEstimates((records) => {
            setUsageLedger((prev) => ({ ...prev, estimates: mergeCostEstimates(prev.estimates, records) }));
        });
        return () => { unsubscribe(); };
    }, []);
    const [costSettings, setCostSettings] = useState<CostSettings>(DEFAULT_COST_SETTINGS);
    const [waveformCache, setWaveformCache] = useState<WaveformCache>({});
    const [nodeGraph, setNodeGraph] = useState<NodeGraphState | null>(null);
    const [designCanvasState, setDesignCanvasState] = useState<DesignCanvasState | null>(null);
    const [setDesignState, setSetDesignState] = useState<SetDesignState | null>(null);
    const [sceneMapState, setSceneMapState] = useState<SceneMapState | null>(null);
    const [previsState, setPrevisState] = useState<PrevisState | null>(null);
    const [cueTimelineState, setCueTimelineState] = useState<CueTimelineState>(EMPTY_CUE_TIMELINE_STATE);
    const [choreographyState, setChoreographyState] = useState<ChoreographyState>(EMPTY_CHOREOGRAPHY_STATE);
    const [auteurScriptState, setAuteurScriptState] = useState<AuteurScriptState>(EMPTY_AUTEUR_SCRIPT_STATE);
    const [sceneWallState, setSceneWallState] = useState<SceneWallState | null>(null);
    const [worldGenState, setWorldGenState] = useState<WorldGenerationState | null>(null);
    const [analysisVideoFile, setAnalysisVideoFile] = useState<File | null>(null);
    const [analysisVideoUrl, setAnalysisVideoUrl] = useState<string | null>(null);
    const [analysisScriptText, setAnalysisScriptText] = useState('');
    const [analysisResult, setAnalysisResult] = useState<NeurocinematicsAnalysisResult | null>(null);
    const [videoGenSeed, setVideoGenSeed] = useState<MediaItem | null>(null);
    // Text ScriptFlow hands to the Voice page; consumed once there.
    const [voiceSeedText, setVoiceSeedText] = useState<string | null>(null);
    const [photoSeedImage, setPhotoSeedImage] = useState<string | null>(null);
    // A finished picture or clip sent from a Create page to the Upscale page with the output size already set (plan 54).
    const [upscaleSeed, setUpscaleSeed] = useState<UpscaleSeed | null>(null);
    const sendToUpscale = (item: MediaItem) => {
        const seed = makeUpscaleSeed(item);
        if (!seed) return;
        setUpscaleSeed(seed);
        setActiveWorkspace('UPSCALE');
    };
    const sendPicturesToUpscale = (pictures: Array<{ name: string; url: string }>) => {
        const seed = makeUpscaleBatchSeed(pictures);
        if (!seed) return;
        setUpscaleSeed(seed);
        setActiveWorkspace('UPSCALE');
    };
    const [swapSeed, setSwapSeed] = useState<SwapSeed | null>(null);
    // The clip is handed over once: Avatar opened later from the sidebar starts empty.
    useEffect(() => { if (activeWorkspace !== 'AVATAR') setSwapSeed(null); }, [activeWorkspace]);
    const [compositingSeedVideo, setCompositingSeedVideo] = useState<string | null>(null);
    const [apiKeyReady, setApiKeyReady] = useState(false);
    const [isLiveVisible, setIsLiveVisible] = useState(false);
    const [modalConfig, setModalConfig] = useState<OptionsModalConfig | null>(null);
    const [modalSubmitHandler, setModalSubmitHandler] = useState<((values: any, pricing?: PricingResult | null) => void | Promise<void>) | null>(null);
    const [isPlaying, setIsPlaying] = useState(false);
    const [isAssistantVisible, setIsAssistantVisible] = useState(false);
    const [assistantPrefill, setAssistantPrefill] = useState<{ text: string; nonce: number } | null>(null);
    const handleAskAssistant = useCallback((text: string) => {
        setAssistantPrefill({ text, nonce: Date.now() });
        setIsAssistantVisible(true);
    }, []);
    const [projectPath, setProjectPath] = useState<string | null>(null);
    // The open project's own spending limit (audit F-0075).
    useEffect(() => { setSpendProject(projectPath); }, [projectPath]);
    // What is typed on a page is kept for the project it was typed in.
    useEffect(() => { setDraftProject(draftProjectKey(projectPath, 'unsaved')); }, [projectPath]);
    const [assistantUnsavedProjectId, setAssistantUnsavedProjectId] = useState(() => getUnsavedAssistantProjectId(localStorage));
    const [projectName, setProjectName] = useState<string | null>(null);
    // A picture run belongs to the project it was started in.
    useEffect(() => { stopConceptRunForOtherProject(projectPath || ''); }, [projectPath]);
    const assistantProjectId = useMemo(() => projectPath ? hashAssistantProjectPath(projectPath) : assistantUnsavedProjectId, [assistantUnsavedProjectId, projectPath]);
    useEffect(() => {
        const workspaceLabel = activeWorkspace
            .toLowerCase()
            .split('_')
            .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
            .join(' ');
        setTaskCenterContext({
            projectId: assistantProjectId,
            workspaceId: activeWorkspace.toLowerCase().replaceAll('_', '-'),
            originLabel: `${projectName || 'Untitled project'} · ${workspaceLabel}`,
        });
    }, [activeWorkspace, assistantProjectId, projectName]);
    const [assistantActiveThread, setAssistantActiveThread] = useState<{ id: string; title: string }>({ id: 'default', title: 'Conversation' });
    const [lastAgentApplyBatch, setLastAgentApplyBatch] = useState<AgentApplyBatchSummary | null>(null);
    const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
    // False between choosing a new folder and the first save: the header must not say "Saved" yet.
    const [projectFileWritten, setProjectFileWritten] = useState(true);
    const [lastAutoSavedAt, setLastAutoSavedAt] = useState<string | null>(null);
    const [isProjectSaving, setIsProjectSaving] = useState(false);
    // Mirrors isProjectSaving for saveProjectAt's own re-entrancy wait below (a closed-over
    // state value would be stale across awaits inside that same async function).
    const isProjectSavingRef = useRef(false);
    const [isAutoSaving, setIsAutoSaving] = useState(false);
    // Mirrors isAutoSaving for use inside async functions (saveProjectAt's wait loop below),
    // where a closed-over state value would be stale across awaits.
    const isAutoSavingRef = useRef(false);
    const reportedMissingRef = useRef('');
    const [isProjectLoading, setIsProjectLoading] = useState(false);
    const [projectRecovery, setProjectRecovery] = useState<{
        source: string;
        primaryError: string;
        readOnlyUntilExplicitSave: boolean;
    } | null>(null);
    // Set when the opened project.json was written by a newer build than this one. The project is shown read-only:
    // saving it with this build could drop what the newer build added.
    const [projectNewerVersion, setProjectNewerVersion] = useState<{ fileVersion: number; supported: number } | null>(null);
    const designLayout = useDesignLayout();
    useEffect(() => startJobHistory(), []);
    const [uiMode, setUiMode] = useState<UIMode>(getInitialUIMode);
    const [theme, setTheme] = useState<Theme>(getInitialTheme);
    const [shortcuts, setShortcuts] = useState<ShortcutMap>(getInitialShortcuts);
    const [autosaveSettings, setAutosaveSettings] = useState<AutosaveSettings>(getInitialAutosaveSettings);
    const [startupPreferences, setStartupPreferences] = useState<StartupPreferences>(getInitialStartupPreferences);
    const [studioAgentYieldedToManualControl, setStudioAgentYieldedToManualControl] = useState(false);
    const [studioAgentYieldReason, setStudioAgentYieldReason] = useState<string | null>(null);
    const [restoredStudioAgentApproval, setRestoredStudioAgentApproval] = useState<{ approval: StudioAgentApprovalRequest; input: Record<string, unknown> } | null>(null);
    const [showOnboarding, setShowOnboarding] = useState(() => {
        if (typeof window === 'undefined') return false;
        return window.localStorage.getItem(ONBOARDING_COMPLETED_KEY) !== 'true';
    });
    const realtimeSessionRef = useRef<ProjectRealtimeSession | null>(null);
    const collaborativeSessionRef = useRef<StructuredCollaborativeProjectSession | null>(null);
    const collaborativeSnapshotSignatureRef = useRef('');
    const studioAgentTasksRef = useRef<StudioAgentTask[]>([]);
    const studioAgentApprovalBundleRef = useRef<StudioAgentApprovalBundle | null>(null);
    const studioAgentRunningTaskIdRef = useRef<string | null>(null);
    const handoffHydrationEpochRef = useRef(0);
    const [handoffHydrationEpoch, setHandoffHydrationEpoch] = useState(0);
    const skipCollaborativePushSignatureRef = useRef<string | null>(null);
    const claimedStoryboardLockRef = useRef<string | null>(null);
    const claimedTimelineLockRef = useRef<string | null>(null);
    const projectHubAutomationRef = useRef<ProjectHubStudioAutomationBindings | null>(null);
    const localCursorRef = useRef<ProjectCollaborationPresence['cursor']>(null);
    const lastCursorPresenceAtRef = useRef(0);
    const setTimelineClips = useCallback<React.Dispatch<React.SetStateAction<TimelineClip[]>>>((nextTimelineClips) => {
        lastHistoryDomainRef.current = 'timeline';
        setTimelineClipsWithHistory(nextTimelineClips);
    }, [setTimelineClipsWithHistory]);
    const setMediaItems = useCallback<React.Dispatch<React.SetStateAction<MediaItem[]>>>((nextMediaItems) => {
        lastHistoryDomainRef.current = 'media';
        setMediaItemsWithHistory(nextMediaItems);
    }, [setMediaItemsWithHistory]);
    const setStoryBible = useCallback<React.Dispatch<React.SetStateAction<StoryBible>>>((nextStoryBible) => {
        lastHistoryDomainRef.current = 'story';
        setStoryBibleWithHistory(nextStoryBible);
    }, [setStoryBibleWithHistory]);
    // Plan 108: a project made from a series episode gets the series intro and end card in its export (the saved timeline is not changed).
    // Kept with the episode it was read for, so another project's intro is never used and an export waits for its own.
    const [seriesPack, setSeriesPack] = useState<{ key: string; plan: PackagingPlan | null }>({ key: '', plan: null });
    const seriesLinkSeriesId = storyBible.seriesEpisode?.seriesId;
    const seriesLinkEpisodeId = storyBible.seriesEpisode?.episodeId;
    const seriesLinkSeconds = storyBible.seriesEpisode?.episodeSeconds;
    useEffect(() => {
        // Read as soon as the project is open, not only on the Export page: an autonomous run makes the final video before anyone opens that page (APP-1152).
        // It is read again each time the page changes, so a change to the intro or end card is picked up when the Export page is opened.
        const key = packKey({ seriesId: seriesLinkSeriesId, episodeId: seriesLinkEpisodeId });
        if (!seriesLinkSeriesId || !seriesLinkEpisodeId) { setSeriesPack({ key, plan: null }); return undefined; }
        let off = false;
        getSeriesStore().get(seriesLinkSeriesId)
            .then((series) => { if (!off) setSeriesPack({ key, plan: planForEpisode(series, seriesLinkEpisodeId, seriesLinkSeconds) }); })
            .catch(() => { if (!off) setSeriesPack({ key, plan: null }); });
        return () => { off = true; };
    }, [activeWorkspace, seriesLinkSeriesId, seriesLinkEpisodeId, seriesLinkSeconds]);
    const seriesPackLink = { seriesId: seriesLinkSeriesId, episodeId: seriesLinkEpisodeId };
    const seriesPackPending = packPending(seriesPackLink, seriesPack.key);
    const seriesPackPlan = seriesPack.key === packKey(seriesPackLink) ? seriesPack.plan : null;
    const exportPackaged = useMemo(() => {
        if (!seriesPackPlan) return null;
        const made = packagedClips(timelineClips, mediaItems, seriesPackPlan);
        return made.added > 0 ? { clips: made.clips, media: [...mediaItems, ...made.media] } : null;
    }, [seriesPackPlan, timelineClips, mediaItems]);
    const setReferences = useCallback<React.Dispatch<React.SetStateAction<ReferenceItem[]>>>((nextReferences) => {
        lastHistoryDomainRef.current = 'references';
        setReferencesWithHistory(nextReferences);
    }, [setReferencesWithHistory]);
    const setShotPrompts = useCallback<React.Dispatch<React.SetStateAction<ShotPrompt[]>>>((nextShotPrompts) => {
        lastHistoryDomainRef.current = 'shots';
        // Every change to the shots passes through here, so each shot always has its id and up-to-date out-of-date tracking (Release 1b).
        setShotPromptsWithHistory((previous) => reconcileShotTracking(typeof nextShotPrompts === 'function' ? nextShotPrompts(previous) : nextShotPrompts));
    }, [setShotPromptsWithHistory]);
    // A result that arrives after its project was closed goes into that project, not the open one (audit F-0011).
    /** Studio tools that stay open once visited (see `keepAlive` in the registry). */
    const keptToolsRef = useRef(new Set<string>());
    const [nodesRunning, setNodesRunning] = useState(false);
    const [upscaleHasWork, setUpscaleHasWork] = useState(false);
    const lateRef = useRef<LateResults | null>(null);
    lateRef.current ??= createLateResults({
        writeSaved: (folder, changes) => writeLateResults(folder, changes, (shots) => reconcileShotTracking(normalizeShotPromptList(shots))),
        onSaved: (folder) => notify(`A result that arrived after you switched project was saved into ${folder}.`, { tone: 'info', key: 'late-saved' }),
        onLost: (folder, error) => notify(folder
            ? `A result for ${folder} could not be saved: ${error instanceof Error ? error.message : String(error)}`
            : 'A result arrived for a project that was never saved, so it was dropped.', { tone: 'warning', sticky: true }),
    });
    const late = lateRef.current;
    const [projectOwner, setProjectOwner] = useState<ProjectOwner>(() => late.owner());
    // The setters the project page gets, tied to the project it is drawn for.
    const liveSettersRef = useRef({ setStoryBible, setShotPrompts, setReferences, setMediaItems, setProjectCollaboration });
    liveSettersRef.current = { setStoryBible, setShotPrompts, setReferences, setMediaItems, setProjectCollaboration };
    mediaKeeper.bind = () => {
        const keep = late.bind(late.owner(), 'mediaItems', (value: unknown) => (liveSettersRef.current.setMediaItems as (next: unknown) => void)(value));
        return (item) => keep((previous: unknown[]) => [...previous, item]);
    };
    const ownedSetters = useMemo(() => {
        const bound = <K extends keyof typeof liveSettersRef.current>(name: K, field: string) => (
            late.bind(projectOwner, field, ((value: unknown) => (liveSettersRef.current[name] as (next: unknown) => void)(value))) as (typeof liveSettersRef.current)[K]
        );
        return {
            setStoryBible: bound('setStoryBible', 'storyBible'),
            setShotPrompts: bound('setShotPrompts', 'shotPrompts'),
            setReferences: bound('setReferences', 'references'),
            setMediaItems: bound('setMediaItems', 'mediaItems'),
            setProjectCollaboration: bound('setProjectCollaboration', 'collaboration'),
        };
    }, [late, projectOwner]);
    /** Stops the batches of the project that is being left, and says what waits there. */
    const holdOpenRuns = () => {
        const waiting = holdBatchesOf(projectPath || '');
        if (waiting && projectPath) notify(`${waiting} item${waiting === 1 ? ' waits' : 's wait'} in ${projectName || projectPath}. Open it and press Resume.`, { tone: 'info' });
    };
    /** A never-saved project cannot receive late results, so it asks while something is still being made. False: stay. */
    const settleUnsavedWork = async (): Promise<boolean> => {
        if (projectPath || !(hasRunningBatch() || getConceptRun().running || getRunningShotKeys().length > 0 || hasPendingWork(shotPrompts) || hasPendingWork(references))) return true;
        const answer = await chooseAction('Something is still being made for this project, and it has no folder yet. Save it first to keep the result.', { title: 'Project not saved', confirmLabel: 'Save first', extraLabel: 'Switch anyway', cancelLabel: 'Cancel' });
        if (answer !== 'confirm') return answer === 'extra';
        const saved = await saveProjectAt(undefined, { throwOnError: false });
        if (saved) late.named(saved.folderPath);
        return Boolean(saved);
    };

    // Shots remember the id of each reference they name; a rename of a reference changes the names in exactly the slots that hold its id.
    const referenceNamesRef = useRef<ReferenceNames>(new Map());
    useEffect(() => {
        const previous = referenceNamesRef.current;
        referenceNamesRef.current = referenceNameMap(references);
        // While a project is still loading its references the shots must keep the ids they were saved with.
        if (references.length === 0) return;
        const next = reconcileReferenceLinks(shotPrompts, references, previous);
        if (next !== shotPrompts) setShotPrompts(next);
    }, [references, shotPrompts, setShotPrompts]);
    // When shots are renumbered or one is inserted, the links that name a shot by its number follow the shot (by its id): review tasks and
    // annotations, scene map elements, scene wall scenes, extra assets.
    const shotsForLinksRef = useRef<ShotPrompt[]>([]);
    useEffect(() => {
        const before = shotsForLinksRef.current;
        shotsForLinksRef.current = shotPrompts;
        const changes = shotNumberChanges(before, shotPrompts);
        if (changes.size === 0) return;
        setReviewData((previous) => remapReviewShotLinks(previous, changes));
        setSceneMapState((previous) => remapLinkedShotNumbers(previous, changes));
        setSetDesignState((previous) => remapLinkedShotNumbers(previous, changes));
        setSceneWallState((previous) => remapLinkedShotNumbers(previous, changes));
        setPrevisState((previous) => remapPrevisShotNumbers(previous, changes));
        amendStoryBible((previous) => {
            const extra = remapLinkedShotNumbers(previous.extraAssets, changes);
            return extra === previous.extraAssets ? previous : { ...previous, extraAssets: extra };
        });
    }, [shotPrompts]);
    // Scene Map (Kameraplan) ↔ project state for UI and MCP tools (scene_map_*).
    useSceneMapBridge({
        setDesign: setDesignState,
        setSetDesign: setSetDesignState,
        shotPrompts,
        setShotPrompts: (next) => setShotPrompts(next),
        references,
        sceneMap: sceneMapState,
        setSceneMap: setSceneMapState,
        projectPath,
        projectName: projectName || storyBible.title,
        openSceneMap: () => setActiveWorkspace('SCENE_MAP'),
    });
    // One selection and one undo history for the 2D camera plan and the 3D set.
    // Waveforms for every audio item, not only drag-and-drop imports: audio imported by path
    // (Media page, MCP media_import, library) or loaded with a project otherwise showed no wave.
    const waveformPendingRef = useRef<Set<string>>(new Set());
    useEffect(() => {
        mediaItems.forEach((item) => {
            if (item.type !== 'audio' || !item.url) return;
            if (waveformCache[item.id] || waveformPendingRef.current.has(item.id)) return;
            waveformPendingRef.current.add(item.id);
            generateWaveformData(item.url).then((data) => {
                if (data.length > 0) setWaveformCache((prev) => (prev[item.id] ? prev : { ...prev, [item.id]: data }));
            });
        });
    }, [mediaItems, waveformCache]);
    useEffect(() => connectSetDesignSelection(), [projectPath]);
    useEffect(() => connectSetDesignHistory(), []);
    const activeProfile = profiles.find(profile => profile.id === activeProfileId) || profiles[0] || null;
    const isDirector = activeProfile?.role === 'director';
    const activeRole = activeProfile?.role || 'artist';
    const canViewPricing = costSettings.visibility?.[activeRole] ?? true;
    const canOpenDesignSystem = uiMode === 'pro';
    const showLiveConversationTool = uiMode !== 'beginner';
    const sceneWallFeatureAvailable = uiMode === 'pro';
    const sceneWallEnabled = Boolean(sceneWallState && sceneWallState.enabled !== false);
    const baseAllowedWorkspaces = useMemo(
        () => filterWorkspacesForRole(getAllowedWorkspacesForMode(uiMode), isDirector),
        [isDirector, uiMode],
    );
    const allowedWorkspaces = useMemo(
        () => baseAllowedWorkspaces.filter((workspace) => workspace !== 'SCENE_WALL' || sceneWallEnabled),
        [baseAllowedWorkspaces, sceneWallEnabled],
    );
    const allowedWorkspaceSet = useMemo(() => new Set<Workspace>(allowedWorkspaces), [allowedWorkspaces]);
    const canAccessWorkspace = useCallback(
        (workspace: Workspace) => allowedWorkspaceSet.has(workspace),
        [allowedWorkspaceSet],
    );
    hiddenPageReasonRef.current = (workspace) => {
        if (canAccessWorkspace(workspace)) return null;
        const mode = (['advanced', 'pro'] as UIMode[]).find((entry) => getAllowedWorkspacesForMode(entry).includes(workspace));
        return mode && !getAllowedWorkspacesForMode(uiMode).includes(workspace)
            ? `That page is part of ${UI_MODE_META[mode].label} mode. Change the mode to open it.`
            : null;
    };
    const getPreferredHistoryDomain = useCallback((direction: 'undo' | 'redo'): AppHistoryDomain | null => {
        return selectAppHistoryDomain({
            activeWorkspace,
            lastDomain: lastHistoryDomainRef.current,
            availability: {
                timeline: direction === 'undo' ? canUndoTimelineClips : canRedoTimelineClips,
                references: direction === 'undo' ? canUndoReferences : canRedoReferences,
                shots: direction === 'undo' ? canUndoShotPrompts : canRedoShotPrompts,
                media: direction === 'undo' ? canUndoMediaItems : canRedoMediaItems,
                story: direction === 'undo' ? canUndoStoryBible : canRedoStoryBible,
            },
        });
    }, [
        activeWorkspace,
        canRedoMediaItems,
        canRedoReferences,
        canRedoShotPrompts,
        canRedoStoryBible,
        canRedoTimelineClips,
        canUndoMediaItems,
        canUndoReferences,
        canUndoShotPrompts,
        canUndoStoryBible,
        canUndoTimelineClips,
    ]);
    const undo = useCallback(() => {
        const domain = getPreferredHistoryDomain('undo');
        if (domain === 'story') {
            lastHistoryDomainRef.current = 'story';
            undoStoryBible();
            return;
        }
        if (domain === 'references') {
            lastHistoryDomainRef.current = 'references';
            undoReferences();
            return;
        }
        if (domain === 'shots') {
            lastHistoryDomainRef.current = 'shots';
            undoShotPrompts();
            return;
        }
        if (domain === 'media') {
            lastHistoryDomainRef.current = 'media';
            undoMediaItems();
            return;
        }
        if (domain === 'timeline') {
            lastHistoryDomainRef.current = 'timeline';
            undoTimelineClips();
        }
    }, [getPreferredHistoryDomain, undoMediaItems, undoReferences, undoShotPrompts, undoStoryBible, undoTimelineClips]);
    const redo = useCallback(() => {
        const domain = getPreferredHistoryDomain('redo');
        if (domain === 'story') {
            lastHistoryDomainRef.current = 'story';
            redoStoryBible();
            return;
        }
        if (domain === 'references') {
            lastHistoryDomainRef.current = 'references';
            redoReferences();
            return;
        }
        if (domain === 'shots') {
            lastHistoryDomainRef.current = 'shots';
            redoShotPrompts();
            return;
        }
        if (domain === 'media') {
            lastHistoryDomainRef.current = 'media';
            redoMediaItems();
            return;
        }
        if (domain === 'timeline') {
            lastHistoryDomainRef.current = 'timeline';
            redoTimelineClips();
        }
    }, [getPreferredHistoryDomain, redoMediaItems, redoReferences, redoShotPrompts, redoStoryBible, redoTimelineClips]);
    const canUndo = canUndoTimelineClips || canUndoReferences || canUndoShotPrompts || canUndoMediaItems || canUndoStoryBible;
    const canRedo = canRedoTimelineClips || canRedoReferences || canRedoShotPrompts || canRedoMediaItems || canRedoStoryBible;
    const localCollaborator = useMemo<ProjectCollaborator>(() => {
        const preferredName =
            activeProfile?.name?.trim() ||
            user?.name?.trim() ||
            user?.email?.split('@')[0] ||
            'Local Studio';
        const matchingCollaborator =
            projectCollaboration.collaborators.find((collaborator) => user?.email && collaborator.email === user.email) ||
            projectCollaboration.collaborators.find((collaborator) => collaborator.name === preferredName);

        return {
            id:
                matchingCollaborator?.id ||
                user?.id ||
                `local-${preferredName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')}`,
            name: matchingCollaborator?.name || preferredName,
            role: matchingCollaborator?.role || mapProfileToCollaboratorRole(activeProfile?.role),
            email: matchingCollaborator?.email || user?.email,
        };
    }, [activeProfile?.name, activeProfile?.role, projectCollaboration.collaborators, user?.email, user?.id, user?.name]);
    const localPresenceStatus = useMemo<ProjectCollaborationPresence['status']>(() => {
        if (isProjectSaving || isAutoSaving || projectSyncStatus.state === 'checking') return 'syncing';
        if (activeWorkspace === 'EXPORT') return 'rendering';
        if (activeWorkspace === 'REVIEW' || activeWorkspace === 'REQUESTS') return 'reviewing';
        return 'active';
    }, [activeWorkspace, isAutoSaving, isProjectSaving, projectSyncStatus.state]);
    const projectRealtimeId = useMemo(() => {
        const base = projectPath || projectName || storyBible.title || '';
        const normalized = base.trim();
        if (!normalized) return null;
        // Without the team in the channel id, any two unsaved/untitled projects from completely
        // unrelated teams (both still at the default "Untitled Project" title) would collide onto
        // the exact same Supabase Realtime channel, each seeing the other's live cursor,
        // presence and shot/clip selection.
        return teamId ? `${teamId}:${normalized}` : normalized;
    }, [projectName, projectPath, storyBible.title, teamId]);

    // The player shows the logos of the open project's brand kit.
    useEffect(() => { setActiveBrandKitId(storyBible.brandKitId); }, [storyBible.brandKitId]);
    const resolvedCreativeDNA = useMemo(
        () => resolveCreativeDNAProfile({ storyBible }),
        [storyBible],
    );
    const collaborativeSnapshot = useMemo(() => ({
        shotPrompts,
        reviewData,
        timelineClips,
        timelineTracks,
        selectedClipId,
    }), [reviewData, selectedClipId, shotPrompts, timelineClips, timelineTracks]);
    // No collaboration server means no second reader of the shared document: skip the
    // fingerprint and the document itself (see the session effect below).
    const collaborationServerConfigured = isCollaborationServerConfigured(env.hocuspocus.url);
    const collaborativeSnapshotSignature = useMemo(
        () => (collaborationServerConfigured ? buildCollaborativeSnapshotSignature(collaborativeSnapshot) : ''),
        [collaborationServerConfigured, collaborativeSnapshot],
    );
    const resolveCreativeDNAForImageUrl = useCallback((imageUrl: string) => {
        const matchedShot = shotPrompts.find((shot) =>
            [
                shot.imageUrl,
                shot.sketchUrl,
                shot.startFrameUrl,
                shot.endFrameUrl,
                shot.openPoseReferenceUrl,
                shot.openPoseSourceUrl,
            ].includes(imageUrl),
        );

        if (!matchedShot) {
            return resolvedCreativeDNA;
        }

        const sceneOverride = findCreativeDNASceneOverride(storyBible, {
            sceneNumber: matchedShot.sceneNumber,
            sceneSlugline: matchedShot.sceneSlugline,
        });

        return resolveCreativeDNAProfile({
            storyBible,
            sceneOverride,
            shotOverride: matchedShot.creativeDNAOverride || null,
        });
    }, [resolvedCreativeDNA, shotPrompts, storyBible]);
    const activeCollaborativeLocks = useMemo(
        () =>
            collaborativeLocks.filter((lock) => {
                if (!lock.expiresAt) return true;
                return new Date(lock.expiresAt).getTime() > Date.now();
            }),
        [collaborativeLocks],
    );
    const updateCollaborativeLockState = useCallback((
        nextLock: ProjectCollaborativeLock,
        action: 'claim' | 'release',
    ) => {
        setCollaborativeLocks((prev) => {
            const filtered = prev.filter(
                (entry) => !(entry.scope === nextLock.scope && entry.key === nextLock.key),
            );
            if (action === 'release') {
                return filtered;
            }
            return [...filtered, nextLock];
        });
    }, []);
    const changeRequests = reviewData.changeRequests ?? [];
    const requestSummaries = useMemo(() => {
        const normalize = (value: string) => value.trim().toLowerCase();
        return changeRequests.map((request) => {
            const target = normalize(request.targetName);
            const affectedShots = shotPrompts
                .filter((shot) => {
                    if (request.shots?.length) return request.shots.includes(shot.shot);
                    if (request.type === 'character') {
                        return shot.characters?.some((name) => normalize(name) === target);
                    }
                    if (request.type === 'environment') {
                        return normalize(shot.environment || '') === target;
                    }
                    if (request.type === 'product' || request.type === 'brand') {
                        const productMatch = shot.products?.some((name) => normalize(name) === target);
                        const textMatch =
                            normalize(shot.prompt || '').includes(target) ||
                            normalize(shot.description || '').includes(target);
                        return Boolean(productMatch || textMatch);
                    }
                    return false;
                })
                .map((shot) => shot.shot);
            return { ...request, affectedShots };
        });
    }, [changeRequests, shotPrompts]);
    const autosaveTimerRef = useRef<number | null>(null);
    const autosaveRetryRef = useRef<(() => void) | null>(null);
    const lastAutoSaveRef = useRef<number>(0);
    const suppressAutosaveRef = useRef(true);
    const autoSaveFailureNotifiedRef = useRef(false);
    const isHydratingRef = useRef(false);
    const playbackRafRef = useRef<number | null>(null);
    const playheadRef = useRef(0);
    const projectFileMtimeRef = useRef<number | null>(null);
    const syncStatusRef = useRef<ProjectSyncStatus>({ state: 'idle' });
    const sessionIdRef = useRef(`session-${Date.now()}-${Math.random().toString(16).slice(2)}`);
    const startupAppliedRef = useRef(false);
    const projectHubActivePhaseRef = useRef<ProjectHubPhase | null>(null);
    const assistantExplicitAgentIntentRef = useRef(false);

    const isElectron =
        typeof window !== 'undefined' &&
        (Boolean(window.electron?.project) ||
            navigator.userAgent.toLowerCase().includes(' electron/'));

    const waitForProjectHubAutomation = useCallback(async () => {
        // Project Hub is a lazy-loaded chunk (`const ProjectHubWorkspace = lazy(...)`): its first
        // mount in a session has to fetch and evaluate that chunk before it registers its
        // bindings, which can take longer than a handful of animation frames. Wait by wall-clock
        // time, not by a fixed attempt count, so a cold first mount still succeeds (APP-966).
        try {
            return await pollUntilReady(() => projectHubAutomationRef.current, nextPaint, 10000);
        } catch {
            throw new Error('Project Hub automation is not ready yet.');
        }
    }, []);

    const ensureProjectHubAutomation = useCallback(async (phase?: ProjectHubPhase) => {
        if (activeWorkspace !== 'PROJECT') {
            setActiveWorkspace('PROJECT', 'project agent (ensureProjectHubAutomation)');
            await nextPaint();
        }
        if (phase && projectHubRequestedPhase !== phase) {
            setProjectHubRequestedPhase(phase);
        }
        const bindings = await waitForProjectHubAutomation();
        if (phase && projectHubRequestedPhase !== phase) {
            await nextPaint();
        }
        return bindings;
    }, [activeWorkspace, projectHubRequestedPhase, waitForProjectHubAutomation]);

    const studioSnapshot = useMemo<StudioAgentSnapshot>(() => ({
        projectName: projectName || storyBible.title || 'Untitled project',
        activeWorkspace,
        activeProjectPhase: projectHubActivePhase,
        selectedClipId,
        playheadPosition,
        timelineClipCount: timelineClips.length,
        timelineTrackCount: timelineTracks.length,
        storyboardShotCount: shotPrompts.length,
        referencesCount: references.length,
        draftReady: shotPrompts.some((shot) => Boolean(shot.imageUrl || shot.videoUrl)),
        creativeDNA: resolvedCreativeDNA,
        reviewCommentCount:
            reviewData.comments.length +
            (reviewData.directorFeedback?.length || 0) +
            (reviewData.changeRequests?.length || 0),
        collaboration: {
            collaboratorCount: Math.max(projectCollaboration.collaborators.length, realtimePresence.length),
            activePresenceCount: realtimePresence.filter((entry) => entry.status !== 'idle').length,
            syncProvider: projectSync.provider || null,
            autoSync: projectSync.autoSync !== false,
        },
    }), [
        activeWorkspace,
        playheadPosition,
        projectCollaboration.collaborators.length,
        projectHubActivePhase,
        projectName,
        projectSync.autoSync,
        projectSync.provider,
        realtimePresence,
        references.length,
        resolvedCreativeDNA,
        reviewData.changeRequests,
        reviewData.comments.length,
        reviewData.directorFeedback,
        selectedClipId,
        shotPrompts,
        storyBible.title,
        timelineClips.length,
        timelineTracks.length,
    ]);

    const pushRealtimePresence = useCallback((overrides: Partial<ProjectCollaborationPresence> = {}) => {
        const session = realtimeSessionRef.current;
        if (!session) return;
        void session.updatePresence({
            workspace: activeWorkspace,
            activePhase: projectHubActivePhase || undefined,
            activeShotNumber: projectHubActiveShotNumber,
            activeClipId: selectedClipId,
            status: localPresenceStatus,
            cursor: localCursorRef.current,
            ...overrides,
        });
    }, [
        activeWorkspace,
        localPresenceStatus,
        projectHubActivePhase,
        projectHubActiveShotNumber,
        selectedClipId,
    ]);

    useEffect(() => {
        projectHubActivePhaseRef.current = projectHubActivePhase;
    }, [projectHubActivePhase]);

    useEffect(() => {
        collaborativeSnapshotSignatureRef.current = collaborativeSnapshotSignature;
    }, [collaborativeSnapshotSignature]);

    useEffect(() => {
        studioAgentTasksRef.current = studioAgentTasks;
    }, [studioAgentTasks]);

    useEffect(() => {
        studioAgentApprovalBundleRef.current = studioAgentApprovalBundle;
    }, [studioAgentApprovalBundle]);

    // Chats are stored under a hash of the project folder; older entries did not record the folder itself.
    const resolveAssistantProjectPath = useCallback(
        (assistantId: string) => recentProjects.find((entry) => hashAssistantProjectPath(entry.path) === assistantId)?.path,
        [recentProjects],
    );
    const openProjectForChatRef = useRef<(path: string) => Promise<boolean>>(async () => false);
    const handleOpenProjectChat = useCallback(async (target: { projectId: string; path: string; label: string; threadTitle: string }) => {
        if (!(await confirmAction(`“${target.threadTitle}” belongs to the project “${target.label}”.\n\nOpen that project to continue the chat? The current project is saved first.`, { title: 'Open the chat’s project', confirmLabel: 'Open project' }))) return false;
        return openProjectForChatRef.current(target.path);
    }, []);

    const handleAssistantConversationContextChange = useCallback((context: { projectId: string; threadId: string; title: string }) => {
        if (context.projectId !== assistantProjectId) return;
        setAssistantActiveThread((current) => current.id === context.threadId && current.title === context.title
            ? current
            : { id: context.threadId, title: context.title });
    }, [assistantProjectId]);

    useEffect(() => {
        const record = loadStudioAgentHandoffRecord(localStorage, assistantProjectId, assistantActiveThread.id);
        studioAgentTasksRef.current = record.tasks;
        studioAgentApprovalBundleRef.current = record.approvalBundle;
        setStudioAgentTasks(record.tasks);
        setStudioAgentActiveTaskId(record.activeTaskId);
        setStudioAgentApprovalBundle(record.approvalBundle);
        setStudioAgentYieldedToManualControl(record.yielded);
        setStudioAgentYieldReason(record.yieldReason);
        setRestoredStudioAgentApproval(record.pendingApproval && record.pendingInput ? { approval: record.pendingApproval, input: record.pendingInput } : null);
        setStudioAgentAssistantControlActive(false);
        studioAgentRunningTaskIdRef.current = null;
        const nextEpoch = handoffHydrationEpochRef.current + 1;
        handoffHydrationEpochRef.current = nextEpoch;
        setHandoffHydrationEpoch(nextEpoch);
    }, [assistantActiveThread.id, assistantProjectId]);

    useEffect(() => {
        const timer = window.setInterval(() => {
            setCollaborativeLocks((prev) =>
                prev.filter((lock) => !lock.expiresAt || new Date(lock.expiresAt).getTime() > Date.now()),
            );
        }, 15000);
        return () => window.clearInterval(timer);
    }, []);

    // Stop pressed on the agent's row in the Activity drawer stops the whole run, same as the Stop Run button.
    const stopStudioAgentRunRef = useRef<(() => unknown) | null>(null);
    const {
        state: studioAgentState,
        execute: executeStudioAgent,
        approvePending: approvePendingStudioAgentActionRaw,
        rejectPending: rejectPendingStudioAgentActionRaw,
        cancelCurrent: cancelStudioAgentExecution,
        restorePending: restorePendingStudioAgentApproval,
    } = useStudioAgentRuntime({
        onCancelRequested: () => { stopStudioAgentRunRef.current?.(); },
        snapshot: studioSnapshot,
        actor: {
            id: localCollaborator.id,
            name: localCollaborator.name,
            role: localCollaborator.role,
            sessionId: sessionIdRef.current,
        },
        enabled: startupPreferences.studioAgentMode === 'agent',
        approvalMode: startupPreferences.studioAgentApprovalMode,
        onNavigateWorkspace: async (workspace) => {
            setActiveWorkspace(workspace, 'Studio Agent (onNavigateWorkspace)');
            await nextPaint();
        },
        onSetProjectPhase: async (phase) => {
            if (isProjectHubPhase(phase)) {
                setProjectHubRequestedPhase(phase);
                await ensureProjectHubAutomation(phase);
                for (let attempt = 0; attempt < 12; attempt += 1) {
                    if (projectHubActivePhaseRef.current === phase) {
                        break;
                    }
                    await nextPaint();
                }
            }
        },
        onSelectTimelineClip: async (clipId) => {
            setSelectedClipId(clipId || null);
            await nextPaint();
        },
        onWriteProjectScript: async ({ prompt, length, mode }) => {
            setProjectHubRequestedPhase('script');
            const bindings = await ensureProjectHubAutomation('script');
            return bindings.writeProjectScript({
                prompt,
                length,
                mode,
            });
        },
        onImproveProjectScript: async ({ instruction, targetScore, maxPasses }) => {
            setProjectHubRequestedPhase('script');
            const bindings = await ensureProjectHubAutomation('script');
            return bindings.improveProjectScript({
                instruction,
                targetScore,
                maxPasses,
            });
        },
        onGenerateProjectConcepts: async ({ limit }) => {
            setProjectHubRequestedPhase('concept');
            const bindings = await ensureProjectHubAutomation('concept');
            return bindings.generateProjectConcepts({ limit });
        },
        onGenerateEnvironmentAngles: async ({ environmentName }) => {
            setProjectHubRequestedPhase('concept');
            const bindings = await ensureProjectHubAutomation('concept');
            return bindings.generateEnvironmentAngles({ environmentName });
        },
        onBuildEnvironment3d: async ({ environmentName, engine }) => {
            setProjectHubRequestedPhase('concept');
            const bindings = await ensureProjectHubAutomation('concept');
            return bindings.buildEnvironment3d({ environmentName, engine });
        },
        onRunDirectorPass: async () => {
            setProjectHubRequestedPhase('director');
            const bindings = await ensureProjectHubAutomation('director');
            return bindings.runDirectorPass();
        },
        onApplyDirectorTreatment: async () => {
            setProjectHubRequestedPhase('director');
            const bindings = await ensureProjectHubAutomation('director');
            return bindings.applyDirectorTreatment();
        },
        onGenerateStoryboardImages: async ({ limit }) => {
            setProjectHubRequestedPhase('storyboard');
            const bindings = await ensureProjectHubAutomation('storyboard');
            return bindings.generateStoryboardImages({ limit });
        },
        onGenerateStoryboardVideos: async ({ limit }) => {
            setProjectHubRequestedPhase('filming');
            const bindings = await ensureProjectHubAutomation('filming');
            return bindings.generateStoryboardVideos({ limit });
        },
        onResearchWeb: async ({ query, kind }) => {
            const result = await searchBrave(
                query,
                kind === 'news' || kind === 'image' ? kind : 'web',
                { count: 6 },
            );
            if (!result.ok) {
                throw new Error(result.error || 'Brave research failed.');
            }
            return {
                detail: `Research returned ${result.hits.length} ${result.kind} sources for "${query}".`,
            };
        },
        onAnalyzeImageAsset: async ({ imageUrl, objective }) => {
            const creativeDNA = resolveCreativeDNAForImageUrl(imageUrl);
            const result = await analyzeImageAsset({
                mediaOrUrl: imageUrl,
                prompt: objective || 'Critique this image for cinematic quality, lighting continuity, framing, and shot usefulness.',
                creativeDNA,
            });
            setMediaItems((prev) => prev.map((item) => (
                item.url !== imageUrl
                    ? item
                    : {
                        ...item,
                        analysisNotes: [...(item.analysisNotes || []), result.analysis],
                    }
            )));
            setShotPrompts((prev) => prev.map((shot) => (
                shot.imageUrl !== imageUrl && shot.sketchUrl !== imageUrl && shot.startFrameUrl !== imageUrl && shot.endFrameUrl !== imageUrl
                    ? shot
                    : {
                        ...shot,
                        analysisNotes: [...(shot.analysisNotes || []), result.analysis],
                    }
            )));
            return {
                detail: result.analysis.slice(0, 180),
            };
        },
        onEditImageAsset: async ({ imageUrl, prompt, referenceImageUrl }) => {
            const source = await resolveLookAgentSource(imageUrl);
            const referenceImage = referenceImageUrl
                ? await resolveLookAgentSource(referenceImageUrl)
                : null;
            const result = await runLookAgentTool({
                tool: 'edit',
                prompt,
                provider: 'gemini',
                source,
                referenceImage,
                creativeDNA: resolveCreativeDNAForImageUrl(imageUrl),
            });
            if (!result.media) {
                throw new Error('Image edit completed without a generated asset.');
            }
            setMediaItems((prev) => [...prev, result.media as MediaItem]);
            return {
                detail: `Edited image generated: ${result.media.name}.`,
            };
        },
        onRelightImageAsset: async ({ imageUrl, prompt }) => {
            const source = await resolveLookAgentSource(imageUrl);
            const result = await runLookAgentTool({
                tool: 'relight',
                prompt,
                provider: 'gemini',
                source,
                creativeDNA: resolveCreativeDNAForImageUrl(imageUrl),
            });
            if (!result.media) {
                throw new Error('Relight completed without a generated asset.');
            }
            setMediaItems((prev) => [...prev, result.media as MediaItem]);
            return {
                detail: `Relit image generated: ${result.media.name}.`,
            };
        },
        onAgentActivity: ({ capabilityId, capabilityTitle, detail, status, createdAt }) => {
            setLatestAgentActivity({
                actorName: localCollaborator.name,
                detail,
                createdAt,
            });
            const session = realtimeSessionRef.current;
            if (!session) return;
            void session.broadcast(
                'agent_activity',
                {
                    capabilityId,
                    capabilityTitle,
                    detail,
                    status,
                },
                { source: 'local' },
            );
        },
    });

    useEffect(() => {
        if (!restoredStudioAgentApproval) return;
        restorePendingStudioAgentApproval(restoredStudioAgentApproval.approval, restoredStudioAgentApproval.input);
        setRestoredStudioAgentApproval(null);
    }, [restorePendingStudioAgentApproval, restoredStudioAgentApproval]);

    useEffect(() => {
        if (handoffHydrationEpoch !== handoffHydrationEpochRef.current) return;
        saveStudioAgentHandoffRecord(localStorage, {
            projectId: assistantProjectId,
            threadId: assistantActiveThread.id,
            tasks: studioAgentTasks,
            activeTaskId: studioAgentActiveTaskId,
            approvalBundle: studioAgentApprovalBundle,
            yielded: studioAgentYieldedToManualControl,
            yieldReason: studioAgentYieldReason,
            pendingApproval: studioAgentState.pendingApproval || null,
            pendingInput: studioAgentState.pendingInput || null,
            updatedAt: new Date().toISOString(),
        });
    }, [
        assistantActiveThread.id,
        assistantProjectId,
        handoffHydrationEpoch,
        studioAgentActiveTaskId,
        studioAgentApprovalBundle,
        studioAgentTasks,
        studioAgentYieldReason,
        studioAgentYieldedToManualControl,
        studioAgentState.pendingApproval,
        studioAgentState.pendingInput,
    ]);

    const replaceStudioAgentTasks = useCallback((nextTasks: StudioAgentTask[]) => {
        studioAgentTasksRef.current = nextTasks;
        setStudioAgentTasks(nextTasks);
    }, []);

    const mutateStudioAgentTask = useCallback((
        taskId: string,
        updater: (task: StudioAgentTask) => StudioAgentTask,
    ) => {
        const nextTasks = studioAgentTasksRef.current.map((task) => (
            task.id === taskId ? updater(task) : task
        ));
        studioAgentTasksRef.current = nextTasks;
        setStudioAgentTasks(nextTasks);
        return nextTasks.find((task) => task.id === taskId) || null;
    }, []);

    const patchStudioAgentTaskWithSummary = useCallback((
        taskId: string,
        updater: (task: StudioAgentTask) => StudioAgentTask,
    ) => mutateStudioAgentTask(taskId, (task) => {
        const updatedTask = updater(task);
        return patchStudioAgentTask(updatedTask, {
            resultSummary: summarizeStudioAgentTask(updatedTask),
        });
    }), [mutateStudioAgentTask]);

    const activeStudioAgentTask = useMemo(() => {
        if (studioAgentActiveTaskId) {
            return studioAgentTasks.find((task) => task.id === studioAgentActiveTaskId) || null;
        }
        const incompleteTask = [...studioAgentTasks].reverse().find((task) => task.status !== 'completed');
        return incompleteTask || studioAgentTasks[studioAgentTasks.length - 1] || null;
    }, [studioAgentActiveTaskId, studioAgentTasks]);

    const activeStudioAgentTaskSummary = useMemo(
        () => activeStudioAgentTask?.resultSummary || (activeStudioAgentTask ? summarizeStudioAgentTask(activeStudioAgentTask) : null),
        [activeStudioAgentTask],
    );

    const ensureAssistantAgentAccess = useCallback(() => {
        if (startupPreferences.studioAgentMode !== 'agent') {
            return {
                ok: false as const,
                message: 'Studio Agent is in manual mode. Switch Agent Mode on in settings to let the assistant drive the workflow.',
            };
        }
        if (studioAgentYieldedToManualControl) {
            return {
                ok: false as const,
                message: 'Studio Agent yielded to manual navigation. Send a new assistant request to resume agent control.',
            };
        }
        if (!assistantExplicitAgentIntentRef.current) {
            return {
                ok: false as const,
                message: 'Studio Agent execution is blocked until you explicitly ask the assistant to use the agent.',
            };
        }
        return { ok: true as const };
    }, [
        startupPreferences.studioAgentMode,
        studioAgentYieldedToManualControl,
    ]);

    const findIncompleteStudioAgentTask = useCallback(() => {
        const tasks = studioAgentTasksRef.current;
        if (studioAgentActiveTaskId) {
            const activeTask = tasks.find((task) => task.id === studioAgentActiveTaskId);
            if (activeTask && activeTask.status !== 'completed') {
                return activeTask;
            }
        }
        return [...tasks].reverse().find((task) => task.status !== 'completed') || null;
    }, [studioAgentActiveTaskId]);

    const resumeStudioAgentTask = useCallback(async (
        requestedTaskId?: string,
        options?: { initiatedByAssistant?: boolean },
    ): Promise<StudioAgentTaskRunResult> => {
        const targetTask = requestedTaskId
            ? studioAgentTasksRef.current.find((task) => task.id === requestedTaskId) || null
            : findIncompleteStudioAgentTask();

        if (!targetTask) {
            return { success: false, message: 'No incomplete Studio Agent run is queued.' };
        }

        if ((targetTask.originProjectId && targetTask.originProjectId !== assistantProjectId)
            || (targetTask.originThreadId && targetTask.originThreadId !== assistantActiveThread.id)) {
            return { success: false, taskId: targetTask.id, message: 'This Studio Agent run belongs to a different project or conversation and cannot run here.' };
        }

        if (targetTask.status === 'completed') {
            setStudioAgentActiveTaskId(targetTask.id);
            return {
                success: true,
                taskId: targetTask.id,
                message: targetTask.resultSummary || 'Studio Agent run is already complete.',
            };
        }

        if (
            studioAgentRunningTaskIdRef.current
            && studioAgentRunningTaskIdRef.current !== targetTask.id
        ) {
            return {
                success: false,
                taskId: targetTask.id,
                message: 'Another Studio Agent run is already in progress.',
            };
        }

        if (options?.initiatedByAssistant) {
            const access = ensureAssistantAgentAccess();
            if (!access.ok) {
                return {
                    success: false,
                    taskId: targetTask.id,
                    message: access.message,
                };
            }
            setStudioAgentAssistantControlActive(true);
        }

        setStudioAgentActiveTaskId(targetTask.id);
        studioAgentRunningTaskIdRef.current = targetTask.id;

        try {
            while (true) {
                const currentTask = studioAgentTasksRef.current.find((task) => task.id === targetTask.id) || null;
                if (!currentTask) {
                    return { success: false, taskId: targetTask.id, message: 'Studio Agent run was not found.' };
                }

                const nextStep = getNextStudioAgentTaskStep(currentTask);
                if (!nextStep) {
                    const completedTask = patchStudioAgentTaskWithSummary(currentTask.id, (task) => (
                        patchStudioAgentTask(task, {
                            status: 'completed',
                            approvalRequest: null,
                        })
                    ));
                    if (studioAgentApprovalBundleRef.current?.taskId === currentTask.id) {
                        setStudioAgentApprovalBundle(null);
                    }
                    return {
                        success: true,
                        taskId: currentTask.id,
                        message: completedTask?.resultSummary || 'Studio Agent run completed.',
                    };
                }

                if (!nextStep.capabilityId) {
                    const continuedTask = patchStudioAgentTaskWithSummary(currentTask.id, (task) => (
                        patchStudioAgentTaskStep(task, nextStep.id, {
                            status: 'completed',
                            detail: nextStep.detail || `${nextStep.title} is already satisfied.`,
                        })
                    ));
                    if (!continuedTask) {
                        return {
                            success: false,
                            taskId: currentTask.id,
                            message: 'Studio Agent run could not advance to the next step.',
                        };
                    }
                    continue;
                }

                patchStudioAgentTaskWithSummary(currentTask.id, (task) => {
                    const taskWithRunningStep = patchStudioAgentTaskStep(task, nextStep.id, {
                        status: 'running',
                        detail: `Running ${nextStep.title}.`,
                    });
                    return patchStudioAgentTask(taskWithRunningStep, {
                        status: 'running',
                        approvalRequest: null,
                    });
                });

                let rawResult = await executeStudioAgent(
                    nextStep.capabilityId,
                    nextStep.input || {},
                    { taskId: currentTask.id },
                ) as { ok?: boolean; needsApproval?: boolean; detail?: string; cancelled?: boolean; approvalRequest?: StudioAgentApprovalRequest };

                if (rawResult.needsApproval) {
                    const canAutoApproveWithBundle =
                        startupPreferences.studioAgentApprovalMode !== 'every_action'
                        && studioAgentApprovalBundleRef.current?.taskId === currentTask.id
                        && studioAgentApprovalBundleRef.current?.autoApproveRemaining;

                    if (canAutoApproveWithBundle) {
                        rawResult = await approvePendingStudioAgentActionRaw() as {
                            ok?: boolean;
                            detail?: string;
                            cancelled?: boolean;
                        };
                    } else {
                        const blockedTask = patchStudioAgentTaskWithSummary(currentTask.id, (task) => {
                            const taskWithBlockedStep = patchStudioAgentTaskStep(task, nextStep.id, {
                                status: 'blocked',
                                detail: rawResult.detail || `${nextStep.title} is awaiting approval.`,
                            });
                            return patchStudioAgentTask(taskWithBlockedStep, {
                                status: 'awaiting_approval',
                                approvalRequest: rawResult.approvalRequest || null,
                            });
                        });
                        return {
                            success: false,
                            taskId: currentTask.id,
                            needsApproval: true,
                            message: blockedTask?.resultSummary || rawResult.detail || `${nextStep.title} is awaiting approval.`,
                        };
                    }
                }

                if (rawResult.ok === false) {
                    const failedTask = patchStudioAgentTaskWithSummary(currentTask.id, (task) => {
                        const taskWithFailedStep = patchStudioAgentTaskStep(task, nextStep.id, {
                            status: 'failed',
                            detail: rawResult.detail || `${nextStep.title} failed.`,
                        });
                        return patchStudioAgentTask(taskWithFailedStep, {
                            status: 'failed',
                            approvalRequest: null,
                        });
                    });
                    return {
                        success: false,
                        taskId: currentTask.id,
                        message: failedTask?.resultSummary || rawResult.detail || `${nextStep.title} failed.`,
                    };
                }

                patchStudioAgentTaskWithSummary(currentTask.id, (task) => {
                    const taskWithCompletedStep = patchStudioAgentTaskStep(task, nextStep.id, {
                        status: 'completed',
                        detail: rawResult.detail || `${nextStep.title} completed.`,
                    });
                    return patchStudioAgentTask(taskWithCompletedStep, {
                        status: 'running',
                        approvalRequest: null,
                    });
                });
            }
        } finally {
            if (studioAgentRunningTaskIdRef.current === targetTask.id) {
                studioAgentRunningTaskIdRef.current = null;
            }
        }
    }, [
        approvePendingStudioAgentActionRaw,
        assistantActiveThread.id,
        assistantProjectId,
        ensureAssistantAgentAccess,
        executeStudioAgent,
        findIncompleteStudioAgentTask,
        patchStudioAgentTaskWithSummary,
        startupPreferences.studioAgentApprovalMode,
    ]);

    const runStudioAgentProjectWorkflow = useCallback(async (payload?: {
        prompt?: string;
        length?: ScriptLength;
        mode?: 'fast' | 'slow';
        conceptLimit?: number;
        storyboardLimit?: number;
        includeVideos?: boolean;
        videoLimit?: number;
    }): Promise<StudioAgentTaskRunResult> => {
        const existingTask = findIncompleteStudioAgentTask();
        if (existingTask) {
            setStudioAgentActiveTaskId(existingTask.id);
            return {
                success: false,
                taskId: existingTask.id,
                message: `${existingTask.title} is already in progress. ${existingTask.resultSummary || summarizeStudioAgentTask(existingTask)}`,
            };
        }

        try {
            const task = buildStudioAgentProjectRunTask({
                prompt: typeof payload?.prompt === 'string' ? payload.prompt : undefined,
                length: payload?.length,
                mode: payload?.mode,
                scriptExists: Boolean((storyBible.script || '').trim()),
                conceptLimit: typeof payload?.conceptLimit === 'number' && Number.isFinite(payload.conceptLimit)
                    ? Math.max(1, Math.floor(payload.conceptLimit))
                    : undefined,
                storyboardLimit: typeof payload?.storyboardLimit === 'number' && Number.isFinite(payload.storyboardLimit)
                    ? Math.max(1, Math.floor(payload.storyboardLimit))
                    : undefined,
                includeVideos: payload?.includeVideos === true,
                videoLimit: typeof payload?.videoLimit === 'number' && Number.isFinite(payload.videoLimit)
                    ? Math.max(1, Math.floor(payload.videoLimit))
                    : undefined,
            });
            const scopedTask: StudioAgentTask = { ...task, originProjectId: assistantProjectId, originThreadId: assistantActiveThread.id };
            replaceStudioAgentTasks([...studioAgentTasksRef.current, scopedTask]);
            setStudioAgentActiveTaskId(scopedTask.id);
            setStudioAgentApprovalBundle(null);
            return resumeStudioAgentTask(scopedTask.id, { initiatedByAssistant: true });
        } catch (error) {
            return {
                success: false,
                message: error instanceof Error ? error.message : 'Failed to create the Studio Agent run.',
            };
        }
    }, [
        findIncompleteStudioAgentTask,
        assistantActiveThread.id,
        assistantProjectId,
        replaceStudioAgentTasks,
        resumeStudioAgentTask,
        storyBible.script,
    ]);

    const resumeStudioAgentTaskQueue = useCallback(async (
        options?: { initiatedByAssistant?: boolean },
    ): Promise<StudioAgentTaskRunResult> => {
        return resumeStudioAgentTask(undefined, options);
    }, [resumeStudioAgentTask]);

    const resumeStudioAgentFromUi = useCallback(async () => {
        assistantExplicitAgentIntentRef.current = true;
        setStudioAgentYieldedToManualControl(false);
        setStudioAgentYieldReason(null);
        setStudioAgentAssistantControlActive(true);
        return resumeStudioAgentTaskQueue({ initiatedByAssistant: false });
    }, [resumeStudioAgentTaskQueue]);

    const yieldStudioAgentToManual = useCallback(() => {
        const reason = 'You took manual control. The current Studio Agent action was paused; Resume Agent continues from the next incomplete step.';
        setStudioAgentYieldedToManualControl(true);
        setStudioAgentYieldReason(reason);
        setStudioAgentAssistantControlActive(false);
        cancelStudioAgentExecution(reason);
        return { success: true, message: reason };
    }, [cancelStudioAgentExecution]);

    const stopStudioAgentRun = useCallback(() => {
        const reason = 'Run stopped by the user. Completed steps were kept; Retry Run continues from the first incomplete step.';
        cancelStudioAgentExecution(reason);
        const activeId = studioAgentActiveTaskId || findIncompleteStudioAgentTask()?.id;
        if (activeId) {
            mutateStudioAgentTask(activeId, (task) => cancelStudioAgentTask(task, reason));
        }
        setStudioAgentApprovalBundle(null);
        setStudioAgentAssistantControlActive(false);
        setStudioAgentYieldedToManualControl(false);
        setStudioAgentYieldReason(null);
        return { success: true, message: reason };
    }, [cancelStudioAgentExecution, findIncompleteStudioAgentTask, mutateStudioAgentTask, studioAgentActiveTaskId]);

    stopStudioAgentRunRef.current = stopStudioAgentRun;

    const handleStudioAgentModeChange = useCallback((mode: StudioAgentControlMode) => {
        if (mode === 'manual' && (studioAgentAssistantControlActive || studioAgentState.pendingApproval)) {
            yieldStudioAgentToManual();
        }
        setStartupPreferences((current) => ({ ...current, studioAgentMode: mode }));
    }, [studioAgentAssistantControlActive, studioAgentState.pendingApproval, yieldStudioAgentToManual]);

    const handleStudioAgentApprovalModeChange = useCallback((approvalMode: StudioAgentApprovalMode) => {
        if (approvalMode === 'every_action') setStudioAgentApprovalBundle(null);
        setStartupPreferences((current) => ({ ...current, studioAgentApprovalMode: approvalMode }));
    }, []);

    const approvalAskedAtRef = useRef<number | null>(null);
    const askedApprovalId = studioAgentState.pendingApproval?.taskId ?? null;
    useEffect(() => { approvalAskedAtRef.current = askedApprovalId === null ? null : userMessageSerial(); }, [askedApprovalId]);

    const approveStudioAgentAction = useCallback(async () => {
        const pendingApproval = studioAgentState.pendingApproval;
        if (!pendingApproval) {
            const rawResult = await approvePendingStudioAgentActionRaw() as {
                ok?: boolean;
                detail?: string;
                needsApproval?: boolean;
            };
            return {
                success: rawResult.ok !== false,
                needsApproval: rawResult.needsApproval === true,
                capabilityId: 'navigate_workspace',
                message: rawResult.detail || 'Studio Agent action finished.',
            };
        }

        const capabilityId = pendingApproval.capabilityId;
        const taskId = pendingApproval.taskId;
        const shouldActivateBundle = Boolean(
            taskId
            && startupPreferences.studioAgentApprovalMode !== 'every_action',
        );

        if (shouldActivateBundle && taskId) {
            const task = studioAgentTasksRef.current.find((entry) => entry.id === taskId);
            setStudioAgentApprovalBundle({
                id: `approval-bundle-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
                taskId,
                title: task?.title || 'Studio Agent Run',
                createdAt: pendingApproval.createdAt,
                approvedAt: new Date().toISOString(),
                autoApproveRemaining: true,
            });
        }

        const rawResult = await approvePendingStudioAgentActionRaw() as {
            ok?: boolean;
            detail?: string;
            needsApproval?: boolean;
            cancelled?: boolean;
        };
        const detail = typeof rawResult.detail === 'string'
            ? rawResult.detail
            : 'Studio Agent action approved.';

        if (!taskId) {
            return {
                success: rawResult.ok !== false,
                needsApproval: rawResult.needsApproval === true,
                capabilityId,
                message: detail,
            };
        }

        patchStudioAgentTaskWithSummary(taskId, (task) => {
            const pendingStep = task.steps.find((step) => (
                step.capabilityId === capabilityId
                && (step.status === 'blocked' || step.status === 'running' || step.status === 'failed' || step.status === 'pending')
            )) || getNextStudioAgentTaskStep(task);

            if (!pendingStep) {
                return patchStudioAgentTask(task, {
                    status: rawResult.ok === false ? 'failed' : 'running',
                    approvalRequest: null,
                });
            }

            const taskWithResolvedStep = patchStudioAgentTaskStep(task, pendingStep.id, {
                status: rawResult.ok === false ? 'failed' : 'completed',
                detail,
            });
            return patchStudioAgentTask(taskWithResolvedStep, {
                status: rawResult.ok === false ? 'failed' : 'running',
                approvalRequest: null,
            });
        });

        if (rawResult.ok === false) {
            return {
                success: false,
                capabilityId,
                message: detail,
            };
        }

        const resumeResult = await resumeStudioAgentTask(taskId, {
            initiatedByAssistant: studioAgentAssistantControlActive,
        });
        const prefix = shouldActivateBundle
            ? 'Approval bundle active for the remaining run. '
            : '';
        return {
            success: resumeResult.success,
            needsApproval: resumeResult.needsApproval,
            capabilityId,
            message: `${prefix}${resumeResult.message}`,
        };
    }, [
        approvePendingStudioAgentActionRaw,
        patchStudioAgentTaskWithSummary,
        resumeStudioAgentTask,
        startupPreferences.studioAgentApprovalMode,
        studioAgentAssistantControlActive,
        studioAgentState.pendingApproval,
    ]);

    const rejectStudioAgentAction = useCallback((reason?: string) => {
        const pendingApproval = studioAgentState.pendingApproval;
        const capabilityId = pendingApproval?.capabilityId || 'navigate_workspace';
        const rawResult = rejectPendingStudioAgentActionRaw(reason) as {
            ok?: boolean;
            detail?: string;
            needsApproval?: boolean;
        };

        if (pendingApproval?.taskId) {
            patchStudioAgentTaskWithSummary(pendingApproval.taskId, (task) => {
                const pendingStep = task.steps.find((step) => (
                    step.capabilityId === capabilityId
                    && (step.status === 'blocked' || step.status === 'running' || step.status === 'failed' || step.status === 'pending')
                )) || getNextStudioAgentTaskStep(task);

                if (!pendingStep) {
                    return patchStudioAgentTask(task, {
                        status: 'failed',
                        approvalRequest: null,
                    });
                }

                const taskWithRejectedStep = patchStudioAgentTaskStep(task, pendingStep.id, {
                    status: 'failed',
                    detail: rawResult.detail || 'Approval rejected.',
                });
                return patchStudioAgentTask(taskWithRejectedStep, {
                    status: 'failed',
                    approvalRequest: null,
                });
            });

            if (studioAgentApprovalBundleRef.current?.taskId === pendingApproval.taskId) {
                setStudioAgentApprovalBundle(null);
            }

            const task = studioAgentTasksRef.current.find((entry) => entry.id === pendingApproval.taskId) || null;
            return {
                success: false,
                capabilityId,
                message: task?.resultSummary || rawResult.detail || 'Approval rejected.',
            };
        }

        return {
            success: rawResult.ok !== false,
            needsApproval: rawResult.needsApproval === true,
            capabilityId,
            message: rawResult.detail || 'Studio Agent action finished.',
        };
    }, [
        patchStudioAgentTaskWithSummary,
        rejectPendingStudioAgentActionRaw,
        studioAgentState.pendingApproval,
    ]);

    useEffect(() => {
        if (!studioAgentAssistantControlActive) return;
        if (studioAgentState.pendingApproval) return;
        if (
            activeStudioAgentTask
            && activeStudioAgentTask.status !== 'completed'
        ) {
            return;
        }
        if (
            studioAgentState.status === 'planning' ||
            studioAgentState.status === 'acting' ||
            studioAgentState.status === 'verifying'
        ) {
            return;
        }
        setStudioAgentAssistantControlActive(false);
    }, [
        activeStudioAgentTask,
        studioAgentAssistantControlActive,
        studioAgentState.pendingApproval,
        studioAgentState.status,
    ]);

    const handleManualWorkspaceSwitch = useCallback((workspace: Workspace) => {
        // Local AI now lives in Settings, under On this computer; its sidebar entry opens it there.
        if (workspace === 'LOCAL_AI') { openSettingsAt('local'); return; }
        setShowSettings(false);
        if (!studioAgentAssistantControlActive) {
            setActiveWorkspace(workspace, 'a manual page switch');
            return;
        }

        const activeCapabilityId = studioAgentState.capabilityId;
        const canContinueInBackground = Boolean(
            activeCapabilityId &&
            BACKGROUND_SAFE_STUDIO_AGENT_CAPABILITIES.has(activeCapabilityId) &&
            BACKGROUND_SAFE_STUDIO_AGENT_STATUSES.has(studioAgentState.status),
        );

        if (canContinueInBackground) {
            const reason = `${studioAgentState.capabilityTitle || activeCapabilityId} continues in the background. Further agent UI control is paused while you work in ${workspace}.`;
            setStudioAgentYieldedToManualControl(true);
            setStudioAgentYieldReason(reason);
            setStudioAgentAssistantControlActive(false);
            setLatestAgentActivity({
                actorName: localCollaborator.name,
                detail: reason,
                createdAt: new Date().toISOString(),
            });
            setActiveWorkspace(workspace, 'a manual page switch');
            return;
        }
        const reason = 'Manual workspace switch detected. Studio Agent yielded control. Resume Agent continues from the next incomplete step.';
        setStudioAgentYieldedToManualControl(true);
        setStudioAgentYieldReason(reason);
        setStudioAgentAssistantControlActive(false);
        cancelStudioAgentExecution(reason);
        setActiveWorkspace(workspace, 'a manual page switch');
    }, [
        cancelStudioAgentExecution,
        localCollaborator.name,
        openSettingsAt,
        studioAgentAssistantControlActive,
        studioAgentState.capabilityId,
        studioAgentState.capabilityTitle,
        studioAgentState.status,
    ]);

    useEffect(() => {
        setRealtimePresence([]);
        setRealtimeStatus('DISCONNECTED');
        if (!projectRealtimeId) return;

        const session = createProjectRealtimeSession({
            projectId: projectRealtimeId,
            collaborator: localCollaborator,
            sessionId: sessionIdRef.current,
            initialPresence: {
                workspace: activeWorkspace,
                activePhase: projectHubActivePhase || undefined,
                activeShotNumber: projectHubActiveShotNumber,
                activeClipId: selectedClipId,
                status: localPresenceStatus,
                cursor: localCursorRef.current,
            },
            callbacks: {
                onStatus: (status) => setRealtimeStatus(status),
                onPresence: (presence) => setRealtimePresence(presence),
                onEvent: (event) => {
                    if (!event.payload || typeof event.payload !== 'object') {
                        return;
                    }
                    if (event.type === 'agent_activity') {
                        const payload = event.payload as { detail?: unknown };
                        if (typeof payload.detail !== 'string') return;
                        setLatestAgentActivity({
                            actorName: event.actor.name,
                            detail: payload.detail,
                            createdAt: event.createdAt,
                        });
                        return;
                    }

                    if (event.type === 'lock_claim') {
                        updateCollaborativeLockState(
                            event.payload as ProjectCollaborativeLock,
                            'claim',
                        );
                        return;
                    }

                    if (event.type === 'lock_release') {
                        updateCollaborativeLockState(
                            event.payload as ProjectCollaborativeLock,
                            'release',
                        );
                    }
                },
            },
        });

        if (!session) return;

        realtimeSessionRef.current = session;
        void session.connect();

        return () => {
            if (realtimeSessionRef.current === session) {
                realtimeSessionRef.current = null;
            }
            void session.disconnect();
        };
    }, [
        projectRealtimeId,
        localCollaborator.id,
        localCollaborator.name,
        localCollaborator.role,
        localCollaborator.email,
        updateCollaborativeLockState,
    ]);

    useEffect(() => {
        // Without a server the document was still created and rewritten on every shot change,
        // re-encoding every embedded frame each time, with nobody on the other end.
        if (!projectRealtimeId || !collaborationServerConfigured) {
            setCollaborationDocStatus('disabled');
            return;
        }

        const session = createCollaborativeProjectSession({
            projectId: projectRealtimeId,
            hocuspocusUrl: env.hocuspocus.url || null,
            token: env.hocuspocus.token || null,
            awareness: {
                collaboratorId: localCollaborator.id,
                workspace: activeWorkspace,
                activePhase: projectHubActivePhase || undefined,
                shotNumber: projectHubActiveShotNumber,
                clipId: selectedClipId,
                updatedAt: new Date().toISOString(),
            },
        });

        collaborativeSessionRef.current = session;
        session.seedFromSnapshot(collaborativeSnapshot);

        const detachSnapshot = session.onSnapshotChange((doc) => {
            const next = toProjectSnapshot(doc);
            const nextSignature = buildCollaborativeSnapshotSignature(next);
            if (nextSignature === collaborativeSnapshotSignatureRef.current) {
                return;
            }
            skipCollaborativePushSignatureRef.current = nextSignature;
            resetShotPrompts(reconcileShotTracking(normalizeShotPromptList(next.shotPrompts)));
            setReviewData(normalizeReviewData(next.reviewData));
            resetTimelineClips(next.timelineClips);
            setTimelineTracks(next.timelineTracks.length > 0 ? next.timelineTracks : INITIAL_TRACKS);
            setSelectedClipId(next.selectedClipId || null);
        });
        const detachStatus = session.onStatusChange((status) => {
            setCollaborationDocStatus(status);
        });

        void session.connect();

        return () => {
            detachSnapshot();
            detachStatus();
            if (collaborativeSessionRef.current === session) {
                collaborativeSessionRef.current = null;
            }
            session.disconnect();
        };
    }, [
        localCollaborator.id,
        projectRealtimeId,
        collaborationServerConfigured,
        env.hocuspocus.token,
        env.hocuspocus.url,
    ]);

    useEffect(() => {
        const session = collaborativeSessionRef.current;
        if (!session) return;
        if (skipCollaborativePushSignatureRef.current === collaborativeSnapshotSignature) {
            skipCollaborativePushSignatureRef.current = null;
            return;
        }
        session.syncLocalSnapshot(collaborativeSnapshot);
    }, [collaborativeSnapshot, collaborativeSnapshotSignature]);

    useEffect(() => {
        const session = collaborativeSessionRef.current;
        if (!session) return;
        session.setAwarenessState({
            collaboratorId: localCollaborator.id,
            workspace: activeWorkspace,
            activePhase: projectHubActivePhase || undefined,
            shotNumber: projectHubActiveShotNumber,
            clipId: selectedClipId,
        });
    }, [
        activeWorkspace,
        localCollaborator.id,
        projectHubActivePhase,
        projectHubActiveShotNumber,
        selectedClipId,
    ]);

    useEffect(() => {
        const session = realtimeSessionRef.current;
        if (!session) return;

        const nextShotKey =
            activeWorkspace === 'PROJECT' &&
            projectHubActivePhase === 'storyboard' &&
            typeof projectHubActiveShotNumber === 'number'
                ? String(projectHubActiveShotNumber)
                : null;
        const previousKey = claimedStoryboardLockRef.current;

        if (previousKey && previousKey !== nextShotKey) {
            void session.releaseLock('storyboard_shot', previousKey);
        }
        if (nextShotKey) {
            void session.claimLock({
                scope: 'storyboard_shot',
                key: nextShotKey,
                claimedBy: {
                    id: localCollaborator.id,
                    name: localCollaborator.name,
                    role: localCollaborator.role,
                    sessionId: sessionIdRef.current,
                },
                expiresAt: new Date(Date.now() + LOCK_STALE_AFTER_MS).toISOString(),
            });
        }
        claimedStoryboardLockRef.current = nextShotKey;
    }, [
        activeWorkspace,
        localCollaborator.id,
        localCollaborator.name,
        localCollaborator.role,
        projectHubActivePhase,
        projectHubActiveShotNumber,
        realtimeStatus,
    ]);

    useEffect(() => {
        const session = realtimeSessionRef.current;
        if (!session) return;

        const nextClipKey =
            activeWorkspace === 'EDIT' && selectedClipId ? selectedClipId : null;
        const previousKey = claimedTimelineLockRef.current;

        if (previousKey && previousKey !== nextClipKey) {
            void session.releaseLock('timeline', previousKey);
        }
        if (nextClipKey) {
            void session.claimLock({
                scope: 'timeline',
                key: nextClipKey,
                claimedBy: {
                    id: localCollaborator.id,
                    name: localCollaborator.name,
                    role: localCollaborator.role,
                    sessionId: sessionIdRef.current,
                },
                expiresAt: new Date(Date.now() + LOCK_STALE_AFTER_MS).toISOString(),
            });
        }
        claimedTimelineLockRef.current = nextClipKey;
    }, [
        activeWorkspace,
        localCollaborator.id,
        localCollaborator.name,
        localCollaborator.role,
        realtimeStatus,
        selectedClipId,
    ]);

    useEffect(() => {
        const timer = window.setInterval(() => {
            const session = realtimeSessionRef.current;
            if (!session) return;
            const expiresAt = new Date(Date.now() + LOCK_STALE_AFTER_MS).toISOString();
            if (claimedStoryboardLockRef.current) {
                void session.claimLock({
                    scope: 'storyboard_shot',
                    key: claimedStoryboardLockRef.current,
                    claimedBy: {
                        id: localCollaborator.id,
                        name: localCollaborator.name,
                        role: localCollaborator.role,
                        sessionId: sessionIdRef.current,
                    },
                    expiresAt,
                });
            }
            if (claimedTimelineLockRef.current) {
                void session.claimLock({
                    scope: 'timeline',
                    key: claimedTimelineLockRef.current,
                    claimedBy: {
                        id: localCollaborator.id,
                        name: localCollaborator.name,
                        role: localCollaborator.role,
                        sessionId: sessionIdRef.current,
                    },
                    expiresAt,
                });
            }
        }, LOCK_HEARTBEAT_MS);

        return () => window.clearInterval(timer);
    }, [localCollaborator.id, localCollaborator.name, localCollaborator.role]);

    useEffect(() => {
        pushRealtimePresence();
    }, [pushRealtimePresence]);

    useEffect(() => {
        if (typeof window === 'undefined') return;

        const handleMouseMove = (event: MouseEvent) => {
            localCursorRef.current = {
                x: clampRatio(event.clientX / Math.max(window.innerWidth, 1)),
                y: clampRatio(event.clientY / Math.max(window.innerHeight, 1)),
            };
            const now = Date.now();
            if (now - lastCursorPresenceAtRef.current < 120) return;
            lastCursorPresenceAtRef.current = now;
            pushRealtimePresence({ cursor: localCursorRef.current });
        };

        const handleBlur = () => {
            localCursorRef.current = null;
            pushRealtimePresence({ cursor: null });
        };

        window.addEventListener('mousemove', handleMouseMove, { passive: true });
        window.addEventListener('blur', handleBlur);

        return () => {
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('blur', handleBlur);
        };
    }, [pushRealtimePresence]);


    // The list is also kept in the editor's data folder (audit A-015). It is read back only when the page's own copy is
    // missing; nothing is written there until that check is done, so an empty list on screen cannot erase the saved copy.
    const [recentProjectsReady, setRecentProjectsReady] = useState(false);
    useEffect(() => {
        const stored = localStorage.getItem('recent_projects_v1');
        const chosen = chooseRecentProjects(stored, []);
        if (chosen.source === 'page') {
            setRecentProjects(chosen.list || []);
            setRecentProjectsReady(true);
        } else {
            void readSavedRecentProjects().then((saved) => {
                const fallback = chooseRecentProjects(null, saved);
                if (fallback.list) {
                    setRecentProjects(fallback.list);
                    try { localStorage.setItem('recent_projects_v1', JSON.stringify(fallback.list)); } catch { /* storage full: the saved copy still has it */ }
                }
                setRecentProjectsReady(true);
            });
        }
        if (!stored) return;

        const storedProfiles = localStorage.getItem('user_profiles_v1');
        if (storedProfiles) {
            try {
                const parsed = JSON.parse(storedProfiles) as UserProfile[];
                if (Array.isArray(parsed)) {
                    const normalized = parsed.map(profile => ({
                        ...profile,
                        role: profile.role ?? 'artist',
                    }));
                    setProfiles(normalized);
                }
                const active = localStorage.getItem('active_profile_id_v1');
                if (active) setActiveProfileId(active);
            } catch { }
        }
    }, []);

    useEffect(() => {
        handleCloudOAuthCallback()
            .then((handled) => {
                if (handled) {
                    setShowSettings(true);
                }
            })
            .catch((error) => {
                console.error('Cloud OAuth callback failed', error);
                const msg = error instanceof Error ? error.message : String(error);
                notify(`Could not connect your cloud account: ${msg}`);
                setShowSettings(true);
            });
    }, []);

    useEffect(() => {
        const unsubscribe = subscribeUsage((entry) => {
            // One row per paid job attempt (plan 98): a completion reported twice is neither a second row nor, on the cloud route, a second charge.
            const attemptKey = usageEntryKey(entry);
            if (attemptKey) {
                if (usageAttemptKeys.current.has(attemptKey)) return;
                usageAttemptKeys.current.add(attemptKey);
            }
            setUsageLedger((prev) => ({ ...prev, entries: appendUsageEntry(prev.entries, entry) }));
            // A failed or cancelled attempt is kept in the ledger as pending; whether the provider billed it is not known, so it is not sent to be charged.
            // A custom endpoint is the user's own gateway or plan, not a cloud provider the account is billed for, so it is never sent to be charged.
            if (!isElectron && teamId && entry.provider !== 'custom' && entry.outcome !== 'failed' && entry.outcome !== 'cancelled') {
                (async () => {
                    const client = getSupabase();
                    if (!client) return;
                    const { data } = await client.auth.getSession();
                    const token = data.session?.access_token;
                    if (!token) return;

                    const response = await fetch('/api/usage/record', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            Authorization: `Bearer ${token}`,
                        },
                        body: JSON.stringify({ teamId, entry }),
                    });
                    const payload = await response.json().catch(() => null);
                    if (payload && typeof payload.balanceCents === 'number') {
                        setBillingStatus((prev) =>
                            prev
                                ? { ...prev, credit_balance_cents: payload.balanceCents, last_usage_at: new Date().toISOString() }
                                : prev,
                        );
                    }
                })().catch(() => undefined);
            }
        });
        return () => { unsubscribe(); };
    }, [isElectron, teamId]);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        if (!teamId) {
            localStorage.removeItem(WEB_TEAM_STORAGE_KEY);
            return;
        }
        localStorage.setItem(WEB_TEAM_STORAGE_KEY, teamId);
    }, [teamId]);

    useEffect(() => {
        if (profiles.length > 0) {
            localStorage.setItem('user_profiles_v1', JSON.stringify(profiles));
        }
    }, [profiles]);

    useEffect(() => {
        if (activeProfileId) {
            localStorage.setItem('active_profile_id_v1', activeProfileId);
        }
    }, [activeProfileId]);

    useEffect(() => {
        syncStatusRef.current = projectSyncStatus;
    }, [projectSyncStatus]);

    // The colour of the kind of work on the page; the Vivid style uses it for titles and the main button (index.css, "Page colour").
    useEffect(() => {
        if (typeof document === 'undefined') return;
        document.body.dataset.hue = hueOfWorkspace(String(activeWorkspace));
    }, [activeWorkspace]);

    useEffect(() => {
        if (typeof document === 'undefined') return;
        document.body.dataset.theme = theme;
        applyDesignStyle(readDesignStyle());
        localStorage.setItem(THEME_STORAGE_KEY, theme);
    }, [theme]);

    useEffect(() => {
        localStorage.setItem(SHORTCUT_STORAGE_KEY, JSON.stringify(shortcuts));
    }, [shortcuts]);

    useEffect(() => {
        localStorage.setItem(AUTOSAVE_SETTINGS_KEY, JSON.stringify(autosaveSettings));
    }, [autosaveSettings]);

    useEffect(() => {
        localStorage.setItem(STARTUP_PREFERENCES_KEY, JSON.stringify(startupPreferences));
    }, [startupPreferences]);

    useEffect(() => {
        localStorage.setItem(UI_MODE_STORAGE_KEY, uiMode);
    }, [uiMode]);

    useEffect(() => {
        if (startupAppliedRef.current) return;
        startupAppliedRef.current = true;
        const normalizedStartupWorkspace: Workspace =
            startupPreferences.startupWorkspace === 'OUTFIT'
                ? 'PROJECT'
                : startupPreferences.startupWorkspace;
        if (normalizedStartupWorkspace !== 'PROJECT') {
            setActiveWorkspace(normalizedStartupWorkspace, 'the startup page setting');
        }
        if (!showOnboarding && startupPreferences.autoOpenAssistant) {
            window.setTimeout(() => setIsAssistantVisible(true), 240);
        }
    }, [showOnboarding, startupPreferences]);

    useEffect(() => {
        if (!showLiveConversationTool && isLiveVisible) {
            setIsLiveVisible(false);
        }
    }, [isLiveVisible, showLiveConversationTool]);


    useEffect(() => {
        playheadRef.current = playheadPosition;
    }, [playheadPosition]);

    useEffect(() => {
        if (timelineTracks.length === 0) {
            setActiveTrackId(null);
            return;
        }
        if (!activeTrackId || !timelineTracks.some((track) => track.id === activeTrackId)) {
            setActiveTrackId(timelineTracks[0].id);
        }
    }, [timelineTracks, activeTrackId]);

    useEffect(() => {
        if (!isPlaying) {
            if (playbackRafRef.current) {
                cancelAnimationFrame(playbackRafRef.current);
                playbackRafRef.current = null;
            }
            return;
        }

        if (timelineClips.length === 0) {
            setIsPlaying(false);
            return;
        }

        const totalDuration = Math.max(...timelineClips.map(c => c.end), 0);
        let lastTime = performance.now();
        let current = playheadRef.current;

        const tick = () => {
            const now = performance.now();
            const delta = (now - lastTime) / 1000;
            lastTime = now;

            if (Math.abs(playheadRef.current - current) > 0.05) {
                current = playheadRef.current;
            }

            current = Math.min(current + delta, totalDuration);
            setPlayheadPosition(current);
            if (current >= totalDuration) {
                setIsPlaying(false);
                return;
            }
            playbackRafRef.current = requestAnimationFrame(tick);
        };

        playbackRafRef.current = requestAnimationFrame(tick);
        return () => {
            if (playbackRafRef.current) {
                cancelAnimationFrame(playbackRafRef.current);
                playbackRafRef.current = null;
            }
        };
    }, [isPlaying, timelineClips]);

    // Check for API Key on load
    useEffect(() => {
        const localKeyReady = hasAnyLocalApiKey();

        if (window.aistudio) {
            window.aistudio.hasSelectedApiKey().then((hasKey) => {
                if (hasKey || localKeyReady) {
                    setApiKeyReady(true);
                }
            });
        } else if (process.env.API_KEY || localKeyReady) {
            setApiKeyReady(true);
        }
    }, []);

    const openProjectPickerRef = useRef<() => void>(() => {});
    useEffect(() => {
        const wasActive = localStorage.getItem(SESSION_ACTIVE_KEY) === 'true';
        const autosaveRaw = localStorage.getItem(AUTOSAVE_META_KEY);
        const autosavePrefs = getInitialAutosaveSettings();
        if (autosavePrefs.recoverOnCrash && wasActive && autosaveRaw) {
            try {
                const autosaveMeta = JSON.parse(autosaveRaw) as { projectPath?: string; savedAt?: string; name?: string };
                if (autosaveMeta.projectPath) {
                    // No window.confirm here: a blocking dialog froze the whole editor (and every
                    // agent driving it over MCP) after a crash, often hidden behind other windows.
                    // Reopen the latest auto-save and say so instead.
                    const label = autosaveMeta.name ? `"${autosaveMeta.name}"` : 'your last project';
                    // console.info alone is invisible in a packaged app — nobody has DevTools
                    // open. Surface it as a finished task instead: visible in the toolbar,
                    // still never blocks a thing.
                    // Land on the Dashboard instead of jumping straight into the project editor -
                    // the data is still recovered and ready, but the user gets an overview (and a
                    // Resume button) first rather than being dropped into a specific phase unasked.
                    const recoveredPath = autosaveMeta.projectPath;
                    const savedLabel = autosaveMeta.savedAt && !Number.isNaN(Date.parse(autosaveMeta.savedAt))
                        ? ` Last saved ${formatDayTime(autosaveMeta.savedAt)}.`
                        : '';
                    void (async () => {
                        // The folder the last session had open may have been moved or deleted, or sit on a
                        // drive that is not connected. Say that plainly and forget it, instead of showing a raw
                        // file-not-found error on every start after an unclean exit.
                        let stillThere = true;
                        try {
                            stillThere = (await probeProjectFolder(recoveredPath)).exists;
                        } catch {
                            stillThere = true; // cannot tell: let the normal load report any real problem
                        }
                        if (!stillThere) {
                            localStorage.removeItem(AUTOSAVE_META_KEY);
                            notify(`The editor did not close normally last time, but ${label} is no longer at ${recoveredPath}, so it was not reopened.`, { tone: 'warning' });
                            return;
                        }
                        const loaded = await handleLoadProject(recoveredPath, { skipWorkspaceSwitch: true });
                        // A failed load has already said so; do not claim the project is open.
                        if (!loaded) return;
                        startTask({ label: 'Crash recovery', kind: 'other' }).complete(`Recovered ${label} after an unclean shutdown.`);
                        // Say which project came back, where it cannot be missed, and offer the way out.
                        notify(`The editor did not close normally last time. Reopened ${label}.${savedLabel}
${recoveredPath}`, {
                            tone: 'warning',
                            sticky: true,
                            actions: [
                                { label: 'Keep this project', onSelect: () => {} },
                                { label: 'Open a different project', onSelect: () => openProjectPickerRef.current() },
                            ],
                        });
                    })();
                }
            } catch {
                localStorage.removeItem(AUTOSAVE_META_KEY);
            }
        }

        localStorage.setItem(SESSION_ACTIVE_KEY, 'true');
        const handleBeforeUnload = () => {
            localStorage.setItem(SESSION_ACTIVE_KEY, 'false');
        };
        window.addEventListener('beforeunload', handleBeforeUnload);
        return () => {
            window.removeEventListener('beforeunload', handleBeforeUnload);
            localStorage.setItem(SESSION_ACTIVE_KEY, 'false');
        };
    }, []);

    const mapAuthUser = useCallback((authUser: { id: string; name: string; email: string }): User => ({
        id: authUser.id,
        name: authUser.name,
        email: authUser.email,
        plan: 'pro',
    }), []);

    // --- Auth Handlers ---
    const handleLogin = (loggedInUser: User) => {
        setUser({ ...loggedInUser, plan: 'pro' });
    };

    const handleLogout = async () => {
        if (!isElectron && getSupabase()) {
            await logoutStudio();
        }
        setUser(null);
        setTeamId(null);
        setBillingStatus(null);
        setAuthStatus(isElectron ? 'signed_in' : 'signed_out');
    };

    const refreshWebUser = useCallback(async () => {
        if (isElectron) return;
        const authUser = await resolveStudioUser();
        if (authUser) {
            setUser(mapAuthUser(authUser));
            setAuthStatus('signed_in');
        } else {
            setUser(null);
            setAuthStatus('signed_out');
        }
    }, [isElectron, mapAuthUser]);

    const refreshBilling = useCallback(async (targetTeamId?: string | null) => {
        if (isElectron) return;
        const id = targetTeamId || teamId;
        if (!id) return;
        const client = getSupabase();
        if (!client) return;
        const { data } = await client
            .from('team_billing')
            .select('mode, plan_id, credit_balance_cents, byo_entitled, trial_started_at, trial_ends_at, trial_active, status')
            .eq('team_id', id)
            .maybeSingle();
        if (data) setBillingStatus(data as BillingStatus);
    }, [isElectron, teamId]);

    const bootstrapBilling = useCallback(async () => {
        if (isElectron) return;
        const client = getSupabase();
        if (!client) return;
        const { data } = await client.auth.getSession();
        const session = data.session;
        const authUser = session?.user;
        if (!authUser || !session?.access_token) return;
        const response = await fetch('/api/billing/bootstrap', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${session.access_token}`,
            },
            body: JSON.stringify({
                email: authUser.email,
                name: authUser.user_metadata?.name || authUser.user_metadata?.full_name,
            }),
        });
        if (!response.ok) return;
        const payload = await response.json();
        if (payload?.teamId) {
            setTeamId(payload.teamId);
        }
        if (payload?.billing) {
            setBillingStatus(payload.billing);
        }
    }, [isElectron]);

    useEffect(() => {
        // FORCE LOCAL DEV LOGIN
        if (import.meta.env.DEV) {
             setUser({
                id: 'local-dev',
                name: 'Local Developer',
                email: 'dev@local.test',
                plan: 'pro',
            });
            setAuthStatus('signed_in');
            return;
        }

        if (isElectron) {
            setUser({
                id: 'local-electron',
                name: 'Director',
                email: 'local-session',
                plan: 'pro',
            });
            setAuthStatus('signed_in');
            return;
        }

        refreshWebUser();
        const unsubscribe = onStudioAuthChange((authUser) => {
            if (authUser) {
                setUser(mapAuthUser(authUser));
                setAuthStatus('signed_in');
            } else {
                setUser(null);
                setAuthStatus('signed_out');
            }
        });
        return () => {
            unsubscribe?.();
        };
    }, [isElectron, mapAuthUser, refreshWebUser]);

    useEffect(() => {
        if (!user || isElectron) return;
        bootstrapBilling();
    }, [bootstrapBilling, isElectron, user]);

    useEffect(() => {
        if (isElectron || !teamId) return;
        refreshBilling(teamId);
        const timer = window.setInterval(() => {
            refreshBilling(teamId);
        }, 30000);
        return () => {
            window.clearInterval(timer);
        };
    }, [isElectron, refreshBilling, teamId]);

    const handleSwitchProfile = (id: string) => {
        setActiveProfileId(id);
    };

    useEffect(() => {
        if (!activeProfileId && profiles.length > 0) {
            setActiveProfileId(profiles[0].id);
        }
    }, [activeProfileId, profiles]);

    useEffect(() => {
        // Ctrl+S saves the project from any page; the Photo page takes it first for its own export (audit F-0441).
        const onSaveKey = (event: KeyboardEvent) => {
            if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey || event.key.toLowerCase() !== 's') return;
            event.preventDefault();
            if (!event.repeat) void saveProjectAtRef.current();
        };
        window.addEventListener('keydown', onSaveKey);
        return () => window.removeEventListener('keydown', onSaveKey);
    }, []);

    useEffect(() => {
        if (canAccessWorkspace(activeWorkspace)) return;
        const fallbackWorkspace = allowedWorkspaces.includes('PROJECT')
            ? 'PROJECT'
            : allowedWorkspaces[0];
        if (fallbackWorkspace && fallbackWorkspace !== activeWorkspace) {
            setActiveWorkspace(fallbackWorkspace, 'the page is not allowed in this UI mode');
        }
    }, [activeWorkspace, allowedWorkspaces, canAccessWorkspace]);

    useEffect(() => {
        if (!sceneWallEnabled) return;
        if (!sceneWallState || sceneWallState.autoSyncFromScriptContext === false) return;
        if (isHydratingRef.current) return;

        setSceneWallState((prev) => {
            if (!prev || prev.enabled === false || prev.autoSyncFromScriptContext === false) return prev;
            return buildSceneWallFromProjectContext({
                scriptText: storyBible.script || '',
                shotPrompts,
                references,
                existing: prev,
                enabled: true,
                vfxPrefix: prev.vfxPrefix,
                autoLinkStoryboard: prev.autoLinkStoryboard,
                autoLinkConcept: prev.autoLinkConcept,
                autoSyncFromScriptContext: prev.autoSyncFromScriptContext,
                scriptSourceName: prev.scriptSourceName || 'Project Auto Sync',
            });
        });
    }, [
        references,
        sceneWallEnabled,
        sceneWallState?.autoLinkConcept,
        sceneWallState?.autoLinkStoryboard,
        sceneWallState?.autoSyncFromScriptContext,
        sceneWallState?.vfxPrefix,
        shotPrompts,
        storyBible.script,
    ]);

    const handleCreateProfile = (name: string, role: UserProfile['role']) => {
        const newProfile: UserProfile = {
            id: `profile-${Date.now()}`,
            name: name,
            themePreference: theme,
            role: role || 'artist',
        };
        setProfiles(prev => [...prev, newProfile]);
        setActiveProfileId(newProfile.id);
    };

    const handleUpdateProfileRole = (id: string, role: UserProfile['role']) => {
        setProfiles(prev =>
            prev.map(profile => profile.id === id ? { ...profile, role: role || 'artist' } : profile)
        );
    };

    useEffect(() => {
        if (recentProjectsReady) writeSavedRecentProjects(recentProjects);
    }, [recentProjects, recentProjectsReady]);

    const upsertRecentProject = useCallback((entry: RecentProject) => {
        setRecentProjects(prev => {
            const existing = prev.find(item => item.path === entry.path);
            const merged: RecentProject = {
                ...existing,
                ...entry,
                lastSavedAt: entry.lastSavedAt ?? existing?.lastSavedAt ?? null,
            };
            const next = withRecentProject(prev, merged);
            localStorage.setItem('recent_projects_v1', JSON.stringify(next));
            return next;
        });
    }, []);

    // `mode`: 'files' moves the project folder to the app's recovery folder; 'list' only forgets
    // it here and leaves the folder untouched. The open project is closed first, so nothing
    // autosaves back into a folder that is being removed.
    const closeProjectForDeleteRef = useRef<() => void>(() => undefined);
    const handleDeleteRecentProject = useCallback(async (path: string, mode: 'files' | 'list' = 'files') => {
        if (path === projectPathRef.current) closeProjectForDeleteRef.current();
        if (mode === 'files') await trashProjectFolder(path);
        setRecentProjects(prev => {
            const next = prev.filter(item => item.path !== path);
            localStorage.setItem('recent_projects_v1', JSON.stringify(next));
            return next;
        });
    }, []);

    // Patches the project's own stored title on disk (not just the local
    // recentProjects cache) so the new name survives the next time it's
    // opened. Only offered in the UI for projects other than the one
    // currently open, to avoid the in-memory storyBible.title diverging from
    // what's now on disk.
    const handleRenameRecentProject = useCallback(async (path: string, name: string) => {
        await renameProjectFolder(path, name);
        setRecentProjects(prev => {
            const next = prev.map(item => item.path === path ? { ...item, name } : item);
            localStorage.setItem('recent_projects_v1', JSON.stringify(next));
            return next;
        });
    }, []);

    // Copies a project folder next to the original (audit A-014) and lists the copy. The copy is not opened.
    const handleDuplicateRecentProject = useCallback(async (path: string) => {
        const copy = await duplicateProjectFolder(path);
        const now = new Date().toISOString();
        setRecentProjects(prev => {
            const source = prev.find(item => item.path === path);
            const entry: RecentProject = { path: copy.path, name: copy.name, lastOpened: now, lastSavedAt: source?.lastSavedAt ?? null, projectGroup: source?.projectGroup, projectSubgroup: source?.projectSubgroup };
            const next = withRecentProject(prev, entry);
            localStorage.setItem('recent_projects_v1', JSON.stringify(next));
            return next;
        });
        return copy.name;
    }, []);

    const refreshProjectFileMtime = useCallback(async (folderOverride?: string) => {
        const target = folderOverride || projectPath;
        if (!target) return;
        try {
            const stat = await statProjectFile(target);
            if (stat?.exists && typeof stat.mtimeMs === 'number') {
                projectFileMtimeRef.current = stat.mtimeMs;
            }
        } catch {
        }
    }, [projectPath]);

    const buildCollaborationForSave = useCallback(() => {
        const now = new Date().toISOString();
        const name = activeProfile?.name?.trim() || 'Unknown';
        return {
            ...projectCollaboration,
            lastModifiedBy: name,
            lastModifiedAt: now,
        };
    }, [activeProfile, projectCollaboration]);

    const getProjectDisplayName = useCallback(() => {
        return projectName || storyBible.title || 'Untitled Project';
    }, [projectName, storyBible.title]);

    const mergeProjectSyncIntoRaw = useCallback((raw: string, sync: ProjectSyncConfig) => {
        try {
            const parsed = JSON.parse(raw);
            parsed.sync = sync;
            return JSON.stringify(parsed, null, 2);
        } catch {
            return raw;
        }
    }, []);

    const normalizeShotPrompts = useCallback((shots?: ShotPrompt[]) => {
        return normalizeShotPromptList(shots);
    }, []);

    const buildSceneWallFromCurrentProject = useCallback((sourceName?: string) => {
        setSceneWallState((prev) =>
            buildSceneWallFromProjectContext({
                scriptText: storyBible.script || '',
                shotPrompts,
                references,
                existing: prev,
                enabled: true,
                vfxPrefix: prev?.vfxPrefix,
                autoLinkStoryboard: prev?.autoLinkStoryboard,
                autoLinkConcept: prev?.autoLinkConcept,
                autoSyncFromScriptContext: prev?.autoSyncFromScriptContext,
                scriptSourceName: sourceName,
            }),
        );
    }, [references, shotPrompts, storyBible.script]);

    const toggleSceneWallFeature = useCallback((enabled: boolean) => {
        if (enabled) {
            setSceneWallState((prev) => {
                if (prev && prev.scenes?.length) {
                    const normalized = normalizeSceneWallState(prev);
                    return {
                        ...normalized,
                        enabled: true,
                        updatedAt: new Date().toISOString(),
                    };
                }
                // No scenes yet. An import or an agent may already have written chapters as
                // reels: build the wall from the script and keep those reels.
                return buildSceneWallFromProjectContext({
                    scriptText: storyBible.script || '',
                    shotPrompts,
                    references,
                    existing: prev,
                    enabled: true,
                    scriptSourceName: 'Project Script',
                });
            });
            return;
        }

        setSceneWallState((prev) => {
            if (!prev) return null;
            const normalized = normalizeSceneWallState(prev);
            return {
                ...normalized,
                enabled: false,
                updatedAt: new Date().toISOString(),
            };
        });
        if (activeWorkspace === 'SCENE_WALL') {
            setActiveWorkspace('PROJECT', 'Scene Wall was switched off');
        }
    }, [activeWorkspace, references, shotPrompts, storyBible.script]);

    const handleLoadProject = async (folderOverride?: string, opts?: { skipSaveCurrent?: boolean; skipWorkspaceSwitch?: boolean }) => {
        try {
            // Switching to a different project (Open Project, Open Recent, ...) used to discard
            // whatever the current project had edited since the last autosave fired (debounced
            // 20s-3min) — load straight overwrote React state with the new project's data with
            // no save of the old one first. skipSaveCurrent is for callers that load this same
            // projectPath on purpose to discard in-memory changes (Reload Project, pulling an
            // incoming cloud sync), where saving first would defeat the point of the reload.
            // A project opened read-only (saved by a newer editor) has nothing of ours to save, so switching away asks nothing.
            if (!opts?.skipSaveCurrent && !(await settleUnsavedWork())) return;
            // Results that arrive from here until the new project is in place wait, so none lands between.
            // A run result being put into this project finishes first; later ones wait until the new one is in place (plan 109).
            await runBridge.idle?.();
            runBridge.switching = true;
            late.hold();
            if (!opts?.skipSaveCurrent && projectPath && !projectNewerVersion) {
                const saved = await saveProjectAt(undefined, { throwOnError: true }).catch(async (e) => {
                    const msg = e instanceof Error ? e.message : String(e);
                    return (await confirmAction(`Could not save the current project: ${msg}\n\nSwitch projects anyway and discard any unsaved changes?`, { confirmLabel: 'Discard and switch', cancelLabel: 'Stay here', danger: true }))
                        ? 'discard'
                        : null;
                });
                if (!saved) return;
                // A copy of what was just saved, kept in the project's history before the editor moves to another project.
                if (saved !== 'discard') void snapshotProjectNow(projectPath, 'switch', 10 * 60 * 1000).catch(() => undefined);
            }
            isHydratingRef.current = true;
            suppressAutosaveRef.current = true;
            let selectedPath = folderOverride || await selectProjectFile();
            if (!selectedPath) {
                selectedPath = await selectProjectFolder();
            }
            if (!selectedPath) return;
            const folderPath = selectedPath.toLowerCase().endsWith('.json')
                ? selectedPath.replace(/[/\\][^/\\]+$/, '')
                : selectedPath;
            setIsProjectLoading(true);
            await late.flush(folderPath);
            const project = await loadProjectFromFolder(folderPath);
            if (folderPath !== projectPath) {
                holdOpenRuns();
                setProjectOwner(late.moveTo(folderPath));
            }
            // Photo documents belong to the project that is being left.
            if (folderPath !== projectPath) { await photoDocs.flush(); photoDocs.drop(); }
            setProjectRecovery(project.recovery || null);
            setProjectNewerVersion(project.schemaStatus?.state === 'newer' ? { fileVersion: project.schemaStatus.fileVersion, supported: project.schemaStatus.supported } : null);
            dismissNoticesByKey(REMOVED_NOTICE_KEY);
            resetStoryBible(project.storyBible || INITIAL_BIBLE);
            const loadedCollaboration = project.collaboration || DEFAULT_PROJECT_COLLABORATION;
            setProjectCollaboration({
                ...DEFAULT_PROJECT_COLLABORATION,
                ...loadedCollaboration,
                collaborators: loadedCollaboration.collaborators || [],
                chatThreads: loadedCollaboration.chatThreads || [],
                meetingLinks: loadedCollaboration.meetingLinks || [],
                storageLinks: loadedCollaboration.storageLinks || [],
            });
            setProjectSync({ ...DEFAULT_PROJECT_SYNC, ...project.sync });
            setProjectSyncStatus({ state: 'idle' });
            resetReferences(project.references || []);
            setAvatars(project.avatars || []);
            resetShotPrompts(reconcileShotTracking(normalizeShotPrompts(project.projectHub?.shotPrompts)));
            setReviewData(normalizeReviewData(project.reviewData));
            setNamingTemplates(Array.isArray(project.namingTemplates) ? project.namingTemplates : []);
            setUsageLedger(project.usageLedger ?? INITIAL_USAGE_LEDGER);
            setCostSettings(normalizeCostSettings(project.costSettings));
            revokeMediaItemObjectUrls(mediaItems);
            resetMediaItems(project.mediaItems || []);
            const loadedClips = Array.isArray(project.timelineClips)
                ? project.timelineClips.map((clip) => {
                    const speed = Math.max(0.05, clip.speed || 1);
                    const sourceIn = clip.sourceIn ?? 0;
                    const sourceOut = clip.sourceOut ?? (sourceIn + Math.max(0.05, clip.duration || (clip.end - clip.start) * speed));
                    const effects = getClipEffectLayers(clip);
                    return {
                        ...clip,
                        speed,
                        sourceIn,
                        sourceOut,
                        effect: effects[0]?.effect || null,
                        effects,
                    };
                })
                : [];
            resetTimelineClips(loadedClips);
            const loadedTracksRaw = Array.isArray(project.timelineTracks) && project.timelineTracks.length > 0
                ? project.timelineTracks
                : INITIAL_TRACKS;
            const loadedTracks = loadedTracksRaw.map((track) => ({
                ...track,
                isTargeted: track.isTargeted ?? false,
                isSolo: track.isSolo ?? false,
            }));
            const ensureTargeted = (type: 'video' | 'audio') => {
                if (loadedTracks.some((track) => track.type === type && track.isTargeted)) return;
                const firstIndex = loadedTracks.findIndex((track) => track.type === type);
                if (firstIndex >= 0) {
                    loadedTracks[firstIndex] = { ...loadedTracks[firstIndex], isTargeted: true };
                }
            };
            ensureTargeted('video');
            ensureTargeted('audio');
            setTimelineTracks(loadedTracks);
            setSequenceMarkers(normalizeMarkers((project as { sequenceMarkers?: unknown }).sequenceMarkers));
            {
                const raw = (project as { moduleExtras?: unknown }).moduleExtras;
                setMcpExtras(raw && typeof raw === 'object' && !Array.isArray(raw) ? { ...(raw as Record<string, unknown>) } : {});
            }
            setActiveTrackId(loadedTracks[0]?.id || null);
            setWaveformCache(project.waveformCache || {});
            setNodeGraph(project.nodeGraph || null);
            setDesignCanvasState(project.designCanvas ? normalizeDesignState(project.designCanvas) : null);
            setSetDesignState(project.setDesign || null);
            setSceneMapState(project.sceneMap || null);
            setPrevisState(project.previs || null);
            setSceneWallState(project.sceneWall ? normalizeSceneWallState(project.sceneWall) : null);
            setWorldGenState(project.worldGen || null);
            setCueTimelineState(project.cueTimeline || EMPTY_CUE_TIMELINE_STATE);
            setChoreographyState(project.choreography || EMPTY_CHOREOGRAPHY_STATE);
            setAuteurScriptState(project.auteurScript || EMPTY_AUTEUR_SCRIPT_STATE);
            setVideoGenSeed(null);
            setLastAgentApplyBatch(null);
            setSelectedClipId(null);
            setPlayheadPosition(0);
            setIsPlaying(false);
            setProjectPath(folderPath);
            setProjectName(project.name || project.storyBible?.title || 'Untitled Project');
            setLastSavedAt(project.savedAt || null);
            setProjectFileWritten(true);
            setLastAutoSavedAt(null);
            if (!opts?.skipWorkspaceSwitch) {
                setActiveWorkspace('PROJECT', 'a project was opened');
            }
            projectFileMtimeRef.current = null;
            refreshProjectFileMtime(folderPath);
            upsertRecentProject({
                path: folderPath,
                name: project.name || project.storyBible?.title || 'Untitled Project',
                lastOpened: new Date().toISOString(),
                lastSavedAt: project.savedAt || null,
                projectGroup: project.storyBible?.projectGroup,
                projectSubgroup: project.storyBible?.projectSubgroup,
            });
            // Opening a project (with no edit yet to trigger the debounced autosave) still
            // needs to be the one crash recovery reopens if the app dies right after — see the
            // matching note in saveProjectAt.
            localStorage.setItem(
                AUTOSAVE_META_KEY,
                JSON.stringify({
                    projectPath: folderPath,
                    name: project.name || project.storyBible?.title || 'Untitled Project',
                    savedAt: project.savedAt || null,
                }),
            );
            if (project.recovery) {
                notify(
                    `Recovery mode: project.json could not be loaded. The project was opened from ${project.recovery.source}.\n\n` +
                    'Neither file was changed. Automatic saving is paused. Use Save Project to repair the primary file, or Save recovered copy to preserve both originals.',
                );
            }
            return true;
        } catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            notify(`Project load failed: ${msg}`);
        } finally {
            runBridge.switching = false;
            late.release();
            setIsProjectLoading(false);
            isHydratingRef.current = false;
        }
    };

    openProjectPickerRef.current = () => { void handleLoadProject(); };

    const handleSelectProjectFolder = async () => {
        try {
            const folderPath = await selectProjectFolder();
            if (!folderPath) return;
            const probe = await probeProjectFolder(folderPath);
            await applyFolderChoice({
                folder: folderPath,
                holdsProject: probe.exists,
                openFolder: projectPath,
                readOnly: Boolean(projectNewerVersion),
                confirmLoad: () => confirmAction('An existing project was found in this folder. Load it now?', { confirmLabel: 'Load project', cancelLabel: 'Not now' }),
                load: (folder) => handleLoadProject(folder),
                firstSave: (folder) => saveProjectAt(folder),
                saveOpen: () => saveProjectAt(),
                saveAs: (folder) => saveProjectAt(folder, { asNew: true }),
            });
        } catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            notify(`Project folder setup failed: ${msg}`);
        }
    };

    openProjectForChatRef.current = async (path: string) => {
        try {
            // A project deleted or moved since the chat was written cannot be opened; say so plainly.
            const probe = await probeProjectFolder(path);
            if (!probe.exists) {
                notify(`This chat's project can no longer be found at:
${path}

It may have been moved or deleted.`);
                return false;
            }
            // Stay on the Assistant page: the user asked for a chat, not for the project's Script step.
            await handleLoadProject(path, { skipWorkspaceSwitch: true });
            return true;
        } catch (error) {
            notify(`Could not open that project: ${error instanceof Error ? error.message : String(error)}`);
            return false;
        }
    };

    const handleOpenRecentProject = async (path: string) => {
        await handleLoadProject(path);
        // Land on the project's overview (Script + the Setup/Production/Delivery
        // sidebar) rather than resuming whatever specific tool phase was last
        // active, so opening from the Projects list orients you first.
        setProjectHubRequestedPhase('script');
    };

    /** Create a brand-new, empty project at folderPath and switch into it. Refuses to clobber an existing project.json there. Returns true on success. */
    const handleCreateNewProject = async (folderPath: string, name: string, startIn: 'PROJECT' | 'MICRODRAMA' | 'NODES' = 'PROJECT', options: { voice?: 'ask' | 'provider' | 'model'; /** Stay on the page that asked (the Script Generator's import step) instead of opening the new project. */ stayOnPage?: boolean } = {}): Promise<boolean> => {
        try {
            const probe = await probeProjectFolder(folderPath);
            if (probe.exists) {
                const shouldLoad = await confirmAction('A project already exists in this folder. Open it instead of creating a new one here?', { confirmLabel: 'Open it' });
                if (shouldLoad) {
                    await handleLoadProject(folderPath);
                } else {
                    notify('Choose an empty folder to create a new project.');
                }
                return false;
            }
            if (!(await settleUnsavedWork())) return false;
            late.hold();
            if (projectPath && !projectNewerVersion) {
                await saveProjectAt(undefined, { throwOnError: true });
            }
            await photoDocs.flush();
            handleCloseProject();
            late.release();
            const trimmedName = name.trim() || 'Untitled Project';
            resetStoryBible({
                ...INITIAL_BIBLE,
                title: trimmedName,
                ...(startIn === 'MICRODRAMA' ? { productionFormat: 'microdrama' as const } : {}),
                // Who speaks the narration: chosen now, or asked when the first clip is made.
                ...(options.voice === 'provider' || options.voice === 'model' ? { voiceSource: options.voice } : options.voice === 'ask' ? { voiceChoicePending: true } : {}),
            });
            resetReferences([]);
            revokeMediaItemObjectUrls(mediaItems);
            resetMediaItems([]);
            resetTimelineClips([]);
            setTimelineTracks(INITIAL_TRACKS);
            setActiveTrackId(INITIAL_TRACKS[0]?.id || null);
            setWaveformCache({});
            await nextPaint();
            await nextPaint();
            // handleCloseProject and the resets above only queue state updates: this function still holds the render in which the
            // old project was open, so its saveProjectAt would write the OLD project's data to the OLD project's folder under the
            // new name (the open project was renamed and the new folder stayed empty). Wait for the render with the cleared state
            // and save with that render's function.
            const cleared = await waitUntil(() => projectPathRef.current === null);
            if (!cleared) throw new Error('The open project did not close in time, so nothing was created.');
            const saved = await saveProjectAtRef.current(folderPath, { name: trimmedName, throwOnError: true });
            if (!saved) return false;
            // Microdrama and Nodes are alternative starting points over the same project data.
            const target = startIn !== 'PROJECT' && canAccessWorkspace(startIn) ? startIn : 'PROJECT';
            if (options.stayOnPage) return true;
            setActiveWorkspace(target, 'a project was created');
            // A brand-new project opens on Project Setup (plan 100); a project opened from the list still lands on Script.
            if (target === 'PROJECT') setProjectHubRequestedPhase('setup');
            return true;
        } catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            late.release();
            notify(`Could not create the new project: ${msg}`);
            return false;
        }
    };

    const pushProjectToCloud = useCallback(async (folderPath: string) => {
        if (!projectSync.provider) return;
        try {
            const raw = await readProjectMetaFile(folderPath, 'project.json');
            if (!raw) {
                throw new Error('Project file not found.');
            }
            const result = await uploadProjectJsonToCloud(
                projectSync.provider,
                projectSync,
                getProjectDisplayName(),
                raw,
            );
            const assetPaths = collectAssetPathsFromProjectJson(raw);
            let nextSync = result.sync;
            for (let i = 0; i < assetPaths.length; i++) {
                const path = assetPaths[i];
                const data = await readProjectBinaryFile(folderPath, path);
                if (!data) {
                    setProjectSyncStatus(prev => ({
                        ...prev,
                        state: 'checking',
                        message: `Skipping missing asset ${i + 1}/${assetPaths.length}...`,
                    }));
                    continue;
                }
                setProjectSyncStatus(prev => ({
                    ...prev,
                    state: 'checking',
                    message: `Uploading assets ${i + 1}/${assetPaths.length}...`,
                }));
                nextSync = await uploadProjectAssetToCloud(
                    projectSync.provider,
                    nextSync,
                    getProjectDisplayName(),
                    path,
                    data,
                );
            }
            const mergedRaw = mergeProjectSyncIntoRaw(raw, nextSync);
            if (mergedRaw !== raw) {
                await writeProjectMetaFile(folderPath, 'project.json', mergedRaw);
                refreshProjectFileMtime(folderPath);
            }
            setProjectSync(nextSync);
            setProjectSyncStatus(prev => ({
                ...prev,
                state: 'up-to-date',
                message: assetPaths.length ? 'Project and assets uploaded.' : 'Project uploaded.',
                incoming: undefined,
            }));
        } catch (e) {
            const msg = e instanceof Error ? e.message : 'Cloud upload failed.';
            setProjectSyncStatus(prev => ({ ...prev, state: 'error', message: msg }));
        }
    }, [projectSync, getProjectDisplayName, mergeProjectSyncIntoRaw, refreshProjectFileMtime]);

    const pullProjectFromCloud = useCallback(async () => {
        if (!projectPath || !projectSync.provider) return;
        try {
            const download = await downloadProjectJsonFromCloud(
                projectSync.provider,
                projectSync,
                getProjectDisplayName(),
            );
            const conflictStamp = new Date().toISOString().replace(/[:.]/g, '-');
            const localRaw = await readProjectMetaFile(projectPath, 'project.json');
            if (localRaw) {
                await writeProjectMetaFile(projectPath, `conflicts/project_conflict_${conflictStamp}.json`, localRaw);
            }
            let nextSync = download.sync;
            const mergedContent = mergeProjectSyncIntoRaw(download.content, nextSync);
            await writeProjectMetaFile(projectPath, 'project.json', mergedContent);
            const assetPaths = collectAssetPathsFromProjectJson(mergedContent);
            for (let i = 0; i < assetPaths.length; i++) {
                const path = assetPaths[i];
                setProjectSyncStatus(prev => ({
                    ...prev,
                    state: 'checking',
                    message: `Downloading assets ${i + 1}/${assetPaths.length}...`,
                }));
                const asset = await downloadProjectAssetFromCloud(
                    projectSync.provider,
                    nextSync,
                    getProjectDisplayName(),
                    path,
                );
                nextSync = asset.sync;
                const stat = await statProjectAsset(projectPath, path);
                if (stat?.exists) {
                    const localData = await readProjectBinaryFile(projectPath, path);
                    if (localData) {
                        await writeProjectBinaryFile(
                            projectPath,
                            `conflicts/assets_${conflictStamp}/${path}`,
                            localData
                        );
                    }
                }
                await writeProjectBinaryFile(projectPath, path, new Uint8Array(asset.data));
            }
            setProjectSync(nextSync);
            await handleLoadProject(projectPath, { skipSaveCurrent: true });
        } catch (e) {
            const msg = e instanceof Error ? e.message : 'Cloud download failed.';
            setProjectSyncStatus(prev => ({ ...prev, state: 'error', message: msg }));
        }
    }, [projectPath, projectSync, getProjectDisplayName, handleLoadProject]);

    const handleReloadProject = async () => {
        if (!projectPath) return;
        await handleLoadProject(projectPath, { skipSaveCurrent: true });
    };

    const handleSendWorldMeshToSetDesign = useCallback((asset: SetDesignAsset) => {
        setSetDesignState(prev => {
            const base = prev || buildDefaultSetDesignState();
            return {
                ...base,
                assets: [...base.assets, asset],
            };
        });
        setActiveWorkspace('SET_DESIGN');
    }, []);

    const handleApplySetDesignSnapshotToShot = useCallback((payload: { shotNumber: number; imageUrl: string }) => {
        setShotPrompts(prev => applyWorldCameraSnapshotToShot(prev, {
            shotNumber: payload.shotNumber,
            imageUrl: payload.imageUrl,
            sourceLabel: 'Set Design World Camera',
        }));
    }, []);

    const handleSaveProject = () => saveProjectAt();
    const [showProjectHistory, setShowProjectHistory] = useState(false);
    const [showMediaHealth, setShowMediaHealth] = useState(false);

    /** Save the project; a new project goes to targetFolder (agents) or a folder the user picks. */
    const saveProjectAt = async (targetFolder?: string, opts?: { name?: string; throwOnError?: boolean; asNew?: boolean }) => {
        if (projectNewerVersion && !opts?.asNew) {
            const message = `This project was saved by a newer version of the editor (format ${projectNewerVersion.fileVersion}; this build reads up to ${projectNewerVersion.supported}). It is open read-only so nothing is lost. Update the editor, or use Save As to keep a copy.`;
            if (opts?.throwOnError) throw new Error(message);
            notify(message, { tone: 'warning' });
            return null;
        }
        try {
            const sourceAssistantProjectId = assistantProjectId;
            const sourceWasSaved = Boolean(projectPath);
            if (opts?.asNew && projectPath) void snapshotProjectNow(projectPath, 'save-as', 10 * 60 * 1000).catch(() => undefined);
            // asNew: "Save as" — write the current project into targetFolder and keep working there.
            let folderPath = opts?.asNew ? null : projectPath;
            if (!folderPath) {
                folderPath = targetFolder || await selectProjectFolder();
                if (!folderPath) return null;
                if (opts?.asNew && projectRecovery && folderPath === projectPath) {
                    notify('Choose a different folder for the recovered copy, or use Repair primary file.');
                    return null;
                }
                await initializeProjectFolder(folderPath);
                setProjectPath(folderPath);
            }
            if (projectRecovery && !opts?.asNew && folderPath === projectPath) {
                const shouldRepair = await confirmAction(
                    'Repair project.json using the recovered project now?\n\n' +
                    'The damaged primary will be replaced. The known-good project.backup.json will be preserved.',
                    { title: 'Repair the project file', confirmLabel: 'Repair', danger: true },
                );
                if (!shouldRepair) return null;
            }
            if (opts?.name) setProjectName(opts.name);
            // runAutoSave already defers to isProjectSaving, but nothing stopped a manual save
            // (Ctrl+S, Close Project, switching projects) from starting while an autosave write
            // to the same project.json.tmp was still in flight — two concurrent writers to one
            // shared temp file can corrupt or drop the primary (writeProjectJsonAtomic has a
            // backup to recover from, but the race is worth closing rather than relying on that).
            // Also wait out another saveProjectAt call already in flight (Ctrl+S, Close Project
            // and the save-before-switch/quit paths all call this same function and none of them
            // guarded against overlapping with each other either).
            const saveWaitDeadline = Date.now() + 15000;
            while ((isAutoSavingRef.current || isProjectSavingRef.current) && Date.now() < saveWaitDeadline) {
                await new Promise((resolve) => setTimeout(resolve, 50));
            }
            isProjectSavingRef.current = true;
            setIsProjectSaving(true);
            const collaborationForSave = buildCollaborationForSave();
            const savedName = opts?.name || projectName || storyBible.title || 'Untitled Project';
            const { savedAt, missing } = await saveProjectToFolder(
                folderPath,
                {
                    storyBible,
                    collaboration: collaborationForSave,
                    sync: projectSync,
                    references,
                    avatars,
                    projectHub: { shotPrompts },
                    mediaItems,
                    timelineClips,
                    timelineTracks,
                    sequenceMarkers,
                    moduleExtras: mcpExtras,
                    waveformCache,
                    nodeGraph,
                    designCanvas: designCanvasState,
                    setDesign: setDesignState,
                    sceneMap: sceneMapState,
                    previs: previsState,
                    sceneWall: sceneWallState,
                    worldGen: worldGenState,
                    cueTimeline: cueTimelineState,
                    choreography: choreographyState,
                    auteurScript: auteurScriptState,
                    reviewData,
                    namingTemplates,
                    usageLedger,
                    costSettings,
                },
                savedName,
                opts?.asNew ? projectPath || undefined : undefined,
            );
            reportedMissingRef.current = missing.join('\n');
            if (missing.length) notify(describeMissingFiles(missing));
            const targetAssistantProjectId = hashAssistantProjectPath(folderPath);
            if (targetAssistantProjectId !== sourceAssistantProjectId) {
                const currentAssistantStore = loadAssistantConversationStore(localStorage);
                const nextAssistantStore = transferAssistantProject(
                    currentAssistantStore,
                    sourceAssistantProjectId,
                    targetAssistantProjectId,
                    savedName,
                    sourceWasSaved && opts?.asNew ? 'copy' : 'move',
                );
                const sourceThreads = currentAssistantStore.projects[sourceAssistantProjectId]?.threads || [];
                const targetThreads = nextAssistantStore.projects[targetAssistantProjectId]?.threads || [];
                const threadIdMap = new Map(sourceThreads.map((thread, index) => [thread.id, targetThreads[index]?.id]).filter((entry): entry is [string, string] => Boolean(entry[1])));
                transferStudioAgentHandoffs(localStorage, sourceAssistantProjectId, targetAssistantProjectId, threadIdMap, sourceWasSaved && opts?.asNew ? 'copy' : 'move');
                saveAssistantConversationStore(localStorage, nextAssistantStore);
            }
            setLastSavedAt(savedAt);
            setProjectFileWritten(true);
            setProjectRecovery(null);
            setProjectName(savedName);
            setLastAutoSavedAt(null);
            suppressAutosaveRef.current = true;
            setProjectCollaboration(collaborationForSave);
            setProjectSyncStatus(prev => ({
                ...prev,
                state: projectSync.provider ? 'up-to-date' : prev.state,
                message: projectSync.provider ? 'Saved to disk.' : prev.message,
            }));
            refreshProjectFileMtime(folderPath);
            if (projectSync.provider && projectSync.autoSync !== false && typeof window !== 'undefined' && window.electron?.project) {
                await pushProjectToCloud(folderPath);
            }
            upsertRecentProject({
                path: folderPath,
                name: savedName,
                lastOpened: new Date().toISOString(),
                lastSavedAt: savedAt,
                projectGroup: storyBible.projectGroup,
                projectSubgroup: storyBible.projectSubgroup,
            });
            // Crash recovery (below) only reads this key, which until now only the debounced
            // autosave wrote — so a manual save followed by a crash/force-kill before the next
            // autosave tick caused recovery to silently reopen an older, unrelated project.
            localStorage.setItem(
                AUTOSAVE_META_KEY,
                JSON.stringify({ projectPath: folderPath, name: savedName, savedAt }),
            );
            return { folderPath, savedAt, name: savedName };
        } catch (e) {
            if (opts?.throwOnError) throw e;
            const msg = e instanceof Error ? e.message : String(e);
            notify(`Project save failed: ${msg}`);
            return null;
        } finally {
            isProjectSavingRef.current = false;
            setIsProjectSaving(false);
        }
    };

    const handleOpenProjectFolder = async () => {
        if (!projectPath) return;
        try {
            await openProjectFolder(projectPath);
        } catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            notify(`Open folder failed: ${msg}`);
        }
    };

    // Autosave is debounced (20s–3min, see autosaveSettings), so an edit made just before closing
    // can still be unsaved on disk. handleCreateNewProject already saves before clearing state;
    // the "Close Project" menu item called handleCloseProject directly with no such save, so
    // recent edits could be silently lost. Aborts the close (keeping the project open) if the
    // save fails, instead of discarding unsaved work anyway.
    const handleCloseProjectFromMenu = async () => {
        if (!(await settleUnsavedWork())) return;
        late.hold();
        try {
            if (projectPath && !projectNewerVersion) {
                const saved = await saveProjectAt(undefined, { throwOnError: true }).catch((e) => {
                    notify(`Could not save before closing: ${e instanceof Error ? e.message : String(e)}`);
                    return null;
                });
                if (!saved) return;
            }
            await photoDocs.flush();
            handleCloseProject();
        } finally {
            late.release();
        }
    };

    const handleCloseProject = () => {
        if (autosaveTimerRef.current) {
            window.clearTimeout(autosaveTimerRef.current);
            autosaveTimerRef.current = null;
        }
        holdOpenRuns();
        photoDocs.drop();
        setProjectOwner(late.moveTo(null));
        // Compositions of work that was never saved end with it (audit F-0157).
        localStorage.removeItem(storageKeyFor(null));
        setProjectPath(null);
        const nextUnsavedAssistantId = `unsaved-${Date.now()}-${Math.random().toString(16).slice(2, 9)}`;
        localStorage.setItem(ASSISTANT_UNSAVED_ID_KEY, nextUnsavedAssistantId);
        setAssistantUnsavedProjectId(nextUnsavedAssistantId);
        setProjectRecovery(null);
        setProjectNewerVersion(null);
        setProjectName(null);
        setLastAgentApplyBatch(null);
        setLastSavedAt(null);
        setProjectFileWritten(true);
        setLastAutoSavedAt(null);
        setProjectCollaboration(DEFAULT_PROJECT_COLLABORATION);
        setProjectSync(DEFAULT_PROJECT_SYNC);
        setProjectSyncStatus({ state: 'idle' });
        setRealtimePresence([]);
        setRealtimeStatus('DISCONNECTED');
        setProjectHubActivePhase(null);
        setProjectHubRequestedPhase(null);
        setSequenceMarkers([]);
        setProjectHubActiveShotNumber(null);
        setLatestAgentActivity(null);
        resetShotPrompts([]);
        setAvatars([]);
        setReviewData(INITIAL_REVIEW_DATA);
        setNamingTemplates([]);
        setUsageLedger(INITIAL_USAGE_LEDGER);
        setCostSettings(DEFAULT_COST_SETTINGS);
        // The film-level settings kept in moduleExtras (Sound policy, Music, sound mix) belong to the project that is closing; a new project starts clean (APP-729).
        setMcpExtras({});
        setNodeGraph(null);
        setDesignCanvasState(null);
        setSetDesignState(null);
        setSceneMapState(null);
        setPrevisState(null);
        setSceneWallState(null);
        setWorldGenState(null);
        setCueTimelineState(EMPTY_CUE_TIMELINE_STATE);
        setChoreographyState(EMPTY_CHOREOGRAPHY_STATE);
        setAuteurScriptState(EMPTY_AUTEUR_SCRIPT_STATE);
        setVideoGenSeed(null);
        projectFileMtimeRef.current = null;
        // The "Close Project" menu item calls this directly with no project to load afterward
        // (unlike handleCreateNewProject/handleLoadProject, which already reset these themselves
        // right after calling this) — without resetting them here too, the closed project's
        // story, references, media and timeline stayed in memory while the UI said no project
        // was open.
        dismissNoticesByKey(REMOVED_NOTICE_KEY);
        resetStoryBible(INITIAL_BIBLE);
        resetReferences([]);
        revokeMediaItemObjectUrls(mediaItems);
        resetMediaItems([]);
        resetTimelineClips([]);
        setTimelineTracks(INITIAL_TRACKS);
        setActiveTrackId(INITIAL_TRACKS[0]?.id || null);
        setWaveformCache({});
    };

    const runAutoSave = useCallback(async () => {
        if (!autosaveSettings.enabled) return;
        if (projectRecovery || projectNewerVersion) return;
        if (!projectPath || isProjectSaving || isProjectLoading || isAutoSaving) return;
        if (projectSyncStatus.state === 'incoming') return;
        const now = Date.now();
        if (now - lastAutoSaveRef.current < autosaveSettings.minIntervalMs) {
            // Too soon after the last save. Returning here left the change unsaved until the next edit, which
            // may never come (an import or a batch is one edit), so try again when the wait is over.
            if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
            autosaveTimerRef.current = window.setTimeout(() => {
                autosaveTimerRef.current = null;
                autosaveRetryRef.current?.();
            }, autosaveSettings.minIntervalMs - (now - lastAutoSaveRef.current) + 250);
            return;
        }
        setIsAutoSaving(true);
        isAutoSavingRef.current = true;
        try {
            const collaborationForSave = buildCollaborationForSave();
            const { savedAt, missing } = await saveProjectToFolder(
                projectPath,
                {
                    storyBible,
                    collaboration: collaborationForSave,
                    sync: projectSync,
                    references,
                    avatars,
                    projectHub: { shotPrompts },
                    mediaItems,
                    timelineClips,
                    timelineTracks,
                    sequenceMarkers,
                    moduleExtras: mcpExtras,
                    waveformCache,
                    nodeGraph,
                    designCanvas: designCanvasState,
                    setDesign: setDesignState,
                    sceneMap: sceneMapState,
                    previs: previsState,
                    sceneWall: sceneWallState,
                    worldGen: worldGenState,
                    cueTimeline: cueTimelineState,
                    choreography: choreographyState,
                    auteurScript: auteurScriptState,
                    reviewData,
                    namingTemplates,
                    usageLedger,
                    costSettings,
                },
                projectName || storyBible.title || 'Untitled Project',
            );
            lastAutoSaveRef.current = Date.now();
            // Auto-save says it once; it says it again only when the list changes.
            if (missing.length && missing.join('\n') !== reportedMissingRef.current) notify(describeMissingFiles(missing));
            reportedMissingRef.current = missing.join('\n');
            setLastAutoSavedAt(savedAt);
            setProjectFileWritten(true);
            suppressAutosaveRef.current = true;
            setProjectCollaboration(collaborationForSave);
            setProjectSyncStatus(prev => ({
                ...prev,
                state: projectSync.provider ? 'up-to-date' : prev.state,
                message: projectSync.provider ? 'Auto-saved to disk.' : prev.message,
            }));
            refreshProjectFileMtime(projectPath);
            if (projectSync.provider && projectSync.autoSync !== false && typeof window !== 'undefined' && window.electron?.project) {
                await pushProjectToCloud(projectPath);
            }
            localStorage.setItem(
                AUTOSAVE_META_KEY,
                JSON.stringify({
                    projectPath,
                    name: projectName || storyBible.title || 'Untitled Project',
                    savedAt,
                }),
            );
            upsertRecentProject({
                path: projectPath,
                name: projectName || storyBible.title || 'Untitled Project',
                lastOpened: new Date().toISOString(),
                lastSavedAt: savedAt,
                projectGroup: storyBible.projectGroup,
                projectSubgroup: storyBible.projectSubgroup,
            });
            autoSaveFailureNotifiedRef.current = false;
        } catch (e) {
            console.error('Auto-save failed', e);
            // A failure here was console-only, so a persistent one (disk full, the project
            // folder moved/deleted, permissions) left the user believing their work was being
            // saved while nothing landed on disk. Surface it once per failure streak instead of
            // on every retry, so a flaky save doesn't flood the activity list.
            if (!autoSaveFailureNotifiedRef.current) {
                autoSaveFailureNotifiedRef.current = true;
                startTask({ label: 'Auto-save', kind: 'other' }).fail(e instanceof Error ? e.message : String(e));
            }
        } finally {
            isAutoSavingRef.current = false;
            setIsAutoSaving(false);
        }
    }, [
        projectPath,
        projectRecovery,
        projectNewerVersion,
        storyBible,
        references,
        avatars,
        shotPrompts,
        reviewData,
        namingTemplates,
        usageLedger,
        costSettings,
        mediaItems,
        timelineClips,
        timelineTracks,
        sequenceMarkers,
        mcpExtras,
        waveformCache,
        nodeGraph,
        designCanvasState,
        setDesignState,
        sceneMapState,
        previsState,
        sceneWallState,
        worldGenState,
        cueTimelineState,
        choreographyState,
        auteurScriptState,
        projectName,
        isProjectSaving,
        isProjectLoading,
        isAutoSaving,
        autosaveSettings,
        projectSyncStatus.state,
        projectSync,
        buildCollaborationForSave,
        refreshProjectFileMtime,
        pushProjectToCloud,
        upsertRecentProject,
    ]);

    autosaveRetryRef.current = runAutoSave;

    const scheduleAutoSave = useCallback(() => {
        if (!autosaveSettings.enabled) {
            if (autosaveTimerRef.current) {
                window.clearTimeout(autosaveTimerRef.current);
                autosaveTimerRef.current = null;
            }
            return;
        }
        if (!projectPath || projectRecovery || projectNewerVersion || isProjectSaving || isProjectLoading || isAutoSaving) return;
        if (autosaveTimerRef.current) {
            window.clearTimeout(autosaveTimerRef.current);
        }
        autosaveTimerRef.current = window.setTimeout(() => {
            autosaveTimerRef.current = null;
            // The state at the time it fires, not when it was set: a newer save must never be overwritten with older state.
            autosaveRetryRef.current?.();
        }, autosaveSettings.debounceMs);
    }, [projectPath, projectRecovery, projectNewerVersion, isProjectSaving, isProjectLoading, isAutoSaving, runAutoSave, autosaveSettings]);

    useEffect(() => {
        if (suppressAutosaveRef.current) {
            suppressAutosaveRef.current = false;
            return;
        }
        if (isHydratingRef.current) return;
        if (!projectPath) return;
        scheduleAutoSave();
    }, [
        projectPath,
        projectName,
        storyBible,
        projectCollaboration,
        projectSync,
        references,
        avatars,
        shotPrompts,
        mediaItems,
        timelineClips,
        timelineTracks,
        sequenceMarkers,
        mcpExtras,
        waveformCache,
        nodeGraph,
        designCanvasState,
        setDesignState,
        sceneMapState,
        previsState,
        sceneWallState,
        worldGenState,
        cueTimelineState,
        choreographyState,
        auteurScriptState,
        autosaveSettings.enabled,
        scheduleAutoSave,
    ]);

    useEffect(() => {
        return () => {
            if (autosaveTimerRef.current) {
                window.clearTimeout(autosaveTimerRef.current);
                autosaveTimerRef.current = null;
            }
        };
    }, [projectPath]);

    useEffect(() => {
        if (!projectPath || !projectSync.provider) {
            setProjectSyncStatus(prev => ({ ...prev, state: 'idle', message: projectPath ? 'Sync not configured.' : undefined, incoming: undefined }));
            return;
        }
        if (projectSync.autoSync === false) {
            setProjectSyncStatus(prev => ({ ...prev, state: 'idle', message: 'Auto-sync paused.', incoming: undefined }));
            return;
        }
        if (typeof window === 'undefined' || !window.electron?.project) {
            setProjectSyncStatus(prev => ({ ...prev, state: 'error', message: 'Cloud sync is available in the desktop app.', incoming: undefined }));
            return;
        }
        const normalizePath = (value: string) => value.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
        const root = projectSync.rootPath ? normalizePath(projectSync.rootPath) : '';
        const projectFolder = normalizePath(projectPath);
        if (root && !projectFolder.startsWith(`${root}/`) && projectFolder !== root) {
            setProjectSyncStatus(prev => ({ ...prev, state: 'idle', message: 'Project is outside the selected sync folder.', incoming: undefined }));
            return;
        }

        let isActive = true;
        const poll = async () => {
            if (!isActive) return;
            if (syncStatusRef.current.state === 'incoming') return;
            const timestamp = new Date().toISOString();
            try {
                setProjectSyncStatus(prev => ({ ...prev, state: 'checking', lastCheckedAt: timestamp }));
                const stat = await statProjectFile(projectPath);
                if (!stat.exists || typeof stat.mtimeMs !== 'number') {
                    setProjectSyncStatus(prev => ({ ...prev, state: 'error', message: 'Project file not found.', incoming: undefined }));
                    return;
                }
                const known = projectFileMtimeRef.current;
                if (known && stat.mtimeMs > known + 2000 && !isProjectSaving && !isProjectLoading && !isAutoSaving) {
                    const remote = await loadProjectFromFolder(projectPath);
                    if (!isActive) return;
                    setProjectSyncStatus(prev => ({
                        ...prev,
                        state: 'incoming',
                        message: 'Incoming update detected.',
                        lastCheckedAt: timestamp,
                        incoming: {
                            by: remote.collaboration?.lastModifiedBy,
                            at: remote.collaboration?.lastModifiedAt,
                        },
                    }));
                    return;
                }
                projectFileMtimeRef.current = stat.mtimeMs;
                setProjectSyncStatus(prev => ({
                    ...prev,
                    state: 'up-to-date',
                    message: 'Up to date.',
                    lastCheckedAt: timestamp,
                    incoming: undefined,
                }));

                if (projectSync.provider) {
                    try {
                        const remote = await fetchCloudProjectMeta(projectSync.provider, projectSync, getProjectDisplayName());
                        if (remote) {
                            setProjectSync(remote.sync);
                            if (remote.modifiedAt && projectSync.remoteModifiedAt) {
                                const remoteTime = new Date(remote.modifiedAt).getTime();
                                const knownTime = new Date(projectSync.remoteModifiedAt).getTime();
                                if (Number.isFinite(remoteTime) && Number.isFinite(knownTime) && remoteTime > knownTime + 2000) {
                                    setProjectSyncStatus(prev => ({
                                        ...prev,
                                        state: 'incoming',
                                        message: 'Incoming cloud update detected.',
                                        lastCheckedAt: timestamp,
                                        incoming: {
                                            by: prev.incoming?.by,
                                            at: remote.modifiedAt,
                                        },
                                    }));
                                }
                            }
                        }
                    } catch (e) {
                        const msg = e instanceof Error ? e.message : 'Cloud sync check failed.';
                        const normalized = msg.toLowerCase();
                        const friendly = normalized.includes('not_found') || normalized.includes('not found')
                            ? 'Cloud file not found. Push to create it.'
                            : msg;
                        setProjectSyncStatus(prev => ({ ...prev, message: friendly }));
                    }
                }
            } catch (e) {
                if (!isActive) return;
                const msg = e instanceof Error ? e.message : 'Sync status failed.';
                setProjectSyncStatus(prev => ({ ...prev, state: 'error', message: msg }));
            }
        };

        poll();
        const intervalId = window.setInterval(poll, SYNC_POLL_INTERVAL_MS);
        return () => {
            isActive = false;
            window.clearInterval(intervalId);
        };
    }, [
        projectPath,
        projectSync.provider,
        projectSync.rootPath,
        projectSync.autoSync,
        projectSync.remoteModifiedAt,
        isProjectSaving,
        isProjectLoading,
        isAutoSaving,
        getProjectDisplayName,
    ]);

    useEffect(() => {
        if (!projectPath) {
            setProjectSyncStatus(prev => ({ ...prev, lock: undefined }));
            return;
        }
        if (typeof window === 'undefined' || !window.electron?.project) {
            return;
        }

        let isActive = true;
        const sessionId = sessionIdRef.current;
        const userName = activeProfile?.name?.trim() || 'Unknown';

        const writeLock = async () => {
            const payload = JSON.stringify({
                sessionId,
                user: userName,
                updatedAt: new Date().toISOString(),
                userAgent: navigator.userAgent,
            });
            await writeProjectMetaFile(projectPath, LOCK_FILE_NAME, payload);
        };

        const readLock = async () => {
            try {
                const raw = await readProjectMetaFile(projectPath, LOCK_FILE_NAME);
                if (!raw) {
                    setProjectSyncStatus(prev => ({ ...prev, lock: undefined }));
                    return;
                }
                const data = JSON.parse(raw) as { sessionId?: string; user?: string; updatedAt?: string };
                if (!data.updatedAt) {
                    setProjectSyncStatus(prev => ({ ...prev, lock: undefined }));
                    return;
                }
                const updatedAt = new Date(data.updatedAt).getTime();
                const isActiveLock = !Number.isNaN(updatedAt) && Date.now() - updatedAt < LOCK_STALE_AFTER_MS;
                const isSelf = data.sessionId && data.sessionId === sessionId;
                if (!isActiveLock) {
                    setProjectSyncStatus(prev => ({ ...prev, lock: undefined }));
                    return;
                }
                if (!isActive) return;
                setProjectSyncStatus(prev => ({
                    ...prev,
                    lock: {
                        by: data.user || 'Unknown',
                        at: data.updatedAt,
                        isActive: !isSelf,
                    },
                }));
            } catch {
            }
        };

        const heartbeat = async () => {
            try {
                await writeLock();
                await readLock();
            } catch {
            }
        };

        heartbeat();
        const intervalId = window.setInterval(heartbeat, LOCK_HEARTBEAT_MS);

        return () => {
            isActive = false;
            window.clearInterval(intervalId);
            readProjectMetaFile(projectPath, LOCK_FILE_NAME)
                .then((raw) => {
                    if (!raw) return;
                    const data = JSON.parse(raw) as { sessionId?: string };
                    if (data.sessionId === sessionId) {
                        return deleteProjectMetaFile(projectPath, LOCK_FILE_NAME);
                    }
                })
                .catch(() => {
                });
        };
    }, [projectPath, activeProfile?.name]);

    // Centralized Error Handler for AI API calls
    const handleAIError = (error: unknown) => {
        const errorMessage = error instanceof Error ? error.message : String(error);
        console.error("AI Operation Failed:", errorMessage);

        if (errorMessage.includes('403') || errorMessage.includes('PERMISSION_DENIED') || errorMessage.includes('permission')) {
            // Check if it is a Replicate error specifically
            if (errorMessage.includes("Replicate")) {
                notify("Replicate API Error: Please check your Replicate API Token in settings.");
                setShowSettings(true);
            } else {
                setApiKeyReady(false);
                notify("Google API Permission Denied. The key may be invalid, expired, or lack access to the selected model.");
            }
        } else {
            notify(`AI Error: ${errorMessage}`);
        }
    };

    // --- Media & Timeline Helpers ---

    const MIN_TIMELINE_CLIP_DURATION = 0.05;

    const clampNumber = (value: number, min: number, max: number) =>
        Math.min(max, Math.max(min, value));

    const createEffectLayerId = (effect: EffectType) => {
        const slug = effect.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
        const nonce = Math.random().toString(36).slice(2, 7);
        return `fx-${slug || 'effect'}-${Date.now()}-${nonce}`;
    };

    const createEffectLayer = (effect: EffectType, intensity = 100): ClipEffectLayer =>
        normalizeEffectLayer(
            {
                id: createEffectLayerId(effect),
                effect,
                intensity,
                enabled: true,
            },
            0,
        );

    const getMediaDurationById = (mediaId: string, fallback = 5) => {
        const media = mediaItems.find((item) => item.id === mediaId);
        return Math.max(MIN_TIMELINE_CLIP_DURATION, sourceSeconds(media, fallback));
    };

    const normalizeClipTiming = (clip: TimelineClip): TimelineClip => {
        const mediaDuration = getMediaDurationById(clip.mediaId, clip.duration || 5);
        const sourceIn = clampNumber(clip.sourceIn ?? 0, 0, mediaDuration);
        const unclampedSourceOut = clip.sourceOut ?? sourceIn + Math.max(MIN_TIMELINE_CLIP_DURATION, clip.duration || (clip.end - clip.start));
        const sourceOut = clampNumber(unclampedSourceOut, sourceIn + MIN_TIMELINE_CLIP_DURATION, mediaDuration);
        const speed = Math.max(0.05, clip.speed || 1);
        const duration = Math.max(MIN_TIMELINE_CLIP_DURATION, sourceOut - sourceIn);
        const start = Math.max(0, clip.start);
        const end = Math.max(start + MIN_TIMELINE_CLIP_DURATION, clip.end);
        const effects = getClipEffectLayers(clip);
        return {
            ...clip,
            start,
            end,
            speed,
            sourceIn,
            sourceOut,
            duration,
            effect: effects[0]?.effect || null,
            effects,
        };
    };

    const getTrackTypeForMedia = (media: MediaItem): 'video' | 'audio' =>
        media.type === 'audio' ? 'audio' : 'video';

    const buildTimelineSignature = (clips: TimelineClip[]) =>
        JSON.stringify(
            clips
                .slice()
                .sort((a, b) => {
                    if (a.trackId !== b.trackId) return a.trackId.localeCompare(b.trackId);
                    if (a.start !== b.start) return a.start - b.start;
                    return a.id.localeCompare(b.id);
                })
                .map((clip) => ({
                    id: clip.id,
                    trackId: clip.trackId,
                    start: Number(clip.start.toFixed(3)),
                    end: Number(clip.end.toFixed(3)),
                    sourceIn: Number((clip.sourceIn ?? 0).toFixed(3)),
                    sourceOut: Number((clip.sourceOut ?? 0).toFixed(3)),
                    transitionOut: clip.transitionOut?.type || null,
                    transitionDuration: clip.transitionOut ? Number(clip.transitionOut.duration.toFixed(3)) : null,
                    text: clip.textConfig?.content || null,
                })),
        );

    const currentTimelineSignature = useMemo(
        () => buildTimelineSignature(timelineClips),
        [timelineClips],
    );

    const createEditPlanClipSnapshot = (clip: TimelineClip): EditPlanClipSnapshot => {
        const media = mediaItems.find((item) => item.id === clip.mediaId);
        const currentTrack = timelineTracks.find((track) => track.id === clip.trackId);
        const sameTypeTracks = timelineTracks.filter((track) => track.type === (currentTrack?.type || 'video'));
        const trackIndex = sameTypeTracks.findIndex((track) => track.id === clip.trackId);
        const trackType = currentTrack?.type === 'audio' ? 'A' : 'V';
        const trackLabel = `${trackType}${trackIndex >= 0 ? trackIndex + 1 : 1}`;
        const clipLabel = (media?.prompt || media?.name || clip.id).replace(/\s+/g, ' ').trim();
        return {
            clipId: clip.id,
            trackId: clip.trackId,
            trackLabel,
            start: clip.start,
            end: clip.end,
            duration: Math.max(MIN_TIMELINE_CLIP_DURATION, clip.end - clip.start),
            label: clipLabel.length > 120 ? `${clipLabel.slice(0, 117).trimEnd()}...` : clipLabel,
            transitionType: clip.transitionOut?.type || null,
            textOverlay: clip.textConfig?.content || null,
        };
    };

    const createTimelineTrack = (type: 'video' | 'audio', existingTracks: TimelineTrack[]): TimelineTrack => {
        const hasTargetedTrack = existingTracks.some(
            (track) => track.type === type && track.isTargeted && !track.isLocked,
        );
        return {
            // Counter suffix: several tracks can be created within one millisecond.
            id: `${type}-${Date.now()}-${(timelineTrackSeq += 1).toString(36)}`,
            type,
            isLocked: false,
            isMuted: false,
            isTargeted: !hasTargetedTrack,
            isSolo: false,
        };
    };

    const pickTimelineTrack = (trackType: 'video' | 'audio') => {
        const candidates = timelineTracks.filter((track) => track.type === trackType && !track.isLocked);
        if (candidates.length === 0) return null;
        const targeted = candidates.find((track) => track.isTargeted);
        return targeted || candidates[0];
    };

    const getLibraryAssetMediaType = (asset: LibraryAsset): MediaItem['type'] =>
        asset.kind === 'audio'
            ? 'audio'
            : asset.kind === 'video'
                ? 'video'
                : 'image';

    const buildMediaItemFromLibraryAsset = (asset: LibraryAsset, url: string): MediaItem => {
        const mappedType = getLibraryAssetMediaType(asset);
        return {
            id: `library-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            name: asset.name || `${asset.projectName} Asset`,
            type: mappedType,
            url,
            source: asset.source === 'upload' ? 'upload' : 'generated',
            generatedBy: asset.generatedBy || `${asset.projectName} Library`,
            prompt: asset.prompt,
            duration: mappedType === 'video' || mappedType === 'audio'
                ? Math.max(MIN_TIMELINE_CLIP_DURATION, asset.duration || 5)
                : undefined,
            originUrl: asset.url || undefined,
            originProjectPath: asset.projectPath || null,
        };
    };

    const resolveTimelineTrackForMedia = (media: MediaItem, preferredTrackId?: string) => {
        const trackType = getTrackTypeForMedia(media);
        if (preferredTrackId) {
            const preferredTrack = timelineTracks.find((track) => track.id === preferredTrackId);
            if (!preferredTrack) {
                notify('The target track no longer exists.');
                return null;
            }
            if (preferredTrack.isLocked) {
                notify('Unlock the target track before dropping footage on it.');
                return null;
            }
            if (preferredTrack.type !== trackType) {
                notify(trackType === 'audio' ? 'Drop audio onto an audio track.' : 'Drop visuals onto a video track.');
                return null;
            }
            return preferredTrack;
        }
        return pickTimelineTrack(trackType);
    };

    const handleAddMedia = async (files: FileList) => {
        const newItems: MediaItem[] = [];
        for (let i = 0; i < files.length; i++) {
            const file = files[i];
            const mediaId = `upload-${Date.now()}-${i}`;
            let type: 'video' | 'image' | 'audio' = inferImportedMediaType(file);
            let duration = 5;
            let url = '';
            let sourceUrl: string | undefined = undefined;
            let proxyPreview: boolean | undefined = undefined;

            if (type === 'video') {
                if (shouldCreateDesktopVideoProxy(file)) {
                    // Converting a large file takes minutes: say so in the Activity drawer.
                    const task = startTask({ label: `Preview copy · ${file.name}`, kind: 'other', message: 'Converting the video for editing…' });
                    try {
                        const prepared = await prepareDesktopVideoForEditing(file);
                        task.complete();
                        if (prepared) {
                            url = prepared.previewUrl;
                            sourceUrl = prepared.sourceUrl;
                            proxyPreview = prepared.proxyPreview || undefined;
                            if (typeof prepared.durationSeconds === 'number' && Number.isFinite(prepared.durationSeconds) && prepared.durationSeconds > 0) {
                                duration = prepared.durationSeconds;
                            }
                        }
                    } catch (e) {
                        task.fail(e);
                        console.error('Failed to create desktop proxy for imported video', e);
                    }
                }

                if (!url) {
                    url = URL.createObjectURL(file);
                }

                if (duration <= 5) {
                    try {
                        duration = await getVideoDuration(url);
                    } catch (e) {
                        console.error("Error getting video duration", e);
                    }
                }
            } else if (type === 'audio') {
                url = URL.createObjectURL(file);
                try {
                    duration = await getVideoDuration(url);
                } catch (e) { console.error(e); }
                generateWaveformData(url).then(data => {
                    setWaveformCache(prev => ({ ...prev, [mediaId]: data }));
                });
            } else {
                url = URL.createObjectURL(file);
            }

            newItems.push({
                id: mediaId,
                name: file.name,
                type,
                url,
                sourceUrl,
                proxyPreview,
                source: 'upload',
                duration
            });
            registerMediaFile(mediaId, file);
        }
        setMediaItems(prev => [...prev, ...newItems]);
    };

    const handleImportTimelineOtio = async (file: File, mode: OpenTimelineIOImportMode = 'replace') => {
        const imported = parseOpenTimelineIOToTimeline(await file.text());
        if (mode === 'replace' && timelineClips.length > 0) {
            const shouldReplace = await confirmAction(`Replace the current timeline with "${imported.projectName}" from ${file.name}? Media already in the bin will be reused by URL.`, { title: 'Replace the timeline', confirmLabel: 'Replace', danger: true });
            if (!shouldReplace) {
                return 'OTIO import cancelled.';
            }
        }

        const applied = applyOpenTimelineIOImportToProject({
            mode,
            currentMediaItems: mediaItems,
            currentTimelineTracks: timelineTracks,
            currentTimelineClips: timelineClips,
            imported,
        });

        setMediaItems(applied.mediaItems);
        setTimelineTracks(applied.timelineTracks.length > 0 ? applied.timelineTracks : INITIAL_TRACKS);
        setTimelineClips(applied.timelineClips);
        setSelectedClipId(null);
        setActiveTrackId(applied.activeTrackId || INITIAL_TRACKS[0]?.id || null);
        setPlayheadPosition(0);
        setIsPlaying(false);
        setActiveWorkspace('EDIT');

        const warningText = applied.warnings.length > 0 ? ` ${applied.warnings.length} warning(s).` : '';
        return `${applied.summary}${warningText}`;
    };

    // Several sounds can be placed in one go (separated stems): each must see where the ones before it went.
    const placingRef = useRef({ clips: timelineClips, tracks: timelineTracks });
    placingRef.current = { clips: timelineClips, tracks: timelineTracks };
    const appendMediaToTimeline = (media: MediaItem, placement?: { trackId?: string; startTime?: number; sourceIn?: number; sourceOut?: number }) => {
        if (isSvgPicture(media)) {
            notify('An SVG picture cannot be added to the Timeline. Download it and convert it to a PNG, JPEG or WebP first.');
            return;
        }
        const atPlayhead = media.type === 'audio' && !placement?.trackId && typeof placement?.startTime === 'number';
        let track = resolveTimelineTrackForMedia(media, placement?.trackId);
        if (!track && !atPlayhead) {
            if (!placement?.trackId) {
                const trackType = getTrackTypeForMedia(media);
                notify(`No unlocked ${trackType} track available.`);
            }
            return;
        }

        const mediaDuration = Math.max(MIN_TIMELINE_CLIP_DURATION, media.duration || 5);
        const sourceIn = Number.isFinite(placement?.sourceIn) ? Math.max(0, Number(placement?.sourceIn)) : 0;
        const requestedSourceOut = Number.isFinite(placement?.sourceOut) ? Number(placement?.sourceOut) : mediaDuration;
        const sourceOut = Math.max(sourceIn + MIN_TIMELINE_CLIP_DURATION, Math.min(mediaDuration, requestedSourceOut));
        const sourceDuration = Math.max(MIN_TIMELINE_CLIP_DURATION, sourceOut - sourceIn);
        const clipId = `clip-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

        if (atPlayhead) {
            const start = Math.max(0, placement!.startTime!);
            const placing = placingRef.current;
            track = freeAudioTrack(placing.clips, placing.tracks, track?.id ?? null, start, start + sourceDuration);
            if (!track) {
                const added = createTimelineTrack('audio', placing.tracks);
                track = added;
                setTimelineTracks((prev) => [...prev, added]);
                placing.tracks = [...placing.tracks, added];
            }
            placing.clips = [...placing.clips, { id: clipId, mediaId: media.id, trackId: track.id, start, end: start + sourceDuration } as TimelineClip];
        }
        if (!track) return;
        const trackId = track.id;

        setActiveTrackId(trackId);
        // Worked out from the latest list, so several items added in one go (separated stems) all stay.
        setTimelineClips((clips) => {
            const lastClipEnd = clips
                .filter(c => c.trackId === trackId)
                .reduce((max, c) => Math.max(max, c.end), 0);
            const start = typeof placement?.startTime === 'number'
                ? Math.max(0, placement.startTime)
                : lastClipEnd;
            return [...clips, normalizeClipTiming({
                id: clipId,
                mediaId: media.id,
                trackId,
                start,
                end: start + sourceDuration,
                duration: sourceDuration,
                speed: 1,
                sourceIn,
                sourceOut,
                effect: null,
            })];
        });
    };

    const createTransparentTitleMedia = (name: string, duration: number): MediaItem => {
        const canvas = document.createElement('canvas');
        canvas.width = 1920;
        canvas.height = 1080;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
            throw new Error('Could not initialize title canvas.');
        }
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        return {
            id: `text-overlay-${Date.now()}`,
            name,
            type: 'image',
            url: canvas.toDataURL('image/png'),
            source: 'generated',
            duration,
            generatedBy: 'Edit Title Tool',
        };
    };

    const ensureTitleOverlayTrack = (rangeStart: number, rangeEnd: number) => {
        const overlapsRange = (trackId: string) =>
            timelineClips.some((clip) => clip.trackId === trackId && clip.end > rangeStart + 0.001 && clip.start < rangeEnd - 0.001);

        const videoTracks = timelineTracks.filter((track) => track.type === 'video');
        const reusableTitleTrack = [...videoTracks].reverse().find((track) => {
            if (track.isLocked) return false;
            const trackClips = timelineClips.filter((clip) => clip.trackId === track.id);
            const titleOnly = trackClips.every((clip) => Boolean(clip.textConfig));
            return titleOnly && !overlapsRange(track.id);
        });
        if (reusableTitleTrack) return reusableTitleTrack;

        const emptyTrack = [...videoTracks].reverse().find((track) => !track.isLocked && timelineClips.every((clip) => clip.trackId !== track.id));
        if (emptyTrack) return emptyTrack;

        const newTrack = createTimelineTrack('video', timelineTracks);
        setTimelineTracks((prev) => [...prev, newTrack]);
        return newTrack;
    };

    const buildTextOverlayClip = (
        mediaId: string,
        trackId: string,
        start: number,
        options: StandaloneTextClipOptions = {},
    ) => {
        const clipDuration = Math.max(MIN_TIMELINE_CLIP_DURATION, options.duration || 5);
        return normalizeClipTiming({
            id: `clip-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
            mediaId,
            trackId,
            start,
            end: start + clipDuration,
            duration: clipDuration,
            speed: 1,
            sourceIn: 0,
            sourceOut: clipDuration,
            effect: null,
            textConfig: {
                content: options.content?.trim() || 'Text Overlay',
                font: options.font || 'Arial',
                size: options.size || 72,
                color: options.color || '#FFFFFF',
                position: options.position || 'center',
                autoContrast: options.autoContrast,
                motionPreset: options.motionPreset,
                background: options.background,
            },
            transform: options.transform,
            keyframes: options.keyframes,
        });
    };

    const createStandaloneTextClip = (options: StandaloneTextClipOptions = {}) => {
        const clipStart = Math.max(0, options.startTime ?? playheadPosition ?? 0);
        const clipDuration = Math.max(MIN_TIMELINE_CLIP_DURATION, options.duration || 5);
        const track = options.trackId
            ? resolveTimelineTrackForMedia({ id: 'title-probe', name: 'Title Probe', type: 'image', url: '', source: 'generated', duration: clipDuration } as MediaItem, options.trackId)
            : ensureTitleOverlayTrack(clipStart, clipStart + clipDuration);
        if (!track) {
            notify('No unlocked video track available.');
            return;
        }

        const textMedia = createTransparentTitleMedia(
            options.content?.trim() ? `${options.content.trim().slice(0, 24)} Title` : 'Text Overlay Clip',
            clipDuration,
        );
        const newClip = buildTextOverlayClip(textMedia.id, track.id, clipStart, options);

        setMediaItems((prev) => [...prev, textMedia]);
        setActiveTrackId(track.id);
        setSelectedClipId(newClip.id);
        setTimelineClips([...timelineClips, newClip]);
    };

    const formatSubtitleText = (value: string) => {
        const cleanValue = value
            .replace(/\s+/g, ' ')
            .replace(/\s+([,.!?;:])/g, '$1')
            .trim();
        if (!cleanValue) return '';
        if (cleanValue.length <= 42) return cleanValue;

        const tokens = cleanValue.split(' ').filter(Boolean);
        if (tokens.length <= 4) return cleanValue;

        let bestSplit = Math.ceil(tokens.length / 2);
        let bestScore = Number.POSITIVE_INFINITY;
        for (let index = 2; index <= tokens.length - 2; index += 1) {
            const left = tokens.slice(0, index).join(' ');
            const right = tokens.slice(index).join(' ');
            const imbalance = Math.abs(left.length - right.length);
            const overflowPenalty = Math.max(0, left.length - 42) + Math.max(0, right.length - 42);
            const punctuationBonus = /[,.!?;:]$/.test(tokens[index - 1]) ? -6 : 0;
            const score = imbalance + overflowPenalty * 3 + punctuationBonus;
            if (score < bestScore) {
                bestScore = score;
                bestSplit = index;
            }
        }

        return `${tokens.slice(0, bestSplit).join(' ')}\n${tokens.slice(bestSplit).join(' ')}`.trim();
    };

    const createSyntheticWordTimings = (transcript: string, duration: number): SubtitleWordTiming[] => {
        const words = transcript
            .replace(/\s+/g, ' ')
            .trim()
            .split(' ')
            .filter(Boolean);
        if (words.length === 0) return [];

        const unit = Math.max(MIN_TIMELINE_CLIP_DURATION / 2, duration / words.length);
        return words.map((word, index) => ({
            text: word,
            start: Math.min(duration, index * unit),
            end: Math.min(duration, (index + 1) * unit),
        }));
    };

    const splitWordsIntoSubtitleSegments = (words: SubtitleWordTiming[], duration: number) => {
        const cleanWords = words
            .map((word) => ({
                text: String(word.text || '').trim(),
                start: clampNumber(word.start, 0, duration),
                end: clampNumber(word.end, 0, duration),
            }))
            .filter((word) => word.text)
            .map((word) => ({
                ...word,
                end: Math.max(word.start + MIN_TIMELINE_CLIP_DURATION, word.end),
            }))
            .sort((a, b) => a.start - b.start);

        if (cleanWords.length === 0) return [] as Array<{ text: string; words: SubtitleWordTiming[]; startOffset: number; endOffset: number }>;

        const rawSegments: SubtitleWordTiming[][] = [];
        let current: SubtitleWordTiming[] = [];

        cleanWords.forEach((word, index) => {
            const nextWord = cleanWords[index + 1];
            const candidate = [...current, word];
            const candidateText = candidate.map((entry) => entry.text).join(' ');
            const candidateDuration = candidate[candidate.length - 1].end - candidate[0].start;

            if (
                current.length > 0 &&
                (candidateText.length > 58 || candidateDuration > 4.8 || candidate.length > 11)
            ) {
                rawSegments.push(current);
                current = [word];
            } else {
                current = candidate;
            }

            const punctuationStop = /[.!?]$/.test(word.text) && current.length >= 4;
            const clauseStop = /[,;:]$/.test(word.text) && current.length >= 6;
            const hasPause = Boolean(nextWord && nextWord.start - word.end > 0.28 && current.length >= 3);
            if (punctuationStop || clauseStop || hasPause) {
                rawSegments.push(current);
                current = [];
            }
        });

        if (current.length > 0) {
            rawSegments.push(current);
        }

        const mergedSegments: SubtitleWordTiming[][] = [];
        rawSegments.forEach((segment) => {
            const segmentDuration = segment[segment.length - 1].end - segment[0].start;
            if (mergedSegments.length > 0 && (segment.length < 3 || segmentDuration < 0.7)) {
                mergedSegments[mergedSegments.length - 1] = [...mergedSegments[mergedSegments.length - 1], ...segment];
                return;
            }
            mergedSegments.push(segment);
        });

        return mergedSegments.map((segment) => ({
            text: formatSubtitleText(segment.map((entry) => entry.text).join(' ')),
            words: segment,
            startOffset: segment[0].start,
            endOffset: segment[segment.length - 1].end,
        }));
    };

    const buildSubtitleClipFromWords = (
        mediaId: string,
        trackId: string,
        groupBaseStart: number,
        sourceClipId: string,
        groupId: string,
        segmentIndex: number,
        words: SubtitleWordTiming[],
        existingClip?: TimelineClip,
        transcriptMetadata?: { provider: string; modelId: string; languageCode?: string },
    ) => {
        const normalizedWords = words
            .map((word) => ({
                text: String(word.text || '').trim(),
                start: Math.max(0, word.start),
                end: Math.max(0, word.end),
                ...(word.speakerId ? { speakerId: word.speakerId } : {}),
            }))
            .filter((word) => word.text)
            .sort((a, b) => a.start - b.start);
        const textConfig = existingClip?.textConfig;
        const startOffset = normalizedWords[0]?.start ?? 0;
        const endOffset = Math.max(startOffset + MIN_TIMELINE_CLIP_DURATION, normalizedWords[normalizedWords.length - 1]?.end ?? (startOffset + 2));
        const duration = Math.max(MIN_TIMELINE_CLIP_DURATION, endOffset - startOffset);
        const start = groupBaseStart + startOffset;
        const content = formatSubtitleText(existingClip?.textConfig?.content || normalizedWords.map((word) => word.text).join(' '));

        return normalizeClipTiming({
            id: existingClip?.id || `clip-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
            mediaId,
            trackId,
            start,
            end: start + duration,
            duration,
            speed: 1,
            sourceIn: 0,
            sourceOut: duration,
            effect: null,
            textConfig: {
                content,
                font: textConfig?.font || 'Arial',
                size: textConfig?.size || 40,
                color: textConfig?.color || '#F8FAFC',
                position: textConfig?.position || 'bottom-center',
                autoContrast: textConfig?.autoContrast ?? true,
                motionPreset: textConfig?.motionPreset ?? null,
                background: textConfig?.background || DEFAULT_SUBTITLE_BACKGROUND,
            },
            subtitleSegment: {
                groupId,
                sourceClipId,
                segmentIndex,
                startOffset,
                endOffset,
                words: normalizedWords,
                transcriptionProvider: transcriptMetadata?.provider || existingClip?.subtitleSegment?.transcriptionProvider,
                transcriptionModelId: transcriptMetadata?.modelId || existingClip?.subtitleSegment?.transcriptionModelId,
                languageCode: transcriptMetadata?.languageCode || existingClip?.subtitleSegment?.languageCode,
            },
            transform: existingClip?.transform,
            keyframes: existingClip?.keyframes,
        });
    };

    const reindexSubtitleGroup = (clips: TimelineClip[], groupId: string) => {
        const orderedGroup = clips
            .filter((entry) => entry.subtitleSegment?.groupId === groupId)
            .sort((a, b) => a.start - b.start);
        const indexById = new Map(orderedGroup.map((entry, index) => [entry.id, index]));
        return clips.map((entry) => (
            entry.subtitleSegment?.groupId === groupId
                ? {
                    ...entry,
                    subtitleSegment: {
                        ...entry.subtitleSegment,
                        segmentIndex: indexById.get(entry.id) ?? entry.subtitleSegment.segmentIndex,
                    },
                }
                : entry
        ));
    };

    const generateSubtitleClipsFromClip = useCallback(async (clipId: string) => {
        const clip = timelineClips.find((entry) => entry.id === clipId);
        if (!clip) throw new Error('Select a timeline clip first.');
        const media = mediaItems.find((entry) => entry.id === clip.mediaId);
        if (!media || (media.type !== 'video' && media.type !== 'audio')) {
            throw new Error('Subtitle generation needs a video or audio clip.');
        }

        const transcribedFor = projectSerial();
        const audio = await getBase64FromUrl(media.url);
        const timedTranscript = await transcribeAudioWithSelectedProvider({ ...audio, durationSeconds: media.duration });
        const mediaDuration = Math.max(MIN_TIMELINE_CLIP_DURATION, media.duration || clip.sourceOut || clip.duration || 5);
        const sourceIn = Math.max(0, clip.sourceIn ?? 0);
        const sourceOut = Math.max(sourceIn + MIN_TIMELINE_CLIP_DURATION, Math.min(mediaDuration, clip.sourceOut ?? mediaDuration));
        const clipTimelineDuration = Math.max(MIN_TIMELINE_CLIP_DURATION, clip.end - clip.start);
        const playbackSpeed = Math.max(0.05, clip.speed || 1);

        let scopedWords = timedTranscript.words
            .filter((word) => word.end > sourceIn && word.start < sourceOut)
            .map((word) => ({
                text: word.text,
                start: clampNumber((Math.max(word.start, sourceIn) - sourceIn) / playbackSpeed, 0, clipTimelineDuration),
                end: clampNumber((Math.min(word.end, sourceOut) - sourceIn) / playbackSpeed, 0, clipTimelineDuration),
                ...(word.speakerId ? { speakerId: word.speakerId } : {}),
            }))
            .filter((word) => word.end > word.start);

        const scopedTranscript = scopedWords.length > 0
            ? scopedWords.map((word) => word.text).join(' ')
            : timedTranscript.transcript
                .replace(/\s+/g, ' ')
                .trim();

        if (scopedWords.length === 0) {
            scopedWords = createSyntheticWordTimings(scopedTranscript, clipTimelineDuration);
        }

        const segments = splitWordsIntoSubtitleSegments(scopedWords, clipTimelineDuration);
        if (segments.length === 0) {
            throw new Error('Transcript came back empty.');
        }

        const track = ensureTitleOverlayTrack(clip.start, clip.end);
        const sharedMedia = createTransparentTitleMedia(`${media.name.slice(0, 24)} Subtitles`, clip.end - clip.start);
        const groupId = `subtitle-group-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`;
        const subtitleClips = segments.map((segment, index) => buildSubtitleClipFromWords(
            sharedMedia.id,
            track.id,
            clip.start,
            clip.id,
            groupId,
            index,
            segment.words,
            {
                ...clip,
                mediaId: sharedMedia.id,
                trackId: track.id,
                textConfig: {
                    content: segment.text,
                    font: 'Arial',
                    size: 40,
                    color: '#F8FAFC',
                    position: 'bottom-center',
                    autoContrast: true,
                    motionPreset: null,
                    background: DEFAULT_SUBTITLE_BACKGROUND,
                },
            },
            { provider: timedTranscript.provider, modelId: timedTranscript.modelId, languageCode: timedTranscript.languageCode },
        ));

        setMediaItems((prev) => [...prev, sharedMedia]);
        // Edits made while the words were being written stay (audit F-0172).
        if (projectSerial() !== transcribedFor) return;
        setTimelineClips((previous) => [...previous, ...subtitleClips]);
        setActiveTrackId(track.id);
        setSelectedClipId(subtitleClips[0]?.id || null);
        setPlayheadPosition(clip.start);

        return {
            count: subtitleClips.length,
            transcript: scopedTranscript,
        };
    }, [mediaItems, timelineClips]);

    const applyTitleMotionPresetToClip = useCallback((clipId: string, preset: TitleMotionPreset) => {
        const clip = timelineClips.find((entry) => entry.id === clipId);
        if (!clip?.textConfig) return;

        const baseTransform = clip.transform || { scale: 1, opacity: 1, position: { x: 50, y: 50 } };
        const preservedKeyframes = (clip.keyframes || []).filter((frame) => !['scale', 'x', 'y', 'opacity', 'textBlur'].includes(frame.property));
        const position = clip.textConfig.position;
        const horizontalIn = position.includes('right') ? 55 : position.includes('left') ? 45 : 50;
        const verticalIn = position.includes('bottom') ? 53 : position.includes('top') ? 47 : 51.5;
        let presetKeyframes: Keyframe[] = [];
        let nextTransform = { ...baseTransform, scale: 1, opacity: 1, position: { x: 50, y: 50 } };

        if (preset === 'slide-in') {
            presetKeyframes = [
                { id: `kf-${Date.now()}-slide-x-0`, time: 0, property: 'x', value: horizontalIn, easing: 'ease-out' },
                { id: `kf-${Date.now()}-slide-x-1`, time: 0.34, property: 'x', value: 50, easing: 'ease-in-out' },
                { id: `kf-${Date.now()}-slide-y-0`, time: 0, property: 'y', value: verticalIn, easing: 'ease-out' },
                { id: `kf-${Date.now()}-slide-y-1`, time: 0.34, property: 'y', value: 50, easing: 'ease-in-out' },
                { id: `kf-${Date.now()}-slide-o-0`, time: 0, property: 'opacity', value: 0, easing: 'ease-out' },
                { id: `kf-${Date.now()}-slide-o-1`, time: 0.22, property: 'opacity', value: 1, easing: 'ease-out' },
            ];
        } else if (preset === 'soft-fade') {
            presetKeyframes = [
                { id: `kf-${Date.now()}-fade-o-0`, time: 0, property: 'opacity', value: 0, easing: 'ease-in' },
                { id: `kf-${Date.now()}-fade-o-1`, time: 0.42, property: 'opacity', value: 1, easing: 'ease-out' },
                { id: `kf-${Date.now()}-fade-y-0`, time: 0, property: 'y', value: 51.5, easing: 'ease-out' },
                { id: `kf-${Date.now()}-fade-y-1`, time: 0.42, property: 'y', value: 50, easing: 'ease-in-out' },
            ];
        } else if (preset === 'blur-settle') {
            presetKeyframes = [
                { id: `kf-${Date.now()}-blur-o-0`, time: 0, property: 'opacity', value: 0.25, easing: 'ease-out' },
                { id: `kf-${Date.now()}-blur-o-1`, time: 0.36, property: 'opacity', value: 1, easing: 'ease-out' },
                { id: `kf-${Date.now()}-blur-s-0`, time: 0, property: 'scale', value: 0.985, easing: 'ease-out' },
                { id: `kf-${Date.now()}-blur-s-1`, time: 0.36, property: 'scale', value: 1, easing: 'ease-in-out' },
                { id: `kf-${Date.now()}-blur-b-0`, time: 0, property: 'textBlur', value: 18, easing: 'ease-out' },
                { id: `kf-${Date.now()}-blur-b-1`, time: 0.36, property: 'textBlur', value: 0, easing: 'ease-in-out' },
            ];
        }

        setTimelineClips(timelineClips.map((entry) => entry.id === clip.id ? {
            ...clip,
            transform: nextTransform,
            keyframes: preset === 'clear' ? preservedKeyframes : [...preservedKeyframes, ...presetKeyframes],
            textConfig: {
                ...clip.textConfig,
                motionPreset: preset === 'clear' ? null : preset,
            },
        } : entry));
    }, [timelineClips]);

    const toggleTitleAutoContrast = useCallback((clipId: string, enabled: boolean) => {
        const clip = timelineClips.find((entry) => entry.id === clipId);
        if (!clip?.textConfig) return;
        setTimelineClips(timelineClips.map((entry) => entry.id === clip.id ? {
            ...clip,
            textConfig: {
                ...clip.textConfig,
                autoContrast: enabled,
            },
        } : entry));
    }, [timelineClips]);

    const updateSubtitleClipContent = useCallback((clipId: string, content: string) => {
        const clip = timelineClips.find((entry) => entry.id === clipId);
        if (!clip?.textConfig) return;
        setTimelineClips(timelineClips.map((entry) => entry.id === clip.id ? {
            ...clip,
            textConfig: {
                ...clip.textConfig,
                content: formatSubtitleText(content),
            },
        } : entry));
    }, [timelineClips]);

    const splitSubtitleClip = useCallback((clipId: string) => {
        const clip = timelineClips.find((entry) => entry.id === clipId);
        const segment = clip?.subtitleSegment;
        if (!clip || !segment || segment.words.length < 2) return;

        let splitIndex = Math.max(1, Math.floor(segment.words.length / 2));
        for (let index = splitIndex; index < segment.words.length - 1; index += 1) {
            if (/[,.!?;:]$/.test(segment.words[index].text)) {
                splitIndex = index + 1;
                break;
            }
        }

        const leftWords = segment.words.slice(0, splitIndex);
        const rightWords = segment.words.slice(splitIndex);
        if (leftWords.length === 0 || rightWords.length === 0) return;

        const groupBaseStart = clip.start - segment.startOffset;
        const leftClip = buildSubtitleClipFromWords(
            clip.mediaId,
            clip.trackId,
            groupBaseStart,
            segment.sourceClipId,
            segment.groupId,
            segment.segmentIndex,
            leftWords,
            {
                ...clip,
                textConfig: {
                    ...clip.textConfig!,
                    content: formatSubtitleText(leftWords.map((word) => word.text).join(' ')),
                },
            },
        );
        const rightClip = buildSubtitleClipFromWords(
            clip.mediaId,
            clip.trackId,
            groupBaseStart,
            segment.sourceClipId,
            segment.groupId,
            segment.segmentIndex + 1,
            rightWords,
            {
                ...clip,
                id: `clip-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
                textConfig: {
                    ...clip.textConfig!,
                    content: formatSubtitleText(rightWords.map((word) => word.text).join(' ')),
                },
            },
        );

        const nextClips = reindexSubtitleGroup(
            timelineClips
                .filter((entry) => entry.id !== clipId)
                .concat(leftClip, rightClip),
            segment.groupId,
        );
        setTimelineClips(nextClips);
        setSelectedClipId(leftClip.id);
    }, [timelineClips]);

    const mergeSubtitleClip = useCallback((clipId: string, direction: 'previous' | 'next') => {
        const clip = timelineClips.find((entry) => entry.id === clipId);
        const segment = clip?.subtitleSegment;
        if (!clip || !segment) return;

        const groupClips = timelineClips
            .filter((entry) => entry.subtitleSegment?.groupId === segment.groupId)
            .sort((a, b) => a.start - b.start);
        const currentIndex = groupClips.findIndex((entry) => entry.id === clipId);
        const neighbor = direction === 'previous' ? groupClips[currentIndex - 1] : groupClips[currentIndex + 1];
        if (!neighbor?.subtitleSegment) return;

        const first = direction === 'previous' ? neighbor : clip;
        const second = direction === 'previous' ? clip : neighbor;
        const groupBaseStart = first.start - (first.subtitleSegment?.startOffset || 0);
        const mergedWords = [...(first.subtitleSegment?.words || []), ...(second.subtitleSegment?.words || [])]
            .sort((a, b) => a.start - b.start);

        const mergedClip = buildSubtitleClipFromWords(
            first.mediaId,
            first.trackId,
            groupBaseStart,
            first.subtitleSegment?.sourceClipId || segment.sourceClipId,
            segment.groupId,
            first.subtitleSegment?.segmentIndex || 0,
            mergedWords,
            {
                ...first,
                textConfig: {
                    ...first.textConfig!,
                    content: formatSubtitleText(
                        [first.textConfig?.content, second.textConfig?.content]
                            .filter(Boolean)
                            .join(' ')
                            .replace(/\n/g, ' '),
                    ),
                },
            },
        );

        const nextClips = reindexSubtitleGroup(
            timelineClips
                .filter((entry) => entry.id !== first.id && entry.id !== second.id)
                .concat(mergedClip),
            segment.groupId,
        );
        setTimelineClips(nextClips);
        setSelectedClipId(mergedClip.id);
    }, [timelineClips]);

    const handleAddToTimeline = (mediaId: string) => {
        const media = mediaItems.find(m => m.id === mediaId);
        if (!media) return;
        appendMediaToTimeline(media);
    };

    const handleExportDesignCanvas = async (dataUrl: string, name: string, sendToTimeline = false) => {
        let item: MediaItem = {
            id: `design-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
            name,
            type: 'image',
            url: dataUrl,
            source: 'generated',
            generatedBy: 'AI Design Canvas',
            duration: 5,
        };
        const canCollect = Boolean(projectPath && window.electron?.project);
        if (canCollect && projectPath) {
            // Without this, the export only lives in React state as a data: URL and is
            // lost (with no file ever having existed) the moment the app restarts.
            const collected = await collectMediaIntoProject({
                folderPath: projectPath,
                item: { id: item.id, name: item.name, type: item.type, url: item.url, source: item.source, generatedBy: item.generatedBy, duration: item.duration },
            });
            item = { ...item, url: collected.url };
        }
        setMediaItems(prev => [...prev, item]);
        if (sendToTimeline) {
            appendMediaToTimeline(item);
        }
    };

    const handleImportLibraryAsset = async (asset: LibraryAsset, options: LibraryImportOptions = {}) => {
        if (!asset.url) {
            notify('This library asset has no source URL.');
            return;
        }

        const mappedType = getLibraryAssetMediaType(asset);
        const shouldCollect = options.collectToProject ?? Boolean(projectPath && window.electron?.project);
        const canCollect = Boolean(shouldCollect && projectPath && window.electron?.project);

        if (shouldCollect && !canCollect) {
            notify('Save the project locally in the desktop app first to collect footage into the project folder. Importing by reference instead.');
        }

        let importedItem = mediaItems.find((item) =>
            item.type === mappedType && (
                item.originUrl === asset.url ||
                item.url === asset.url
            ),
        );

        if (canCollect && projectPath) {
            const needsCollection = !importedItem || importedItem.url === asset.url;
            if (needsCollection) {
                try {
                    if (mappedType === 'video') notify(`Copying ${asset.name || 'the video'} into the project…`, { tone: 'info', key: 'collect-media' });
                    const collected = await collectMediaIntoProject({
                        folderPath: projectPath,
                        item: {
                            id: importedItem?.id || `library-collect-${Date.now()}`,
                            name: asset.name || `${asset.projectName} Asset`,
                            type: mappedType,
                            url: asset.url,
                            source: asset.source === 'upload' ? 'upload' : 'generated',
                            generatedBy: asset.generatedBy || `${asset.projectName} Library`,
                            prompt: asset.prompt,
                            duration: mappedType === 'video' || mappedType === 'audio'
                                ? Math.max(MIN_TIMELINE_CLIP_DURATION, asset.duration || 5)
                                : undefined,
                        },
                    });

                    if (importedItem) {
                        importedItem = {
                            ...importedItem,
                            url: collected.url,
                            generatedBy: importedItem.generatedBy || asset.generatedBy || `${asset.projectName} Library`,
                            prompt: importedItem.prompt || asset.prompt,
                            duration: importedItem.duration || (mappedType === 'video' || mappedType === 'audio'
                                ? Math.max(MIN_TIMELINE_CLIP_DURATION, asset.duration || 5)
                                : undefined),
                            originUrl: asset.url,
                            originProjectPath: asset.projectPath || null,
                        };
                        setMediaItems(prev => prev.map((item) => item.id === importedItem!.id ? importedItem! : item));
                    } else {
                        importedItem = buildMediaItemFromLibraryAsset(asset, collected.url);
                        setMediaItems(prev => [...prev, importedItem!]);
                    }
                } catch (error) {
                    notify(error instanceof Error ? `Could not collect asset into project: ${error.message}` : 'Could not collect asset into project.');
                    if (!importedItem) return;
                }
            }
        }

        if (!importedItem) {
            importedItem = buildMediaItemFromLibraryAsset(asset, asset.url);
            setMediaItems(prev => [...prev, importedItem!]);
        }

        if (importedItem.type === 'video' && !importedItem.sourceUrl) {
            try {
                const prepared = await prepareLocalVideoUrlForEditing(importedItem.url, importedItem.name);
                if (prepared && prepared.previewUrl !== importedItem.url) {
                    importedItem = {
                        ...importedItem,
                        url: prepared.previewUrl,
                        sourceUrl: prepared.sourceUrl,
                        proxyPreview: prepared.proxyPreview || undefined,
                        // The true length, so the clip is not cut to the 5 second stand-in (audit F-0035).
                        duration: prepared.durationSeconds || importedItem.duration,
                        originUrl: importedItem.originUrl || asset.url,
                    };
                    setMediaItems(prev => prev.map((item) => item.id === importedItem!.id ? importedItem! : item));
                }
            } catch (error) {
                console.error('Failed to create proxy for path-imported video', error);
            }
        }

        const wantsThreePointEdit = options.timelineIn !== undefined || options.timelineOut !== undefined || options.mode !== undefined;

        if (wantsThreePointEdit) {
            const editResult = performThreePointEditWithMedia(importedItem, {
                sourceIn: options.sourceIn,
                sourceOut: options.sourceOut,
                timelineIn: options.timelineIn,
                timelineOut: options.timelineOut,
                mode: options.mode,
                trackId: options.trackId,
            });
            if (!editResult.ok) {
                notify(editResult.message);
            }
            return;
        }

        if (options.addToTimeline) {
            appendMediaToTimeline(importedItem, {
                trackId: options.trackId,
                startTime: options.startTime,
                sourceIn: options.sourceIn,
                sourceOut: options.sourceOut,
            });
        }
    };

    const handleAnimateImage = useCallback((item: MediaItem) => {
        setVideoGenSeed(item);
        setActiveWorkspace('VIDEO_GEN');
    }, []);

    const handleDropMedia = (mediaId: string, trackId: string, time: number) => {
        const media = mediaItems.find(m => m.id === mediaId);
        const track = timelineTracks.find(t => t.id === trackId);

        if (!media || !track || track.isLocked) return;
        if (media.type === 'audio' && track.type !== 'audio') return;
        if (media.type !== 'audio' && track.type === 'audio') return;
        if (isSvgPicture(media)) {
            notify('An SVG picture cannot be added to the Timeline. Download it and convert it to a PNG, JPEG or WebP first.');
            return;
        }

        const sourceDuration = Math.max(MIN_TIMELINE_CLIP_DURATION, media.duration || 5);
        const newClip = normalizeClipTiming({
            id: `clip-${Date.now()}`,
            mediaId: media.id,
            trackId: track.id,
            start: time,
            end: time + sourceDuration,
            duration: sourceDuration,
            speed: 1,
            sourceIn: 0,
            sourceOut: sourceDuration,
            effect: null,
        });
        setActiveTrackId(track.id);
        setTimelineClips([...timelineClips, newClip]);
    };

    const handleDropLibraryAsset = async (asset: LibraryAsset, trackId: string, time: number) => {
        await handleImportLibraryAsset(asset, {
            addToTimeline: true,
            collectToProject: true,
            trackId,
            startTime: time,
            sourceIn: asset.trimInSeconds,
            sourceOut: asset.trimOutSeconds,
        });
    };

    /** A card (with outfits, voice and locks) or a media file of another project, copied into the open one. */
    const addLibraryAssetToProject = async (asset: LibraryAsset & { card?: ReferenceItem }) => {
        if (!asset.card) {
            await handleImportLibraryAsset(asset, { collectToProject: Boolean(projectPath && window.electron?.project) });
            notify(`${asset.name || 'The file'} is in this project now.`, { tone: 'success' });
            return;
        }
        const card = asset.card;
        if (nameTaken(references, card) && !(await confirmAction(`This project already has "${card.name}". Add the one from ${asset.projectName} as a second card?`, { title: 'Name already used', confirmLabel: 'Add a second card' }))) return;
        setReferences((previous) => [...previous, copyCardFor(previous, card, `ref-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`)]);
        notify(projectPath ? `${card.name} is in this project now. Its files are copied into the project folder with the next save.` : `${card.name} is in this project now. Save the project to copy its files into the project folder.`, { tone: 'success' });
    };

    const handleSmartFill = () => {
        const describeGapClip = (clip: TimelineClip | null, fallback: string) => {
            if (!clip) return fallback;
            const media = mediaItems.find((item) => item.id === clip.mediaId);
            if (!media) return fallback;
            return summarizeSmartFillText(media.prompt || media.name, fallback);
        };

        const videoTrackIds = timelineTracks
            .filter((track) => track.type === 'video')
            .map((track) => track.id);
        const unlockedVideoTracks = timelineTracks.filter((track) => track.type === 'video' && !track.isLocked);

        if (unlockedVideoTracks.length === 0) {
            notify('No unlocked video tracks found.');
            return;
        }

        const smartFillGaps: SmartFillGap[] = [];

        unlockedVideoTracks.forEach((track) => {
            const clips = timelineClips
                .filter((clip) => clip.trackId === track.id)
                .sort((a, b) => a.start - b.start);

            if (clips.length === 0) return;

            let cursor = 0;
            let prevClip: TimelineClip | null = null;
            const trackIndex = videoTrackIds.indexOf(track.id);
            const trackLabel = `V${trackIndex >= 0 ? trackIndex + 1 : 1}`;

            clips.forEach((clip) => {
                if (clip.start > cursor + SMART_FILL_MIN_GAP_SECONDS) {
                    const gapStart = cursor;
                    const gapEnd = clip.start;
                    smartFillGaps.push({
                        id: `${track.id}:${gapStart.toFixed(3)}:${gapEnd.toFixed(3)}`,
                        trackId: track.id,
                        trackLabel,
                        start: gapStart,
                        end: gapEnd,
                        duration: gapEnd - gapStart,
                        prevLabel: describeGapClip(prevClip, 'Fade in from black'),
                        nextLabel: describeGapClip(clip, 'Cut to black'),
                    });
                }
                cursor = Math.max(cursor, clip.end);
                prevClip = clip;
            });
        });

        if (smartFillGaps.length === 0) {
            notify(`No gaps longer than ${SMART_FILL_MIN_GAP_SECONDS.toFixed(1)}s found on unlocked video tracks.`);
            return;
        }

        smartFillGaps.sort((a, b) => {
            const trackA = timelineTracks.find((track) => track.id === a.trackId);
            const trackB = timelineTracks.find((track) => track.id === b.trackId);
            const priorityA = a.trackId === activeTrackId ? 0 : trackA?.isTargeted ? 1 : 2;
            const priorityB = b.trackId === activeTrackId ? 0 : trackB?.isTargeted ? 1 : 2;
            if (priorityA !== priorityB) return priorityA - priorityB;
            if (a.trackId !== b.trackId) {
                return videoTrackIds.indexOf(a.trackId) - videoTrackIds.indexOf(b.trackId);
            }
            return a.start - b.start;
        });

        const defaultGap = smartFillGaps[0];
        const defaultStyle: SmartFillStyle = 'bridge';
        const styleNotes = [
            storyBible.selectedStyle,
            storyBible.directorPersonaPrompt,
            storyBible.productionGuidelines,
        ]
            .filter(Boolean)
            .join(' ');

        setModalConfig({
            title: 'Gap Fill Assistant',
            description: smartFillGaps.length === 1
                ? `Found 1 fillable gap on ${defaultGap.trackLabel}. Choose a fill type or let the assistant auto-compose the prompt from story context.`
                : `Found ${smartFillGaps.length} fillable gaps across unlocked video tracks. Pick the gap, choose the fill type, then auto-compose or override the prompt.`,
            submitText: 'Generate Fill Shot',
            fields: [
                {
                    name: 'gapId',
                    label: 'Gap',
                    type: 'select',
                    options: smartFillGaps.map((gap) => ({ value: gap.id, label: buildSmartFillGapLabel(gap) })),
                    defaultValue: defaultGap.id,
                    required: true,
                },
                {
                    name: 'fillStyle',
                    label: 'Fill Type',
                    type: 'select',
                    options: SMART_FILL_STYLE_OPTIONS.map((option) => ({ value: option.value, label: option.label })),
                    defaultValue: defaultStyle,
                    required: true,
                },
                {
                    name: 'model',
                    label: 'Model',
                    type: 'select',
                    options: [
                        { value: GEMINI_MODEL.video, label: 'Gemini Omni Flash' },
                    ],
                    defaultValue: GEMINI_MODEL.video,
                    required: true,
                },
                {
                    name: 'aspectRatio',
                    label: 'Aspect Ratio',
                    type: 'select',
                    options: [
                        { value: '16:9', label: '16:9 Landscape' },
                        { value: '9:16', label: '9:16 Vertical' },
                    ],
                    defaultValue: '16:9',
                    required: true,
                },
                {
                    name: 'promptMode',
                    label: 'Prompt Mode',
                    type: 'select',
                    options: [
                        { value: 'auto', label: 'Auto-compose from gap context' },
                        { value: 'manual', label: 'Use custom override below' },
                    ],
                    defaultValue: 'auto',
                    required: true,
                },
                {
                    name: 'prompt',
                    label: 'Custom Prompt Override',
                    type: 'textarea',
                    defaultValue: buildSmartFillPrompt({
                        gap: defaultGap,
                        fillStyle: defaultStyle,
                        projectTitle: storyBible.title,
                        projectLogline: storyBible.logline,
                        styleNotes,
                    }),
                },
            ],
            pricing: {
                label: 'Generation Cost',
                compute: (values) => {
                    const selectedGap = smartFillGaps.find((gap) => gap.id === values.gapId) || defaultGap;
                    const selectedModel = values.model || GEMINI_MODEL.video;
                    return buildModalPricing({
                        provider: 'gemini',
                        kind: 'video',
                        model: selectedModel,
                        units: omniSeconds(Math.ceil(selectedGap.duration)),
                        detail: `Estimated from ${selectedGap.trackLabel} gap length (${selectedGap.duration.toFixed(1)}s).`,
                    });
                },
            },
        });

        setModalSubmitHandler(() => async (values: any) => {
            setModalConfig(null);
            try {
                const selectedGap = smartFillGaps.find((gap) => gap.id === values.gapId) || defaultGap;
                const fillStyle = SMART_FILL_STYLE_OPTIONS.some((option) => option.value === values.fillStyle)
                    ? values.fillStyle as SmartFillStyle
                    : defaultStyle;
                const model = values.model || GEMINI_MODEL.video;
                const aspectRatio = values.aspectRatio === '9:16' ? '9:16' : '16:9';
                const useManualPrompt = values.promptMode === 'manual' && typeof values.prompt === 'string' && values.prompt.trim().length > 0;
                const prompt = useManualPrompt
                    ? values.prompt.trim()
                    : buildSmartFillPrompt({
                        gap: selectedGap,
                        fillStyle,
                        projectTitle: storyBible.title,
                        projectLogline: storyBible.logline,
                        styleNotes,
                    });

                const newItem = await generateVideoWithVeo(prompt, (msg) => console.log(msg), aspectRatio, undefined, model, undefined, undefined, undefined, omniSeconds(Math.ceil(selectedGap.duration)));
                setMediaItems((prev) => [...prev, newItem]);

                const placedDuration = Math.max(
                    MIN_TIMELINE_CLIP_DURATION,
                    Math.min(selectedGap.duration, newItem.duration || selectedGap.duration),
                );
                const newClip = normalizeClipTiming({
                    id: `fill-${Date.now()}`,
                    mediaId: newItem.id,
                    trackId: selectedGap.trackId,
                    start: selectedGap.start,
                    end: selectedGap.start + placedDuration,
                    duration: placedDuration,
                    speed: 1,
                    sourceIn: 0,
                    sourceOut: placedDuration,
                    effect: null,
                });

                setActiveTrackId(selectedGap.trackId);
                setTimelineClips([...timelineClips, newClip]);
            } catch (e) {
                handleAIError(e);
            }
        });
    };

    const handleAutoDuck = () => {
        const videoTracks = timelineTracks.filter(t => t.type === 'video');
        const videoClips = timelineClips.filter(c => videoTracks.some(t => t.id === c.trackId));
        const audioClips = timelineClips.filter(c => !videoTracks.some(t => t.id === c.trackId));

        if (videoClips.length === 0) return;

        const newAudioClips = audioClips.map(ac => {
            const baseKeyframes = (ac.keyframes || []).filter(k => k.property !== 'volume');
            const volumeKeyframes: Keyframe[] = [];

            const overlapping = videoClips.filter(vc => vc.start < ac.end && vc.end > ac.start);

            if (overlapping.length === 0) return { ...ac, keyframes: baseKeyframes };

            overlapping.sort((a, b) => a.start - b.start);

            const FADE_DURATION = 1.0;
            const DUCK_VOLUME = 0.2;

            if (overlapping[0].start > ac.start + FADE_DURATION) {
                volumeKeyframes.push({ id: `kf-start-${ac.id}`, time: 0, value: 1, property: 'volume', easing: 'linear' });
            }

            overlapping.forEach((vc, index) => {
                const relStart = Math.max(0, vc.start - ac.start);
                const relEnd = Math.min(ac.duration, vc.end - ac.start);

                const fadeOutStart = Math.max(0, relStart - FADE_DURATION);
                volumeKeyframes.push({ id: `kf-out-start-${index}-${ac.id}`, time: fadeOutStart, value: 1, property: 'volume', easing: 'linear' });
                volumeKeyframes.push({ id: `kf-out-end-${index}-${ac.id}`, time: relStart, value: DUCK_VOLUME, property: 'volume', easing: 'linear' });

                const fadeInEnd = Math.min(ac.duration, relEnd + FADE_DURATION);
                volumeKeyframes.push({ id: `kf-in-start-${index}-${ac.id}`, time: relEnd, value: DUCK_VOLUME, property: 'volume', easing: 'linear' });
                volumeKeyframes.push({ id: `kf-in-end-${index}-${ac.id}`, time: fadeInEnd, value: 1, property: 'volume', easing: 'linear' });
            });

            return { ...ac, keyframes: [...baseKeyframes, ...volumeKeyframes] };
        });

        setTimelineClips([...videoClips, ...newAudioClips]);
    };

    const updateClip = (updatedClip: TimelineClip) => {
        const normalized = normalizeClipTiming(updatedClip);
        setTimelineClips(timelineClips.map(c => c.id === updatedClip.id ? normalized : c));
    };

    const updateBatchClips = (updatedClips: TimelineClip[]) => {
        setTimelineClips(updatedClips.map(normalizeClipTiming));
    };

    const deleteClipFromTimeline = useCallback((clipId: string, options?: { ripple?: boolean }) => {
        const targetClip = timelineClips.find(c => c.id === clipId);
        if (!targetClip) return;

        // Linked Selection treats a clip's audio/video partner (same media, same span, a
        // different track) as selected together, so a delete on one acts on both — plain
        // delete removes both, ripple delete removes both and closes both gaps. Without this,
        // deleting one half left the other sitting there alone, or in place while its own track
        // rippled around it, silently breaking sync.
        const linkedPartnerClips = isLinkedSelectionEnabled()
            ? linkedPartners(timelineClips, targetClip).filter((partner) => !timelineTracks.find(t => t.id === partner.trackId)?.isLocked)
            : [];
        const idsToRemove = new Set([clipId, ...linkedPartnerClips.map((partner) => partner.id)]);

        if (options?.ripple) {
            const rippleTrack = (clips: TimelineClip[], cutStart: number, cutEnd: number, trackId: string) => {
                const cutDuration = cutEnd - cutStart;
                return clips.map((clip) => {
                    if (clip.trackId !== trackId || clip.start < cutEnd) {
                        return clip;
                    }
                    const shiftedStart = Math.max(0, clip.start - cutDuration);
                    const shiftedEnd = Math.max(shiftedStart + 0.01, clip.end - cutDuration);
                    return normalizeClipTiming({
                        ...clip,
                        start: shiftedStart,
                        end: shiftedEnd,
                    });
                });
            };
            let nextClips = timelineClips;
            for (const partner of linkedPartnerClips) {
                nextClips = rippleTrack(nextClips, partner.start, partner.end, partner.trackId);
            }
            nextClips = rippleTrack(nextClips, targetClip.start, targetClip.end, targetClip.trackId);
            setTimelineClips(nextClips.filter(c => !idsToRemove.has(c.id)));
        } else {
            setTimelineClips(timelineClips.filter(c => !idsToRemove.has(c.id)));
        }

        if (selectedClipId === clipId) {
            setSelectedClipId(null);
        }
    }, [timelineClips, selectedClipId, timelineTracks]);

    const addTimelineClips = (clips: TimelineClip[]) => {
        if (clips.length === 0) return;
        setTimelineClips([...timelineClips, ...clips.map(normalizeClipTiming)]);
    };

    const addMediaItems = (items: MediaItem[]) => {
        if (items.length === 0) return;
        setMediaItems(prev => [...prev, ...items]);
    };

    const updateClipFilters = (clipId: string, filters: TimelineClip['filters']) => {
        setTimelineClips((previous) => previous.map(c => c.id === clipId ? { ...c, filters } : c));
    };

    const applyCssEffectToClip = (clipId: string, effect: EffectType) => {
        setTimelineClips(
            timelineClips.map((clip) => (
                clip.id !== clipId
                    ? clip
                    : (() => {
                        const activeEffects = getClipEffectLayers(clip);
                        const existing = activeEffects.findIndex((entry) => entry.effect === effect);
                        const nextEffects = existing >= 0
                            ? activeEffects.filter((_, index) => index !== existing)
                            : [...activeEffects, createEffectLayer(effect)];
                        return syncClipEffectsLegacyField(clip, nextEffects);
                    })()
            )),
        );
    };

    const applyEffectStackToClip = (clipId: string, stackId: string) => {
        const stack = EFFECT_STACK_PRESETS.find((entry) => entry.id === stackId);
        if (!stack) return;
        const stackEffects = Array.isArray(stack.effects) && stack.effects.length > 0
            ? stack.effects
            : [{ effect: stack.baseEffect, intensity: 100 }];
        setTimelineClips(
            timelineClips.map((clip) => {
                if (clip.id !== clipId) return clip;
                const activeEffects = getClipEffectLayers(clip);
                const nextEffects = [...activeEffects];
                stackEffects.forEach((entry) => {
                    const normalized = normalizeEffectLayer({
                        id: createEffectLayerId(entry.effect),
                        effect: entry.effect,
                        intensity: entry.intensity ?? 100,
                        enabled: entry.enabled !== false,
                    });
                    const existingIndex = nextEffects.findIndex((candidate) => candidate.effect === normalized.effect);
                    if (existingIndex >= 0) {
                        nextEffects[existingIndex] = {
                            ...nextEffects[existingIndex],
                            intensity: normalized.intensity,
                            enabled: normalized.enabled,
                        };
                    } else {
                        nextEffects.push(normalized);
                    }
                });
                const mergedFilters = stack.filterOverrides
                    ? { ...normalizeFilters(clip.filters), ...stack.filterOverrides }
                    : clip.filters;
                return {
                    ...syncClipEffectsLegacyField(clip, nextEffects),
                    filters: mergedFilters,
                };
            }),
        );
    };

    const updateClipTransition = (clipId: string, transition: { type: TransitionType; duration: number } | null) => {
        setTimelineClips(timelineClips.map(c => c.id === clipId ? { ...c, transitionOut: transition || undefined } : c));
    };

    const updateTextConfig = (clipId: string, textConfig: TimelineClip['textConfig']) => {
        setTimelineClips(timelineClips.map(c => c.id === clipId ? { ...c, textConfig } : c));
    };

    const updateClipTransform = (clipId: string, transform: TimelineClip['transform']) => {
        setTimelineClips(timelineClips.map(c => c.id === clipId ? { ...c, transform } : c));
    };

    const updateChromaKeyConfig = (clipId: string, chromaKey: TimelineClip['chromaKey']) => {
        setTimelineClips(timelineClips.map(c => c.id === clipId ? { ...c, chromaKey } : c));
    };

    const handleSplitClip = (clipId: string, splitAt: number) => {
        const clip = timelineClips.find(c => c.id === clipId);
        if (!clip) return;
        if (splitAt <= clip.start || splitAt >= clip.end) return;

        // Splits the linked audio/video partner at the same point too when Linked Selection is
        // on; otherwise the untouched half kept spanning the full original range, breaking the
        // link for any later drag or ripple-delete (linkedPartners can't match differing spans).
        let idCounter = 0;
        const makeRightId = () => `clip-${Date.now()}-${idCounter++}`;
        const lockedTrackIds = new Set(timelineTracks.filter(t => t.isLocked).map(t => t.id));
        const nextClips = splitLinkedClips(timelineClips, clipId, splitAt, makeRightId, { linked: isLinkedSelectionEnabled(), lockedTrackIds });
        setTimelineClips(nextClips.map(normalizeClipTiming));
    };

    const simulateEditPlan = useCallback((plan: EditPlan, selectedOperationIds?: string[]): EditPlanApplyResult & {
        preview: EditPlanPreview;
        nextClips: TimelineClip[];
        nextSelectedClipId: string | null;
    } => {
        const operationsToApply = new Set(
            Array.isArray(selectedOperationIds) && selectedOperationIds.length > 0
                ? selectedOperationIds
                : plan.operations.map((operation) => operation.id),
        );
        const validTextPositions = new Set<EditPlanTextPosition>([
            'center',
            'top-left',
            'top-center',
            'top-right',
            'bottom-left',
            'bottom-center',
            'bottom-right',
        ]);
        const appliedOperationIds: string[] = [];
        const rejected: EditPlanApplyResult['rejected'] = [];
        const operationPreviews: EditPlanPreview['operationPreviews'] = [];
        let nextClips = [...timelineClips];
        let nextSelectedClipId = selectedClipId;

        const getClipIndex = (clipId: string) => nextClips.findIndex((clip) => clip.id === clipId);
        const getTrackById = (trackId: string) => timelineTracks.find((track) => track.id === trackId) || null;
        const overlapsAnyClip = (candidate: TimelineClip, ignoreClipId: string) =>
            nextClips.some((clip) =>
                clip.id !== ignoreClipId &&
                clip.trackId === candidate.trackId &&
                candidate.start < clip.end - 0.001 &&
                candidate.end > clip.start + 0.001,
            );
        const buildOperationTitle = (
            operation: EditPlanOperation,
            before?: EditPlanClipSnapshot | null,
            after?: EditPlanClipSnapshot | null,
        ) => {
            const reference = after || before;
            const clipLabel = reference ? `${reference.trackLabel} ${reference.label}` : operation.clipId;
            switch (operation.type) {
                case 'trim_clip':
                    return `Trim ${clipLabel}`;
                case 'move_clip':
                    return `Move ${clipLabel}`;
                case 'delete_clip':
                    return `${operation.ripple ? 'Ripple delete' : 'Delete'} ${clipLabel}`;
                case 'set_transition':
                    return `Transition ${clipLabel}`;
                case 'set_text_overlay':
                    return `Text overlay ${clipLabel}`;
                default:
                    return clipLabel;
            }
        };
        const pushPreview = (
            operation: EditPlanOperation,
            status: 'ready' | 'rejected',
            message: string,
            before?: EditPlanClipSnapshot | null,
            after?: EditPlanClipSnapshot | null,
        ) => {
            operationPreviews.push({
                operationId: operation.id,
                status,
                title: buildOperationTitle(operation, before, after),
                message,
                before,
                after,
            });
        };
        const rejectOperation = (operation: EditPlanOperation, message: string, before?: EditPlanClipSnapshot | null, after?: EditPlanClipSnapshot | null) => {
            rejected.push({ operationId: operation.id, message });
            pushPreview(operation, 'rejected', message, before, after);
        };
        const acceptOperation = (operation: EditPlanOperation, before?: EditPlanClipSnapshot | null, after?: EditPlanClipSnapshot | null) => {
            appliedOperationIds.push(operation.id);
            pushPreview(operation, 'ready', operation.reason, before, after);
        };

        for (const operation of plan.operations) {
            if (!operationsToApply.has(operation.id)) continue;

            const clipIndex = getClipIndex(operation.clipId);
            if (clipIndex < 0) {
                rejectOperation(operation, `Clip ${operation.clipId} no longer exists.`);
                continue;
            }

            const clip = nextClips[clipIndex];
            const beforeSnapshot = createEditPlanClipSnapshot(clip);
            const currentTrack = getTrackById(clip.trackId);
            if (!currentTrack || currentTrack.isLocked) {
                rejectOperation(operation, `Track ${clip.trackId} is locked or unavailable.`, beforeSnapshot);
                continue;
            }

            if (operation.type === 'trim_clip') {
                const requestedStart = typeof operation.start === 'number' ? operation.start : clip.start;
                const requestedEnd = typeof operation.end === 'number' ? operation.end : clip.end;
                if (requestedStart < clip.start - 0.001 || requestedEnd > clip.end + 0.001) {
                    rejectOperation(operation, 'Phase 1 trim operations may only shorten clips.', beforeSnapshot);
                    continue;
                }
                if (requestedEnd - requestedStart < MIN_TIMELINE_CLIP_DURATION) {
                    rejectOperation(operation, 'Trim would create an invalid clip duration.', beforeSnapshot);
                    continue;
                }

                const speed = Math.max(0.05, clip.speed || 1);
                const currentSourceIn = clip.sourceIn ?? 0;
                const currentSourceOut = clip.sourceOut ?? (currentSourceIn + Math.max(MIN_TIMELINE_CLIP_DURATION, clip.duration || (clip.end - clip.start)));
                const newSourceIn = currentSourceIn + Math.max(0, requestedStart - clip.start) * speed;
                const newSourceOut = currentSourceOut - Math.max(0, clip.end - requestedEnd) * speed;
                const candidate = normalizeClipTiming({
                    ...clip,
                    start: requestedStart,
                    end: requestedEnd,
                    duration: requestedEnd - requestedStart,
                    sourceIn: newSourceIn,
                    sourceOut: newSourceOut,
                });

                if (overlapsAnyClip(candidate, clip.id)) {
                    rejectOperation(operation, 'Trim would create an overlap on the same track.', beforeSnapshot);
                    continue;
                }

                nextClips[clipIndex] = candidate;
                nextSelectedClipId = candidate.id;
                acceptOperation(operation, beforeSnapshot, createEditPlanClipSnapshot(candidate));
                continue;
            }

            if (operation.type === 'move_clip') {
                const media = mediaItems.find((item) => item.id === clip.mediaId) || null;
                const targetTrackId = operation.trackId || clip.trackId;
                const targetTrack = getTrackById(targetTrackId);
                if (!targetTrack || targetTrack.isLocked) {
                    rejectOperation(operation, `Target track ${targetTrackId} is locked or unavailable.`, beforeSnapshot);
                    continue;
                }
                if (media && getTrackTypeForMedia(media) !== targetTrack.type) {
                    rejectOperation(operation, `Target track ${targetTrackId} is incompatible with ${media.type} media.`, beforeSnapshot);
                    continue;
                }

                const sequenceDuration = Math.max(MIN_TIMELINE_CLIP_DURATION, clip.end - clip.start);
                const start = Math.max(0, operation.start);
                const candidate = normalizeClipTiming({
                    ...clip,
                    trackId: targetTrackId,
                    start,
                    end: start + sequenceDuration,
                    duration: sequenceDuration,
                });

                if (overlapsAnyClip(candidate, clip.id)) {
                    rejectOperation(operation, 'Move would overlap another clip on the target track.', beforeSnapshot);
                    continue;
                }

                nextClips[clipIndex] = candidate;
                nextSelectedClipId = candidate.id;
                acceptOperation(operation, beforeSnapshot, createEditPlanClipSnapshot(candidate));
                continue;
            }

            if (operation.type === 'delete_clip') {
                const cutDuration = Math.max(MIN_TIMELINE_CLIP_DURATION, clip.end - clip.start);
                if (operation.ripple) {
                    nextClips = nextClips
                        .filter((entry) => entry.id !== clip.id)
                        .map((entry) => {
                            if (entry.trackId !== clip.trackId || entry.start < clip.end) {
                                return entry;
                            }
                            return normalizeClipTiming({
                                ...entry,
                                start: Math.max(0, entry.start - cutDuration),
                                end: Math.max(MIN_TIMELINE_CLIP_DURATION, entry.end - cutDuration),
                            });
                        });
                } else {
                    nextClips = nextClips.filter((entry) => entry.id !== clip.id);
                }
                if (nextSelectedClipId === clip.id) {
                    nextSelectedClipId = null;
                }
                acceptOperation(operation, beforeSnapshot, null);
                continue;
            }

            if (operation.type === 'set_transition') {
                const maxTransition = Math.max(0.1, Math.min(2.5, (clip.end - clip.start) - 0.05));
                const duration = clampNumber(
                    typeof operation.transitionDuration === 'number' ? operation.transitionDuration : (clip.transitionOut?.duration || 0.35),
                    0.1,
                    maxTransition,
                );
                const candidate = {
                    ...clip,
                    transitionOut: { type: operation.transitionType, duration },
                };
                nextClips[clipIndex] = candidate;
                nextSelectedClipId = clip.id;
                acceptOperation(operation, beforeSnapshot, createEditPlanClipSnapshot(candidate));
                continue;
            }

            if (operation.type === 'set_text_overlay') {
                const content = (operation.textContent || '').trim();
                if (!content) {
                    rejectOperation(operation, 'Text overlay content is empty.', beforeSnapshot);
                    continue;
                }
                const color = typeof operation.textColor === 'string' && /^#(?:[0-9a-f]{3}){1,2}$/i.test(operation.textColor.trim())
                    ? operation.textColor.trim()
                    : '#FFFFFF';
                const position = typeof operation.textPosition === 'string' && validTextPositions.has(operation.textPosition)
                    ? operation.textPosition
                    : 'center';
                const size = clampNumber(typeof operation.textSize === 'number' ? operation.textSize : (clip.textConfig?.size || 48), 18, 160);

                const candidate = {
                    ...clip,
                    textConfig: {
                        content,
                        font: clip.textConfig?.font || 'Arial',
                        size,
                        color,
                        position,
                    },
                };
                nextClips[clipIndex] = candidate;
                nextSelectedClipId = clip.id;
                acceptOperation(operation, beforeSnapshot, createEditPlanClipSnapshot(candidate));
            }
        }

        const normalizedNextClips = nextClips.map(normalizeClipTiming);
        const readyOperationIds = operationPreviews
            .filter((entry) => entry.status === 'ready')
            .map((entry) => entry.operationId);
        const rejectedOperationIds = operationPreviews
            .filter((entry) => entry.status === 'rejected')
            .map((entry) => entry.operationId);
        const touchedClipIds = Array.from(
            new Set(
                operationPreviews.flatMap((entry) => [
                    entry.before?.clipId,
                    entry.after?.clipId,
                ].filter((value): value is string => Boolean(value))),
            ),
        );
        const totalDurationDelta = operationPreviews.reduce((sum, entry) => {
            if (entry.status !== 'ready') return sum;
            return sum + ((entry.after?.duration || 0) - (entry.before?.duration || 0));
        }, 0);

        return {
            appliedOperationIds,
            rejected,
            preview: {
                operationPreviews,
                readyOperationIds,
                rejectedOperationIds,
                totalDurationDelta,
                touchedClipIds,
            },
            nextClips: normalizedNextClips,
            nextSelectedClipId,
        };
    }, [createEditPlanClipSnapshot, mediaItems, normalizeClipTiming, selectedClipId, timelineClips, timelineTracks]);

    const previewEditPlan = useCallback((plan: EditPlan, selectedOperationIds?: string[]): EditPlanPreview => {
        return simulateEditPlan(plan, selectedOperationIds).preview;
    }, [simulateEditPlan]);

    const applyEditPlan = useCallback((plan: EditPlan, selectedOperationIds?: string[]): EditPlanApplyResult => {
        const simulation = simulateEditPlan(plan, selectedOperationIds);
        if (simulation.appliedOperationIds.length > 0) {
            requestProjectSnapshot('before-agent');
            setTimelineClips(simulation.nextClips);
            setSelectedClipId(simulation.nextSelectedClipId);
            setLastAgentApplyBatch({
                id: `agent-batch-${Date.now()}`,
                label: `${simulation.appliedOperationIds.length} agent edit${simulation.appliedOperationIds.length === 1 ? '' : 's'}`,
                operationCount: simulation.appliedOperationIds.length,
                createdAt: new Date().toISOString(),
                beforeSignature: currentTimelineSignature,
                afterSignature: buildTimelineSignature(simulation.nextClips),
                previousSelectedClipId: selectedClipId,
                nextSelectedClipId: simulation.nextSelectedClipId,
            });
        }
        return {
            appliedOperationIds: simulation.appliedOperationIds,
            rejected: simulation.rejected,
        };
    }, [buildTimelineSignature, currentTimelineSignature, selectedClipId, setTimelineClips, simulateEditPlan]);

    const canUndoLastAgentApply = Boolean(
        lastAgentApplyBatch &&
        canUndoTimelineClips &&
        lastAgentApplyBatch.afterSignature === currentTimelineSignature,
    );

    const undoLastAgentApply = useCallback(() => {
        if (!canUndoLastAgentApply || !lastAgentApplyBatch) return;
        lastHistoryDomainRef.current = 'timeline';
        undoTimelineClips();
        setSelectedClipId(lastAgentApplyBatch.previousSelectedClipId || null);
        setLastAgentApplyBatch(null);
    }, [canUndoLastAgentApply, lastAgentApplyBatch, undoTimelineClips]);

    const runAgentReviewPass = useCallback(async (objective: string): Promise<AgentReviewPassResult> => {
        if (timelineClips.length === 0) {
            throw new Error('Add clips to the timeline before running a review pass.');
        }
        if (!(localStorage.getItem('gemini_api_key') || process.env.API_KEY)) {
            throw new Error('Add a Gemini API key in Settings to run the review pass.');
        }

        const draftShots = buildTimelineDraftShotList({ mediaItems, timelineClips, timelineTracks });
        let reviewFeedback: ReviewFeedback | null = null;
        let renderedAnalysis: NeurocinematicsAnalysisResult | null = null;
        let usedRenderedDraft = false;
        let draftOutputPath: string | null = null;
        let draftPreviewUrl: string | null = null;
        let note: string | null = null;

        reviewFeedback = await analyzeProjectDraft(
            storyBible.script || storyBible.logline || '',
            storyBible.productionGuidelines || '',
            draftShots,
        );

        const canRenderDraft = typeof window !== 'undefined'
            && Boolean(window.electron?.project?.exportVideo)
            && Boolean(window.electron?.project?.readFile)
            && Boolean(projectPath);

        if (canRenderDraft && projectPath) {
            try {
                const filename = `agent-review-${Date.now()}.mp4`;
                // The review hears and sees what an export would: effects baked in, sound mixed (E-004).
                let draftProject = await bindSessionMediaForExport(projectPath, { timelineClips, timelineTracks, mediaItems }, collectMediaIntoProject);
                if (clipsNeedingBake(draftProject).length > 0) draftProject = await bakeFxForExport(draftProject, { folderPath: projectPath, fps: 24 });
                const renderResult = await window.electron.project.exportVideo({
                    folderPath: projectPath,
                    project: draftProject,
                    settings: {
                        filename,
                        width: 1280,
                        height: 720,
                        fps: 24,
                        bitrateKbps: 8000,
                        gpuAcceleration: 'auto',
                        delivery: { outputKind: 'video', audio: { enabled: true } },
                    },
                });

                if (!renderResult.ok || !renderResult.outputPath) {
                    throw new Error(renderResult.error || 'Draft render failed.');
                }

                draftOutputPath = renderResult.outputPath;
                const bytes = await window.electron.project.readFile!({ filePath: draftOutputPath });
                const safeBytes = new Uint8Array(bytes.byteLength);
                safeBytes.set(bytes);
                const blob = new Blob([safeBytes.buffer], { type: 'video/mp4' });
                draftPreviewUrl = URL.createObjectURL(blob);
                const draftFile = new File([blob], filename, { type: 'video/mp4' });
                renderedAnalysis = await analyzeVideoWithNeurocinematics(
                    draftFile,
                    storyBible.script || storyBible.logline || '',
                    undefined,
                    'gemini-3.8-flash',
                );
                setAnalysisResult(renderedAnalysis);
                usedRenderedDraft = true;
            } catch (error) {
                const reason = error instanceof Error ? error.message : String(error);
                note = `Rendered draft review fell back to timeline-only mode: ${reason}`;
            }
        } else {
            note = 'Rendered draft review requires the desktop app with a saved project. Used timeline-only review context instead.';
        }

        const plan = await generateEditPlan({
            objective: buildReviewDrivenObjective(objective, reviewFeedback, renderedAnalysis || analysisResult),
            mediaItems,
            timelineClips,
            timelineTracks,
            selectedClipId,
            projectName: projectName || storyBible.title || null,
            storyContext: [
                storyBible.logline,
                storyBible.plotBeats,
                storyBible.productionGuidelines,
                reviewFeedback?.summary ? `Draft review: ${reviewFeedback.summary}` : '',
            ].filter(Boolean).join('\n\n') || null,
            analysisResult: renderedAnalysis || analysisResult,
            playheadPosition,
        });

        return {
            plan,
            reviewFeedback,
            analysisResult: renderedAnalysis,
            usedRenderedDraft,
            draftOutputPath,
            draftPreviewUrl,
            note,
        };
    }, [analysisResult, mediaItems, playheadPosition, projectPath, projectName, selectedClipId, storyBible.logline, storyBible.plotBeats, storyBible.productionGuidelines, storyBible.script, storyBible.title, timelineClips, timelineTracks]);

    const performThreePointEditWithMedia = useCallback((media: MediaItem, params: {
        sourceIn?: number | null;
        sourceOut?: number | null;
        timelineIn?: number | null;
        timelineOut?: number | null;
        mode?: 'insert' | 'overwrite';
        trackId?: string | null;
    }) => {
        if (isSvgPicture(media)) {
            return { ok: false as const, message: 'An SVG picture cannot be added to the Timeline. Download it and convert it to a PNG, JPEG or WebP first.' };
        }
        const trackType = getTrackTypeForMedia(media);
        // A named track is binding; the active track is only a preference (APP-414).
        const { track: targetTrack, message: trackProblem } = resolveSourceEditTrack(timelineTracks, trackType, { trackId: params.trackId, activeTrackId });
        if (!targetTrack) {
            return { ok: false as const, message: trackProblem };
        }

        const hasSourceIn = params.sourceIn !== null && params.sourceIn !== undefined;
        const hasSourceOut = params.sourceOut !== null && params.sourceOut !== undefined;
        const hasTimelineIn = params.timelineIn !== null && params.timelineIn !== undefined;
        const hasTimelineOut = params.timelineOut !== null && params.timelineOut !== undefined;
        const definedPoints = [hasSourceIn, hasSourceOut, hasTimelineIn, hasTimelineOut].filter(Boolean).length;
        if (definedPoints < 3) {
            return { ok: false as const, message: '3-point edit requires at least three points (Source In/Out + Program In/Out).' };
        }

        const mediaDuration = Math.max(MIN_TIMELINE_CLIP_DURATION, media.duration || 5);
        let sourceIn = clampNumber(Number(params.sourceIn ?? 0), 0, mediaDuration - MIN_TIMELINE_CLIP_DURATION);
        let sourceOut = clampNumber(Number(params.sourceOut ?? mediaDuration), sourceIn + MIN_TIMELINE_CLIP_DURATION, mediaDuration);
        let sourceRange = Math.max(MIN_TIMELINE_CLIP_DURATION, sourceOut - sourceIn);

        let timelineIn = Math.max(0, Number(params.timelineIn ?? playheadPosition));
        let timelineOut = Math.max(timelineIn + MIN_TIMELINE_CLIP_DURATION, Number(params.timelineOut ?? (timelineIn + sourceRange)));

        if (hasTimelineIn && hasTimelineOut) {
            const sequenceRange = Math.max(MIN_TIMELINE_CLIP_DURATION, timelineOut - timelineIn);
            if (hasSourceIn && hasSourceOut) {
                sourceOut = clampNumber(sourceIn + sequenceRange, sourceIn + MIN_TIMELINE_CLIP_DURATION, mediaDuration);
            } else if (hasSourceIn) {
                sourceOut = clampNumber(sourceIn + sequenceRange, sourceIn + MIN_TIMELINE_CLIP_DURATION, mediaDuration);
            } else if (hasSourceOut) {
                sourceIn = clampNumber(sourceOut - sequenceRange, 0, sourceOut - MIN_TIMELINE_CLIP_DURATION);
            } else {
                sourceOut = clampNumber(sourceIn + sequenceRange, sourceIn + MIN_TIMELINE_CLIP_DURATION, mediaDuration);
            }
        } else if (hasTimelineOut && !hasTimelineIn) {
            timelineIn = Math.max(0, timelineOut - sourceRange);
        } else {
            timelineOut = timelineIn + sourceRange;
        }

        sourceRange = Math.max(MIN_TIMELINE_CLIP_DURATION, sourceOut - sourceIn);
        const insertDuration = Math.max(MIN_TIMELINE_CLIP_DURATION, timelineOut - timelineIn);
        const mode = params.mode === 'overwrite' ? 'overwrite' : 'insert';

        const makeSourceTimeAt = (clip: TimelineClip, timelineTime: number) => {
            const clipSourceIn = clip.sourceIn ?? 0;
            const clipSourceOut = clip.sourceOut ?? (clipSourceIn + clip.duration);
            const clipSpeed = Math.max(0.05, clip.speed || 1);
            const sourceTime = clipSourceIn + (timelineTime - clip.start) * clipSpeed;
            return clampNumber(sourceTime, clipSourceIn, clipSourceOut);
        };

        const insertedClip = normalizeClipTiming({
            id: `clip-${Date.now()}`,
            mediaId: media.id,
            trackId: targetTrack.id,
            start: timelineIn,
            end: timelineIn + insertDuration,
            duration: sourceRange,
            speed: sourceRange / insertDuration,
            sourceIn,
            sourceOut,
            effect: null,
        });

        let nextClips: TimelineClip[] = [];

        if (mode === 'insert') {
            for (const clip of timelineClips) {
                if (clip.trackId !== targetTrack.id) {
                    nextClips.push(clip);
                    continue;
                }

                if (clip.start < timelineIn && clip.end > timelineIn) {
                    const splitSource = makeSourceTimeAt(clip, timelineIn);
                    const leftClip = normalizeClipTiming({
                        ...clip,
                        end: timelineIn,
                        sourceOut: splitSource,
                    });
                    const rightClip = normalizeClipTiming({
                        ...clip,
                        id: `clip-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
                        start: timelineIn + insertDuration,
                        end: clip.end + insertDuration,
                        sourceIn: splitSource,
                    });
                    nextClips.push(leftClip, rightClip);
                    continue;
                }

                if (clip.start >= timelineIn) {
                    nextClips.push(normalizeClipTiming({
                        ...clip,
                        start: clip.start + insertDuration,
                        end: clip.end + insertDuration,
                    }));
                    continue;
                }

                nextClips.push(clip);
            }
        } else {
            for (const clip of timelineClips) {
                if (clip.trackId !== targetTrack.id) {
                    nextClips.push(clip);
                    continue;
                }
                const overlaps = clip.start < timelineOut && clip.end > timelineIn;
                if (!overlaps) {
                    nextClips.push(clip);
                    continue;
                }

                const leftOverlap = clip.start < timelineIn;
                const rightOverlap = clip.end > timelineOut;
                if (leftOverlap && rightOverlap) {
                    const splitInSource = makeSourceTimeAt(clip, timelineIn);
                    const splitOutSource = makeSourceTimeAt(clip, timelineOut);
                    const leftClip = normalizeClipTiming({
                        ...clip,
                        end: timelineIn,
                        sourceOut: splitInSource,
                    });
                    const rightClip = normalizeClipTiming({
                        ...clip,
                        id: `clip-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
                        start: timelineOut,
                        sourceIn: splitOutSource,
                    });
                    nextClips.push(leftClip, rightClip);
                    continue;
                }
                if (leftOverlap) {
                    const splitSource = makeSourceTimeAt(clip, timelineIn);
                    nextClips.push(normalizeClipTiming({
                        ...clip,
                        end: timelineIn,
                        sourceOut: splitSource,
                    }));
                    continue;
                }
                if (rightOverlap) {
                    const splitSource = makeSourceTimeAt(clip, timelineOut);
                    nextClips.push(normalizeClipTiming({
                        ...clip,
                        start: timelineOut,
                        sourceIn: splitSource,
                    }));
                }
            }
        }

        nextClips.push(insertedClip);
        setActiveTrackId(targetTrack.id);
        setTimelineClips(nextClips);
        setSelectedClipId(insertedClip.id);
        setPlayheadPosition(insertedClip.start);
        return { ok: true as const, message: `${mode === 'insert' ? 'Insert' : 'Overwrite'} edit placed on ${trackType} track.` };
    }, [activeTrackId, playheadPosition, timelineClips, timelineTracks]);

    const handleThreePointEdit = useCallback((params: {
        mediaId: string;
        sourceIn?: number | null;
        sourceOut?: number | null;
        timelineIn?: number | null;
        timelineOut?: number | null;
        mode?: 'insert' | 'overwrite';
        trackId?: string;
    }) => {
        const media = mediaItems.find((item) => item.id === params.mediaId);
        if (!media) return { ok: false as const, message: 'Source media not found.' };
        return performThreePointEditWithMedia(media, params);
    }, [mediaItems, performThreePointEditWithMedia]);

    const togglePlayback = useCallback(() => {
        const totalDuration = timelineClips.length > 0 ? Math.max(...timelineClips.map(c => c.end), 0) : 0;
        if (!isPlaying && totalDuration > 0 && playheadPosition >= totalDuration) {
            setPlayheadPosition(0);
        }
        setIsPlaying(prev => !prev);
    }, [timelineClips, isPlaying, playheadPosition]);

    // --- Director Mode Tools (Gemini Live) ---

    const directorTools: FunctionDeclaration[] = [
        {
            name: 'splitClip',
            description: 'Split the currently selected clip at the current playhead position.',
            parameters: { type: Type.OBJECT, properties: {}, },
        },
        {
            name: 'togglePlayback',
            description: 'Play or pause the video preview.',
            parameters: { type: Type.OBJECT, properties: {}, },
        },
        {
            name: 'deleteSelectedClip',
            description: 'Delete the currently selected clip from the timeline.',
            parameters: { type: Type.OBJECT, properties: {}, },
        },
        {
            name: 'zoomIn',
            description: 'Apply a Ken Burns zoom effect to the selected clip.',
            parameters: { type: Type.OBJECT, properties: {}, },
        },
        {
            name: 'muteMusic',
            description: 'Mute all audio tracks.',
            parameters: { type: Type.OBJECT, properties: {}, },
        },
        {
            name: 'autoMix',
            description: 'Automatically lower music volume when video/speech is playing (audio ducking).',
            parameters: { type: Type.OBJECT, properties: {}, },
        }
    ];

    const directorToolExecutor = {
        splitClip: () => {
            if (selectedClipId) {
                handleSplitClip(selectedClipId, playheadPosition);
                return { success: true, message: "Clip split." };
            }
            return { success: false, message: "No clip selected." };
        },
        togglePlayback: () => {
            const willPlay = !isPlaying;
            togglePlayback();
            return { success: true, message: willPlay ? "Playing." : "Paused." };
        },
        deleteSelectedClip: () => {
            if (selectedClipId) {
                deleteClipFromTimeline(selectedClipId);
                return { success: true, message: "Clip deleted." };
            }
            return { success: false, message: "No clip selected." };
        },
        zoomIn: () => {
            if (selectedClipId) {
                setTimelineClips(timelineClips.map(c => c.id === selectedClipId ? {
                    ...c,
                    kenBurns: { enabled: true, start: { scale: 1, x: 0, y: 0 }, end: { scale: 1.5, x: 0, y: 0 } }
                } : c));
                return { success: true, message: "Zoom effect applied." };
            }
            return { success: false, message: "No clip selected." };
        },
        muteMusic: () => {
            const newTracks = timelineTracks.map(t => t.type === 'audio' ? { ...t, isMuted: true } : t);
            setTimelineTracks(newTracks);
            return { success: true, message: "Music tracks muted." };
        },
        autoMix: () => {
            handleAutoDuck();
            return { success: true, message: "Auto-ducking applied to audio tracks." };
        }
    };

    useEffect(() => {
        const handleUndoRedoKeyDown = (event: KeyboardEvent) => {
            if (event.defaultPrevented || event.altKey) return;
            if (isTypingTarget(event.target)) return;
            if (!event.metaKey && !event.ctrlKey) return;

            const key = event.key.toLowerCase();
            if (key === 'z' && event.shiftKey) {
                if (!canRedo) return;
                event.preventDefault();
                redo();
                return;
            }
            if (key === 'z') {
                if (!canUndo) return;
                event.preventDefault();
                undo();
                return;
            }
            if (key === 'y' && !event.shiftKey) {
                if (!canRedo) return;
                event.preventDefault();
                redo();
            }
        };

        window.addEventListener('keydown', handleUndoRedoKeyDown);
        return () => window.removeEventListener('keydown', handleUndoRedoKeyDown);
    }, [canRedo, canUndo, redo, undo]);

    useEffect(() => {
        if (!EDITOR_PAGE_WORKSPACES.includes(activeWorkspace)) return;

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.defaultPrevented || event.metaKey || event.ctrlKey) return;
            if (isTypingTarget(event.target)) return;
            const key = event.key.toLowerCase();
            const totalDuration = timelineClips.length > 0 ? Math.max(...timelineClips.map(c => c.end), 0) : 0;
            const activeTrack = activeTrackId
                ? timelineTracks.find((track) => track.id === activeTrackId) || null
                : null;

            if (event.altKey) {
                const toggleTrackFlag = (trackId: string | null, field: 'isLocked' | 'isMuted' | 'isSolo') => {
                    if (!trackId) return;
                    setTimelineTracks((prev) => prev.map((track) => (
                        track.id === trackId ? { ...track, [field]: !track[field] } : track
                    )));
                };

                if (key === 'arrowup' || key === 'arrowdown') {
                    event.preventDefault();
                    if (timelineTracks.length === 0) return;
                    const currentIndex = timelineTracks.findIndex((track) => track.id === activeTrackId);
                    const safeIndex = currentIndex >= 0 ? currentIndex : 0;
                    const nextIndex = key === 'arrowup'
                        ? Math.max(0, safeIndex - 1)
                        : Math.min(timelineTracks.length - 1, safeIndex + 1);
                    setActiveTrackId(timelineTracks[nextIndex].id);
                    return;
                }

                if (key === 's') {
                    event.preventDefault();
                    toggleTrackFlag(activeTrack?.id || null, 'isSolo');
                    return;
                }
                if (key === 'm') {
                    event.preventDefault();
                    toggleTrackFlag(activeTrack?.id || null, 'isMuted');
                    return;
                }
                if (key === 'l') {
                    event.preventDefault();
                    toggleTrackFlag(activeTrack?.id || null, 'isLocked');
                    return;
                }
                if (key === 'v' || key === 'a') {
                    event.preventDefault();
                    const targetType = key === 'v' ? 'video' : 'audio';
                    const firstTrack = timelineTracks.find((track) => track.type === targetType);
                    if (!firstTrack) return;
                    setTimelineTracks((prev) => prev.map((track) => (
                        track.id === firstTrack.id
                            ? { ...track, isTargeted: !(track.isTargeted ?? false) }
                            : track
                    )));
                    setActiveTrackId(firstTrack.id);
                    return;
                }
                return;
            }

            if (key === ' ') {
                event.preventDefault();
                togglePlayback();
                return;
            }

            if (key === 'k') {
                event.preventDefault();
                setIsPlaying(false);
                return;
            }

            if (key === 'j' || key === 'l') {
                event.preventDefault();
                const shuttle = event.shiftKey ? 5 : 1;
                setIsPlaying(false);
                if (key === 'j') {
                    setPlayheadPosition(prev => Math.max(0, prev - shuttle));
                } else {
                    setPlayheadPosition(prev => Math.min(totalDuration, prev + shuttle));
                }
                return;
            }

            if (/^[1-7]$/.test(key)) {
                const stageMap: Record<string, Workspace> = {
                    '1': 'IMPORT',
                    '2': 'TRIM',
                    '3': 'EDIT',
                    '4': 'COMPOSITING',
                    '5': 'POST',
                    '6': 'SOUND',
                    '7': 'EXPORT',
                };
                const target = stageMap[key];
                if (target && canAccessWorkspace(target)) {
                    event.preventDefault();
                    setActiveWorkspace(target);
                }
                return;
            }

            if (key === 'c' && activeWorkspace === 'EDIT') {
                event.preventDefault();
                const clipId = selectedClipId || timelineClips.find(c => playheadPosition >= c.start && playheadPosition <= c.end)?.id;
                if (clipId) {
                    handleSplitClip(clipId, playheadPosition);
                }
                return;
            }

            if (key === 'v' && activeWorkspace === 'EDIT') {
                event.preventDefault();
                setEditTrimMode('normal');
                return;
            }

            if (key === 'r' && activeWorkspace === 'EDIT') {
                event.preventDefault();
                setEditTrimMode('ripple');
                return;
            }

            if (key === 'o' && activeWorkspace === 'EDIT') {
                event.preventDefault();
                setEditTrimMode('roll');
                return;
            }

            if (key === 'y' && activeWorkspace === 'EDIT') {
                event.preventDefault();
                setEditTrimMode('slip');
                return;
            }

            if (key === 'u' && activeWorkspace === 'EDIT') {
                event.preventDefault();
                setEditTrimMode('slide');
                return;
            }

            if (key === 't' && activeWorkspace === 'EDIT') {
                event.preventDefault();
                if (selectedClipId) {
                    setActiveWorkspace('TRIM');
                }
                return;
            }

            if ((key === 'backspace' || key === 'delete') && activeWorkspace === 'EDIT') {
                event.preventDefault();
                if (selectedClipId) {
                    deleteClipFromTimeline(selectedClipId, { ripple: event.shiftKey });
                }
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => {
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [activeWorkspace, selectedClipId, playheadPosition, timelineClips, timelineTracks, activeTrackId, togglePlayback, deleteClipFromTimeline, canAccessWorkspace]);

    useEffect(() => {
        const handleGlobalKeyDown = (event: KeyboardEvent) => {
            if (event.defaultPrevented) return;

            if (isTypingTarget(event.target)) return;

            const match = SHORTCUT_DEFINITIONS.find((definition) => {
                const combo = shortcuts[definition.id];
                return combo && matchesShortcut(event, combo);
            });
            if (!match) return;

            event.preventDefault();
            const action = match.id as ShortcutAction;

            switch (action) {
                case 'toggle_pricing':
                    setShowPricing((prev) => !prev);
                    break;
                case 'open_settings':
                    setShowSettings(true);
                    break;
                case 'open_design_system':
                    if (canOpenDesignSystem) setActiveWorkspace('DESIGN_SYSTEM');
                    break;
                case 'open_about':
                    setShowAbout(true);
                    break;
                case 'workspace_project':
                    if (canAccessWorkspace('PROJECT')) setActiveWorkspace('PROJECT');
                    break;
                case 'workspace_edit':
                    if (canAccessWorkspace('EDIT')) setActiveWorkspace('EDIT');
                    break;
                case 'workspace_review':
                    if (canAccessWorkspace('REVIEW')) setActiveWorkspace('REVIEW');
                    break;
                case 'workspace_requests':
                    if (canAccessWorkspace('REQUESTS')) setActiveWorkspace('REQUESTS');
                    break;
                default:
                    break;
            }
        };

        window.addEventListener('keydown', handleGlobalKeyDown);
        return () => window.removeEventListener('keydown', handleGlobalKeyDown);
    }, [shortcuts, canAccessWorkspace, canOpenDesignSystem]);

    useEffect(() => {
        if (!isAssistantVisible) return;
        const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        const focusTimer = window.setTimeout(() => {
            document.querySelector<HTMLElement>('.assistant-drawer textarea, .assistant-drawer button')?.focus();
        }, 0);
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setIsAssistantVisible(false);
                return;
            }
            if (event.key === 'Tab') {
                const drawer = document.querySelector<HTMLElement>('.assistant-drawer');
                if (!drawer) return;
                const focusable = Array.from(drawer.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), a[href]')).filter((element) => element.offsetParent !== null);
                if (!focusable.length) return;
                const first = focusable[0];
                const last = focusable[focusable.length - 1];
                if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
                else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => {
            window.clearTimeout(focusTimer);
            window.removeEventListener('keydown', onKeyDown);
            previousFocus?.focus();
        };
    }, [isAssistantVisible]);

    const addMoodboardResearchItems = useCallback((
        items: Array<{
            url: string;
            title?: string;
            sourceUrl?: string;
            sourceLabel?: string;
            sourceType?: 'upload' | 'search' | 'web' | 'video_frame' | 'library';
            query?: string;
        }>,
        categoryId?: string
    ) => {
        let added = 0;
        const requestedCategoryId = (categoryId || '').trim();
        setStoryBible((prev) => {
            const categorized = prev.categorizedMoodboard || createDefaultCategorizedMoodboard();
            const fallbackCategoryId = categorized.categories.some((cat) => cat.id === 'uncategorized')
                ? 'uncategorized'
                : (categorized.categories[0]?.id || 'uncategorized');
            const resolvedCategoryId = requestedCategoryId && categorized.categories.some((cat) => cat.id === requestedCategoryId)
                ? requestedCategoryId
                : fallbackCategoryId;
            const now = new Date().toISOString();
            const batchToken = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
            const nextItems = (items || [])
                .filter((item) => typeof item.url === 'string' && item.url.trim().length > 0)
                .map((item, index) => ({
                    id: `mood-research-${batchToken}-${index}`,
                    url: item.url.trim(),
                    label: (item.title || 'Research image').trim(),
                    categoryId: resolvedCategoryId,
                    createdAt: now,
                    sourceUrl: item.sourceUrl || item.url,
                    sourceLabel: item.sourceLabel,
                    sourceType: item.sourceType || 'web',
                    query: item.query,
                }));
            added = nextItems.length;
            if (nextItems.length === 0) return prev;
            return {
                ...prev,
                categorizedMoodboard: {
                    ...categorized,
                    items: [...categorized.items, ...nextItems],
                },
            };
        });
        return added;
    }, [setStoryBible]);

    const selectedTimelineClip = useMemo(
        () => timelineClips.find((clip) => clip.id === selectedClipId) || null,
        [selectedClipId, timelineClips],
    );
    const selectedTimelineMedia = useMemo(
        () =>
            selectedTimelineClip
                ? mediaItems.find((item) => item.id === selectedTimelineClip.mediaId) || null
                : null,
        [mediaItems, selectedTimelineClip],
    );
    const activeStoryboardShot = useMemo(
        () =>
            typeof projectHubActiveShotNumber === 'number'
                ? shotPrompts.find((shot) => shot.shot === projectHubActiveShotNumber) || null
                : null,
        [projectHubActiveShotNumber, shotPrompts],
    );
    const assistantImageTarget = useMemo(() => {
        if (selectedTimelineMedia?.type === 'image' && selectedTimelineMedia.url) {
            return {
                imageUrl: selectedTimelineMedia.url,
                label: `selected timeline image "${selectedTimelineMedia.name}"`,
            };
        }

        const storyboardImageUrl =
            activeStoryboardShot?.imageUrl ||
            activeStoryboardShot?.startFrameUrl ||
            activeStoryboardShot?.endFrameUrl ||
            activeStoryboardShot?.sketchUrl;

        if (storyboardImageUrl) {
            return {
                imageUrl: storyboardImageUrl,
                label: `active storyboard shot ${activeStoryboardShot?.shot}`,
            };
        }

        return null;
    }, [activeStoryboardShot, selectedTimelineMedia]);

    const normalizeStudioAgentResult = useCallback((
        capabilityId: StudioAgentCapabilityId,
        result: unknown,
    ) => {
        const payload = typeof result === 'object' && result !== null
            ? result as { ok?: boolean; needsApproval?: boolean; detail?: string }
            : {};
        const detail = typeof payload.detail === 'string'
            ? payload.detail
            : 'Studio Agent action finished.';

        if (payload.needsApproval) {
            return {
                success: false,
                needsApproval: true,
                capabilityId,
                message: detail,
            };
        }

        return {
            success: payload.ok !== false,
            capabilityId,
            message: detail,
        };
    }, []);

    const resolveAssistantImageUrl = useCallback((requestedImageUrl?: string) => {
        const trimmed = typeof requestedImageUrl === 'string' ? requestedImageUrl.trim() : '';
        if (trimmed) {
            return {
                imageUrl: trimmed,
                label: 'provided image target',
            };
        }
        return assistantImageTarget;
    }, [assistantImageTarget]);

    const handleAssistantTurnStart = useCallback((message: string) => {
        const normalized = message.toLowerCase();
        assistantExplicitAgentIntentRef.current =
            /\bagent\b/.test(normalized) ||
            /studio\s+agent/.test(normalized) ||
            /via\s+agent/.test(normalized) ||
            /über\s+agent/.test(normalized) ||
            /mit\s+agent/.test(normalized) ||
            /autonom/.test(normalized);
        setStudioAgentYieldedToManualControl(false);
        setStudioAgentYieldReason(null);
    }, []);

    const assistantContext = useMemo(() => {
        const moodboardCount =
            storyBible.categorizedMoodboard?.items?.length ||
            storyBible.moodboard?.length ||
            0;
        const projectLabel = (projectName || storyBible.title || 'Untitled').trim() || 'Untitled';
        return [
            `Active workspace: ${activeWorkspace}`,
            `Project: ${projectLabel}`,
            `Timeline clips: ${timelineClips.length}`,
            `Media assets: ${mediaItems.length}`,
            `References: ${references.length}`,
            `Storyboard shots: ${shotPrompts.length}`,
            `Moodboard images: ${moodboardCount}`,
            `Selected clip: ${selectedClipId || 'none'}`,
            `Selected clip media: ${selectedTimelineMedia ? `${selectedTimelineMedia.name} (${selectedTimelineMedia.type})` : 'none'}`,
            `Assistant image target: ${assistantImageTarget?.label || 'none'}`,
            `Playhead: ${playheadPosition.toFixed(2)}s`,
            `Studio agent mode: ${startupPreferences.studioAgentMode}`,
            `Studio agent activation: ${studioAgentAssistantControlActive ? 'assistant-active' : 'idle'}`,
            `Studio agent approvals: ${startupPreferences.studioAgentApprovalMode}`,
            `Studio agent manual override: ${studioAgentYieldedToManualControl ? 'yielded' : 'clear'}`,
            `Studio agent explicit intent: ${assistantExplicitAgentIntentRef.current ? 'granted' : 'not-granted'}`,
            `Studio agent status: ${studioAgentState.status}${studioAgentState.capabilityTitle ? ` (${studioAgentState.capabilityTitle})` : ''}`,
            `Studio agent detail: ${studioAgentState.detail}`,
            `Studio agent approval: ${studioAgentState.pendingApproval?.reason || 'none'}`,
            `Studio agent run queue: ${activeStudioAgentTask ? `${activeStudioAgentTask.title} (${activeStudioAgentTask.status})` : 'none'}`,
            `Studio agent run summary: ${activeStudioAgentTaskSummary || 'none'}`,
            `Studio agent approval bundle: ${studioAgentApprovalBundle ? `${studioAgentApprovalBundle.title} active` : 'none'}`,
        ].join('\n');
    }, [
        activeWorkspace,
        activeStudioAgentTask,
        activeStudioAgentTaskSummary,
        assistantImageTarget,
        mediaItems.length,
        playheadPosition,
        projectName,
        selectedTimelineMedia,
        references.length,
        selectedClipId,
        shotPrompts.length,
        studioAgentAssistantControlActive,
        startupPreferences.studioAgentApprovalMode,
        startupPreferences.studioAgentMode,
        studioAgentYieldedToManualControl,
        storyBible.categorizedMoodboard?.items?.length,
        storyBible.moodboard?.length,
        storyBible.title,
        studioAgentState.capabilityTitle,
        studioAgentState.detail,
        studioAgentState.pendingApproval?.reason,
        studioAgentState.status,
        studioAgentApprovalBundle,
        timelineClips.length,
    ]);

    const assistantWorkspaceEnum: Workspace[] = allowedWorkspaces;

    const apiProviderLinks = {
        gemini: 'https://aistudio.google.com/app/apikey',
        replicate: 'https://replicate.com/account/api-tokens',
        fal: 'https://fal.ai/dashboard/api-keys',
        ltx: 'https://console.ltx.video',
        xai: 'https://console.x.ai/',
        elevenlabs: 'https://elevenlabs.io/app/settings/api-keys',
        worldlabs: 'https://platform.worldlabs.ai/',
        sonauto: 'https://treblo.com/developers',
        sonilo: 'https://platform.sonilo.com/dashboard/api-keys',
        machgen: 'https://www.machgen.ai/profile/api-keys',
        unsplash: 'https://unsplash.com/developers',
    } as const;

    const assistantTools: FunctionDeclaration[] = [
        {
            name: 'navigateWorkspace',
            description: 'Open a workspace tab.',
            parameters: {
                type: Type.OBJECT,
                properties: {
                    workspace: {
                        type: Type.STRING,
                        enum: assistantWorkspaceEnum,
                        description: 'Workspace id to open.',
                    },
                },
                required: ['workspace'],
            },
        },
        {
            name: 'openSettings',
            description: 'Open the settings modal.',
            parameters: { type: Type.OBJECT, properties: {} },
        },
        {
            name: 'openProjectPicker',
            description: 'Open the project picker to load or select a project.',
            parameters: { type: Type.OBJECT, properties: {} },
        },
        {
            name: 'toggleSnapping',
            description: 'Toggle timeline snapping on or off.',
            parameters: { type: Type.OBJECT, properties: {} },
        },
        {
            name: 'splitClipAtPlayhead',
            description: 'Split the selected clip at the current playhead position.',
            parameters: { type: Type.OBJECT, properties: {} },
        },
        {
            name: 'addTrack',
            description: 'Add a new track to the timeline.',
            parameters: {
                type: Type.OBJECT,
                properties: {
                    type: { type: Type.STRING, enum: ['video', 'audio'] },
                },
                required: ['type'],
            },
        },
        {
            name: 'addTextOverlayToClip',
            description: 'Add or update a text overlay on the selected clip.',
            parameters: {
                type: Type.OBJECT,
                properties: {
                    clipIndex: { type: Type.NUMBER },
                    text: { type: Type.STRING },
                    fontSize: { type: Type.NUMBER },
                    fontColor: { type: Type.STRING },
                    position: { type: Type.STRING },
                },
                required: ['text'],
            },
        },
        {
            name: 'researchMoodboardFrames',
            description: 'Search internet images for moodboard research and import them to the Moodboard workspace. Can also extract still frames from direct video URLs.',
            parameters: {
                type: Type.OBJECT,
                properties: {
                    query: { type: Type.STRING, description: 'Research query for image search (for example: cinematic noir rainy street).' },
                    sourceUrls: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'Optional web/image/video URLs to import from.' },
                    categoryId: { type: Type.STRING, description: 'Optional moodboard category id, for example lighting or composition.' },
                    maxResults: { type: Type.NUMBER, description: 'Maximum imported images (1-24).' },
                    extractFrames: { type: Type.BOOLEAN, description: 'If true, extract still frames from video URLs.' },
                    framesPerVideo: { type: Type.NUMBER, description: 'How many frames to extract per video URL (1-6).' },
                },
            },
        },
        {
            name: 'getStudioAgentStatus',
            description: 'Inspect the Studio Agent runtime, including current state, pending approval, selected clip, and current image target.',
            parameters: { type: Type.OBJECT, properties: {} },
        },
        {
            name: 'studioAgentWriteProjectScript',
            description: 'Use the Studio Agent to write a script from an idea and place it into Project Hub > Script.',
            parameters: {
                type: Type.OBJECT,
                properties: {
                    prompt: {
                        type: Type.STRING,
                        description: 'Creative brief or idea for the script.',
                    },
                    length: {
                        type: Type.STRING,
                        enum: ['teaser', 'trailer', 'short', 'feature', 'commercial', 'micro-drama', 'reelshort', 'explainer', 'documentary-treatment', 'audiobook', 'series-pilot', 'social-short'],
                        description: 'Optional target script format.',
                    },
                    mode: {
                        type: Type.STRING,
                        enum: ['fast', 'slow'],
                        description: 'Optional writing mode.',
                    },
                },
                required: ['prompt'],
            },
        },
        {
            name: 'studioAgentImproveProjectScript',
            description: 'Use the Studio Agent to refine the current script with assistant instructions and Script Doctor passes.',
            parameters: {
                type: Type.OBJECT,
                properties: {
                    instruction: {
                        type: Type.STRING,
                        description: 'Optional rewrite direction for the current script.',
                    },
                    targetScore: {
                        type: Type.NUMBER,
                        description: 'Optional target Script Doctor score.',
                    },
                    maxPasses: {
                        type: Type.NUMBER,
                        description: 'Optional maximum Script Doctor passes.',
                    },
                },
            },
        },
        {
            name: 'studioAgentNavigateWorkspace',
            description: 'Use the Studio Agent to switch to a workspace with observe-plan-act-verify execution.',
            parameters: {
                type: Type.OBJECT,
                properties: {
                    workspace: {
                        type: Type.STRING,
                        enum: assistantWorkspaceEnum,
                        description: 'Workspace id to open.',
                    },
                },
                required: ['workspace'],
            },
        },
        {
            name: 'studioAgentSetProjectPhase',
            description: 'Use the Studio Agent to move the Project Hub to a specific phase.',
            parameters: {
                type: Type.OBJECT,
                properties: {
                    phase: {
                        type: Type.STRING,
                        enum: PROJECT_HUB_PHASES,
                        description: 'Project Hub phase identifier.',
                    },
                },
                required: ['phase'],
            },
        },
        {
            name: 'studioAgentRunProjectWorkflow',
            description: 'Use the Studio Agent to queue and run a bundled Project Hub workflow from script through storyboard, with automatic resume support.',
            parameters: {
                type: Type.OBJECT,
                properties: {
                    prompt: {
                        type: Type.STRING,
                        description: 'Optional script brief. If omitted, the current project script is reused.',
                    },
                    length: {
                        type: Type.STRING,
                        description: 'Optional script format such as teaser, trailer, short, feature, commercial, micro-drama, reelshort, explainer, documentary-treatment, audiobook, series-pilot or social-short.',
                    },
                    mode: {
                        type: Type.STRING,
                        enum: ['fast', 'slow'],
                        description: 'Optional writing mode when generating a fresh script.',
                    },
                    conceptLimit: {
                        type: Type.NUMBER,
                        description: 'Optional maximum number of concept references to generate in this run.',
                    },
                    storyboardLimit: {
                        type: Type.NUMBER,
                        description: 'Optional maximum number of storyboard images to generate in this run.',
                    },
                    includeVideos: {
                        type: Type.BOOLEAN,
                        description: 'Whether the run should continue into storyboard video generation.',
                    },
                    videoLimit: {
                        type: Type.NUMBER,
                        description: 'Optional maximum number of storyboard videos to generate when includeVideos is true.',
                    },
                },
            },
        },
        {
            name: 'studioAgentResumeTaskQueue',
            description: 'Resume the current Studio Agent run queue from the next incomplete or blocked step.',
            parameters: { type: Type.OBJECT, properties: {} },
        },
        {
            name: 'studioAgentRunDirectorPass',
            description: 'Use the Studio Agent to analyze the current script and prepare a director treatment.',
            parameters: { type: Type.OBJECT, properties: {} },
        },
        {
            name: 'studioAgentGenerateProjectConcepts',
            description: 'Use the Studio Agent to build concept references from the script and generate concept images for them.',
            parameters: {
                type: Type.OBJECT,
                properties: {
                    limit: {
                        type: Type.NUMBER,
                        description: 'Optional maximum number of concept references to generate.',
                    },
                },
            },
        },
        {
            name: 'studioAgentGenerateEnvironmentAngles',
            description: 'Use the Studio Agent to generate camera coverage angles (left, right, reverse, top, detail zones) for environment concept references, with the angle model chosen in the Environments tab.',
            parameters: {
                type: Type.OBJECT,
                properties: {
                    environmentName: {
                        type: Type.STRING,
                        description: 'Optional environment name or part of it. Omit to cover every environment that has a base image.',
                    },
                },
            },
        },
        {
            name: 'studioAgentBuildEnvironment3d',
            description: 'Use the Studio Agent to build a 3D blockout (GLB mesh for Set Design) or an explorable Marble world from an environment base image and its generated angles. Generate the angles first for the best result.',
            parameters: {
                type: Type.OBJECT,
                properties: {
                    environmentName: {
                        type: Type.STRING,
                        description: 'Optional environment name or part of it. Omit to build every environment that has a base image.',
                    },
                    engine: {
                        type: Type.STRING,
                        description: 'hunyuan3d-v3 (blockout from front/back/left/right views), rodin-v2.5 (blockout from up to 5 views), trellis-2 (blockout from the base image) or marble-views (explorable world). Omit to use the engine selected in the app.',
                    },
                },
            },
        },
        {
            name: 'studioAgentApplyDirectorTreatment',
            description: 'Use the Studio Agent to apply the latest director treatment into storyboard shots.',
            parameters: { type: Type.OBJECT, properties: {} },
        },
        {
            name: 'studioAgentGenerateStoryboardImages',
            description: 'Use the Studio Agent to batch-generate pending storyboard images.',
            parameters: {
                type: Type.OBJECT,
                properties: {
                    limit: {
                        type: Type.NUMBER,
                        description: 'Optional maximum number of storyboard shots to generate.',
                    },
                },
            },
        },
        {
            name: 'studioAgentGenerateStoryboardVideos',
            description: 'Use the Studio Agent to batch-generate storyboard videos from ready shots.',
            parameters: {
                type: Type.OBJECT,
                properties: {
                    limit: {
                        type: Type.NUMBER,
                        description: 'Optional maximum number of storyboard shots to film.',
                    },
                },
            },
        },
        {
            name: 'studioAgentSelectTimelineClip',
            description: 'Use the Studio Agent to focus a timeline clip. If clipId is omitted, use the currently selected clip.',
            parameters: {
                type: Type.OBJECT,
                properties: {
                    clipId: {
                        type: Type.STRING,
                        description: 'Optional clip id. Omit to use the currently selected clip.',
                    },
                },
            },
        },
        {
            name: 'studioAgentResearchWeb',
            description: 'Use the Studio Agent to run Brave web, news, or image research in read-only mode.',
            parameters: {
                type: Type.OBJECT,
                properties: {
                    query: {
                        type: Type.STRING,
                        description: 'Research query.',
                    },
                    kind: {
                        type: Type.STRING,
                        enum: ['web', 'news', 'image'],
                        description: 'Optional research mode.',
                    },
                },
                required: ['query'],
            },
        },
        {
            name: 'studioAgentAnalyzeImage',
            description: 'Use the Studio Agent to analyze the current image target or a provided image URL.',
            parameters: {
                type: Type.OBJECT,
                properties: {
                    imageUrl: {
                        type: Type.STRING,
                        description: 'Optional explicit image URL. If omitted, the assistant uses the selected image clip or active storyboard shot image.',
                    },
                    objective: {
                        type: Type.STRING,
                        description: 'Optional critique focus.',
                    },
                },
            },
        },
        {
            name: 'studioAgentEditImage',
            description: 'Use the Studio Agent to run a controlled image edit on the current image target or a provided image URL.',
            parameters: {
                type: Type.OBJECT,
                properties: {
                    imageUrl: {
                        type: Type.STRING,
                        description: 'Optional explicit image URL.',
                    },
                    prompt: {
                        type: Type.STRING,
                        description: 'Required edit instruction.',
                    },
                    referenceImageUrl: {
                        type: Type.STRING,
                        description: 'Optional style or content reference image URL.',
                    },
                },
                required: ['prompt'],
            },
        },
        {
            name: 'studioAgentRelightImage',
            description: 'Use the Studio Agent to relight the current image target or a provided image URL.',
            parameters: {
                type: Type.OBJECT,
                properties: {
                    imageUrl: {
                        type: Type.STRING,
                        description: 'Optional explicit image URL.',
                    },
                    prompt: {
                        type: Type.STRING,
                        description: 'Required relight instruction.',
                    },
                },
                required: ['prompt'],
            },
        },
        {
            name: 'approveStudioAgentAction',
            description: 'Approve the currently pending Studio Agent action.',
            parameters: { type: Type.OBJECT, properties: {} },
        },
        {
            name: 'rejectStudioAgentAction',
            description: 'Reject the currently pending Studio Agent action.',
            parameters: {
                type: Type.OBJECT,
                properties: {
                    reason: {
                        type: Type.STRING,
                        description: 'Optional rejection reason.',
                    },
                },
            },
        },
        {
            name: 'getApiSetupStatus',
            description: 'Get saved API-key status and official setup URLs for providers.',
            parameters: { type: Type.OBJECT, properties: {} },
        },
        {
            name: 'openApiProviderWebsite',
            description: 'Open the official API-key page for a provider.',
            parameters: {
                type: Type.OBJECT,
                properties: {
                    provider: {
                        type: Type.STRING,
                        enum: ['gemini', 'replicate', 'fal', 'ltx', 'xai', 'elevenlabs', 'worldlabs', 'sonauto', 'sonilo', 'machgen', 'unsplash'],
                    },
                },
                required: ['provider'],
            },
        },
        {
            name: 'runSetupCheck',
            description: 'Read separate setup readiness, rendered-shot production completion, and device-local final-delivery status, with truthful denominators and missing-step links.',
            parameters: { type: Type.OBJECT, properties: {} },
        },
    ];

    const getStudioAgentStatusPayload = useCallback(() => ({
        success: true,
        // A question waiting for the user. It no longer blocks tool calls, but the action that asked is paused until answered.
        pendingConfirmations: getPendingConfirmations(),
        mode: startupPreferences.studioAgentMode,
        activation: studioAgentAssistantControlActive ? 'assistant-active' : 'idle',
        approvalMode: startupPreferences.studioAgentApprovalMode,
        yieldedToManualControl: studioAgentYieldedToManualControl,
        status: studioAgentState.status,
        capabilityId: studioAgentState.capabilityId || null,
        capabilityTitle: studioAgentState.capabilityTitle || null,
        detail: studioAgentState.detail,
        pendingApproval: studioAgentState.pendingApproval || null,
        activeTask: activeStudioAgentTask
            ? {
                id: activeStudioAgentTask.id,
                title: activeStudioAgentTask.title,
                status: activeStudioAgentTask.status,
                summary: activeStudioAgentTaskSummary,
                nextStep: getNextStudioAgentTaskStep(activeStudioAgentTask)?.title || null,
                steps: activeStudioAgentTask.steps.map((step) => ({
                    id: step.id,
                    title: step.title,
                    status: step.status,
                    detail: step.detail || null,
                })),
            }
            : null,
        approvalBundle: studioAgentApprovalBundle || null,
        selectedClipId,
        selectedImageTarget: assistantImageTarget,
        message: [
            `Studio Agent mode: ${startupPreferences.studioAgentMode}.`,
            `Activation: ${studioAgentAssistantControlActive ? 'assistant-active' : 'idle'}.`,
            `Approval mode: ${startupPreferences.studioAgentApprovalMode}.`,
            studioAgentYieldedToManualControl ? 'The agent yielded to manual navigation.' : null,
            `Studio Agent is ${studioAgentState.status}.`,
            studioAgentState.capabilityTitle ? `Current capability: ${studioAgentState.capabilityTitle}.` : null,
            `Detail: ${studioAgentState.detail}`,
            studioAgentState.pendingApproval
                ? `Pending approval: ${studioAgentState.pendingApproval.reason}`
                : 'Pending approval: none.',
            activeStudioAgentTask
                ? `Run queue: ${activeStudioAgentTask.title} is ${activeStudioAgentTask.status}. ${activeStudioAgentTaskSummary}`
                : 'Run queue: none.',
            studioAgentApprovalBundle
                ? `Approval bundle: active for ${studioAgentApprovalBundle.title}.`
                : 'Approval bundle: none.',
            `Selected clip: ${selectedClipId || 'none'}.`,
            `Image target: ${assistantImageTarget?.label || 'none'}.`,
        ].filter(Boolean).join(' '),
    }), [
        activeStudioAgentTask,
        activeStudioAgentTaskSummary,
        assistantImageTarget,
        selectedClipId,
        studioAgentAssistantControlActive,
        studioAgentApprovalBundle,
        startupPreferences.studioAgentApprovalMode,
        startupPreferences.studioAgentMode,
        studioAgentYieldedToManualControl,
        studioAgentState.capabilityId,
        studioAgentState.capabilityTitle,
        studioAgentState.detail,
        studioAgentState.pendingApproval,
        studioAgentState.status,
    ]);

    const runStudioAgentCapability = useCallback(async (
        capabilityId: StudioAgentCapabilityId,
        input: Record<string, unknown>,
    ) => {
        if (startupPreferences.studioAgentMode !== 'agent') {
            return {
                success: false,
                capabilityId,
                message: 'Studio Agent is in manual mode. Switch Agent Mode on in settings to let the assistant drive the workflow.',
            };
        }
        if (studioAgentYieldedToManualControl) {
            return {
                success: false,
                capabilityId,
                message: 'Studio Agent yielded to manual navigation. Send a new assistant request to resume agent control.',
            };
        }
        if (!assistantExplicitAgentIntentRef.current) {
            return {
                success: false,
                capabilityId,
                message: 'Studio Agent execution is blocked until you explicitly ask the assistant to use the agent.',
            };
        }
        setStudioAgentAssistantControlActive(true);
        return normalizeStudioAgentResult(
            capabilityId,
            await executeStudioAgent(capabilityId, input),
        );
    }, [
        executeStudioAgent,
        normalizeStudioAgentResult,
        startupPreferences.studioAgentMode,
        studioAgentYieldedToManualControl,
    ]);

    const aiToolExecutor = {
        getStudioAgentStatus: () => getStudioAgentStatusPayload(),
        studioAgentRunProjectWorkflow: async ({
            prompt,
            length,
            mode,
            conceptLimit,
            storyboardLimit,
            includeVideos,
            videoLimit,
        }: {
            prompt?: string;
            length?: ScriptLength;
            mode?: 'fast' | 'slow';
            conceptLimit?: number;
            storyboardLimit?: number;
            includeVideos?: boolean;
            videoLimit?: number;
        }) => {
            const result = await runStudioAgentProjectWorkflow({
                prompt: typeof prompt === 'string' && prompt.trim() ? prompt.trim() : undefined,
                length,
                mode,
                conceptLimit: typeof conceptLimit === 'number' && Number.isFinite(conceptLimit)
                    ? conceptLimit
                    : undefined,
                storyboardLimit: typeof storyboardLimit === 'number' && Number.isFinite(storyboardLimit)
                    ? storyboardLimit
                    : undefined,
                includeVideos: includeVideos === true,
                videoLimit: typeof videoLimit === 'number' && Number.isFinite(videoLimit)
                    ? videoLimit
                    : undefined,
            });
            return {
                success: result.success,
                needsApproval: result.needsApproval,
                taskId: result.taskId,
                message: result.message,
            };
        },
        studioAgentResumeTaskQueue: async () => {
            const result = await resumeStudioAgentTaskQueue({ initiatedByAssistant: true });
            return {
                success: result.success,
                needsApproval: result.needsApproval,
                taskId: result.taskId,
                message: result.message,
            };
        },
        studioAgentWriteProjectScript: async ({
            prompt,
            length,
            mode,
        }: {
            prompt?: string;
            length?: ScriptLength;
            mode?: 'fast' | 'slow';
        }) => {
            const trimmedPrompt = typeof prompt === 'string' ? prompt.trim() : '';
            if (!trimmedPrompt) {
                return { success: false, message: 'Script prompt is required.' };
            }
            const result = await runStudioAgentCapability('write_project_script', {
                prompt: trimmedPrompt,
                length,
                mode,
            });
            return {
                ...result,
                message: `Project Hub > Script: ${result.message}`,
            };
        },
        studioAgentImproveProjectScript: async ({
            instruction,
            targetScore,
            maxPasses,
        }: {
            instruction?: string;
            targetScore?: number;
            maxPasses?: number;
        }) => {
            const result = await runStudioAgentCapability('improve_project_script', {
                instruction: typeof instruction === 'string' && instruction.trim()
                    ? instruction.trim()
                    : undefined,
                targetScore: typeof targetScore === 'number' && Number.isFinite(targetScore)
                    ? targetScore
                    : undefined,
                maxPasses: typeof maxPasses === 'number' && Number.isFinite(maxPasses)
                    ? maxPasses
                    : undefined,
            });
            return {
                ...result,
                message: `Project Hub > Script: ${result.message}`,
            };
        },
        studioAgentNavigateWorkspace: async ({ workspace }: { workspace?: Workspace }) => {
            if (!workspace) {
                return { success: false, message: 'Workspace not specified.' };
            }
            if (!canAccessWorkspace(workspace)) {
                const modeLabel = UI_MODE_META[uiMode].label;
                return { success: false, message: `${workspace} is not available in ${modeLabel} mode.` };
            }
            return runStudioAgentCapability('navigate_workspace', { workspace });
        },
        studioAgentSetProjectPhase: async ({ phase }: { phase?: string }) => {
            if (!phase || !isProjectHubPhase(phase)) {
                return { success: false, message: 'Invalid project phase.' };
            }
            return runStudioAgentCapability('set_project_phase', { phase });
        },
        studioAgentRunDirectorPass: async () => runStudioAgentCapability('run_director_pass', {}),
        studioAgentGenerateProjectConcepts: async ({ limit }: { limit?: number }) => runStudioAgentCapability(
            'generate_project_concepts',
            typeof limit === 'number' && Number.isFinite(limit) ? { limit: Math.max(1, Math.floor(limit)) } : {},
        ),
        studioAgentApplyDirectorTreatment: async () => runStudioAgentCapability('apply_director_treatment', {}),
        studioAgentGenerateEnvironmentAngles: async ({ environmentName }: { environmentName?: string }) => runStudioAgentCapability(
            'generate_environment_angles',
            environmentName ? { environmentName } : {},
        ),
        studioAgentBuildEnvironment3d: async ({ environmentName, engine }: { environmentName?: string; engine?: string }) => runStudioAgentCapability(
            'build_environment_3d',
            { ...(environmentName ? { environmentName } : {}), ...(engine ? { engine } : {}) },
        ),
        studioAgentGenerateStoryboardImages: async ({ limit }: { limit?: number }) => runStudioAgentCapability(
            'generate_storyboard_images',
            typeof limit === 'number' && Number.isFinite(limit) ? { limit: Math.max(1, Math.floor(limit)) } : {},
        ),
        studioAgentGenerateStoryboardVideos: async ({ limit }: { limit?: number }) => runStudioAgentCapability(
            'generate_storyboard_videos',
            typeof limit === 'number' && Number.isFinite(limit) ? { limit: Math.max(1, Math.floor(limit)) } : {},
        ),
        studioAgentSelectTimelineClip: async ({ clipId }: { clipId?: string }) => {
            const resolvedClipId = typeof clipId === 'string' && clipId.trim()
                ? clipId.trim()
                : selectedClipId;
            if (!resolvedClipId) {
                return { success: false, message: 'No clip selected. Pass a clipId or select a clip first.' };
            }
            if (!timelineClips.some((clip) => clip.id === resolvedClipId)) {
                return { success: false, message: `Clip ${resolvedClipId} was not found.` };
            }
            return runStudioAgentCapability('select_timeline_clip', { clipId: resolvedClipId });
        },
        studioAgentResearchWeb: async ({ query, kind }: { query?: string; kind?: 'web' | 'news' | 'image' }) => {
            const trimmedQuery = typeof query === 'string' ? query.trim() : '';
            if (!trimmedQuery) {
                return { success: false, message: 'Research query is required.' };
            }
            return runStudioAgentCapability('research_web', { query: trimmedQuery, kind });
        },
        studioAgentAnalyzeImage: async ({ imageUrl, objective }: { imageUrl?: string; objective?: string }) => {
            const target = resolveAssistantImageUrl(imageUrl);
            if (!target?.imageUrl) {
                return {
                    success: false,
                    message: 'No image target available. Select an image clip, open a storyboard shot with an image, or pass imageUrl.',
                };
            }
            const result = await runStudioAgentCapability('analyze_image_asset', {
                imageUrl: target.imageUrl,
                objective,
            });
            return {
                ...result,
                message: `${target.label}: ${result.message}`,
            };
        },
        studioAgentEditImage: async ({
            imageUrl,
            prompt,
            referenceImageUrl,
        }: {
            imageUrl?: string;
            prompt?: string;
            referenceImageUrl?: string;
        }) => {
            const trimmedPrompt = typeof prompt === 'string' ? prompt.trim() : '';
            if (!trimmedPrompt) {
                return { success: false, message: 'Edit prompt is required.' };
            }
            const target = resolveAssistantImageUrl(imageUrl);
            if (!target?.imageUrl) {
                return {
                    success: false,
                    message: 'No image target available. Select an image clip, open a storyboard shot with an image, or pass imageUrl.',
                };
            }
            const result = await runStudioAgentCapability('edit_image_asset', {
                imageUrl: target.imageUrl,
                prompt: trimmedPrompt,
                referenceImageUrl: typeof referenceImageUrl === 'string' && referenceImageUrl.trim()
                    ? referenceImageUrl.trim()
                    : undefined,
            });
            return {
                ...result,
                message: `${target.label}: ${result.message}`,
            };
        },
        studioAgentRelightImage: async ({ imageUrl, prompt }: { imageUrl?: string; prompt?: string }) => {
            const trimmedPrompt = typeof prompt === 'string' ? prompt.trim() : '';
            if (!trimmedPrompt) {
                return { success: false, message: 'Relight prompt is required.' };
            }
            const target = resolveAssistantImageUrl(imageUrl);
            if (!target?.imageUrl) {
                return {
                    success: false,
                    message: 'No image target available. Select an image clip, open a storyboard shot with an image, or pass imageUrl.',
                };
            }
            const result = await runStudioAgentCapability('relight_image_asset', {
                imageUrl: target.imageUrl,
                prompt: trimmedPrompt,
            });
            return {
                ...result,
                message: `${target.label}: ${result.message}`,
            };
        },
        // A model cannot say yes for the user: something must have been sent since the step asked (audit F-0399).
        approveStudioAgentAction: async () => (modelMayApprove(approvalAskedAtRef.current)
            ? approveStudioAgentAction()
            : { success: false, needsApproval: true, message: 'Not approved: tell the user what is waiting and ask them to answer or press Approve.' }),
        rejectStudioAgentAction: ({ reason }: { reason?: string }) => {
            return rejectStudioAgentAction(reason);
        },
        navigateWorkspace: ({ workspace }: { workspace?: Workspace }) => {
            if (!workspace) {
                return { success: false, message: 'Workspace not specified.' };
            }
            if (!canAccessWorkspace(workspace)) {
                const modeLabel = UI_MODE_META[uiMode].label;
                return { success: false, message: `${workspace} is not available in ${modeLabel} mode.` };
            }
            setActiveWorkspace(workspace, 'assistant tool (navigateWorkspace)');
            return { success: true, message: `Opened ${workspace} workspace.` };
        },
        openSettings: () => {
            setShowSettings(true);
            return { success: true, message: 'Settings opened.' };
        },
        openProjectPicker: async () => {
            await handleLoadProject();
            return { success: true, message: 'Project picker opened.' };
        },
        toggleSnapping: () => {
            setIsSnappingEnabled(prev => !prev);
            return { success: true, message: 'Snapping toggled.' };
        },
        splitClipAtPlayhead: () => {
            if (!selectedClipId) {
                return { success: false, message: 'No clip selected.' };
            }
            handleSplitClip(selectedClipId, playheadPosition);
            return { success: true, message: 'Clip split at playhead.' };
        },
        addTrack: ({ type }: { type?: 'video' | 'audio' }) => {
            if (type !== 'video' && type !== 'audio') {
                return { success: false, message: 'Invalid track type.' };
            }
            setTimelineTracks((prev) => {
                const newTrack = createTimelineTrack(type, prev);
                setActiveTrackId(newTrack.id);
                return [...prev, newTrack];
            });
            return { success: true, message: `${type === 'video' ? 'Video' : 'Audio'} track added.` };
        },
        addTextOverlayToClip: ({ clipIndex, text, fontSize, fontColor, position }: { clipIndex?: number; text: string; fontSize?: number; fontColor?: string; position?: string }) => {
            let targetClipId = selectedClipId;
            if (clipIndex) {
                const videoClips = timelineClips.filter(c => timelineTracks.find(t => t.id === c.trackId)?.type === 'video').sort((a, b) => a.start - b.start);
                const targetClip = videoClips[clipIndex - 1];
                if (!targetClip) return { success: false, reason: `Clip at index ${clipIndex} not found.` };
                targetClipId = targetClip.id;
            }
            if (!targetClipId) return { success: false, reason: 'No clip is selected.' };

            let success = false;
            const newClips = timelineClips.map(clip => {
                if (clip.id === targetClipId) {
                    success = true;
                    const currentConfig = clip.textConfig || { content: '', font: 'Arial', size: 48, color: '#FFFFFF', position: 'center' };
                    const newConfig: any = {
                        content: text,
                        font: currentConfig.font,
                        size: fontSize !== undefined ? fontSize : currentConfig.size,
                        color: fontColor !== undefined ? fontColor : currentConfig.color,
                        position: position ? position : currentConfig.position,
                    };
                    return { ...clip, textConfig: newConfig };
                }
                return clip;
            });

            if (success) {
                setTimelineClips(newClips);
                return { success: true, message: `Applied text overlay.` };
            }
            return { success: false, reason: 'Clip not found.' };
        },
        researchMoodboardFrames: async ({
            query,
            sourceUrls,
            categoryId,
            maxResults,
            extractFrames,
            framesPerVideo,
        }: {
            query?: string;
            sourceUrls?: string[];
            categoryId?: string;
            maxResults?: number;
            extractFrames?: boolean;
            framesPerVideo?: number;
        }) => {
            const trimmedQuery = (query || '').trim();
            const urls = Array.isArray(sourceUrls)
                ? Array.from(new Set(sourceUrls.map((value) => String(value || '').trim()).filter(Boolean)))
                : [];
            const shouldExtractFrames = extractFrames !== false;
            const maxImportCount = Math.min(24, Math.max(1, Math.round(maxResults || 8)));
            const perVideoFrames = Math.min(6, Math.max(1, Math.round(framesPerVideo || 3)));

            if (!trimmedQuery && urls.length === 0) {
                return { success: false, message: 'Provide a query or at least one source URL.' };
            }

            const collected: Array<{
                url: string;
                title?: string;
                sourceUrl?: string;
                sourceLabel?: string;
                sourceType?: 'search' | 'web' | 'video_frame';
                query?: string;
            }> = [];
            const notes: string[] = [];

            if (trimmedQuery) {
                try {
                    const results = await searchWikimediaCommonsImages(trimmedQuery, maxImportCount);
                    collected.push(...results.map((item) => ({
                        url: item.url,
                        title: item.title,
                        sourceUrl: item.sourcePageUrl || item.url,
                        sourceLabel: item.sourceLabel,
                        sourceType: 'search' as const,
                        query: trimmedQuery,
                    })));
                } catch (error) {
                    const message = error instanceof Error ? error.message : 'Image search failed.';
                    notes.push(`Search failed: ${message}`);
                }
            }

            for (const sourceUrl of urls) {
                try {
                    if (shouldExtractFrames && isLikelyVideoUrl(sourceUrl)) {
                        const frames = await extractFramesFromVideoUrl(sourceUrl, perVideoFrames);
                        collected.push(...frames.map((frame) => ({
                            url: frame.url,
                            title: frame.title,
                            sourceUrl: sourceUrl,
                            sourceLabel: frame.sourceLabel,
                            sourceType: 'video_frame' as const,
                        })));
                        continue;
                    }
                    const resolved = await resolveImageFromWebUrl(sourceUrl);
                    if (!resolved) {
                        notes.push(`No image found at: ${sourceUrl}`);
                        continue;
                    }
                    collected.push({
                        url: resolved.url,
                        title: resolved.title,
                        sourceUrl: resolved.sourcePageUrl || sourceUrl,
                        sourceLabel: resolved.sourceLabel,
                        sourceType: 'web',
                    });
                } catch (error) {
                    const message = error instanceof Error ? error.message : 'Import failed.';
                    notes.push(`${sourceUrl}: ${message}`);
                }
            }

            const uniqueByUrl = Array.from(new Map(collected.map((item) => [item.url, item])).values());
            const toImport = uniqueByUrl.slice(0, maxImportCount);
            const added = addMoodboardResearchItems(toImport, categoryId);

            const canOpenMoodboard = canAccessWorkspace('MOODBOARD');
            if (added > 0 && canOpenMoodboard) {
                setActiveWorkspace('MOODBOARD');
            }

            if (added === 0) {
                return {
                    success: false,
                    message: notes.length > 0 ? `No assets imported. ${notes.join(' | ')}` : 'No assets imported.',
                };
            }

            const noteSummary = notes.length > 0 ? ` Notes: ${notes.slice(0, 3).join(' | ')}` : '';
            return {
                success: true,
                message: canOpenMoodboard
                    ? `Imported ${added} moodboard research image(s) to ${categoryId || 'uncategorized'} and opened Moodboard.${noteSummary}`
                    : `Imported ${added} moodboard research image(s) to ${categoryId || 'uncategorized'}.${noteSummary}`,
                added,
                notes,
            };
        },
        getApiSetupStatus: () => {
            const status = {
                gemini: Boolean(localStorage.getItem('gemini_api_key')),
                replicate: Boolean(localStorage.getItem('replicate_api_key')),
                fal: Boolean(localStorage.getItem('fal_api_key')),
                ltx: Boolean(localStorage.getItem('ltx_api_key')),
                xai: Boolean(localStorage.getItem('xai_api_key')),
                elevenlabs: Boolean(localStorage.getItem('elevenlabs_api_key')),
                worldlabs: Boolean(localStorage.getItem('worldlabs_api_key')),
                sonauto: Boolean(localStorage.getItem('sonauto_api_key')),
                sonilo: Boolean(localStorage.getItem('sonilo_api_key')),
                machgen: Boolean(localStorage.getItem('machgen_api_key')),
                unsplash: Boolean(localStorage.getItem('unsplash_access_key')),
            };
            return {
                success: true,
                status,
                links: apiProviderLinks,
                message: `API setup status loaded. Connected: ${Object.entries(status).filter(([, ok]) => ok).map(([name]) => name).join(', ') || 'none'}.`,
            };
        },
        openApiProviderWebsite: ({ provider }: { provider?: keyof typeof apiProviderLinks }) => {
            if (!provider || !apiProviderLinks[provider]) {
                return { success: false, message: 'Unknown provider.' };
            }
            const url = apiProviderLinks[provider];
            window.open(url, '_blank', 'noopener,noreferrer');
            return { success: true, message: `Opened ${provider} API setup page.` };
        },
        runSetupCheck: () => {
            const status = {
                keys: {
                    gemini: Boolean(localStorage.getItem('gemini_api_key')),
                    replicate: Boolean(localStorage.getItem('replicate_api_key')),
                    fal: Boolean(localStorage.getItem('fal_api_key')),
                    ltx: Boolean(localStorage.getItem('ltx_api_key')),
                    xai: Boolean(localStorage.getItem('xai_api_key')),
                    elevenlabs: Boolean(localStorage.getItem('elevenlabs_api_key')),
                    worldlabs: Boolean(localStorage.getItem('worldlabs_api_key')),
                    sonauto: Boolean(localStorage.getItem('sonauto_api_key')),
                    sonilo: Boolean(localStorage.getItem('sonilo_api_key')),
                    machgen: Boolean(localStorage.getItem('machgen_api_key')),
                    unsplash: Boolean(localStorage.getItem('unsplash_access_key')),
                },
                moodboard: (storyBible.categorizedMoodboard?.items?.length || storyBible.moodboard?.length || 0) > 0,
                storyboard: shotPrompts.length >= 3 || shotPrompts.some((shot) => Boolean(shot.imageUrl)),
                firstVideo: shotPrompts.some((shot) => Boolean(shot.videoUrl)),
            };
            const connectedProviders = Object.entries(status.keys)
                .filter(([, connected]) => connected)
                .map(([provider]) => provider);
            const timelineName = projectPath ? projectPath.replace(/[/\\]+$/, '').split(/[/\\]/).pop() || 'Sequence 01' : 'Sequence 01';
            const progress = calculateProjectProgress({
                hasProvider: apiKeyReady || connectedProviders.length > 0,
                referenceCount: Math.max(storyBible.categorizedMoodboard?.items?.length || 0, storyBible.moodboard?.length || 0, references.filter((reference) => Boolean(reference.imageUrl)).length),
                shots: shotPrompts,
                timelineClipCount: timelineClips.length,
                deliveryJobs: getExportState().queue,
                timelineName,
            });
            const missingProviders = Object.entries(status.keys)
                .filter(([, connected]) => !connected)
                .map(([provider]) => provider as keyof typeof apiProviderLinks);

            const lines: string[] = [];
            lines.push(`Connected providers: ${connectedProviders.length > 0 ? connectedProviders.join(', ') : 'none'}.`);
            lines.push(`Moodboard: ${status.moodboard ? 'ok' : 'missing references'}.`);
            lines.push(`Storyboard: ${status.storyboard ? 'ok' : 'missing first shots'}.`);
            lines.push(`Setup readiness: ${progress.setup.percent}% (${progress.setup.completed}/${progress.setup.total}).`);
            lines.push(`Production completion: ${progress.production.percent === null ? 'not measurable' : `${progress.production.percent}% (${progress.production.completed}/${progress.production.total} rendered shots)`}.`);
            lines.push(`Delivery: ${progress.delivery.label}. ${progress.delivery.detail}`);

            if (!status.moodboard) {
                lines.push('Next step: collect references in Moodboard or run assistant moodboard research.');
            }
            if (!status.storyboard) {
                lines.push('Next step: generate first storyboard shots in Project Hub > Storyboard.');
            }
            if (!status.firstVideo) {
                lines.push('Next step: render one shot in Project Hub > Filming.');
            }

            const links = missingProviders.slice(0, 4).map((provider) => ({
                uri: apiProviderLinks[provider],
                title: `${provider} API key page`,
            }));

            if (missingProviders.length > 0) {
                lines.push(`Missing API keys: ${missingProviders.join(', ')}.`);
            }

            return {
                success: true,
                status,
                progress,
                message: lines.join('\n'),
                links,
            };
        },
    };
    const assistantProjectIdRef = useRef(assistantProjectId);
    assistantProjectIdRef.current = assistantProjectId;
    const assertAssistantToolScope = (meta?: { contextId?: string; assistantProjectId?: string }) => {
        const originProjectId = meta?.assistantProjectId || meta?.contextId?.split('::')[0];
        if (originProjectId && originProjectId !== assistantProjectIdRef.current) {
            throw new Error('This Assistant turn belongs to another project. Return to that project to continue or stop the turn.');
        }
    };
    const scopedAiToolExecutor = Object.fromEntries(Object.entries(aiToolExecutor).map(([name, run]) => [
        name,
        (args: Record<string, unknown>, meta?: { contextId?: string; assistantProjectId?: string }) => {
            assertAssistantToolScope(meta);
            return (run as Function)(args);
        },
    ]));

    // External agents (Claude Code, Codex, Claude Desktop, REST scripts) reach the editor through
    // electron/studio-mcp-server.js. The registry stays published while the app runs; executors read
    // the latest state through refs, so changes land in the open project and autosave.
    const projectAgentStateRef = useRef<ProjectAgentState | null>(null);
    projectAgentStateRef.current = {
        storyBible,
        references,
        shotPrompts,
        sceneWall: sceneWallState,
        projectPath,
        projectName,
        activePhase: projectHubActivePhase,
        activeWorkspace,
    };
    const aiToolExecutorRef = useRef(scopedAiToolExecutor);
    aiToolExecutorRef.current = scopedAiToolExecutor;
    const ensureProjectHubAutomationRef = useRef(ensureProjectHubAutomation);
    ensureProjectHubAutomationRef.current = ensureProjectHubAutomation;
    // Whether a project that was never saved holds anything, for the question asked when the window closes.
    // Photo documents are saved in the project folder by themselves. A project written by a newer version is not touched.
    useEffect(() => { void photoDocs.useFolder(projectNewerVersion ? null : projectPath); }, [projectPath, projectNewerVersion]);
    const hasUnsavedWorkRef = useRef<() => boolean>(() => false);
    hasUnsavedWorkRef.current = () => photoEditor.getSnapshot().sessions.length > 0 || hasAddedWork([
        [storyBible, INITIAL_BIBLE], [references, []], [shotPrompts, []], [avatars, []], [mediaItems, []], [timelineClips, []],
        [nodeGraph, null], [designCanvasState, null], [setDesignState, null], [sceneMapState, null], [previsState, null],
        [sceneWallState, null], [worldGenState, null], [cueTimelineState, EMPTY_CUE_TIMELINE_STATE],
        [choreographyState, EMPTY_CHOREOGRAPHY_STATE], [auteurScriptState, EMPTY_AUTEUR_SCRIPT_STATE], [mcpExtras, {}],
    ]);
    const saveProjectAtRef = useRef(saveProjectAt);
    saveProjectAtRef.current = saveProjectAt;
    const projectPathRef = useRef(projectPath);
    useEffect(() => { if (projectPath) late.named(projectPath); }, [late, projectPath]);
    // Read by agent flows that save the open project before switching: a read-only (newer-format) project has nothing to save.
    const projectNewerVersionRef = useRef(projectNewerVersion);
    projectNewerVersionRef.current = projectNewerVersion;
    projectPathRef.current = projectPath;
    // A bulk action (a package import) asks for a save at once. Wait for the render that holds its new state, then save with that
    // render's function, so the imported data is what is written (see handleCreateNewProject for why the ref is needed).
    useEffect(() => {
        const onSaveSoon = async () => {
            await nextPaint();
            await nextPaint();
            if (!projectPathRef.current) return;
            await saveProjectAtRef.current(undefined, { throwOnError: false });
        };
        window.addEventListener(SAVE_SOON_EVENT, onSaveSoon);
        return () => window.removeEventListener(SAVE_SOON_EVENT, onSaveSoon);
    }, []);
    // The Bulk queue and the batch checkpoints belong to the open project and are kept in its folder (projectQueueFiles.ts).
    useEffect(() => {
        let cancelled = false;
        const folder = projectPath;
        void (async () => {
            // A run that is going belongs to the project that started it: stop it before the queue changes hands.
            if (getBulkRunState() !== 'idle') stopBulkQueue();
            if (!folder) {
                setCheckpointMirror(null);
                await bindBulkQueueToProject(null);
                return;
            }
            const io = {
                read: (relativePath: string) => readProjectMetaFile(folder, relativePath),
                write: async (relativePath: string, text: string) => { await writeProjectMetaFile(folder, relativePath, text); },
            };
            await bindBulkQueueToProject(folder, io);
            const mirror = await attachCheckpointFile(io, typeof window !== 'undefined' ? window.localStorage : null);
            if (cancelled) return;
            setCheckpointMirror(mirror.save);
            window.dispatchEvent(new Event(CHECKPOINTS_LOADED_EVENT));
        })().catch((error) => console.warn('[queue] could not attach the project queue:', error instanceof Error ? error.message : error));
        return () => { cancelled = true; };
    }, [projectPath]);
    // A bulk change (an import, an agent's edits) keeps the saved project as an earlier version first (at most one per reason every 5 minutes).
    useEffect(() => {
        const onSnapshot = (event: Event) => {
            const reason = (event as CustomEvent<SnapshotRequest>).detail?.reason || 'manual';
            const folder = projectPathRef.current;
            if (!folder) return;
            void snapshotProjectNow(folder, reason, 5 * 60 * 1000).catch(() => undefined);
        };
        window.addEventListener(SNAPSHOT_EVENT, onSnapshot);
        return () => window.removeEventListener(SNAPSHOT_EVENT, onSnapshot);
    }, []);
    useEffect(() => {
        // A stale duplicate services/projectService.ts outside src/ declares its own narrower
        // Window.electron global, which this repo's tsconfig (no "include") compiles alongside
        // this file and merges with — hence the cast, same workaround used elsewhere in this
        // file for the same pre-existing conflict.
        const api = (window as any).electron?.app as
            | {
                onBeforeClose: (cb: () => void) => () => void;
                confirmReadyToClose: () => void;
                stillClosing?: () => void;
                cancelClose?: () => void;
                askClose?: (payload: { message: string; detail: string }) => Promise<CloseAnswer>;
            }
            | undefined;
        if (!api) return;
        let closing = false;
        return api.onBeforeClose(() => {
            if (closing) return;
            closing = true;
            // The desktop app closes by itself after a few seconds of silence; a long save and the question below are not silence.
            api.stillClosing?.();
            const heartbeat = window.setInterval(() => api.stillClosing?.(), 2000);
            void (async () => {
                let outcome: 'close' | 'stay' = 'close';
                try {
                    outcome = await decideClose({
                        folder: projectPathRef.current,
                        readOnly: Boolean(projectNewerVersionRef.current),
                        hasWork: () => hasUnsavedWorkRef.current(),
                        save: async () => Boolean(await saveProjectAtRef.current(undefined, { throwOnError: false })),
                        ask: async (reason) => (await api.askClose?.(reason === 'save-failed'
                            ? { message: 'The project could not be saved.', detail: 'Closing now loses the changes since the last save.' }
                            : { message: 'This project has not been saved.', detail: 'Closing now loses everything in it.' })) ?? 'close',
                    });
                } finally {
                    window.clearInterval(heartbeat);
                    closing = false;
                    if (outcome === 'close') await lateRef.current?.flush();
                    if (outcome === 'close') await photoDocs.flush();
                    if (outcome === 'close') api.confirmReadyToClose();
                    else api.cancelClose?.();
                }
            })();
        });
    }, []);
    const loadProjectRef = useRef(handleLoadProject);
    loadProjectRef.current = handleLoadProject;
    const closeProjectRef = useRef(handleCloseProject);
    closeProjectRef.current = handleCloseProject;
    closeProjectForDeleteRef.current = handleCloseProject;
    const resetReferencesRef = useRef(resetReferences);
    resetReferencesRef.current = resetReferences;
    const resetMediaItemsRef = useRef(resetMediaItems);
    resetMediaItemsRef.current = resetMediaItems;
    const resetTimelineClipsRef = useRef(resetTimelineClips);
    resetTimelineClipsRef.current = resetTimelineClips;
    const toggleSceneWallFeatureRef = useRef(toggleSceneWallFeature);
    toggleSceneWallFeatureRef.current = toggleSceneWallFeature;
    const projectAgentExecutor = useMemo(() => createProjectAgentExecutor({
        getState: () => projectAgentStateRef.current as ProjectAgentState,
        setStoryBible: (update) => setStoryBible(update),
        setReferences: (update) => setReferencesWithHistory(update),
        setShotPrompts: (update) => setShotPromptsWithHistory(update),
        setSceneWall: (update) => setSceneWallState(update),
        setSceneWallEnabled: (enabled) => toggleSceneWallFeatureRef.current(enabled),
        openPhase: async (phase) => {
            setActiveWorkspace('PROJECT', 'project agent (openPhase)');
            await nextPaint();
            setProjectHubRequestedPhase(phase);
            for (let attempt = 0; attempt < 40; attempt += 1) {
                if (projectHubActivePhaseRef.current === phase) return;
                await nextPaint();
            }
            throw new Error(`Could not open the ${phase} project phase.`);
        },
        automation: (phase) => ensureProjectHubAutomationRef.current(phase),
        settle: async () => { await nextPaint(); await nextPaint(); },
        knownLookIds: async () => (await import('./data/styleData')).STYLE_PRESETS.map((style) => style.id),
        builtInLooks: async () => (await import('./data/styleData')).STYLE_PRESETS.map((style) => ({ id: style.id, label: style.label, group: style.group })),
        libraryLooks: async () => (await import('./services/libraryStylePresets')).loadLibraryLookSource(),
        saveProject: async (folderPath, name) => {
            const result = await saveProjectAtRef.current(folderPath, { name, throwOnError: true });
            if (!result) throw new Error('The project was not saved.');
            return result;
        },
        saveProjectAs: async (folderPath, name) => {
            const result = await saveProjectAtRef.current(folderPath, { name, throwOnError: true, asNew: true });
            if (!result) throw new Error('The project was not saved.');
            return result;
        },
        openProject: async (folderPath) => {
            if (projectAgentStateRef.current?.projectPath && !projectNewerVersionRef.current) await saveProjectAtRef.current(undefined, { throwOnError: true });
            await loadProjectRef.current(folderPath);
            for (let attempt = 0; attempt < 40 && projectAgentStateRef.current?.projectPath !== folderPath; attempt += 1) await nextPaint();
            if (projectAgentStateRef.current?.projectPath !== folderPath) throw new Error(`Could not open ${folderPath}.`);
        },
        newProject: async () => {
            // Save the open project first (closing cancels the autosave timer), then start empty.
            if (projectAgentStateRef.current?.projectPath && !projectNewerVersionRef.current) await saveProjectAtRef.current(undefined, { throwOnError: true });
            closeProjectRef.current();
            resetStoryBible(INITIAL_BIBLE);
            resetReferencesRef.current([]);
            resetMediaItemsRef.current([]);
            resetTimelineClipsRef.current([]);
            setTimelineTracks(INITIAL_TRACKS);
            setActiveTrackId(INITIAL_TRACKS[0]?.id || null);
            setWaveformCache({});
            await nextPaint();
            await nextPaint();
        },
        loadImage: loadImageAsJpeg,
        measureFrame: measureImageFrame,
        readTextFile: window.electron?.project?.readFile
            ? async (filePath) => new TextDecoder('utf-8').decode(await window.electron!.project!.readFile!({ filePath }))
            : undefined,
        listFolder: (window.electron as any)?.mediaBrowse?.listDir
            ? async (folderPath) => {
                const listing = await (window.electron as any).mediaBrowse.listDir({ dirPath: folderPath });
                if (!listing?.ok) throw new Error(listing?.error || `Could not read ${folderPath}.`);
                return listing.entries as Array<{ name: string; path: string; isDir: boolean; size: number }>;
            }
            : undefined,
    }), [setReferencesWithHistory, setShotPromptsWithHistory]);

    // Projects page: run the selected projects one after another without asking (see useAutonomousRun).
    const autonomousRun = useAutonomousRun(() => ({
        tools: projectAgentExecutor,
        getState: () => projectAgentStateRef.current as ProjectAgentState,
    }));

    // With the desktop app the Projects page starts runs in the background, so their project can be opened and edited (plan 109).
    const remoteAutonomous = useRemoteAutonomous(() => projectAgentStateRef.current?.projectPath || null);
    const inBackground = Boolean((window as any).electron?.runs);

    // The project as it stands and how to put parts of it back: for background runs and for undoing an assistant turn.
    const currentParts = () => ({ storyBible, references, shotPrompts, mediaItems, timelineClips, timelineTracks, sequenceMarkers, moduleExtras: mcpExtras, usageLedger });
    const replaceProjectParts = (parts: Record<string, any>, changed: string[]) => {
        const set: Record<string, (value: any) => void> = {
            storyBible: setStoryBible, references: setReferences, shotPrompts: setShotPrompts, mediaItems: setMediaItems, timelineClips: setTimelineClips,
            timelineTracks: setTimelineTracks, sequenceMarkers: setSequenceMarkers, moduleExtras: setMcpExtras, usageLedger: setUsageLedger,
        };
        changed.forEach((part) => { if (set[part] && parts[part] !== undefined) set[part](parts[part]); });
    };
    setAssistantHost({ projectId: assistantProjectId, tools: scopedAiToolExecutor as any, parts: currentParts, replaceParts: replaceProjectParts });

    useBackgroundRuns({
        projectPath, shotPrompts, references, mediaItems, usageLedger, setShotPrompts, setReferences, setMediaItems, setUsageLedger,
        save: async () => Boolean(await saveProjectAt(undefined, { throwOnError: false })),
        openProject: async (folder) => Boolean(await handleLoadProject(folder, { skipSaveCurrent: true })),
        showPage: async (page) => { await ensureProjectHubAutomation(page); },
        tidyShots: (shots) => reconcileShotTracking(normalizeShotPromptList(shots)),
        agent: () => ({ tools: projectAgentExecutor, getState: () => projectAgentStateRef.current as ProjectAgentState }),
        parts: currentParts,
        replaceParts: replaceProjectParts,
    });

    // The newest state of the autonomous run, for the Series page's season run, which waits for a project to finish (plan 108).
    const autonomousSnapshotRef = useRef(autonomousRun.snapshot);
    autonomousSnapshotRef.current = autonomousRun.snapshot;
    const seriesBridgeRef = useRef<SeriesProject | null>(null);
    /** The folders of the season run's background run, for its Resume, Stop and "waiting for you" line. */
    const seasonPathsRef = useRef<string[]>([]);
    const autonomousHoldRef = useRef(autonomousRun.holdReason);
    autonomousHoldRef.current = autonomousRun.holdReason;

    // Show what an external agent is doing in the Activity center while it works ("Claude Code · Writing shots").
    useEffect(() => {
        const running = new Map<string, ReturnType<typeof startTask>>();
        const unsubscribe = onStudioConnectActivity((event) => {
            if (!event.callId) return;
            if (event.phase === 'start') {
                running.set(event.callId, startTask({ label: `${event.client || 'Agent'} · ${describeAgentTool(event.tool)}`, kind: 'agent', provider: event.client || 'agent', message: 'Working…' }));
                return;
            }
            const task = running.get(event.callId);
            running.delete(event.callId);
            if (!task) return;
            if (event.ok) task.complete();
            else task.fail(new Error(event.error || 'Failed'));
        });
        return () => {
            unsubscribe();
            for (const task of running.values()) task.complete();
        };
    }, []);
    // Set design: scene commands shared by the workspace UI and agents (setdesign_* tools, published via collectStudioTools).
    useSetDesignAppBridge({
        scene: setDesignState,
        setScene: setSetDesignState,
        projectKey: projectPath,
        addMedia: (item) => setMediaItems(prev => [...prev, item]),
        applyToShot: handleApplySetDesignSnapshotToShot,
        getReferences: () => projectAgentStateRef.current?.references || [],
        getShots: () => projectAgentStateRef.current?.shotPrompts || [],
        setReferences: (update) => setReferencesWithHistory(update),
        setActiveWorkspace,
    });
    // ---- MCP tool context: latest project state + write actions for src/mcp tool modules.
    const mcpStateRef = useRef<StudioState | null>(null);
    const mcpNormalizeRef = useRef(normalizeClipTiming);
    mcpNormalizeRef.current = normalizeClipTiming;
    mcpStateRef.current = {
        activeWorkspace,
        timelineClips,
        timelineTracks,
        mediaItems,
        playheadPosition,
        selectedClipId,
        projectPath,
        // Keys: src/mcp/projectExtras.ts (project fields) + module data in mcpExtras (compositions, soundMix …).
        extras: {
            ...mcpExtras,
            apiKeyReady,
            markers: sequenceMarkers,
            storyBible,
            references,
            shotPrompts,
            reviewData,
            namingTemplates,
            sceneMap: sceneMapState,
            designCanvas: designCanvasState,
            nodeGraph,
            worldGen: worldGenState,
            avatars,
            setDesign: setDesignState,
            analysis: { videoUrl: analysisVideoUrl, scriptText: analysisScriptText, result: analysisResult },
            uiMode,
            isDirector,
            allowedWorkspaces,
        },
    };
    useEffect(() => {
        setWorkspaceGate((workspace) => (allowedWorkspaces.includes(workspace) ? null
            : `The ${workspace} page is not available in the current UI mode (${uiMode}), so this tool cannot run. Switch with workspace_set_ui_mode (e.g. "pro") and try again.`));
        return () => setWorkspaceGate(null);
    }, [allowedWorkspaces, uiMode]);
    const mcpAnalysisVideoUrlRef = useRef(analysisVideoUrl);
    mcpAnalysisVideoUrlRef.current = analysisVideoUrl;
    const [mcpModuleRevision, setMcpModuleRevision] = useState(0);
    useEffect(() => subscribeStudioToolModules(() => setMcpModuleRevision((value) => value + 1)), []);
    const mcpContextRef = useRef<StudioToolContext>({
        getState: () => mcpStateRef.current as StudioState,
        actions: {
            setActiveWorkspace: (workspace) => setActiveWorkspace(workspace, 'editor tool call (workspace_open or another tool)'),
            updateClip: (clip) => setTimelineClips((prev) => prev.map((entry) => (entry.id === clip.id ? mcpNormalizeRef.current(clip) : entry))),
            setTimelineClips: (clips) => setTimelineClips(clips.map((clip) => mcpNormalizeRef.current(clip))),
            setTimelineTracks: (tracks) => setTimelineTracks(tracks),
            addMediaItem: (item) => setMediaItems((prev) => (prev.some((entry) => entry.id === item.id) ? prev : [...prev, item])),
            setPlayhead: (seconds) => setPlayheadPosition(Math.max(0, seconds)),
            selectClip: (clipId) => setSelectedClipId(clipId),
            setExtra: (key, value) => {
                // Keep the ref current so a second read in the same tool call sees the write.
                const state = mcpStateRef.current;
                if (state) state.extras = { ...state.extras, [key]: value };
                switch (key) {
                    case 'markers': setSequenceMarkers(normalizeMarkers(value)); break;
                    case 'storyBible': setStoryBible(value as StoryBible); break;
                    case 'shotPrompts': setShotPrompts(value as ShotPrompt[]); break;
                    case 'reviewData': setReviewData(value as ReviewData); break;
                    case 'namingTemplates': setNamingTemplates(value as NamingTemplate[]); break;
                    case 'sceneMap': setSceneMapState(value as SceneMapState | null); break;
                    case 'designCanvas': setDesignCanvasState(value as DesignCanvasState | null); break;
                    case 'nodeGraph': setNodeGraph(value as NodeGraphState | null); break;
                    case 'worldGen': setWorldGenState(value as WorldGenerationState | null); break;
                    case 'avatars': setAvatars(value as AvatarProfile[]); break;
                    case 'references': setReferences(value as ReferenceItem[]); break;
                    case 'uiMode': setUiMode(value as UIMode); break;
                    case 'setDesign': setSetDesignState((prev) => ({ ...(prev || buildDefaultSetDesignState()), ...(value as Partial<SetDesignState>) })); break;
                    case 'analysis': {
                        const next = value as AnalysisExtra;
                        if (next.videoUrl !== mcpAnalysisVideoUrlRef.current) setAnalysisVideoFile(null);
                        setAnalysisVideoUrl(next.videoUrl);
                        setAnalysisScriptText(next.scriptText);
                        setAnalysisResult(next.result);
                        break;
                    }
                    default: setMcpExtras((prev) => ({ ...prev, [key]: value }));
                }
            },
        },
    });

    const studioToolSignature = assistantTools.map((tool) => tool.name).join('|');
    useEffect(() => {
        const executor: Record<string, Function> = {};
        for (const tool of assistantTools) {
            const name = tool.name || '';
            executor[name] = (args: Record<string, unknown>, meta?: { source?: string; contextId?: string }) => {
                assertAssistantToolScope(meta);
                // Asking Claude or Codex to drive the studio is the explicit request the Studio Agent waits for.
                if (meta?.source && name.startsWith('studioAgent')) assistantExplicitAgentIntentRef.current = true;
                return (aiToolExecutorRef.current as Record<string, Function>)[name]?.(args);
            };
        }
        for (const [name, run] of Object.entries(projectAgentExecutor)) {
            executor[name] = async (args: Record<string, unknown>, meta?: { contextId?: string }) => {
                assertAssistantToolScope(meta);
                // Project tools that spend need the person's yes like every other paid tool (audit F-0037). "check: true" only counts.
                if (PAID_PROJECT_TOOLS.has(name) && args?.check !== true) {
                    const gate = await gatePaidTool(name, { countedInside: true });
                    if (!gate.ok) return { ok: false, message: gate.message, ...(gate.approval ? { approval: gate.approval } : {}) };
                }
                return (run as Function)(args);
            };
        }
        const moduleTools = collectStudioTools(() => mcpContextRef.current);
        for (const [name, run] of Object.entries(moduleTools.executor)) {
            // Let state written by the previous tool call commit before the next one reads it.
            executor[name] = async (args: Record<string, unknown>, meta?: { contextId?: string }) => { assertAssistantToolScope(meta); await nextPaint(); return run(args); };
        }
        return registerStudioTools([...assistantTools, ...PROJECT_AGENT_TOOL_DECLARATIONS, ...moduleTools.declarations] as FunctionDeclaration[], executor);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [studioToolSignature, projectAgentExecutor, mcpModuleRevision]);

    const [apiKeysRevision, setApiKeysRevision] = useState(0);
    const hasAnyApiKeyConfigured = useMemo(() => hasAnyLocalApiKey(), [
        apiKeyReady,
        showSettings,
        apiKeysRevision,
    ]);

    const completeOnboarding = (markCompleted: boolean, options?: { connected?: boolean }) => {
        if (markCompleted) {
            localStorage.setItem(ONBOARDING_COMPLETED_KEY, 'true');
        }
        setShowOnboarding(false);

        // Do not push Settings at someone whose local setup can already generate.
        if (!hasAnyLocalApiKey() && !options?.connected) {
            setSettingsPopup(true);
            setShowSettings(true);
        }

        if (startupPreferences.autoOpenAssistant) {
            window.setTimeout(() => setIsAssistantVisible(true), 180);
        }
    };

    const planLabel = (() => {
        if (isElectron) return 'Desktop';
        if (!billingStatus) return 'Free';
        if (billingStatus.mode === 'trial') {
            const end = billingStatus.trial_ends_at ? new Date(billingStatus.trial_ends_at) : null;
            if (end && end.getTime() > Date.now()) {
                const daysLeft = Math.max(0, Math.ceil((end.getTime() - Date.now()) / (1000 * 60 * 60 * 24)));
                return `Trial · ${daysLeft}d`;
            }
            return 'Trial ended';
        }
        if (billingStatus.mode === 'byo' || billingStatus.plan_id === 'byo') return 'Lifetime BYOK';
        if (billingStatus.mode?.startsWith('hosted')) return 'Hosted Credits';
        return billingStatus.plan_id ? billingStatus.plan_id : 'Free';
    })();

    const creditBalance =
        typeof billingStatus?.credit_balance_cents === 'number'
            ? billingStatus.credit_balance_cents / 100
            : null;

    const trialEndsAt = billingStatus?.trial_ends_at ? new Date(billingStatus.trial_ends_at) : null;
    const trialExpired =
        billingStatus?.mode === 'trial' &&
        Boolean(trialEndsAt && trialEndsAt.getTime() <= Date.now());
    const isHostedPlan = billingStatus?.mode?.startsWith('hosted');
    const lowCredits =
        isHostedPlan && typeof creditBalance === 'number' && creditBalance > 0 && creditBalance <= 2;
    const creditsExhausted =
        isHostedPlan && typeof creditBalance === 'number' && creditBalance <= 0;
    const blockForBilling =
        !isElectron && (trialExpired || creditsExhausted);
    const effectiveCostRates =
        costSettings.rates && costSettings.rates.length > 0
            ? costSettings.rates
            : DEFAULT_COST_SETTINGS.rates;
    setPriceRates(effectiveCostRates);
    const isByokMode =
        isElectron ||
        billingStatus?.mode === 'byo' ||
        billingStatus?.plan_id === 'byo' ||
        billingStatus?.plan_id === 'byok';
    const estimateTtsMinutes = (text: string): number => {
        const chars = (text || '').trim().length;
        if (chars <= 0) return 0.2;
        return Math.max(0.2, Math.min(8, chars / 900));
    };
    const buildModalPricing = (opts: {
        provider: CostRate['provider'];
        kind: CostRate['kind'];
        model?: string;
        units?: number;
        detail?: string;
    }): PricingResult | null => {
        const estimate = estimateGenerationCost({
            rates: effectiveCostRates,
            provider: opts.provider,
            kind: opts.kind,
            model: opts.model,
            units: opts.units,
        });
        if (!estimate) return null;
        return {
            mode: isByokMode ? 'byok' : 'hosted',
            hostedUsd: estimate.hostedUsd,
            byokUsd: estimate.providerUsd,
            credits: estimate.credits,
            units: estimate.units,
            unitLabel: estimate.unitLabel,
            detail: opts.detail || `Estimated for ${formatUnitSummary(estimate.units, estimate.unitLabel)}.`,
            provider: opts.provider,
            kind: opts.kind,
            model: opts.model,
        };
    };

    const validateHostedGeneration = useCallback(async (opts: {
        provider: UsageProvider;
        kind: UsageKind;
        model?: string;
        units?: number;
        credits?: number;
    }) => {
        if (isElectron || isByokMode) return { ok: true as const };
        if (!isHostedPlan) return { ok: true as const };

        const requiredCredits =
            typeof opts.credits === 'number'
                ? Math.max(1, Math.ceil(opts.credits))
                : 0;
        const currentBalanceCents =
            typeof billingStatus?.credit_balance_cents === 'number'
                ? billingStatus.credit_balance_cents
                : null;

        if (
            requiredCredits > 0 &&
            currentBalanceCents !== null &&
            currentBalanceCents < requiredCredits
        ) {
            return {
                ok: false as const,
                message: `Insufficient hosted credits. Need ${requiredCredits}, available ${currentBalanceCents}.`,
            };
        }

        if (!teamId) {
            return { ok: true as const };
        }

        const client = getSupabase();
        if (!client) return { ok: true as const };

        const { data } = await client.auth.getSession();
        const token = data.session?.access_token;
        if (!token) return { ok: true as const };

        const response = await fetch('/api/usage/record', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
                teamId,
                dryRun: true,
                entry: {
                    provider: opts.provider,
                    kind: opts.kind,
                    model: opts.model,
                    units: opts.units || 1,
                },
            }),
        });

        const payload = await response.json().catch(() => null);
        if (payload && typeof payload.balanceCents === 'number') {
            setBillingStatus((prev) =>
                prev
                    ? { ...prev, credit_balance_cents: payload.balanceCents }
                    : prev,
            );
        }

        if (!response.ok || payload?.blocked) {
            return {
                ok: false as const,
                message: payload?.message || payload?.error || 'Hosted generation blocked due to billing guardrail.',
            };
        }

        return { ok: true as const };
    }, [billingStatus?.credit_balance_cents, isByokMode, isElectron, isHostedPlan, teamId]);

    useEffect(() => {
        try {
            window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, sidebarCollapsed ? 'true' : 'false');
        } catch {
            // ignore storage failures
        }
    }, [sidebarCollapsed]);

    // Surface the activity drawer automatically when the Studio Agent needs attention.
    const studioAgentNeedsAttention =
        Boolean(studioAgentState.pendingApproval)
        || studioAgentState.status === 'awaiting_approval'
        || studioAgentState.status === 'error';
    useEffect(() => {
        if (studioAgentNeedsAttention) {
            setActivityDrawerOpen(true);
        }
    }, [studioAgentNeedsAttention]);

    useEffect(() => {
        const handleShellShortcut = (event: KeyboardEvent) => {
            const target = event.target as HTMLElement | null;
            const isTyping = Boolean(target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable));
            if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
            if (event.key === '\\' && !isTyping) {
                event.preventDefault();
                setSidebarCollapsed((value) => !value);
            } else if (event.shiftKey && !isTyping && /^[1-8]$/.test(event.key)) {
                const page = POST_PAGES[Number(event.key) - 1];
                if (page) {
                    event.preventDefault();
                    setActiveWorkspace(page.id);
                }
            } else if (event.key === ',' && !event.shiftKey) {
                event.preventDefault();
                setShowSettings(true);
            }
        };
        window.addEventListener('keydown', handleShellShortcut);
        return () => window.removeEventListener('keydown', handleShellShortcut);
    }, []);

    // --- Render ---

    if (!user) {
        if (isElectron) {
            return <AuthScreen onLogin={handleLogin} />;
        }
        if (authStatus === 'checking') {
            return (
                <div className="flex h-screen w-full items-center justify-center bg-surface text-fg-muted">
                    Checking session...
                </div>
            );
        }
        return (
            <StudioLogin
                onLogin={async (email) => {
                    await loginWithEmail(email);
                }}
                onProviderLogin={async (provider) => {
                    await loginWithProvider(provider);
                }}
                onRefresh={refreshWebUser}
            />
        );
    }

    const renderSettings = (page: boolean) => (
        <ApiKeyModal
                    key={settingsRequest}
                    initialSection={settingsSection}
                    page={page}
                    onKeySelected={() => {
                        setApiKeyReady(true);
                        setShowSettings(false);
                        setSettingsPopup(false);
                    }}
                    onClose={() => { setShowSettings(false); setSettingsPopup(false); }}
                    shortcuts={shortcuts}
                    onUpdateShortcuts={setShortcuts}
                    autosaveSettings={autosaveSettings}
                    onUpdateAutosaveSettings={setAutosaveSettings}
                    startupPreferences={startupPreferences}
                    onUpdateStartupPreferences={setStartupPreferences}
                    onRestartOnboarding={() => {
                        localStorage.removeItem(ONBOARDING_COMPLETED_KEY);
                        setShowSettings(false);
                        setShowOnboarding(true);
                    }}
                />
    );

    // The rail layout swaps the sidebar; both take the same props.
    const SidebarComponent = designLayout === 'single' ? SingleSidebar : designLayout === 'rail' ? VividSidebar : AppSidebar;

    const renderWorkspace = () => {
        const commonProps = {
            mediaItems,
            timelineClips,
            timelineTracks,
            activeTrackId,
            selectedClipId,
            selectedClip: timelineClips.find(c => c.id === selectedClipId) || null,
            selectedMedia: selectedClipId ? mediaItems.find(m => m.id === timelineClips.find(c => c.id === selectedClipId)?.mediaId) || null : null,
            playheadPosition,
            isSnappingEnabled,
            waveformCache,
            trimMode: editTrimMode,
            onAddMedia: handleAddMedia,
            onAddToTimeline: handleAddToTimeline,
            onImportLibraryAsset: handleImportLibraryAsset,
            onDropLibraryAsset: handleDropLibraryAsset,
            onCreateTextClip: createStandaloneTextClip,
            onSelectClip: setSelectedClipId,
            onUpdateClip: updateClip,
            onBatchUpdateClips: updateBatchClips,
            onTrimModeChange: setEditTrimMode,
            onThreePointEdit: handleThreePointEdit,
            onSwitchWorkspace: setActiveWorkspace,
            canAccessWorkspace,
            projectName: projectName || storyBible.title || null,
            currentProjectPath: projectPath,
            scriptText: storyBible.script || null,
            storyContext: [storyBible.logline, storyBible.plotBeats, storyBible.productionGuidelines].filter(Boolean).join('\n\n') || null,
            analysisResult,
            shotPrompts,
            recentProjects,
            lastAgentApplyBatch,
            canUndoLastAgentApply,
            onPreviewEditPlan: previewEditPlan,
            onApplyEditPlan: applyEditPlan,
            onUndoLastAgentApply: undoLastAgentApply,
            onRunAgentReviewPass: runAgentReviewPass,
            onGenerateSubtitlesFromClip: generateSubtitleClipsFromClip,
            onApplyTitleMotionPreset: applyTitleMotionPresetToClip,
            onToggleTitleAutoContrast: toggleTitleAutoContrast,
            onUpdateSubtitleClipContent: updateSubtitleClipContent,
            onSplitSubtitleClip: splitSubtitleClip,
            onMergeSubtitleClip: mergeSubtitleClip,
            onUpdateClipFilters: updateClipFilters,
            onApplyCSSEffect: (effect: EffectType) => {
                if (!selectedClipId) return;
                applyCssEffectToClip(selectedClipId, effect);
            },
            onApplyEffectStack: (stackId: string) => {
                if (!selectedClipId) {
                    notify('Select a clip first.');
                    return;
                }
                applyEffectStackToClip(selectedClipId, stackId);
            },
            onApplyTransition: (clipId: string, transitionType: TransitionType) => {
                const transitionDef = TRANSITIONS.find(t => t.id === transitionType);
                const duration = transitionDef ? transitionDef.duration : 1.0;
                const transitionObj = { type: transitionType, duration };
                setTimelineClips(timelineClips.map(c => c.id === clipId ? { ...c, transitionOut: transitionObj } : c));
            },
            onApplyAIEffect: async (effect: Effect) => {
                if (
                    !selectedClipId &&
                    effect.id !== EffectType.VEOGEN &&
                    effect.id !== EffectType.IMAGEN_GEN &&
                    effect.id !== EffectType.TTSGEN &&
                    effect.id !== EffectType.GEMINI_3_PRO_IMAGE &&
                    effect.id !== EffectType.REPLICATE_FLUX &&
                    effect.id !== EffectType.REPLICATE_SEEDREAM &&
                    effect.id !== EffectType.OMNI_HUMAN &&
                    effect.id !== EffectType.WAN_ANIMATE_REPLACE &&
                    effect.id !== EffectType.WAN_IMAGE_TO_VIDEO &&
                    effect.id !== EffectType.KLING_26 &&
                    effect.id !== EffectType.KLING_MOTION_CONTROL
                ) {
                    notify("Please select a clip first.");
                    return;
                }
                if (effect.id === EffectType.VEOGEN) {
                    setModalConfig({
                        title: 'Generate Video (Gemini Omni)',
                        description: 'Create 720p videos from text prompts.',
                        fields: [
                            { name: 'prompt', label: 'Prompt', type: 'textarea', required: true },
                            {
                                name: 'aspectRatio', label: 'Aspect Ratio', type: 'select', options: [
                                    { value: '16:9', label: 'Landscape (16:9)' },
                                    { value: '9:16', label: 'Portrait (9:16)' }
                                ], defaultValue: '16:9'
                            },
                            {
                                name: 'seconds', label: 'Length', type: 'select', options: OMNI_DURATIONS.map((value) => ({ value: String(value), label: `${value} s` })), defaultValue: '5'
                            },
                            {
                                name: 'model', label: 'Model', type: 'select', options: [
                                    { value: GEMINI_MODEL.video, label: 'Gemini Omni Flash' }
                                ], defaultValue: GEMINI_MODEL.video
                            }
                        ],
                        estimate: {
                            label: 'Token Budget (Gemini Omni)',
                            compute: (values) => {
                                const multiplier = values.model === 'veo-3.1-generate-preview' ? 1.4 : 1;
                                return buildCostEstimate(values.prompt || '', TOKEN_BUDGETS.video, multiplier);
                            }
                        },
                        pricing: {
                            label: 'Generation Cost',
                            compute: (values) =>
                                buildModalPricing({
                                    provider: 'gemini',
                                    kind: 'video',
                                    model: GEMINI_MODEL.video,
                                    units: omniSeconds(Number(values.seconds) || 5),
                                    detail: `A clip of ${omniSeconds(Number(values.seconds) || 5)} seconds.`,
                                }),
                        }
                    });
                    setModalSubmitHandler(() => async (values: any) => {
                        setModalConfig(null);
                        const multiplier = values.model === 'veo-3.1-generate-preview' ? 1.4 : 1;
                        const estimate = buildCostEstimate(values.prompt || '', TOKEN_BUDGETS.video, multiplier);
                        if (estimate.severity === 'high') {
                            const proceed = await confirmAction(
                                `High cost warning: ${estimate.adjustedTokens || estimate.tokens} tokens vs budget ${estimate.budget}. Continue?`
                            );
                            if (!proceed) return;
                        }
                        try {
                            const item = await generateVideoWithVeo(values.prompt, (msg) => console.log(msg), values.aspectRatio || '16:9', undefined, values.model, undefined, undefined, undefined, Number(values.seconds) || 5);
                            setMediaItems(p => [...p, item]);
                        } catch (e) { handleAIError(e); }
                    });
                } else if (effect.id === EffectType.REPLICATE_FLUX) {
                    setModalConfig({
                        title: 'Generate Image (Flux)',
                        description: 'Generate high-quality images using Flux on Replicate.',
                        fields: [
                            { name: 'prompt', label: 'Prompt', type: 'textarea', required: true },
                            {
                                name: 'aspectRatio', label: 'Aspect Ratio', type: 'select', options: [
                                    { value: '16:9', label: 'Landscape (16:9)' },
                                    { value: '1:1', label: 'Square (1:1)' },
                                    { value: '9:16', label: 'Portrait (9:16)' }
                                ], defaultValue: '16:9'
                            }
                        ],
                        pricing: {
                            label: 'Generation Cost',
                            compute: () =>
                                buildModalPricing({
                                    provider: 'replicate',
                                    kind: 'image',
                                    model: 'black-forest-labs/flux-1.1-pro',
                                    units: 1,
                                }),
                        }
                    });
                    setModalSubmitHandler(() => async (values: any) => {
                        setModalConfig(null);
                        try {
                            const item = await generateImageWithFlux(values.prompt, values.aspectRatio);
                            setMediaItems(p => [...p, item]);
                        } catch (e) { handleAIError(e); }
                    });
                } else if (effect.id === EffectType.REPLICATE_SEEDREAM) {
                    setModalConfig({
                        title: 'Generate Image (Seedream 4.5)',
                        description: 'Generate images using Seedream 4.5 on Replicate.',
                        fields: [
                            { name: 'prompt', label: 'Prompt', type: 'textarea', required: true },
                            {
                                name: 'aspectRatio', label: 'Aspect Ratio', type: 'select', options: [
                                    { value: '16:9', label: 'Landscape (16:9)' },
                                    { value: '1:1', label: 'Square (1:1)' },
                                    { value: '9:16', label: 'Portrait (9:16)' },
                                    { value: '4:3', label: 'Standard (4:3)' },
                                    { value: '3:4', label: 'Portrait (3:4)' }
                                ], defaultValue: '16:9'
                            },
                            {
                                name: 'size', label: 'Size', type: 'select', options: [
                                    { value: '2K', label: '2K' },
                                    { value: '4K', label: '4K' }
                                ], defaultValue: '2K'
                            }
                        ],
                        pricing: {
                            label: 'Generation Cost',
                            compute: (values) =>
                                buildModalPricing({
                                    provider: 'replicate',
                                    kind: 'image',
                                    model: 'bytedance/seedream-4.5',
                                    units: values.size === '4K' ? 1.5 : 1,
                                    detail: values.size === '4K' ? '4K output usually costs more than 2K.' : undefined,
                                }),
                        }
                    });
                    setModalSubmitHandler(() => async (values: any) => {
                        setModalConfig(null);
                        try {
                            const item = await generateImageWithSeedream(values.prompt, values.aspectRatio, values.size);
                            setMediaItems(p => [...p, item]);
                        } catch (e) { handleAIError(e); }
                    });
                } else if (effect.id === EffectType.REPLICATE_FLUX_EDIT) {
                    const currentMedia = selectedClipId ? mediaItems.find(m => m.id === timelineClips.find(c => c.id === selectedClipId)?.mediaId) : null;
                    if (!currentMedia || currentMedia.type !== 'image') {
                        notify("Please select an image clip first to use Flux Edit.");
                        return;
                    }
                    setModalConfig({
                        title: 'Edit Image (Flux)',
                        description: 'Edit this image using text instructions.',
                        fields: [
                            { name: 'prompt', label: 'Instruction', type: 'textarea', required: true, defaultValue: 'Make it cyberpunk style' },
                        ],
                        pricing: {
                            label: 'Generation Cost',
                            compute: () =>
                                buildModalPricing({
                                    provider: 'replicate',
                                    kind: 'edit',
                                    model: 'black-forest-labs/flux-fill-dev',
                                    units: 1,
                                }),
                        }
                    });
                    setModalSubmitHandler(() => async (values: any) => {
                        setModalConfig(null);
                        try {
                            const response = await fetch(currentMedia.url);
                            const blob = await response.blob();
                            const base64 = await fileToBase64(new File([blob], "src", { type: blob.type }));
                            const item = await editImageWithFlux(values.prompt, { base64, mimeType: blob.type });
                            setMediaItems(p => [...p, item]);
                        } catch (e) { handleAIError(e); }
                    });
                } else if (effect.id === EffectType.REPLICATE_QWEN_EDIT) {
                    const currentMedia = selectedClipId ? mediaItems.find(m => m.id === timelineClips.find(c => c.id === selectedClipId)?.mediaId) : null;
                    if (!currentMedia || currentMedia.type !== 'image') {
                        notify("Please select an image clip first to use Qwen Edit.");
                        return;
                    }
                    setModalConfig({
                        title: 'Edit Image (Qwen)',
                        description: 'Edit this image using Qwen Image Edit.',
                        fields: [
                            { name: 'prompt', label: 'Instruction', type: 'textarea', required: true, defaultValue: 'Replace the background with a modern studio' },
                            {
                                name: 'aspectRatio', label: 'Aspect Ratio', type: 'select', options: [
                                    { value: 'match_input_image', label: 'Match Input' },
                                    { value: '16:9', label: '16:9' },
                                    { value: '9:16', label: '9:16' },
                                    { value: '4:3', label: '4:3' },
                                    { value: '3:4', label: '3:4' },
                                    { value: '1:1', label: '1:1' }
                                ], defaultValue: 'match_input_image'
                            }
                        ],
                        pricing: {
                            label: 'Generation Cost',
                            compute: () =>
                                buildModalPricing({
                                    provider: 'replicate',
                                    kind: 'edit',
                                    model: 'qwen/qwen-image-edit-2511',
                                    units: 1,
                                }),
                        }
                    });
                    setModalSubmitHandler(() => async (values: any) => {
                        setModalConfig(null);
                        try {
                            const response = await fetch(currentMedia.url);
                            const blob = await response.blob();
                            const base64 = await fileToBase64(new File([blob], "src", { type: blob.type }));
                            const item = await editImageWithQwen(values.prompt, { base64, mimeType: blob.type }, { aspectRatio: values.aspectRatio });
                            setMediaItems(p => [...p, item]);
                        } catch (e) { handleAIError(e); }
                    });
                } else if (effect.id === EffectType.REPLICATE_UPSCALER) {
                    const currentMedia = selectedClipId ? mediaItems.find(m => m.id === timelineClips.find(c => c.id === selectedClipId)?.mediaId) : null;
                    if (!currentMedia || currentMedia.type !== 'image') {
                        notify("Please select an image clip first to upscale.");
                        return;
                    }
                    if (!(await confirmAction("Upscale this image (4x) using Clarity/Real-ESRGAN?", { confirmLabel: 'Upscale' }))) return;

                    try {
                        const response = await fetch(currentMedia.url);
                        const blob = await response.blob();
                        const base64 = await fileToBase64(new File([blob], "src", { type: blob.type }));
                        const item = await upscaleImage({ base64, mimeType: blob.type });
                        setMediaItems(p => [...p, item]);
                    } catch (e) { handleAIError(e); }

                } else if (effect.id === EffectType.IMAGEN_GEN) {
                    setModalConfig({
                        title: 'Generate Image (Nano Banana 3)',
                        description: 'Create high-quality AI images.',
                        fields: [
                            { name: 'prompt', label: 'Prompt', type: 'textarea', required: true },
                            {
                                name: 'aspectRatio', label: 'Aspect Ratio', type: 'select', options: [
                                    { value: '16:9', label: 'Cinematic (16:9)' },
                                    { value: '9:16', label: 'Mobile (9:16)' },
                                    { value: '4:3', label: 'Classic TV (4:3)' },
                                    { value: '3:4', label: 'Portrait (3:4)' },
                                    { value: '1:1', label: 'Square (1:1)' }
                                ], defaultValue: '16:9'
                            }
                        ],
                        estimate: {
                            label: 'Token Budget (Nano Banana 3)',
                            compute: (values) => buildCostEstimate(values.prompt || '', TOKEN_BUDGETS.image),
                        },
                        pricing: {
                            label: 'Generation Cost',
                            compute: () =>
                                buildModalPricing({
                                    provider: 'gemini',
                                    kind: 'image',
                                    model: GEMINI_MODEL.image3,
                                    units: 1,
                                }),
                        }
                    });
                    setModalSubmitHandler(() => async (values: any) => {
                        setModalConfig(null);
                        const estimate = buildCostEstimate(values.prompt || '', TOKEN_BUDGETS.image);
                        if (estimate.severity === 'high') {
                            const proceed = await confirmAction(
                                `High cost warning: ${estimate.adjustedTokens || estimate.tokens} tokens vs budget ${estimate.budget}. Continue?`
                            );
                            if (!proceed) return;
                        }
                        try { const item = await generateImageWithNanoBanana3(values.prompt, values.aspectRatio); setMediaItems(p => [...p, item]); } catch (e) { handleAIError(e); }
                    });
                } else if (effect.id === EffectType.GEMINI_3_PRO_IMAGE) {
                    setModalConfig({
                        title: 'Generate Image (Gemini 3 Pro)',
                        description: 'Create high-quality images with size control.',
                        fields: [
                            { name: 'prompt', label: 'Prompt', type: 'textarea', required: true },
                            {
                                name: 'aspectRatio', label: 'Aspect Ratio', type: 'select', options: [
                                    { value: '16:9', label: 'Landscape (16:9)' },
                                    { value: '9:16', label: 'Portrait (9:16)' },
                                    { value: '4:3', label: 'Standard (4:3)' },
                                    { value: '3:4', label: 'Portrait (3:4)' },
                                    { value: '1:1', label: 'Square (1:1)' }
                                ], defaultValue: '16:9'
                            },
                            {
                                name: 'imageSize', label: 'Image Size', type: 'select', options: [
                                    { value: '1K', label: '1K' },
                                    { value: '2K', label: '2K' },
                                    { value: '4K', label: '4K' }
                                ], defaultValue: '1K'
                            }
                        ],
                        estimate: {
                            label: 'Token Budget (Gemini)',
                            compute: (values) => {
                                const sizeMultiplier = values.imageSize === '4K' ? 1.6 : values.imageSize === '2K' ? 1.3 : 1;
                                return buildCostEstimate(values.prompt || '', TOKEN_BUDGETS.image, sizeMultiplier);
                            },
                        },
                        pricing: {
                            label: 'Generation Cost',
                            compute: (values) => {
                                const sizeMultiplier = values.imageSize === '4K' ? 1.6 : values.imageSize === '2K' ? 1.3 : 1;
                                return buildModalPricing({
                                    provider: 'gemini',
                                    kind: 'image',
                                    model: 'gemini-3-pro-image',
                                    units: sizeMultiplier,
                                    detail: values.imageSize === '1K' ? undefined : `${values.imageSize} render has higher compute cost.`,
                                });
                            },
                        }
                    });
                    setModalSubmitHandler(() => async (values: any) => {
                        setModalConfig(null);
                        const sizeMultiplier = values.imageSize === '4K' ? 1.6 : values.imageSize === '2K' ? 1.3 : 1;
                        const estimate = buildCostEstimate(values.prompt || '', TOKEN_BUDGETS.image, sizeMultiplier);
                        if (estimate.severity === 'high') {
                            const proceed = await confirmAction(
                                `High cost warning: ${estimate.adjustedTokens || estimate.tokens} tokens vs budget ${estimate.budget}. Continue?`
                            );
                            if (!proceed) return;
                        }
                        try {
                            const item = await generateImageWithGemini3Pro(values.prompt, values.aspectRatio, values.imageSize);
                            setMediaItems(p => [...p, item]);
                        } catch (e) {
                            handleAIError(e);
                        }
                    });
                } else if (effect.id === EffectType.TTSGEN) {
                    setModalConfig({
                        title: 'TTS',
                        description: 'Generate speech with Gemini or ElevenLabs.',
                        fields: [
                            { name: 'prompt', label: 'Text', type: 'textarea', required: true },
                            {
                                name: 'provider', label: 'Provider', type: 'select', options: [
                                    { value: 'gemini', label: 'Gemini (Flash TTS)' },
                                    { value: 'elevenlabs', label: 'ElevenLabs' }
                                ], defaultValue: 'gemini'
                            },
                            { name: 'voiceId', label: 'ElevenLabs Voice ID', type: 'text', defaultValue: 'JBFqnCBsd6RMkjVDRZzb' },
                            { name: 'modelId', label: 'ElevenLabs Model ID', type: 'text', defaultValue: 'eleven_multilingual_v2' },
                            { name: 'outputFormat', label: 'ElevenLabs Output Format', type: 'text', defaultValue: 'mp3_44100_128' }
                        ],
                        pricing: {
                            label: 'Generation Cost',
                            compute: (values) => {
                                const provider = values.provider === 'elevenlabs' ? 'elevenlabs' : 'gemini';
                                const model =
                                    provider === 'elevenlabs'
                                        ? (values.modelId || 'eleven_multilingual_v2')
                                        : 'gemini-3.8-flash-tts';
                                return buildModalPricing({
                                    provider,
                                    kind: 'audio',
                                    model,
                                    units: estimateTtsMinutes(values.prompt || ''),
                                    detail: 'Speech duration is estimated from text length.',
                                });
                            },
                        }
                    });
                    setModalSubmitHandler(() => async (v: any) => {
                        setModalConfig(null);
                        try {
                            const item = v.provider === 'elevenlabs'
                                ? await generateSpeechWithElevenLabs(v.prompt, {
                                    voiceId: v.voiceId,
                                    modelId: v.modelId,
                                    outputFormat: v.outputFormat
                                })
                                : await generateSpeechWithTTS(v.prompt);
                            setMediaItems(p => [...p, item]);
                        } catch (e) { handleAIError(e); }
                    });
                } else if (effect.id === EffectType.OMNI_HUMAN) {
                    if (avatars.length === 0) {
                        notify('No avatars found. Create one in the Avatar workspace first.');
                        return;
                    }
                    setModalConfig({
                        title: 'Avatar Video (OmniHuman)',
                        description: 'Generate a talking avatar from a reference image and audio (<= 15s recommended).',
                        fields: [
                            { name: 'avatarId', label: 'Avatar', type: 'select', options: avatars.map(a => ({ value: a.id, label: a.name })), defaultValue: avatars[0].id },
                            { name: 'audio', label: 'Audio File', type: 'file', required: true, accept: 'audio/*' }
                        ],
                        pricing: {
                            label: 'Generation Cost',
                            compute: () =>
                                buildModalPricing({
                                    provider: 'replicate',
                                    kind: 'video',
                                    model: 'bytedance/omni-human',
                                    units: 8,
                                    detail: 'Estimated for an 8 second talking avatar clip.',
                                }),
                        }
                    });
                    setModalSubmitHandler(() => async (values: any) => {
                        setModalConfig(null);
                        try {
                            const avatar = avatars.find(a => a.id === values.avatarId);
                            if (!avatar?.imageUrl) {
                                notify('Selected avatar has no reference image.');
                                return;
                            }
                            const audioFile = values.audio as File | undefined;
                            if (!audioFile) {
                                notify('Please select an audio file.');
                                return;
                            }
                            const imagePayload = await urlToImagePayload(avatar.imageUrl);
                            const audioPayload = await fileToPayload(audioFile);
                            const item = await generateVideoWithOmniHuman(imagePayload, audioPayload);
                            setMediaItems(p => [...p, item]);
                        } catch (e) { handleAIError(e); }
                    });
                } else if (effect.id === EffectType.WAN_ANIMATE_REPLACE) {
                    if (avatars.length === 0) {
                        notify('No avatars found. Create one in the Avatar workspace first.');
                        return;
                    }
                    setModalConfig({
                        title: 'Avatar Replace (Wan Animate)',
                        description: 'Replace a character in the video using your avatar image.',
                        fields: [
                            { name: 'avatarId', label: 'Avatar', type: 'select', options: avatars.map(a => ({ value: a.id, label: a.name })), defaultValue: avatars[0].id },
                            { name: 'video', label: 'Video to Replace', type: 'file', required: true, accept: 'video/*' },
                            { name: 'likeness', label: 'Who is in the video?', type: 'select', options: [{ value: '', label: 'Choose' }, ...LIKENESS_ANSWERS.map((entry) => ({ value: entry.id, label: entry.label }))], defaultValue: '' },
                            { name: 'likenessPerson', label: 'Name of the person who agreed (only when a person agreed)', type: 'text' },
                            {
                                name: 'resolution', label: 'Resolution', type: 'select', options: [
                                    { value: '720', label: '720p' },
                                    { value: '480', label: '480p' }
                                ], defaultValue: '720'
                            },
                            { name: 'fps', label: 'FPS', type: 'text', defaultValue: '24' },
                            {
                                name: 'refertNum', label: 'Reference Frames', type: 'select', options: [
                                    { value: '1', label: '1' },
                                    { value: '5', label: '5' }
                                ], defaultValue: '1'
                            },
                            {
                                name: 'mergeAudio', label: 'Merge Audio', type: 'select', options: [
                                    { value: 'true', label: 'Yes' },
                                    { value: 'false', label: 'No' }
                                ], defaultValue: 'true'
                            },
                            {
                                name: 'goFast', label: 'Go Fast', type: 'select', options: [
                                    { value: 'true', label: 'Yes' },
                                    { value: 'false', label: 'No' }
                                ], defaultValue: 'true'
                            }
                        ],
                        pricing: {
                            label: 'Generation Cost',
                            compute: () =>
                                buildModalPricing({
                                    provider: 'replicate',
                                    kind: 'video',
                                    model: 'wan-video/wan-2.2-animate-replace',
                                    units: 5,
                                    detail: 'Estimated for a 5 second replace clip.',
                                }),
                        }
                    });
                    setModalSubmitHandler(() => async (values: any) => {
                        setModalConfig(null);
                        try {
                            const avatar = avatars.find(a => a.id === values.avatarId);
                            if (!avatar?.imageUrl) {
                                notify('Selected avatar has no reference image.');
                                return;
                            }
                            const videoFile = values.video as File | undefined;
                            if (!videoFile) {
                                notify('Please select a video file.');
                                return;
                            }
                            const likeness = checkLikeness(values.likeness, String(values.likenessPerson || ''));
                            if (!likeness.ok) {
                                notify(likeness.message ?? 'Say who is in the video first.');
                                return;
                            }
                            const imagePayload = await urlToImagePayload(avatar.imageUrl);
                            const videoPayload = await fileToPayload(videoFile);
                            const item = await generateVideoWithWanAnimateReplace(videoPayload, imagePayload, {
                                consent: likeness.consent,
                                resolution: values.resolution === '480' ? '480' : '720',
                                fps: Number(values.fps) || 24,
                                refertNum: values.refertNum === '5' ? 5 : 1,
                                mergeAudio: values.mergeAudio !== 'false',
                                goFast: values.goFast !== 'false',
                            });
                            setMediaItems(p => [...p, item]);
                        } catch (e) { handleAIError(e); }
                    });
                } else if (effect.id === EffectType.WAN_IMAGE_TO_VIDEO) {
                    if (avatars.length === 0) {
                        notify('No avatars found. Create one in the Avatar workspace first.');
                        return;
                    }
                    setModalConfig({
                        title: 'Animate Image (Wan 2.2)',
                        description: 'Animate your avatar image into motion.',
                        fields: [
                            { name: 'avatarId', label: 'Avatar', type: 'select', options: avatars.map(a => ({ value: a.id, label: a.name })), defaultValue: avatars[0].id },
                            { name: 'prompt', label: 'Prompt', type: 'textarea', required: true },
                            {
                                name: 'resolution', label: 'Resolution', type: 'select', options: [
                                    { value: '720p', label: '720p' },
                                    { value: '480p', label: '480p' }
                                ], defaultValue: '720p'
                            },
                            { name: 'fps', label: 'FPS', type: 'text', defaultValue: '16' },
                            { name: 'numFrames', label: 'Frames', type: 'text', defaultValue: '81' },
                            {
                                name: 'interpolate', label: 'Interpolate Output', type: 'select', options: [
                                    { value: 'false', label: 'No' },
                                    { value: 'true', label: 'Yes' }
                                ], defaultValue: 'false'
                            }
                        ],
                        pricing: {
                            label: 'Generation Cost',
                            compute: (values) => {
                                const fps = Number(values.fps) || 16;
                                const numFrames = Number(values.numFrames) || 81;
                                const durationSeconds = Math.max(1, numFrames / Math.max(1, fps));
                                return buildModalPricing({
                                    provider: 'replicate',
                                    kind: 'video',
                                    model: 'wan-video/wan-2.2-i2v-fast',
                                    units: durationSeconds,
                                });
                            },
                        }
                    });
                    setModalSubmitHandler(() => async (values: any) => {
                        setModalConfig(null);
                        try {
                            const avatar = avatars.find(a => a.id === values.avatarId);
                            if (!avatar?.imageUrl) {
                                notify('Selected avatar has no reference image.');
                                return;
                            }
                            const imagePayload = await urlToImagePayload(avatar.imageUrl);
                            const item = await generateVideoWithWanI2V(values.prompt, imagePayload, {
                                resolution: values.resolution === '480p' ? '480p' : '720p',
                                fps: Number(values.fps) || 16,
                                numFrames: Number(values.numFrames) || 81,
                                interpolate: values.interpolate === 'true',
                            });
                            setMediaItems(p => [...p, item]);
                        } catch (e) { handleAIError(e); }
                    });
                } else if (effect.id === EffectType.KLING_26) {
                    setModalConfig({
                        title: 'Generate Video (Kling 2.6)',
                        description: 'Text-to-video or image-to-video with cinematic output.',
                        fields: [
                            { name: 'prompt', label: 'Prompt', type: 'textarea', required: true },
                            { name: 'negativePrompt', label: 'Negative Prompt', type: 'text', defaultValue: '' },
                            {
                                name: 'aspectRatio', label: 'Aspect Ratio', type: 'select', options: [
                                    { value: '16:9', label: '16:9' },
                                    { value: '9:16', label: '9:16' },
                                    { value: '1:1', label: '1:1' }
                                ], defaultValue: '16:9'
                            },
                            {
                                name: 'duration', label: 'Duration (s)', type: 'select', options: [
                                    { value: '5', label: '5' },
                                    { value: '10', label: '10' }
                                ], defaultValue: '5'
                            },
                            {
                                name: 'generateAudio', label: 'Generate Audio', type: 'select', options: [
                                    { value: 'true', label: 'Yes' },
                                    { value: 'false', label: 'No' }
                                ], defaultValue: 'true'
                            },
                            { name: 'startImage', label: 'Start Image (optional)', type: 'file', required: false, accept: 'image/*' }
                        ],
                        pricing: {
                            label: 'Generation Cost',
                            compute: (values) =>
                                buildModalPricing({
                                    provider: 'replicate',
                                    kind: 'video',
                                    model: 'kwaivgi/kling-v2.6',
                                    units: values.duration === '10' ? 10 : 5,
                                }),
                        }
                    });
                    setModalSubmitHandler(() => async (values: any) => {
                        setModalConfig(null);
                        try {
                            const startImageFile = values.startImage as File | undefined;
                            const startImagePayload = startImageFile ? await fileToPayload(startImageFile) : undefined;
                            const item = await generateVideoWithKling26(values.prompt, {
                                negativePrompt: values.negativePrompt || '',
                                aspectRatio: values.aspectRatio || '16:9',
                                duration: values.duration === '10' ? 10 : 5,
                                generateAudio: values.generateAudio !== 'false',
                                startImage: startImagePayload,
                            });
                            setMediaItems(p => [...p, item]);
                        } catch (e) { handleAIError(e); }
                    });
                } else if (effect.id === EffectType.KLING_MOTION_CONTROL) {
                    if (avatars.length === 0) {
                        notify('No avatars found. Create one in the Avatar workspace first.');
                        return;
                    }
                    setModalConfig({
                        title: 'Motion Control (Kling 2.6)',
                        description: 'Drive avatar motion with a video reference.',
                        fields: [
                            { name: 'avatarId', label: 'Avatar', type: 'select', options: avatars.map(a => ({ value: a.id, label: a.name })), defaultValue: avatars[0].id },
                            { name: 'prompt', label: 'Prompt', type: 'textarea', required: true },
                            { name: 'video', label: 'Motion Video', type: 'file', required: true, accept: 'video/*' },
                            {
                                name: 'mode', label: 'Mode', type: 'select', options: [
                                    { value: 'std', label: 'Standard' },
                                    { value: 'pro', label: 'Pro' }
                                ], defaultValue: 'std'
                            },
                            {
                                name: 'keepOriginalSound', label: 'Keep Original Sound', type: 'select', options: [
                                    { value: 'true', label: 'Yes' },
                                    { value: 'false', label: 'No' }
                                ], defaultValue: 'true'
                            },
                            {
                                name: 'characterOrientation', label: 'Character Orientation', type: 'select', options: [
                                    { value: 'image', label: 'Image' },
                                    { value: 'video', label: 'Video' }
                                ], defaultValue: 'image'
                            }
                        ],
                        pricing: {
                            label: 'Generation Cost',
                            compute: () =>
                                buildModalPricing({
                                    provider: 'replicate',
                                    kind: 'video',
                                    model: 'kwaivgi/kling-v2.6-motion-control',
                                    units: 5,
                                    detail: 'Estimated for a 5 second motion transfer.',
                                }),
                        }
                    });
                    setModalSubmitHandler(() => async (values: any) => {
                        setModalConfig(null);
                        try {
                            const avatar = avatars.find(a => a.id === values.avatarId);
                            if (!avatar?.imageUrl) {
                                notify('Selected avatar has no reference image.');
                                return;
                            }
                            const videoFile = values.video as File | undefined;
                            if (!videoFile) {
                                notify('Please select a motion video.');
                                return;
                            }
                            const imagePayload = await urlToImagePayload(avatar.imageUrl);
                            const videoPayload = await fileToPayload(videoFile);
                            const item = await generateVideoWithKlingMotionControl(values.prompt, imagePayload, videoPayload, {
                                mode: values.mode === 'pro' ? 'pro' : 'std',
                                keepOriginalSound: values.keepOriginalSound !== 'false',
                                characterOrientation: values.characterOrientation === 'video' ? 'video' : 'image',
                            });
                            setMediaItems(p => [...p, item]);
                        } catch (e) { handleAIError(e); }
                    });
                }
            },
            onApplyNativeEffect: (effect: Effect, value: string) => {
                if (effect.id === EffectType.NATIVE_SOLID_COLOR) {
                    const canvas = document.createElement('canvas'); canvas.width = 1280; canvas.height = 720;
                    const ctx = canvas.getContext('2d'); if (ctx) {
                        ctx.fillStyle = value; ctx.fillRect(0, 0, 1280, 720);
                        const newItem = { id: `solid-${Date.now()}`, name: `Solid ${value}`, type: 'image' as const, url: canvas.toDataURL(), source: 'generated' as const, duration: 5 };
                        setMediaItems(p => [...p, newItem]);
                    }
                    return;
                }

                if (!selectedClipId) return;

                if (effect.id === EffectType.TEXT) {
                    if (!selectedClipId) {
                        createStandaloneTextClip();
                        return;
                    }
                    setTimelineClips(timelineClips.map((clip) => (
                        clip.id !== selectedClipId
                            ? clip
                            : {
                                ...clip,
                                textConfig: clip.textConfig
                                    ? undefined
                                    : {
                                        content: 'Text Overlay',
                                        font: 'Arial',
                                        size: 56,
                                        color: '#FFFFFF',
                                        position: 'center',
                                    },
                            }
                    )));
                    return;
                }

                if (effect.id === EffectType.CHROMA_KEY) {
                    setTimelineClips(timelineClips.map((clip) => (
                        clip.id !== selectedClipId
                            ? clip
                            : {
                                ...clip,
                                chromaKey: clip.chromaKey
                                    ? undefined
                                    : { color: '#00ff00', tolerance: 0.35 },
                            }
                    )));
                }
            },
            onPlayheadUpdate: setPlayheadPosition,
            onSnappingToggle: () => setIsSnappingEnabled(!isSnappingEnabled),
            onSplitClip: handleSplitClip,
            onUpdateClipTransition: updateClipTransition,
            onUpdateTextConfig: updateTextConfig,
            onUpdateClipTransform: updateClipTransform,
            onUpdateClipSpeed: (clipId: string, speed: number) => setTimelineClips(timelineClips.map(c => c.id === clipId ? { ...c, speed, duration: c.duration } : c)),
            onUpdateChromaKeyConfig: updateChromaKeyConfig,
            apiKeyReady,
            onAddTrack: (type: 'video' | 'audio') => {
                // Created outside the updater so the caller gets the id (e.g. to move a clip onto the new track).
                const newTrack = createTimelineTrack(type, timelineTracks);
                setTimelineTracks((prev) => [...prev, { ...createTimelineTrack(type, prev), id: newTrack.id }]);
                setActiveTrackId(newTrack.id);
                return newTrack.id;
            },
            onRemoveTrack: (trackId: string) => {
                setTimelineTracks((prev) => {
                    const next = prev.filter((track) => track.id !== trackId);
                    if (activeTrackId === trackId) {
                        setActiveTrackId(next[0]?.id || null);
                    }
                    return next;
                });
            },
            onUpdateTrack: (trackId: string, updates: Partial<Omit<TimelineTrack, 'id' | 'type'>>) =>
                setTimelineTracks((prev) => prev.map((t) => t.id === trackId ? { ...t, ...updates } : t)),
            onSetActiveTrack: setActiveTrackId,
            isPlaying,
            onTogglePlayback: togglePlayback,
            onDeleteClip: () => { if (selectedClipId) { deleteClipFromTimeline(selectedClipId); } },
            onRippleDeleteClip: () => { if (selectedClipId) { deleteClipFromTimeline(selectedClipId, { ripple: true }); } },
            onDropMedia: handleDropMedia,
            onDropEffectOnClip: (clipId: string, effect: EffectType) => applyCssEffectToClip(clipId, effect),
            onDropEffectStackOnClip: (clipId: string, stackId: string) => applyEffectStackToClip(clipId, stackId),
            onSmartFill: handleSmartFill,
        };

        // The project's own AI chat, opened from "AI Chat" above the numbered steps. Only one
        // assistant panel may be live at a time (each streams agent output into the conversation),
        // so while the popup is open this one steps aside.
        const projectChatPanel = isAssistantVisible ? (
            <div className="project-hub__chat-busy">The assistant is open in the popup. Close the popup to chat here.</div>
        ) : (
            <AIAssistant
                apiKeyReady={apiKeyReady}
                tools={assistantTools}
                toolExecutor={scopedAiToolExecutor}
                context={assistantContext}
                onUserTurnStart={handleAssistantTurnStart}
                prefill={assistantPrefill}
                surface="embedded"
                projectId={assistantProjectId}
                projectPath={projectPath}
                projectLabel={projectName || storyBible.title || 'Untitled project'}
                onConversationContextChange={handleAssistantConversationContextChange}
                agentControl={(
                        <StudioAgentStrip
                            state={studioAgentState}
                            activeTask={activeStudioAgentTask}
                            approvalBundle={studioAgentApprovalBundle}
                            selectedClipId={selectedClipId}
                            showQuickActions={false}
                            mode={startupPreferences.studioAgentMode}
                            approvalMode={startupPreferences.studioAgentApprovalMode}
                            yielded={studioAgentYieldedToManualControl}
                            yieldReason={studioAgentYieldReason}
                            originLabel={`${projectName || storyBible.title || 'Untitled project'} · ${assistantActiveThread.title}`}
                            onExecute={executeStudioAgent}
                            onResumeTaskQueue={resumeStudioAgentFromUi}
                            onApprovePending={approveStudioAgentAction}
                            onRejectPending={() => rejectStudioAgentAction()}
                            onYield={yieldStudioAgentToManual}
                            onStop={stopStudioAgentRun}
                            onModeChange={handleStudioAgentModeChange}
                            onApprovalModeChange={handleStudioAgentApprovalModeChange}
                            controlActive={studioAgentAssistantControlActive}
                        />
                )}
            />
        );

        const renderProjectHub = (teamMode: boolean) => (
            <ProjectHubWorkspace
                        key={projectOwner.id}
                        chatPanel={teamMode ? undefined : projectChatPanel}
                        teamMode={teamMode}
                        storyBible={storyBible}
                        setStoryBible={ownedSetters.setStoryBible}
                        projectPath={projectPath}
                        projectName={projectName}
                        onRunAutonomous={(paths) => { void (inBackground ? remoteAutonomous.run(paths) : autonomousRun.run(paths)); }}
                        onSendPicturesToUpscale={sendPicturesToUpscale}
                        projectSync={projectSync}
                        setProjectSync={setProjectSync}
                        projectCollaboration={projectCollaboration}
                        setProjectCollaboration={ownedSetters.setProjectCollaboration}
                        syncStatus={projectSyncStatus}
                        activeProfileName={activeProfile?.name || user?.name || ''}
                        onReloadProject={handleReloadProject}
                        onPushToCloud={() => {
                            if (projectPath && typeof window !== 'undefined' && window.electron?.project) {
                                pushProjectToCloud(projectPath);
                            }
                        }}
                        onPullFromCloud={() => {
                            if (typeof window !== 'undefined' && window.electron?.project) {
                                pullProjectFromCloud();
                            }
                        }}
                        shotPrompts={shotPrompts}
                        timelineClipCount={timelineClips.length}
                        studioContext={mcpContextRef.current}
                        setShotPrompts={ownedSetters.setShotPrompts}
                        onRoughCutReady={async (newMedia) => {
                            if (!newMedia.length) return;
                            // Clips from an earlier export: filming a shot again and exporting again swaps its clip.
                            const earlierClips = earlierRoughCutClips(timelineClips);
                            const sameShots = newMedia.filter((media) => earlierClips.has(roughCutShotOf(media.id) ?? -1));
                            if (sameShots.length > 0) {
                                const replace = await confirmAction(
                                    `The Timeline already has clips from an earlier export (${earlierClips.size} shot${earlierClips.size === 1 ? '' : 's'}).

Replace the clip of ${sameShots.length === 1 ? 'the shot' : `each of the ${sameShots.length} shots`} you are exporting with the new one? The clips after it move to close the gap, and a text card on it follows. Trims and effects on a replaced clip are not kept. Everything else stays.

Or add the new clips after the last one?`,
                                    { title: 'Export to Timeline', confirmLabel: 'Replace those clips', cancelLabel: 'Add after' },
                                );
                                if (replace) {
                                    const result = replaceRoughCutClips(timelineClips, mediaItems, newMedia);
                                    setMediaItems(result.mediaItems);
                                    setTimelineClips(result.clips);
                                    notify(`${result.replaced.length} clip${result.replaced.length === 1 ? '' : 's'} replaced${result.added.length ? `, ${result.added.length} added` : ''}.`, { tone: 'success' });
                                    setActiveWorkspace('EDIT');
                                    return;
                                }
                            }
                            const track = resolveTimelineTrackForMedia(newMedia[0]);
                            if (!track) return;
                            setMediaItems(previous => [...previous, ...newMedia]);
                            setTimelineClips(previous => {
                                let cursor = previous.filter(clip => clip.trackId === track.id)
                                    .reduce((end, clip) => Math.max(end, clip.end), 0);
                                const stamp = Date.now();
                                const clips = newMedia.map((media, index) => {
                                    const duration = Math.max(MIN_TIMELINE_CLIP_DURATION, media.duration || 5);
                                    const clip = normalizeClipTiming({
                                        id: `rough-cut-${stamp}-${index}`, mediaId: media.id, trackId: track.id,
                                        start: cursor, end: cursor + duration, duration, speed: 1,
                                        sourceIn: 0, sourceOut: duration, effect: null,
                                    });
                                    cursor += duration;
                                    return clip;
                                });
                                return [...previous, ...clips];
                            });
                            setActiveTrackId(track.id);
                            setActiveWorkspace('EDIT');
                        }}
                        apiKeyReady={apiKeyReady}
                        setApiKeyReady={setApiKeyReady}
                        mediaItems={mediaItems}
                        setMediaItems={ownedSetters.setMediaItems}
                        references={references}
                        setReferences={ownedSetters.setReferences}
                        recentProjects={recentProjects}
                        onOpenProjectPicker={() => handleLoadProject()}
                        onCreateNewProject={handleCreateNewProject}
                        onOpenSettings={() => setShowSettings(true)}
                        onOpenWorkspace={setActiveWorkspace}
                        canUseSceneWall={sceneWallFeatureAvailable}
                        sceneWallEnabled={sceneWallEnabled}
                        sceneWallState={sceneWallState}
                        onChangeSceneWallState={setSceneWallState}
                        onToggleSceneWallFeature={toggleSceneWallFeature}
                        onBuildSceneWallFromContext={(sourceName) => buildSceneWallFromCurrentProject(sourceName || 'Project Context')}
                        collaborativeLocks={activeCollaborativeLocks}
                        requestedPhase={projectHubRequestedPhase}
                        onBindStudioAutomation={(bindings) => {
                            projectHubAutomationRef.current = bindings;
                        }}
                        onSendWorldMeshToSetDesign={handleSendWorldMeshToSetDesign}
                        onAskAssistant={handleAskAssistant}
                        onActivityChange={({ activePhase, activeShotNumber }) => {
                            setProjectHubActivePhase(activePhase);
                            setProjectHubRequestedPhase((current) => {
                                // Keep a pending explicit phase request until the Project Hub
                                // confirms that exact destination. Clearing it on an intermediate
                                // render made project_open_phase report success while staying on
                                // the project's previously remembered page.
                                return current === activePhase ? null : current;
                            });
                            setProjectHubActiveShotNumber(activeShotNumber);
                        }}
                    />
        );

        // The app's own way to make, open and fill projects, for the Series page and the Microdrama page.
        const seriesProjectBridge = (): SeriesProject => ({
            path: projectPath,
            pickFolder: window.electron?.project?.selectFolder ? () => selectProjectFolder() : undefined,
            // The same path as New project on the Projects page: it saves the open project first and refuses a folder that already holds one.
            createNew: window.electron?.project?.selectFolder ? async (folder, name) => {
                const made = await handleCreateNewProject(folder, name, 'PROJECT', { stayOnPage: true });
                return made ? { storyBible: { ...INITIAL_BIBLE, title: name }, references: [], shotPrompts: [] } : null;
            } : undefined,
            open: (folder, options) => handleLoadProject(folder, options?.stay ? { skipWorkspaceSwitch: true } : undefined),
            state: () => { const now = projectAgentStateRef.current; return now ? { storyBible: now.storyBible, references: now.references, shotPrompts: now.shotPrompts, path: now.projectPath } : null; },
            writeShots: window.electron?.project?.selectFolder ? async (path: string, shots: ShotPrompt[]) => {
                const parts = await savedParts(path);
                await writeSavedParts(path, { ...parts, shotPrompts: shots }, ['shotPrompts'], (list) => reconcileShotTracking(normalizeShotPromptList(list)));
            } : undefined,
            returnTo: async (path: string) => {
                // What was just put into the other project must be on screen, and saved, before leaving it.
                await new Promise((resolve) => setTimeout(resolve, 500));
                await runBridge.save?.();
                await handleLoadProject(path, { skipWorkspaceSwitch: true });
            },
            runAutonomous: window.electron?.project?.selectFolder ? async (paths: string[], budget?: number) => {
                const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
                const runs = (window as any).electron?.runs;
                if (runs) {
                    const earlier = new Set<string>((await runs.list()).filter((run: any) => ['finished', 'cancelled'].includes(run.status)).map((run: any) => run.runId));
                    seasonPathsRef.current = paths;
                    try {
                        await remoteAutonomous.run(paths, budget === undefined ? {} : { runBudget: budget });
                        return await waitForBackgroundEnd(paths, earlier, () => runs.list(), sameFolder, sleep);
                    } finally { seasonPathsRef.current = []; }
                }
                if (budget !== undefined) setRunBudget(budget);
                try {
                await autonomousRun.run(paths);
                // run() only starts the queue. The season run needs the end, so it waits for these projects to be done or to need the owner.
                // While the project's run is held for the person's OK or a problem, it keeps waiting: Resume works here or on the Projects page (APP-1149).
                return await waitForAutonomousEnd(paths, () => ({ hold: autonomousHoldRef.current, snapshot: autonomousSnapshotRef.current }), sleep);
                } finally { if (budget !== undefined) setRunBudget(null); }
            } : undefined,
            // What the Season run page shows and presses while the project's run is held.
            autonomous: window.electron?.project?.selectFolder ? {
                held: () => (seasonPathsRef.current.length ? remoteAutonomous.heldReason(seasonPathsRef.current) : heldReason(autonomousHoldRef.current, autonomousSnapshotRef.current)),
                resume: () => (seasonPathsRef.current.length ? remoteAutonomous.act(seasonPathsRef.current, 'resume') : autonomousRun.resume()),
                stop: () => (seasonPathsRef.current.length ? remoteAutonomous.act(seasonPathsRef.current, 'cancel') : autonomousRun.stop()),
            } : undefined,
            // What the Series page may read of the open project (plan 108): the Set Design scene and scores, and the usage ledger.
            stage: { state: { setDesign: setDesignState, choreography: choreographyState }, apply: (result: { setDesign: SetDesignState | null; choreography: ChoreographyState }) => { setSetDesignState(result.setDesign); setChoreographyState(result.choreography); } },
            usage: { entries: usageLedger.entries, rates: effectiveCostRates },
            // --- plan 108 follow-up: the Auteur Script Studio library (Blueprint -> "Open in Auteur Script Studio") ---
            auteur: {
                exists: (name: string) => Boolean(libraryEntryNamed(auteurScriptState, name)),
                save: (name: string, text: string, folder?: string) => {
                    const done = saveIntoLibrary(auteurScriptState, name, text, folder);
                    if (!done) return null;
                    setAuteurScriptState(done.state);
                    requestSaveSoon();
                    return { id: done.id };
                },
                open: (id: string) => {
                    const next = selectLibraryScript(auteurScriptState, id);
                    if (next) setAuteurScriptState(next);
                    setActiveWorkspace('AUTEUR_SCRIPT_STUDIO');
                },
            },
            // --- end of the Auteur block ---
            // The intro and end card on the open project's timeline (plan 108, stage 10). make() puts the file into the media bin.
            timeline: {
                clips: timelineClips,
                apply: (next) => setTimelineClips(next as TimelineClip[]),
                make: (item, base) => {
                    const media = packMediaItem(item);
                    if (media) setMediaItems((prev) => (prev.some((entry) => entry.id === media.id) ? prev : [...prev, media]));
                    return packTimelineClip(item, base as TimelineClip);
                },
            },
            apply: (next) => { setStoryBible(() => next.storyBible); setReferences(() => next.references); setShotPrompts(() => next.shotPrompts); requestSaveSoon(); },
            show: (page, area) => { setActiveWorkspace(page); if (area) setProjectHubRequestedPhase(area); },
            swapClip: (shot) => {
                const from = projectPathRef.current;
                setActiveWorkspace('AVATAR');
                setSwapSeed({
                    url: shot.videoUrl || '', name: `Shot ${shot.shot}`,
                    // Another project may be open when the swap is ready: then the result is only in the Media Bin.
                    onTake: (item) => {
                        if (projectPathRef.current !== from) return false;
                        setShotPrompts((shots) => shots.map((entry) => ((shot.shotId ? entry.shotId === shot.shotId : entry.shot === shot.shot) ? withLipSyncTake(entry, item) : entry)));
                        return true;
                    },
                });
            },
        });
        // A season run keeps these for hours: each call goes to the newest ones, never to a project state from when it started.
        seriesBridgeRef.current = seriesProjectBridge();
        const liveSeriesBridge = (): SeriesProject => {
            const now = seriesBridgeRef.current!;
            const live = () => seriesBridgeRef.current!;
            return {
                ...now,
                pickFolder: now.pickFolder && (() => live().pickFolder!()),
                createNew: now.createNew && ((folder, name) => live().createNew!(folder, name)),
                open: (folder, options) => live().open!(folder, options),
                state: () => live().state!(),
                apply: (next) => live().apply!(next),
                writeShots: now.writeShots && ((path, shots) => live().writeShots!(path, shots)),
                returnTo: (path) => live().returnTo!(path),
                runAutonomous: now.runAutonomous && ((paths, budget) => live().runAutonomous!(paths, budget)),
                autonomous: now.autonomous && { held: () => live().autonomous!.held(), resume: () => live().autonomous!.resume(), stop: () => live().autonomous!.stop() },
            };
        };
        switch (activeWorkspace) {
            case 'DASHBOARD': return (
                <DashboardWorkspace
                    projectName={projectName || storyBible.title}
                    projectPath={projectPath}
                    currentPhase={projectHubActivePhase}
                    shotPrompts={shotPrompts}
                    references={references}
                    timelineClipCount={timelineClips.length}
                    autonomousRun={runState(autonomousRun.snapshot?.status, autonomousRun.holdReason)}
                    apiKeyReady={apiKeyReady}
                    recentProjects={recentProjects}
                    onOpenRecentProject={handleOpenRecentProject}
                    onDeleteProject={handleDeleteRecentProject}
                    onOpenProjectPicker={() => handleLoadProject()}
                    onNavigateToProjects={() => setActiveWorkspace('PROJECTS')}
                    onOpenWorkspace={setActiveWorkspace}
                    onOpenSettings={() => setShowSettings(true)}
                />
            );
            case 'RUNS': return <RunsWorkspace openProject={(folder) => { void handleLoadProject(folder); }} />;
            case 'DISTRIBUTION': return (
                <DistributionWorkspace
                    recentProjects={recentProjects}
                    currentProject={projectPath !== undefined ? { path: projectPath, name: projectName || '', storyBible } : null}
                    onOpenProject={handleOpenRecentProject}
                />
            );
            case 'PROJECTS': return (
                <ProjectsTableView
                    recentProjects={recentProjects}
                    currentProjectPath={projectPath}
                    onOpenRecentProject={handleOpenRecentProject}
                    onDeleteProject={handleDeleteRecentProject}
                    onRenameProject={handleRenameRecentProject}
                    onDuplicateProject={handleDuplicateRecentProject}
                    onOpenProjectPicker={() => handleLoadProject()}
                    onCreateNewProject={handleCreateNewProject}
                    onRunAutonomous={(paths) => { void (inBackground ? remoteAutonomous.run(paths) : autonomousRun.run(paths)); }}
                    autonomousState={inBackground && !autonomousRun.snapshot ? remoteAutonomous.projectStates : autonomousRun.projectStates}
                    autonomousControl={inBackground && !autonomousRun.snapshot && remoteAutonomous.control ? { ...remoteAutonomous.control, onRelink: autonomousRun.relinkScriptFolder } : autonomousRun.snapshot ? {
                        status: autonomousRun.snapshot.status,
                        pauseReason: autonomousRun.holdReason || autonomousRun.snapshot.pauseReason,
                        waiting: runState(autonomousRun.snapshot.status, autonomousRun.holdReason) === 'waiting',
                        onPause: autonomousRun.pause,
                        onResume: autonomousRun.resume,
                        onStop: autonomousRun.stop,
                        onRetry: autonomousRun.retryProject,
                        onStopProject: autonomousRun.stopProject,
                        onHoldProject: autonomousRun.holdProject,
                        onReleaseProject: autonomousRun.releaseProject,
                        onRelink: autonomousRun.relinkScriptFolder,
                    } : undefined}
                />
            );
            case 'PROJECT':
                return renderProjectHub(false);
            case 'TEAM':
                return (
                    <TeamWorkspace
                        presence={realtimePresence}
                        configuredCollaboratorCount={projectCollaboration.collaborators.length}
                        realtimeStatus={realtimeStatus}
                        syncProvider={projectSync.provider || (collaborationDocStatus === 'connected' ? 'yjs' : null)}
                        localUserName={localCollaborator.name}
                        activeWorkspace={activeWorkspace}
                        activePhase={projectHubActivePhase}
                        activeShotNumber={projectHubActiveShotNumber}
                        selectedClipId={selectedClipId}
                        locks={activeCollaborativeLocks}
                        latestAgentActivity={latestAgentActivity}
                        recentProjects={recentProjects}
                        projectPath={projectPath}
                        onOpenRecentProject={handleOpenRecentProject}
                        projectHub={renderProjectHub(true)}
                    />
                );
            case 'OUTFIT':
                return (
                    <OutfitWorkspace
                        references={references}
                        setReferences={setReferences}
                        onOpenProject={() => setActiveWorkspace('PROJECT')}
                    />
                );
            case 'ASSET_LIBRARY': return (
                <AssetLibraryWorkspace
                    currentProjectName={projectName || storyBible.title}
                    currentProjectPath={projectPath}
                    mediaItems={mediaItems}
                    references={references}
                    shotPrompts={shotPrompts}
                    recentProjects={recentProjects}
                    onAddToProject={(asset) => { void addLibraryAssetToProject(asset); }}
                    onEditImage={(asset) => {
                        if (!asset.url) return;
                        setPhotoSeedImage(asset.url);
                        setActiveWorkspace('PHOTO');
                    }}
                    onEditVideo={(asset) => {
                        if (!asset.url) return;
                        setCompositingSeedVideo(asset.url);
                        setActiveWorkspace('COMPOSITING');
                    }}
                    onAddStockImage={(item) => setMediaItems((prev) => [...prev, item])}
                    onAddMedia={handleAddMedia}
                    onAddGeneratedMedia={(item) => ownedSetters.setMediaItems((prev) => [...prev, item])}
                />
            );
            case 'SHOT_MANAGER': return (
                <ShotTakeManagerWorkspace
                    shotPrompts={shotPrompts}
                    setShotPrompts={setShotPrompts}
                />
            );
            case 'IMPORT': return (
                <ImportWorkspace
                    mediaItems={mediaItems}
                    timelineClips={timelineClips}
                    onAddMedia={handleAddMedia}
                    onAddToTimeline={handleAddToTimeline}
                    onImportTimelineOtio={handleImportTimelineOtio}
                    projectName={projectName || storyBible.title}
                    currentProjectPath={projectPath}
                    references={references}
                    shotPrompts={shotPrompts}
                    recentProjects={recentProjects}
                    onImportLibraryAsset={handleImportLibraryAsset}
                />
            );
            case 'MICRODRAMA': return (
                <MicrodramaWorkspace
                    storyBible={storyBible}
                    setStoryBible={setStoryBible}
                    shotPrompts={shotPrompts}
                    setShotPrompts={setShotPrompts}
                    mediaItems={mediaItems}
                    setMediaItems={setMediaItems}
                    references={references}
                    setReferences={setReferences}
                    apiKeyReady={apiKeyReady}
                    setReviewData={setReviewData}
                    project={liveSeriesBridge()}
                />
            );
            case 'SERIES': return (
                <SeriesWorkspace
                    storyBible={storyBible}
                    setStoryBible={setStoryBible}
                    shotPrompts={shotPrompts}
                    setShotPrompts={setShotPrompts}
                    references={references}
                    setReferences={setReferences}
                    setReviewData={setReviewData}
                    recentProjects={recentProjects}
                    project={liveSeriesBridge()}
                />
            );
            case 'DESIGN': return (
                <DesignWorkspace
                    designState={designCanvasState}
                    onChange={setDesignCanvasState}
                    mediaItems={mediaItems}
                    projectName={projectName || storyBible.title}
                    apiKeyReady={apiKeyReady}
                    onAddGeneratedMedia={(item) => ownedSetters.setMediaItems(prev => [...prev, item])}
                    onExportDesign={handleExportDesignCanvas}
                />
            );
            case 'EDIT': return (
                <EditWorkspace
                    {...commonProps}
                    references={references}
                    setReferences={setReferences}
                    aiTools={assistantTools}
                    aiToolExecutor={aiToolExecutor}
                    isAssistantVisible={isAssistantVisible}
                    setIsAssistantVisible={setIsAssistantVisible}
                    onGenerateVideoFromReference={() => { }}
                    onEditReferenceImage={() => { }}
                    onAddGeneratedMedia={(item) => ownedSetters.setMediaItems(prev => [...prev, item])}
                    onUpdateMediaItem={(item) => setMediaItems((prev) => prev.map((entry) => entry.id === item.id ? { ...entry, ...item } : entry))}
                    onAddMediaItems={addMediaItems}
                    onAddClips={addTimelineClips}
                    sequenceMarkers={sequenceMarkers}
                    onSequenceMarkersChange={setSequenceMarkers}
                />
            );
            case 'IMAGE_GEN': return (
                <ImageGenerationWorkspace
                    onSendToUpscale={allowedWorkspaceSet.has('UPSCALE') ? sendToUpscale : undefined}
                    productionFormatId={storyBible.productionFormat}
                    projectFilmLook={storyBible.filmLook}
                    uiMode={uiMode}
                    apiKeyReady={apiKeyReady}
                    onAddGeneratedMedia={(item) => ownedSetters.setMediaItems(prev => [...prev, item])}
                    mediaItems={mediaItems}
                    references={references}
                    shotPrompts={shotPrompts}
                    recentProjects={recentProjects}
                    currentProjectName={projectName || storyBible.title}
                    currentProjectPath={projectPath}
                    costRates={effectiveCostRates}
                    billingMode={isByokMode ? 'byok' : 'hosted'}
                    onValidateHostedGeneration={validateHostedGeneration}
                    onAnimateImage={handleAnimateImage}
                />
            );
            case 'VIDEO_GEN': return (
                <VideoGenerationWorkspace
                    onSendToUpscale={allowedWorkspaceSet.has('UPSCALE') ? sendToUpscale : undefined}
                    productionFormatId={storyBible.productionFormat}
                    projectFilmLook={storyBible.filmLook}
                    apiKeyReady={apiKeyReady}
                    onAddGeneratedMedia={(item) => ownedSetters.setMediaItems(prev => [...prev, item])}
                    mediaItems={mediaItems}
                    references={references}
                    shotPrompts={shotPrompts}
                    recentProjects={recentProjects}
                    currentProjectName={projectName || storyBible.title}
                    currentProjectPath={projectPath}
                    costRates={effectiveCostRates}
                    billingMode={isByokMode ? 'byok' : 'hosted'}
                    onValidateHostedGeneration={validateHostedGeneration}
                    seedImage={videoGenSeed}
                    onConsumeSeed={() => setVideoGenSeed(null)}
                />
            );
            case 'SOUND': return (
                <SoundWorkspace
                    {...commonProps}
                    sequenceMarkers={sequenceMarkers}
                    onSequenceMarkersChange={setSequenceMarkers}
                    soundMix={mcpExtras.soundMix}
                    onSoundMixChange={handleSoundMixChange}
                    apiKeyReady={apiKeyReady}
                    onAddGeneratedMedia={(item) => ownedSetters.setMediaItems(prev => [...prev, item])}
                    onAddToTimeline={(item) => {
                        setMediaItems(prev => (prev.some(entry => entry.id === item.id) ? prev : [...prev, item]));
                        appendMediaToTimeline(item, { startTime: playheadPosition });
                    }}
                    onSwitchToEdit={() => setActiveWorkspace('EDIT')}
                    currentProjectName={projectName || storyBible.title}
                    currentProjectPath={projectPath}
                />
            );
            // Rendered beside the page area (see keptToolsRef), where it stays while a run works.
            case 'NODES': return null;
            case 'SET_DESIGN': return (
                <SetDesignWorkspace
                    setDesign={setDesignState}
                    onChange={setSetDesignState}
                    apiKeyReady={apiKeyReady}
                    onAddGeneratedMedia={(item) => ownedSetters.setMediaItems(prev => [...prev, item])}
                    mediaItems={mediaItems}
                    references={references}
                    shotPrompts={shotPrompts}
                    recentProjects={recentProjects}
                    currentProjectName={projectName || storyBible.title}
                    currentProjectPath={projectPath}
                    onApplySnapshotToShot={handleApplySetDesignSnapshotToShot}
                />
            );
            case 'PREVIS': return (
                <PrevisWorkspace
                    previs={previsState}
                    onChange={setPrevisState}
                    shotPrompts={shotPrompts}
                    references={references}
                    setShotPrompts={setShotPrompts}
                    onAddMedia={(item) => setMediaItems((prev) => [...prev, item])}
                />
            );
            case 'SCENE_MAP': return (
                <SceneMapWorkspace
                    sceneMap={sceneMapState}
                    onChange={setSceneMapState}
                    references={references}
                    shotPrompts={shotPrompts}
                    setDesign={setDesignState}
                    onSetDesignChange={setSetDesignState}
                    onShotPromptsChange={(next) => setShotPrompts(next)}
                    projectName={projectName || storyBible.title}
                />
            );
            case 'CHOREOGRAPHY': return (
                <ChoreographySketchbookWorkspace
                    state={choreographyState}
                    onChange={setChoreographyState}
                    shotPrompts={shotPrompts}
                    onShotPromptsChange={(next) => setShotPrompts(next)}
                />
            );
            case 'WORLD_GEN': return (
                <WorldGenerationWorkspace
                    worldGen={worldGenState}
                    onChange={setWorldGenState}
                    onAddGeneratedMedia={(item) => ownedSetters.setMediaItems(prev => [...prev, item])}
                    onSendToSetDesign={handleSendWorldMeshToSetDesign}
                />
            );
            // Rendered beside the page area (see keptToolsRef), where it keeps its queue.
            case 'UPSCALE': return null;
            case 'PHOTO': return (
                <PhotoWorkspace
                    onAddGeneratedMedia={(item) => ownedSetters.setMediaItems(prev => [...prev, item])}
                    seedImageUrl={photoSeedImage}
                    onConsumeSeed={() => setPhotoSeedImage(null)}
                />
            );
            case 'AVATAR': return <AvatarWorkspace swapSeed={swapSeed} avatars={avatars} mediaItems={mediaItems} references={references} onUpdateAvatars={setAvatars} onAddGeneratedMedia={(item) => ownedSetters.setMediaItems(prev => [...prev, item])} />;
            case 'TRIM': return <TrimWorkspace {...commonProps} onSwitchToEdit={() => setActiveWorkspace('EDIT')} />;
            case 'POST': return <PostWorkspace {...commonProps} onUpdateFilters={updateClipFilters} storyBible={storyBible} onSwitchToEdit={() => setActiveWorkspace('EDIT')} />;
            case 'COMPOSITING': return (
                <CompositingWorkspace
                    {...commonProps}
                    apiKeyReady={apiKeyReady}
                    onAddGeneratedMedia={(item) => ownedSetters.setMediaItems(prev => [...prev, item])}
                    onAddToTimeline={(item) => {
                        setMediaItems(prev => (prev.some(entry => entry.id === item.id) ? prev : [...prev, item]));
                        appendMediaToTimeline(item, { startTime: playheadPosition });
                    }}
                    onSwitchToEdit={() => setActiveWorkspace('EDIT')}
                    seedVideoUrl={compositingSeedVideo}
                    onConsumeSeed={() => setCompositingSeedVideo(null)}
                    currentProjectPath={projectPath}
                    compositionsExtra={mcpExtras.compositions}
                    graphsExtra={mcpExtras.compositingGraphs}
                    onGraphsChange={(change) => setMcpExtras(prev => ({ ...prev, compositingGraphs: change(prev.compositingGraphs) }))}
                    onCompositionsChange={(store) => setMcpExtras(prev => ({ ...prev, compositions: store }))}
                />
            );
            case 'ANALYSIS': return (
                <AnalysisWorkspace
                    onBack={() => setActiveWorkspace('PROJECT')}
                    videoFile={analysisVideoFile}
                    setVideoFile={setAnalysisVideoFile}
                    videoUrl={analysisVideoUrl}
                    setVideoUrl={setAnalysisVideoUrl}
                    scriptText={analysisScriptText}
                    setScriptText={setAnalysisScriptText}
                    analysisResult={analysisResult}
                    setAnalysisResult={setAnalysisResult}
                    targetAudience={storyBible.targetAudience ?? ''}
                    setTargetAudience={(val) => setStoryBible(prev => ({ ...prev, targetAudience: val }))}
                    audienceAnalysis={storyBible.audienceAnalysis ?? null}
                    setAudienceAnalysis={(val) => setStoryBible(prev => ({ ...prev, audienceAnalysis: val ?? undefined }))}
                    onOpenBulkQueue={() => setActiveWorkspace('BULK_QUEUE')}
                    onOpenSettings={() => setShowSettings(true)}
                    projectLink={{
                        storyBible, setStoryBible, references, setReferences, shotPrompts, setShotPrompts,
                        sceneWall: sceneWallState, setSceneWall: (next) => setSceneWallState(next),
                    }}
                />
            );
            case 'AI_ASSISTANT': return (
                <div className="assistant-workspace h-full min-h-0 overflow-hidden">
                    <AIAssistant
                        apiKeyReady={apiKeyReady}
                        tools={assistantTools}
                        toolExecutor={scopedAiToolExecutor}
                        context={assistantContext}
                        onUserTurnStart={handleAssistantTurnStart}
                        prefill={assistantPrefill}
                        surface="workspace"
                        projectId={assistantProjectId}
                        projectPath={projectPath}
                        resolveProjectPath={resolveAssistantProjectPath}
                        projectFolderExists={async (path) => (await probeProjectFolder(path)).exists}
                        onOpenProjectChat={handleOpenProjectChat}
                        projectLabel={projectName || storyBible.title || 'Untitled project'}
                        onConversationContextChange={handleAssistantConversationContextChange}
                        agentControl={(
                            <StudioAgentStrip
                                state={studioAgentState}
                                activeTask={activeStudioAgentTask}
                                approvalBundle={studioAgentApprovalBundle}
                                selectedClipId={selectedClipId}
                                showQuickActions={false}
                                mode={startupPreferences.studioAgentMode}
                                approvalMode={startupPreferences.studioAgentApprovalMode}
                                yielded={studioAgentYieldedToManualControl}
                                yieldReason={studioAgentYieldReason}
                                originLabel={`${projectName || storyBible.title || 'Untitled project'} · ${assistantActiveThread.title}`}
                                onExecute={executeStudioAgent}
                                onResumeTaskQueue={resumeStudioAgentFromUi}
                                onApprovePending={approveStudioAgentAction}
                                onRejectPending={() => rejectStudioAgentAction()}
                                onYield={yieldStudioAgentToManual}
                                onStop={stopStudioAgentRun}
                                onModeChange={handleStudioAgentModeChange}
                                onApprovalModeChange={handleStudioAgentApprovalModeChange}
                                controlActive={studioAgentAssistantControlActive}
                            />
                        )}
                        onOpenPopup={() => {
                            setActiveWorkspace(assistantReturnWorkspaceRef.current);
                            setIsAssistantVisible(true);
                        }}
                    />
                </div>
            );
            case 'REVIEW': return (
                <ReviewWorkspace
                    reviewData={reviewData}
                    setReviewData={setReviewData}
                    projectName={projectName || storyBible.title}
                    storyBible={storyBible}
                    references={references}
                    shotPrompts={shotPrompts}
                    mediaItems={mediaItems}
                    profiles={profiles}
                    activeProfileId={activeProfileId}
                    namingTemplates={namingTemplates}
                    setNamingTemplates={setNamingTemplates}
                    collaborativeLocks={activeCollaborativeLocks}
                />
            );
            case 'SCRIPT_CUE_TIMELINE': return (
                <ScriptCueTimelineWorkspace
                    state={cueTimelineState}
                    onChange={setCueTimelineState}
                    shotPrompts={shotPrompts}
                    scriptText={storyBible.script}
                    onCreateRequest={(input, shot) => {
                        const made = addChangeRequest(normalizeReviewData(reviewData), input, [shot]);
                        setReviewData(made.data);
                        return made.request.id;
                    }}
                />
            );
            case 'REQUESTS': return (
                <RequestsWorkspace
                    reviewData={reviewData}
                    setReviewData={setReviewData}
                    shotPrompts={shotPrompts}
                    storyBible={storyBible}
                />
            );
            case 'MOODBOARD': return (
                <MoodboardWorkspace
                    storyBible={storyBible}
                    setStoryBible={setStoryBible}
                />
            );
            case 'BRAND_KIT': return (
                <BrandKitWorkspace
                    projectKitId={storyBible.brandKitId || null}
                    projectName={projectName ? `"${projectName}"` : undefined}
                    onUseInProject={(kitId) => setStoryBible((prev) => ({ ...prev, brandKitId: kitId || undefined }))}
                    campaigns={mcpExtras.brandCampaigns}
                    onCampaignsChange={handleCampaignsChange}
                    mediaItems={mediaItems}
                    onAddGeneratedMedia={(item) => ownedSetters.setMediaItems(prev => [...prev, item])}
                    onExportDesign={handleExportDesignCanvas}
                    onOpenDesign={async (design) => {
                        const question = replaceQuestion(designCanvasState);
                        if (question && !(await confirmAction(question, { title: 'Open this design?', confirmLabel: 'Replace' }))) return;
                        rememberDesign(designCanvasState);
                        setDesignCanvasState(design); setActiveWorkspace('DESIGN');
                    }}
                />
            );
            case 'SCRIPT_GEN_RUNS': return <ScriptGeneratorRunsWorkspace onOpenWizard={() => setActiveWorkspace('SCRIPT_GEN_WIZARD')} />;
            case 'SCRIPT_GEN_TOPICS': return <ScriptGeneratorTopicsWorkspace onOpenWizard={() => setActiveWorkspace('SCRIPT_GEN_WIZARD')} project={{ name: projectName || storyBible.title?.trim() || 'Untitled Project', state: { storyBible, references } }} />;
            case 'SCRIPT_GEN_WIZARD': return (
                <ScriptGeneratorWizardWorkspace
                    onOpenRuns={() => setActiveWorkspace('SCRIPT_GEN_RUNS')}
                    onOpenProject={(area) => { setActiveWorkspace('PROJECT'); setProjectHubRequestedPhase(area); }}
                    project={{
                        pickFolder: window.electron?.project?.selectFolder ? () => selectProjectFolder() : undefined,
                        createNew: window.electron?.project?.selectFolder ? async (folder, name) => {
                            // The same path as New project on the Projects page: it saves the open project first and refuses a folder that already holds one.
                            const made = await handleCreateNewProject(folder, name.trim() || 'Untitled Project', 'PROJECT', { stayOnPage: true });
                            return made ? { storyBible: { ...INITIAL_BIBLE, title: name.trim() || 'Untitled Project' }, references: [], shotPrompts: [], sceneWall: null } : null;
                        } : undefined,
                        name: projectName || storyBible.title?.trim() || 'Untitled Project',
                        folder: projectPath,
                        state: { storyBible, references, shotPrompts, sceneWall: sceneWallState },
                        // The package's seconds per clip, picture size and aspect ratio go into the project's Setup when it has none saved (APP-1100).
                        applySetup: (pkg) => {
                            const scope = (projectPathRef.current || '').trim().toLowerCase();
                            if (!scope) return;
                            const patch = setupPrefsPatchFromPackage(readProjectHubUiPrefs(scope), extractSetupFromPackage(pkg));
                            if (Object.keys(patch).length) writeProjectHubUiPrefs(scope, patch);
                        },
                        apply: (next) => {
                            // A project still called "Untitled Project" takes the film's title with its script (APP-1060).
                            const filmTitle = next.storyBible.title?.trim();
                            if (filmTitle) setProjectName((current) => (current === 'Untitled Project' ? filmTitle : current));
                            setStoryBible(() => next.storyBible);
                            setReferences(() => next.references);
                            setShotPrompts(() => next.shotPrompts);
                            if (next.sceneWall) setSceneWallState(next.sceneWall);
                            // A bulk change: write the project now instead of waiting for the next autosave.
                            requestSaveSoon();
                        },
                    }}
                />
            );
            case 'SCRIPT_GEN_LIBRARY': return <ScriptGeneratorLibraryWorkspace onOpenWizard={() => setActiveWorkspace('SCRIPT_GEN_WIZARD')} />;
            case 'SCRIPT_GEN_SETTINGS': return <ScriptGeneratorSettingsWorkspace />;
            case 'GUIDE': return <GuideWorkspace />;
            case 'CHANGELOG': return <ChangelogWorkspace />;
            case 'ERROR_LOG': return <ErrorLogWorkspace />;
            case 'MCP': return <McpWorkspace otherTools={[...assistantTools, ...PROJECT_AGENT_TOOL_DECLARATIONS]} />;
            case 'DESIGN_SYSTEM': return <DesignSystemWorkspace theme={theme} onSelectTheme={setTheme} />;
            case 'PLUGINS': return (
                <PluginsWorkspace onOpenGrading={() => setActiveWorkspace('POST')} />
            );
            case 'SCRIPTFLOW': return (
                <ScriptFlowWorkspace
                    shotPrompts={shotPrompts}
                    setShotPrompts={setShotPrompts}
                    onAddGeneratedMedia={(item) => ownedSetters.setMediaItems(prev => (prev.some(entry => entry.id === item.id) ? prev : [...prev, item]))}
                    studioContext={mcpContextRef.current}
                    onOpenProject={() => setActiveWorkspace('PROJECT')}
                    onOpenVoice={(text) => { setVoiceSeedText(text); setActiveWorkspace('VOICE'); }}
                    references={references}
                    onOpenBulkQueue={() => setActiveWorkspace('BULK_QUEUE')}
                    onOpenSettings={() => setShowSettings(true)}
                    saved={mcpExtras.scriptFlow}
                    onSave={(value) => setMcpExtras(prev => ({ ...prev, scriptFlow: value }))}
                    projectOpen={Boolean(projectPath)}
                />
            );
            case 'AUTEUR_SCRIPT_STUDIO': return (
                <AuteurScriptStudioWorkspace
                    state={auteurScriptState}
                    onChange={setAuteurScriptState}
                    shotPrompts={shotPrompts}
                    storyBibleScript={storyBible.script}
                />
            );
            case 'BULK_QUEUE': return (
                <BulkQueueWorkspace
                    onAddGeneratedMedia={(item) => ownedSetters.setMediaItems(prev => (prev.some(entry => entry.id === item.id) ? prev : [...prev, item]))}
                    studioContext={mcpContextRef.current}
                    onOpenMedia={() => setActiveWorkspace('IMPORT')}
                    onOpenSettings={() => setShowSettings(true)}
                />
            );
            case 'VOICE': return (
                <VoiceStudioWorkspace
                    shotPrompts={shotPrompts}
                    setShotPrompts={setShotPrompts}
                    onAddGeneratedMedia={(item) => ownedSetters.setMediaItems(prev => (prev.some(entry => entry.id === item.id) ? prev : [...prev, item]))}
                    onAddToTimeline={(item) => {
                        setMediaItems(prev => (prev.some(entry => entry.id === item.id) ? prev : [...prev, item]));
                        appendMediaToTimeline(item, { startTime: playheadPosition });
                    }}
                    onSwitchToEdit={() => setActiveWorkspace('EDIT')}
                    onOpenSettings={() => setShowSettings(true)}
                    studioContext={mcpContextRef.current}
                    references={references}
                    setReferences={setReferences}
                    initialText={voiceSeedText}
                    onConsumeInitialText={() => setVoiceSeedText(null)}
                />
            );
            case 'NOTEBOOKLM': return (
                <NotebookLMWorkspace
                    storyBible={storyBible}
                    setStoryBible={setStoryBible}
                    onOpenMoodboard={() => setActiveWorkspace('MOODBOARD')}
                    onOpenSettings={() => setShowSettings(true)}
                />
            );
            case 'EXPORT': return <ExportWorkspace mediaItems={exportPackaged?.media ?? mediaItems} timelineClips={exportPackaged?.clips ?? timelineClips} timelineTracks={timelineTracks} projectPath={projectPath} projectTitle={projectName || storyBible.title} soundMix={mcpExtras.soundMix} packPending={seriesPackPending} />;
            default: {
                // Studio Tools registered in src/workspaces/studioToolsRegistry.ts render here.
                const studioTool = findStudioTool(activeWorkspace);
                if (studioTool) {
                    // A kept tool is rendered beside the page area, where it stays when another page is shown.
                    if (studioTool.keepAlive) return null;
                    return (
                        <StudioToolHost
                            tool={studioTool}
                            studio={{ context: mcpContextRef.current, tools: projectAgentExecutor }}
                            onAddGeneratedMedia={(item) => ownedSetters.setMediaItems(prev => (prev.some(entry => entry.id === item.id) ? prev : [...prev, item]))}
                            onOpenSettings={() => setShowSettings(true)}
                            onNavigate={(workspace) => setActiveWorkspace(workspace as Workspace)}
                            onAddToTimeline={(item) => { setMediaItems(prev => (prev.some(entry => entry.id === item.id) ? prev : [...prev, item])); appendMediaToTimeline(item, { startTime: playheadPosition }); }}
                        />
                    );
                }
                return <ScriptWorkspace />;
            }
        }
    };

    // Local AI is a section of Settings, but it is what was opened, so it is what is highlighted (plan 106, J5).
    const localAiShown = showSettings && !settingsPopup && settingsSection === 'local';
    const workspaceNav = resolveWorkspaceNav({
        activeWorkspace: localAiShown ? 'LOCAL_AI' : activeWorkspace,
        uiMode,
        allowedWorkspaces,
        showReview: isDirector,
        showRequests: !isDirector,
    });
    const agentStatusMeta = STUDIO_AGENT_STATUS_STYLES[studioAgentState.status];
    const onlineCount = realtimePresence.length;
    const taskSummary = summarizeTasks(taskCenterTasks);
    const determinateActiveTasks = taskSummary.active.filter((task) => typeof task.progress === 'number');
    const activeTaskProgress = determinateActiveTasks.length > 0
        ? determinateActiveTasks.reduce((sum, task) => sum + estimateProgress(task), 0) / determinateActiveTasks.length
        : null;
    const activityLabel = studioAgentState.pendingApproval
        ? 'Approval needed'
        : taskSummary.activeCount > 0
            ? `${taskSummary.activeCount} running`
            : studioAgentState.status !== 'idle'
                ? agentStatusMeta.label
                : taskSummary.failedCount > 0
                    ? `${taskSummary.failedCount} failed`
                    : onlineCount > 1
                        ? `${onlineCount} online`
                        : 'Activity';
    const activityTone: 'idle' | 'busy' | 'attention' | 'ready' | 'error' = studioAgentState.pendingApproval
        ? 'attention'
        : taskSummary.activeCount > 0 || studioAgentState.status === 'planning' || studioAgentState.status === 'acting'
            ? 'busy'
            : studioAgentState.status === 'awaiting_approval' || studioAgentState.status === 'verifying'
                ? 'attention'
                : taskSummary.failedCount > 0 || studioAgentState.status === 'error'
                    ? 'error'
                    : studioAgentState.status === 'completed'
                        ? 'ready'
                        : 'idle';
    const sidebarProjectStatus: { label: string; tone: 'ready' | 'busy' | 'attention' } = isProjectLoading
        ? { label: 'Loading', tone: 'busy' }
        : isProjectSaving
            ? { label: 'Saving', tone: 'busy' }
            : isAutoSaving
                ? { label: 'Auto-saving', tone: 'busy' }
                : projectPath
                    ? projectFileWritten ? { label: 'Saved', tone: 'ready' } : { label: 'Not saved yet', tone: 'attention' }
                    : { label: 'Choose a folder', tone: 'attention' };
    const openActivityTaskSource = (task: (typeof taskCenterTasks)[number]) => {
        setActivityDrawerOpen(false);
        if (task.workspaceId?.startsWith('project.')) {
            const phase = task.workspaceId.slice('project.'.length) as ProjectHubPhase;
            setActiveWorkspace('PROJECT', 'the Activity drawer (open a task source)');
            setProjectHubRequestedPhase(phase);
            return;
        }
        if (task.workspaceId?.startsWith('local-ai.')) openSettingsAt('local');
        else if (task.workspaceId === 'export') setActiveWorkspace('EXPORT');
        else if (task.workspaceId === 'upscale') setActiveWorkspace('UPSCALE');
    };

    return (
        <div className="app-shell app-frame">
            <a
                className="app-skip-link"
                href="#app-main"
                onClick={(event) => {
                    event.preventDefault();
                    mainSurfaceRef.current?.focus();
                }}
            >
                Skip to the page
            </a>
            <AppDialogHost />
            <WordReviewHost />
            <MusicChoiceDialog />
            <GuideSyncPrompt />
            <KitAutoWriter />
            <SelectSearchEnhancer />
            <Header
                onUndo={undo}
                onRedo={redo}
                canUndo={canUndo}
                canRedo={canRedo}
                projectName={projectName || storyBible.title}
                projectPath={projectPath}
                lastSavedAt={lastSavedAt}
                projectFileWritten={projectFileWritten}
                lastAutoSavedAt={lastAutoSavedAt}
                isProjectSaving={isProjectSaving}
                isAutoSaving={isAutoSaving}
                isProjectLoading={isProjectLoading}
                onSelectProjectFolder={handleSelectProjectFolder}
                onSaveProject={handleSaveProject}
                onOpenHistory={() => setShowProjectHistory(true)}
                onOpenMediaHealth={() => setShowMediaHealth(true)}
                onOpenProjectFolder={handleOpenProjectFolder}
                onCloseProject={handleCloseProjectFromMenu}
                user={user}
                onLogout={handleLogout}
                onOpenAbout={() => setShowAbout(true)}
                onOpenSettings={() => setShowSettings(true)}
                onOpenPricing={() => setShowPricing(true)}
                onOpenDesignSystem={() => {
                    if (canOpenDesignSystem) {
                        setActiveWorkspace('DESIGN_SYSTEM');
                    }
                }}
                canOpenDesignSystem={canOpenDesignSystem}
                theme={theme}
                onSelectTheme={setTheme}
                uiMode={uiMode}
                onSelectUIMode={setUiMode}
                profiles={profiles}
                activeProfileId={activeProfileId}
                onSelectProfile={handleSwitchProfile}
                onCreateProfile={handleCreateProfile}
                onUpdateProfileRole={handleUpdateProfileRole}
                planLabel={planLabel}
                creditBalance={creditBalance}
                sidebarCollapsed={sidebarCollapsed}
                onToggleSidebar={() => setSidebarCollapsed((value) => !value)}
                breadcrumb={{
                    group: workspaceNav.activeGroup?.name,
                    workspace: workspaceNav.activeItem?.name,
                    description: workspaceNav.activeItem?.description,
                }}
                activity={{
                    open: activityDrawerOpen,
                    onToggle: () => setActivityDrawerOpen((value) => !value),
                    label: activityLabel,
                    tone: activityTone,
                    progress: activeTaskProgress,
                }}
                projectMenuOpen={projectMenuOpen}
                onProjectMenuOpenChange={setProjectMenuOpen}
                auxiliaryContent={(
                    <div className="app-activity-grid">
                        <div className="app-activity-grid__full">
                            <ActivityCenter tasks={taskCenterTasks} onOpenTask={openActivityTaskSource} onFetched={(item) => setMediaItems((prev) => (prev.some((entry) => entry.id === item.id) ? prev : [...prev, item]))} />
                        </div>
                        <PresenceBar
                            presence={realtimePresence}
                            configuredCollaboratorCount={projectCollaboration.collaborators.length}
                            realtimeStatus={realtimeStatus}
                            syncProvider={projectSync.provider || (collaborationDocStatus === 'connected' ? 'yjs' : null)}
                            localUserName={localCollaborator.name}
                            activeWorkspace={activeWorkspace}
                            activePhase={projectHubActivePhase}
                            activeShotNumber={projectHubActiveShotNumber}
                            selectedClipId={selectedClipId}
                            locks={activeCollaborativeLocks}
                            latestAgentActivity={latestAgentActivity}
                        />
                        <StudioAgentStrip
                            state={studioAgentState}
                            activeTask={activeStudioAgentTask}
                            approvalBundle={studioAgentApprovalBundle}
                            selectedClipId={selectedClipId}
                            showQuickActions={false}
                            onExecute={executeStudioAgent}
                            onResumeTaskQueue={resumeStudioAgentFromUi}
                            onApprovePending={approveStudioAgentAction}
                            onRejectPending={() => rejectStudioAgentAction()}
                            mode={startupPreferences.studioAgentMode}
                            approvalMode={startupPreferences.studioAgentApprovalMode}
                            yielded={studioAgentYieldedToManualControl}
                            yieldReason={studioAgentYieldReason}
                            originLabel={`${projectName || storyBible.title || 'Untitled project'} · ${assistantActiveThread.title}`}
                            onYield={yieldStudioAgentToManual}
                            onStop={stopStudioAgentRun}
                            onModeChange={activeWorkspace === 'AI_ASSISTANT' ? undefined : handleStudioAgentModeChange}
                            onApprovalModeChange={activeWorkspace === 'AI_ASSISTANT' ? undefined : handleStudioAgentApprovalModeChange}
                            controlActive={studioAgentAssistantControlActive}
                        />
                    </div>
                )}
            />
            {projectRecovery && (
                <div
                    role="alert"
                    className="flex flex-wrap items-center gap-3 border-b border-warn bg-amber-50 px-4 py-3 text-sm text-amber-950"
                >
                    <div className="min-w-0 flex-1">
                        <strong>Recovery mode:</strong> opened the known-good {projectRecovery.source} because project.json is unavailable or damaged.
                        Automatic saving is paused and neither original file has been changed.
                    </div>
                    <button
                        type="button"
                        className="rounded-lg border border-warn bg-white px-3 py-1.5 font-semibold hover:bg-amber-100"
                        onClick={() => void saveProjectAt(undefined, { asNew: true })}
                    >
                        Save recovered copy
                    </button>
                    <button
                        type="button"
                        className="rounded-lg bg-warn-fill px-3 py-1.5 font-semibold text-white hover:brightness-110"
                        onClick={() => void saveProjectAt()}
                    >
                        Repair primary file
                    </button>
                </div>
            )}
            {showProjectHistory && projectPath && (
                <ProjectHistoryDialog
                    folderPath={projectPath}
                    onClose={() => setShowProjectHistory(false)}
                    onBeforeRestore={async () => {
                        const saved = await saveProjectAtRef.current(undefined, { throwOnError: true });
                        if (!saved) throw new Error('The open project was not saved, so nothing was restored.');
                    }}
                    onRestored={async () => {
                        // Copies held outside the project file must not come back over the restored one.
                        localStorage.removeItem(storageKeyFor(projectPath));
                        forgetKept('scriptflow');
                        await handleLoadProject(projectPath, { skipSaveCurrent: true });
                    }}
                />
            )}
            {showMediaHealth && projectPath && (
                <MediaHealthDialog folderPath={projectPath} onClose={() => setShowMediaHealth(false)} />
            )}
            {projectNewerVersion && (
                <div
                    role="alert"
                    className="flex flex-wrap items-center gap-3 border-b border-warn bg-amber-50 px-4 py-3 text-sm text-amber-950"
                >
                    <div className="min-w-0 flex-1">
                        <strong>Read-only:</strong> this project was saved by a newer version of the editor (format {projectNewerVersion.fileVersion};
                        this build reads up to {projectNewerVersion.supported}). Saving is paused so nothing the newer version added is lost.
                    </div>
                    <button
                        type="button"
                        className="rounded-lg border border-warn bg-white px-3 py-1.5 font-semibold hover:bg-amber-100"
                        onClick={() => void saveProjectAt(undefined, { asNew: true })}
                    >
                        Save a copy
                    </button>
                </div>
            )}
            <RemoteCursorOverlay
                presence={realtimePresence}
                localCollaboratorId={localCollaborator.id}
            />
            <div className="app-frame__body">
                <SidebarComponent
                    nav={workspaceNav}
                    activeWorkspace={localAiShown ? 'LOCAL_AI' : activeWorkspace}
                    onSwitch={handleManualWorkspaceSwitch}
                    uiMode={uiMode}
                    collapsed={sidebarCollapsed}
                    projectName={projectName || storyBible.title}
                    projectStatus={sidebarProjectStatus}
                    onOpenProject={() => setProjectMenuOpen(true)}
                    onOpenSettings={() => setShowSettings(true)}
                    settingsOpen={showSettings && !settingsPopup && !showOnboarding && !localAiShown}
                    onCloseSettings={() => setShowSettings(false)}
                />
                <div className="app-frame__content">
                    {!isElectron && (trialExpired || lowCredits) && (
                        <div className="app-banner app-banner--warm">
                            <div>
                                {trialExpired && 'Your 7‑day trial ended. Choose a plan to keep full access.'}
                                {!trialExpired && lowCredits && 'Low credits. Top up to continue hosted generation.'}
                                {!trialExpired && creditsExhausted && ' Credits are exhausted. Generation is paused until top-up.'}
                            </div>
                            <a href="./studio.html" className="app-banner__action">
                                Open Billing
                            </a>
                        </div>
                    )}
                    {!isDirector && requestSummaries.length > 0 && (
                        <div className="app-banner">
                            <div>
                                <div className="app-banner__title">Director requests</div>
                                <div className="app-banner__text">
                                    {requestSummaries.length} change request{requestSummaries.length === 1 ? '' : 's'} pending.
                                </div>
                            </div>
                            <div className="app-banner__chips">
                                {requestSummaries.map((request) => (
                                    <span key={request.id} className="status-chip status-chip--warm">
                                        {request.type} {request.action} {request.targetName}
                                        {request.affectedShots.length > 0 ? ` → shots ${request.affectedShots.join(', ')}` : ''}
                                    </span>
                                ))}
                            </div>
                        </div>
                    )}
                    <main id="app-main" tabIndex={-1} ref={mainSurfaceRef} className={`app-main-surface ${blockForBilling ? 'pointer-events-none opacity-45' : ''}`}>
                        {!showSettings && PAGES_WITHOUT_OWN_HEADING.has(activeWorkspace) && workspaceNav.activeItem && <h1 className="sr-only">{workspaceNav.activeItem.name}</h1>}
                        <WorkspaceErrorBoundary
                            name="This page"
                            resetKey={`${activeWorkspace}:${showSettings}`}
                            onSaveProject={() => saveProjectAtRef.current(undefined, { throwOnError: true })}
                            onGoHome={() => setActiveWorkspace('DASHBOARD', 'error-boundary')}
                        >
                            {!showSettings && activeWorkspace !== 'RUNS' && <RunBanner projectPath={projectPath} />}
                            <Suspense fallback={<div className="pk-empty" role="status" aria-live="polite">Opening page…</div>}>
                                {(!showOnboarding && showSettings && !settingsPopup) ? renderSettings(true) : renderWorkspace()}
                            </Suspense>
                        </WorkspaceErrorBoundary>
                        {/* The Upscale page keeps its queue and results while another page is shown (audit F-0102). */}
                        {(activeWorkspace === 'UPSCALE' && !(!showOnboarding && showSettings && !settingsPopup)) || upscaleHasWork ? (
                            <div style={{ display: activeWorkspace === 'UPSCALE' && !(!showOnboarding && showSettings && !settingsPopup) ? 'contents' : 'none' }}>
                                <Suspense fallback={null}>
                                    <UpscaleWorkspace
                    seed={upscaleSeed}
                    onConsumeSeed={() => setUpscaleSeed(null)}
                    apiKeyReady={apiKeyReady}
                    costRates={effectiveCostRates}
                    onAddGeneratedMedia={(item) => ownedSetters.setMediaItems(prev => (prev.some(entry => entry.id === item.id) ? prev : [...prev, item]))}
                    onHasWorkChange={setUpscaleHasWork}
                    mediaItems={mediaItems}
                    references={references}
                    shotPrompts={shotPrompts}
                    recentProjects={recentProjects}
                    currentProjectName={projectName || storyBible.title}
                    currentProjectPath={projectPath}
                />
                                </Suspense>
                            </div>
                        ) : null}
                        {/* A Nodes run keeps the page alive (audit F-0040): its progress and Stop are there on return. */}
                        {(activeWorkspace === 'NODES' && !(!showOnboarding && showSettings && !settingsPopup)) || nodesRunning ? (
                            <div style={{ display: activeWorkspace === 'NODES' && !(!showOnboarding && showSettings && !settingsPopup) ? 'contents' : 'none' }}>
                                <Suspense fallback={null}>
                                    <NodeWorkspace
                    key={projectPath || 'unsaved-nodes'}
                    nodeGraph={nodeGraph}
                    onNodeGraphChange={setNodeGraph}
                    onUpdateMediaItem={(item) => setMediaItems(prev => prev.map(entry => entry.id === item.id ? { ...entry, ...item } : entry))}
                    onAddGeneratedMedia={(item) => ownedSetters.setMediaItems(prev => (prev.some(entry => entry.id === item.id) ? prev : [...prev, item]))}
                    onRunningChange={setNodesRunning}
                    apiKeyReady={apiKeyReady}
                    mediaItems={mediaItems}
                    references={references}
                    shotPrompts={shotPrompts}
                    onUpdateShotPrompts={setShotPrompts}
                    recentProjects={recentProjects}
                    currentProjectName={projectName || storyBible.title}
                    currentProjectPath={projectPath}
                />
                                </Suspense>
                            </div>
                        ) : null}
                        {(() => {
                            const shownToolId = (!showOnboarding && showSettings && !settingsPopup) ? null : activeWorkspace;
                            if (shownToolId && findStudioTool(shownToolId)?.keepAlive) keptToolsRef.current.add(shownToolId);
                            return [...keptToolsRef.current].map((id) => (
                                <div key={id} style={{ display: id === shownToolId ? 'contents' : 'none' }}>
                                    <StudioToolHost
                                        tool={findStudioTool(id)!}
                                        studio={{ context: mcpContextRef.current, tools: projectAgentExecutor }}
                                        onAddGeneratedMedia={(item) => ownedSetters.setMediaItems(prev => (prev.some(entry => entry.id === item.id) ? prev : [...prev, item]))}
                                        onOpenSettings={() => setShowSettings(true)}
                                        onNavigate={(workspace) => setActiveWorkspace(workspace as Workspace)}
                                        onAddToTimeline={(item) => { setMediaItems(prev => (prev.some(entry => entry.id === item.id) ? prev : [...prev, item])); appendMediaToTimeline(item, { startTime: playheadPosition }); }}
                                    />
                                </div>
                            ));
                        })()}
                    </main>
                    {isPostPage(activeWorkspace) && (
                        <PostPageBar
                            active={activeWorkspace}
                            allowed={new Set(allowedWorkspaces)}
                            onSelect={handleManualWorkspaceSwitch}
                            summary={`${timelineClips.length} clip${timelineClips.length === 1 ? '' : 's'} · ${mediaItems.length} media${selectedClipId ? ' · clip selected' : ''}`}
                        />
                    )}
                </div>
            </div>
            {blockForBilling && (
                <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/70 backdrop-blur-sm">
                    <div className="mx-6 w-full max-w-md rounded-2xl border border-warn/30 bg-surface/95 p-6 text-center text-fg shadow-2xl">
                        <div className="text-xs uppercase tracking-[0.22em] text-warn">Billing Required</div>
                        <h2 className="mt-2 text-xl font-semibold">
                            {trialExpired ? 'Trial ended' : 'Credits exhausted'}
                        </h2>
                        <p className="mt-2 text-sm text-fg-muted">
                            {trialExpired
                                ? 'Choose a plan or buy credits to continue using the web app.'
                                : 'Top up your hosted credits to continue AI generation in the web app.'}
                        </p>
                        <div className="mt-5 flex items-center justify-center gap-3">
                            <a
                                href="./studio.html"
                                className="rounded-full bg-amber-300 px-4 py-2 text-xs font-semibold text-slate-900 hover:bg-amber-200"
                            >
                                Open Billing
                            </a>
                            <button
                                type="button"
                                className="rounded-full border border-line-strong px-4 py-2 text-xs text-fg hover:bg-card"
                                onClick={() => refreshBilling(teamId)}
                            >
                                Refresh Status
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {activeWorkspace !== 'AI_ASSISTANT' && (
                <FloatingActionButton
                    page={activeWorkspace}
                    onAssistantClick={() => setIsAssistantVisible(true)}
                    onLiveClick={() => setIsLiveVisible(true)}
                    showLiveAction={showLiveConversationTool}
                />
            )}

            {isAssistantVisible && (
                <>
                    <button
                        type="button"
                        className="fixed inset-0 z-[60] bg-black/50 backdrop-blur-[1px]"
                        onClick={() => setIsAssistantVisible(false)}
                        aria-label="Close assistant"
                    />
                    <div className="assistant-drawer fixed inset-y-0 right-0 z-[70] w-full max-w-md border-l border-line bg-panel shadow-2xl" role="dialog" aria-modal="true" aria-label="AI Assistant quick popup">
                        <AIAssistant
                            apiKeyReady={apiKeyReady}
                            tools={assistantTools}
                            toolExecutor={scopedAiToolExecutor}
                            context={assistantContext}
                            onUserTurnStart={handleAssistantTurnStart}
                            prefill={assistantPrefill}
                            surface="popup"
                            projectId={assistantProjectId}
                            projectPath={projectPath}
                            projectLabel={projectName || storyBible.title || 'Untitled project'}
                            onConversationContextChange={handleAssistantConversationContextChange}
                            agentControl={(
                                <StudioAgentStrip
                                    state={studioAgentState}
                                    activeTask={activeStudioAgentTask}
                                    approvalBundle={studioAgentApprovalBundle}
                                    selectedClipId={selectedClipId}
                                    showQuickActions={false}
                                    mode={startupPreferences.studioAgentMode}
                                    approvalMode={startupPreferences.studioAgentApprovalMode}
                                    yielded={studioAgentYieldedToManualControl}
                                    yieldReason={studioAgentYieldReason}
                                    originLabel={`${projectName || storyBible.title || 'Untitled project'} · ${assistantActiveThread.title}`}
                                    onExecute={executeStudioAgent}
                                    onResumeTaskQueue={resumeStudioAgentFromUi}
                                    onApprovePending={approveStudioAgentAction}
                                    onRejectPending={() => rejectStudioAgentAction()}
                                    onYield={yieldStudioAgentToManual}
                                    onStop={stopStudioAgentRun}
                                    onModeChange={handleStudioAgentModeChange}
                                    onApprovalModeChange={handleStudioAgentApprovalModeChange}
                                    controlActive={studioAgentAssistantControlActive}
                                />
                            )}
                            onClose={() => setIsAssistantVisible(false)}
                            onOpenWorkspace={() => {
                                setIsAssistantVisible(false);
                                setActiveWorkspace('AI_ASSISTANT');
                            }}
                        />
                    </div>
                </>
            )}

            {isLiveVisible && (
                <LiveConversation
                    apiKeyReady={apiKeyReady}
                    onClose={() => setIsLiveVisible(false)}
                    directorTools={directorTools}
                    directorToolExecutor={directorToolExecutor}
                    systemInstruction={`You are a Director AI Assistant for a video editor.
            Current Playhead: ${playheadPosition.toFixed(2)}s.
            Selected Clip ID: ${selectedClipId || 'None'}.
            Tracks: ${timelineTracks.map(t => t.type).join(', ')}.
            Available actions: Split clips, toggle playback, delete clips, zoom effects, mute music, auto-mix audio.
                    Listen to the user's voice command and execute the tool.`}
                />
            )}

            <OnboardingModal
                isOpen={showOnboarding}
                theme={theme}
                onSelectTheme={setTheme}
                startupPreferences={startupPreferences}
                onUpdateStartupPreferences={setStartupPreferences}
                hasAnyApiKey={hasAnyApiKeyConfigured}
                onApiKeysChanged={() => {
                    setApiKeysRevision((value) => value + 1);
                    if (hasAnyLocalApiKey()) setApiKeyReady(true);
                }}
                onOpenApiSettings={() => {
                    setShowOnboarding(false);
                    setShowSettings(true);
                }}
                onOpenAssistant={() => setIsAssistantVisible(true)}
                onNavigateWorkspace={setActiveWorkspace}
                onComplete={completeOnboarding}
                uiMode={uiMode}
                onSelectUIMode={setUiMode}
            />

            {(!showOnboarding && showSettings && settingsPopup) && renderSettings(false)}
            {showPricing && (
                <PricingScreen
                    onSelectPlan={(plan) => {
                        if (!user) return;
                        setUser({ ...user, plan });
                    }}
                    onClose={() => setShowPricing(false)}
                    usageLedger={usageLedger}
                    costSettings={costSettings}
                    onUpdateCostSettings={setCostSettings}
                    projectName={projectName || storyBible.title || 'Untitled Project'}
                    canView={canViewPricing}
                    activeRole={activeRole}
                />
            )}
            <OptionsModal
                isOpen={!!modalConfig}
                config={modalConfig}
                onClose={() => setModalConfig(null)}
                onSubmit={async (values, pricing) => {
                    if (
                        pricing &&
                        pricing.mode !== 'byok' &&
                        pricing.provider &&
                        pricing.kind
                    ) {
                        const validation = await validateHostedGeneration({
                            provider: pricing.provider,
                            kind: pricing.kind,
                            model: pricing.model,
                            units: pricing.units,
                            credits: pricing.credits,
                        });
                        if (!validation.ok) {
                            notify(validation.message || 'Hosted generation blocked by billing guardrail.');
                            return;
                        }
                    }
                    if (modalSubmitHandler) {
                        await modalSubmitHandler(values, pricing);
                    }
                }}
            />

            {showAbout && user && (
                <AboutModal
                    user={user}
                    onClose={() => setShowAbout(false)}
                />
            )}
        </div>
    );
}

export default App;
