// Earlier versions of the script and the shot list: how they are compared and put back (audit WP-43).
import type { ShotPrompt } from '../types';

export type VersionKind = 'script' | 'shot-list';

/** history/replaced/<kind>_2026-12-31T10-20-30.json, as keepReplacedCopy writes it. */
export const readCopyName = (name: string): { kind: VersionKind; when: Date } | null => {
  const found = /^(script|shot-list)_(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})\.json$/.exec(name);
  if (!found) return null;
  return { kind: found[1] as VersionKind, when: new Date(`${found[2]}T${found[3]}:${found[4]}:${found[5]}Z`) };
};

export type ScriptLine = { text: string; change: 'same' | 'removed' | 'added' };

/** Line by line: "removed" is only in the earlier version, "added" only in the one that is open. */
export const diffScript = (earlier: string, open: string): ScriptLine[] => {
  const a = earlier.split(/\r?\n/);
  const b = open.split(/\r?\n/);
  // Very long scripts would need too much memory for a full comparison: they are shown as one replaced by the other.
  if (a.length * b.length > 4_000_000) return [...a.map((text) => ({ text, change: 'removed' as const })), ...b.map((text) => ({ text, change: 'added' as const }))];
  const table = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i -= 1) for (let j = b.length - 1; j >= 0; j -= 1) table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
  const out: ScriptLine[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { out.push({ text: a[i], change: 'same' }); i += 1; j += 1; }
    else if (j >= b.length || (i < a.length && table[i + 1][j] >= table[i][j + 1])) { out.push({ text: a[i], change: 'removed' }); i += 1; }
    else { out.push({ text: b[j], change: 'added' }); j += 1; }
  }
  return out;
};

const sameShot = (list: ShotPrompt[], shot: ShotPrompt) => (shot.shotId ? list.find((entry) => entry.shotId === shot.shotId) : list.find((entry) => !entry.shotId && entry.shot === shot.shot));

export type ShotChange = { shot: number; change: 'only in the version' | 'only in the open list' | 'changed'; before?: string; after?: string };

const words = (shot: ShotPrompt) => [shot.description, shot.voiceoverText].filter(Boolean).join(' — ');

export const diffShots = (earlier: ShotPrompt[], open: ShotPrompt[]): ShotChange[] => {
  const changes: ShotChange[] = [];
  for (const shot of earlier) {
    const now = sameShot(open, shot);
    if (!now) changes.push({ shot: shot.shot, change: 'only in the version', before: words(shot) });
    else if (words(now) !== words(shot) || now.shot !== shot.shot) changes.push({ shot: shot.shot, change: 'changed', before: words(shot), after: words(now) });
  }
  for (const shot of open) if (!sameShot(earlier, shot)) changes.push({ shot: shot.shot, change: 'only in the open list', after: words(shot) });
  return changes;
};

/** Each kind of media: the address in use, its takes and which take it is. */
const MEDIA = [
  { url: 'imageUrl', list: 'imageVersions', index: 'selectedVersionIndex' },
  { url: 'videoUrl', list: 'videoVersions', index: 'selectedVideoIndex' },
  { url: 'voiceoverUrl', list: 'voiceoverVersions', index: 'selectedVoiceoverIndex' },
] as const;

/** Notes and scores belong to the shot (by its id), not to the version of its words. */
const KEPT = ['shotManagerNote', 'qa', 'continuityReview', 'videoReviews', 'videoTakeComparison'] as const;

// An address of the editor's memory is gone after a restart.
const alive = (url: unknown): url is string => typeof url === 'string' && url !== '' && !url.startsWith('blob:');

/**
 * The shot list of an earlier version, ready to use: its words and order, and for a shot that is still there the newer
 * picture, clip and voice (the version's own join the takes) and the notes and scores.
 */
export const restoredShots = (earlier: ShotPrompt[], open: ShotPrompt[]): ShotPrompt[] => earlier.map((old) => {
  const now = sameShot(open, old) as Record<string, any> | undefined;
  const out: Record<string, any> = { ...old, isGenerating: false, isAngleGenerating: false, voiceoverIsGenerating: false };
  for (const { url, list, index } of MEDIA) {
    const takes = [...(now?.[list] || []), now?.[url], ...((old as any)[list] || []), (old as any)[url]].filter(alive);
    const unique = [...new Set(takes)];
    const current = alive(now?.[url]) ? now![url] : alive((old as any)[url]) ? (old as any)[url] : undefined;
    out[url] = current;
    out[list] = unique.length ? unique : undefined;
    out[index] = current ? unique.indexOf(current) : undefined;
  }
  if (now?.generatedBy) out.generatedBy = now.generatedBy;
  for (const key of KEPT) if (now?.[key] !== undefined) out[key] = now[key];
  return out as ShotPrompt;
});
