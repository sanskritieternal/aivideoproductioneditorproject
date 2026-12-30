import { withVoiceover } from '../utils/shotTakes';
import { screenOrder } from '../utils/shotOrder';
import { takeSpend } from '../services/spendGuard';
import React, { useEffect, useRef, useState } from 'react';
import { projectSerial } from '../services/lateResults';
import type { MediaItem, ReferenceItem, ShotPrompt, StoryBible } from '../types';
import type { StudioToolContext } from '../mcp/toolModules';
import { isNarratorVoice, characterLinesNote, isCharacterLine, modelVoiceWarning, narratorFromProfile, narratorOwnProfile, shotsToRecord, type NarratorVoice } from '../services/narratorVoice';
import { describeVoiceUsed, resolveVoice } from '../services/resolveVoice';
import { settingsVoiceDefault, speakResolved } from '../services/speakResolved';
import { describeProfile, lockVoice, profileFromLegacyFields, sanitizeProfile } from '../services/characterVoice';
import { edgeVoiceShortLabel, engineIsPaid, fetchEdgeVoices, isDesktopEngineAvailable, type VoiceEngine } from '../services/voiceStudio';
import { describeSuggestion, detectScriptLanguage, languageForCode, shouldApplySuggestion, suggestNarratorVoice, type NarratorSuggestion } from '../services/narratorSuggestion';
import { resolveVoiceType } from '../services/videoNarrationPrompt';
import CharacterVoicePicker from './CharacterVoicePicker';
import { describeFit, describeLengthChange, narrationFit, suggestClipSeconds, type FitLine } from '../services/narrationFit';
import { DEFAULT_NARRATION_CLIP_SOUND, NARRATION_CLIP_SOUNDS, isNarrationClipSound, type NarrationClipSound, describeNarratedClips } from '../services/narrationClipSound';
import { placeSounds, shotSpans } from '../services/cueTimeline';
import { confirmAction, notify } from '../services/appDialogs';
import { applyRoughCut, describeResult, makeTransparentTextMedia, musicMixOptions, planRoughCut, shotClipMedia, timelineEnd, withMeasuredDurations } from '../services/roughCut';
import { getVideoDuration } from '../utils/helpers';

type Props = {
  shots: ShotPrompt[];
  storyBible: StoryBible;
  setStoryBible: React.Dispatch<React.SetStateAction<StoryBible>>;
  setShotPrompts: React.Dispatch<React.SetStateAction<ShotPrompt[]>>;
  setMediaItems: React.Dispatch<React.SetStateAction<MediaItem[]>>;
  context?: StudioToolContext;
  /** The saved file of a clip that is still held as video data (the exporter reads files, not data). */
  clipSourceUrl?: (shot: ShotPrompt) => string | undefined;
  /** The cast, so a character's locked voice can be the narrator. */
  references?: ReferenceItem[];
  /** The clip length the film is filmed at, and the lengths the model allows (empty when it has one fixed length). */
  clipSeconds?: number;
  /** The length one shot is filmed at: its own Length, moved to what the model offers (APP-933). Left out: every shot uses clipSeconds. */
  shotClipSeconds?: (shot: ShotPrompt) => number;
  clipOptions?: number[];
  onSetClipSeconds?: (seconds: number) => void;
  /** Opens a shot's text (the Storyboard) so a long line can be shortened. */
  onOpenShotText?: (shot: number) => void;
  /** Which film is open (its folder, or its title before it is saved): the suggested voice is applied once for each. */
  film?: string;
};

const DEFAULT_NARRATOR: NarratorVoice = { provider: 'gemini', voice: 'Kore' };

/**
 * One narrator for the whole film: choose a provider and voice once, record every spoken line with it,
 * film the clips silent and lay the recordings over them.
 */
export const NarratorPanel: React.FC<Props> = ({ shots, storyBible, setStoryBible, setShotPrompts, setMediaItems, context, clipSourceUrl, references, clipSeconds, shotClipSeconds, clipOptions, onSetClipSeconds, onOpenShotText, film = '' }) => {
  const narrator: NarratorVoice = isNarratorVoice(storyBible.narratorVoice) ? storyBible.narratorVoice : DEFAULT_NARRATOR;
  const characters = (references || []).filter((reference) => reference.type === 'character');
  const narratorCharacter = narrator.characterId ? characters.find((reference) => reference.id === narrator.characterId) : undefined;
  const [busy, setBusy] = useState<string | null>(null);
  const cancelRef = useRef(false);
  // Music for the rough cut: a file from the Media Bin (not a narration), one bed that dips under the narrator.
  const [musicOn, setMusicOn] = useState<boolean | null>(null);
  const [musicId, setMusicId] = useState('');
  // A starting voice from the film's language and the narrator's type (a free Edge voice; needs the desktop app).
  const [suggested, setSuggested] = useState<{ suggestion: NarratorSuggestion; shortName: string } | null>(null);
  const suggestionApplied = useRef<string | null>(null);
  const narratedTexts = shots.map((shot) => shot.voiceoverText || '').filter((text) => text.trim());
  const narratedKey = narratedTexts.join('\n');
  const narratorUnset = !isNarratorVoice(storyBible.narratorVoice);
  const noRecordingsYet = shots.every((shot) => !shot.voiceoverUrl);
  const narratorPerson = characters.find((reference) => reference.voiceOnly) || characters.find((reference) => /narrator/i.test(reference.name || ''));
  const narratorType = narratorPerson ? resolveVoiceType({ voiceType: narratorPerson.voiceType, voiceNotes: narratorPerson.voiceNotes || narratorPerson.speechStyle, about: narratorPerson.description }) : null;
  useEffect(() => {
    if (!narratedKey || !isDesktopEngineAvailable('edge')) { setSuggested(null); return undefined; }
    let cancelled = false;
    fetchEdgeVoices().then((voices) => {
      if (cancelled) return;
      const found = suggestNarratorVoice({ language: languageForCode(storyBible.projectLanguage) || detectScriptLanguage(narratedTexts), type: narratorType, voices });
      setSuggested(found ? { suggestion: found, shortName: edgeVoiceShortLabel(found.name) } : null);
      // A film that has no narrator and no recordings yet starts with it, once; a film that already has either is left alone.
      if (found && shouldApplySuggestion({ narratorUnset, noRecordingsYet, film, appliedFor: suggestionApplied.current })) {
        suggestionApplied.current = film;
        setStoryBible((previous) => (isNarratorVoice(previous.narratorVoice) ? previous : { ...previous, narratorVoice: narratorFromProfile(lockVoice({ engine: 'edge', voice: found.name, rate: 0, pitch: 0, volume: 0 })) }));
      }
    }).catch(() => { if (!cancelled) setSuggested(null); });
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [narratedKey, narratorUnset, noRecordingsYet, narratorType, film, storyBible.projectLanguage]);

  const clipSound: NarrationClipSound = isNarrationClipSound(storyBible.narrationClipSound) ? storyBible.narrationClipSound : DEFAULT_NARRATION_CLIP_SOUND;
  const spoken = shots.filter((shot) => shot.voiceoverText?.trim()).length;
  if (spoken === 0) return null;
  const todo = shotsToRecord(shots);
  const ownProfile = narratorOwnProfile(narrator);
  const suggestionIsChosen = Boolean(suggested && !narrator.characterId && ownProfile?.engine === 'edge' && ownProfile.voice === suggested.suggestion.name);
  const useSuggestion = () => { if (suggested) setNarrator(narratorFromProfile(lockVoice({ engine: 'edge', voice: suggested.suggestion.name, rate: 0, pitch: 0, volume: 0 }))); };
  const narrationUrls = new Set(shots.map((shot) => shot.voiceoverUrl).filter(Boolean));
  const musicChoices: MediaItem[] = context ? context.getState().mediaItems.filter((item) => item.type === 'audio' && !narrationUrls.has(item.url) && !/narrator|voiceover/i.test(item.name || '')) : [];
  const musicItem = musicChoices.find((item) => item.id === musicId) || musicChoices.find((item) => /music|soundtrack|score/i.test(item.name || '')) || musicChoices[0];
  const musicTicked = musicOn ?? (shots.some((shot) => shot.musicCue?.trim()) && musicChoices.length > 0);
  // Does each line fit the clip length? The recording's own length is used once a line is recorded.
  const recordedSecondsOf = (shot: { shot: number }) => {
    const url = shots.find((entry) => entry.shot === shot.shot)?.voiceoverUrl;
    return url && context ? context.getState().mediaItems.find((item) => item.url === url)?.duration : undefined;
  };
  // A shot with its own Length is judged against that length; the longer-clip suggestion below only concerns the shots that follow the Seconds setting.
  const ownLength = (shot: ShotPrompt) => Boolean(shot.clipSeconds && shot.clipSeconds > 0 && shotClipSeconds);
  const fitShots = shotClipSeconds ? shots.map((shot) => (ownLength(shot) ? { ...shot, clipSeconds: shotClipSeconds(shot) } : shot)) : shots;
  const onSetting = shots.filter((shot) => !ownLength(shot));
  const fit = clipSeconds ? narrationFit(fitShots, clipSeconds, recordedSecondsOf) : null;
  const fitOnSetting = clipSeconds ? narrationFit(onSetting, clipSeconds, recordedSecondsOf) : null;
  const attention: FitLine[] = fit ? fit.lines.filter((line) => line.status !== 'fits') : [];
  const suggestion = fit && fitOnSetting && clipSeconds && attention.length > 0 && clipOptions?.length ? suggestClipSeconds(onSetting, clipOptions, recordedSecondsOf) : null;
  const better = suggestion && fitOnSetting && clipSeconds && suggestion.seconds > clipSeconds && suggestion.counts.fits > fitOnSetting.counts.fits ? suggestion : null;
  const recorded = spoken - shots.filter(isCharacterLine).length - todo.length;
  const warning = modelVoiceWarning(shots, storyBible.voiceSource);
  const setNarrator = (next: NarratorVoice | undefined) => setStoryBible((previous) => ({ ...previous, narratorVoice: next }));
  /** The voice that will speak every line, chosen by the one rule every page uses (no picked endpoint here: the narrator is chosen on this panel). */
  const narratorResolved = () => resolveVoice({ characters, narrator, defaults: settingsVoiceDefault() });

  const recordAll = async (redo: boolean) => {
    const lines = shotsToRecord(shots, redo);
    if (lines.length === 0) { notify('Every spoken line already has a recording.', { tone: 'info' }); return; }
    const alreadySpoken = shots.filter((shot) => shot.videoUrl && !shot.audioRemoved && shot.voiceoverText?.trim()).length;
    const doubling = alreadySpoken > 0
      ? `\n\n${alreadySpoken} narrated clip${alreadySpoken === 1 ? ' was' : 's were'} already filmed with the video model speaking. Use "Remove clip sound" first, or the model's voice will play together with the recording.`
      : '';
    const resolved = narratorResolved();
    const paid = resolved.via === 'endpoint' || engineIsPaid(resolved.settings.engine as VoiceEngine);
    const agreed = await confirmAction(
      `${lines.length} line${lines.length === 1 ? '' : 's'} will be recorded with ${describeVoiceUsed(resolved)}, the same voice for every one.${characterLinesNote(shots) ? ` ${characterLinesNote(shots)}` : ''}${resolved.notes.length ? ` ${resolved.notes.join(' ')}` : ''}${paid ? ' Each recording spends provider credits.' : ''}${doubling}\n\nAfterwards the project is set to "Recorded voiceover", so the voice stays the same in every shot. ${describeNarratedClips(clipSound)}, unless a scene or shot has its own Sound policy.`,
      { title: 'Record the narrator?', confirmLabel: `Record ${lines.length}` },
    );
    if (!agreed) return;
    cancelRef.current = false;
    const startedIn = projectSerial();
    let made = 0;
    let lastError = '';
    for (let index = 0; index < lines.length; index += 1) {
      if (cancelRef.current || projectSerial() !== startedIn) break;
      const line = lines[index];
      setBusy(`Recording line ${index + 1} of ${lines.length}`);
      try {
        if (paid) await takeSpend('voice', { runItems: made });
        const item = await speakResolved(String(line.voiceoverText).trim(), resolved);
        // Another film was opened while the line was recorded: its shots are not these shots (audit F-0499).
        if (projectSerial() !== startedIn) break;
        const named = { ...item, name: `Shot ${line.shot} Narrator` };
        setMediaItems((previous) => [...previous, named]);
        setShotPrompts((previous) => previous.map((shot) => (shot.shot === line.shot ? { ...shot, ...withVoiceover(shot, named.url) } : shot)));
        made += 1;
      } catch (error) {
        lastError = error instanceof Error ? error.message : String(error);
        break;
      }
    }
    setBusy(null);
    if (made > 0) setStoryBible((previous) => ({ ...previous, voiceSource: 'provider' }));
    notify(lastError
      ? `${made} of ${lines.length} recorded, then it stopped: ${lastError}`
      : `${made} line${made === 1 ? '' : 's'} recorded${cancelRef.current ? ' (stopped early)' : ''}. ${describeNarratedClips(clipSound)}.`,
    { tone: lastError ? 'warning' : 'success' });
  };

  /** Filmed shots + their recordings + subtitles, in shot order, after what is on the Timeline. */
  const assembleRoughCut = async () => {
    if (!context) { notify('The timeline is not available here.', { tone: 'warning' }); return; }
    const state = context.getState();
    const byUrl = (url?: string | null) => (url ? state.mediaItems.find((item) => item.url === url) || null : null);
    const ordered = screenOrder(shots);
    const pieces = ordered.map((shot) => ({ label: `Shot ${shot.shot}`, text: String(shot.voiceoverText || '').trim(), video: byUrl(shot.videoUrl) || shotClipMedia(shot, clipSourceUrl?.(shot)), voice: byUrl(shot.voiceoverUrl) }))
      .filter((piece) => piece.video || piece.voice);
    if (!pieces.length) { notify('No shot has a filmed clip or a recording yet.', { tone: 'info' }); return; }
    const options = { clips: true, voice: true, subtitles: true, crossFade: 0.5, ...(musicTicked && musicItem ? { music: musicItem, ...musicMixOptions(storyBible.musicMix) } : {}) };
    const measured = await withMeasuredDurations(pieces, (url) => getVideoDuration(url));
    const plan = planRoughCut(measured, options, timelineEnd(context.getState().timelineClips));
    const result = applyRoughCut(context, plan, options, makeTransparentTextMedia);
    const notes = result.warnings.length ? `\n\n${result.warnings.slice(0, 4).join('\n')}` : '';
    notify(`${describeResult(result)}${notes}`, { tone: result.warnings.length ? 'warning' : 'success' });
  };

  const placeVoiceovers = () => {
    if (!context) { notify('The timeline is not available here.', { tone: 'warning' }); return; }
    const spans = shotSpans(context.getState(), shots);
    const placed = shots
      .filter((shot) => shot.voiceoverUrl && spans.has(shot.shot))
      .filter((shot) => !context.getState().timelineClips.some((clip) => clip.id.startsWith(`cue-voice-`) && context.getState().mediaItems.some((item) => item.id === clip.mediaId && item.url === shot.voiceoverUrl)))
      .map((shot) => {
        const media = context.getState().mediaItems.find((item) => item.url === shot.voiceoverUrl);
        return media ? { media, start: spans.get(shot.shot)!.start, kind: 'voice' as const } : null;
      })
      .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));
    if (placed.length === 0) { notify(spans.size === 0 ? 'No shot has a clip on the Timeline yet.' : 'The recordings are already on the Timeline, or there are none.', { tone: 'info' }); return; }
    const result = placeSounds(context, placed);
    notify(`${result.placed} voiceover${result.placed === 1 ? '' : 's'} placed on the Timeline, each at the start of its shot.`, { tone: 'success' });
  };

  return (
    <div className="batch-controls" role="group" aria-label="Narrator voice">
      {warning && !busy && <span className="batch-controls__status" role="status" style={{ flexBasis: '100%' }}>{warning}</span>}
      <label className="text-xs text-fg-muted flex items-center gap-1">Narrator
        <select className="app-select" aria-label="Narrator voice source" value={narrator.characterId ? 'character' : 'own'}
          onChange={(event) => {
            if (event.target.value === 'character') setNarrator({ ...narrator, characterId: characters[0]?.id });
            else { const { characterId: _gone, ...own } = narrator; setNarrator(isNarratorVoice(own) ? own : undefined); }
          }}>
          <option value="own">Its own voice</option>
          <option value="character" disabled={characters.length === 0}>A character's voice</option>
        </select>
      </label>
      {narrator.characterId ? (
        <>
          <select className="app-select" aria-label="Narrator character" value={narrator.characterId} onChange={(event) => setNarrator({ ...narrator, characterId: event.target.value })}>
            {characters.map((reference) => <option key={reference.id} value={reference.id}>{reference.name}</option>)}
          </select>
          <span className="text-xs text-fg-muted" role="status">
            {!narratorCharacter ? 'This character is not in the project any more.' : (() => {
              const profile = sanitizeProfile(narratorCharacter.voiceProfile) || profileFromLegacyFields(narratorCharacter);
              return profile ? describeProfile(profile) : `${narratorCharacter.name} has no voice chosen yet. Choose one on the Character Sheet, in Concept.`;
            })()}
          </span>
        </>
      ) : (
        <div style={{ flexBasis: '100%' }}>
          <CharacterVoicePicker characterName="the narrator" profile={narratorOwnProfile(narrator)} showOutputFormat={false}
            onChange={(profile) => setNarrator(profile ? narratorFromProfile(profile) : undefined)} onOutputFormat={() => undefined} />
          {suggested && (
            <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-fg-muted" data-testid="narrator-suggestion">
              {suggestionIsChosen
                ? <span>Chosen for you from this film's language and the narrator's type: Edge · {describeSuggestion(suggested.suggestion, suggested.shortName)}. Change it above any time.</span>
                : (
                  <>
                    <span>Suggested for this film: Edge · {describeSuggestion(suggested.suggestion, suggested.shortName)}. Free, no key needed.</span>
                    <button type="button" className="app-button app-secondary text-[11px]" onClick={useSuggestion}>Use it</button>
                  </>
                )}
            </p>
          )}
        </div>
      )}
      <label className="text-xs text-fg-muted flex items-center gap-1" title={NARRATION_CLIP_SOUNDS.find((entry) => entry.id === clipSound)?.hint}>Clip sound under the narration
        <select className="app-select" aria-label="Clip sound under the narration" value={clipSound} onChange={(event) => { const next = event.target.value as NarrationClipSound; setStoryBible((previous) => ({ ...previous, narrationClipSound: next })); }}>
          {NARRATION_CLIP_SOUNDS.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
        </select>
      </label>
      <span className="text-[11px] text-fg-subtle" style={{ flexBasis: '100%' }}>{NARRATION_CLIP_SOUNDS.find((entry) => entry.id === clipSound)?.hint} A scene or shot can have its own Sound policy.</span>
      {fit && fit.counts.total > 0 && clipSeconds && (
        <div className="text-xs" style={{ flexBasis: '100%' }} data-testid="narration-fit">
          <p role="status" className={fit.counts.tooLong > 0 ? 'text-warn' : 'text-fg-muted'}>{describeFit(fit, clipSeconds)}</p>
          {attention.length > 0 && (
            <details>
              <summary className="cursor-pointer text-fg-muted">Show the {attention.length} line{attention.length === 1 ? ' that needs' : 's that need'} attention</summary>
              <ul className="mt-1 flex flex-col gap-1">
                {attention.map((line) => (
                  <li key={line.shot} className="flex flex-wrap items-center gap-2">
                    <span>Shot {line.shot}: about {line.seconds} s{line.source === 'estimate' ? ' (estimated from the words)' : line.source === 'recording' ? ' (recorded)' : ''} for a {clipSeconds} s clip, {line.status === 'stretches' ? 'the clip would be slowed' : 'too long, the clip would play again'}.</span>
                    {onOpenShotText && <button type="button" className="app-button app-secondary text-[11px]" onClick={() => onOpenShotText(line.shot)}>Edit the line</button>}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {better && onSetClipSeconds && (
            <p className="mt-1 flex flex-wrap items-center gap-2 text-fg-muted">
              <span>A {better.seconds} s clip would fit {better.counts.fits} of {better.counts.total} lines{better.reachesTarget ? '' : ' (the most this model allows)'}. {describeLengthChange(better, clipSeconds, shots.length)}</span>
              <button type="button" className="app-button app-secondary text-[11px]" onClick={() => onSetClipSeconds(better.seconds)}>Use {better.seconds} s clips</button>
            </p>
          )}
        </div>
      )}
      <label className="text-xs text-fg-muted flex items-center gap-1" title="One music bed under the whole rough cut. It drops under each narration line and comes back between them.">
        <input type="checkbox" aria-label="Add music and lower it under the narration" checked={Boolean(musicTicked && musicItem)} disabled={musicChoices.length === 0} onChange={(event) => setMusicOn(event.target.checked)} />
        Add music and lower it under the narration
      </label>
      {musicTicked && musicItem && (
        <select className="app-select" aria-label="Music for the rough cut" value={musicItem.id} onChange={(event) => setMusicId(event.target.value)}>
          {musicChoices.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      )}
      {musicChoices.length === 0 && <span className="text-[11px] text-fg-subtle" style={{ flexBasis: '100%' }}>There is no music in the Media Bin yet. Add a music file, or build the soundtrack from the music cues, then tick this.</span>}
      {busy
        ? <button type="button" className="app-button app-secondary" onClick={() => { cancelRef.current = true; }}>{busy} · Stop</button>
        : (
          <>
            <button type="button" className="app-button app-primary" disabled={todo.length === 0} onClick={() => { void recordAll(false); }} title="Record every spoken line with this one voice">Record narrator ({todo.length} left)</button>
            <button type="button" className="app-button app-secondary" disabled={recorded === 0} onClick={() => { void recordAll(true); }} title="Record all lines again with the voice above">Redo all {spoken}</button>
            <button type="button" className="app-button app-secondary" disabled={recorded === 0} onClick={placeVoiceovers} title="Lay each recording on the Timeline at the start of its shot">Place voiceovers on Timeline</button>
            <button type="button" className="app-button app-secondary" disabled={!context} onClick={() => void assembleRoughCut()} title="Filmed shots, their recordings and subtitles, in shot order, cross-faded, after what is on the Timeline">Assemble rough cut</button>
          </>
        )}
    </div>
  );
};
