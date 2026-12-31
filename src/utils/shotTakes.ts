// A shot's takes of one kind, and putting one of them in use. One rule for every page that shows takes.
import type { ShotPrompt } from '../types';

export type ShotTakeKind = 'image' | 'video';

/** The saved takes, with the one on the shot added when the list does not hold it. */
export const takesOf = (shot: ShotPrompt, kind: ShotTakeKind): string[] => {
  const list = ((kind === 'video' ? shot.videoVersions : shot.imageVersions) || []).filter(Boolean);
  const current = kind === 'video' ? shot.videoUrl : shot.imageUrl;
  return current && !list.includes(current) ? [...list, current] : list;
};

export const takeInUseIndex = (shot: ShotPrompt, kind: ShotTakeKind): number => {
  const list = takesOf(shot, kind);
  const current = kind === 'video' ? shot.videoUrl : shot.imageUrl;
  const at = current ? list.indexOf(current) : -1;
  return at >= 0 ? at : list.length - 1;
};

export const withTakeInUse = (shot: ShotPrompt, kind: ShotTakeKind, url: string): ShotPrompt => {
  const list = takesOf(shot, kind);
  const next = list.includes(url) ? list : [...list, url];
  return kind === 'video'
    ? { ...shot, videoUrl: url, videoVersions: next, selectedVideoIndex: next.indexOf(url) }
    : { ...shot, imageUrl: url, imageVersions: next, selectedVersionIndex: next.indexOf(url) };
};

/**
 * A new voice-over for a shot: it is in use, and it joins the voice takes with the one it replaces, so the Shot & Take
 * Manager can play and choose between them (audit F-0375).
 */
export const withVoiceover = (shot: ShotPrompt, url: string): Pick<ShotPrompt, 'voiceoverUrl' | 'voiceoverVersions' | 'selectedVoiceoverIndex'> => {
  const list = [...(shot.voiceoverVersions || [])];
  for (const take of [shot.voiceoverUrl, url]) if (take && !list.includes(take)) list.push(take);
  return { voiceoverUrl: url, voiceoverVersions: list, selectedVoiceoverIndex: list.indexOf(url) };
};
