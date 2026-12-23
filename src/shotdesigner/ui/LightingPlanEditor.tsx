/** Scene Map, view "Lighting": real lights on the shared set, what they do to a face, their power, and the light for AI shots. */
import React, { useDeferredValue, useMemo, useState } from 'react';
import type { SetDesignState, ShotPrompt } from '../../types';
import { charactersAt } from '../../scene/stageModel.ts';
import { fixtureById, headOf, LIGHT_FIXTURES, LIGHT_SHAPERS, shaperById } from '../../scene/lightFixtures.ts';
import { DEFAULT_EXPOSURE, DEFAULT_MAINS } from '../../scene/lightingPlan.ts';
import { ensureHost, type StageHost } from '../planModel.ts';
import { lightingFile, putLightInShots, undoLightInShots, type LightUndo } from '../lightingActions.ts';
import { lightingFrameSvg, planLightSend, readLighting } from '../lightingRead.ts';
import { downloadBytes, svgDataUrl } from '../raster.ts';
import { dispatch, historyState, redo, undo } from '../session.ts';
import { orderedShots } from '../shotList.ts';
import { LightingPlanMap } from './LightingPlanMap';

const Box: React.FC<React.PropsWithChildren<{ title: string }>> = ({ title, children }) => (
  <section aria-label={title} className="rounded-md border border-line bg-card p-3 text-sm text-fg">
    <h3 className="font-semibold">{title}</h3>
    <div className="mt-2 flex flex-col gap-2">{children}</div>
  </section>
);
const Row: React.FC<React.PropsWithChildren<{ label: string }>> = ({ label, children }) => <label className="flex flex-col gap-1 text-xs text-fg-muted">{label}{children}</label>;
/** Saves when you leave the field or press Enter, so one change is one step for Undo. */
const NumberBox: React.FC<{ label: string; value: number; min: number; max: number; step?: number; onSave: (value: number) => void }> = ({ label, value, min, max, step = 1, onSave }) => {
  const [text, setText] = useState<string | null>(null);
  const save = () => { if (text === null) return; const next = Number(text); setText(null); if (text.trim() && Number.isFinite(next)) { const good = Math.min(max, Math.max(min, next)); if (good !== value) onSave(good); } };
  return <Row label={label}><input type="number" className="app-input w-full" min={min} max={max} step={step} value={text ?? value} onChange={(event) => setText(event.target.value)} onBlur={save} onKeyDown={(event) => { if (event.key === 'Enter') save(); }} /></Row>;
};
const KINDS = [['spot', 'Spot lights'], ['panel', 'LED panels'], ['tube', 'Tube lights'], ['practical', 'Room lamps']] as const;

type Props = { setDesign: SetDesignState | null | undefined; shotPrompts: ShotPrompt[]; projectName?: string };

const LightingPlanEditor: React.FC<Props> = ({ setDesign, shotPrompts, projectName }) => {
  const host = useMemo(() => ensureHost(setDesign as unknown as StageHost), [setDesign]);
  const lighting = host.stage.plan?.lighting;
  const shots = useMemo(() => orderedShots(host.stage), [host]);
  const [wantedShot, setShot] = useState<string | null>(null);
  const shotId = shots.find((shot) => shot.id === wantedShot)?.id ?? shots[0]?.id ?? null;
  const [selected, setSelected] = useState<string | null>(null);
  const [model, setModel] = useState('amaran-200d-s');
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);
  const [asking, setAsking] = useState(false);
  const [withFrames, setWithFrames] = useState(true);
  const [busy, setBusy] = useState(false);
  const [before, setBefore] = useState<LightUndo | null>(null);

  const reading = useMemo(() => readLighting(host, shotId), [host, shotId]);
  const slowHost = useDeferredValue(host);
  const frameUrl = useMemo(() => { const frame = lightingFrameSvg(slowHost, shotId, 640); return frame ? svgDataUrl(frame.svg) : null; }, [slowHost, shotId]);
  const plan = useMemo(() => (asking ? planLightSend(host, shotPrompts) : null), [asking, host, shotPrompts]);
  const setup = lighting?.setups?.find((entry) => shotId && entry.shotIds.includes(shotId));
  const people = useMemo(() => charactersAt(host.stage, shots.find((shot) => shot.id === shotId)?.startS ?? 0), [host, shots, shotId]);
  const placed = (host.lights ?? []).filter((light) => light.type === 'spot' || light.type === 'area' || light.type === 'point');
  const light = placed.find((entry) => entry.id === selected);
  const gear = light ? lighting?.gear?.[light.id] : undefined;
  const fixture = fixtureById(gear?.model);
  const meter = lighting?.meters?.find((entry) => entry.id === selected);
  const mains = lighting?.mains ?? DEFAULT_MAINS;
  const exposure = lighting?.exposure ?? DEFAULT_EXPOSURE;
  const history = historyState();

  const run = (id: string, params: Record<string, unknown>) => {
    try {
      const out = dispatch(id, params);
      setMessage(out.ok ? null : { text: out.error || 'This did not work.', bad: true });
      return out.ok ? (out.result as { id?: string } | undefined) ?? {} : null;
    } catch (error) { setMessage({ text: error instanceof Error ? error.message : String(error), bad: true }); return null; }
  };
  const addLight = () => {
    const first = people[0]?.position ?? { x: 0, z: 0 };
    // In front of the person on their left; the next ones go round them, so no two stand at the same place.
    const angle = (((people[0]?.yawDeg ?? 0) + 45 + placed.length * 100) * Math.PI) / 180;
    const done = run('light.add', { model, x: Math.round((first.x - 2 * Math.sin(angle)) * 20) / 20, z: Math.round((first.z - 2 * Math.cos(angle)) * 20) / 20 });
    if (done?.id) setSelected(done.id);
  };
  const addMeter = () => { const first = people[0]?.position ?? { x: 0, z: 0 }; const done = run('meter.add', { x: first.x + 0.5, z: first.z }); if (done?.id) setSelected(done.id); };
  const remove = (kind: 'light' | 'meter', id: string) => { if (run(`${kind}.delete`, { id })) setSelected(null); };
  const save = (format: 'pdf' | 'csv') => {
    try { const file = lightingFile(format, projectName || 'Lighting plan'); downloadBytes(file.data, file.fileName, file.mime); setMessage({ text: `Saved ${file.fileName}.` }); } catch (error) { setMessage({ text: error instanceof Error ? error.message : String(error), bad: true }); }
  };
  const send = async () => {
    setBusy(true);
    try {
      const done = await putLightInShots(undefined, withFrames);
      setBefore(done.before);
      setAsking(false);
      setMessage({ text: `The light is in ${done.sent.length} Storyboard ${done.sent.length === 1 ? 'shot' : 'shots'}. Make the pictures there when you are ready.` });
    } catch (error) { setMessage({ text: error instanceof Error ? error.message : String(error), bad: true }); } finally { setBusy(false); }
  };
  const powerText = { ok: ['OK', 'text-success'], close: ['Close to the limit', 'text-warn'], overload: ['Too much for this breaker', 'text-danger'] }[reading.power.state];

  return (
    <div className="app-page-scroll min-h-0 flex-1 bg-surface p-3 pb-24 text-fg" data-automation-id="scene-map-lighting">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 className="text-lg font-semibold">Scene Map: Lighting</h2><p className="text-xs text-fg-muted">Uses the same set as Scene Map and Set Design.</p></div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="app-button app-quiet" disabled={!history.canUndo} onClick={() => undo()}>Undo</button>
          <button type="button" className="app-button app-quiet" disabled={!history.canRedo} onClick={() => redo()}>Redo</button>
          <button type="button" className="app-button app-secondary" onClick={() => save('pdf')}>Export plan and gear list</button>
          <button type="button" className="app-button app-secondary" onClick={() => save('csv')}>Gear list for Excel</button>
          <button type="button" className="app-button app-primary" onClick={() => setAsking(true)}>Use light in AI shots</button>
        </div>
      </div>
      {message || before ? (
        <div role="status" className={`mt-2 flex flex-wrap items-center gap-2 text-sm ${message?.bad ? 'text-danger' : 'text-fg-muted'}`}>
          {message?.text}
          {before ? <button type="button" className="app-button app-secondary" onClick={() => { undoLightInShots(before); setBefore(null); setMessage({ text: 'The light is out of the Storyboard shots. Other changes stay.' }); }}>Take the light out again</button> : null}
        </div>
      ) : null}
      {plan ? (
        <section aria-label="Use light in AI shots" className="mt-3 rounded-md border border-line-strong bg-card p-3 text-sm">
          <h3 className="font-semibold">Use light in AI shots</h3>
          <p className="mt-1 text-xs text-fg-muted">This writes the light into your Storyboard shots. It makes no picture and costs nothing. Your own words stay.</p>
          <ul className="mt-2 flex flex-col gap-2">
            {plan.send.map((item) => <li key={item.shotId}><b>{item.code}, Storyboard shot {item.storyboardShot}</b><br />{item.words}{item.removesPreset ? <span className="text-warn"> The light preset of this shot is removed.</span> : null}</li>)}
            {plan.skipped.map((item) => <li key={item.code} className="text-fg-muted">{item.code}: left out, {item.reason}.</li>)}
          </ul>
          {plan.skipped.some((item) => item.reason === 'not in the Storyboard yet') ? <p className="mt-2 text-xs text-fg-muted">To add missing shots, open Camera plan and press Send all to storyboard.</p> : null}
          <label className="mt-2 flex items-center gap-2"><input type="checkbox" checked={withFrames} onChange={(event) => setWithFrames(event.target.checked)} />Also use the reference frame. It replaces the sketch of these shots.</label>
          <div className="mt-3 flex gap-2">
            <button type="button" className="app-button app-primary" disabled={busy || !plan.send.length} onClick={() => void send()}>{busy ? 'Working…' : 'Put into Storyboard'}</button>
            <button type="button" className="app-button app-secondary" disabled={busy} onClick={() => setAsking(false)}>Cancel</button>
          </div>
        </section>
      ) : null}
      <div role="group" aria-label="Shots" className="mt-3 flex flex-wrap gap-2">
        {shots.map((shot) => <button key={shot.id} type="button" aria-pressed={shot.id === shotId} className={`app-button ${shot.id === shotId ? 'app-primary' : 'app-secondary'}`} onClick={() => setShot(shot.id)}>Shot {shot.number}{shot.version}</button>)}
        {!shots.length ? <p className="text-xs text-fg-muted">No shots yet. Add a camera in Camera plan to get one.</p> : null}
      </div>
      <div className="mt-3 grid gap-3 lg:grid-cols-[15rem_minmax(0,1fr)_16rem]">
        <div className="flex flex-col gap-3">
          <Box title="Lights">
            <Row label="Light to add"><select className="app-select w-full" value={model} onChange={(event) => setModel(event.target.value)}>{KINDS.map(([kind, label]) => <optgroup key={kind} label={label}>{LIGHT_FIXTURES.filter((entry) => entry.kind === kind).map((entry) => <option key={entry.id} value={entry.id}>{entry.label}, {entry.watts} W</option>)}</optgroup>)}</select></Row>
            <button type="button" className="app-button app-secondary" onClick={addLight}>Add light</button>
            {placed.map((entry) => <button key={entry.id} type="button" aria-pressed={entry.id === selected} className={`rounded-md border px-2 py-1 text-left text-xs ${entry.id === selected ? 'border-accent bg-raised' : 'border-line bg-inset'}`} onClick={() => setSelected(entry.id)}><span className="block text-fg">{entry.name || 'Light'}</span><span className="text-fg-muted">{fixtureById(lighting?.gear?.[entry.id]?.model)?.label ?? 'No real lamp chosen'}{setup?.lights[entry.id]?.off ? ', off in this setup' : ''}</span></button>)}
          </Box>
          {light ? (
            <Box title={light.name || 'Light'}>
              <Row label="Real lamp"><select className="app-select w-full" value={gear?.model ?? ''} onChange={(event) => { if (event.target.value) run('light.setGear', { id: light.id, model: event.target.value }); }}><option value="" disabled>Choose a lamp</option>{LIGHT_FIXTURES.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}</select></Row>
              {gear && fixture ? (<>
                {fixture.heads.length > 1 ? <Row label="Reflector or zoom"><select className="app-select w-full" value={headOf(fixture, gear.head).id} onChange={(event) => run('light.setGear', { id: light.id, head: event.target.value })}>{fixture.heads.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}</select></Row> : null}
                <Row label="Shaper"><select className="app-select w-full" value={gear.shaper ?? 'none'} onChange={(event) => run('light.setGear', { id: light.id, shaper: event.target.value })}><option value="none">None</option>{LIGHT_SHAPERS.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}</select></Row>
                {gear.shaper ? <p className="text-xs text-fg-muted">{shaperById(gear.shaper)?.note} This is an estimate.</p> : null}
                {gear.shaper === 'flag' ? <Row label="Side the flag cuts, seen from the lamp"><select className="app-select w-full" value={gear.cut} onChange={(event) => run('light.setGear', { id: light.id, cut: event.target.value })}>{['left', 'right', 'top', 'bottom'].map((side) => <option key={side} value={side}>{side[0].toUpperCase() + side.slice(1)}</option>)}</select></Row> : null}
                <NumberBox label="Brightness in %" value={Math.round((gear.dim ?? 1) * 100)} min={0} max={100} onSave={(dimPercent) => run('light.setGear', { id: light.id, dimPercent })} />
              </>) : null}
              <NumberBox label="Height in m" value={Number((light.position?.y ?? 0).toFixed(2))} min={0} max={50} step={0.1} onSave={(heightM) => run('light.move', { id: light.id, heightM })} />
              {people.length ? <Row label="Point it at"><select className="app-select w-full" value="" onChange={(event) => { if (event.target.value) run('light.move', { id: light.id, aimAt: event.target.value }); }}><option value="">Choose a person</option>{people.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}</select></Row> : null}
              {fixture ? <p className="text-xs text-fg-muted">Figures: {fixture.source}.{headOf(fixture, gear?.head).beamEstimate ? ' The beam angle is an estimate.' : ''}</p> : null}
              <button type="button" className="app-button app-danger" onClick={() => remove('light', light.id)}>Delete light</button>
            </Box>
          ) : null}
          <Box title="Light setup">
            <p className="text-xs text-fg-muted">A setup keeps which lights are on for its shots.</p>
            {shotId ? <Row label="Setup of this shot"><select className="app-select w-full" value={setup?.id ?? ''} onChange={(event) => {
              const next = lighting?.setups?.find((entry) => entry.id === event.target.value);
              if (next) run('setup.update', { id: next.id, shotIds: [...next.shotIds, shotId] });
              else if (setup) run('setup.update', { id: setup.id, shotIds: setup.shotIds.filter((id) => id !== shotId) });
            }}><option value="">None: lights as they stand</option>{lighting?.setups?.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</select></Row> : null}
            <button type="button" className="app-button app-secondary" disabled={!shotId} onClick={() => run('setup.add', { shotIds: [shotId] })}>New setup for this shot</button>
            {setup ? (<>
              {placed.map((entry) => { const own = setup.lights[entry.id]; return (
                <div key={entry.id} className="flex items-end gap-2">
                  <label className="flex min-w-0 flex-1 items-center gap-2 pb-2 text-xs"><input type="checkbox" checked={!own?.off} onChange={(event) => run('setup.setLight', { id: setup.id, lightId: entry.id, on: event.target.checked })} /><span className="truncate">{entry.name}</span></label>
                  <div className="w-20"><NumberBox label="%" value={Math.round((own?.dim ?? lighting?.gear?.[entry.id]?.dim ?? 1) * 100)} min={0} max={100} onSave={(dimPercent) => run('setup.setLight', { id: setup.id, lightId: entry.id, dimPercent })} /></div>
                </div>); })}
              <button type="button" className="app-button app-quiet" onClick={() => run('setup.delete', { id: setup.id })}>Delete setup</button>
            </>) : null}
          </Box>
        </div>
        <div className="flex min-w-0 flex-col gap-3">
          <LightingPlanMap host={host} shotId={shotId} selected={selected} onSelect={setSelected} onRemove={remove} onMove={(kind, id, x, z) => run(`${kind}.move`, { id, x, z })} />
          <p className="text-xs text-fg-muted">Drag a light or a meter. With the keyboard: Tab to it, then the arrow keys (Shift for 1 m), Delete to remove it.</p>
          <Box title="Light meters">
            <button type="button" className="app-button app-secondary self-start" onClick={addMeter}>Add light meter</button>
            {reading.meters.map((entry) => <p key={entry.id} className="flex flex-wrap items-center gap-2"><b>{entry.name}</b> {Math.round(entry.lux)} lux, {entry.stop}<button type="button" className="app-button app-quiet" onClick={() => remove('meter', entry.id)}>Remove</button></p>)}
            {meter ? <div className="w-40"><NumberBox label={`Height of ${meter.name} in m`} value={meter.y} min={0} max={50} step={0.1} onSave={(heightM) => run('meter.move', { id: meter.id, heightM })} /></div> : null}
            <p className="text-xs text-fg-muted">A meter looks at the camera of the shot.</p>
          </Box>
        </div>
        <div className="flex flex-col gap-3">
          <Box title="Reading on the face">
            {reading.faceLux !== null ? (<>
              <p><span className="inline-block text-2xl font-semibold first-letter:uppercase">{reading.ratio ?? 'No light'}</span> {reading.ratio?.includes(':') ? 'contrast' : ''}</p>
              <p>{reading.subject?.name}: {Math.round(reading.faceLux)} lux, {reading.stop}</p>
            </>) : <p className="text-fg-muted">No reading yet. Add a light and a person.</p>}
            <div className="grid grid-cols-2 gap-2">
              <NumberBox label="ISO" value={exposure.iso} min={25} max={102400} onSave={(iso) => run('light.setExposure', { iso })} />
              <NumberBox label="Shutter 1/… s" value={exposure.shutter} min={1} max={8000} onSave={(shutter) => run('light.setExposure', { shutter })} />
            </div>
            {reading.notes.map((note) => <p key={note} className="text-xs text-fg-muted">{note}</p>)}
          </Box>
          <Box title="Power">
            <p>{Math.round(reading.power.watts)} W of {Math.round(reading.power.limitWatts)} W <b className={powerText[1]}>{powerText[0]}</b></p>
            {reading.power.setup ? <p className="text-xs text-fg-muted">Highest in {reading.power.setup}.</p> : null}
            <p className="text-xs text-warn">{reading.power.note}</p>
            {reading.power.unknown.length ? <p className="text-xs text-warn">Not counted, no real lamp chosen: {reading.power.unknown.join(', ')}.</p> : null}
            <div className="grid grid-cols-2 gap-2">
              <NumberBox label="Volts" value={mains.volts} min={50} max={500} onSave={(volts) => run('light.setMains', { volts })} />
              <NumberBox label="Breaker in A" value={mains.amps} min={1} max={1000} onSave={(amps) => run('light.setMains', { amps })} />
            </div>
          </Box>
          <Box title="Words for AI shots"><p className="text-xs">{reading.words || 'The words appear when a light reaches a person.'}</p></Box>
          <Box title="Reference frame">{frameUrl ? <img src={frameUrl} alt="Simple picture of this shot with the light of the plan" className="w-full rounded-md" /> : <p className="text-xs text-fg-muted">Add a camera in Camera plan.</p>}</Box>
        </div>
      </div>
    </div>
  );
};

export default LightingPlanEditor;
