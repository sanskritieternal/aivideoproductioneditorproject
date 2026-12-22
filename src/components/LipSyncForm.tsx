/** Lip sync choices (plan 103, ADD-01): who is in the video, what they should say, which model, and the price. Used in a dialog and on the Avatar page. */
import React, { useEffect, useMemo, useState } from 'react';
import { checkLikeness, type LikenessAnswer } from '../services/aiChange';
import { LIP_SYNC_MODELS, lipSyncLengthNote, lipSyncModel, lipSyncProblem, type LipSyncModelId } from '../services/lipSync';
import { fileVoice, type LipSyncRequest, type LipSyncSource, type LipSyncVoice } from '../services/lipSyncRun';
import { hasFalAudioAccess } from '../services/falAudioService';
import { notify } from '../services/appDialogs';
import LikenessConsentCard from './LikenessConsentCard';
import { PriceLine } from './PriceLine';

type Props = {
  source: LipSyncSource | null;
  voices: LipSyncVoice[];
  /** Changed playback speed of the clip, which lip sync cannot follow. */
  speed?: number;
  ramped?: boolean;
  busy?: string;
  onStart: (request: LipSyncRequest) => void;
  onCancel?: () => void;
};

const LipSyncForm: React.FC<Props> = ({ source, voices, speed, ramped, busy, onStart, onCancel }) => {
  const [answer, setAnswer] = useState<LikenessAnswer | ''>('');
  const [person, setPerson] = useState('');
  const [modelId, setModelId] = useState<LipSyncModelId>('latentsync');
  const [file, setFile] = useState<File | null>(null);
  const [voiceId, setVoiceId] = useState('');
  const [voiceSeconds, setVoiceSeconds] = useState<number | null>(null);
  const [readProblem, setReadProblem] = useState('');

  const choices = useMemo(() => (file ? [...voices, fileVoice(file)] : voices), [voices, file]);
  const voice = choices.find((entry) => entry.id === voiceId) ?? (file ? choices[choices.length - 1] : choices[0]);
  const voiceKey = voice ? `${voice.id}|${voice.label}` : '';

  // A new video asks the question again: the answer was about the person in the other one.
  useEffect(() => { setAnswer(''); setPerson(''); }, [source?.url]);

  useEffect(() => {
    let stale = false;
    setVoiceSeconds(null);
    setReadProblem('');
    if (!voice) return undefined;
    voice.load().then((parts) => {
      if (!stale) setVoiceSeconds(Math.max(0, ...parts.map((part) => part.at + Math.min(part.sourceSeconds ?? Infinity, part.samples.length / part.rate - (part.sourceIn ?? 0)))));
    }).catch((error) => { if (!stale) setReadProblem(error instanceof Error ? error.message : String(error)); });
    return () => { stale = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voiceKey]);

  const model = lipSyncModel(modelId);
  const seconds = source?.seconds ?? 0;
  const consent = checkLikeness(answer, person);
  const problem = !source ? 'Choose a video first.'
    : lipSyncProblem({ seconds, speed, ramped, hasVoice: Boolean(voice) })
      || readProblem
      || (!consent.ok ? consent.message : '')
      || (!hasFalAudioAccess() ? 'Lip sync needs your fal key (Settings, AI providers).' : '');
  const note = voiceSeconds !== null && source && !voice?.heardElsewhere ? lipSyncLengthNote(seconds, voiceSeconds) : null;

  return (
    <div className="flex flex-col gap-3 text-sm" data-testid="lip-sync-form">
      <label className="flex flex-col gap-1 text-xs text-fg-muted">
        Recording to say
        <select className="app-input text-sm" aria-label="Recording to say" value={voice?.id ?? ''} onChange={(event) => setVoiceId(event.target.value)}>
          {!choices.length && <option value="">None yet: add a file below</option>}
          {choices.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-xs text-fg-muted">
        Or use a sound file
        <input className="app-input-file" type="file" accept="audio/*" aria-label="Sound file to say" onChange={(event) => { const next = event.target.files?.[0] ?? null; setFile(next); if (next) setVoiceId('file'); }} />
      </label>
      <label className="flex flex-col gap-1 text-xs text-fg-muted">
        Model
        <select className="app-input text-sm" aria-label="Lip sync model" value={modelId} onChange={(event) => setModelId(event.target.value as LipSyncModelId)}>
          {LIP_SYNC_MODELS.map((entry) => <option key={entry.id} value={entry.id}>{entry.label} ({entry.use})</option>)}
        </select>
      </label>
      <LikenessConsentCard answer={answer} person={person} onAnswer={setAnswer} onPerson={setPerson} />
      {note && <p className="text-xs text-warn" role="status">{note}</p>}
      <p className="text-xs text-fg-muted">
        {voice?.heardElsewhere
          ? 'The new clip is silent, because the recording already plays on its own track. The original stays in the Media Bin.'
          : 'The new clip has only this recording as its sound. The original is kept.'}
        {' '}Exports get an AI label, which you can turn off in Export.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <PriceLine ask={{ provider: 'fal', kind: 'video', model: model.endpoint, units: seconds ? model.units(seconds) : undefined }} />
        <span className="flex-1" />
        {onCancel && <button type="button" className="app-button app-secondary" onClick={onCancel}>Cancel</button>}
        <button
          type="button"
          className="app-button app-primary disabled:opacity-50"
          data-automation-id="lip-sync.start"
          disabled={Boolean(busy) || Boolean(problem)}
          onClick={() => {
            if (!source || !voice || !consent.consent) { notify(problem || 'Something is missing.'); return; }
            onStart({ source, voice, modelId, consent: consent.consent });
          }}
        >
          {busy ? 'Working…' : 'Make lip sync'}
        </button>
      </div>
      {(busy || problem) && <p className="text-xs text-fg-muted" role="status">{busy || problem}</p>}
    </div>
  );
};

export default LipSyncForm;
