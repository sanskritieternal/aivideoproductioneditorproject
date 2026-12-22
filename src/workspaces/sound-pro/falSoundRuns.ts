/**
 * What the Sound browser decides before and around a paid fal sound run
 * (Mirelo SFX, SAM Audio). No browser, network or React here, so it runs under
 * node:test.
 */
import { isPublicHttpUrl, isVideoSource } from '../../services/falAudioHelpers.ts';
import type { TimelineClip } from '../../types.ts';

export const MIRELO_MAX_SECONDS = 10;

const round = (value: number) => Math.round(value * 100) / 100;

export const clampMireloSeconds = (value: number): number =>
  (Number.isFinite(value) ? Math.min(MIRELO_MAX_SECONDS, Math.max(1, round(value))) : MIRELO_MAX_SECONDS);

export const clampMireloVariants = (value: number): number =>
  (Number.isFinite(value) ? Math.min(4, Math.max(1, Math.round(value))) : 2);

export type MireloClipRange = {
  /** Where in the source video the clip starts. */
  startOffset: number;
  /** Source seconds the clip uses. */
  clipSeconds: number;
  /** Seconds asked from Mirelo by default (1–10). */
  duration: number;
};

/** The part of the source video a timeline clip shows. */
export const mireloRangeForClip = (clip: Pick<TimelineClip, 'start' | 'end' | 'sourceIn' | 'sourceOut'>): MireloClipRange => {
  const trimmed = Number.isFinite(clip.sourceIn) && Number.isFinite(clip.sourceOut) ? Number(clip.sourceOut) - Number(clip.sourceIn) : 0;
  const clipSeconds = trimmed > 0 ? trimmed : Math.max(0, clip.end - clip.start);
  return {
    startOffset: Number.isFinite(clip.sourceIn) ? Math.max(0, Number(clip.sourceIn)) : 0,
    clipSeconds: round(clipSeconds),
    duration: clipSeconds > 0 ? clampMireloSeconds(clipSeconds) : MIRELO_MAX_SECONDS,
  };
};

type Payload = { base64: string; mimeType: string };

/**
 * A public address goes to fal as it is; anything local (blob:, file:, app media)
 * is read into memory first, because the app's own reader handles addresses that
 * a plain fetch cannot.
 */
export const toFalSource = async (url: string, readPayload: (url: string) => Promise<Payload>, kind: 'video' | 'audio-or-video'): Promise<Payload | string> => {
  if (isPublicHttpUrl(url)) return url;
  const payload = await readPayload(url);
  if (kind === 'video' && !payload.mimeType.startsWith('video/')) return { ...payload, mimeType: 'video/mp4' };
  return payload;
};

/** MIME type for a picked file; some containers (.mkv) arrive without one. */
export const pickedFileMimeType = (file: { type: string; name: string }): string =>
  file.type || (isVideoSource(null, file.name) ? 'video/mp4' : 'audio/wav');

export type PaidQuestion = { title: string; message: string };

export const mireloQuestion = (input: { clipName: string; startOffset: number; duration: number; variants: number }): PaidQuestion => ({
  title: 'Generate sound effects with Mirelo?',
  message: `“${input.clipName}” is sent to fal, and Mirelo SFX 2.0 makes ${input.variants} variants of ${input.duration} s, starting ${round(input.startOffset)} s into the video.\n\nThis spends credits on your fal account.`,
});

export const samAudioQuestion = (input: { sourceName: string; prompt: string; includeResidual: boolean }): PaidQuestion => ({
  title: 'Separate with SAM Audio?',
  message: `“${input.sourceName}” is sent to fal, and SAM Audio isolates “${input.prompt}”${input.includeResidual ? ' (and returns the rest as a second track)' : ''}. The whole file is processed.\n\nThis spends credits on your fal account.`,
});

export type PaidFalDeps = {
  hasAccess: () => Promise<boolean>;
  checkSpend: () => { ok: boolean; reason?: string };
  confirm: (question: PaidQuestion) => Promise<boolean>;
  recordSpend: () => void;
};

// One shape (not a union): the project builds without strictNullChecks.
export type PaidFalOutcome<T> = { value?: T; stopped?: string };

export type PickUp = {
  /** Is this very request already running at fal? */
  isRunning: () => Promise<boolean>;
  /** Tell the person that the running job is being picked up. */
  announce: () => void;
};

/**
 * Key, spending limit and the user's yes, in that order; only then the run.
 * The spend is counted after the run, success or not (a submitted job is billed),
 * so the queue's own limit check does not count this run twice.
 * A request that is already running at fal was asked about and counted when it started: it is only fetched.
 */
export const runPaidFalSound = async <T>(deps: PaidFalDeps, question: PaidQuestion, run: () => Promise<T>, pickUp?: PickUp): Promise<PaidFalOutcome<T>> => {
  if (!(await deps.hasAccess())) return { stopped: 'Add a fal API key in Settings to run this.' };
  // When it cannot be told, the run is treated as a new one: asking once too often costs nothing.
  if (pickUp && await pickUp.isRunning().catch(() => false)) {
    pickUp.announce();
    return { value: await run() };
  }
  const spend = deps.checkSpend();
  if (!spend.ok) return { stopped: spend.reason || 'The spending limit was reached.' };
  if (!(await deps.confirm(question))) return { stopped: 'Cancelled. Nothing was sent.' };
  try {
    return { value: await run() };
  } finally {
    deps.recordSpend();
  }
};
