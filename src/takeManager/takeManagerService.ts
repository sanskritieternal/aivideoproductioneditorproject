// Pure, framework-free logic for the Shot & Take Manager page (plan 101).
// Operates on ShotPrompt objects without ever mutating the input. Every
// function returns a new ShotPrompt; the caller (the workspace component)
// is responsible for calling setShotPrompts with the updated array.

import type { ShotPrompt } from '../types.ts';

export type TakeKind = 'image' | 'video' | 'audio';

interface TakeFields {
  liveKey: 'imageVersions' | 'videoVersions' | 'voiceoverVersions';
  archiveKey: 'archivedImageVersions' | 'archivedVideoVersions' | 'archivedVoiceoverVersions';
  selectedKey: 'selectedVersionIndex' | 'selectedVideoIndex' | 'selectedVoiceoverIndex';
  urlKey: 'imageUrl' | 'videoUrl' | 'voiceoverUrl';
}

const FIELDS: Record<TakeKind, TakeFields> = {
  image: { liveKey: 'imageVersions', archiveKey: 'archivedImageVersions', selectedKey: 'selectedVersionIndex', urlKey: 'imageUrl' },
  video: { liveKey: 'videoVersions', archiveKey: 'archivedVideoVersions', selectedKey: 'selectedVideoIndex', urlKey: 'videoUrl' },
  audio: { liveKey: 'voiceoverVersions', archiveKey: 'archivedVoiceoverVersions', selectedKey: 'selectedVoiceoverIndex', urlKey: 'voiceoverUrl' },
};

const clampIndex = (index: number, length: number): number => {
  if (!Number.isFinite(index)) return 0;
  if (index < 0) return 0;
  if (index > length - 1) return Math.max(0, length - 1);
  return Math.floor(index);
};

/** Number of takes a shot has for the given kind (0 when the array is missing). */
export const takeCount = (shot: ShotPrompt, kind: TakeKind): number => {
  const { liveKey } = FIELDS[kind];
  const list = shot[liveKey];
  return Array.isArray(list) ? list.length : 0;
};

/**
 * Moves the take at fromIndex to toIndex within the live array for `kind`,
 * keeping the selected index pointed at the same take that was selected
 * before the move (not whatever lands at the old index).
 */
export const reorderTakes = (shot: ShotPrompt, kind: TakeKind, fromIndex: number, toIndex: number): ShotPrompt => {
  const { liveKey, selectedKey } = FIELDS[kind];
  const source = shot[liveKey];
  if (!Array.isArray(source) || source.length === 0) {
    return { ...shot };
  }

  const length = source.length;
  const from = clampIndex(fromIndex, length);
  const to = clampIndex(toIndex, length);

  const list = source.slice();
  if (from !== to) {
    const [moved] = list.splice(from, 1);
    list.splice(to, 0, moved);
  }

  const prevSelected = shot[selectedKey];
  let nextSelected: number | undefined = prevSelected;
  if (typeof prevSelected === 'number' && prevSelected >= 0 && prevSelected < length) {
    if (prevSelected === from) {
      nextSelected = to;
    } else {
      // The selected take did not move; figure out where it ended up by
      // tracking how the removal/insertion shifts indices around it.
      let shifted = prevSelected;
      if (from < shifted) shifted -= 1;
      if (to <= shifted) shifted += 1;
      nextSelected = shifted;
    }
  }

  return {
    ...shot,
    [liveKey]: list,
    [selectedKey]: nextSelected,
  } as ShotPrompt;
};

/**
 * Moves the take at `index` from the live array into the matching archive
 * array (appended at the end), removing it from the live array. Re-indexes
 * the selected index: falls back to 0 if the array is non-empty afterward,
 * or undefined if it becomes empty.
 */
export const archiveTake = (shot: ShotPrompt, kind: TakeKind, index: number): ShotPrompt => {
  const { liveKey, archiveKey, selectedKey, urlKey } = FIELDS[kind];
  const source = shot[liveKey];
  if (!Array.isArray(source) || source.length === 0) {
    return { ...shot };
  }

  const length = source.length;
  const at = clampIndex(index, length);
  const list = source.slice();
  const [taken] = list.splice(at, 1);
  if (taken === undefined) {
    return { ...shot };
  }

  const archive = Array.isArray(shot[archiveKey]) ? (shot[archiveKey] as string[]).slice() : [];
  archive.push(taken);

  const prevSelected = shot[selectedKey];
  let nextSelected: number | undefined;
  if (list.length === 0) {
    nextSelected = undefined;
  } else if (typeof prevSelected === 'number' && prevSelected >= 0 && prevSelected < length) {
    if (prevSelected === at) {
      nextSelected = 0;
    } else {
      let shifted = prevSelected;
      if (at < shifted) shifted -= 1;
      nextSelected = clampIndex(shifted, list.length);
    }
  } else {
    nextSelected = prevSelected;
  }

  return {
    ...shot,
    [liveKey]: list,
    [archiveKey]: archive,
    [selectedKey]: nextSelected,
    [urlKey]: typeof nextSelected === 'number' ? list[nextSelected] : undefined,
  } as ShotPrompt;
};

/**
 * Moves one take from the archive array back to the end of the live array.
 * Does not try to restore its exact original position in the live array.
 */
export const restoreTake = (shot: ShotPrompt, kind: TakeKind, archivedIndex: number): ShotPrompt => {
  const { liveKey, archiveKey, selectedKey, urlKey } = FIELDS[kind];
  const archive = shot[archiveKey];
  if (!Array.isArray(archive) || archive.length === 0) {
    return { ...shot };
  }

  const length = archive.length;
  const at = clampIndex(archivedIndex, length);
  const nextArchive = archive.slice();
  const [restored] = nextArchive.splice(at, 1);
  if (restored === undefined) {
    return { ...shot };
  }

  const wasEmpty = !Array.isArray(shot[liveKey]) || (shot[liveKey] as string[]).length === 0;
  const live = Array.isArray(shot[liveKey]) ? (shot[liveKey] as string[]).slice() : [];
  live.push(restored);

  // Restoring the only take (nothing else was live) makes it the selected one again.
  if (wasEmpty) {
    return {
      ...shot,
      [liveKey]: live,
      [archiveKey]: nextArchive,
      [selectedKey]: 0,
      [urlKey]: restored,
    } as ShotPrompt;
  }

  return {
    ...shot,
    [liveKey]: live,
    [archiveKey]: nextArchive,
  } as ShotPrompt;
};

/**
 * Sets the selected index for `kind` to `index`, clamped to a valid range.
 * If `index` is out of range for an empty/undefined array, the selected
 * index is left unset.
 */
export const selectTake = (shot: ShotPrompt, kind: TakeKind, index: number): ShotPrompt => {
  const { liveKey, selectedKey, urlKey } = FIELDS[kind];
  const list = shot[liveKey];
  const length = Array.isArray(list) ? list.length : 0;

  if (length === 0 || !Number.isFinite(index) || index < 0 || index > length - 1) {
    return { ...shot, [selectedKey]: undefined, [urlKey]: undefined } as ShotPrompt;
  }

  const clamped = clampIndex(index, length);
  return { ...shot, [selectedKey]: clamped, [urlKey]: (list as string[])[clamped] } as ShotPrompt;
};
