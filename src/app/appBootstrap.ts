/**
 * Pure bootstrap preference readers, startup defaults, and small studio guards
 * extracted from App.tsx (PKG-06).
 */

import type { AutosaveSettings } from '../config/projectDefaults';
import { DEFAULT_SHORTCUTS } from '../utils/shortcuts.ts';
import { UI_MODE_STORAGE_KEY, normalizeUIMode, type UIMode } from '../config/uiModes.ts';
import type {
  ProjectCollaborator,
  ShortcutMap,
  StudioAgentApprovalMode,
  StudioAgentCapabilityId,
  StudioAgentControlMode,
  Theme,
  UserProfile,
  Workspace,
} from '../types';
import {
  AUTOSAVE_SETTINGS_KEY,
  DEFAULT_AUTOSAVE_SETTINGS,
  SHORTCUT_STORAGE_KEY,
  STARTUP_PREFERENCES_KEY,
  THEME_OPTIONS,
  THEME_STORAGE_KEY,
  normalizeAutosaveSettings,
} from './appConfig.ts';

export type StartupPreferences = {
  startupWorkspace: Workspace;
  autoOpenAssistant: boolean;
  studioAgentMode: StudioAgentControlMode;
  studioAgentApprovalMode: StudioAgentApprovalMode;
};

export const DEFAULT_STARTUP_PREFERENCES: StartupPreferences = {
  startupWorkspace: 'PROJECT',
  autoOpenAssistant: false,
  studioAgentMode: 'agent',
  studioAgentApprovalMode: 'important_only',
};

export const resolveStoredTheme = (stored: string | null, prefersLight = false): Theme => {
  if (stored && THEME_OPTIONS.includes(stored as Theme)) return stored as Theme;
  // Legacy themes (fantasy, cyberpunk, studio, cinematic) collapse onto the two supported looks.
  if (stored === 'studio') return 'light';
  if (stored) return 'dark';
  return prefersLight ? 'light' : 'dark';
};

export const getInitialTheme = (): Theme => {
  if (typeof window === 'undefined') return 'dark';
  const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
  const prefersLight = Boolean(window.matchMedia?.('(prefers-color-scheme: light)').matches);
  return resolveStoredTheme(stored, prefersLight);
};

export const getInitialShortcuts = (): ShortcutMap => {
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

export const getInitialAutosaveSettings = (): AutosaveSettings => {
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

export const parseStartupPreferences = (raw: string | null): StartupPreferences => {
  if (!raw) return DEFAULT_STARTUP_PREFERENCES;
  try {
    const parsed = JSON.parse(raw) as Partial<StartupPreferences>;
    const workspace = parsed.startupWorkspace;
    const isWorkspaceValid = typeof workspace === 'string' && workspace.length > 0;
    return {
      startupWorkspace: isWorkspaceValid ? (workspace as Workspace) : DEFAULT_STARTUP_PREFERENCES.startupWorkspace,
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

export const getInitialStartupPreferences = (): StartupPreferences => {
  if (typeof window === 'undefined') return DEFAULT_STARTUP_PREFERENCES;
  return parseStartupPreferences(window.localStorage.getItem(STARTUP_PREFERENCES_KEY));
};

export const getInitialUIMode = (): UIMode => {
  if (typeof window === 'undefined') return normalizeUIMode(null);
  return normalizeUIMode(window.localStorage.getItem(UI_MODE_STORAGE_KEY));
};

export const BACKGROUND_SAFE_STUDIO_AGENT_CAPABILITIES = new Set<StudioAgentCapabilityId>([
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

export const BACKGROUND_SAFE_STUDIO_AGENT_STATUSES = new Set([
  'planning',
  'acting',
  'verifying',
]);

export const mapProfileToCollaboratorRole = (
  role?: UserProfile['role'],
): ProjectCollaborator['role'] => {
  if (role === 'director') return 'admin';
  return 'editor';
};

export const isTypingTarget = (target: EventTarget | null): boolean => {
  if (!target || !(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select';
};
