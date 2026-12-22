/**
 * Scene Map extras: units, measure lines, location picture, sun by place and time, focus and checks.
 * Every change runs a shared command, so undo and the agent tools work the same way.
 */
import React from 'react';
import { Trash2 } from 'lucide-react';
import type { SetDesignLight } from '../../types';
import type { StageCamera, StageCharacter, StageState } from '../../scene/stageModel.ts';
import { DEFAULT_F_STOP, type CameraFocus } from '../../scene/depthOfField.ts';
import { formatLength, fromUnits, measureLengthM, toUnits, type PlanUnits } from '../../scene/planExtras.ts';
import { SUN_PLACES, sunForPlace, sunTimes, type SunPlace } from '../../scene/sunPosition.ts';
import { findSunLight, sunFromLight, sunMatchesPlace } from '../../scene/sharedSun.ts';
import { planElements, wallEnds, elementCorners, type StageHost } from '../planModel.ts';
import type { SceneMapTool } from '../session.ts';
import type { PlanWarning } from '../planChecks.ts';
import type { CommandResult } from '../commands.ts';

export type Run = (id: string, params?: Record<string, unknown>) => CommandResult;
type Host = StageHost & { stage: StageState };
type Point = { x: number; z: number };

const round = (v: number, d = 2) => (Math.round(v * 10 ** d) / 10 ** d).toString();

/** A length typed in the chosen unit; the command always gets metres. */
export const LengthField: React.FC<{ label: string; value: number; units: PlanUnits; onCommit: (metres: number) => void; id: string; step?: number; min?: number }> = ({ label, value, units, onCommit, id, step = 0.1, min }) => {
  const shown = round(toUnits(value, units));
  const [text, setText] = React.useState(shown);
  React.useEffect(() => setText(shown), [shown]);
  const commit = () => {
    if (text === shown) return;
    const typed = Number(text.replace(',', '.'));
    if (text.trim() === '' || !Number.isFinite(typed)) { setText(shown); return; }
    onCommit(fromUnits(typed, units));
  };
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
      <input aria-label={`${label} in ${units === 'ft' ? 'feet' : 'metres'}`} className="sp-input" type="number" step={step} min={min} value={text} data-automation-id={id} onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
      <span style={{ color: 'var(--sp-muted)' }}>{units}</span>
    </div>
  );
};

// ── tools that need two points ──────────────────────────────────────────────

export const TWO_POINT_TOOLS: Partial<Record<SceneMapTool, { start: string; end: string }>> = {
  wall: { start: 'Click to set the wall start (Shift = without grid)', end: 'Click to set the wall end; double-click or Esc finishes' },
  road: { start: 'Click where the road starts', end: 'Click where the road ends; double-click or Esc finishes' },
  pavement: { start: 'Click where the pavement starts', end: 'Click where the pavement ends; double-click or Esc finishes' },
  track: { start: 'Click where the camera track starts', end: 'Click where the camera track ends' },
  measure: { start: 'Click the first point to measure from; it catches wall ends and corners', end: 'Click the second point' },
  scale: { start: 'Click one end of something on the picture whose size you know', end: 'Click the other end' },
};

/** Nearest wall end or corner within `reach` metres, so a measure starts exactly on it. */
export const catchPoint = (host: Host, p: Point, reach: number): Point | null => {
  let best: Point | null = null;
  let bestDistance = reach;
  for (const el of planElements(host)) {
    for (const [x, z] of el.category === 'wall' ? [...wallEnds(el), ...elementCorners(el)] : elementCorners(el)) {
      // Wall ends win over the wall's own corners, which are only half a wall away.
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < bestDistance - 1e-6) { best = { x, z }; bestDistance = d; }
    }
    if (el.category === 'wall') {
      const end = wallEnds(el).map(([x, z]) => ({ x, z })).find((e) => Math.hypot(e.x - p.x, e.z - p.z) <= Math.min(reach, el.d));
      if (end) return end;
    }
  }
  return best;
};

/** Runs the command of a two-point tool. Returns the start of the next piece, or null when done. */
export const finishTwoPoints = (tool: SceneMapTool, a: Point, b: Point, run: Run): Point | null => {
  if (Math.hypot(b.x - a.x, b.z - a.z) <= 0.05) return a;
  const line = { x1: a.x, z1: a.z, x2: b.x, z2: b.z };
  if (tool === 'wall') { run('plan.addWall', line); return b; }
  if (tool === 'road' || tool === 'pavement') { run('plan.addStrip', { kind: tool, ...line }); return b; }
  if (tool === 'track') run('plan.addStrip', { kind: 'track', ...line });
  if (tool === 'measure') run('measure.add', line);
  return null;
};

/** Asks for the real length after two points were marked on the location picture. */
export const PictureScaleForm: React.FC<{ from: Point; to: Point; units: PlanUnits; run: Run; onDone: () => void }> = ({ from, to, units, run, onDone }) => {
  const [text, setText] = React.useState('');
  const value = Number(text.replace(',', '.'));
  const apply = () => {
    const out = run('plan.scalePicture', { x1: from.x, z1: from.z, x2: to.x, z2: to.z, realM: fromUnits(value, units) });
    if (out.ok) onDone();
  };
  return (
    <form className="sp-hint" style={{ pointerEvents: 'auto', display: 'flex', gap: 6, alignItems: 'center' }} onSubmit={(e) => { e.preventDefault(); if (value > 0) apply(); }} data-automation-id="scene-plan-scale-form">
      <label htmlFor="scene-plan-scale-real">Real length in {units === 'ft' ? 'feet' : 'metres'}</label>
      <input id="scene-plan-scale-real" autoFocus className="sp-input" style={{ width: 80 }} type="number" min={0} step="any" value={text} onChange={(e) => setText(e.target.value)} />
      <button type="submit" className="sp-btn sp-btn--small sp-btn--primary" disabled={!(value > 0)}>Set scale</button>
      <button type="button" className="sp-btn sp-btn--small" onClick={onDone}>Cancel</button>
    </form>
  );
};

// ── inspector parts ─────────────────────────────────────────────────────────

export const UnitsRow: React.FC<{ units: PlanUnits; run: Run }> = ({ units, run }) => (
  <div className="sp-row"><label htmlFor="scene-plan-units">Units</label>
    <select id="scene-plan-units" className="sp-select" value={units} data-automation-id="scene-plan-units" onChange={(e) => run('plan.setUnits', { units: e.target.value })}>
      <option value="m">Metres</option>
      <option value="ft">Feet and inches</option>
    </select>
  </div>
);

export const MeasureList: React.FC<{ stage: StageState; units: PlanUnits; run: Run }> = ({ stage, units, run }) => {
  const measures = stage.plan?.measures ?? [];
  if (!measures.length) return null;
  return (
    <div data-automation-id="scene-plan-measures">
      <div className="sp-h">Measure lines</div>
      {measures.map((m) => (
        <div key={m.id} className="sp-row" style={{ gridTemplateColumns: '84px 1fr auto' }}>
          <span title={`${formatLength(measureLengthM(m), 'm')} = ${formatLength(measureLengthM(m), 'ft')}`}>{formatLength(measureLengthM(m), units)}</span>
          <input key={m.label || ''} aria-label={`Label of the ${formatLength(measureLengthM(m), units)} line`} className="sp-input" placeholder="Label" defaultValue={m.label || ''} onBlur={(e) => { if (e.target.value !== (m.label || '')) run('measure.update', { id: m.id, label: e.target.value }); }} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
          <button type="button" className="sp-btn sp-btn--small" aria-label="Remove measure line" title="Remove measure line" onClick={() => run('measure.delete', { id: m.id })}><Trash2 className="sp-icon" /></button>
        </div>
      ))}
      {measures.length > 1 && <button type="button" className="sp-btn sp-btn--small" onClick={() => run('measure.delete', {})}>Remove all lines</button>}
    </div>
  );
};

export const FocusRows: React.FC<{ cam: StageCamera; focus: CameraFocus; characters: StageCharacter[]; units: PlanUnits; run: Run }> = ({ cam, focus, characters, units, run }) => (
  <div data-automation-id="scene-plan-focus">
    <div className="sp-h">Focus</div>
    <div className="sp-row"><label htmlFor="scene-plan-focus-on">Focus on</label>
      <select id="scene-plan-focus-on" className="sp-select" value={focus.auto ? 'auto' : 'distance'} onChange={(e) => run('camera.setFocus', e.target.value === 'auto' ? { id: cam.id, auto: true } : e.target.value === 'distance' ? { id: cam.id, focusDistanceM: focus.focusM } : { id: cam.id, focusOn: e.target.value })}>
        <option value="auto">Automatic: figure in the middle</option>
        <option value="distance">A fixed distance</option>
        {characters.map((c) => <option key={c.id} value={c.id}>Where {c.name} stands now</option>)}
      </select>
    </div>
    <div className="sp-row"><label>Distance</label><LengthField label="Focus distance" id="scene-plan-focus-distance" units={units} value={focus.focusM} min={0} onCommit={(v) => run('camera.setFocus', { id: cam.id, focusDistanceM: v })} /></div>
    <div className="sp-row"><label htmlFor="scene-plan-fstop">f-stop</label>
      <select id="scene-plan-fstop" className="sp-select" value={String(cam.fStop ?? DEFAULT_F_STOP)} onChange={(e) => run('camera.setFocus', { id: cam.id, fStop: Number(e.target.value) })}>
        {[...new Set([1.2, 1.4, 2, 2.8, 4, 5.6, 8, 11, 16, 22, cam.fStop ?? DEFAULT_F_STOP])].sort((a, b) => a - b).map((n) => <option key={n} value={String(n)}>f/{n}</option>)}
      </select>
    </div>
    <div style={{ color: 'var(--sp-muted)' }}>
      Sharp from {formatLength(focus.nearM, units)} to {Number.isFinite(focus.farM) ? formatLength(focus.farM, units) : 'the horizon'}
    </div>
  </div>
);

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/** Sun by place, date and local time. Used on Scene Map and in the light panel of Set Design. */
export const SunPanel: React.FC<{ place: SunPlace | undefined; lights: SetDesignLight[] | undefined; run: Run }> = ({ place, lights, run }) => {
  const id = React.useId();
  const [draft, setDraft] = React.useState<SunPlace>(place ?? { ...SUN_PLACES[0], place: SUN_PLACES[0].name, date: today(), time: '16:00' });
  const saved = JSON.stringify(place ?? null);
  React.useEffect(() => { const next = JSON.parse(saved) as SunPlace | null; if (next) setDraft(next); }, [saved]);
  const light = findSunLight(lights);
  const now = sunFromLight(light, place?.northDeg || 0);
  const times = place ? sunTimes(place) : null;
  const known = SUN_PLACES.find((s) => s.name === draft.place && s.latitude === draft.latitude && s.longitude === draft.longitude);
  const set = (patch: Partial<SunPlace>) => {
    const next = { ...draft, ...patch };
    setDraft(next);
    // Once a sun is set, each change shows at once; the first time the button decides.
    if (place && sunForPlace(next)) run('sun.setPlace', { ...next });
  };
  const own = (key: 'latitude' | 'longitude' | 'utcOffsetMin', value: number) => set({ place: 'My location', timeZone: undefined, utcOffsetMin: draft.utcOffsetMin ?? 0, [key]: value });
  const row = 'grid grid-cols-[84px_1fr] items-center gap-1.5 my-1 text-xs';
  return (
    <div className="text-xs text-fg" data-automation-id="sun-panel">
      <div className={row}><label htmlFor={`${id}-place`} className="text-fg-muted">Place</label>
        <select id={`${id}-place`} className="app-input" value={known ? known.name : 'own'} onChange={(e) => { const s = SUN_PLACES.find((x) => x.name === e.target.value); set(s ? { place: s.name, latitude: s.latitude, longitude: s.longitude, timeZone: s.timeZone, utcOffsetMin: undefined } : { place: 'My location', timeZone: undefined, utcOffsetMin: 330 }); }}>
          {SUN_PLACES.map((s) => <option key={s.name} value={s.name}>{s.name}</option>)}
          <option value="own">Another place</option>
        </select>
      </div>
      {!known && (
        <>
          <div className={row}><label htmlFor={`${id}-lat`} className="text-fg-muted">Latitude</label><input id={`${id}-lat`} className="app-input" type="number" min={-90} max={90} step="any" value={draft.latitude} onChange={(e) => own('latitude', Number(e.target.value))} /></div>
          <div className={row}><label htmlFor={`${id}-lon`} className="text-fg-muted">Longitude</label><input id={`${id}-lon`} className="app-input" type="number" min={-180} max={180} step="any" value={draft.longitude} onChange={(e) => own('longitude', Number(e.target.value))} /></div>
          <div className={row}><label htmlFor={`${id}-utc`} className="text-fg-muted">Hours from UTC</label><input id={`${id}-utc`} className="app-input" type="number" min={-12} max={14} step={0.25} value={(draft.utcOffsetMin ?? 0) / 60} onChange={(e) => own('utcOffsetMin', Number(e.target.value) * 60)} /></div>
        </>
      )}
      <div className={row}><label htmlFor={`${id}-date`} className="text-fg-muted">Date</label><input id={`${id}-date`} className="app-input" type="date" value={draft.date} onChange={(e) => set({ date: e.target.value })} /></div>
      <div className={row}><label htmlFor={`${id}-time`} className="text-fg-muted">Local time</label><input id={`${id}-time`} className="app-input" type="time" value={draft.time} onChange={(e) => set({ time: e.target.value })} /></div>
      <div className={row}><label htmlFor={`${id}-north`} className="text-fg-muted">North turned</label><input id={`${id}-north`} className="app-input" type="number" step={5} min={-360} max={360} value={draft.northDeg ?? 0} title="Degrees clockwise from the top of the plan" onChange={(e) => set({ northDeg: Number(e.target.value) || 0 })} /></div>
      {now && place && (
        <p className="text-fg-muted my-1" role="status">
          {now.hidden || now.elevationDeg <= 0 ? 'The sun is below the horizon, so the sun light is off.' : `Sun ${Math.round(now.elevationDeg)}° high, compass ${Math.round(now.azimuthDeg)}°.`}
          {times?.sunrise && times.sunset ? ` Sunrise ${times.sunrise}, sunset ${times.sunset}.` : ''}
        </p>
      )}
      {place && !sunMatchesPlace(light, place) && <p className="text-warn my-1">The sun light was turned by hand, so it no longer fits this time.</p>}
      <div className="flex gap-1 flex-wrap mt-1.5">
        {(!place || !sunMatchesPlace(light, place)) && <button type="button" className="app-button app-secondary text-xs" disabled={!sunForPlace(draft)} onClick={() => run('sun.setPlace', { ...draft })} data-automation-id="sun-set">Set the sun</button>}
        {place && <button type="button" className="app-button app-quiet text-xs" onClick={() => run('sun.clearPlace')}>Forget the place</button>}
      </div>
      <p className="text-fg-subtle mt-1">Scene Map and Set Design use this same sun light.</p>
    </div>
  );
};

/** Bottom tab with all camera warnings. Pressing one goes to its time and object. */
export const ChecksPanel: React.FC<{ warnings: PlanWarning[]; hasShots: boolean; onShow: (w: PlanWarning) => void }> = ({ warnings, hasShots, onShow }) => (
  <div className="sp-shots" style={{ padding: 8 }} data-automation-id="scene-plan-checks">
    {!hasShots && <div style={{ color: 'var(--sp-muted)' }}>Make a shot first: select a camera and press S. Then this list shows cameras inside walls, hidden or unsharp figures, crossed 180° lines and jump cuts.</div>}
    {hasShots && !warnings.length && <div>No problems found in the shots.</div>}
    {warnings.map((w, i) => (
      <button key={i} type="button" className="sp-menu__item" onClick={() => onShow(w)}>{w.message}</button>
    ))}
    {warnings.length > 0 && <div style={{ color: 'var(--sp-muted)', padding: '6px 8px' }}>These are hints. Doors count as open, and you can look through windows.</div>}
  </div>
);

