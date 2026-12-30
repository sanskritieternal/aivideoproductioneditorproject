// Shared types of the Project Hub: studio automation bindings, workspace props, tab, moodboard, library and relight types.

import type React from 'react';
import type {
    MediaItem,
    StoryBible,
    ProjectCollaboration,
    ProjectSyncConfig,
    ProjectCollaborativeLock,
    ReferenceItem,
    ShotPrompt,
    ShotContinuityReview,
    ShotVideoReview,
    ShotVideoTakeComparison,
    CreatureWorkshop,
    ScriptLength,
    RecentProject,
    SceneWallState,
    SetDesignAsset,
} from '../../types';
import type { StudioToolContext } from '../../mcp/toolModules';
import type { StoryProjectFeature } from '../../sdk/storyProjectDefaults';
import type { ProductionPhase } from './phases';

export type ProjectSyncStatus = {
    state: 'idle' | 'checking' | 'up-to-date' | 'incoming' | 'error';
    message?: string;
    lastCheckedAt?: string;
    incoming?: { by?: string; at?: string };
    lock?: { by?: string; at?: string; isActive?: boolean };
};

export type ProjectHubStudioAutomationBindings = {
    writeProjectScript: (payload: {
        prompt: string;
        length?: ScriptLength;
        mode?: 'fast' | 'slow';
    }) => Promise<{ detail: string; script: string }>;
    improveProjectScript: (payload?: {
        instruction?: string;
        targetScore?: number;
        maxPasses?: number;
    }) => Promise<{ detail: string; score?: number; passesApplied: number }>;
    generateProjectConcepts: (payload?: {
        isCancelled?: () => boolean;
        limit?: number;
    }) => Promise<{ detail: string; generatedCount: number }>;
    generateEnvironmentAngles: (payload?: {
        environmentName?: string;
    }) => Promise<{ detail: string; generatedCount: number }>;
    buildEnvironment3d: (payload?: {
        environmentName?: string;
        engine?: string;
    }) => Promise<{ detail: string; builtCount: number }>;
    runDirectorPass: () => Promise<{ detail: string; shotCount: number }>;
    applyDirectorTreatment: () => Promise<{ detail: string; shotCount: number }>;
    generateStoryboardImages: (payload?: { limit?: number }) => Promise<{ detail: string; generatedCount: number }>;
    generateStoryboardVideos: (payload?: { limit?: number }) => Promise<{ detail: string; generatedCount: number }>;
    recordNarration?: (payload: { check?: boolean; isCancelled?: () => boolean }) => Promise<{ pending: number; detail?: string; problem?: string }>;
    buildSoundtrack?: (payload: { check?: boolean; isCancelled?: () => boolean }) => Promise<{ pending: number; detail?: string; problem?: string }>;
    assembleRoughCut?: (payload: { check?: boolean }) => Promise<{ pending: number; detail?: string; problem?: string }>;
    renderFinalVideo?: (payload: { check?: boolean }) => Promise<{ pending: number; detail?: string; problem?: string }>;
    /** Image and video model pickers: current choice and every option. */
    getModels: () => ProjectHubModelCatalog;
    setModels: (payload: { imageModel?: string; videoModel?: string; aspectRatio?: string }) => { imageModel: string; videoModel: string; aspectRatio: string };
    /** One shot's storyboard frame / video, or one reference image, with the selected models. Throws with the hub's error. */
    generateShotImage: (payload: { shot: number }) => Promise<{ detail: string }>;
    generateShotVideo: (payload: { shot: number }) => Promise<{ detail: string }>;
    generateReferenceImage: (payload: { referenceId: string; instruction?: string }) => Promise<{ detail: string }>;
    /** Outfit model picker; "same" resolves to the image model's edit sibling (or Seedream). */
    getOutfitModels: () => { current: string; resolved: string; options: Array<{ id: string; label: string; group: string }> };
    setOutfitModel: (model: string) => void;
    /** Render one outfit: the character's base reference image (+ clothing refs) through the outfit model. */
    renderOutfit: (payload: { characterId: string; outfitId: string }) => Promise<{ detail: string }>;
    /** The hub's own planner: outfits from the script, then renders them. */
    planOutfits: (payload: { characterId: string; count?: number }) => Promise<{ detail: string }>;
    /** Storyboard continuity auto-refine (Gemini reviews each frame and re-renders up to 3 times). */
    getStoryboardOptions: () => { autoRefine: boolean };
    setStoryboardOptions: (payload: { autoRefine?: boolean }) => void;
    getFilmingOptions: () => { autoRefine: boolean };
    setFilmingOptions: (payload: { autoRefine?: boolean }) => void;
    /** Visual continuity review of rendered frames (screen-order neighbours + references); stores the review on each shot. */
    reviewContinuity: (payload: { shots: number[] }) => Promise<Array<{ shot: number; review?: ShotContinuityReview; error?: string }>>;
    /** Gemini watches the filmed takes (with sound), scores them and, with compareVersions, picks the best take; stored on each shot. */
    reviewVideos: (payload: { shots: number[]; compareVersions?: boolean; selectBest?: boolean; force?: boolean; isCancelled?: () => boolean }) => Promise<Array<{ shot: number; error?: string; takes?: string[]; reviews?: ShotVideoReview[]; comparison?: ShotVideoTakeComparison | null; selectedVideoUrl?: string }>>;
    /** One new view of a reference from a camera yaw (180 = reverse side), stored with its angles. */
    generateReferenceAngle: (payload: { referenceId: string; yaw: number; note?: string }) => Promise<{ url: string }>;
    generateCharacterSheet: (payload: { referenceId: string; model?: string }) => Promise<{ url: string }>;
    runCreatureStep: (payload: { referenceId: string; creature: CreatureWorkshop; step: 'clay' | 'claySheet' | 'face' | 'material' | 'combine'; materialId?: string }) => Promise<Partial<CreatureWorkshop>>;
};

export type ProjectHubModelOption = { id: string; label: string; provider: string; goodFor?: string; tasks?: readonly string[]; availability?: string; verification?: string };

export type ProjectHubModelCatalog = {
    image: { current: string; options: ProjectHubModelOption[] };
    video: { current: string; options: ProjectHubModelOption[] };
    /** Frame for concept and storyboard renders (the Concept tab's aspect picker). */
    aspectRatio: { current: string; options: string[] };
};

export interface ProjectHubWorkspaceProps {
    storyBible: StoryBible;
    setStoryBible: React.Dispatch<React.SetStateAction<StoryBible>>;
    projectPath: string | null;
    /** The project name the top bar shows (can differ from the story title and the folder name). */
    projectName?: string | null;
    projectSync: ProjectSyncConfig;
    setProjectSync: React.Dispatch<React.SetStateAction<ProjectSyncConfig>>;
    projectCollaboration: ProjectCollaboration;
    setProjectCollaboration: React.Dispatch<React.SetStateAction<ProjectCollaboration>>;
    syncStatus: ProjectSyncStatus;
    activeProfileName: string;
    onReloadProject: () => void;
    onPushToCloud: () => void;
    onPullFromCloud: () => void;
    shotPrompts: ShotPrompt[];
    /** Current project timeline size, used only as the truthful delivery prerequisite denominator. */
    timelineClipCount?: number;
    /** The app's timeline and media context, used to place the planned soundtrack and transitions. */
    studioContext?: StudioToolContext;
    setShotPrompts: React.Dispatch<React.SetStateAction<ShotPrompt[]>>;
    onRoughCutReady: (newMedia: MediaItem[]) => void;
    /** The project's media, so kept clip parts of a long shot can be used again. */
    mediaItems?: MediaItem[];
    apiKeyReady: boolean;
    setApiKeyReady: (isReady: boolean) => void;
    setMediaItems: React.Dispatch<React.SetStateAction<MediaItem[]>>;
    references: ReferenceItem[];
    setReferences: React.Dispatch<React.SetStateAction<ReferenceItem[]>>;
    recentProjects: RecentProject[];
    onOpenProjectPicker: () => void;
    onCreateNewProject?: (folderPath: string, name: string) => Promise<boolean> | boolean;
    onOpenSettings?: () => void;
    onOpenWorkspace?: (workspace: 'EXPORT' | 'PROJECTS' | 'BRAND_KIT') => void;
    /** Starts the Autonomous run for these project folders (the Setup page's "Save and run"). */
    onRunAutonomous?: (paths: string[]) => void;
    /** Opens the Upscale page with these pictures queued at the 8K size (nothing runs until the user starts it there). */
    onSendPicturesToUpscale?: (pictures: Array<{ name: string; url: string }>) => void;
    canUseSceneWall?: boolean;
    sceneWallEnabled?: boolean;
    sceneWallState?: SceneWallState | null;
    onChangeSceneWallState?: (next: SceneWallState) => void;
    onToggleSceneWallFeature?: (enabled: boolean) => void;
    onBuildSceneWallFromContext?: (sourceName?: string) => void;
    allowedPhases?: ProductionPhase[];
    initialPhase?: ProductionPhase;
    requestedPhase?: ProductionPhase | null;
    collaborativeLocks?: ProjectCollaborativeLock[];
    onActivityChange?: (activity: {
        activePhase: ProductionPhase;
        activeShotNumber: number | null;
    }) => void;
    onBindStudioAutomation?: (bindings: ProjectHubStudioAutomationBindings | null) => void;
    /** This project's AI chat. When given, an optional "AI Chat" entry sits above the numbered steps. */
    chatPanel?: React.ReactNode;
    allowedFeatures?: StoryProjectFeature[];
    disabledFeatures?: StoryProjectFeature[];
    onSendWorldMeshToSetDesign?: (asset: SetDesignAsset) => void;
    onAskAssistant?: (prompt: string) => void;
    /** Render only the Team layer (collaboration, sync, chat) as its own workspace. */
    teamMode?: boolean;
}

export type ConceptEntityTab = 'characters' | 'environments' | 'props' | 'branding' | 'brand_kit';
export type ConceptCharacterSubtab = 'base_ref' | 'angles' | 'outfits' | 'ages';
export type ConceptEnvironmentSubtab = 'base_ref' | 'angles' | 'time_of_day';
export type ConceptPropSubtab = 'base_ref' | 'angles' | 'state';
export type ConceptBrandingSubtab = 'base_ref' | 'variations';
export type ReferenceSuggestion = { type: 'character' | 'environment' | 'product' | 'prop'; name: string; description: string };
export type MoodboardImage = { id: string; url: string };
export type MoodboardLinkDecision = 'pending' | 'approved' | 'rejected';

export type MoodboardLinkRollback =
    | { kind: 'linked'; referenceBefore: ReferenceItem }
    | { kind: 'created'; referenceId: string }
    | { kind: 'none' };

export type MoodboardLinkReportEntry = {
    itemId: string;
    label: string;
    type: 'character' | 'environment' | 'product' | 'prop';
    confidence: number;
    action: 'linked' | 'created' | 'skipped';
    targetName?: string;
    reason: string;
    decision: MoodboardLinkDecision;
    rollback: MoodboardLinkRollback;
};

export type LibraryAsset = {
    id: string;
    name: string;
    url: string;
    projectName: string;
    detail?: string;
    source?: string;
};

export type LibraryTarget =
    | { kind: 'reference'; id: string }
    | { kind: 'shot'; shot: number };

export type RelightTarget =
    | { kind: 'reference'; id: string }
    | { kind: 'shot'; shot: number };

export type RelightModel = 'gemini' | 'replicate' | 'veo-studio';
