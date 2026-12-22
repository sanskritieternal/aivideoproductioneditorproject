import React, { useMemo, useRef, useState } from 'react';
import type { ShotPrompt } from '../types';
import type { StudioToolContext } from '../mcp/toolModules';
import { planTransitions } from '../services/cuePlan';
import { buildSoundtrackFromCues } from '../services/cueBuild';
import { applyPlannedTransitions, placeTextCards, shotSpans } from '../services/cueTimeline';
import { DEFAULT_CARD_STYLE, planTextCards, titleMayBeInPicture, usesAppTextCard } from '../services/textCard';
import { makeCueSound } from '../workspaces/sound-pro/audioServices';
import { confirmAction, notify } from '../services/appDialogs';
import { stripClipAudio } from '../services/stripClipAudio';
import { clearAudioFlags } from '../services/shotChecks';

type Props = {
  shots: ShotPrompt[];
  /** The app's timeline and media context. Without it the buttons say what is missing. */
  context?: StudioToolContext;
  projectPath?: string | null;
  setShotPrompts?: React.Dispatch<React.SetStateAction<ShotPrompt[]>>;
  /** The music level from the project's mix (Project Setup); empty keeps the built-in level. */
  musicVolume?: number;
};

/** Builds the planned soundtrack and transitions (from each shot's cues) on the Timeline. */
export const CuePlanPanel: React.FC<Props> = ({ shots, context, projectPath, setShotPrompts, musicVolume }) => {
  const [busy, setBusy] = useState<string | null>(null);
  const cancelRef = useRef(false);

  const withCues = useMemo(() => shots.filter((shot) => shot.musicCue?.trim() || shot.sfxCue?.trim() || shot.plannedTransition?.trim()), [shots]);
  const musicShots = shots.filter((shot) => shot.musicCue?.trim()).length;
  const sfxShots = shots.filter((shot) => shot.sfxCue?.trim()).length;
  const transitionShots = shots.filter((shot) => shot.plannedTransition?.trim()).length;
  const cardShots = shots.filter((shot) => usesAppTextCard(shot)).length;
  // Clips from the video model carry its own speech, ambience and sometimes music. Music and voice added on top would double up.
  const clipsWithSound = shots.filter((shot) => shot.videoUrl && !shot.audioRemoved);
  if (withCues.length === 0 && cardShots === 0 && clipsWithSound.length === 0) return null;

  const removeClipSound = async () => {
    if (!projectPath || !setShotPrompts) { notify('Removing sound needs a saved project in the desktop app.', { tone: 'warning', key: 'cue-plan' }); return; }
    const agreed = await confirmAction(
      `${clipsWithSound.length} clip${clipsWithSound.length === 1 ? '' : 's'} will have the video model's own sound (speech, ambience, any music) removed. The picture is not re-encoded and each original is kept next to it as .with-audio.\n\nDo this before adding a recorded voiceover or a soundtrack, so they do not play on top of the model's sound. Clips already on the Timeline may need to be reloaded.`,
      { title: 'Remove the model sound from every clip?', confirmLabel: `Remove from ${clipsWithSound.length}` },
    );
    if (!agreed) return;
    cancelRef.current = false;
    let done = 0;
    let failed = 0;
    let lastError = '';
    for (let index = 0; index < clipsWithSound.length; index += 1) {
      if (cancelRef.current) break;
      const shot = clipsWithSound[index];
      setBusy(`Removing sound ${index + 1} of ${clipsWithSound.length}`);
      const result = await stripClipAudio(projectPath, shot.videoUrl);
      if (result.ok) {
        done += 1;
        setShotPrompts((previous) => previous.map((entry) => (entry.shot === shot.shot ? { ...entry, audioRemoved: true, qa: clearAudioFlags(entry.qa) } : entry)));
      } else { failed += 1; lastError = result.error || ''; }
    }
    setBusy(null);
    notify(`Sound removed from ${done} clip${done === 1 ? '' : 's'}${failed ? `; ${failed} failed (${lastError})` : ''}.`, { tone: failed ? 'warning' : 'success', key: 'cue-plan' });
  };

  const needClips = () => {
    if (!context) { notify('The timeline is not available here.', { tone: 'warning', key: 'cue-plan' }); return null; }
    const spans = shotSpans(context.getState(), shots);
    if (spans.size === 0) { notify('No shot has a clip on the Timeline yet. Put the filmed clips on the Timeline first (Assemble rough cut on this page, or Review, Export to Timeline), then build the soundtrack.', { tone: 'warning', key: 'cue-plan' }); return null; }
    return spans;
  };

  const buildSoundtrack = async () => {
    if (!context) { notify('The timeline is not available here.', { tone: 'warning', key: 'cue-plan' }); return; }
    cancelRef.current = false;
    await buildSoundtrackFromCues({
      shots, context, projectPath, setShotPrompts, mode: 'manual', cancel: cancelRef, setBusy, musicVolume, clipsWithSound: clipsWithSound.length,
      makeSound: makeCueSound,
    });
  };

  const placeCards = async () => {
    const spans = needClips();
    if (!spans || !context) return;
    const planned = planTextCards(shots, spans);
    const noClip = planned.noClip;
    // A shot whose picture was made from the prompt as written may already show the title.
    const maybeShown = new Set(shots.filter((shot) => usesAppTextCard(shot) && titleMayBeInPicture(shot)).map((shot) => shot.shot));
    let cards = planned.cards;
    const doubtful = cards.filter((card) => maybeShown.has(card.shot));
    if (doubtful.length > 0) {
      const skip = await confirmAction(
        `Shot${doubtful.length === 1 ? '' : 's'} ${doubtful.map((card) => card.shot).join(', ')} already ${doubtful.length === 1 ? 'has' : 'have'} a picture or clip that may show the title words (it was made from the prompt as written). Drawing the card on top would show the title twice.

Skip ${doubtful.length === 1 ? 'that shot' : 'those shots'} and draw only the other cards?`,
        { title: 'Title may already be in the picture', confirmLabel: 'Skip them', cancelLabel: 'Draw all cards' },
      );
      if (skip) cards = cards.filter((card) => !maybeShown.has(card.shot));
    }
    if (cards.length === 0) { notify(noClip.length ? `${noClip.length} card${noClip.length === 1 ? ' has' : 's have'} no clip on the Timeline yet.` : 'No shot has a text card.', { tone: 'info', key: 'cue-plan' }); return; }
    const existing = context.getState().timelineClips.filter((clip) => clip.id.startsWith('card-') && clip.textConfig && cards.some((card) => card.text === clip.textConfig?.content && Math.abs(card.start - clip.start) < 0.05));
    const fresh = cards.filter((card) => !existing.some((clip) => clip.textConfig?.content === card.text && Math.abs(card.start - clip.start) < 0.05));
    if (fresh.length === 0) { notify('Every text card is already on the Timeline.', { tone: 'info', key: 'cue-plan' }); return; }
    const makeMedia = (name: string, duration: number) => {
      const canvas = document.createElement('canvas');
      canvas.width = 1920; canvas.height = 1080;
      return { id: `text-card-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`, name, type: 'image' as const, url: canvas.toDataURL('image/png'), source: 'generated' as const, duration, generatedBy: 'Text card' };
    };
    const result = placeTextCards(context, fresh.map((card) => ({ text: card.text, start: card.start, duration: card.duration, style: DEFAULT_CARD_STYLE })), makeMedia);
    notify(`${result.placed} text card${result.placed === 1 ? '' : 's'} drawn on the Timeline${noClip.length ? `; ${noClip.length} have no clip yet` : ''}.`, { tone: 'success', key: 'cue-plan' });
  };

  const applyTransitions = () => {
    if (!context) { notify('The timeline is not available here.', { tone: 'warning', key: 'cue-plan' }); return; }
    const { assignments, unreadable } = planTransitions(shots);
    if (assignments.length === 0) { notify(unreadable.length ? `No transition could be read. ${unreadable[0]}` : 'No shot has a planned transition.', { tone: 'info', key: 'cue-plan' }); return; }
    const result = applyPlannedTransitions(context, shots, assignments);
    const notes = [
      result.noClip.length ? `${result.noClip.length} shot${result.noClip.length === 1 ? ' has' : 's have'} no clip on the Timeline yet` : '',
      unreadable.length ? `${unreadable.length} could not be read (${unreadable[0]})` : '',
    ].filter(Boolean).join('; ');
    notify(`${result.applied} transition${result.applied === 1 ? '' : 's'} set on the Timeline${notes ? `. ${notes}` : '.'}`, { tone: result.applied ? 'success' : 'warning', key: 'cue-plan' });
  };

  return (
    <div className="batch-controls" role="group" aria-label="Soundtrack and transitions from the planned cues">
      <span className="batch-controls__status" role="status">
        {cardShots > 0 ? `${cardShots} text card${cardShots === 1 ? '' : 's'} · ` : ''}Planned: {musicShots} music cue{musicShots === 1 ? '' : 's'}, {sfxShots} sound effect{sfxShots === 1 ? '' : 's'}, {transitionShots} transition{transitionShots === 1 ? '' : 's'}
      </span>
      {busy
        ? <button type="button" className="app-button app-secondary" onClick={() => { cancelRef.current = true; }}>{busy} · Stop</button>
        : (
          <>
            <button type="button" className="app-button app-secondary" disabled={musicShots + sfxShots === 0} onClick={() => { void buildSoundtrack(); }} title="Generate music and sound effects from the cues and place them on the Timeline">Build soundtrack from cues</button>
            <button type="button" className="app-button app-secondary" disabled={clipsWithSound.length === 0} onClick={() => { void removeClipSound(); }} title="Take the video model's own sound (speech, ambience, music) off every clip, so a recorded voiceover or soundtrack does not double up">Remove clip sound ({clipsWithSound.length})</button>
            <button type="button" className="app-button app-secondary" disabled={cardShots === 0} onClick={placeCards} title="Draw each title and chapter card's exact words as a text clip held for the whole shot">Place text cards ({cardShots})</button>
            <button type="button" className="app-button app-secondary" disabled={transitionShots === 0} onClick={applyTransitions} title="Set each shot's planned transition on its Timeline clip">Apply planned transitions</button>
          </>
        )}
    </div>
  );
};
