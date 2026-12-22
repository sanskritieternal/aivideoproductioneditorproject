/**
 * Auteur Script Studio — version history: snapshots of `AuteurScriptState.scriptText` over time,
 * restore, and a crude "how different" summary. Pure functions over `AuteurScriptState`, following
 * the same style as the Choreography page's score library (`src/choreography/scoreLibrary.ts`):
 * plain data in/data out, nothing mutated, nothing imported from any other page.
 */
import type { AuteurScriptState, AuteurSnapshot } from './types.ts';

/** Automatic snapshots are capped at this many; the oldest auto snapshot is dropped (FIFO) to make
 * room for a new one. Manual and pre-restore snapshots never count toward this cap and are never
 * evicted to make room. */
export const MAX_AUTO_SNAPSHOTS = 30;

let counter = 0;

/** A short id, unique within one running app — good enough for a local snapshot list. */
const nextId = (): string => {
  counter += 1;
  return `auteur-snap-${Date.now().toString(36)}-${counter}-${Math.random().toString(36).slice(2, 8)}`;
};

/**
 * Appends a snapshot of the CURRENT `state.scriptText`. When this is the 31st (or later) `'auto'`
 * snapshot, the oldest existing `'auto'` snapshot is dropped first; `'manual'` and `'pre-restore'`
 * snapshots are never evicted and do not count toward the cap. Returns a new state.
 */
export function takeSnapshot(state: AuteurScriptState, kind: AuteurSnapshot['kind'], label?: string): AuteurScriptState {
  const existing = state.snapshots ?? [];
  const branchName = state.activeBranchId ? state.branches?.find((entry) => entry.id === state.activeBranchId)?.name : undefined;
  const snapshot: AuteurSnapshot = {
    id: nextId(),
    scriptText: state.scriptText,
    createdAt: new Date().toISOString(),
    kind,
    ...(label ? { label } : {}),
    ...(branchName ? { branchName } : {}),
  };

  let next = existing;
  if (kind === 'auto') {
    const autoCount = existing.filter((entry) => entry.kind === 'auto').length;
    if (autoCount >= MAX_AUTO_SNAPSHOTS) {
      const oldestAutoIndex = existing.findIndex((entry) => entry.kind === 'auto');
      next = oldestAutoIndex >= 0 ? [...existing.slice(0, oldestAutoIndex), ...existing.slice(oldestAutoIndex + 1)] : existing;
    }
  }

  return { ...state, snapshots: [...next, snapshot] };
}

/**
 * Restores `state.scriptText` to the snapshot with this id. First takes an automatic `'pre-restore'`
 * snapshot of the current text (so the restore itself can be undone), then sets the text. A no-op
 * — returns `state` unchanged, no snapshot taken — when `snapshotId` is not found.
 */
export function restoreSnapshot(state: AuteurScriptState, snapshotId: string): AuteurScriptState {
  const existing = state.snapshots ?? [];
  const target = existing.find((entry) => entry.id === snapshotId);
  if (!target) return state;

  const withPreRestore = takeSnapshot(state, 'pre-restore');
  return { ...withPreRestore, scriptText: target.scriptText };
}

export interface SnapshotDiffSummary {
  /** Lines present in `newText` but not in `oldText` (by exact line content, not position). */
  added: number;
  /** Lines present in `oldText` but not in `newText`. */
  removed: number;
  sameLength: boolean;
}

/**
 * A crude, line-set-based "how different" summary: counts of lines only in the new text and only
 * in the old text. This is NOT an exact LCS diff — a line moved or duplicated is not tracked
 * specially, only counted by how many copies of it exist in each text — but it is good enough for
 * a UI to show "roughly how different" two snapshots are.
 */
export function diffSnapshots(oldText: string, newText: string): SnapshotDiffSummary {
  const oldLines = oldText.split('\n');
  const newLines = newText.split('\n');

  const countOf = (lines: string[]): Map<string, number> => {
    const counts = new Map<string, number>();
    for (const line of lines) counts.set(line, (counts.get(line) ?? 0) + 1);
    return counts;
  };

  const oldCounts = countOf(oldLines);
  const newCounts = countOf(newLines);

  let added = 0;
  for (const [line, newCount] of newCounts) added += Math.max(0, newCount - (oldCounts.get(line) ?? 0));

  let removed = 0;
  for (const [line, oldCount] of oldCounts) removed += Math.max(0, oldCount - (newCounts.get(line) ?? 0));

  return { added, removed, sameLength: oldLines.length === newLines.length };
}

export interface SnapshotListEntry {
  id: string;
  createdAt: string;
  label?: string;
  kind: AuteurSnapshot['kind'];
  branchName?: string;
}

/** An automatic snapshot, but not more than one in `everyMs`: small edits in a row would push the older ones out. */
export function takeAutoSnapshot(state: AuteurScriptState, everyMs = 60_000, now = Date.now()): AuteurScriptState {
  const last = (state.snapshots ?? []).filter((entry) => entry.kind === 'auto').pop();
  return last && now - new Date(last.createdAt).getTime() < everyMs ? state : takeSnapshot(state, 'auto');
}

/** The saved snapshots' id/createdAt/label/kind only (no script text, for a lightweight list view),
 * newest first. */
export function listSnapshots(state: AuteurScriptState): SnapshotListEntry[] {
  const existing = state.snapshots ?? [];
  // Reverse first (so same-millisecond snapshots already read newest-inserted-first), then a
  // stable sort by timestamp: ties keep that order, so "newest first" holds even when several
  // snapshots share one millisecond (e.g. a tight loop adding many auto snapshots in a test).
  return [...existing]
    .reverse()
    .map(({ id, createdAt, label, kind, branchName }) => ({ id, createdAt, ...(label ? { label } : {}), kind, ...(branchName ? { branchName } : {}) }))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}
