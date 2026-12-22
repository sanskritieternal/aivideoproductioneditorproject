import React, { useEffect, useRef, useState } from 'react';
import { clipClock } from '../clipping/clipTypes';
import LikenessConsentCard from '../components/LikenessConsentCard';
import { PriceLine } from '../components/PriceLine';
import { useKeysStayInside } from '../components/useKeysStayInside';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { checkLikeness, type LikenessAnswer } from '../services/aiChange';
import { hasFalAudioAccess } from '../services/falAudioService';
import type { MediaItem, TimelineClip, TimelineTrack } from '../types';
import { getVideoDuration } from '../utils/helpers';
import { changesPerson, clipIsUsable, MOMENT_KINDS, MOMENT_MODEL, MOMENT_SIZES, momentUnits, planMoment, refusedChange, type MomentKind, type MomentSize } from './momentPlan';
import { canEditMoments, type MomentRequest } from './momentRun';

type Props = {
  clip: TimelineClip;
  media: MediaItem;
  tracks: TimelineTrack[];
  fps: number;
  playhead: number;
  onStart: (request: MomentRequest) => void;
  onClose: () => void;
};

/** One change in a part of a clip. The rest of the clip stays the original file. */
const MomentEditDialog: React.FC<Props> = ({ clip, media, tracks, fps, playhead, onStart, onClose }) => {
  const ref = useRef<HTMLDivElement>(null);
  const player = useRef<HTMLVideoElement>(null);
  useDialogFocus(ref, true, onClose);
  useKeysStayInside(ref);
  const length = clip.end - clip.start;
  const inside = playhead > clip.start && playhead < clip.end - 0.5 ? playhead - clip.start : 0;
  // Times in this dialog count from the start of the clip.
  const [from, setFrom] = useState(inside);
  const [to, setTo] = useState(Math.min(length, inside + 3));
  const [kind, setKind] = useState<MomentKind>('light');
  const [words, setWords] = useState('');
  const [size, setSize] = useState<MomentSize>('720p');
  const [person, setPerson] = useState(false);
  const [answer, setAnswer] = useState<LikenessAnswer | ''>('');
  const [name, setName] = useState('');
  const [seconds, setSeconds] = useState(media.duration ?? 0);
  useEffect(() => { let on = true; getVideoDuration(media.url).then((value) => { if (on && value > 0) setSeconds(value); }).catch(() => undefined); return () => { on = false; }; }, [media.url]);

  const speed = clip.speed || 1;
  const show = (time: number) => { if (player.current) player.current.currentTime = (clip.sourceIn ?? 0) + time * speed; };
  const plan = planMoment(clip, clip.start + from, clip.start + to, fps, seconds);
  const asks = changesPerson(kind, words, person);
  const consent = checkLikeness(answer, name);
  const problem = clipIsUsable(clip, media, tracks) || plan.problem || (words.trim().length < 3 ? 'Write what should change.' : '') || refusedChange(kind, words) || (asks && !consent.ok ? consent.message : '')
    || (!canEditMoments() ? 'This works in the desktop app only.' : '') || (!hasFalAudioAccess() ? 'This needs your fal key (Settings, AI providers).' : '');
  const playPart = () => {
    const video = player.current;
    if (!video) return;
    show(plan.from - clip.start);
    void video.play().catch(() => undefined);
  };
  const stopAtEnd = () => { if (player.current && player.current.currentTime >= plan.start + plan.seconds) player.current.pause(); };
  const round = (value: number) => Math.round(value * 100) / 100;

  return (
    <div className="app-confirm__backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !words) onClose(); }}>
      <div ref={ref} className="app-confirm" role="dialog" aria-modal="true" aria-labelledby="me-title" data-automation-id="moment.dialog" style={{ width: 'min(60rem, 100%)' }}>
        <h2 id="me-title" className="app-confirm__title">Edit a moment</h2>
        <p className="app-confirm__message">Choose a part of the clip and say one change. Only that part, with up to a second on each side, is sent. The rest of the clip stays your original file.</p>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="grid gap-2 content-start">
            <video ref={player} src={media.url} playsInline preload="auto" onLoadedMetadata={() => show(from)} onTimeUpdate={stopAtEnd} className="w-full rounded-lg bg-black" style={{ maxHeight: '34vh' }} aria-label="The clip" />
            <label className="grid gap-1 text-xs">Start of the part
              <input type="range" min={0} max={length} step={1 / fps} value={from} onChange={(event) => { const value = Number(event.target.value); setFrom(value); if (to < value + 0.25) setTo(Math.min(length, value + 0.25)); show(value); }} data-automation-id="moment.from" />
            </label>
            <label className="grid gap-1 text-xs">End of the part
              <input type="range" min={0} max={length} step={1 / fps} value={to} onChange={(event) => { const value = Number(event.target.value); setTo(value); if (from > value - 0.25) setFrom(Math.max(0, value - 0.25)); show(Math.max(0, value - 1 / fps)); }} data-automation-id="moment.to" />
            </label>
            <div className="flex items-center gap-2 flex-wrap text-xs">
              <label className="flex items-center gap-1">From<input type="number" className="app-input" style={{ width: '5.5rem' }} min={0} max={length} step={0.1} value={round(from)} onChange={(event) => { setFrom(Math.min(length, Math.max(0, Number(event.target.value)))); }} /></label>
              <label className="flex items-center gap-1">to<input type="number" className="app-input" style={{ width: '5.5rem' }} min={0} max={length} step={0.1} value={round(to)} onChange={(event) => { setTo(Math.min(length, Math.max(0, Number(event.target.value)))); }} />s</label>
              <button type="button" className="app-button app-secondary" onClick={playPart}>Play the part</button>
            </div>
            <p className="text-[11px] text-fg-muted">{round(Math.max(0, plan.to - plan.from))} s chosen of {clipClock(length)}. {round(plan.sendSeconds)} s are sent.</p>
          </div>
          <div className="grid gap-3 content-start text-xs">
            <fieldset className="flex flex-wrap gap-2">
              <legend className="mb-1 text-sm font-semibold">What changes?</legend>
              {MOMENT_KINDS.map((entry) => (
                <label key={entry.id} className={`flex items-center gap-1 rounded-lg border px-2 py-1 cursor-pointer ${kind === entry.id ? 'border-accent bg-accent/10' : 'border-line'}`}>
                  <input type="radio" name="moment-kind" checked={kind === entry.id} onChange={() => setKind(entry.id)} />{entry.label}
                </label>
              ))}
            </fieldset>
            <label className="grid gap-1">Say it in one sentence
              <textarea className="app-input" rows={2} maxLength={600} value={words} placeholder={MOMENT_KINDS.find((entry) => entry.id === kind)!.example} onChange={(event) => setWords(event.target.value)} data-automation-id="moment.words" />
            </label>
            {kind !== 'remove-person' && <label className="flex items-center gap-2"><input type="checkbox" checked={person} onChange={(event) => setPerson(event.target.checked)} />A person looks different after this change</label>}
            {asks && <LikenessConsentCard answer={answer} person={name} onAnswer={setAnswer} onPerson={setName} />}
            <label className="grid gap-1">Size of the new part
              <select className="app-select" value={size} onChange={(event) => setSize(event.target.value as MomentSize)}>{MOMENT_SIZES.map((entry) => <option key={entry} value={entry}>{entry}{entry === '480p' ? ' (cheapest, for a try)' : entry === '1080p' ? ' (sharpest, costs most)' : ''}</option>)}</select>
            </label>
            <p className="text-fg-muted">Model: {MOMENT_MODEL.label} at fal. It is paid for the seconds that go in and come out. The model draws every frame of the part again, so small things in it can change too. The sound of your clip is kept.</p>
            <PriceLine ask={{ provider: 'fal', kind: 'video', model: MOMENT_MODEL.priceModel, units: plan.problem ? undefined : momentUnits(plan.sendSeconds, size) }} />
          </div>
        </div>
        {problem && <p role="status" className="text-xs text-fg-muted">{problem}</p>}
        <div className="app-confirm__actions">
          <button type="button" className="app-button app-secondary" onClick={onClose}>Close</button>
          <button type="button" className="app-button app-primary" disabled={Boolean(problem)} onClick={() => { onStart({ media, plan, kind, instruction: words, size, personTicked: person, ...(asks ? { consent: consent.consent } : {}) }); onClose(); }} data-automation-id="moment.start">Make the change</button>
        </div>
      </div>
    </div>
  );
};

export default MomentEditDialog;
