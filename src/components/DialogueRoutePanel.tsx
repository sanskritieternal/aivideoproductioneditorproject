import { withVoiceover } from '../utils/shotTakes';
import React, { useRef, useState } from 'react';
import { projectSerial } from '../services/lateResults';
import { takeSpend } from '../services/spendGuard';
import type { MediaItem, ReferenceItem, ShotPrompt, StoryBible } from '../types';
import type { StudioToolContext } from '../mcp/toolModules';
import type { SpeakingModelOptions } from '../services/videoNarrationPrompt';
import { dialogueWarnings, shotVoiceCharacter, summarizeDialogueWarnings } from '../services/dialogueRoute';
import { describeRecordingFit, planDialogueRecording, recordingLimits } from '../services/dialogueRecording';
import { describeVoiceUsed, resolveVoice } from '../services/resolveVoice';
import { settingsVoiceDefault, speakResolved } from '../services/speakResolved';
import { isNarratorVoice } from '../services/narratorVoice';
import { bytesToUrl, engineIsPaid, type VoiceEngine } from '../services/voiceStudio';
import { planVoiceChange } from '../services/dialogueChange';
import { dialogueSequences } from '../services/dialogueSequences';
import { detectScriptLanguage } from '../services/narratorSuggestion';
import { convertClipVoice } from '../services/voiceConvertClip';
import { decodeMediaItem } from '../services/voiceSampleDecode';
import { encodeWav16 } from '../services/voiceSample';
import { stripClipAudio } from '../services/stripClipAudio';
import { ELEVENLABS_KEY_STORAGE } from '../services/elevenLabsClone';
import { confirmAction, notify } from '../services/appDialogs';

type Props = {
  shots: ShotPrompt[];
  storyBible: StoryBible;
  setShotPrompts: React.Dispatch<React.SetStateAction<ShotPrompt[]>>;
  setMediaItems?: React.Dispatch<React.SetStateAction<MediaItem[]>>;
  context?: StudioToolContext;
  modelId: string;
  modelName: string;
  references: ReferenceItem[];
  speakingOptions: SpeakingModelOptions;
  /** The clip length the film is filmed at (a model with a fixed length films every clip at it). */
  clipSeconds?: number;
  /** Opens a shot's text (the Storyboard) so a long line can be shortened. */
  onOpenShotText?: (shot: number) => void;
  /** The project folder, so the model's own sound can be taken off a clip whose voice was changed (desktop app). */
  projectPath?: string | null;
};

const shotList = (numbers: number[]): string => `shot${numbers.length === 1 ? '' : 's'} ${numbers.join(', ')}`;

/**
 * Before filming: the speaking characters whose voice will not match on the chosen model (plan 57 stage 1), and for a model that
 * takes a recording the one button that records every speaking shot with its character's locked voice (stage 3).
 * Shows nothing when all is well and no shot goes the recording route.
 */
const DialogueRoutePanel: React.FC<Props> = ({ shots, storyBible, setShotPrompts, setMediaItems, context, modelId, modelName, references, speakingOptions, clipSeconds, onOpenShotText, projectPath }) => {
  const [busy, setBusy] = useState<string | null>(null);
  const cancelRef = useRef(false);
  const warnings = dialogueWarnings(shots, modelId, modelName, storyBible.voiceSource, speakingOptions, { references, filmChoice: storyBible.dialogueVoice });
  const characters = references.filter((reference) => reference.type === 'character');
  const recordedSecondsOf = (shot: { voiceoverUrl?: string }) => (shot.voiceoverUrl && context ? context.getState().mediaItems.find((item) => item.url === shot.voiceoverUrl)?.duration : undefined);
  const plan = planDialogueRecording({ shots, modelId, options: speakingOptions, projectSource: storyBible.voiceSource, filmChoice: storyBible.dialogueVoice, references, clipSeconds, recordedSecondsOf });
  const limits = recordingLimits(modelId);
  const tooLong = describeRecordingFit(plan.fit, limits, clipSeconds);
  const language = detectScriptLanguage(shots.map((shot) => shot.voiceoverText || '').filter((text) => text.trim()));
  const change = planVoiceChange({ shots, modelId, options: speakingOptions, projectSource: storyBible.voiceSource, filmChoice: storyBible.dialogueVoice, references, language: language?.code });
  const conversations = dialogueSequences({ shots: shots as never, references, modelId, options: speakingOptions, projectSource: storyBible.voiceSource, filmChoice: storyBible.dialogueVoice });
  if (warnings.length === 0 && plan.fit.length === 0 && change.jobs.length === 0 && change.skipped.length === 0 && conversations.sequences.length === 0 && conversations.refused.length === 0) return null;
  const groups = summarizeDialogueWarnings(warnings);
  const apply = (numbers: number[], patch: Partial<ShotPrompt>) => {
    const wanted = new Set(numbers);
    setShotPrompts((previous) => previous.map((shot) => (wanted.has(shot.shot) ? { ...shot, ...patch } : shot)));
  };

  const record = async (redo: boolean, only?: number[]) => {
    if (!setMediaItems) return;
    const now = planDialogueRecording({ shots, modelId, options: speakingOptions, projectSource: storyBible.voiceSource, filmChoice: storyBible.dialogueVoice, references, clipSeconds, recordedSecondsOf, redo });
    const lines = only ? now.toRecord.filter((line) => only.includes(line.shot)) : now.toRecord;
    if (lines.length === 0) { notify('Every speaking shot already has a recording.', { tone: 'info' }); return; }
    const narrator = isNarratorVoice(storyBible.narratorVoice) ? storyBible.narratorVoice : undefined;
    const resolveFor = (shot: ShotPrompt) => resolveVoice({ character: shotVoiceCharacter(shot, references), characters, narrator, defaults: settingsVoiceDefault() });
    const byCharacter = new Map<string, number>();
    let paid = false;
    for (const line of lines) {
      const resolved = resolveFor(line as ShotPrompt);
      const label = describeVoiceUsed(resolved);
      byCharacter.set(label, (byCharacter.get(label) || 0) + 1);
      if (resolved.via === 'endpoint' || engineIsPaid(resolved.settings.engine as VoiceEngine)) paid = true;
    }
    const who = [...byCharacter.entries()].map(([label, count]) => `${count} with ${label}`).join(', ');
    const missing = now.noOwnVoice.length > 0 ? `\n\n${[...new Set(now.noOwnVoice.map((entry) => entry.character))].join(', ')} ${now.noOwnVoice.length === 1 ? 'has' : 'have'} no voice chosen yet (Character Sheet, in Concept), so the voice named above speaks for them.` : '';
    const long = describeRecordingFit(now.fit, limits, clipSeconds);
    const lengthNote = long.length > 0 ? `\n\n${long.length} line${long.length === 1 ? ' is' : 's are'} probably too long for ${modelName}: ${long.slice(0, 3).join(' ')}` : '';
    const agreed = await confirmAction(
      `${lines.length} line${lines.length === 1 ? '' : 's'} will be recorded in shot order: ${who}.${paid ? ' Each recording spends provider credits.' : ''}${missing}${lengthNote}\n\nThe recording is then given to ${modelName}, which moves the character's mouth to it.`,
      { title: 'Record the speaking shots?', confirmLabel: `Record ${lines.length}` },
    );
    if (!agreed) return;
    cancelRef.current = false;
    const startedIn = projectSerial();
    let made = 0;
    let lastError = '';
    for (let index = 0; index < lines.length; index += 1) {
      if (cancelRef.current) break;
      const line = lines[index];
      setBusy(`Recording shot ${line.shot} (${index + 1} of ${lines.length})`);
      try {
        const resolved = resolveFor(line as ShotPrompt);
        if (resolved.via === 'endpoint' || engineIsPaid(resolved.settings.engine as VoiceEngine)) await takeSpend('voice', { runItems: made });
        const item = await speakResolved(String(line.voiceoverText).trim(), resolved);
        // Another film was opened while the line was recorded: its shots are not these shots (audit F-0499).
        if (projectSerial() !== startedIn) break;
        const named = { ...item, name: `Shot ${line.shot} ${resolved.via === 'engine' && resolved.characterName ? `${resolved.characterName} ` : ''}Voiceover` };
        setMediaItems((previous) => [...previous, named]);
        setShotPrompts((previous) => previous.map((shot) => {
          if (shot.shot !== line.shot) return shot;
          const note = resolved.notes.length > 0 ? { analysisNotes: [...(shot.analysisNotes || []).filter((entry) => !entry.startsWith('Voice: ')), `Voice: ${resolved.notes.join(' ')}`] } : {};
          return { ...shot, ...withVoiceover(shot, named.url), ...note };
        }));
        made += 1;
      } catch (error) {
        lastError = error instanceof Error ? error.message : String(error);
        break;
      }
    }
    setBusy(null);
    notify(lastError
      ? `${made} of ${lines.length} recorded, then it stopped: ${lastError}`
      : `${made} speaking shot${made === 1 ? '' : 's'} recorded${cancelRef.current ? ' (stopped early)' : ''}. Check the lengths, then film.`,
    { tone: lastError ? 'warning' : 'success' });
  };

  /**
   * The model spoke these clips in a voice of its own. Each clip's sound is read in the browser, changed into the character's locked
   * ElevenLabs voice (words, timing and delivery stay), kept as the shot's recording, and the model's sound is taken off the clip.
   */
  const changeVoices = async (only?: number[]) => {
    const jobs = only ? change.jobs.filter((job) => only.includes(job.shot)) : change.jobs;
    if (!setMediaItems || jobs.length === 0) return;
    let hasKey = false;
    try { hasKey = Boolean(window.localStorage.getItem(ELEVENLABS_KEY_STORAGE)); } catch { /* storage blocked */ }
    if (!hasKey) { notify('Add your ElevenLabs key in Settings first: the voice changer is an ElevenLabs service.', { tone: 'warning' }); return; }
    const names = [...new Set(jobs.map((job) => job.characterName))].join(', ');
    const canStrip = typeof window !== 'undefined' && Boolean(window.electron?.media) && Boolean(projectPath);
    const english = !language || language.code === 'en' ? '' : ` The film is in ${language.label}; the voice changer model that lists it is chosen from your ElevenLabs account, and ElevenLabs' default is English only.`;
    const agreed = await confirmAction(
      `The sound of ${jobs.length} filmed clip${jobs.length === 1 ? ' is' : 's are'} sent to ElevenLabs' voice changer, one request each, and changed into ${names}'s locked voice. The words, timing and delivery stay; the voice changes. This uses ElevenLabs credits.${english}\n\n${canStrip ? "The model's own sound is then taken off each clip (the original is kept next to it)." : "The model's own sound stays on the clips until you remove it: that needs the desktop app and a saved project."}${change.skipped.length ? `\n\n${change.skipped.length} shot${change.skipped.length === 1 ? ' keeps' : 's keep'} the model's voice.` : ''}`,
      { title: 'Change the voices?', confirmLabel: `Change ${jobs.length}` },
    );
    if (!agreed) return;
    cancelRef.current = false;
    let made = 0;
    let left = 0;
    let lastError = '';
    const warningsSeen = new Set<string>();
    for (let index = 0; index < jobs.length; index += 1) {
      if (cancelRef.current) break;
      const job = jobs[index];
      const shot = shots.find((entry) => entry.shot === job.shot);
      if (!shot?.videoUrl) continue;
      setBusy(`Changing the voice of shot ${job.shot} (${index + 1} of ${jobs.length})`);
      try {
        const sound = await decodeMediaItem({ id: `clip-${job.shot}`, name: `Shot ${job.shot}`, type: 'video', url: shot.videoUrl } as MediaItem);
        const wav = encodeWav16(sound.samples, sound.rate);
        const audio = { id: `clip-sound-${job.shot}`, name: `Shot ${job.shot} model voice`, type: 'audio', url: bytesToUrl(wav, 'audio/wav'), source: 'generated', duration: sound.samples.length / sound.rate } as MediaItem;
        const result = await convertClipVoice(audio, { voiceId: job.voiceId, label: job.label }, { language: language?.code });
        if (result.warning) warningsSeen.add(result.warning);
        const named = { ...result.item, name: `Shot ${job.shot} ${job.characterName} Voiceover` };
        setMediaItems((previous) => [...previous, named]);
        const stripped = canStrip ? await stripClipAudio(projectPath, shot.videoUrl) : { ok: false, error: '' };
        if (!stripped.ok) left += 1;
        setShotPrompts((previous) => previous.map((entry) => (entry.shot === job.shot ? { ...entry, ...withVoiceover(entry, named.url), ...(stripped.ok ? { audioRemoved: true } : {}) } : entry)));
        made += 1;
      } catch (error) {
        lastError = error instanceof Error ? error.message : String(error);
        break;
      }
    }
    setBusy(null);
    const notes = [...warningsSeen].join(' ');
    notify(made
      ? `${made} of ${jobs.length} clip${jobs.length === 1 ? '' : 's'} changed into the character's voice.${left ? ` The model's own sound is still on ${left}: remove it (Storyboard, Remove sound from this clip) once the project is saved, or both voices will play.` : ''}${lastError ? ` It stopped: ${lastError}` : ''}${notes ? ` ${notes}` : ''} Listen to a clip before you use them all.`
      : lastError || 'Nothing was changed.', { tone: lastError || left || notes ? 'warning' : 'success' });
  };

  const recorded = plan.fit.length - plan.toRecord.length;
  return (
    <div className="batch-controls" role="group" aria-label="Speaking characters">
      {groups.map((group) => {
        const fix = warnings.find((warning) => warning.kind === group.kind && warning.message === group.message)?.fix;
        return (
          <span key={`${group.kind}-${group.message}`} className="batch-controls__status" role="status" style={{ flexBasis: '100%' }}>
            {group.message} ({shotList(group.shots)}).{' '}
            {fix && <button type="button" className="app-button app-secondary text-[11px]" onClick={() => apply(group.shots, fix.patch)}>{fix.label} for {group.shots.length === 1 ? 'this shot' : `all ${group.shots.length}`}</button>}
            {!fix && group.kind === 'recording-missing' && 'Record the voice first, or choose a model that speaks.'}
            {!fix && group.kind === 'model-silent' && 'Choose a model that makes sound (or switch its sound on).'}
          </span>
        );
      })}
      {conversations.refused.map((entry) => (
        <span key={`refused-${entry.shot}`} className="batch-controls__status" role="status" style={{ flexBasis: '100%' }}>Shot {entry.shot}: {entry.message}{onOpenShotText && <> <button type="button" className="app-button app-secondary text-[11px]" onClick={() => onOpenShotText(entry.shot)}>Edit the shot</button></>}</span>
      ))}
      {conversations.sequences.map((sequence) => {
        const numbers = sequence.shots.map((entry) => entry.shot);
        const blocked = sequence.speakers.filter((speaker) => !speaker.usable);
        const toRecord = plan.toRecord.filter((entry) => numbers.includes(entry.shot)).length;
        const toChange = change.jobs.filter((entry) => numbers.includes(entry.shot)).length;
        const hints = sequence.shots.filter((entry) => Object.keys(entry.patch).length > 0);
        return (
          <div key={`conversation-${sequence.scene ?? 'x'}-${numbers[0]}`} className="text-xs" style={{ flexBasis: '100%' }} role="group" aria-label="Conversation" data-testid="dialogue-sequence">
            <p className="text-fg-muted">Conversation{sequence.scene !== null ? ` in scene ${sequence.scene}` : ''}: {sequence.speakers.map((speaker) => speaker.name).join(', ')} (shots {numbers.join(', ')}). One speaker in each shot.</p>
            <ol className="mt-1 flex flex-col gap-1">
              {sequence.shots.map((entry) => (
                <li key={entry.shot}>
                  <span className={entry.problem ? 'text-warn' : undefined}>Shot {entry.shot} · {entry.speakerName}: “{entry.text.length > 80 ? `${entry.text.slice(0, 80)}…` : entry.text}”{entry.problem ? ` — ${entry.problem}` : ''}</span>
                  <span className="block text-fg-subtle">{entry.hint}</span>
                </li>
              ))}
            </ol>
            {blocked.length > 0 && <p className="mt-1 text-warn">{blocked.map((speaker) => `${speaker.name}: ${speaker.reason}`).join(' ')}</p>}
            <p className="mt-1 flex flex-wrap items-center gap-2">
              {hints.length > 0 && <button type="button" className="app-button app-secondary text-[11px]" title="Fills only the screen side, the look and the previous-shot context that are still empty" onClick={() => setShotPrompts((previous) => previous.map((shot) => { const hint = hints.find((entry) => entry.shot === shot.shot); return hint ? { ...shot, ...hint.patch } : shot; }))}>Set up the framing for {hints.length} shot{hints.length === 1 ? '' : 's'}</button>}
              {setMediaItems && toRecord > 0 && blocked.length === 0 && !busy && <button type="button" className="app-button app-primary text-[11px]" onClick={() => { void record(false, numbers); }}>Record this conversation ({toRecord})</button>}
              {setMediaItems && toChange > 0 && blocked.length === 0 && !busy && <button type="button" className="app-button app-primary text-[11px]" onClick={() => { void changeVoices(numbers); }}>Change the voices of this conversation ({toChange})</button>}
            </p>
          </div>
        );
      })}
      {(change.jobs.length > 0 || change.skipped.length > 0) && (
        <div className="text-xs text-fg-muted" style={{ flexBasis: '100%' }} role="status" data-testid="dialogue-change-status">
          {change.jobs.length > 0 && <p>{change.jobs.length} filmed clip{change.jobs.length === 1 ? ' has' : 's have'} the model's own voice. {change.jobs.length === 1 ? 'It can' : 'They can'} be changed into {[...new Set(change.jobs.map((job) => job.characterName))].join(', ')}'s locked ElevenLabs voice (shot{change.jobs.length === 1 ? '' : 's'} {change.jobs.map((job) => job.shot).join(', ')}).</p>}
          {change.skipped.length > 0 && (
            <ul className="mt-1 flex flex-col gap-1">
              {change.skipped.map((entry) => <li key={entry.shot}>Shot {entry.shot}: {entry.reason}</li>)}
            </ul>
          )}
          {setMediaItems && change.jobs.length > 0 && !busy && <button type="button" className="app-button app-primary mt-1" onClick={() => { void changeVoices(); }} title="Change the voice of each filmed clip to its character's locked ElevenLabs voice">Change the voices ({change.jobs.length})</button>}
          {busy && change.jobs.length > 0 && <button type="button" className="app-button app-secondary mt-1" onClick={() => { cancelRef.current = true; }}>{busy} · Stop</button>}
        </div>
      )}
      {plan.fit.length > 0 && (
        <>
          <span className="batch-controls__status" role="status" style={{ flexBasis: '100%' }} data-testid="dialogue-recording-status">
            {plan.fit.length} speaking shot{plan.fit.length === 1 ? '' : 's'} on {modelName} {plan.fit.length === 1 ? 'takes' : 'take'} the character's recorded voice ({recorded} recorded, {plan.toRecord.length} to go). {limits?.length === 'follows' ? 'The clip is as long as the recording.' : limits?.length === 'fixed' ? `The clip is ${clipSeconds ? `${clipSeconds} s` : 'the film\'s length'}, so each line has to fit it.` : ''}
          </span>
          {tooLong.length > 0 && (
            <div className="text-xs text-warn" style={{ flexBasis: '100%' }} role="status" data-testid="dialogue-recording-fit">
              <p>{tooLong.length} line{tooLong.length === 1 ? ' is' : 's are'} too long for {modelName}:</p>
              <ul className="mt-1 flex flex-col gap-1">
                {tooLong.map((message, index) => {
                  const shotNumber = plan.fit.filter((line) => line.status === 'too-long')[index]?.shot;
                  return (
                    <li key={message} className="flex flex-wrap items-center gap-2">
                      <span>{message}</span>
                      {onOpenShotText && shotNumber !== undefined && <button type="button" className="app-button app-secondary text-[11px]" onClick={() => onOpenShotText(shotNumber)}>Edit the line</button>}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          {setMediaItems && (busy
            ? <button type="button" className="app-button app-secondary" onClick={() => { cancelRef.current = true; }}>{busy} · Stop</button>
            : (
              <>
                <button type="button" className="app-button app-primary" disabled={plan.toRecord.length === 0} onClick={() => { void record(false); }} title="Record each speaking shot with its character's locked voice, in shot order">Record the speaking shots ({plan.toRecord.length} left)</button>
                <button type="button" className="app-button app-secondary" disabled={recorded === 0} onClick={() => { void record(true); }} title="Record every speaking shot again">Redo all {plan.fit.length}</button>
              </>
            ))}
        </>
      )}
    </div>
  );
};

export default DialogueRoutePanel;
