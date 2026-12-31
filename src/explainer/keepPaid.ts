// What a new plan, another language or another shape would throw away, and what of it can stay
// (audit F-0027). Pictures, clips and voice may have cost credit.

import { pictureKey } from './compose.ts';
import type { PictureResults, PlannedScript } from './explainerSession.ts';
import type { ClipResults } from './stickman.ts';

export type PaidWork = { pictures: number; clips: number; voice: boolean };

export const paidWork = (results: PictureResults, clips: ClipResults, hasVoice: boolean): PaidWork => ({
  pictures: Object.values(results).filter((entry) => entry.state === 'done').length,
  clips: Object.values(clips).filter((entry) => entry.state === 'done').length,
  voice: hasVoice,
});

/** The question to ask before those are discarded, or null when nothing finished would be lost. */
export const lossQuestion = (lost: PaidWork): string | null => {
  const parts = [
    lost.pictures ? `${lost.pictures} picture${lost.pictures === 1 ? '' : 's'}` : '',
    lost.clips ? `${lost.clips} clip${lost.clips === 1 ? '' : 's'}` : '',
    lost.voice ? 'the recorded voice' : '',
  ].filter(Boolean);
  if (!parts.length) return null;
  return `This discards ${parts.join(', ')}. Making them again may use provider credits.`;
};

/** A new plan keeps what was made for the scenes whose words did not change, with the ideas they were made from. */
export const carryUnchanged = (before: PlannedScript, after: PlannedScript, results: PictureResults, clips: ClipResults) => {
  const planned: PlannedScript = { scenes: after.scenes, cues: [...after.cues] };
  const keptResults: PictureResults = {};
  const keptClips: ClipResults = {};
  after.scenes.forEach((scene, index) => {
    const old = before.scenes.findIndex((entry) => entry.text === scene.text);
    if (old < 0) return;
    planned.cues[index] = before.cues[old];
    before.cues[old].forEach((_cue, k) => {
      const made = results[pictureKey(old, k)];
      if (made?.state === 'done') keptResults[pictureKey(index, k)] = made;
    });
    const clip = clips[String(old)];
    if (clip?.state === 'done') keptClips[String(index)] = clip;
  });
  return { planned, results: keptResults, clips: keptClips };
};
