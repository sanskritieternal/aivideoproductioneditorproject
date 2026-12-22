/** Motion graphics, last step: scenes on the left, the picture with its layers in the middle, the chosen layer on the right, and changes in words. */
import React, { useEffect, useState } from 'react';
import type { PromoChartLayer, PromoCounterLayer, PromoLayer, PromoMoveName, PromoTextLayer } from '../promo/promoTypes';
import { PROMO_MOVES } from '../promo/promoMotion';
import { layerName } from './change';
import { emptyScene, moveScene, withoutScene } from './BeatList';
import { clampSeconds, sceneLayers, sceneSeconds } from './film';
import { MOTION_LOOKS, lookOf } from './looks';
import { FilmCanvas, useFilmPlayer } from './MotionPreview';
import { MAX_SCENES, type MotionFilm, type MotionLookId, type MotionScene } from './motionTypes';

const MOVE_NAMES: Record<PromoMoveName, string> = { fade: 'Fade', 'slide-left': 'Slide to the left', 'slide-right': 'Slide to the right', 'slide-up': 'Slide up', 'slide-down': 'Slide down', zoom: 'Zoom', pop: 'Pop', spin: 'Spin', drop: 'Drop from above' };
/** What a layer does, in a few words. */
const movement = (layer: PromoLayer): string => {
  const parts: string[] = [];
  if (layer.kind === 'text' && layer.letters) parts.push(layer.letters.by === 'letter' ? 'Letter by letter' : layer.letters.by === 'word' ? 'Word by word' : 'Line by line');
  if (layer.kind === 'chart') parts.push(layer.chart === 'line' ? 'Draws itself' : 'Grows');
  if (layer.kind === 'counter') parts.push('Counts');
  if (layer.enter) parts.push(MOVE_NAMES[layer.enter.move]);
  if (layer.keys?.length) parts.push('Moves');
  if (!parts.length && layer.exit) parts.push(`${MOVE_NAMES[layer.exit.move]} at the end`);
  return parts.join(', ') || 'Stands still';
};
const hex = (value: string): string => (/^#[0-9a-f]{6}$/i.test(value) ? value : '#000000');

type Props = {
  film: MotionFilm;
  busy: string;
  changed: { sceneId: string; lines: string[] } | null;
  onFilm: (change: (film: MotionFilm) => MotionFilm) => void;
  onLook: (look: MotionLookId) => void;
  onWords: (scene: MotionScene, request: string) => Promise<boolean>;
  onUndo: () => void;
  canUndo: boolean;
  onOwnPicture: (scene: MotionScene, file: File) => void;
  onDraw: (scene: MotionScene) => void;
  extra: React.ReactNode;
};

const LayerFields: React.FC<{ layer: PromoLayer; length: number; onChange: (patch: Record<string, unknown>) => void }> = ({ layer, length, onChange }) => {
  const text = layer as PromoTextLayer;
  const chart = layer as PromoChartLayer;
  const counter = layer as PromoCounterLayer;
  const number = (label: string, value: number, set: (next: number) => void, step = 0.1, min = 0, max = 100) => (
    <label className="flex min-w-0 flex-1 flex-col gap-1">{label}<input type="number" className="app-input" value={value} step={step} min={min} max={max} onChange={(e) => { const next = Number(e.target.value); if (e.target.value !== '' && Number.isFinite(next)) set(Math.max(min, Math.min(max, next))); }} /></label>
  );
  return (
    <div className="flex flex-col gap-2 text-xs text-fg-muted">
      {layer.kind === 'text' && <label className="flex flex-col gap-1">Words<textarea className="app-input" rows={3} value={text.text} onChange={(e) => onChange({ text: e.target.value })} /></label>}
      {layer.kind === 'counter' && number('Counts to', counter.to, (to) => onChange({ to }), 1, -1e12, 1e12)}
      {layer.kind === 'chart' && <fieldset className="flex flex-col gap-1"><legend>Values</legend>{chart.values.map((value, i) => (
        <div key={i} className="grid grid-cols-2 gap-1">
          <input className="app-input min-w-0" aria-label={`Label ${i + 1}`} value={chart.labels?.[i] ?? ''} onChange={(e) => onChange({ labels: chart.values.map((_, k) => (k === i ? e.target.value : chart.labels?.[k] ?? '')) })} />
          <input className="app-input min-w-0" type="number" aria-label={`Value ${i + 1}`} value={value} onChange={(e) => { const next = Number(e.target.value); if (e.target.value !== '' && Number.isFinite(next)) onChange({ values: chart.values.map((v, k) => (k === i ? next : v)) }); }} />
        </div>))}</fieldset>}
      {'color' in layer && <label className="flex items-center gap-2">Colour<input type="color" className="h-8 w-12 cursor-pointer rounded border border-line bg-transparent" value={hex(layer.color)} onChange={(e) => onChange({ color: e.target.value.toUpperCase() })} /><span className="font-mono">{layer.color}</span></label>}
      {(layer.kind === 'text' || layer.kind === 'counter') && number('Size', text.size, (size) => onChange({ size }), 0.2, 1, 60)}
      <div className="flex gap-2">{number('From left %', layer.x, (x) => onChange({ x: Math.min(x, 100 - layer.w) }), 1)}{number('From top %', layer.y, (y) => onChange({ y: Math.min(y, 100 - layer.h) }), 1)}</div>
      <div className="flex gap-2">{number('Start (s)', layer.start ?? 0, (start) => onChange({ start }), 0.1, 0, Math.max(0, length - 0.2))}{number('Turn (°)', layer.rotate ?? 0, (rotate) => onChange({ rotate }), 1, -180, 180)}</div>
      {(['enter', 'exit'] as const).map((side) => (
        <div key={side} className="flex gap-2">
          <label className="flex min-w-0 flex-[2] flex-col gap-1">{side === 'enter' ? 'Way in' : 'Way out'}<select className="app-select" value={layer[side]?.move ?? ''} onChange={(e) => onChange({ [side]: e.target.value ? { ...layer[side], move: e.target.value, seconds: layer[side]?.seconds ?? 0.5 } : undefined })}><option value="">None</option>{PROMO_MOVES.map((move) => <option key={move} value={move}>{MOVE_NAMES[move]}</option>)}</select></label>
          {layer[side] && number('Seconds', layer[side]!.seconds, (seconds) => onChange({ [side]: { ...layer[side], seconds } }), 0.1, 0, 5)}
        </div>
      ))}
      {layer.kind === 'text' && <label className="flex flex-col gap-1">Letters<select className="app-select" value={text.letters ? text.letters.by : ''} onChange={(e) => onChange({ letters: e.target.value ? { move: text.letters?.move ?? 'rise', by: e.target.value, each: e.target.value === 'letter' ? 0.03 : e.target.value === 'word' ? 0.12 : 0.4 } : undefined })}><option value="">All at once</option><option value="letter">Letter by letter</option><option value="word">Word by word</option><option value="line">Line by line</option></select></label>}
    </div>
  );
};

export const MotionEditor: React.FC<Props> = ({ film, busy, changed, onFilm, onLook, onWords, onUndo, canUndo, onOwnPicture, onDraw, extra }) => {
  const [sceneId, setSceneId] = useState(film.scenes[0]?.id ?? '');
  const [layerId, setLayerId] = useState('');
  const [request, setRequest] = useState('');
  const player = useFilmPlayer(film);
  const index = Math.max(0, film.scenes.findIndex((scene) => scene.id === sceneId));
  const scene = film.scenes[index];
  const starts: number[] = [];
  film.scenes.reduce((at, entry) => { starts.push(at); return at + sceneSeconds(entry); }, 0);
  // While it plays, the scene list follows the picture.
  const playingIndex = Math.max(0, starts.findIndex((start, i) => player.t >= start && player.t < start + sceneSeconds(film.scenes[i])));
  useEffect(() => { if (player.playing && film.scenes[playingIndex]) setSceneId(film.scenes[playingIndex].id); }, [player.playing, playingIndex, film.scenes]);
  if (!scene) return null;
  const layers = sceneLayers(film, scene);
  const layer = layers.find((entry) => entry.id === layerId) ?? layers.find((entry) => entry.kind === 'chart' || entry.kind === 'counter') ?? layers[layers.length - 1];
  const length = sceneSeconds(scene);
  /** The scene as it stands when everything has come in, just before it leaves. */
  const show = (id: string, at?: number) => { const i = film.scenes.findIndex((entry) => entry.id === id); setSceneId(id); player.seek(at ?? starts[i] + Math.max(0, sceneSeconds(film.scenes[i]) - 0.6)); };
  const setScene = (patch: Partial<MotionScene>) => onFilm((now) => ({ ...now, scenes: now.scenes.map((entry) => (entry.id === scene.id ? { ...entry, ...patch } : entry)) }));
  const setLayer = (patch: Record<string, unknown>) => setScene({ layers: layers.map((entry) => { if (entry !== layer) return entry; const next = { ...entry, ...patch } as Record<string, unknown>; for (const key of Object.keys(next)) if (next[key] === undefined) delete next[key]; return next as unknown as PromoLayer; }) });
  const ownVoice = Boolean(scene.voice && scene.voice.text === scene.beat.say.trim());
  const wide = film.aspect === '16:9';
  return (
    <div className="grid gap-3 lg:grid-cols-[11rem_minmax(0,1fr)_14rem]" data-testid="motion-editor">
      <section className="app-panel flex max-h-[42rem] flex-col gap-1 overflow-y-auto p-2" aria-label="Scenes">
        {film.scenes.map((entry, i) => (
          <button key={entry.id} type="button" aria-current={entry.id === scene.id} onClick={() => show(entry.id)} className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs ${entry.id === scene.id ? 'bg-accent/15 text-fg' : 'text-fg-muted'}`}>
            <span className="min-w-0 flex-1 truncate">{i + 1}. {entry.beat.heading || 'Scene'}</span><span>{sceneSeconds(entry).toFixed(1)} s</span>
          </button>
        ))}
        {!film.talk && <button type="button" className="app-button app-secondary mt-1 text-xs" disabled={film.scenes.length >= MAX_SCENES || Boolean(busy)} onClick={() => { const next = emptyScene(); onFilm((now) => ({ ...now, scenes: [...now.scenes.slice(0, index + 1), next, ...now.scenes.slice(index + 1)] })); setSceneId(next.id); }}>Add scene</button>}
      </section>

      <section className="flex min-w-0 flex-col gap-2" aria-label="Picture">
        <div className="flex justify-center"><FilmCanvas film={film} t={player.t} width={wide ? 640 : 270} label="Preview of the film" /></div>
        <div className="flex items-center gap-2 text-xs text-fg-muted">
          <button type="button" className="app-button app-secondary text-xs" onClick={player.toggle}>{player.playing ? 'Pause' : 'Play'}</button>
          <input type="range" className="min-w-0 flex-1" min={0} max={player.total} step={0.05} value={player.t} aria-label="Time" onChange={(e) => { const at = Number(e.target.value); player.seek(at); const i = starts.findIndex((start, k) => at >= start && at < start + sceneSeconds(film.scenes[k])); if (film.scenes[i]) setSceneId(film.scenes[i].id); }} />
          <span>{player.t.toFixed(1)} / {player.total.toFixed(1)} s</span>
        </div>
        <div className="app-panel flex flex-col gap-1 p-2" aria-label="Layers of this scene" role="group">
          {[...layers].reverse().map((entry) => {
            const from = Math.min(1, (entry.start ?? 0) / length);
            const to = entry.end === undefined ? 1 : Math.min(1, entry.end / length);
            return (
              <button key={entry.id} type="button" aria-pressed={entry === layer} onClick={() => setLayerId(entry.id ?? '')} className="flex items-center gap-2 text-left text-xs">
                <span className={`w-24 shrink-0 truncate ${entry === layer ? 'font-semibold text-fg' : 'text-fg-muted'}`}>{layerName(entry)}</span>
                <span className="relative h-6 min-w-0 flex-1 rounded bg-fg/5"><span className={`absolute inset-y-0 truncate rounded px-2 leading-6 ${entry === layer ? 'bg-accent/30 text-fg' : 'bg-fg/10 text-fg-muted'}`} style={{ left: `${from * 100}%`, width: `${Math.max(3, (to - from) * 100)}%` }}>{movement(entry)}</span></span>
              </button>
            );
          })}
        </div>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (request.trim()) void onWords(scene, request).then((done) => { if (done) setRequest(''); }); }}>
          <input className="app-input min-w-0 flex-1" value={request} maxLength={1000} onChange={(e) => setRequest(e.target.value)} placeholder="Make the bars gold and slower" aria-label="Change this scene in words" />
          <button type="submit" className="app-button app-primary" disabled={!request.trim() || Boolean(busy)}>Change</button>
          <button type="button" className="app-button app-secondary" disabled={!canUndo || Boolean(busy)} onClick={onUndo}>Undo</button>
        </form>
        {changed && changed.sceneId === scene.id && <div className="rounded-md border border-line bg-card p-2 text-xs text-fg" role="status" data-testid="motion-changed"><strong>Changed</strong><ul className="list-disc pl-4">{changed.lines.map((line) => <li key={line}>{line}</li>)}</ul></div>}
        <div className="app-panel flex flex-col gap-2 p-3 text-xs text-fg-muted">
          {film.talk ? <p>They say: <span className="text-fg">{scene.beat.say}</span></p>
            : <label className="flex flex-col gap-1">The voice says in this scene<textarea className="app-input" rows={2} value={scene.beat.say} maxLength={1200} onChange={(e) => setScene({ beat: { ...scene.beat, say: e.target.value } })} /></label>}
          <div className="flex flex-wrap items-end gap-2">
            {film.talk || ownVoice ? <span className="py-2">{length.toFixed(1)} s, as long as the voice</span> : <label className="flex flex-col gap-1">Seconds<input type="number" className="app-input w-20" min={1.5} max={60} step={0.5} value={scene.seconds} onChange={(e) => { const next = Number(e.target.value); if (next > 0) setScene({ seconds: clampSeconds(next) }); }} /></label>}
            {!film.talk && <><button type="button" className="app-button app-secondary text-xs" disabled={index === 0} onClick={() => onFilm((now) => ({ ...now, scenes: moveScene(now.scenes, scene.id, -1) }))}>Earlier</button><button type="button" className="app-button app-secondary text-xs" disabled={index === film.scenes.length - 1} onClick={() => onFilm((now) => ({ ...now, scenes: moveScene(now.scenes, scene.id, 1) }))}>Later</button></>}
            {scene.layers && <button type="button" className="app-button app-secondary text-xs" onClick={() => setScene({ layers: undefined, background: undefined })}>Back to the look</button>}
            {scene.beat.show === 'picture' && <>
              <label className="app-button app-secondary cursor-pointer text-xs">Own picture<input type="file" accept="image/*" className="sr-only" onChange={(e) => { const file = e.target.files?.[0]; if (file) onOwnPicture(scene, file); e.target.value = ''; }} /></label>
              {!film.pictures[`${scene.id}:own`] && !(scene.beat.useProduct && film.pictures.product) && <button type="button" className="app-button app-secondary text-xs" disabled={Boolean(busy) || !scene.beat.picture.trim()} onClick={() => onDraw(scene)}>{film.pictures[`${scene.id}:${film.look}`] ? 'Draw again' : 'Draw the picture'}</button>}
            </>}
            <button type="button" className="app-button app-ghost text-xs" disabled={film.scenes.length < 2} onClick={() => onFilm((now) => ({ ...now, scenes: withoutScene(now, scene.id) }))}>Remove scene</button>
          </div>
        </div>
      </section>

      <aside className="flex flex-col gap-3" aria-label="Settings of the scene">
        {layer && <section className="app-panel flex flex-col gap-2 p-3" aria-label="Chosen layer"><h3 className="text-sm font-semibold text-fg">{layerName(layer)}</h3><LayerFields key={`${scene.id}-${layer.id}`} layer={layer} length={length} onChange={setLayer} /></section>}
        <section className="app-panel flex flex-col gap-2 p-3 text-xs text-fg-muted" aria-label="Look">
          <label className="flex flex-col gap-1">Look<select className="app-select" value={film.look} onChange={(e) => onLook(e.target.value as MotionLookId)}>{MOTION_LOOKS.map((look) => <option key={look.id} value={look.id}>{look.name}</option>)}</select></label>
          <label className="flex items-center gap-2">Background<input type="color" className="h-8 w-12 cursor-pointer rounded border border-line bg-transparent" value={hex(scene.background ?? lookOf(film.look).background)} onChange={(e) => setScene({ background: e.target.value.toUpperCase(), layers })} /></label>
        </section>
        {extra}
      </aside>
    </div>
  );
};
