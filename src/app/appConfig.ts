/**
 * Pure app-level configuration constants, storage keys, autosave normalization,
 * token/cost estimation, and small utility guards extracted from App.tsx (PKG-06).
 *
 * No React / DOM side effects at import time so every helper is unit-testable in Node.
 */

import type { EstimateResult } from '../components/OptionsModal';
import type { AutosaveSettings } from '../config/projectDefaults';
import type { Theme } from '../types';

export const DEFAULT_AUTOSAVE_SETTINGS: AutosaveSettings = {
  enabled: true,
  debounceMs: 20000,
  minIntervalMs: 60000,
  recoverOnCrash: true,
};

export const clampAutosaveMs = (value: number, min: number, max: number, fallback: number): number => {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
};

export const normalizeAutosaveSettings = (value?: Partial<AutosaveSettings> | null): AutosaveSettings => ({
  enabled: value?.enabled !== false,
  debounceMs: clampAutosaveMs(value?.debounceMs ?? DEFAULT_AUTOSAVE_SETTINGS.debounceMs, 3000, 180000, DEFAULT_AUTOSAVE_SETTINGS.debounceMs),
  minIntervalMs: clampAutosaveMs(value?.minIntervalMs ?? DEFAULT_AUTOSAVE_SETTINGS.minIntervalMs, 15000, 900000, DEFAULT_AUTOSAVE_SETTINGS.minIntervalMs),
  recoverOnCrash: value?.recoverOnCrash !== false,
});

export const SYNC_POLL_INTERVAL_MS = 12000;
export const LOCK_HEARTBEAT_MS = 30000;
export const LOCK_STALE_AFTER_MS = 120000;
export const LOCK_FILE_NAME = '.aivp-lock.json';
export const SESSION_ACTIVE_KEY = 'session_active_v1';
export const AUTOSAVE_SETTINGS_KEY = 'autosave_settings_v1';
export const THEME_STORAGE_KEY = 'ui_theme_v1';
export const SHORTCUT_STORAGE_KEY = 'ui_shortcuts_v1';
export const STARTUP_PREFERENCES_KEY = 'startup_preferences_v1';
export const ONBOARDING_COMPLETED_KEY = 'studio_onboarding_completed_v1';
export const SIDEBAR_COLLAPSED_KEY = 'studio_sidebar_collapsed_v1';
export const WEB_TEAM_STORAGE_KEY = 'bw_active_team_id';
export const THEME_OPTIONS: Theme[] = ['dark', 'light'];

export const TOKEN_BUDGETS = {
  video: 500,
  image: 1000,
};

export const estimatePromptTokens = (prompt: string): number => {
  const trimmed = prompt.trim();
  if (!trimmed) return 0;
  return Math.ceil(trimmed.length / 4);
};

export const buildCostEstimate = (prompt: string, budget: number, multiplier = 1): EstimateResult => {
  const tokens = estimatePromptTokens(prompt);
  const adjusted = Math.ceil(tokens * multiplier);
  const severity: EstimateResult['severity'] = adjusted >= budget ? 'high' : adjusted >= budget * 0.6 ? 'medium' : 'low';
  const detail = multiplier !== 1 ? `Quality multiplier ${multiplier.toFixed(1)}x → ${adjusted} tokens` : undefined;
  return { tokens, budget, severity, detail, adjustedTokens: adjusted };
};

export const clampRatio = (value: number): number => Math.max(0, Math.min(1, value));
