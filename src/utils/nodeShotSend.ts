/** Several node results to storyboard shots at once: first a list of what would change, then the change. Pure. */
import type { ShotPrompt } from '../types';
import { canSendToShot, linkedShotId, sendResultToShot, shotName, type NodeResult } from './nodeShotLink.ts';

type SendNode = { id: string; type?: string; data: { label?: string; params?: Record<string, unknown> } };
export type ShotSend = {
  nodeId: string;
  label: string;
  result: NodeResult;
  shotId: string | null;
  shotName: string;
  /** What the shot shows now. */
  before: string | null;
  versionsBefore: number;
  versionAfter: number;
  /** False when this result is already a version of the shot: it is only selected. */
  added: boolean;
  problem?: string;
  note?: string;
};

/** Every node that has a result, with the change it would make. `targets` overrides the linked shot of a node. */
export const previewSends = (nodes: readonly SendNode[], shots: readonly ShotPrompt[], resultOf: (node: SendNode) => NodeResult | null, targets: Record<string, string> = {}): ShotSend[] => {
  let working = shots.slice() as ShotPrompt[];
  const rows: ShotSend[] = [];
  for (const node of nodes) {
    const result = canSendToShot(node.type) ? resultOf(node) : null;
    if (!result) continue;
    const shotId = node.id in targets ? targets[node.id] || null : linkedShotId(node.data.params);
    const original = shots.find((shot) => shot.shotId === shotId);
    const row: ShotSend = { nodeId: node.id, label: node.data.label || node.id, result, shotId, shotName: original ? shotName(original) : '', before: null, versionsBefore: 0, versionAfter: 0, added: false };
    if (!shotId) { rows.push({ ...row, problem: 'Choose a shot.' }); continue; }
    if (!original) { rows.push({ ...row, problem: 'This shot is no longer in the storyboard.' }); continue; }
    const video = result.type === 'video';
    const now = working.find((shot) => shot.shotId === shotId)!;
    const versions = (video ? now.videoVersions : now.imageVersions) ?? [];
    const current = (video ? now.videoUrl : now.imageUrl) || null;
    const sent = sendResultToShot(working, shotId, result);
    if (sent.ok === false) { rows.push({ ...row, problem: sent.error }); continue; }
    working = sent.shots;
    rows.push({ ...row, before: (video ? original.videoUrl : original.imageUrl) || null, versionsBefore: current && !versions.includes(current) ? versions.length + 1 : versions.length, versionAfter: sent.versionIndex + 1, added: sent.added });
  }
  // Two results for one shot are both kept; only the last one is shown in it.
  return rows.map((row, i) => (!row.problem && rows.slice(i + 1).some((later) => !later.problem && later.shotId === row.shotId && later.result.type === row.result.type)
    ? { ...row, note: 'Another result goes to this shot after it. Both are kept; the later one is selected.' } : row));
};

/** Sends the rows in order. All or nothing: when one cannot be sent, the shots stay as they were. */
export const applySends = (shots: readonly ShotPrompt[], rows: readonly ShotSend[], lasting: Record<string, string> = {}): { ok: true; shots: ShotPrompt[] } | { ok: false; error: string } => {
  let next = shots.slice() as ShotPrompt[];
  for (const row of rows) {
    if (row.problem || !row.shotId) return { ok: false, error: `${row.label}: ${row.problem || 'Choose a shot.'}` };
    const sent = sendResultToShot(next, row.shotId, row.result, lasting);
    if (sent.ok === false) return { ok: false, error: `${row.label}: ${sent.error}` };
    next = sent.shots;
  }
  return { ok: true, shots: next };
};
