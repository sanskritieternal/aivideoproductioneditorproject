/**
 * Plan from a brief, recipes, and sending several results to shots, for the Nodes page. A plan or a recipe is first shown with its cost and
 * its keys, then placed on the canvas, and even then nothing runs: the graph is set to "Review before run".
 */
import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ShotPrompt } from '../../types';
import { PriceLine } from '../../components/PriceLine';
import { useDialogFocus } from '../../hooks/useDialogFocus';
import { GEMINI_MODEL } from '../../data/modelLifecycle.ts';
import { graphCost, makeRecipe, openRecipe, RECIPE_LIMITS, recipeProblems, serviceName, type RecipeEdge, type RecipeInput, type RecipeNode } from '../../data/nodeRecipe.ts';
import { askStructuredJson } from '../../services/geminiService';
import { getGoogleModelProvider } from '../../services/googleModelProvider';
import { getProvidersWithSavedKey } from '../../services/modelProviderRegistry';
import { planGraph } from '../../services/nodePlanner.ts';
import { assertAgentSignedIn, describePipelineTextSelection, getPipelineTextAvailability, getResolvedPipelineTextSelection } from '../../services/pipelineTextService';
import type { PriceAsk } from '../../services/priceLine';
import { checkSpend, recordSpend } from '../../services/spendGuard.ts';
import { downloadTextFile } from '../../utils/fcpxmlExport';
import { shotOptionLabel, temporaryUrlsForSend, type NodeResult } from '../../utils/nodeShotLink';
import { applySends, previewSends, type ShotSend } from '../../utils/nodeShotSend.ts';

type AnyNode = { id: string; type?: string; position: { x: number; y: number }; data: { label?: string; value?: string; selected?: string; params?: Record<string, unknown> } };
type AnyEdge = { source: string; target: string; sourceHandle?: string | null; targetHandle?: string | null };
type Draft = { from: 'plan' | 'recipe'; name: string; description?: string; picture?: string; nodes: RecipeNode[]; edges: RecipeEdge[]; notes: string[]; needs: string[]; inputs?: RecipeInput[] };

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** The text model that makes a plan is the one chosen in Settings; only an API is paid per request. */
const planPrice = (): PriceAsk => {
  const { providerId, modelId } = getResolvedPipelineTextSelection().selection;
  if (providerId === 'local-server') return { free: 'Free: your own local model writes the plan.' };
  if (providerId !== 'gemini-api') return { free: 'No price per request: it uses the limits of your signed-in account.' };
  return { provider: getGoogleModelProvider() === 'replicate' ? 'replicate' : 'gemini', kind: 'analysis', model: modelId || GEMINI_MODEL.textPro, units: 1 };
};

const MAX_PICTURE_FILE = 20 * 1024 * 1024;
/** A small copy of a picture file for the recipe, so the file stays small. */
const smallPicture = async (file: File): Promise<string> => {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > MAX_PICTURE_FILE) throw new Error('Choose a PNG, JPEG or WebP picture of at most 20 MB.');
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 480 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.82);
};

const Dialog: React.FC<{ title: string; onClose: () => void; children: React.ReactNode; actions: React.ReactNode }> = ({ title, onClose, children, actions }) => {
  const ref = useRef<HTMLDivElement>(null);
  useDialogFocus(ref, true, onClose);
  return createPortal(
    <div className="app-confirm__backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div ref={ref} className="app-confirm" role="dialog" aria-modal="true" aria-label={title} style={{ width: 'min(680px, 94vw)' }}>
        <h2 className="app-confirm__title">{title}</h2>
        {children}
        <div className="app-confirm__actions">{actions}</div>
      </div>
    </div>,
    document.body,
  );
};

const Thumb: React.FC<{ url: string | null; video: boolean; label: string }> = ({ url, video, label }) => (
  <div className="w-32 shrink-0">
    <div className="grid h-20 w-32 place-items-center overflow-hidden rounded border border-line bg-inset text-[10px] text-fg-subtle">
      {!url ? 'Nothing yet' : video ? <video src={url} muted playsInline preload="metadata" aria-label={label} className="h-full w-full object-contain" /> : <img src={url} alt={label} className="h-full w-full object-contain" />}
    </div>
    <div className="mt-0.5 text-[10px] text-fg-muted">{label}</div>
  </div>
);

export const useNodeDrafts = ({ nodes, edges, shots, shotsRef, resultOf, onUpdateShots, lastingUrl, place, setStatus, busy }: {
  nodes: AnyNode[];
  edges: AnyEdge[];
  shots: ShotPrompt[];
  shotsRef: React.MutableRefObject<ShotPrompt[]>;
  resultOf: (node: AnyNode) => NodeResult | null;
  onUpdateShots?: (update: (previous: ShotPrompt[]) => ShotPrompt[]) => void;
  lastingUrl: (url: string) => Promise<string>;
  /** Puts steps on the canvas next to what is there, and makes the graph wait for a review. */
  place: (nodes: RecipeNode[], edges: RecipeEdge[]) => string[];
  setStatus: (text: string) => void;
  busy: boolean;
}) => {
  const [open, setOpen] = useState<'plan' | 'save' | 'send' | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [brief, setBrief] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [picture, setPicture] = useState<string | undefined>();
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [targets, setTargets] = useState<Record<string, string>>({});
  const fileRef = useRef<HTMLInputElement>(null);
  const draftRef = useRef<Draft | null>(null);
  const workingRef = useRef(false);
  const keepDraft = (next: Draft | null) => { draftRef.current = next; setDraft(next); };
  const close = () => { setOpen(null); keepDraft(null); setError(''); };
  const guard = (work: () => unknown) => { setError(''); void (async () => { try { await work(); } catch (caught) { setError(messageOf(caught)); } })(); };
  const only = async <T,>(work: () => Promise<T>): Promise<T> => {
    if (workingRef.current) throw new Error('This is still working. Wait for it to finish.');
    workingRef.current = true;
    setWorking(true);
    try { return await work(); } finally { workingRef.current = false; setWorking(false); }
  };

  const plan = (wanted: string) => only(async () => {
    const { selection } = getResolvedPipelineTextSelection();
    const available = getPipelineTextAvailability(selection);
    if (!available.available) throw new Error(available.reason);
    await assertAgentSignedIn(selection.providerId);
    const ask = planPrice();
    const provider = 'provider' in ask ? ask.provider : undefined;
    if (provider) { const allowed = checkSpend({ provider }); if (allowed.ok === false) throw new Error(allowed.reason); }
    const made = await planGraph(wanted, async (prompt, schema) => {
      if (provider) recordSpend({ provider });
      return askStructuredJson(prompt, schema);
    }, getProvidersWithSavedKey());
    const next: Draft = { from: 'plan', name: made.name, nodes: made.nodes, edges: made.edges, notes: made.notes, needs: made.needs };
    keepDraft(next);
    // A paid answer is shown even when the dialog was closed while it was made.
    setOpen('plan');
    return next;
  });
  const readRecipe = (text: string): Draft => {
    const opened = openRecipe(text);
    if (opened.ok === false) throw new Error(opened.error);
    const next: Draft = { from: 'recipe', ...opened.recipe, notes: opened.notes };
    keepDraft(next);
    return next;
  };
  const placeDraft = (): string[] => {
    const now = draftRef.current;
    if (!now) throw new Error('There is no plan or recipe to place. Make or open one first.');
    const ids = place(now.nodes, now.edges);
    close();
    setStatus(`${now.name}: ${ids.length} steps placed. Nothing has run. Change what you like, then select Review graph.`);
    return ids;
  };
  const summary = (d: Draft) => {
    const saved = getProvidersWithSavedKey();
    const have = new Set([...saved].map(serviceName));
    return { name: d.name, description: d.description, steps: d.nodes.map((n) => ({ id: n.id, type: n.type, ...n.data })), connections: d.edges, notes: d.notes, problems: recipeProblems(d.nodes, d.edges), inputs: d.inputs, keys: d.needs.map((key) => ({ name: key, saved: have.has(key) })), cost: graphCost(d.nodes) };
  };

  const rowsFor = (ids: string[] | null, to: Record<string, string>) => previewSends(ids ? nodes.filter((node) => ids.includes(node.id)) : nodes, shotsRef.current, resultOf, to);
  const send = (rows: ShotSend[]) => only(async () => {
    if (!onUpdateShots) throw new Error('The storyboard cannot be changed here.');
    if (!rows.length) throw new Error('Choose at least one result.');
    const first = applySends(shotsRef.current, rows);
    if (first.ok === false) throw new Error(first.error);
    const lasting: Record<string, string> = {};
    const temporary = new Set(rows.flatMap((row) => { const shot = shotsRef.current.find((s) => s.shotId === row.shotId); return shot ? temporaryUrlsForSend(shot, row.result) : []; }));
    for (const url of temporary) {
      try { lasting[url] = await lastingUrl(url); } catch {
        if (rows.some((row) => row.result.url === url)) throw new Error('A result is no longer available. Run its node again. Nothing was sent.');
      }
    }
    // The storyboard may have changed while the copies were made.
    const outcome = applySends(shotsRef.current, rows, lasting);
    if (outcome.ok === false) throw new Error(`${outcome.error} Nothing was sent.`);
    onUpdateShots((previous) => { const applied = applySends(previous, rows, lasting); return applied.ok ? applied.shots : previous; });
    setStatus(`${rows.length} result${rows.length === 1 ? '' : 's'} sent to the storyboard. Earlier versions are kept.`);
    return rows.length;
  });
  const openSend = (nodeId?: string) => {
    const rows = rowsFor(nodeId ? [nodeId] : null, {});
    setTargets({});
    setPicked(nodeId ? [nodeId] : rows.filter((row) => !row.problem).map((row) => row.nodeId));
    setError('');
    setOpen('send');
  };

  const actions: Record<string, (args: Record<string, unknown>) => unknown> = {
    plan_from_brief: async (args) => { const made = await plan(String(args.brief ?? '')); return summary(made); },
    open_recipe: (args) => { const made = readRecipe(String(args.recipe ?? '')); setOpen('plan'); return summary(made); },
    place_draft: () => ({ nodeIds: placeDraft(), ran: false }),
    make_recipe: (args) => {
      const made = makeRecipe({ name: String(args.name ?? ''), description: typeof args.description === 'string' ? args.description : '', nodes, edges });
      return { recipe: JSON.stringify(made.recipe), notes: made.notes };
    },
    preview_shot_sends: (args) => ({ changes: rowsFor(Array.isArray(args.nodeIds) ? args.nodeIds.map(String) : null, (args.targets ?? {}) as Record<string, string>) }),
    send_to_shots: async (args) => {
      const ids = Array.isArray(args.nodeIds) ? args.nodeIds.map(String) : [];
      const rows = rowsFor(ids, (args.targets ?? {}) as Record<string, string>);
      const without = ids.filter((id) => !rows.some((row) => row.nodeId === id));
      if (without.length) throw new Error(`No result to send from ${without.join(', ')}. Nothing was sent.`);
      return { sent: await send(rows), changes: rows };
    },
  };

  const shown = draft ? summary(draft) : null;
  const text = open === 'plan' && !draft ? getResolvedPipelineTextSelection().selection : null;
  const textReady = text ? getPipelineTextAvailability(text) : null;
  const allRows = open === 'send' ? rowsFor(null, targets) : [];
  const chosen = open === 'send' ? rowsFor(picked, targets) : [];
  const chosenById = new Map(chosen.map((row) => [row.nodeId, row]));
  const alert = error ? <p role="alert" className="text-xs text-danger">{error}</p> : null;
  const cancel = <button type="button" className="app-button app-secondary" onClick={close}>{draft ? 'Do not place it' : 'Close'}</button>;

  const toolbar = (
    <>
      <button type="button" className="app-button app-secondary justify-center text-xs" onClick={() => { close(); setOpen('plan'); }} title="Describe what you want and get a draft graph">Plan from a brief</button>
      <button type="button" className="app-button app-secondary justify-center text-xs" disabled={!nodes.length} onClick={() => { close(); setOpen('save'); }} title="Save this graph as a file for other people. It holds no keys.">Save recipe</button>
      <button type="button" className="app-button app-secondary justify-center text-xs" onClick={() => fileRef.current?.click()} title="Look at a recipe file before it is placed">Open recipe</button>
      <input ref={fileRef} type="file" accept="application/json,.json" aria-label="Recipe file" className="hidden" onChange={(event) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;
        close();
        setOpen('plan');
        guard(async () => {
          if (file.size > RECIPE_LIMITS.fileChars * 2) throw new Error('The file is too large for a recipe (at most 2 MB).');
          readRecipe(await file.text());
        });
      }} />
      <button type="button" className="app-button app-secondary justify-center text-xs" onClick={() => openSend()} title="See which shots change, then send several results at once">Send results to shots</button>
    </>
  );

  const dialogs = open === 'plan' ? (
    <Dialog title={!shown ? 'Plan from a brief' : draft?.from === 'recipe' ? `Recipe: ${shown.name}` : `Draft: ${shown.name}`} onClose={close} actions={shown
      ? <>{cancel}<button type="button" className="app-button app-primary" onClick={() => guard(placeDraft)}>Place on the canvas</button></>
      : <>{cancel}<button type="button" className="app-button app-primary" disabled={working || !textReady?.available || brief.trim().length < 10} onClick={() => guard(() => plan(brief))}>{working ? 'Planning' : 'Make a draft'}</button></>}>
      {!shown ? (
        <>
          <label className="grid gap-1 text-xs text-fg-muted">What do you want to make?
            <textarea className="app-input text-sm" rows={6} maxLength={4000} value={brief} onChange={(event) => setBrief(event.target.value)} placeholder="A 9:16 clip of my product on a wet street at night, from one product photo" />
          </label>
          <p className="text-xs text-fg-muted">Your brief is read by {text ? describePipelineTextSelection(text) : 'your text model'}. You see the draft and its cost before it is placed. Nothing in it runs.</p>
          {textReady && !textReady.available && <p className="text-xs text-warn">{textReady.reason}</p>}
          <PriceLine ask={planPrice()} />
        </>
      ) : (
        <>
          <div className="flex gap-3">
            {draft?.picture && <img src={draft.picture} alt="Picture of the recipe" className="h-24 w-32 shrink-0 rounded border border-line object-contain" />}
            <div className="grid content-start gap-1 text-xs">
              {shown.description && <p className="text-fg-muted">{shown.description}</p>}
              <p className="font-semibold text-fg" data-testid="draft-cost">{shown.cost.text}</p>
              <p className="text-fg-muted">{shown.keys.length ? <>Keys it needs: {shown.keys.map((key, i) => <span key={key.name}>{i > 0 && ', '}<span className="text-fg">{key.name}</span>{key.saved ? ' (saved)' : ' (not found: check Settings)'}</span>)}</> : 'It needs no keys.'}</p>
              {shown.inputs && shown.inputs.length > 0 && <p className="text-fg-muted">You add: {shown.inputs.map((input) => `${input.label} (${input.needs})`).join(', ')}</p>}
            </div>
          </div>
          <ol className="max-h-56 list-decimal overflow-auto rounded border border-line py-2 pl-8 pr-3 text-xs text-fg">
            {shown.steps.map((step) => <li key={step.id} className="py-0.5">{step.label} <span className="text-fg-subtle">{step.type}{step.selected ? `, ${step.selected}` : ''}</span>{step.value && <span className="block text-[11px] text-fg-muted">{step.value.slice(0, 160)}</span>}</li>)}
          </ol>
          {[...shown.notes, ...shown.problems].length > 0 && <ul className="max-h-28 list-disc overflow-auto pl-5 text-xs text-warn">{[...shown.notes, ...shown.problems].map((note) => <li key={note}>{note}</li>)}</ul>}
          <p className="text-xs text-fg-muted">It is placed below the graph you have. Nothing runs until you review the graph and select Approve &amp; run.</p>
        </>
      )}
      {alert}
    </Dialog>
  ) : open === 'save' ? (
    <Dialog title="Save recipe" onClose={close} actions={<>{cancel}<button type="button" className="app-button app-primary" disabled={!name.trim()} onClick={() => guard(() => {
      const made = makeRecipe({ name, description, picture, nodes, edges });
      downloadTextFile(`${name.trim().replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 60) || 'recipe'}.recipe.json`, JSON.stringify(made.recipe, null, 1), 'application/json');
      close();
      setStatus(`Recipe saved with ${made.recipe.nodes.length} steps.${made.notes.length ? ` ${made.notes.join(' ')}` : ''}`);
    })}>Save file</button></>}>
      <label className="grid gap-1 text-xs text-fg-muted">Name<input className="app-input text-sm" maxLength={RECIPE_LIMITS.name} value={name} onChange={(event) => setName(event.target.value)} /></label>
      <label className="grid gap-1 text-xs text-fg-muted">What it does (optional)<textarea className="app-input text-sm" rows={3} maxLength={RECIPE_LIMITS.description} value={description} onChange={(event) => setDescription(event.target.value)} /></label>
      <label className="grid gap-1 text-xs text-fg-muted">Picture (optional)<input type="file" accept="image/png,image/jpeg,image/webp" className="text-xs" onChange={(event) => { const file = event.target.files?.[0]; if (file) guard(async () => setPicture(await smallPicture(file))); }} /></label>
      {picture && <div className="flex items-center gap-2"><img src={picture} alt="Picture for the recipe" className="h-20 w-28 rounded border border-line object-contain" /><button type="button" className="app-button app-quiet text-xs" onClick={() => setPicture(undefined)}>Remove picture</button></div>}
      <p className="text-xs text-fg-muted">The file holds the steps, their prompts and settings, and the names of the keys they need. It never holds a key, your pictures and videos, links to shots, LoRA addresses or LUT files. Read your prompts before you give it away.</p>
      {alert}
    </Dialog>
  ) : open === 'send' ? (
    <Dialog title="Send results to shots" onClose={close} actions={<>{cancel}<button type="button" className="app-button app-primary" disabled={working || busy || !onUpdateShots || !chosen.length || chosen.some((row) => row.problem)} onClick={() => guard(async () => { await send(chosen); close(); })}>{working ? 'Sending' : `Send ${chosen.length}`}</button></>}>
      {allRows.length === 0 ? <p className="text-sm text-fg-muted">No node has a picture or video yet. Run the graph first.</p> : (
        <>
          <p className="text-xs text-fg-muted">This is what changes. A result is added as a new version and selected; earlier versions stay.</p>
          <ul className="grid max-h-[50vh] gap-2 overflow-auto">
            {allRows.map((plain) => {
              const isPicked = picked.includes(plain.nodeId);
              const row = chosenById.get(plain.nodeId) ?? plain;
              const video = row.result.type === 'video';
              return (
                <li key={row.nodeId} className="flex flex-wrap items-start gap-3 rounded border border-line p-2 text-xs">
                  <input type="checkbox" className="mt-1" aria-label={`Send ${row.label}`} checked={isPicked} onChange={(event) => setPicked((now) => (event.target.checked ? [...now, row.nodeId] : now.filter((id) => id !== row.nodeId)))} />
                  <Thumb url={row.before} video={video} label="Now in the shot" />
                  <Thumb url={row.result.url} video={video} label="After" />
                  <div className="grid min-w-[180px] flex-1 gap-1">
                    <span className="font-semibold text-fg">{row.label}</span>
                    <select className="app-input py-1 text-xs" aria-label={`Shot for ${row.label}`} value={shots.some((shot) => shot.shotId === row.shotId) ? row.shotId ?? '' : ''} onChange={(event) => { const shotId = event.target.value; setTargets((now) => ({ ...now, [row.nodeId]: shotId })); if (shotId && !isPicked) setPicked((now) => [...now, row.nodeId]); }}>
                      <option value="">Choose a shot</option>
                      {shots.filter((shot) => shot.shotId).map((shot) => <option key={shot.shotId} value={shot.shotId}>{shotOptionLabel(shot)}</option>)}
                    </select>
                    {row.problem ? <span className="text-warn">{row.problem}</span> : <span className="text-fg-muted">{row.added ? `Adds ${video ? 'video' : 'picture'} version ${row.versionAfter}; ${row.versionsBefore} stay${row.versionsBefore === 1 ? 's' : ''}.` : `Already version ${row.versionAfter}; it is selected.`}</span>}
                    {isPicked && row.note && <span className="text-fg-muted">{row.note}</span>}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {alert}
    </Dialog>
  ) : null;

  return { toolbar, dialogs, actions, openSend };
};
