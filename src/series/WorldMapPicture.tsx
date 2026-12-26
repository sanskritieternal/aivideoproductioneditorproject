/** The map picture of the series world with pins that point to place entries (plan 108, stage 1). */
import React, { useMemo, useRef, useState } from 'react';
import { notify } from '../services/appDialogs';
import type { StepProps } from './SeriesBuilder';
import { Panel } from './seriesUi';
import { addPin, mapScale, movePin, pinFromClick, removePin } from './worldbook';

/** Scales a picture file to at most 2,048 px on the long side and keeps it as a JPEG data address. */
const readMap = (file: File): Promise<string> => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.onload = () => {
    URL.revokeObjectURL(url);
    const size = mapScale(image.naturalWidth, image.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = size.width; canvas.height = size.height;
    const context = canvas.getContext('2d');
    if (!context) { reject(new Error('This window cannot read pictures.')); return; }
    context.drawImage(image, 0, 0, size.width, size.height);
    resolve(canvas.toDataURL('image/jpeg', 0.85));
  };
  image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That file is not a picture the app can read.')); };
  image.src = url;
});

export const WorldMapPicture: React.FC<Pick<StepProps, 'series' | 'change'>> = ({ series, change }) => {
  const world = series.worldbook;
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [entry, setEntry] = useState('');
  const [selected, setSelected] = useState('');
  const drag = useRef<{ id: string } | null>(null);
  const entries = useMemo(() => [
    ...world.mapRegions.map((item) => ({ key: `region:${item.id}`, kind: 'region' as const, id: item.id, name: item.name || 'Place' })),
    ...world.environments.map((item) => ({ key: `environment:${item.id}`, kind: 'environment' as const, id: item.id, name: item.name || 'Setting' })),
  ], [world.mapRegions, world.environments]);
  const nameOf = (kind: string, id: string) => entries.find((item) => item.kind === kind && item.id === id)?.name ?? '(removed)';
  const setWorld = (work: (current: typeof world) => typeof world) => { void change((entrySeries) => { const next = work(entrySeries.worldbook); return { ...entrySeries, worldbook: next }; }); };

  const pick = async (file: File | undefined) => {
    if (!file) return;
    try { const url = await readMap(file); setWorld((current) => ({ ...current, mapImageUrl: url })); } catch (error) { notify(error instanceof Error ? error.message : String(error), { tone: 'error' }); }
  };
  const place = (event: React.MouseEvent) => {
    if (!box.current || drag.current) return;
    const chosen = entries.find((item) => item.key === entry);
    if (!chosen) { notify('Choose which place the pin is for first.', { tone: 'warning' }); return; }
    const rect = box.current.getBoundingClientRect();
    const spot = pinFromClick(rect, event.clientX, event.clientY);
    setWorld((current) => addPin(current, { ...spot, entryKind: chosen.kind, entryId: chosen.id }));
  };
  const onMove = (event: React.PointerEvent) => {
    if (!drag.current || !box.current) return;
    const rect = box.current.getBoundingClientRect();
    const spot = pinFromClick(rect, event.clientX, event.clientY);
    const id = drag.current.id;
    setWorld((current) => movePin(current, id, spot.x, spot.y));
  };

  return (
    <Panel title="Map picture" end={<div className="flex flex-wrap gap-2">
      <button type="button" className="app-button app-secondary" onClick={() => input.current?.click()}>{world.mapImageUrl ? 'Replace the picture' : 'Choose a map picture'}</button>
      {world.mapImageUrl && <button type="button" className="app-button app-quiet text-danger" onClick={() => setWorld((current) => ({ ...current, mapImageUrl: undefined, mapPins: [] }))}>Remove picture and pins</button>}
      <input ref={input} type="file" accept="image/*" className="hidden" aria-label="Map picture file" onChange={(event) => { void pick(event.target.files?.[0]); event.target.value = ''; }} />
    </div>}>
      {!world.mapImageUrl && <p className="text-xs text-fg-muted">A map picture is optional. It is scaled to 2,048 px on the long side. A pin points to a place of the world book; moving a pin never changes the place.</p>}
      {world.mapImageUrl && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-xs text-fg-muted">Place for the next pin
              <select className="app-select ml-2 text-sm" value={entry} onChange={(event) => setEntry(event.target.value)}>
                <option value="">Choose a place</option>
                {entries.map((item) => <option key={item.key} value={item.key}>{item.name}{world.mapPins.some((pin) => pin.entryKind === item.kind && pin.entryId === item.id) ? ' (has a pin)' : ''}</option>)}
              </select>
            </label>
            <span className="text-xs text-fg-muted">Click the picture to place the pin. Drag a pin to move it.</span>
          </div>
          <div ref={box} className="relative cursor-crosshair overflow-hidden rounded-lg border border-line" onClick={place} onPointerMove={onMove} onPointerUp={() => { setTimeout(() => { drag.current = null; }, 0); }} onPointerLeave={() => { drag.current = null; }} role="img" aria-label="Map of the world with pins">
            <img src={world.mapImageUrl} alt="" className="block h-auto w-full select-none" draggable={false} />
            {world.mapPins.map((pin) => (
              <button key={pin.id} type="button" className={`absolute -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] ${selected === pin.id ? 'border-accent bg-accent text-white' : 'border-accent bg-panel text-fg'}`} style={{ left: `${pin.x}%`, top: `${pin.y}%` }} onClick={(event) => { event.stopPropagation(); setSelected(pin.id); }} onPointerDown={(event) => { event.stopPropagation(); drag.current = { id: pin.id }; setSelected(pin.id); }}>{nameOf(pin.entryKind, pin.entryId)}</button>
            ))}
          </div>
          {selected && world.mapPins.some((pin) => pin.id === selected) && (
            <p className="text-xs text-fg-muted">Pin of {nameOf(world.mapPins.find((pin) => pin.id === selected)!.entryKind, world.mapPins.find((pin) => pin.id === selected)!.entryId)}. <button type="button" className="app-button app-quiet text-danger" onClick={() => { setWorld((current) => removePin(current, selected)); setSelected(''); }}>Remove this pin</button></p>
          )}
        </>
      )}
      {series.worldbook.mapPins.length > 0 && <p className="text-xs text-fg-muted">{series.worldbook.mapPins.length} {series.worldbook.mapPins.length === 1 ? 'pin' : 'pins'}. A pin gives the place its spot on the map of a project that uses it.</p>}
    </Panel>
  );
};
