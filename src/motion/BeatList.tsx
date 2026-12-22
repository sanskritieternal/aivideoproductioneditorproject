/** Motion graphics, second step: the beat list, read and changed before anything is made. */
import React from 'react';
import { isChart, BEAT_SHOWS, MAX_SCENES, type Beat, type BeatShow, type MotionFilm, type MotionScene } from './motionTypes';
import { filmSeconds, newMotionId, sceneSeconds } from './film';
import { planSource, unknownFigures } from './plan';

export const emptyScene = (): MotionScene => ({ id: newMotionId(), seconds: 4, beat: { show: 'words', heading: 'New scene', detail: '', say: '', picture: '', values: [], labels: [], prefix: '', suffix: '' } });
/** Removes a scene. In a talking video its time goes to a neighbour, for the talk goes on. */
export const withoutScene = (film: MotionFilm, id: string): MotionScene[] => {
  const index = film.scenes.findIndex((scene) => scene.id === id);
  if (index < 0) return film.scenes;
  const scenes = film.scenes.filter((scene) => scene.id !== id);
  if (!film.talk || !scenes.length) return scenes;
  const to = Math.max(0, index - 1);
  const gone = film.scenes[index];
  return scenes.map((scene, i) => (i === to ? { ...scene, seconds: Math.round((scene.seconds + gone.seconds) * 1000) / 1000, beat: { ...scene.beat, say: index === 0 ? `${gone.beat.say} ${scene.beat.say}` : `${scene.beat.say} ${gone.beat.say}` } } : scene));
};
export const moveScene = (scenes: MotionScene[], id: string, by: -1 | 1): MotionScene[] => {
  const from = scenes.findIndex((scene) => scene.id === id);
  const to = from + by;
  if (from < 0 || to < 0 || to >= scenes.length) return scenes;
  const next = [...scenes];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
};

/** Labels and values as rows of "label = number". */
const rowsOf = (beat: Beat): string => beat.values.map((value, i) => (beat.labels[i] ? `${beat.labels[i]} = ${value}` : String(value))).join('\n');
const FigureRows: React.FC<{ beat: Beat; onChange: (patch: Partial<Beat>) => void }> = ({ beat, onChange }) => {
  const [text, setText] = React.useState(() => rowsOf(beat));
  return (
    <label className="flex flex-col gap-1 text-xs text-fg-muted">{beat.show === 'number' ? 'Number' : 'Values, one per line: label = number'}
      <textarea className="app-input" rows={beat.show === 'number' ? 1 : 4} value={text} onChange={(e) => {
        setText(e.target.value);
        const rows = e.target.value.split('\n').filter((row) => row.trim()).map((row) => { const at = row.lastIndexOf('='); return { label: at < 0 ? '' : row.slice(0, at).trim(), value: Number(row.slice(at + 1).replace(/[^\d.-]/g, '') || NaN) }; }).filter((row) => Number.isFinite(row.value)).slice(0, beat.show === 'number' ? 1 : 12);
        onChange({ values: rows.map((row) => row.value), labels: rows.some((row) => row.label) ? rows.map((row) => row.label) : [] });
      }} />
    </label>
  );
};

type Props = { film: MotionFilm; busy: boolean; onScenes: (scenes: MotionScene[]) => void; onApprove: () => void; onBack: () => void };
export const BeatList: React.FC<Props> = ({ film, busy, onScenes, onApprove, onBack }) => {
  const source = planSource(film);
  const open = film.scenes.map((scene) => unknownFigures(scene.beat, source));
  const count = open.reduce((sum, list) => sum + list.length, 0);
  const patch = (id: string, change: Partial<Beat>, more: Partial<MotionScene> = {}) => onScenes(film.scenes.map((scene) => (scene.id === id ? { ...scene, ...more, layers: undefined, beat: { ...scene.beat, ...change } } : scene)));
  return (
    <div className="flex flex-col gap-3" data-testid="motion-beats">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-sm font-semibold text-fg">Beat list: {film.scenes.length} beats, {Math.round(filmSeconds(film))} s</h2>
        <span className="flex-1 text-xs text-fg-muted">Read and change it. Nothing is made or paid before you approve it.</span>
        <button type="button" className="app-button app-secondary text-xs" onClick={onBack} disabled={busy}>Back</button>
        <button type="button" className="app-button app-primary" onClick={onApprove} disabled={busy || !film.scenes.length || count > 0}>Approve the beats</button>
      </div>
      {count > 0 && <p className="text-xs text-warn" role="status">{count} {count === 1 ? 'figure is' : 'figures are'} not in your text. Say “It is right” or change the beat.</p>}
      <ol className="flex flex-col gap-3">
        {film.scenes.map((scene, i) => (
          <li key={scene.id} className="app-panel grid gap-3 p-3 lg:grid-cols-[11rem_1fr_1fr]" data-testid="motion-beat" aria-label={`Beat ${i + 1}`}>
            <div className="flex flex-col gap-2 text-xs text-fg-muted">
              <span className="text-sm font-semibold text-fg">Beat {i + 1} · {sceneSeconds(scene).toFixed(1)} s</span>
              <label className="flex flex-col gap-1">It shows<select className="app-select" value={scene.beat.show} onChange={(e) => patch(scene.id, { show: e.target.value as BeatShow })}>{BEAT_SHOWS.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}</select></label>
              <div className="flex flex-wrap gap-1">
                {!film.talk && <button type="button" className="app-button app-ghost text-xs" disabled={i === 0} aria-label={`Move beat ${i + 1} up`} onClick={() => onScenes(moveScene(film.scenes, scene.id, -1))}>Up</button>}
                {!film.talk && <button type="button" className="app-button app-ghost text-xs" disabled={i === film.scenes.length - 1} aria-label={`Move beat ${i + 1} down`} onClick={() => onScenes(moveScene(film.scenes, scene.id, 1))}>Down</button>}
                <button type="button" className="app-button app-ghost text-xs" aria-label={`Remove beat ${i + 1}`} onClick={() => onScenes(withoutScene(film, scene.id))}>Remove</button>
              </div>
            </div>
            <div className="flex min-w-0 flex-col gap-2 text-xs text-fg-muted">
              <label className="flex flex-col gap-1">Title<input className="app-input" value={scene.beat.heading} maxLength={140} onChange={(e) => patch(scene.id, { heading: e.target.value })} /></label>
              <label className="flex flex-col gap-1">{scene.beat.show === 'list' ? 'Lines of the list' : 'Second line'}<textarea className="app-input" rows={scene.beat.show === 'list' ? 4 : 2} value={scene.beat.detail} maxLength={500} onChange={(e) => patch(scene.id, { detail: e.target.value })} /></label>
            </div>
            <div className="flex min-w-0 flex-col gap-2 text-xs text-fg-muted">
              {film.talk ? <p><span className="block">They say</span><span className="text-fg">{scene.beat.say}</span></p>
                : <label className="flex flex-col gap-1">The voice says<textarea className="app-input" rows={2} value={scene.beat.say} maxLength={1200} onChange={(e) => patch(scene.id, { say: e.target.value })} /></label>}
              {scene.beat.show === 'picture' && !(scene.beat.useProduct && film.pictures.product) && <label className="flex flex-col gap-1">What the picture shows<textarea className="app-input" rows={2} value={scene.beat.picture} maxLength={800} onChange={(e) => patch(scene.id, { picture: e.target.value })} /></label>}
              {scene.beat.show === 'picture' && film.pictures.product && <label className="flex items-center gap-2"><input type="checkbox" checked={Boolean(scene.beat.useProduct)} onChange={(e) => patch(scene.id, { useProduct: e.target.checked })} />Use the product photo</label>}
              {(isChart(scene.beat.show) || scene.beat.show === 'number') && <>
                <FigureRows key={`${scene.id}-${scene.beat.show}`} beat={scene.beat} onChange={(change) => patch(scene.id, change)} />
                <div className="flex gap-2"><label className="flex flex-1 flex-col gap-1">Before the number<input className="app-input" value={scene.beat.prefix} maxLength={6} onChange={(e) => patch(scene.id, { prefix: e.target.value })} /></label><label className="flex flex-1 flex-col gap-1">After it<input className="app-input" value={scene.beat.suffix} maxLength={12} onChange={(e) => patch(scene.id, { suffix: e.target.value })} /></label></div>
              </>}
              {open[i].length > 0 && <div className="flex flex-wrap items-center gap-2 text-warn"><span>Not in your text: {open[i].join(', ')}</span><button type="button" className="app-button app-secondary text-xs" onClick={() => patch(scene.id, { confirmed: [...(scene.beat.confirmed ?? []), ...open[i]] })}>It is right</button></div>}
            </div>
          </li>
        ))}
      </ol>
      {!film.talk && <button type="button" className="app-button app-secondary self-start" disabled={film.scenes.length >= MAX_SCENES} onClick={() => onScenes([...film.scenes, emptyScene()])}>Add a beat</button>}
    </div>
  );
};
