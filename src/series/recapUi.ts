/** Small pure helpers for the recap and packaging page (plan 108, stage 10). */
import type { RecapShot } from './recap.ts';
import type { PackagingKind, PackagingPlan } from './packaging.ts';

/** The shot parts the page needs. `ShotPrompt` has all of them. */
export type ShotLike = { shot: number; shotId?: string; videoUrl?: string; shotLabel?: string; sceneNumber?: number; description?: string };

/** A stable id for a shot: its own id, else the number. */
export const shotKey = (shot: Pick<ShotLike, 'shot' | 'shotId'>): string => shot.shotId || `shot-${shot.shot}`;

/** A shot is filmed when it has a clip that is not a leftover marker. */
export const recapShots = (shots: ShotLike[], episodeId: string): RecapShot[] =>
  shots.map((shot) => ({ id: shotKey(shot), episodeId, filmed: Boolean(shot.videoUrl && shot.videoUrl.trim()) }));

export const shotName = (shot: ShotLike): string => `Shot ${shot.shot}${shot.sceneNumber ? ` (scene ${shot.sceneNumber})` : ''}${shot.shotLabel ? `, ${shot.shotLabel}` : ''}`;

/** "file:///..." or "https://..." stay as they are; a plain Windows or Unix path becomes a file address. */
export const addressOf = (text: string, toFileUrl: (path: string) => string): string => {
  const value = text.trim();
  if (!value) return '';
  return /^(file|https?|data|blob):/i.test(value) ? value : toFileUrl(value);
};

export const KIND_NAME: Record<PackagingKind, string> = { recap: 'Recap', intro: 'Intro', episode: 'Episode', endcard: 'End card' };

/** Widths in percent for the strip. Every block is at least 6 % wide so a short intro can still be read. */
export const stripWidths = (plan: PackagingPlan): Array<{ kind: PackagingKind; seconds: number; percent: number }> => {
  const total = plan.totalSeconds || 1;
  const raw = plan.items.map((item) => ({ kind: item.kind, seconds: item.seconds, percent: Math.max(6, (item.seconds / total) * 100) }));
  const sum = raw.reduce((all, item) => all + item.percent, 0) || 1;
  return raw.map((item) => ({ ...item, percent: Math.round((item.percent / sum) * 1000) / 10 }));
};

export const clock = (seconds: number): string => { const whole = Math.max(0, Math.round(seconds)); return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`; };
