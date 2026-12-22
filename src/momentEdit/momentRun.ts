/** Runs one "Edit a moment" job. It lives outside the dialog, so closing the dialog does not stop it. */
import { localPathOf, originalUrl } from '../editSound/mediaSound.ts';
import type { LikenessConsent } from '../services/aiChange.ts';
import type { MediaItem } from '../types';
import { buildMomentInput, changesPerson, MOMENT_MODEL, momentPrompt, momentUnits, refusedChange, type MomentKind, type MomentPlan, type MomentSize } from './momentPlan.ts';

export type MomentRequest = {
  media: MediaItem;
  plan: MomentPlan;
  kind: MomentKind;
  instruction: string;
  size: MomentSize;
  /** The user said that a person is changed. */
  personTicked?: boolean;
  consent?: LikenessConsent;
  onStatus?: (message: string) => void;
};
export type VideoSource = { filePath: string } | { bytes: Uint8Array; mimeType: string };
type Made = { ok: boolean; bytes?: Uint8Array; error?: string; wrongLength?: boolean };
export type MomentBridge = {
  cut: (part: { source: VideoSource; start: number; seconds: number }) => Promise<Made>;
  fit: (part: { source: VideoSource; edited: VideoSource; start: number; seconds: number; lead: number; sentSeconds: number; soft: boolean }) => Promise<Made>;
};
/** Everything that touches the outside, so a test can run the steps without a provider or the desktop app. */
export type MomentDeps = {
  bridge?: MomentBridge;
  hasAccess: () => boolean;
  load: (url: string) => Promise<Blob>;
  upload: (blob: Blob, name: string) => Promise<string>;
  run: (endpoint: string, input: Record<string, unknown>, uploadUrl: string) => Promise<string>;
  keep: (blob: Blob) => string;
  record: (units: number) => void;
};
/** `fits` is false when the model returned another length: then the file is kept in the Media Bin and the timeline is left alone. */
export type MomentResult = { item: MediaItem; fits: boolean; note: string };

export const canEditMoments = (): boolean => Boolean((globalThis as { window?: Window }).window?.electron?.momentEdit);

const appDeps = async (): Promise<MomentDeps> => {
  const [fal, { registerBlobUrl }, { recordUsage }] = await Promise.all([import('../services/falAudioService.ts'), import('../utils/blobRegistry.ts'), import('../utils/usageTracker.ts')]);
  return {
    bridge: window.electron?.momentEdit,
    hasAccess: fal.hasFalAudioAccess,
    load: async (url) => { const response = await fetch(url); if (!response.ok) throw new Error(`A file could not be read (HTTP ${response.status}).`); return response.blob(); },
    upload: fal.uploadToFal,
    run: fal.runFalClipJob,
    keep: (blob) => registerBlobUrl(blob),
    record: (units) => { recordUsage({ provider: 'fal', model: MOMENT_MODEL.priceModel, kind: 'video', units, unitLabel: 'second', note: 'Edit a moment' }); },
  };
};

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

export const runMoment = async (request: MomentRequest, given?: MomentDeps): Promise<MomentResult> => {
  const { media, plan, kind, instruction, size, consent, onStatus } = request;
  if (plan.problem) throw new Error(plan.problem);
  if (instruction.trim().length < 3) throw new Error('Write what should change.');
  const refused = refusedChange(kind, instruction);
  if (refused) throw new Error(refused);
  if (changesPerson(kind, instruction, request.personTicked) && !consent) throw new Error('Say who is in the video first.');
  const deps = given ?? await appDeps();
  if (!deps.bridge) throw new Error('Only the desktop app can cut a part out of a video. Nothing was sent.');
  if (!deps.hasAccess()) throw new Error('This needs your fal key (Settings, AI providers). Nothing was sent.');

  onStatus?.('Cutting out the part…');
  const url = originalUrl(media);
  const filePath = localPathOf(url);
  let source: VideoSource;
  if (filePath) source = { filePath }; else { const blob = await deps.load(url); source = { bytes: new Uint8Array(await blob.arrayBuffer()), mimeType: blob.type || 'video/mp4' }; }
  const part = await deps.bridge.cut({ source, start: plan.sendStart, seconds: plan.sendSeconds });
  if (!part.ok || !part.bytes) throw new Error(`The part could not be cut out: ${part.error || 'unknown error'} Nothing was sent.`);

  onStatus?.('Uploading the part…');
  const videoUrl = await deps.upload(new Blob([part.bytes as BlobPart], { type: 'video/mp4' }), 'moment');
  onStatus?.(`${MOMENT_MODEL.label} is making the change. This can take several minutes…`);
  const madeUrl = await deps.run(MOMENT_MODEL.endpoint, buildMomentInput({ videoUrl, prompt: momentPrompt(kind, instruction), size }), videoUrl);
  deps.record(momentUnits(plan.sendSeconds, size));

  onStatus?.('Fitting the new part in…');
  // It is paid for: a short break of the connection must not lose it.
  let made: Blob;
  try { made = await deps.load(madeUrl); } catch {
    try { made = await deps.load(madeUrl); } catch (error) { throw new Error(`The new part is made and paid for, but it could not be downloaded (${error instanceof Error ? error.message : String(error)}). Save it soon from ${madeUrl}`); }
  }
  let fitted: Made;
  try { fitted = await deps.bridge.fit({ source, edited: { bytes: new Uint8Array(await made.arrayBuffer()), mimeType: made.type || 'video/mp4' }, start: plan.start, seconds: plan.seconds, lead: plan.lead, sentSeconds: plan.sendSeconds, soft: kind !== 'angle' }); } catch (error) { fitted = { ok: false, error: error instanceof Error ? error.message : String(error) }; }
  const fits = Boolean(fitted.ok && fitted.bytes);
  const name = media.name.replace(/\.[a-z0-9]{2,4}$/i, '');
  return {
    fits,
    // It is paid for, so what the model made is never thrown away.
    note: fits ? '' : `${fitted.error || 'The new part could not be fitted in.'} It is in the Media Bin with a second on each side, and the timeline was not changed.`,
    item: {
      id: `moment-${Date.now()}`, type: 'video', source: 'generated', generatedBy: MOMENT_MODEL.label, name: `${name} (changed at ${clock(plan.start)}).mp4`,
      url: deps.keep(fits ? new Blob([fitted.bytes as BlobPart], { type: 'video/mp4' }) : made), duration: fits ? plan.seconds : plan.sendSeconds,
      aiChange: { kind: 'moment-edit', provider: 'fal', model: MOMENT_MODEL.label, at: new Date().toISOString(), ...(consent ? { consent } : {}), sourceMediaId: media.id, sourceName: media.name },
    },
  };
};
