import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { PriceLine } from '../components/PriceLine';
import ClipPlayer, { type ClipPlayerHandle } from './ClipPlayer';
import { clippingStore, pictureRoute } from './clippingApp';
import { PICTURES_PER_REQUEST, pointsInShot } from './cropPath';
import { clipClock, type VideoClip } from './clipTypes';

type Props = { clip: VideoClip; onSendToTimeline: (clip: VideoClip) => void; onOpenSettings: () => void; onSuggest: () => void };
const small = 'app-button app-secondary !px-2 !py-1 text-[11px]';

/** The clip that is selected: watch it, correct the frame, move its ends, choose what happens with it. */
const ClipInspector: React.FC<Props> = ({ clip, onSendToTimeline, onOpenSettings, onSuggest }) => {
  const store = clippingStore();
  const state = useSyncExternalStore(store.subscribe, store.getState, store.getState);
  const { actions } = store;
  const player = useRef<ClipPlayerHandle>(null);
  const [time, setTime] = useState(clip.start);
  const [playing, setPlaying] = useState(false);
  const [asClip, setAsClip] = useState(false);
  const [glide, setGlide] = useState(false);
  const [trimming, setTrimming] = useState(false);
  const [edge, setEdge] = useState<'start' | 'end'>('start');
  const [problem, setProblem] = useState('');
  useEffect(() => { setProblem(''); setTime(clip.start); }, [clip.id]);

  const { words } = store.derive();
  const source = state.source!;
  const cuts = state.cuts ?? [];
  const { timesOnly, shape } = state.settings;
  const axis = store.cropAxis();
  const shots = actions.shots(clip.id);
  const shot = shots.find((entry) => time < entry.end) ?? shots[shots.length - 1];
  const open = timesOnly || axis === 'none' ? 0 : actions.openShots([clip.id]);
  const seconds = clip.end - clip.start;
  const share = (at: number) => `${Math.min(100, Math.max(0, ((at - clip.start) / seconds) * 100))}%`;
  const route = pictureRoute();
  const busy = Boolean(state.busy);

  const around = useMemo(() => {
    const from = Math.max(0, clip.first - 25);
    return words.slice(from, clip.last + 26).map((word, i) => ({ word, at: from + i }));
  }, [words, clip.first, clip.last]);
  const trim = (which: 'start' | 'end', by: 'word' | 'sentence', direction: 1 | -1) => setProblem(actions.trim(clip.id, { edge: which, by, direction }));
  const pick = (at: number) => setProblem(edge === 'start' ? actions.setEdges(clip.id, at, clip.last) : actions.setEdges(clip.id, clip.first, at));

  return (
    <aside className="ck-insp max-[1100px]:order-first" aria-label="Selected clip" data-testid="clip-inspector">
      <div className="flex items-center justify-between gap-2">
        <span className="ck-insp__title">Selected clip</span>
        <span className="text-xs text-fg-muted">{clipClock(clip.start)}, {seconds.toFixed(1)} s</span>
      </div>
      <input className="app-input w-full text-sm" value={clip.title} onChange={(event) => actions.setTitle(clip.id, event.target.value)} aria-label="Title of the clip" />

      <ClipPlayer
        ref={player} source={source} clip={clip} cuts={cuts} shape={shape} time={time} onTime={setTime} onPlaying={setPlaying} asClip={asClip && !timesOnly}
        onPictureSize={actions.setPictureSize} onCrop={(at, place) => { if (!timesOnly) actions.setCrop(clip.id, at, place, glide ? 'point' : 'shot'); }}
      />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={small} onClick={() => player.current?.toggle()} data-testid="clip-play">{playing ? 'Pause' : 'Play'}</button>
        <input type="range" className="min-w-0 flex-1" min={clip.start} max={clip.end} step={0.05} value={time} onChange={(event) => player.current?.seek(Number(event.target.value))} aria-label="Place in the clip" />
        <span className="text-xs text-fg-muted">{(time - clip.start).toFixed(1)} s</span>
      </div>

      {!timesOnly && axis !== 'none' && (
        <section aria-label="Crop" className="flex flex-col gap-2">
          <p className="ck-insp__hint">Drag the frame to correct it. The change is smoothed.</p>
          {([['Speech', words.slice(clip.first, clip.last + 1).map((word) => ({ from: word.start, to: word.end }))], ['Crop', shots.map((entry) => ({ from: entry.start, to: entry.end, set: pointsInShot(clip.crop, entry).length > 0 }))]] as const).map(([name, parts]) => (
            <div key={name} className="flex items-center gap-2">
              <span className="w-12 shrink-0 text-[11px] text-fg-muted">{name}</span>
              <div className="relative h-4 flex-1 cursor-pointer overflow-hidden rounded bg-inset" onClick={(event) => { const rect = event.currentTarget.getBoundingClientRect(); player.current?.seek(clip.start + ((event.clientX - rect.left) / rect.width) * seconds); }}>
                {parts.map((part, i) => <span key={i} className={`absolute inset-y-0.5 rounded-sm ${'set' in part ? (part.set ? 'bg-success/60' : 'bg-warn/60') : 'bg-accent/50'}`} style={{ left: share(part.from), width: `calc(${share(part.to)} - ${share(part.from)} - 1px)` }} />)}
                {name === 'Crop' && clip.crop.map((point) => <span key={point.time} className="absolute inset-y-0 w-0.5 bg-fg" style={{ left: share(point.time) }} />)}
                <span className="absolute inset-y-0 w-px bg-danger" style={{ left: share(time) }} />
              </div>
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={asClip} onChange={(event) => setAsClip(event.target.checked)} />See it cropped</label>
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={glide} onChange={(event) => setGlide(event.target.checked)} />Move during the shot</label>
          </div>
          <p className="ck-insp__hint">{glide ? 'Each drag sets a point at this moment. The frame glides from point to point.' : `Each drag sets one position for the whole shot (${shot.index + 1} of ${shots.length}).`}</p>
          {pointsInShot(clip.crop, shot).length > 1 && (
            <ul className="flex flex-wrap gap-1" aria-label="Points in this shot">
              {pointsInShot(clip.crop, shot).map((point) => (
                <li key={point.time} className="flex items-center rounded border border-line text-[11px]">
                  <button type="button" className="px-1.5 py-0.5" onClick={() => player.current?.seek(point.time)}>{(point.time - clip.start).toFixed(1)} s</button>
                  <button type="button" className="px-1.5 py-0.5 text-fg-muted" aria-label={`Remove the point at ${(point.time - clip.start).toFixed(1)} s`} onClick={() => actions.removeCropPoint(clip.id, point.time)}>×</button>
                </li>
              ))}
            </ul>
          )}
          {open > 0 && (
            <div className="flex flex-col gap-1 rounded border border-line p-2 text-xs">
              <span className="text-warn">{open === 1 ? 'One shot has' : `${open} shots have`} no position yet. The middle of the picture is used.</span>
              <button type="button" className={`${small} self-start`} disabled={busy || !route.ready} onClick={onSuggest} data-testid="clip-suggest">Suggest where the speaker is</button>
              {route.ready
                ? <span className="text-[11px] text-fg-muted">Sends {open === 1 ? 'one picture' : `${open} pictures`} in {Math.ceil(open / PICTURES_PER_REQUEST)} {open <= PICTURES_PER_REQUEST ? 'request' : 'requests'} to {route.label}. <PriceLine ask={route.price} /></span>
                : <span className="text-[11px] text-fg-muted">{route.reason} <button type="button" className="text-accent underline" onClick={onOpenSettings}>Open Settings</button></span>}
            </div>
          )}
        </section>
      )}

      {clip.reason && <p className="ck-insp__hint"><strong>Why this moment:</strong> {clip.reason}</p>}
      <p className="ck-insp__hint">No words are cut: it starts and ends between words.</p>

      <div className="flex flex-wrap gap-2">
        {clip.status === 'approved'
          ? <button type="button" className="app-button app-secondary" onClick={() => actions.setStatus(clip.id, 'new')}>Take approval back</button>
          : <button type="button" className="app-button app-primary" onClick={() => actions.setStatus(clip.id, 'approved')} data-testid="clip-approve">Approve</button>}
        <button type="button" className="app-button app-secondary" aria-expanded={trimming} onClick={() => setTrimming(!trimming)} data-testid="clip-trim">Trim</button>
        {!timesOnly && <button type="button" className="app-button app-secondary" aria-pressed={clip.captions} onClick={() => actions.setCaptions(clip.id, !clip.captions)} data-testid="clip-captions">Captions {clip.captions ? 'on' : 'off'}</button>}
        {clip.status === 'rejected'
          ? <button type="button" className="app-button app-quiet" onClick={() => actions.setStatus(clip.id, 'new')}>Bring back</button>
          : <button type="button" className="app-button app-quiet" onClick={() => actions.setStatus(clip.id, 'rejected')}>Reject</button>}
        {!timesOnly && <button type="button" className="app-button app-quiet" disabled={busy} onClick={() => onSendToTimeline(clip)} data-testid="clip-timeline">Send to timeline</button>}
      </div>

      {trimming && (
        <section aria-label="Trim" className="flex flex-col gap-2 border-t border-line pt-2">
          {(['start', 'end'] as const).map((which) => (
            <div key={which} className="flex flex-wrap items-center gap-1">
              <span className="w-10 text-xs text-fg-muted">{which === 'start' ? 'Start' : 'End'}</span>
              <button type="button" className={small} onClick={() => trim(which, 'sentence', -1)} aria-label={`${which}: one sentence earlier`}>− sentence</button>
              <button type="button" className={small} onClick={() => trim(which, 'word', -1)} aria-label={`${which}: one word earlier`}>− word</button>
              <button type="button" className={small} onClick={() => trim(which, 'word', 1)} aria-label={`${which}: one word later`}>+ word</button>
              <button type="button" className={small} onClick={() => trim(which, 'sentence', 1)} aria-label={`${which}: one sentence later`}>+ sentence</button>
            </div>
          ))}
          <div className="flex items-center gap-3 text-xs" role="radiogroup" aria-label="What a click on a word sets">
            <span className="text-fg-muted">A click sets the</span>
            {(['start', 'end'] as const).map((which) => <label key={which} className="flex items-center gap-1"><input type="radio" name="clip-edge" checked={edge === which} onChange={() => setEdge(which)} />{which}</label>)}
          </div>
          <div className="max-h-44 overflow-auto rounded bg-inset p-2 text-xs leading-6" dir="auto" data-testid="clip-words">
            {around.map(({ word, at }) => {
              const inClip = at >= clip.first && at <= clip.last;
              const now = inClip && time >= word.start && time < word.end;
              return <button key={at} type="button" onClick={() => pick(at)} title={clipClock(word.start)} className={`mr-1 rounded px-0.5 ${now ? 'bg-accent-fill/40 text-fg' : inClip ? 'text-fg' : 'text-fg-muted line-through'}`}>{word.text}</button>;
            })}
          </div>
        </section>
      )}
      {problem && <p className="text-xs text-warn" role="status">{problem}</p>}
      {clip.exported && <p className="ck-insp__hint break-all">{actions.isExported(clip) ? 'Saved as' : 'Changed since it was saved as'} {clip.exported.path}</p>}
    </aside>
  );
};
export default ClipInspector;
