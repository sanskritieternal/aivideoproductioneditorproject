import React, { useEffect, useMemo, useRef, useState } from 'react';
import { clipClock } from '../clipping/clipTypes';
import { useKeysStayInside } from '../components/useKeysStayInside';
import { useDialogFocus } from '../hooks/useDialogFocus';
import type { MediaItem } from '../types';
import { getVideoDuration } from '../utils/helpers';
import { SURE_TEXT } from './align';
import { alignAll, type Alignment, type MulticamPlan } from './multicamRun';
import { MAX_CAMERAS, MIN_CAMERAS, cameraAt, cameraProblem, fullStretch, planPieces, sharedStretch, switchTo, tidySwitches, type Camera, type Switch } from './switches';

type Props = {
  mediaItems: MediaItem[];
  /** Ticked when the dialog opens. */
  startWith: string[];
  playhead: number;
  fps: number;
  onPlace: (plan: MulticamPlan) => Promise<{ standIns: number }>;
  onClose: () => void;
};

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));
const secondsOf = async (item: MediaItem): Promise<number> => (item.duration && item.duration > 0 ? item.duration : getVideoDuration(item.url));

/** Multicam: choose the cameras, line them up by their sound, switch between them while it plays, and put the cut on the timeline. */
const MulticamDialog: React.FC<Props> = ({ mediaItems, startWith, playhead, fps, onPlace, onClose }) => {
  const ref = useRef<HTMLDivElement>(null);
  useDialogFocus(ref, true, onClose);
  const videos = mediaItems.filter((item) => item.type === 'video');
  const sounds = mediaItems.filter((item) => item.type === 'audio');
  const [chosen, setChosen] = useState<string[]>(() => startWith.filter((id) => videos.some((item) => item.id === id)).slice(0, MAX_CAMERAS));
  const [extraSound, setExtraSound] = useState('');
  const [lined, setLined] = useState<Array<Alignment & { seconds: number }> | null>(null);
  const [switches, setSwitches] = useState<Switch[]>([]);
  const [soundFrom, setSoundFrom] = useState(0);
  const [everything, setEverything] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const elements = useRef<Array<HTMLMediaElement | null>>([]);
  const clock = useRef({ base: 0, since: 0, on: false });
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const nameOf = (id: string) => mediaItems.find((item) => item.id === id)?.name ?? 'Clip';
  const problem = cameraProblem(chosen.map((id) => mediaItems.find((item) => item.id === id)!).filter(Boolean));
  const cameras: Camera[] = useMemo(() => (lined ?? []).filter((entry) => chosen.includes(entry.mediaId)).map((entry) => ({ mediaId: entry.mediaId, name: nameOf(entry.mediaId), offset: entry.offset, seconds: entry.seconds })), [lined, chosen]);
  const separate = lined?.find((entry) => entry.mediaId === extraSound);
  const shared = cameras.length ? sharedStretch(cameras) : null;
  const stretch = useMemo(() => (cameras.length ? (everything ? fullStretch(cameras) : sharedStretch(cameras)) : { from: 0, to: 0 }), [cameras, everything]);
  const pieces = useMemo(() => planPieces(cameras, switches, stretch, fps), [cameras, switches, stretch, fps]);
  const now = pieces.find((piece) => time >= piece.from - 1e-6 && time < piece.to)?.camera ?? cameraAt(switches, time);

  const lineUp = async () => {
    setError('');
    setBusy('Reading the files…');
    try {
      const list = [...chosen, ...(extraSound ? [extraSound] : [])].map((id) => mediaItems.find((item) => item.id === id)!);
      const items = await Promise.all(list.map(async (media) => ({ media, seconds: await secondsOf(media) })));
      const result = await alignAll(items, (text) => { if (alive.current) setBusy(text); });
      if (!alive.current) return;
      const next = result.map((entry, i) => ({ ...entry, seconds: items[i].seconds }));
      setLined(next);
      const cams = next.slice(0, chosen.length).map((entry) => ({ mediaId: entry.mediaId, name: '', offset: entry.offset, seconds: entry.seconds }));
      const start = sharedStretch(cams).from;
      setSwitches([{ at: start, camera: 0 }]);
      setSoundFrom(extraSound ? -1 : 0);
      seek(start);
    } catch (reason) { if (alive.current) setError(messageOf(reason)); } finally { if (alive.current) setBusy(''); }
  };
  const setOffset = (id: string, offset: number) => { if (Number.isFinite(offset)) setLined((list) => list?.map((entry) => (entry.mediaId === id ? { ...entry, offset } : entry)) ?? null); };

  // One clock for all players: each is kept at the place where its own file shows this moment.
  const soundRef = useRef(soundFrom);
  soundRef.current = soundFrom;
  const stretchRef = useRef(stretch);
  stretchRef.current = stretch;
  const place = (at: number, run: boolean) => {
    [...cameras, ...(separate ? [{ offset: separate.offset, seconds: separate.seconds }] : [])].forEach((entry, i) => {
      const element = elements.current[i];
      if (!element) return;
      element.muted = soundRef.current === -1 ? i !== cameras.length : i !== soundRef.current;
      const want = at - entry.offset;
      const inside = want >= 0 && want < entry.seconds;
      if (inside && Math.abs(element.currentTime - want) > (run ? 0.12 : 0.02)) element.currentTime = want;
      if (inside && run) { if (element.paused) void element.play().catch(() => undefined); } else if (!element.paused) element.pause();
    });
  };
  const seek = (at: number) => { clock.current = { ...clock.current, base: at, since: performance.now() }; setTime(at); };
  useEffect(() => { if (!playing) place(time, false); }, [time, playing, cameras, soundFrom]);
  useEffect(() => {
    if (!playing) return undefined;
    let frame = 0;
    const step = () => {
      const at = clock.current.base + (performance.now() - clock.current.since) / 1000;
      if (at >= stretchRef.current.to) { setPlaying(false); setTime(stretchRef.current.from); return; }
      place(at, true);
      setTime(at);
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(frame); elements.current.forEach((element) => element?.pause()); };
  }, [playing, cameras, separate?.offset]);
  const toggle = () => { if (!playing) clock.current = { base: time < stretch.from || time > stretch.to - 0.1 ? stretch.from : time, since: performance.now(), on: true }; setPlaying(!playing); };
  const cutTo = (camera: number) => { if (camera < cameras.length) setSwitches((list) => switchTo(list.length ? list : [{ at: stretch.from, camera: 0 }], Math.max(stretch.from, time), camera)); };
  const onKey = (event: React.KeyboardEvent | KeyboardEvent) => {
    if (!lined || (event.target as HTMLElement).matches('input, select, textarea') || event.ctrlKey || event.metaKey || event.altKey) return;
    const number = Number(event.key);
    if (number >= 1 && number <= cameras.length) { event.preventDefault(); cutTo(number - 1); }
    if (event.key.toLowerCase() === 'k' || (event.key === ' ' && !(event.target as HTMLElement).matches('button'))) { event.preventDefault(); toggle(); }
  };
  useKeysStayInside(ref, onKey);

  const put = async () => {
    setError('');
    setPlaying(false);
    setBusy('Putting the cut on the timeline…');
    try {
      await onPlace({ cameras, switches: switches.length ? switches : [{ at: stretch.from, camera: 0 }], stretch, at: playhead, fps, sound: soundFrom === -1 && separate ? { mediaId: separate.mediaId, offset: separate.offset, seconds: separate.seconds } : { camera: Math.max(0, soundFrom) } });
    } catch (reason) { if (alive.current) { setError(messageOf(reason)); setBusy(''); } }
  };
  const length = Math.max(0.01, stretch.to - stretch.from);

  return (
    <div className="app-confirm__backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !lined) onClose(); }}>
      <div ref={ref} className="app-confirm" role="dialog" aria-modal="true" aria-labelledby="mc-title" data-automation-id="multicam.dialog" style={{ width: 'min(72rem, 100%)' }} onKeyDown={onKey}>
        <h2 id="mc-title" className="app-confirm__title">Multicam</h2>
        {!lined ? (
          <>
            <p className="app-confirm__message">Choose {MIN_CAMERAS} to {MAX_CAMERAS} videos of the same event. The editor lines them up by their sound, on this computer. It is free, and your files are not changed.</p>
            <fieldset className="grid gap-1 rounded-lg border border-line bg-inset p-3 overflow-y-auto" style={{ maxHeight: '40vh' }}>
              <legend className="text-sm font-semibold">Cameras ({chosen.length} chosen)</legend>
              {!videos.length && <p className="text-xs text-fg-muted">There are no videos in the Media Bin yet.</p>}
              {videos.map((item) => (
                <label key={item.id} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={chosen.includes(item.id)} disabled={!chosen.includes(item.id) && chosen.length >= MAX_CAMERAS} onChange={(event) => setChosen((list) => (event.target.checked ? [...list, item.id] : list.filter((id) => id !== item.id)))} />
                  <span className="truncate">{item.name}</span>{item.duration ? <span className="text-[11px] text-fg-muted tabular-nums">{clipClock(item.duration)}</span> : null}
                </label>
              ))}
            </fieldset>
            <label className="grid gap-1 text-xs">Separate sound recording (if you have one)
              <select className="app-select" value={extraSound} onChange={(event) => setExtraSound(event.target.value)}><option value="">None: use the sound of a camera</option>{sounds.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
            </label>
          </>
        ) : (
          <div className="grid gap-3">
            <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${cameras.length > 4 ? 3 : cameras.length > 2 ? Math.min(cameras.length, 4) : 2}, minmax(0, 1fr))` }}>
              {cameras.map((camera, i) => (
                <button key={camera.mediaId} type="button" onClick={() => cutTo(i)} aria-pressed={now === i} title={`Show ${camera.name} from here (key ${i + 1})`} className="relative overflow-hidden rounded-lg bg-black text-left" style={{ border: `3px solid ${now === i ? 'var(--app-accent)' : 'var(--app-border)'}`, padding: 0 }} data-automation-id={`multicam.camera-${i + 1}`}>
                  <video ref={(element) => { elements.current[i] = element; }} src={mediaItems.find((item) => item.id === camera.mediaId)?.url} muted playsInline preload="auto" className="w-full" style={{ aspectRatio: '16 / 9', objectFit: 'contain', maxHeight: '26vh', display: 'block', opacity: time >= camera.offset && time < camera.offset + camera.seconds ? 1 : 0.25 }} />
                  <span className="block truncate bg-card px-2 py-1 text-xs text-fg">{i + 1}. {camera.name}</span>
                </button>
              ))}
            </div>
            {separate && <audio ref={(element) => { elements.current[cameras.length] = element; }} src={mediaItems.find((item) => item.id === extraSound)?.url} preload="auto" />}
            <div className="flex items-center gap-3 flex-wrap">
              <button type="button" className="app-button app-secondary" onClick={toggle} data-automation-id="multicam.play">{playing ? 'Pause' : 'Play'}</button>
              <input type="range" aria-label="Place in the event" className="flex-1" style={{ minWidth: '12rem' }} min={stretch.from} max={stretch.to} step={1 / fps} value={Math.min(stretch.to, Math.max(stretch.from, time))} onChange={(event) => seek(Number(event.target.value))} />
              <span className="text-xs tabular-nums">{clipClock(Math.max(0, time - stretch.from))} / {clipClock(length)}</span>
            </div>
            <div className="flex overflow-hidden rounded-lg border border-line" style={{ height: '1.9rem' }} aria-label="The cut" role="group">
              {pieces.map((piece) => (
                <button key={piece.from} type="button" onClick={() => seek(piece.from)} title={`${cameras[piece.camera].name}, ${clipClock(piece.from - stretch.from)} to ${clipClock(piece.to - stretch.from)}${piece.standIn ? '. The chosen camera was not running here.' : ''}`} className={`overflow-hidden text-[11px] text-fg ${piece.camera % 2 ? 'bg-card' : 'bg-inset'}`} style={{ width: `${((piece.to - piece.from) / length) * 100}%`, borderRight: '2px solid var(--app-border-strong)', fontWeight: now === piece.camera ? 700 : 400 }}>{piece.camera + 1}{piece.standIn ? '*' : ''}</button>
              ))}
            </div>
            <p className="text-[11px] text-fg-muted">Press 1 to {cameras.length}, or click a picture, to show that camera from here on. It works while playing and while paused. A number with * stands in for a camera that was not running.</p>
            <div className="grid gap-3 lg:grid-cols-2">
              <div className="grid gap-2 content-start">
                <h3 className="text-sm font-semibold">Lined up by sound</h3>
                {lined.map((entry, i) => (
                  <div key={entry.mediaId} className="flex items-center gap-2 flex-wrap text-xs">
                    <span className="truncate" style={{ width: '10rem' }}>{nameOf(entry.mediaId)}</span>
                    {i === 0 ? <span className="text-fg-muted">The others follow this one. {entry.problem}</span> : (
                      <>
                        <label className="flex items-center gap-1">starts at<input type="number" className="app-input" style={{ width: '6.5rem' }} step={0.01} value={entry.offset} aria-label={`Start of ${nameOf(entry.mediaId)} in seconds`} onChange={(event) => setOffset(entry.mediaId, Number(event.target.value))} />s</label>
                        <button type="button" className="app-button app-quiet" aria-label={`Move ${nameOf(entry.mediaId)} one frame earlier`} onClick={() => setOffset(entry.mediaId, Math.round((entry.offset - 1 / fps) * 1000) / 1000)}>-1 frame</button>
                        <button type="button" className="app-button app-quiet" aria-label={`Move ${nameOf(entry.mediaId)} one frame later`} onClick={() => setOffset(entry.mediaId, Math.round((entry.offset + 1 / fps) * 1000) / 1000)}>+1 frame</button>
                        <span className={entry.match?.sure === 'sure' ? 'text-success' : 'text-warn'}>{entry.match ? `${SURE_TEXT[entry.match.sure]} (found ${entry.match.offset.toFixed(2)} s, ${Math.round(entry.match.likeness * 100)} % alike)` : entry.problem}</span>
                      </>
                    )}
                  </div>
                ))}
              </div>
              <div className="grid gap-2 content-start text-xs">
                <label className="grid gap-1">Sound from
                  <select className="app-select" value={soundFrom} onChange={(event) => setSoundFrom(Number(event.target.value))} data-automation-id="multicam.sound">{separate && <option value={-1}>{nameOf(separate.mediaId)} (separate recording)</option>}{cameras.map((camera, i) => <option key={camera.mediaId} value={i}>Camera {i + 1}: {camera.name}</option>)}</select>
                </label>
                {shared?.all ? <label className="flex items-center gap-2"><input type="checkbox" checked={everything} onChange={(event) => setEverything(event.target.checked)} />Also use the parts where not every camera was running</label> : <p className="text-warn">The cameras have no common part. Check where each one starts.</p>}
                <details>
                  <summary className="cursor-pointer">The cuts, one by one ({switches.length})</summary>
                  <ul className="mt-2 grid gap-1 overflow-y-auto" style={{ maxHeight: '16vh' }}>
                    {switches.map((entry, i) => (
                      <li key={`${entry.at}-${i}`} className="flex items-center gap-2">
                        <button type="button" className="app-button app-quiet tabular-nums" onClick={() => seek(entry.at)}>{clipClock(Math.max(0, entry.at - stretch.from))}</button>
                        <select className="app-select" aria-label={`Camera from ${clipClock(Math.max(0, entry.at - stretch.from))}`} value={entry.camera} onChange={(event) => setSwitches((list) => tidySwitches(list.map((item, n) => (n === i ? { ...item, camera: Number(event.target.value) } : item))))}>{cameras.map((camera, n) => <option key={camera.mediaId} value={n}>{n + 1}. {camera.name}</option>)}</select>
                        {i > 0 && <button type="button" className="app-button app-quiet" onClick={() => setSwitches((list) => tidySwitches(list.filter((_, n) => n !== i)))}>Remove</button>}
                      </li>
                    ))}
                  </ul>
                </details>
              </div>
            </div>
          </div>
        )}
        {busy && <p role="status" className="text-xs text-fg-muted">{busy}</p>}
        {error && <p role="alert" className="text-xs text-danger">{error}</p>}
        <div className="app-confirm__actions">
          {lined && <button type="button" className="app-button app-quiet" disabled={Boolean(busy)} onClick={() => { setPlaying(false); setLined(null); }}>Choose other clips</button>}
          <button type="button" className="app-button app-secondary" onClick={onClose}>Close</button>
          {!lined ? <button type="button" className="app-button app-primary" disabled={Boolean(problem || busy)} title={problem || undefined} onClick={() => void lineUp()} data-automation-id="multicam.align">Line up by sound</button>
            : <button type="button" className="app-button app-primary" disabled={Boolean(busy) || !pieces.length} onClick={() => void put()} data-automation-id="multicam.place">Put on the timeline at {clipClock(playhead)}</button>}
        </div>
      </div>
    </div>
  );
};

export default MulticamDialog;
