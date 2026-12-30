import { formatAspectRatio } from './imageGen/imageGenModelUtils';
import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { visibleRowWindow } from '../services/rowWindow';
import type { MediaItem } from '../types';
import type { StudioToolContext } from '../mcp/toolModules';
import { confirmAction, notify } from '../services/appDialogs';
import {
  MAX_CONCURRENCY, MAX_RETRIES, addBulkPrompts, getBulkQueue, parsePromptImport, patchBulkRow, renumberRows, requeueRows, setBulkQueue,
  subscribeBulkQueue, summarizeRows, type BulkKind, type BulkRow, type BulkSettings,
} from '../services/bulkQueue';
import { getBulkRoute, normalizeImportedRoutes, routesFor } from '../services/bulkQueueRoutes';
import { listedBatchCost } from '../services/batchEstimate';
import {
  getBulkRunProgress, getBulkRunState, getBulkRunVersion, holdBulkRow, isBulkRowHeld, releaseBulkRow, stopBulkRow, pauseBulkQueue, resumeBulkQueue, runBulkQueue, stopBulkQueue, cancelRunningBulkRows, subscribeBulkRun,
} from '../services/bulkQueueRunner';
import { getSpendSettings, setSpendSettings } from '../services/spendGuard';
import './generatorsCalm.css';
import { ActionBar, CreditsMark } from '../components/calm/CalmParts';
import { PlayIcon, PauseIcon, UploadIcon, TrashIcon, VideoIcon, ImageIcon, FolderIcon } from '../components/icons';

type Props = {
  onAddGeneratedMedia: (item: MediaItem) => void;
  studioContext?: StudioToolContext;
  onOpenMedia: () => void;
  onOpenSettings: () => void;
};

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

const statusChip: Record<BulkRow['status'], string> = {
  queued: 'bg-fg/5 text-fg-muted', running: 'bg-accent/15 text-accent', done: 'bg-success/15 text-success', error: 'bg-danger/15 text-danger',
};

const ResultPreview: React.FC<{ row: BulkRow; media?: MediaItem }> = ({ row, media }) => {
  const url = row.resultUrl || media?.url;
  if (row.status !== 'done') return <span className="text-[11px] text-fg-subtle">—</span>;
  if (!url) return <span className="text-[11px] text-fg-subtle" title="The result is in Media">In Media</span>;
  return (row.mediaType || media?.type) === 'image'
    ? <img src={url} alt={`Result of row ${row.number}`} className="h-12 w-20 rounded object-cover" />
    : <video src={url} muted preload="metadata" className="h-12 w-20 rounded bg-black object-cover" onMouseEnter={(event) => { void event.currentTarget.play().catch(() => undefined); }} onMouseLeave={(event) => event.currentTarget.pause()} />;
};

const BulkQueueWorkspace: React.FC<Props> = ({ onAddGeneratedMedia, studioContext, onOpenMedia, onOpenSettings }) => {
  const queue = useSyncExternalStore(subscribeBulkQueue, getBulkQueue);
  const runState = useSyncExternalStore(subscribeBulkRun, getBulkRunState);
  const progress = useSyncExternalStore(subscribeBulkRun, getBulkRunProgress);
  // Per-row Hold and Stop read the runner's own state; this re-renders the rows when it changes.
  useSyncExternalStore(subscribeBulkRun, getBulkRunVersion);
  const { rows, settings } = queue;
  const [spendLimits, setSpendLimits] = useState(() => getSpendSettings());
  const [paste, setPaste] = useState('');
  // Thousands of rows: only the rows near the visible part of the table exist (spacer rows keep the scroll height). Small queues render everything.
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [view, setView] = useState({ top: 0, height: 600 });
  const rowWindow = visibleRowWindow(rows.length, view.top, view.height);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return undefined;
    const update = () => setView({ top: el.scrollTop, height: el.clientHeight || 600 });
    update();
    el.addEventListener('scroll', update, { passive: true });
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(update) : null;
    observer?.observe(el);
    return () => { el.removeEventListener('scroll', update); observer?.disconnect(); };
  });
  const fileRef = useRef<HTMLInputElement>(null);
  const counts = summarizeRows(rows);
  const running = runState !== 'idle';
  const mediaById = useMemo(() => new Map((studioContext?.getState().mediaItems || []).map((item) => [item.id, item])), [studioContext, rows]);

  const update = (patch: Partial<BulkSettings>) => setBulkQueue((previous) => ({ ...previous, settings: { ...previous.settings, ...patch } }));
  const defaultRoute = settings.kind === 'video' ? settings.videoRoute : settings.imageRoute;
  const route = getBulkRoute(defaultRoute);
  const pastePreview = useMemo(() => { try { return parsePromptImport(paste); } catch { return []; } }, [paste]);

  const addPrompts = (text: string, fileName = '') => {
    let prompts;
    try { prompts = normalizeImportedRoutes(parsePromptImport(text, 'auto', fileName), settings.kind); }
    catch (error) { notify(errorText(error), { tone: 'warning' }); return 0; }
    if (!prompts.length) { notify('No prompts found. Put one prompt per line, or import a CSV with a "prompt" column or a ScriptFlow export.', { tone: 'info' }); return 0; }
    const added = addBulkPrompts(prompts);
    notify(`${plural(added.length, 'prompt')} added to the queue${added.length < prompts.length ? ` (the queue holds at most 1000)` : ''}.`, { tone: 'success' });
    return added.length;
  };

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 5_000_000) { notify('That file is larger than 5 MB.', { tone: 'warning' }); return; }
    addPrompts(await file.text(), file.name);
  };

  const run = async (ids?: string[]) => {
    const current = getBulkQueue().rows;
    const todo = current.filter((row) => row.status === 'queued' && (!ids || ids.includes(row.id)));
    if (!todo.length) { notify(current.some((row) => row.status === 'error') ? 'Nothing is queued. Use "Retry failed" to queue the failed rows again.' : 'Add some prompts first.', { tone: 'info' }); return; }
    const byRoute = new Map<string, number>();
    todo.forEach((row) => byRoute.set(row.route, (byRoute.get(row.route) || 0) + 1));
    const problems = [...byRoute.keys()].map((id) => {
      const entry = getBulkRoute(id);
      return entry ? entry.unavailableReason() : `Unknown model "${id}" — choose a model for those rows.`;
    }).filter((reason): reason is string => Boolean(reason));
    if (problems.length) {
      notify(problems[0], { tone: 'warning' });
      if (problems[0].includes('Settings')) onOpenSettings();
      return;
    }
    const lines = [...byRoute.entries()].map(([id, n]) => {
      const entry = getBulkRoute(id)!;
      return `${n} ${entry.kind === 'video' ? `video${n === 1 ? '' : 's'}` : `image${n === 1 ? '' : 's'}`} with ${entry.label}`;
    });
    const cost = listedBatchCost(todo.map((row) => ({ label: getBulkRoute(row.route)?.label || '', kind: row.kind, seconds: row.seconds })));
    const costText = cost.priced > 0 ? ` Rough cost: about $${cost.total} from the app's price list${cost.unpriced ? ` (${plural(cost.unpriced, 'row')} not priced)` : ''}; your provider's bill decides.` : '';
    const ok = await confirmAction(
      `${lines.join(', ')} — ${settings.concurrency} at a time. Each row is a separate request and can use account credits.${costText}${settings.placeOnTimeline ? ' Results go to Media and onto the Timeline in row order.' : ' Results go to Media.'}`,
      { title: `Run ${plural(todo.length, 'row')}?`, confirmLabel: `Run ${todo.length}` },
    );
    if (!ok) return;
    try {
      const result = await runBulkQueue({ addMedia: onAddGeneratedMedia, timeline: settings.placeOnTimeline ? studioContext : undefined }, { ids });
      const parts = [`${result.done} done`];
      if (result.failed) parts.push(`${result.failed} failed (${result.firstError})`);
      if (result.placed) parts.push(`${result.placed} placed on the Timeline`);
      // Stopped by a spending limit is not a success, and the reason says which limit (audit F-0142).
      const limited = result.stopped && !result.failed && Boolean(result.firstError);
      if (result.stopped) parts.push(limited ? `stopped. ${result.firstError}` : 'stopped');
      notify(`Bulk queue: ${parts.join(', ')}${limited ? '' : '.'}`, { tone: result.failed || limited ? 'warning' : 'success' });
    } catch (error) { notify(errorText(error), { tone: 'warning' }); }
  };

  const openInMedia = async (row: BulkRow) => {
    if (!row.mediaId) return;
    try {
      const { invokeLiveCommand } = await import('../mcp/liveCommands');
      await invokeLiveCommand('media.select', { ids: [row.mediaId], mode: 'replace' }, { openWorkspace: onOpenMedia, workspace: 'IMPORT' });
    } catch { /* the page opened; selection is a nicety */ }
    onOpenMedia();
  };

  const setRows = (next: (previous: BulkRow[]) => BulkRow[]) => setBulkQueue((previous) => ({ ...previous, rows: next(previous.rows) }));
  const removeRows = async (filter: (row: BulkRow) => boolean, label: string) => {
    const n = rows.filter((row) => filter(row) && row.status !== 'running').length;
    if (!n) return;
    if (!(await confirmAction(`Remove ${plural(n, 'row')} (${label}) from the queue? Results already in Media stay there.`, { title: 'Remove rows?', confirmLabel: 'Remove', danger: true }))) return;
    setRows((previous) => previous.filter((row) => !filter(row) || row.status === 'running'));
  };
  const applyDefaults = () => setRows((previous) => previous.map((row) => (row.status === 'queued' || row.status === 'error'
    ? { ...row, kind: settings.kind, route: defaultRoute, aspectRatio: settings.aspectRatio, seconds: settings.seconds }
    : row)));

  const labelClass = 'text-[11px] font-semibold uppercase tracking-wide text-fg-muted';
  const kindRoutes = (kind: BulkKind) => routesFor(kind);

  return (
    <div className="studio-workspace bulk-queue-workspace w-full h-full bg-surface text-fg flex flex-col overflow-hidden" data-testid="bulk-queue-workspace">
      <div className="gn-bar-wrap px-3 pt-3">
      <ActionBar title="Bulk queue" hint="Many prompts → many videos or images, a few at a time. The queue is kept when you close the app.">
        <span className="text-[11px] text-fg-subtle" aria-label="Queue summary">
          {counts.total} rows · {counts.queued} queued · {counts.running} running · {counts.done} done · {counts.error} failed
        </span>
        <div className="flex flex-wrap items-center gap-1">
          {runState === 'idle' && <button type="button" className="app-button app-primary text-xs" disabled={!counts.queued} onClick={() => void run()}><PlayIcon className="h-3.5 w-3.5" /> Run {counts.queued || ''} queued <CreditsMark /></button>}
          {runState === 'running' && <button type="button" className="app-button app-secondary text-xs" onClick={pauseBulkQueue}><PauseIcon className="h-3.5 w-3.5" /> Pause</button>}
          {runState === 'paused' && <button type="button" className="app-button app-primary text-xs" onClick={resumeBulkQueue}><PlayIcon className="h-3.5 w-3.5" /> Resume</button>}
          {(runState === 'running' || runState === 'paused') && <button type="button" className="app-button app-secondary text-xs text-danger" onClick={stopBulkQueue} title="No new row starts; rows already running finish">Stop</button>}
          {(runState === 'running' || runState === 'paused' || runState === 'stopping') && <button type="button" className="app-button app-secondary text-xs text-danger" onClick={() => { void confirmAction('Stop waiting for the rows that are running now? The provider may still finish them and charge for them, and their results will not come into the project.', { confirmLabel: 'Cancel running rows', danger: true }).then((yes) => { if (yes) cancelRunningBulkRows(); }); }} title="Stops waiting for running rows at once; the provider may still bill them">Cancel running</button>}
          {runState === 'stopping' && <span className="text-xs text-fg-muted">Stopping after the running rows…</span>}
        </div>
      </ActionBar>
      </div>
      {running && (
        <div className="border-b border-fg/10 bg-accent/5 px-4 py-1.5 text-xs text-accent" role="status">
          {runState === 'paused' ? 'Paused — rows already running finish; press Resume to continue.' : progress || 'Running…'}
        </div>
      )}

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-auto p-3 lg:grid-cols-[minmax(260px,320px)_1fr] lg:overflow-hidden">
        <section className="flex flex-col gap-3 overflow-auto rounded-xl border border-fg/10 bg-panel p-3" aria-label="Add prompts">
          <div className="flex items-center justify-between">
            <span className={labelClass}>Add prompts</span>
            <button type="button" className="app-button app-secondary text-xs" onClick={() => fileRef.current?.click()}><UploadIcon className="h-3.5 w-3.5" /> Import file</button>
            <input ref={fileRef} type="file" accept=".txt,.csv,.json,text/plain,text/csv,application/json" hidden onChange={(event) => { void importFile(event.target.files?.[0]); event.target.value = ''; }} />
          </div>
          <textarea
            className="app-input min-h-[160px] resize-y font-mono text-xs leading-relaxed"
            placeholder={'One prompt per line.\n\nOr paste a CSV with a "prompt" column (optional aspect_ratio, duration, type, model), or a ScriptFlow export (.txt, numbered .txt, .json, .csv).'}
            value={paste}
            onChange={(event) => setPaste(event.target.value)}
            aria-label="Prompts to add"
          />
          <button type="button" className="app-button app-primary justify-center" disabled={!pastePreview.length} onClick={() => { if (addPrompts(paste)) setPaste(''); }}>
            Add {pastePreview.length ? plural(pastePreview.length, 'prompt') : 'prompts'}
          </button>

          <span className={labelClass}>New rows get</span>
          <div className="grid grid-cols-2 gap-1" role="radiogroup" aria-label="Kind">
            {(['video', 'image'] as BulkKind[]).map((kind) => (
              <button key={kind} type="button" role="radio" aria-checked={settings.kind === kind}
                className={`app-button justify-center text-xs ${settings.kind === kind ? 'app-primary' : 'app-secondary'}`}
                onClick={() => update({ kind })}>
                {kind === 'video' ? <VideoIcon className="h-3.5 w-3.5" /> : <ImageIcon className="h-3.5 w-3.5" />} {kind === 'video' ? 'Video' : 'Image'}
              </button>
            ))}
          </div>
          <label className="flex flex-col gap-1 text-xs text-fg-muted">Model
            <select className="app-select" value={defaultRoute} aria-label="Default model"
              onChange={(event) => update(settings.kind === 'video' ? { videoRoute: event.target.value } : { imageRoute: event.target.value })}>
              {kindRoutes(settings.kind).map((entry) => <option key={entry.id} value={entry.id}>{entry.label}{entry.unavailableReason() ? ' (not set up)' : ''}</option>)}
            </select>
          </label>
          {route?.unavailableReason() && (
            <div className="rounded-md bg-warning/10 p-2 text-[11px] text-warn">
              {route.unavailableReason()} <button type="button" className="underline" onClick={onOpenSettings}>Open Settings</button>
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-xs text-fg-muted">Aspect
              <select className="app-select" value={settings.aspectRatio} aria-label="Default aspect ratio" onChange={(event) => update({ aspectRatio: event.target.value })}>
                {(route?.aspectRatios() || ['16:9', '9:16', '1:1']).map((aspect) => <option key={aspect} value={aspect}>{formatAspectRatio(aspect)}</option>)}
                {route && !route.aspectRatios().includes(settings.aspectRatio) && <option value={settings.aspectRatio}>{settings.aspectRatio}</option>}
              </select>
            </label>
            {settings.kind === 'video' && (
              <label className="flex flex-col gap-1 text-xs text-fg-muted">Length (s)
                <select className="app-select" value={settings.seconds} aria-label="Default clip length" onChange={(event) => update({ seconds: Number(event.target.value) })}>
                  {[...new Set([...(route?.durations() || [4, 6, 8]), settings.seconds])].sort((a, b) => a - b).map((seconds) => <option key={seconds} value={seconds}>{seconds}</option>)}
                </select>
              </label>
            )}
          </div>
          <button type="button" className="app-button app-secondary justify-center text-xs" disabled={!rows.some((row) => row.status === 'queued' || row.status === 'error')} onClick={applyDefaults}
            title="Give every queued and failed row this kind, model, aspect and length">Apply to queued rows</button>

          <details className="ck-setup__drawer" data-testid="bulk-run-settings">
          <summary>Run settings<small>{settings.concurrency} at a time · {settings.retries ?? 0} retries</small></summary>
          <div className="ck-setup__body">
          <span className={labelClass}>Run</span>
          <label className="flex items-center justify-between gap-2 text-xs text-fg-muted">At a time
            <input type="number" min={1} max={MAX_CONCURRENCY} className="app-input w-16 text-xs" value={settings.concurrency} aria-label="Rows at a time"
              onChange={(event) => update({ concurrency: Math.max(1, Math.min(MAX_CONCURRENCY, Math.round(Number(event.target.value) || 1))) })} />
          </label>
          <label className="flex items-center justify-between gap-2 text-xs text-fg-muted" title="Extra tries for a row that failed because the server was busy, slow or limiting requests. A refused key, a spent quota or a refused prompt is never retried. Every try can be billed. 0 = none.">Retries per row
            <input type="number" min={0} max={MAX_RETRIES} className="app-input w-16 text-xs" value={settings.retries ?? 0} aria-label="Extra tries for a row that failed in a way that may pass"
              onChange={(event) => update({ retries: Math.max(0, Math.min(MAX_RETRIES, Math.round(Number(event.target.value) || 0))) })} />
          </label>
          <label className="flex items-center gap-2 text-xs text-fg-muted">
            <input type="checkbox" checked={settings.placeOnTimeline} onChange={(event) => update({ placeOnTimeline: event.target.checked })} />
            Place results on the Timeline in row order
          </label>
          <span className={labelClass}>Spending limit</span>
          <label className="flex items-center justify-between gap-2 text-xs text-fg-muted" title="The run stops before sending more rows than this. 0 = no limit.">Rows per run
            <input type="number" min={0} className="app-input w-16 text-xs" value={spendLimits.maxItemsPerRun} aria-label="Most rows sent in one run (0 = no limit)"
              onChange={(event) => setSpendLimits(setSpendSettings({ maxItemsPerRun: Number(event.target.value) || 0 }))} />
          </label>
          <label className="flex items-center justify-between gap-2 text-xs text-fg-muted" title="Everything the batches, this queue and agents start since the editor opened. 0 = no limit.">Items per session
            <input type="number" min={0} className="app-input w-16 text-xs" value={spendLimits.maxItemsPerSession} aria-label="Most paid items in one session (0 = no limit)"
              onChange={(event) => setSpendLimits(setSpendSettings({ maxItemsPerSession: Number(event.target.value) || 0 }))} />
          </label>
          </div>
          </details>
          <p className="text-[11px] text-fg-subtle">Files are named 001_first-words-of-the-prompt. A row that was running when the app closed is not run again by itself (the provider may have charged for it); use Retry. Limits are counted in items, since the editor does not know a provider's prices.</p>
        </section>

        <section className="flex min-h-[320px] flex-col gap-2 overflow-hidden rounded-xl border border-fg/10 bg-panel p-3 lg:min-h-0" aria-label="Queue">
          <div className="flex flex-wrap items-center gap-1">
            <span className={labelClass}>Queue ({rows.length})</span>
            <div className="ml-auto flex flex-wrap gap-1">
              <button type="button" className="app-button app-secondary text-xs" disabled={!counts.error} onClick={() => setRows((previous) => requeueRows(previous))}>Retry failed ({counts.error})</button>
              <button type="button" className="app-button app-secondary text-xs" disabled={running || !rows.length} onClick={() => setRows(renumberRows)} title="Number the rows 1…n in table order">Renumber</button>
              <button type="button" className="app-button app-secondary text-xs" disabled={!counts.done} onClick={() => void removeRows((row) => row.status === 'done', 'finished')}>Clear finished</button>
              <button type="button" className="app-button app-secondary text-xs text-danger" disabled={!rows.length} onClick={() => void removeRows(() => true, 'all')}><TrashIcon className="h-3 w-3" /> Clear all</button>
            </div>
          </div>
          {rows.length === 0 ? (
            <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-fg/15 p-6 text-center text-xs text-fg-muted">
              The queue is empty. Paste prompts on the left, import a file, or use “Send to Bulk queue” on the ScriptFlow page.
            </div>
          ) : (
            <div className="min-h-0 flex-1 overflow-auto" ref={scrollRef}>
              <table className="w-full min-w-[860px] border-collapse text-xs" aria-label="Bulk queue rows">
                <thead className="sticky top-0 bg-panel text-left text-[11px] text-fg-muted">
                  <tr>
                    <th className="px-1 py-1">#</th><th className="px-1 py-1">Prompt</th><th className="px-1 py-1">Kind / model</th>
                    <th className="px-1 py-1">Aspect</th><th className="px-1 py-1">Length</th><th className="px-1 py-1">Status</th>
                    <th className="px-1 py-1">Result</th><th className="px-1 py-1"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {rowWindow.spaceAbove > 0 ? <tr aria-hidden="true" style={{ height: rowWindow.spaceAbove }}><td colSpan={8} /></tr> : null}
                  {rows.slice(rowWindow.start, rowWindow.end).map((row) => {
                    const rowRoute = getBulkRoute(row.route);
                    const locked = row.status === 'running';
                    return (
                      <tr key={row.id} className="border-t border-fg/5 align-top" data-testid="bulk-row">
                        <td className="px-1 py-1 font-mono text-fg-muted">{String(row.number).padStart(3, '0')}</td>
                        <td className="min-w-[220px] px-1 py-1">
                          <textarea className="app-input w-full resize-y text-xs" rows={2} value={row.prompt} disabled={locked} aria-label={`Prompt of row ${row.number}`}
                            onChange={(event) => patchBulkRow(row.id, { prompt: event.target.value })} />
                        </td>
                        <td className="px-1 py-1">
                          <select className="app-select mb-1 w-full min-w-[150px] text-[11px]" value={row.kind} disabled={locked} aria-label={`Kind of row ${row.number}`}
                            onChange={(event) => {
                              const kind = event.target.value as BulkKind;
                              patchBulkRow(row.id, { kind, route: kind === 'video' ? settings.videoRoute : settings.imageRoute });
                            }}>
                            <option value="video">Video</option><option value="image">Image</option>
                          </select>
                          <select className="app-select w-full min-w-[150px] text-[11px]" value={row.route} disabled={locked} aria-label={`Model of row ${row.number}`}
                            onChange={(event) => patchBulkRow(row.id, { route: event.target.value })}>
                            {!rowRoute && <option value={row.route}>Unknown: {row.route}</option>}
                            {kindRoutes(row.kind).map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
                          </select>
                        </td>
                        <td className="px-1 py-1">
                          <select className="app-select min-w-[76px] text-[11px]" value={row.aspectRatio} disabled={locked} aria-label={`Aspect of row ${row.number}`}
                            onChange={(event) => patchBulkRow(row.id, { aspectRatio: event.target.value })}>
                            {[...new Set([...(rowRoute?.aspectRatios() || []), row.aspectRatio])].map((aspect) => <option key={aspect} value={aspect}>{formatAspectRatio(aspect)}</option>)}
                          </select>
                        </td>
                        <td className="px-1 py-1">
                          {row.kind === 'video' ? (
                            <select className="app-select min-w-[76px] text-[11px]" value={row.seconds} disabled={locked} aria-label={`Length of row ${row.number}`}
                              onChange={(event) => patchBulkRow(row.id, { seconds: Number(event.target.value) })}>
                              {[...new Set([...(rowRoute?.durations() || []), row.seconds])].sort((a, b) => a - b).map((seconds) => <option key={seconds} value={seconds}>{seconds} s</option>)}
                            </select>
                          ) : <span className="text-fg-subtle">—</span>}
                        </td>
                        <td className="max-w-[200px] px-1 py-1">
                          <span className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${statusChip[row.status]}`}>{row.status === 'error' ? 'failed' : row.status}</span>
                          {row.attempts > 1 && <span className="ml-1 text-[10px] text-fg-subtle">try {row.attempts}</span>}
                          {row.error && <div className="mt-1 break-words text-[10px] text-danger" title={row.error}>{row.error.slice(0, 160)}</div>}
                          {row.fileName && <div className="mt-1 break-all text-[10px] text-fg-subtle">{row.fileName}</div>}
                        </td>
                        <td className="px-1 py-1"><ResultPreview row={row} media={row.mediaId ? mediaById.get(row.mediaId) : undefined} /></td>
                        <td className="px-1 py-1">
                          <div className="flex flex-col gap-1">
                            {(row.status === 'error' || row.status === 'done') && (
                              <button type="button" className="app-button app-secondary text-[11px]" disabled={running} title={row.status === 'done' ? 'Make it again (a new request)' : 'Try again'}
                                onClick={() => { setRows((previous) => requeueRows(previous, [row.id])); void run([row.id]); }}>Retry</button>
                            )}
                            {row.status === 'queued' && <button type="button" className="app-button app-secondary text-[11px]" disabled={running} onClick={() => void run([row.id])}>Run</button>}
                            {row.status === 'running' && runState !== 'idle' && (
                              <button type="button" className="app-button app-secondary text-[11px]" data-automation-id={`bulk-row-stop-${row.number}`} title="Stop this row now. The others keep going. A job already sent to the provider may still be charged." onClick={() => stopBulkRow(row.id)}>Stop</button>
                            )}
                            {row.status === 'queued' && runState !== 'idle' && !isBulkRowHeld(row.id) && (
                              <button type="button" className="app-button app-secondary text-[11px]" data-automation-id={`bulk-row-hold-${row.number}`} title="Skip this row in the run that is going until you release it." onClick={() => holdBulkRow(row.id)}>Hold</button>
                            )}
                            {row.status === 'queued' && runState !== 'idle' && isBulkRowHeld(row.id) && (
                              <button type="button" className="app-button app-primary text-[11px]" data-automation-id={`bulk-row-release-${row.number}`} title="Put this row back in the run." onClick={() => releaseBulkRow(row.id)}>Release</button>
                            )}
                            {row.mediaId && <button type="button" className="app-button app-secondary text-[11px]" onClick={() => void openInMedia(row)}><FolderIcon className="h-3 w-3" /> Media</button>}
                            <button type="button" className="app-button text-[11px] text-danger" disabled={locked} title="Remove row" aria-label={`Remove row ${row.number}`}
                              onClick={() => setRows((previous) => previous.filter((entry) => entry.id !== row.id))}>✕</button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {rowWindow.spaceBelow > 0 ? <tr aria-hidden="true" style={{ height: rowWindow.spaceBelow }}><td colSpan={8} /></tr> : null}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default BulkQueueWorkspace;
