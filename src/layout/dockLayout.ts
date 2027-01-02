/**
 * Dockable Workspace Panel Layout Contract (PKG-23).
 *
 * Pure TypeScript layout state & presets for resizable multi-panel workspaces
 * (Images, Video, Nodes, Post). Supports clamped sizes, collapse/expand toggles,
 * built-in presets (`default`, `review`, `focus`), and safe JSON persistence.
 */

export type DockPresetId = 'default' | 'review' | 'focus';

export type DockLayoutState = {
  preset: DockPresetId;
  leftWidthPx: number;
  rightWidthPx: number;
  bottomHeightPx: number;
  leftOpen: boolean;
  rightOpen: boolean;
  bottomOpen: boolean;
};

export const DOCK_LIMITS = {
  minSidePx: 200,
  maxSidePx: 520,
  minBottomPx: 110,
  maxBottomPx: 420,
} as const;

export const DOCK_PRESETS: Record<DockPresetId, DockLayoutState> = {
  default: { preset: 'default', leftWidthPx: 280, rightWidthPx: 320, bottomHeightPx: 160, leftOpen: true, rightOpen: true, bottomOpen: true },
  review: { preset: 'review', leftWidthPx: 220, rightWidthPx: 340, bottomHeightPx: 140, leftOpen: false, rightOpen: true, bottomOpen: true },
  focus: { preset: 'focus', leftWidthPx: 260, rightWidthPx: 280, bottomHeightPx: 120, leftOpen: false, rightOpen: false, bottomOpen: false },
};

const clamp = (value: number, min: number, max: number, fallback: number) =>
  Number.isFinite(value) ? Math.max(min, Math.min(max, Math.round(value))) : fallback;

export const sanitizeDockLayout = (raw: Partial<DockLayoutState> | null | undefined): DockLayoutState => {
  const preset: DockPresetId = raw?.preset === 'review' || raw?.preset === 'focus' ? raw.preset : 'default';
  const base = DOCK_PRESETS[preset];
  return {
    preset,
    leftWidthPx: clamp(raw?.leftWidthPx ?? base.leftWidthPx, DOCK_LIMITS.minSidePx, DOCK_LIMITS.maxSidePx, base.leftWidthPx),
    rightWidthPx: clamp(raw?.rightWidthPx ?? base.rightWidthPx, DOCK_LIMITS.minSidePx, DOCK_LIMITS.maxSidePx, base.rightWidthPx),
    bottomHeightPx: clamp(raw?.bottomHeightPx ?? base.bottomHeightPx, DOCK_LIMITS.minBottomPx, DOCK_LIMITS.maxBottomPx, base.bottomHeightPx),
    leftOpen: typeof raw?.leftOpen === 'boolean' ? raw.leftOpen : base.leftOpen,
    rightOpen: typeof raw?.rightOpen === 'boolean' ? raw.rightOpen : base.rightOpen,
    bottomOpen: typeof raw?.bottomOpen === 'boolean' ? raw.bottomOpen : base.bottomOpen,
  };
};

export const applyDockPreset = (preset: DockPresetId): DockLayoutState => ({ ...DOCK_PRESETS[preset] });

export const toggleDockPanel = (state: DockLayoutState, panel: 'left' | 'right' | 'bottom'): DockLayoutState => {
  if (panel === 'left') return { ...state, leftOpen: !state.leftOpen };
  if (panel === 'right') return { ...state, rightOpen: !state.rightOpen };
  return { ...state, bottomOpen: !state.bottomOpen };
};

export const serializeDockLayout = (state: DockLayoutState): string => JSON.stringify(sanitizeDockLayout(state));

export const hydrateDockLayout = (raw: string | null | undefined): DockLayoutState => {
  if (!raw) return { ...DOCK_PRESETS.default };
  try {
    return sanitizeDockLayout(JSON.parse(raw) as Partial<DockLayoutState>);
  } catch {
    return { ...DOCK_PRESETS.default };
  }
};
