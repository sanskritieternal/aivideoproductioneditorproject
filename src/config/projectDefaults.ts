// The empty values of a project and the small readers that fill the gaps of a saved one (moved out of App.tsx, audit WP-45).
import { TimelineTrack, StoryBible, ProjectCollaboration, ProjectSyncConfig, ShotPrompt, ReviewData, UsageLedger, CostSettings } from '../types';
import { createDefaultWorldbuildingState } from '../data/worldbuildingTypes';
import { DEFAULT_COST_RATES, DEFAULT_MODEL_RATES, mergeSavedRates } from '../data/defaultCostRates';

export const INITIAL_TRACKS: TimelineTrack[] = [
    { id: 'video-1', type: 'video', isLocked: false, isMuted: false, isTargeted: true, isSolo: false },
    { id: 'audio-1', type: 'audio', isLocked: false, isMuted: false, isTargeted: true, isSolo: false },
];

export const INITIAL_BIBLE: StoryBible = {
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

export const DEFAULT_PROJECT_COLLABORATION: ProjectCollaboration = {
    collaborators: [],
    chatThreads: [],
    meetingLinks: [],
    storageLinks: [],
};

export const DEFAULT_PROJECT_SYNC: ProjectSyncConfig = {
    provider: undefined,
    rootPath: '',
    autoSync: true,
};

export const INITIAL_REVIEW_DATA: ReviewData = {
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

export const INITIAL_USAGE_LEDGER: UsageLedger = {
    entries: [],
};

export const DEFAULT_COST_SETTINGS: CostSettings = {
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

export const normalizeReviewData = (value?: ReviewData | null): ReviewData => ({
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

export const normalizeShotPromptList = (shots?: ShotPrompt[]) => {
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

export const normalizeCostSettings = (value?: CostSettings | null): CostSettings => ({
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

export const AUTOSAVE_META_KEY = 'autosave_meta_v1';

export const nextPaint = () =>
    new Promise<void>((resolve) => {
        if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
            setTimeout(resolve, 0);
            return;
        }
        // A hidden or occluded window gets no animation frames; agents drive the app from the background.
        const fallback = window.setTimeout(resolve, 120);
        window.requestAnimationFrame(() => { window.clearTimeout(fallback); resolve(); });
    });

export type ProjectSyncStatus = {
    state: 'idle' | 'checking' | 'up-to-date' | 'incoming' | 'error';
    message?: string;
    lastCheckedAt?: string;
    incoming?: { by?: string; at?: string };
    lock?: { by?: string; at?: string; isActive?: boolean };
};

export type ProjectHubPhase =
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

export type AutosaveSettings = {
    enabled: boolean;
    debounceMs: number;
    minIntervalMs: number;
    recoverOnCrash: boolean;
};
