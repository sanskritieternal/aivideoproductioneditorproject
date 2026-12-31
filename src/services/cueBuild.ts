// Builds the soundtrack from the shots' cues (plan 70, stage 4). One piece of code for the "Build soundtrack from cues" button and for
// the step that runs by itself when filming ends, so the two cannot drift apart.
//
// Order: find the clips on the Timeline, keep only the shots the Music setting builds, ask once about clips that may already
// have the model's music, plan the pieces, skip the ones already on the Timeline, make and place them, then set the planned transitions.

import { projectSerial } from './lateResults.ts';
import type React from 'react';
import type { MediaItem, ShotPrompt } from '../types';
import type { StudioToolContext } from '../mcp/toolModules';
import { planSoundItems, planTransitions, type SoundItem } from './cuePlan.ts';
import { applyPlannedTransitions, placeSounds, shotSpans, type PlacedSound } from './cueTimeline.ts';
import { getProjectAudioPolicies } from './audioPolicy.ts';
import { getProjectMusicSources, resolveMusicSource, type ProjectMusicSources } from './musicSource.ts';
import { musicConflicts } from './musicDetection.ts';
import { askMusicChoices } from './musicChoice.ts';
import { confirmAction, notify } from './appDialogs.ts';
import { stripClipAudio } from './stripClipAudio.ts';
import { clearAudioFlags } from './shotChecks.ts';
import { startTask } from './taskCenter.ts';

export type BuildMode = 'manual' | 'auto';

/** Polls until the condition holds or the time is up. Returns whether it held. */
export const waitFor = async (condition: () => boolean, timeoutMs: number, stepMs = 50): Promise<boolean> => {
  const end = Date.now() + timeoutMs;
  while (!condition()) {
    if (Date.now() > end) return false;
    await new Promise((resolve) => setTimeout(resolve, stepMs));
  }
  return true;
};

/**
 * The shots whose cues are used. Automatic: only shots whose Music setting is "Build from my cues". Button: every shot except
 * those set to "No music" (the person pressed the button, so "Model's own music" does not stop it). Other shots keep their notes but lose the cues for this run.
 */
export const soundShotsFor = (shots: ShotPrompt[], sources: ProjectMusicSources, mode: BuildMode): ShotPrompt[] => shots.map((shot) => {
  const source = resolveMusicSource(shot, sources).source;
  const used = mode === 'auto' ? source === 'cues' : source !== 'none';
  return used ? shot : { ...shot, musicCue: '', sfxCue: '' };
});

/** The name a built piece gets on the Timeline; also how a later run recognises a piece it already made. */
export const soundItemName = (item: Pick<SoundItem, 'kind' | 'shots'>): string => `${item.kind === 'music' ? 'Music' : 'SFX'} · shot${item.shots.length > 1 ? 's' : ''} ${item.shots.join(', ')}`;

/** True when the Timeline already holds a piece with this name that starts where the piece would start. */
export const isAlreadyBuilt = (state: ReturnType<StudioToolContext['getState']>, item: SoundItem): boolean => {
  const name = soundItemName(item);
  return state.timelineClips.some((clip) => {
    if (!clip.id.startsWith(`cue-${item.kind}-`)) return false;
    const media = state.mediaItems.find((entry) => entry.id === clip.mediaId);
    return media?.name === name && Math.abs(clip.start - item.start) < 0.05;
  });
};

export type CostLine = { music: number; effects: number };
export const costLine = (items: Array<Pick<SoundItem, 'kind'>>): CostLine => {
  const music = items.filter((item) => item.kind === 'music').length;
  return { music, effects: items.length - music };
};
export const describeCost = (cost: CostLine): string => `${cost.music} music piece${cost.music === 1 ? '' : 's'} and ${cost.effects} sound effect${cost.effects === 1 ? '' : 's'}`;

export type BuildInput = {
  shots: ShotPrompt[];
  context: StudioToolContext;
  projectPath?: string | null;
  setShotPrompts?: React.Dispatch<React.SetStateAction<ShotPrompt[]>>;
  mode: BuildMode;
  /** Set to true to stop after the piece being made. What is made stays. */
  cancel: { current: boolean };
  /** Shows what is being made, for a button that has room for it. */
  setBusy?: (label: string | null) => void;
  /** The music level (0 to 1) from the project's mix (Project Setup); empty keeps the built-in level. */
  musicVolume?: number;
  /** Makes one piece. Defaults to the editor's music service; a test passes its own. */
  makeSound: (prompt: string, kind: 'music' | 'sfx', seconds: number) => Promise<MediaItem>;
  /** Where the doubling warning may be shown for a clip that still carries the model's sound (button only). */
  clipsWithSound?: number;
  stripSound?: typeof stripClipAudio;
};

export type BuildResult = { status: 'built' | 'nothing' | 'cancelled' | 'no-clips'; made: number; failed: number; placed: number; transitions: number; lastError: string };
const result = (status: BuildResult['status'], extra: Partial<BuildResult> = {}): BuildResult => ({ status, made: 0, failed: 0, placed: 0, transitions: 0, lastError: '', ...extra });

export const buildSoundtrackFromCues = async (input: BuildInput): Promise<BuildResult> => {
  const { context, mode, cancel, setBusy, setShotPrompts } = input;
  const sources = getProjectMusicSources();
  const policies = getProjectAudioPolicies();
  const spans = shotSpans(context.getState(), input.shots);
  if (spans.size === 0) {
    notify('No shot has a clip on the Timeline yet. Put the filmed clips on the Timeline first (Assemble rough cut on this page, or Review, Export to Timeline), then build the soundtrack.', { tone: 'warning', key: 'cue-plan' });
    return result('no-clips');
  }

  let shots = soundShotsFor(input.shots, sources, mode);

  // Clips that may already have the model's music: one list, one answer per shot.
  const conflicts = musicConflicts(shots, policies, sources);
  const stripped = new Set<number>();
  if (conflicts.length > 0) {
    const answers = await askMusicChoices(conflicts);
    if (!answers) return result('cancelled');
    const strip = input.stripSound || stripClipAudio;
    for (const conflict of conflicts) {
      const shot = input.shots.find((entry) => entry.shot === conflict.shot);
      if (!shot) continue;
      if (answers[conflict.shot] === 'replace' && shot.videoUrl) {
        const done = await strip(input.projectPath, shot.videoUrl);
        if (done.ok) { stripped.add(conflict.shot); continue; }
        notify(`Shot ${conflict.shot}: the clip's sound could not be removed (${done.error}), so its music cue was skipped.`, { tone: 'warning', key: 'cue-plan' });
      }
      // Kept (or not removable): the model's music stays, and the shot is set to the model's own music so it is not asked again.
      shots = shots.map((entry) => (entry.shot === conflict.shot ? { ...entry, musicCue: '', sfxCue: '' } : entry));
      setShotPrompts?.((previous) => previous.map((entry) => (entry.shot === conflict.shot ? { ...entry, musicSource: 'model' } : entry)));
    }
    if (stripped.size > 0) {
      setShotPrompts?.((previous) => previous.map((entry) => (stripped.has(entry.shot) ? { ...entry, audioRemoved: true, qa: clearAudioFlags(entry.qa) } : entry)));
    }
  }

  const { items: planned, skipped } = planSoundItems(shots, spans);
  const items = planned.filter((item) => !isAlreadyBuilt(context.getState(), item));
  if (items.length === 0) {
    if (mode === 'manual') notify(planned.length > 0 ? 'Every piece planned from the cues is already on the Timeline.' : (skipped[0] || 'There is no sound to build from the cues.'), { tone: 'info', key: 'cue-plan' });
    return result('nothing');
  }

  const cost = costLine(items);
  if (mode === 'manual') {
    // Clips whose sound was just removed in the list above no longer carry the model's sound.
    const carrying = Math.max(0, (input.clipsWithSound ?? 0) - stripped.size);
    const doubling = carrying > 0
      ? `\n\n${carrying} clip${carrying === 1 ? ' still carries' : 's still carry'} the video model's own sound (speech, ambience, sometimes music). The new music plays on top of it. Cancel and use "Remove clip sound" first if you do not want both.`
      : '';
    const agreed = await confirmAction(
      `${describeCost(cost)} will be generated and placed on the Timeline. Each one spends provider credits.${skipped.length ? `\n\nSkipped: ${skipped.slice(0, 3).join(' ')}` : ''}${doubling}\n\nYou can stop part-way; what is made stays.`,
      { title: 'Build soundtrack from cues?', confirmLabel: `Generate ${items.length}` },
    );
    if (!agreed) return result('cancelled');
  }

  const task = mode === 'auto'
    ? startTask({ key: 'project:soundtrack-after-filming', label: `Soundtrack · ${describeCost(cost)}`, kind: 'audio', progress: 0, message: `0 of ${items.length}`, cancel: () => { cancel.current = true; }, cancelLabel: 'Stop soundtrack', cancelMessage: 'Soundtrack stopped. What was made stays on the Timeline.' })
    : null;
  if (mode === 'auto') notify(`Building the soundtrack from the cues: ${describeCost(cost)}. Stop it from the task list.`, { tone: 'info', key: 'cue-plan' });

  const placed: PlacedSound[] = [];
  let failed = 0;
  let lastError = '';
  const startedIn = projectSerial();
  for (let index = 0; index < items.length; index += 1) {
    if (cancel.current || projectSerial() !== startedIn) break;
    const item = items[index];
    setBusy?.(`Making ${item.kind === 'music' ? 'music' : 'sound effect'} ${index + 1} of ${items.length}`);
    task?.update({ progress: index / items.length, message: `${index + 1} of ${items.length}: ${soundItemName(item)}` });
    try {
      const media = await input.makeSound(item.prompt, item.kind, item.duration);
      placed.push({ media: { ...media, name: soundItemName(item) }, start: item.start, kind: item.kind, cover: item.duration });
    } catch (error) {
      failed += 1;
      lastError = error instanceof Error ? error.message : String(error);
    }
  }
  setBusy?.(null);
  const clipsBefore = context.getState().timelineClips.length;
  const placedResult = placeSounds(context, placed, { musicVolume: input.musicVolume });
  // The Timeline is React state: a second change made at once would start from the list as it was before the pieces landed and write it back over them.
  // Wait until the pieces show up in the state before the transitions are set (the state is the same object in tests, so this returns at once).
  await waitFor(() => context.getState().timelineClips.length >= clipsBefore + placedResult.placed, 4000);

  // Planned transitions are free, so the automatic run sets them too once the clips are in place.
  let transitions = 0;
  if (mode === 'auto') {
    const plan = planTransitions(input.shots);
    if (plan.assignments.length > 0) transitions = applyPlannedTransitions(context, input.shots, plan.assignments).applied;
  }

  const stopped = cancel.current;
  const summary = `${placedResult.placed} sound${placedResult.placed === 1 ? '' : 's'} placed on the Timeline${failed ? `; ${failed} failed (${lastError})` : ''}${stopped ? '; stopped early' : ''}${transitions ? `; ${transitions} transition${transitions === 1 ? '' : 's'} set` : ''}.`;
  if (task) { if (stopped) task.cancel(); else if (failed && placedResult.placed === 0) task.fail(summary); else task.complete(summary); }
  notify(summary, { tone: failed ? 'warning' : 'success', key: 'cue-plan' });
  return result(stopped ? 'cancelled' : 'built', { made: placed.length, failed, placed: placedResult.placed, transitions, lastError });
};
