/** Runs one lip sync job from a dialog's choices (plan 103, ADD-01). It lives outside the page, so closing the dialog or the page does not stop it. */
import type { MediaItem, TimelineClip, TimelineTrack } from '../types';
import type { LikenessConsent } from './aiChange';
import { checkResultLength, isSilent, layOnTrack, lipSyncModel, type AudioPlacement, type LipSyncModelId } from './lipSync';
import { lipSyncVideoWithFal } from './falAudioService';
import { decodeAudioBytes } from './voiceSampleDecode';

export type LipSyncSource = {
  name: string;
  url: string;
  /** The used part of the video. */
  start: number;
  seconds: number;
  mediaId?: string;
};

/** One recording to choose. `load` gives it as placements on the clip's own time. */
export type LipSyncVoice = {
  id: string;
  label: string;
  load: () => Promise<AudioPlacement[]>;
  /** The recording is already heard somewhere else in the film, so the new clip must be silent. */
  heardElsewhere?: boolean;
};

export type LipSyncRequest = { source: LipSyncSource; voice: LipSyncVoice; modelId: LipSyncModelId; consent: LikenessConsent; onStatus?: (message: string) => void };
export type LipSyncResult = { item: MediaItem; note: string; silent: boolean };

const loadSound = async (url: string, name: string) => decodeAudioBytes(await (await fetch(url)).arrayBuffer(), name);

export const fileVoice = (file: File): LipSyncVoice => ({
  id: 'file', label: file.name,
  load: async () => { const { samples, rate } = await decodeAudioBytes(await file.arrayBuffer(), file.name); return [{ samples, rate, at: 0 }]; },
});

export const urlVoice = (id: string, label: string, url: string, heardElsewhere = false): LipSyncVoice => ({
  id, label, heardElsewhere,
  load: async () => { const { samples, rate } = await loadSound(url, label); return [{ samples, rate, at: 0 }]; },
});

/** The audio tracks that are heard under a clip, each as one recording. */
export const voicesUnderClip = (clip: TimelineClip, clips: TimelineClip[], tracks: TimelineTrack[], media: MediaItem[]): LipSyncVoice[] => {
  const byId = new Map(media.map((item) => [item.id, item]));
  return tracks.filter((track) => track.type === 'audio').flatMap((track) => {
    const under = clips.filter((entry) => entry.trackId === track.id && !entry.disabled && entry.end > clip.start && entry.start < clip.end && byId.get(entry.mediaId)?.type === 'audio');
    if (!under.length) return [];
    const names = under.map((entry) => byId.get(entry.mediaId)!.name);
    return [{
      id: track.id,
      label: `${track.name}: ${names[0]}${names.length > 1 ? ` and ${names.length - 1} more` : ''}`,
      heardElsewhere: true,
      load: () => Promise.all(under.map(async (entry) => {
        const { samples, rate } = await loadSound(byId.get(entry.mediaId)!.url, byId.get(entry.mediaId)!.name);
        if (Math.abs((entry.speed || 1) - 1) > 0.001) throw new Error('A recording on this track plays at a changed speed. Set its speed to 1 first.');
        return { samples, rate, at: entry.start - clip.start, sourceIn: entry.sourceIn ?? 0, sourceSeconds: entry.end - entry.start };
      })),
    }];
  });
};

export const runLipSync = async ({ source, voice, modelId, consent, onStatus }: LipSyncRequest): Promise<LipSyncResult> => {
  onStatus?.('Reading the recording…');
  const track = layOnTrack(await voice.load(), source.seconds);
  if (isSilent(track)) throw new Error('No voice is heard under this clip in that recording. Nothing was sent.');
  const item = await lipSyncVideoWithFal(source.url, { modelId, start: source.start, seconds: source.seconds, track, onStatus });
  const { note } = checkResultLength(source.seconds, item.duration ?? 0);
  return {
    item: {
      ...item,
      name: `${source.name.replace(/\.[a-z0-9]{2,4}$/i, '')} (lip sync).mp4`,
      aiChange: { kind: 'lip-sync', provider: 'fal', model: lipSyncModel(modelId).label, at: new Date().toISOString(), consent, ...(source.mediaId ? { sourceMediaId: source.mediaId } : {}), sourceName: source.name },
    },
    note,
    silent: Boolean(voice.heardElsewhere),
  };
};

/**
 * The clip on the timeline takes the new take in place of the old one. The old file stays in the Media Bin. Null when the clip was removed or
 * cut differently while the model worked: then the new take only goes to the Media Bin.
 */
export const putTakeInClip = (current: TimelineClip | undefined, asked: { mediaId?: string; start: number; seconds: number }, result: LipSyncResult): TimelineClip | null => {
  if (!current || current.mediaId !== asked.mediaId) return null;
  const from = current.sourceIn ?? 0;
  if (Math.abs(from - asked.start) > 0.02 || Math.abs((current.end - current.start) - asked.seconds) > 0.02) return null;
  return { ...current, mediaId: result.item.id, sourceIn: 0, sourceOut: Math.min(asked.seconds, result.item.duration || asked.seconds), ...(result.silent ? { volume: 0 } : {}) };
};
