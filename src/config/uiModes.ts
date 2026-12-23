import type { Workspace } from '../types';
import { studioToolIdsForMode } from '../workspaces/studioToolsRegistry.ts';

export type UIMode = 'beginner' | 'advanced' | 'pro';

export const UI_MODE_STORAGE_KEY = 'ui_mode_v1';
export const DEFAULT_UI_MODE: UIMode = 'beginner';

export const UI_MODE_META: Record<UIMode, { label: string; description: string; emoji: string }> = {
    beginner: {
        label: 'Simple',
        description: 'Perfect to get started — just the tools you need.',
        emoji: '🎬',
    },
    advanced: {
        label: 'Standard',
        description: 'Balanced tools for most projects.',
        emoji: '🎯',
    },
    pro: {
        label: 'Pro',
        description: 'Full studio workflow with all advanced controls.',
        emoji: '⚡',
    },
};

const MODE_WORKSPACES: Record<UIMode, Workspace[]> = {
    beginner: [
        'DASHBOARD',
        'PROJECTS',
        'DISTRIBUTION',
        'PROJECT',
        'MICRODRAMA',
        'BRAND_KIT',
        'SCRIPTFLOW',
        'BULK_QUEUE',
        'IMPORT',
        'DESIGN',
        'IMAGE_GEN',
        'VIDEO_GEN',
        'EDIT',
        'VOICE',
        'SOUND',
        'EXPORT',
        'PLUGINS',
        'LOCAL_AI',
        'GUIDE',
        'CHANGELOG',

        'ERROR_LOG',
        'MCP',
        'TEAM',
        'AI_ASSISTANT',
    ],
    advanced: [
        'DASHBOARD',
        'PROJECTS',
        'DISTRIBUTION',
        'PROJECT',
        'MICRODRAMA',
        'ASSET_LIBRARY',
        'MOODBOARD',
        'BRAND_KIT',
        'NOTEBOOKLM',
        'PLUGINS',
        'LOCAL_AI',
        'SCRIPT_GEN_RUNS',
        'SCRIPT_GEN_TOPICS',
        'SCRIPT_GEN_WIZARD',
        'SCRIPT_GEN_LIBRARY',
        'SCRIPT_GEN_SETTINGS',
        'GUIDE',
        'CHANGELOG',

        'ERROR_LOG',
        'MCP',
        'TEAM',
        'SCRIPTFLOW',
        'AUTEUR_SCRIPT_STUDIO',
        'BULK_QUEUE',
        'IMPORT',
        'DESIGN',
        'IMAGE_GEN',
        'VIDEO_GEN',
        'NODES',
        'SCENE_MAP',
        'PREVIS',
        'CHOREOGRAPHY',
        'AVATAR',
        'VOICE',
        'SOUND',
        'EDIT',
        'PHOTO',
        'UPSCALE',
        'COMPOSITING',
        'TRIM',
        'POST',
        'ANALYSIS',
        'AI_ASSISTANT',
        'REVIEW',
        'SCRIPT_CUE_TIMELINE',
        'REQUESTS',
        'EXPORT',
        'SHOT_MANAGER',
    ],
    pro: [
        'DASHBOARD',
        'PROJECTS',
        'DISTRIBUTION',
        'PROJECT',
        'MICRODRAMA',
        'ASSET_LIBRARY',
        'SHOT_MANAGER',
        'MOODBOARD',
        'BRAND_KIT',
        'NOTEBOOKLM',
        'PLUGINS',
        'LOCAL_AI',
        'SCRIPT_GEN_RUNS',
        'SCRIPT_GEN_TOPICS',
        'SCRIPT_GEN_WIZARD',
        'SCRIPT_GEN_LIBRARY',
        'SCRIPT_GEN_SETTINGS',
        'GUIDE',
        'CHANGELOG',

        'ERROR_LOG',
        'MCP',
        'DESIGN_SYSTEM',
        'TEAM',
        'SCRIPTFLOW',
        'AUTEUR_SCRIPT_STUDIO',
        'BULK_QUEUE',
        'IMPORT',
        'DESIGN',
        'IMAGE_GEN',
        'VIDEO_GEN',
        'NODES',
        'SET_DESIGN',
        'SCENE_MAP',
        'PREVIS',
        'CHOREOGRAPHY',
        'WORLD_GEN',
        'AVATAR',
        'VOICE',
        'SOUND',
        'EDIT',
        'PHOTO',
        'UPSCALE',
        'COMPOSITING',
        'TRIM',
        'POST',
        'ANALYSIS',
        'AI_ASSISTANT',
        'REVIEW',
        'SCRIPT_CUE_TIMELINE',
        'REQUESTS',
        'EXPORT',
    ],
};

const BEGINNER_LABELS: Partial<Record<Workspace, string>> = {
    PROJECT: 'My Project',
    MICRODRAMA: '9:16 Microdrama',
    IMPORT: 'Upload',
    DESIGN: 'Design',
    IMAGE_GEN: 'Make Image',
    VIDEO_GEN: 'Make Video',
    EDIT: 'Edit Video',
    SOUND: 'Music',
    EXPORT: 'Download',
};

const ADVANCED_LABELS: Partial<Record<Workspace, string>> = {
    IMAGE_GEN: 'Img Gen',
    VIDEO_GEN: 'Vid Gen',
    COMPOSITING: 'Comp',
    ANALYSIS: 'QC',
};

const BEGINNER_GROUP_LABELS: Record<string, string> = {
    PROJECTS: 'Start',
    CREATE: 'Create',
    EDITING: 'Edit',
    REVIEW: 'Review',
    DELIVERY: 'Finish',
};

const ADVANCED_GROUP_LABELS: Record<string, string> = {
    PROJECTS: 'Project',
    CREATE: 'Build',
    EDITING: 'Post',
    REVIEW: 'Review',
    DELIVERY: 'Ship',
};

export const normalizeUIMode = (value: unknown): UIMode => {
    if (value === 'beginner' || value === 'advanced' || value === 'pro') {
        return value;
    }
    return DEFAULT_UI_MODE;
};

export const getAllowedWorkspacesForMode = (mode: UIMode): Workspace[] => {
    return [...MODE_WORKSPACES[mode], ...(studioToolIdsForMode(mode) as Workspace[])];
};

export const filterWorkspacesForRole = (workspaces: Workspace[], isDirector: boolean): Workspace[] => {
    return workspaces.filter((workspace) => {
        if (workspace === 'REVIEW') return isDirector;
        if (workspace === 'REQUESTS') return !isDirector;
        return true;
    });
};

export const getWorkspaceDisplayLabel = (workspace: Workspace, fallback: string, mode: UIMode): string => {
    if (mode === 'beginner') {
        return BEGINNER_LABELS[workspace] || fallback;
    }
    if (mode === 'advanced') {
        return ADVANCED_LABELS[workspace] || fallback;
    }
    return fallback;
};

export const getWorkspaceGroupDisplayLabel = (groupId: string, fallback: string, mode: UIMode): string => {
    if (mode === 'beginner') {
        return BEGINNER_GROUP_LABELS[groupId] || fallback;
    }
    if (mode === 'advanced') {
        return ADVANCED_GROUP_LABELS[groupId] || fallback;
    }
    return fallback;
};
