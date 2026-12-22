/**
 * Lip sync on an existing clip (plan 103, ADD-01): the models, what each costs, and how the recording is made exactly as long as the picture.
 * No model page states what happens when the two lengths differ in the same way, so the app never leaves it to them: the recording is laid
 * on a track of the clip's own length before it is sent. Pure code, so it runs under node's test runner.
 */

/** A recording and where it goes: `at` is seconds from the start of the clip (may be negative when the recording begins earlier). */
export type AudioPlacement = { samples: Float32Array; rate: number; at: number; sourceIn?: number; sourceSeconds?: number; gain?: number };

export type LipSyncModelId = 'latentsync' | 'veed-lipsync' | 'heygen-precision' | 'sync-3';

export type LipSyncModel = {
  id: LipSyncModelId;
  endpoint: string;
  label: string;
  use: string;
  /** Request fields that only this model takes. */
  extra: Record<string, unknown>;
  /** The unit of the price list for a clip of this many seconds. */
  units: (seconds: number) => number;
  unitLabel: 'clip' | 'minute' | 'second';
};

export const LIP_SYNC_MODELS: LipSyncModel[] = [
  // $0.20 up to 40 s, then $0.005 a second: that is one unit up to 40 s and seconds / 40 units after it.
  { id: 'latentsync', endpoint: 'fal-ai/latentsync', label: 'LatentSync', use: 'Draft', extra: {}, units: (seconds) => Math.max(1, seconds / 40), unitLabel: 'clip' },
  { id: 'veed-lipsync', endpoint: 'veed/lipsync', label: 'VEED Lipsync', use: 'Draft, longer clips', extra: {}, units: (seconds) => seconds / 60, unitLabel: 'minute' },
  // Without this field HeyGen may change the length of the clip to follow the words.
  { id: 'heygen-precision', endpoint: 'fal-ai/heygen/v3/lipsync/precision', label: 'HeyGen Precision', use: 'Final', extra: { enable_dynamic_duration: false }, units: (seconds) => seconds, unitLabel: 'second' },
  { id: 'sync-3', endpoint: 'fal-ai/sync-lipsync/v3', label: 'sync-3', use: 'Final, close-ups', extra: { sync_mode: 'cut_off' }, units: (seconds) => seconds / 60, unitLabel: 'minute' },
];

export const lipSyncModel = (id: string): LipSyncModel => {
  const model = LIP_SYNC_MODELS.find((entry) => entry.id === id);
  if (!model) throw new Error(`There is no lip sync model called "${id}".`);
  return model;
};

export const buildLipSyncInput = (id: string, videoUrl: string, audioUrl: string): Record<string, unknown> => ({ video_url: videoUrl, audio_url: audioUrl, ...lipSyncModel(id).extra });

export const LIP_SYNC_RATE = 44100;
/** The desktop app cuts at most this much out of a video, and longer runs are better done clip by clip. */
export const LIP_SYNC_MAX_SECONDS = 600;

/** Lays recordings on one silent mono track of exactly `seconds`. What reaches past either end is left out. */
export const layOnTrack = (placements: AudioPlacement[], seconds: number, rate: number = LIP_SYNC_RATE): Float32Array => {
  const track = new Float32Array(Math.max(0, Math.round(seconds * rate)));
  for (const { samples, rate: from, at, sourceIn = 0, sourceSeconds, gain = 1 } of placements) {
    const length = Math.min(sourceSeconds ?? Infinity, samples.length / from - sourceIn);
    const first = Math.round(at * rate);
    const count = Math.max(0, Math.round(length * rate));
    for (let i = Math.max(0, -first); i < count && first + i < track.length; i += 1) {
      const position = (sourceIn + i / rate) * from;
      const left = Math.floor(position);
      const a = samples[left] ?? 0;
      const b = samples[left + 1] ?? a;
      track[first + i] = Math.max(-1, Math.min(1, track[first + i] + (a + (b - a) * (position - left)) * gain));
    }
  }
  return track;
};

export const isSilent = (track: Float32Array): boolean => { for (const value of track) if (Math.abs(value) > 0.003) return false; return true; };

/** What the user should know before paying. Null when there is nothing to say. */
export const lipSyncLengthNote = (clipSeconds: number, voiceSeconds: number): string | null => {
  const over = voiceSeconds - clipSeconds;
  if (over > 0.1) return `The recording is ${over.toFixed(1)} s longer than the clip. Its end will be cut off. Make the line shorter or the clip longer first.`;
  if (over < -0.5) return `The recording ends ${(-over).toFixed(1)} s before the clip. The mouth stays still for that part.`;
  return null;
};

export const lipSyncProblem = (input: { seconds: number; speed?: number; ramped?: boolean; hasVoice: boolean }): string | null => {
  if (!(input.seconds > 0.2)) return 'This clip is too short.';
  if (input.seconds > LIP_SYNC_MAX_SECONDS) return 'This clip is longer than 10 minutes. Split it first.';
  if (input.ramped || (input.speed !== undefined && Math.abs(input.speed - 1) > 0.001)) return 'This clip plays at a changed speed, so the mouth would not fit the voice. Set its speed to 1 first.';
  if (!input.hasVoice) return 'Choose the recording that the person should say.';
  return null;
};

/** The result against the length asked for: a longer one is trimmed on the timeline, a shorter one is reported. */
export const checkResultLength = (asked: number, got: number, fps = 30): { ok: boolean; note: string } => {
  if (!got) return { ok: false, note: 'The length of the new clip could not be read. Check its end.' };
  const frame = 1 / Math.max(1, fps);
  if (Math.abs(got - asked) <= frame + 0.001) return { ok: true, note: '' };
  if (got > asked) return { ok: true, note: `The model made it ${(got - asked).toFixed(2)} s longer. The extra end is trimmed.` };
  return { ok: false, note: `The model made it ${(asked - got).toFixed(2)} s shorter than the original. Check its end.` };
};
