import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { pictureRoute } from '../clipping/clippingApp';
import { ActionBar, EmptyState } from '../components/calm/CalmParts';
import { PriceLine } from '../components/PriceLine';
import { useLivePage } from '../mcp/livePage';
import { notify } from '../services/appDialogs';
import { CARD_TOKENS } from '../utils/cardTokens';
import type { StudioToolProps } from '../workspaces/studioToolsRegistry';
import { cutPrice, fillModels, fillPrice, openFile, openMedia, sendLayers, splitProblem, splitStore, toCanvas, type Destination } from './splitApp';
import { composeLayers, type Box } from './splitCore';
import { MOST_PIECES } from './splitSession';

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));
const SENDS: Array<{ to: Destination; label: string }> = [{ to: 'PHOTO', label: 'Open in Photo' }, { to: 'DESIGN', label: 'Open in Design' }, { to: 'COMPOSITING', label: 'Open in Composite' }];
const SIDES: Array<{ key: keyof Box; label: string }> = [{ key: 'x', label: 'Left' }, { key: 'y', label: 'Top' }, { key: 'width', label: 'Width' }, { key: 'height', label: 'Height' }];
const checker = { backgroundImage: 'repeating-conic-gradient(var(--edit-control-bg) 0% 25%, transparent 0% 50%)', backgroundSize: '20px 20px' };

const LayerSplitWorkspace: React.FC<StudioToolProps> = ({ onOpenSettings, studio: access }) => {
  const studioContext = access?.context;
  const store = splitStore();
  const state = useSyncExternalStore(store.subscribe, store.getState, store.getState);
  const { actions } = store;
  const { picture, pieces, result, busy } = state;
  const [hidden, setHidden] = useState<string[]>([]);
  const [drawing, setDrawing] = useState<{ x: number; y: number } | null>(null);
  const [draft, setDraft] = useState<Box | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  /** Runs what a button does, and shows what went wrong. */
  const go = (work: () => unknown) => { void (async () => { try { await work(); } catch (error) { notify(messageOf(error), { tone: 'warning', key: 'layer-split' }); } })(); };

  useEffect(() => { setHidden([]); }, [result]);
  const shown = useMemo(() => {
    if (!picture) return null;
    if (!result) return picture;
    const layers = result.layers.filter((layer) => !hidden.includes(layer.id));
    if (!hidden.includes('background')) return composeLayers(result.background, layers);
    return null;
  }, [picture, result, hidden]);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !picture) return;
    canvas.width = picture.width; canvas.height = picture.height;
    const ctx = canvas.getContext('2d')!;
    if (shown) ctx.drawImage(toCanvas(shown), 0, 0);
    else for (const layer of [...result!.layers].reverse()) if (!hidden.includes(layer.id)) ctx.drawImage(toCanvas(layer.pixels), layer.box.x, layer.box.y);
  }, [shown, picture, result, hidden]);

  const looking = pictureRoute();
  const problem = splitProblem(state.fillModel);
  const pictures = (studioContext?.getState().mediaItems ?? []).filter((item) => item.type === 'image');
  const selected = pieces.find((piece) => piece.id === state.selectedId);
  const send = (to: Destination) => { if (!result) throw new Error('Split the picture first.'); if (!studioContext) throw new Error('Open a project first.'); return sendLayers(studioContext, state.name, result, to); };
  const pickFile = (files: FileList | File[] | null) => { const file = files?.[0]; if (file) go(() => openFile(file)); };

  const at = (event: React.PointerEvent) => {
    const area = event.currentTarget.getBoundingClientRect();
    return { x: Math.min(100, Math.max(0, ((event.clientX - area.left) / area.width) * 100)), y: Math.min(100, Math.max(0, ((event.clientY - area.top) / area.height) * 100)) };
  };
  const boxOf = (a: { x: number; y: number }, b: { x: number; y: number }): Box => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) });

  useLivePage('layersplit', {
    settings: { fillModel: { type: 'string', options: fillModels().map((model) => model.id), value: state.fillModel, set: (value: string) => actions.setFillModel(value) } },
    info: () => {
      const now = store.getState();
      return {
        pictures: pictures.map((item) => ({ id: item.id, name: item.name })), picture: now.picture ? { name: now.name, width: now.picture.width, height: now.picture.height, note: now.note } : null, parts: now.pieces, busy: now.busy, step: now.step,
        result: now.result ? { layers: ['Background', ...now.result.layers.map((layer) => layer.name)], notFound: now.result.missed, largestDifference: now.result.difference } : null, problem: splitProblem(now.fillModel),
      };
    },
    actions: {
      open_picture: async ({ mediaId }) => { const item = pictures.find((entry) => entry.id === mediaId); if (!item) throw new Error('Unknown mediaId. The pictures are in get_state, info.pictures.'); await openMedia(item); },
      find_parts: () => { void actions.find().catch((error) => notify(messageOf(error), { tone: 'warning', key: 'layer-split' })); return { started: true }; },
      add_part: ({ name, x, y, width, height }) => ({ id: actions.add(String(name ?? ''), { x: Number(x), y: Number(y), width: Number(width), height: Number(height) }) }),
      remove_part: ({ partId }) => { actions.remove(String(partId)); },
      split: () => { const reason = splitProblem(store.getState().fillModel); if (reason) throw new Error(reason); void actions.split().catch((error) => notify(messageOf(error), { tone: 'warning', key: 'layer-split' })); return { started: true }; },
      send_to: ({ page }) => send(({ photo: 'PHOTO', design: 'DESIGN', composite: 'COMPOSITING' } as const)[String(page) as 'photo'] ?? (() => { throw new Error('page is photo, design or composite.'); })()),
    },
  });

  return (
    <div className="app-page-scroll studio-workspace" style={CARD_TOKENS} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); pickFile([...event.dataTransfer.files]); }}>
      <ActionBar title="Split into Layers" hint="Cut a flat picture into subject, objects and background, each on its own layer.">
        {picture && <button type="button" className="app-button app-secondary text-xs" disabled={Boolean(busy)} onClick={() => fileRef.current?.click()}>Open another picture…</button>}
      </ActionBar>
      <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(event) => { pickFile(event.target.files); event.target.value = ''; }} />
      <div className="p-4" style={{ paddingBottom: 96 }}>
        {!picture ? (
          <div className="grid gap-4">
            <EmptyState title="Choose a picture" text="Drop a picture here, choose a file, or take one from the media bin."><button type="button" className="app-button app-primary" onClick={() => fileRef.current?.click()}>Choose a picture…</button></EmptyState>
            {pictures.length > 0 && (
              <section className="pk-card" aria-labelledby="split-bin"><h2 id="split-bin" className="text-sm font-semibold text-fg">From the media bin</h2>
                <ul className="grid gap-2" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))' }}>
                  {pictures.slice(-60).reverse().map((item) => <li key={item.id}><button type="button" className="w-full rounded border border-line bg-panel p-1 text-left text-xs text-fg" onClick={() => go(() => openMedia(item))}><img src={item.url} alt="" loading="lazy" className="w-full rounded object-cover" style={{ aspectRatio: '4 / 3' }} /><span className="mt-1 block truncate">{item.name}</span></button></li>)}
                </ul>
              </section>
            )}
          </div>
        ) : (
          <div className="grid items-start gap-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))' }}>
            <div className="grid gap-2">
              <div className="relative overflow-hidden rounded border border-line" style={{ ...checker, touchAction: 'none', cursor: result || busy ? 'default' : 'crosshair', maxWidth: `calc(70vh * ${picture.width / picture.height})` }}
                onPointerDown={(event) => { if (result || busy || !selected) return; event.currentTarget.setPointerCapture(event.pointerId); setDrawing(at(event)); }}
                onPointerMove={(event) => { if (drawing) setDraft(boxOf(drawing, at(event))); }}
                onPointerUp={(event) => { if (drawing && selected) { const box = boxOf(drawing, at(event)); if (box.width > 1 && box.height > 1) actions.edit(selected.id, { box }); } setDrawing(null); setDraft(null); }}
                onPointerCancel={() => { setDrawing(null); setDraft(null); }}>
                <canvas ref={canvasRef} className="block h-auto w-full" role="img" aria-label={`Preview of ${state.name}`} />
                {!result && pieces.map((piece) => {
                  const box = piece.id === selected?.id && draft ? draft : piece.box;
                  return <span key={piece.id} className={`pointer-events-none absolute border-2 text-[11px] ${piece.id === selected?.id ? 'border-accent' : 'border-line-strong'}`} style={{ left: `${box.x}%`, top: `${box.y}%`, width: `${box.width}%`, height: `${box.height}%` }}><span className="bg-panel px-1 text-fg">{piece.name}</span></span>;
                })}
              </div>
              <p className="text-xs text-fg-muted">{state.name}, {picture.width} × {picture.height}. {state.note}</p>
            </div>

            <div className="grid gap-4">
              <section className="pk-card" aria-labelledby="split-parts">
                <h2 id="split-parts" className="text-sm font-semibold text-fg">1. What to cut out</h2>
                <p className="text-xs text-fg-muted">Draw a box around the chosen part on the picture. The first in the list is in front.</p>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" className="app-button app-secondary text-xs" disabled={Boolean(busy) || pieces.length >= MOST_PIECES} onClick={() => go(() => actions.add())}>Add a part</button>
                  <button type="button" className="app-button app-secondary text-xs" disabled={Boolean(busy) || !looking.ready} onClick={() => go(actions.find)}>{busy === 'find' ? 'Looking…' : 'Find the parts for me'}</button>
                  <span className="text-xs text-fg-muted">{looking.label}. <PriceLine ask={looking.price} /></span>
                </div>
                {!looking.ready && <p className="text-xs text-fg-muted">{looking.reason}</p>}
                <ul className="grid gap-2">
                  {pieces.map((piece, index) => (
                    <li key={piece.id} className={`rounded border p-2 text-xs ${piece.id === selected?.id ? 'border-accent' : 'border-line'}`}>
                      <div className="flex flex-wrap items-center gap-2">
                        <input type="radio" name="split-part" checked={piece.id === selected?.id} onChange={() => actions.select(piece.id)} aria-label={`Choose ${piece.name}`} />
                        <input className="app-input min-w-0 flex-1" value={piece.name} maxLength={40} disabled={Boolean(busy)} aria-label="Name of the part" onFocus={() => actions.select(piece.id)} onChange={(event) => actions.edit(piece.id, { name: event.target.value })} />
                        <button type="button" className="app-button app-quiet text-xs" disabled={Boolean(busy) || index === 0} aria-label={`Move ${piece.name} to the front`} onClick={() => actions.move(piece.id, -1)}>Forward</button>
                        <button type="button" className="app-button app-quiet text-xs" disabled={Boolean(busy) || index === pieces.length - 1} aria-label={`Move ${piece.name} to the back`} onClick={() => actions.move(piece.id, 1)}>Back</button>
                        <button type="button" className="app-button app-quiet text-xs" disabled={Boolean(busy)} aria-label={`Remove ${piece.name}`} onClick={() => actions.remove(piece.id)}>Remove</button>
                      </div>
                      {piece.id === selected?.id && (
                        <div className="mt-2 grid grid-cols-4 gap-2">
                          {SIDES.map(({ key, label }) => <label key={key} className="grid gap-1 text-fg-muted">{label} %<input type="number" min={0} max={100} step={1} className="app-input" disabled={Boolean(busy)} value={Math.round(piece.box[key])} onChange={(event) => { const value = event.target.valueAsNumber; if (Number.isFinite(value)) actions.edit(piece.id, { box: { ...piece.box, [key]: value } }); }} /></label>)}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </section>

              <section className="pk-card" aria-labelledby="split-run">
                <h2 id="split-run" className="text-sm font-semibold text-fg">2. Split</h2>
                <label className="grid gap-1 text-xs font-semibold text-fg">Model that fills the gaps
                  <select className="app-select" value={state.fillModel} disabled={Boolean(busy)} onChange={(event) => actions.setFillModel(event.target.value)}>{fillModels().map((model) => <option key={model.id} value={model.id}>{model.label}</option>)}</select>
                </label>
                <p className="text-xs text-fg-muted">Cutting out {pieces.length} {pieces.length === 1 ? 'part' : 'parts'}: <PriceLine ask={cutPrice(pieces.length)} /></p>
                <p className="text-xs text-fg-muted">Filling the gaps once: <PriceLine ask={fillPrice(state.fillModel)} /></p>
                {problem && <p className="pk-alert pk-alert--warn">{problem} <button type="button" className="text-accent underline" onClick={onOpenSettings}>Open Settings</button></p>}
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="app-button app-primary" disabled={Boolean(busy) || Boolean(problem) || !pieces.length} onClick={() => go(actions.split)}>{busy === 'split' ? 'Splitting…' : 'Split the picture'}</button>
                  {result && <button type="button" className="app-button app-quiet text-xs" disabled={Boolean(busy)} onClick={() => go(async () => { actions.newFill(); await actions.split(); })}>Fill the gaps again (paid)</button>}
                </div>
                {state.step && <p className="pk-progress" role="status">{state.step}</p>}
              </section>

              {result && (
                <section className="pk-card" aria-labelledby="split-result">
                  <h2 id="split-result" className="text-sm font-semibold text-fg">3. The layers</h2>
                  <p className="text-xs text-fg-muted">Put back together they match your picture. The largest colour difference is {result.difference} of 255. Take a tick away to see what is behind a layer.</p>
                  {result.missed.length > 0 && <p className="pk-alert pk-alert--warn">Not found: {result.missed.join(', ')}. Draw a closer box and split again.</p>}
                  <ul className="grid gap-1 text-xs text-fg">
                    {[...result.layers.map((layer) => ({ id: layer.id, name: layer.name })), { id: 'background', name: 'Background' }].map((layer) => (
                      <li key={layer.id}><label className="flex items-center gap-2"><input type="checkbox" checked={!hidden.includes(layer.id)} onChange={(event) => setHidden((ids) => (event.target.checked ? ids.filter((id) => id !== layer.id) : [...ids, layer.id]))} />{layer.name}</label></li>
                    ))}
                  </ul>
                  <div className="flex flex-wrap gap-2">{SENDS.map(({ to, label }) => <button key={to} type="button" className="app-button app-secondary text-xs" disabled={!studioContext} onClick={() => go(() => send(to))}>{label}</button>)}</div>
                </section>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default LayerSplitWorkspace;
