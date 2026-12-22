import type { MediaItem } from '../types.ts';
import { entryFromClip, type ClipLike, type ItemLike, type VoiceHistoryEntry } from './voiceHistory.ts';

/**
 * What the Voice page does with the history, apart from drawing it: which finished clips still have to be saved, saving one through the
 * desktop bridge, and turning an entry back into something the page can play or add to Media. The bridge and the file reading are passed in,
 * so this runs under node's test runner.
 */

export type HistoryBridge = {
  save: (payload: { entry: VoiceHistoryEntry; bytes: Uint8Array }) => Promise<{ ok: boolean; entry?: VoiceHistoryEntry; dropped?: string[]; error?: string }>;
};

export type FinishedClip = ClipLike & { id: string; status: string; silent?: boolean; item?: (ItemLike & { url: string }) | undefined };

/** The finished, spoken clips whose audio has not been saved yet. A clip that is only a pause has no voice and is never kept. */
export const clipsToSave = (clips: FinishedClip[], saved: Set<string>): Array<{ clip: FinishedClip; item: ItemLike & { url: string } }> =>
  clips.flatMap((clip) => (clip.status === 'done' && clip.item && !clip.silent && !saved.has(clip.item.id) ? [{ clip, item: clip.item }] : []));

export type AudioFile = { bytes: Uint8Array; mime: string };

/** Saves one finished clip. Never throws: a clip that cannot be kept must not break the page that made it. */
export const saveFinishedClip = async (
  bridge: HistoryBridge,
  clip: FinishedClip,
  item: ItemLike & { url: string },
  deps: { readAudio: (url: string) => Promise<AudioFile>; now: () => number },
): Promise<{ ok: boolean; entry?: VoiceHistoryEntry; dropped?: string[]; error?: string }> => {
  try {
    const audio = await deps.readAudio(item.url);
    if (!audio.bytes.length) return { ok: false, error: 'The clip has no sound.' };
    const entry = entryFromClip(clip, item, { size: audio.bytes.length, mime: audio.mime || 'audio/mpeg' }, deps.now());
    return await bridge.save({ entry, bytes: audio.bytes });
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
};

/** The media item for an entry, so it can be added to Media or the timeline. Same id as when it was made, so Media never holds it twice. */
export const mediaItemFromHistory = (entry: VoiceHistoryEntry, url: string): MediaItem => ({
  id: entry.id,
  name: entry.name,
  type: 'audio',
  url,
  source: 'generated',
  ...(entry.generatedBy ? { generatedBy: entry.generatedBy } : {}),
  prompt: entry.text,
  ...(typeof entry.duration === 'number' ? { duration: entry.duration } : {}),
  ...(entry.wordTimings?.length ? { wordTimings: entry.wordTimings } : {}),
  ...(entry.wordTimingSource ? { wordTimingSource: entry.wordTimingSource } : {}),
});

/** What "speak again" puts in the text box: the line as it was written (with its directives), else as shown. */
export const speakAgainText = (entry: VoiceHistoryEntry): string => entry.raw ?? entry.text;

/** The engines whose clips cost credits to make again, for the note beside "Speak again". */
export const PAID_ENGINES = ['elevenlabs', 'gemini', 'minimax', 'azure', 'sarvam'] as const;
export const costsCredits = (entry: VoiceHistoryEntry): boolean => (PAID_ENGINES as readonly string[]).includes(entry.engine);
