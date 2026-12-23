import { formatDayTime } from '../utils/formatDay';
import React, { useEffect, useState, useSyncExternalStore } from 'react';
import VideoSourceBox, { openVideoPath } from '../analysisTools/VideoSourceBox';
import { filePathOf } from '../utils/fileUrl';
import { copyToClipboard } from '../analysisTools/pictureIo';
import { withByteOrderMark } from '../analysisTools/csv';
import CaptionStylePicker from '../captionStyles/CaptionStylePicker';
import { PriceLine } from '../components/PriceLine';
import { useLivePage } from '../mcp/livePage';
import { confirmAction, notify } from '../services/appDialogs';
import type { MediaItem } from '../types';
import { downloadTextFile } from '../utils/fcpxmlExport';
import type { StudioToolProps } from '../workspaces/studioToolsRegistry';
import ClipInspector from './ClipInspector';
import { clipsToCsv, clipsToText } from './clipDraft';
import { CLIP_MAX_SECONDS, CLIP_MIN_SECONDS, CLIP_SHAPES, MAX_CLIP_COUNT, clipClock, localFileUrl, type ClipSettings, type ClipShape, type VideoClip } from './clipTypes';
import { clippingStore, hasClippingBridge, hearingRoute, textRoute } from './clippingApp';
import { askKey } from './clippingStore';
import { cropAt, cropSize, needsCropCheck, objectPosition } from './cropPath';
import { planWindows } from './moments';
import { planParts } from './transcriptParts';

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));
const plural = (count: number, one: string) => `${count} ${one}${count === 1 ? '' : 's'}`;
/** The transcript is not there before the first run; people say about this much in one window. */
const WINDOW_STEP_SECONDS = 780;

const ClippingWorkspace: React.FC<StudioToolProps> = ({ onOpenSettings, onAddToTimeline, onAddGeneratedMedia }) => {
  const store = clippingStore();
  const state = useSyncExternalStore(store.subscribe, store.getState, store.getState);
  const { actions } = store;
  const [query, setQuery] = useState(state.query);
  const [showRejected, setShowRejected] = useState(false);
  const { source, settings, clips, busy } = state;
  const desktop = hasClippingBridge();

  useEffect(() => { void actions.start(); }, []);

  /** Runs what a button does, and shows what went wrong. */
  const go = (work: () => unknown) => { void (async () => { try { await work(); } catch (error) { notify(messageOf(error), { tone: 'warning', key: 'clipping' }); } })(); };

  const derived = store.derive();
  const plan = planParts(source?.duration ?? 0);
  const missing = plan.filter((part) => !state.parts[part.index]);
  const hearing = hearingRoute(missing.reduce((sum, part) => sum + part.seconds, 0) / 60);
  const text = textRoute();
  const windows = derived.complete ? planWindows(derived.sentences).length : Math.max(1, Math.ceil((source?.duration ?? 0) / WINDOW_STEP_SECONDS));
  const answered = state.proposalsFor === askKey(settings) && !state.proposals.every(Boolean) ? state.proposals.filter(Boolean).length : 0;
  const approved = clips.filter((clip) => clip.status === 'approved');
  const shown = clips.filter((clip) => showRejected || clip.status !== 'rejected');
  const rejected = clips.filter((clip) => clip.status === 'rejected').length;
  const selected = clips.find((clip) => clip.id === state.selectedId) ?? shown[0];
  const axis = store.cropAxis();
  const size = cropSize(source?.width ?? 0, source?.height ?? 0, settings.shape);
  const shape = CLIP_SHAPES[settings.shape];
  const list = approved.length ? approved : clips.filter((clip) => clip.status !== 'rejected');

  const find = (timesOnly: boolean) => { actions.setSettings({ timesOnly }); return actions.find(); };
  const exportApproved = async () => {
    const made = await actions.exportClips(approved.map((clip) => clip.id));
    if (made.length && !store.getState().error) notify(`${plural(made.length, 'clip')} saved in ${store.getState().folder}.`, { tone: 'success' });
    return made;
  };
  const sendToTimeline = async (clip: VideoClip): Promise<MediaItem> => {
    const [made] = await actions.exportClips([clip.id]);
    if (!made?.exported) throw new Error(store.getState().error || 'The clip was not sent: it has no file yet.');
    const item: MediaItem = { id: `clipping-${clip.id}-${Date.now().toString(36)}`, name: made.title || 'Clip', type: 'video', url: localFileUrl(made.exported.path), source: 'generated', generatedBy: 'AI Clipping', duration: made.exported.seconds };
    if (onAddToTimeline) onAddToTimeline(item); else onAddGeneratedMedia(item);
    notify(`"${item.name}" is on the timeline.`, { tone: 'success' });
    return item;
  };
  const openPath = async (path: string) => {
    const known = store.getState().saved.find((entry) => entry.path === path);
    await actions.openSource(await openVideoPath(path, path.split(/[\\/]/).pop() || path, known?.size ?? 0));
  };

  const needClip = (args: Record<string, unknown>): VideoClip => {
    const clip = store.getState().clips.find((entry) => entry.id === args.clipId);
    if (!clip) throw new Error('Unknown clipId. The ids are in get_state, info.clips.');
    return clip;
  };
  /** Long work starts and the tool answers at once; the agent reads get_state until info.busy is null. */
  const begin = (work: () => Promise<unknown>) => {
    if (store.getState().busy) throw new Error('Something is still running here. Read get_state until info.busy is null, or call stop.');
    if (!store.getState().source) throw new Error('Open a video first (open_video).');
    go(work);
    return { started: true, next: 'Read get_state until info.busy is null; info.error or info.notice says how it ended.' };
  };
  const setting = (key: keyof ClipSettings, type: 'string' | 'number' | 'boolean', more: Record<string, unknown> = {}) => ({ value: settings[key], set: (value: never) => actions.setSettings({ [key]: value }), type, ...more });
  useLivePage('clipping', {
    settings: {
      wish: setting('wish', 'string'), shape: setting('shape', 'string', { options: Object.keys(CLIP_SHAPES) }), count: setting('count', 'number', { min: 1, max: MAX_CLIP_COUNT }),
      minSeconds: setting('minSeconds', 'number', { min: CLIP_MIN_SECONDS, max: CLIP_MAX_SECONDS }), maxSeconds: setting('maxSeconds', 'number', { min: CLIP_MIN_SECONDS, max: CLIP_MAX_SECONDS }),
      timesOnly: setting('timesOnly', 'boolean'), captionStyleId: setting('captionStyleId', 'string'),
    },
    info: () => {
      const now = store.getState();
      const { partsDone, partsTotal } = store.derive();
      return {
        video: now.source && { path: now.source.path, seconds: now.source.duration, width: now.source.width, height: now.source.height }, busy: now.busy, step: now.step, progress: Math.round(now.progress * 100) / 100, error: now.error, notice: now.notice,
        transcript: { partsDone, partsTotal, service: hearing.label, free: hearing.free }, textModel: { label: text.label, free: text.free, ready: text.ready, reason: text.reason }, folder: now.folder, languages: now.languages,
        clips: now.clips.map((clip) => ({ id: clip.id, start: clip.start, end: clip.end, score: clip.score, title: clip.title, reason: clip.reason, status: clip.status, captions: clip.captions, crop: clip.crop, needsCropCheck: !now.settings.timesOnly && needsCropCheck(clip, now.cuts ?? [], store.cropAxis()), shots: actions.shots(clip.id).map(({ start, end }) => ({ start, end })), file: clip.exported && actions.isExported(clip) ? clip.exported.path : null })),
        found: now.found, saved: now.saved.map(({ id, name, path, clips: count }) => ({ id, name, path, clips: count })),
      };
    },
    actions: {
      open_video: async (args) => { if (typeof args.videoPath !== 'string' || !args.videoPath) throw new Error('videoPath is needed: a video file on this computer.'); await openPath(filePathOf(args.videoPath)); return { opened: true }; },
      find_moments: () => begin(() => actions.find()),
      search: (args) => ({ found: actions.search(String(args.query ?? '')) }),
      ask: (args) => begin(() => actions.ask(String(args.query ?? ''))),
      add_found: (args) => { const place = store.getState().found?.[Number(args.index)]; if (!place) throw new Error('No found place has that index. Search first.'); return { clipId: actions.addFound(place).id }; },
      set_clip: (args) => {
        const { id } = needClip(args);
        if (args.status !== undefined) { if (!['new', 'approved', 'rejected'].includes(String(args.status))) throw new Error('status must be new, approved or rejected.'); actions.setStatus(id, args.status as VideoClip['status']); }
        if (typeof args.title === 'string') actions.setTitle(id, args.title);
        if (typeof args.captions === 'boolean') actions.setCaptions(id, args.captions);
        return { clip: needClip(args) };
      },
      trim_clip: (args) => {
        const { id } = needClip(args);
        if (!['start', 'end'].includes(String(args.edge)) || !['word', 'sentence'].includes(String(args.by))) throw new Error('edge must be start or end, and by must be word or sentence.');
        const problem = actions.trim(id, { edge: args.edge as 'start' | 'end', by: args.by as 'word' | 'sentence', direction: Number(args.direction) < 0 ? -1 : 1 });
        if (problem) throw new Error(problem);
        return { clip: needClip(args) };
      },
      set_crop: (args) => {
        const clip = needClip(args);
        const x = Number(args.x ?? 0.5);
        const y = Number(args.y ?? 0.5);
        const time = Number(args.time ?? clip.start);
        if (![x, y].every((value) => value >= 0 && value <= 1) || !(time >= clip.start && time < clip.end)) throw new Error('x and y go from 0 to 1, and time must lie inside the clip.');
        actions.setCrop(clip.id, time, { x, y }, args.point === true ? 'point' : 'shot');
        return { crop: needClip(args).crop };
      },
      suggest_crop: (args) => { const ids = args.clipId ? [needClip(args).id] : approved.map((clip) => clip.id); if (!ids.length) throw new Error('Give a clipId, or approve clips first.'); return begin(() => actions.suggestCrop(ids)); },
      export_approved: () => { if (!approved.length) throw new Error('Approve a clip first (set_clip with status approved).'); return begin(exportApproved); },
      send_to_timeline: (args) => { const clip = needClip(args); return begin(() => sendToTimeline(clip)); },
      stop: () => { actions.stop(); return { stopping: true }; },
    },
  });

  const cost = source && (
    <div className="flex flex-col gap-1 text-xs text-fg-muted" data-testid="clipping-cost">
      <span>1. Words: {missing.length ? `${plural(missing.length, 'request')} to ${hearing.label}, ${Math.max(1, Math.round(missing.reduce((sum, part) => sum + part.seconds, 0) / 60))} min of sound.` : 'done, not paid for again.'} {missing.length > 0 && <PriceLine ask={hearing.price} />}</span>
      <span>2. Moments: about {plural(Math.max(1, windows - answered), 'request')} to {text.label}. <PriceLine ask={text.price} /></span>
      {!text.ready && <span className="text-warn">{text.reason} <button type="button" className="text-accent underline" onClick={onOpenSettings}>Open Settings</button></span>}
    </div>
  );

  return (
    <div className="app-page-scroll" data-testid="clipping-page">
      <div className="app-page">
        <header className="app-page__head">
          <div className="min-w-0">
            <h2>AI Clipping</h2>
            <p className="app-page__note break-all">{source ? [source.name, clipClock(source.duration), state.languages.join(' and ')].filter(Boolean).join(', ') : 'Turn a long video into short clips. No word is cut off.'}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {source && clips.length > 0 && !settings.timesOnly && <button type="button" className="app-button app-primary" disabled={Boolean(busy) || !approved.length} onClick={() => go(exportApproved)} data-testid="clipping-export">Export {approved.length === 1 ? '1 approved clip' : `${approved.length} approved clips`}</button>}
            {source && clips.length > 0 && settings.timesOnly && <button type="button" className="app-button app-primary" disabled={Boolean(busy)} onClick={() => go(actions.addPictures)}>Add crop and export (free)</button>}
            {source && <button type="button" className="app-button app-quiet" disabled={Boolean(busy)} onClick={() => go(actions.close)}>Another video</button>}
          </div>
        </header>

        {!desktop && <p className="text-xs text-warn" role="status">AI Clipping reads and writes video files, so it works in the desktop app only.</p>}
        {state.saveProblem && <p className="text-xs text-warn" role="alert">{state.saveProblem}</p>}

        {!source && (
          <>
            <VideoSourceBox source={null} onChange={(next) => { if (next) go(() => actions.openSource(next)); }} disabled={!desktop} testId="clipping-source" hint="A talk, a podcast or a lesson with clear speech, up to about an hour. Use only videos you made or have the right to use." />
            {state.saved.length > 0 && (
              <section className="ck-group" aria-label="Saved work">
                <div className="ck-group__head"><h3 className="ck-group__title">Saved work</h3><span className="ck-group__count">{state.saved.length}</span></div>
                {state.saved.map((entry) => (
                  <div key={entry.id} className="ck-tool">
                    <div className="ck-tool__text"><span className="ck-tool__name break-all">{entry.name}</span><span className="ck-tool__why">{clipClock(entry.duration)}, {plural(entry.clips, 'clip')}, {formatDayTime(entry.savedAt)}</span></div>
                    <button type="button" className="app-button app-secondary" onClick={() => go(() => actions.openSaved(entry.id))} aria-label={`Open ${entry.name}`}>Open</button>
                    <button type="button" className="app-button app-quiet" aria-label={`Delete the saved work on ${entry.name}`} onClick={() => go(async () => { if (await confirmAction(`Delete the saved words and clips of "${entry.name}"? The video and the exported files stay.`, { confirmLabel: 'Delete', danger: true })) await actions.removeSaved(entry.id); })}>Delete</button>
                  </div>
                ))}
              </section>
            )}
          </>
        )}

        {source && (
          <section className="ck-group flex flex-col gap-3" aria-label="What to look for">
            <label className="flex flex-col gap-1 text-xs text-fg-muted">What should the clips be about? (optional)
              <input className="app-input w-full text-sm" value={settings.wish} placeholder="For example: moments about failure and money" disabled={Boolean(busy)} onChange={(event) => actions.setSettings({ wish: event.target.value })} data-testid="clipping-wish" />
            </label>
            <div className="flex flex-wrap items-end gap-3 text-xs text-fg-muted">
              <label className="flex flex-col gap-1">Shape
                <select className="app-select" value={settings.shape} disabled={busy === 'exporting'} onChange={(event) => actions.setSettings({ shape: event.target.value as ClipShape })} data-testid="clipping-shape">
                  {Object.entries(CLIP_SHAPES).map(([id, entry]) => <option key={id} value={id}>{entry.label}</option>)}
                </select>
              </label>
              {([['count', 'Clips', 1, MAX_CLIP_COUNT], ['minSeconds', 'Shortest (s)', CLIP_MIN_SECONDS, CLIP_MAX_SECONDS], ['maxSeconds', 'Longest (s)', CLIP_MIN_SECONDS, CLIP_MAX_SECONDS]] as const).map(([key, label, low, high]) => (
                <label key={key} className="flex flex-col gap-1">{label}
                  {/* Taken when the field is left: while a number is typed, "4" of "45" is not a length yet. */}
                  <input key={settings[key]} type="number" className="app-input w-20" min={low} max={high} defaultValue={settings[key]} disabled={Boolean(busy)} onBlur={(event) => actions.setSettings({ [key]: Number(event.target.value) || settings[key] })} />
                </label>
              ))}
              <div className="ml-auto flex flex-wrap gap-2">
                {busy ? <button type="button" className="app-button app-danger" disabled={state.stopping} onClick={actions.stop} data-testid="clipping-stop">{state.stopping ? 'Stopping…' : 'Stop'}</button> : (
                  <>
                    <button type="button" className="app-button app-secondary" disabled={!desktop || !text.ready} onClick={() => go(() => find(true))} title="Finds the moments only: no search for cuts, no crop and no files." data-testid="clipping-times">Times only</button>
                    <button type="button" className={`app-button ${clips.length ? 'app-secondary' : 'app-primary'}`} disabled={!desktop || !text.ready} onClick={() => go(() => find(false))} data-testid="clipping-find">{clips.length ? 'Find other moments' : missing.length < plan.length ? 'Go on' : 'Find moments'}</button>
                  </>
                )}
              </div>
            </div>
            {busy ? (
              <div className="flex flex-col gap-1" role="status" data-testid="clipping-progress">
                <div className="h-1.5 overflow-hidden rounded-full bg-inset" role="progressbar" aria-label={state.step || 'Working'} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(state.progress * 100)}><div className="h-full rounded-full bg-accent transition-all" style={{ width: `${Math.max(2, state.progress * 100)}%` }} /></div>
                <span className="text-xs text-fg-muted">{state.stopping ? 'Stopping. The request that is running is finished first, so its answer is kept.' : state.step}</span>
              </div>
            ) : cost}
            {state.error && <p className="text-xs text-danger" role="alert" data-testid="clipping-error">{state.error}</p>}
            {state.notice && <p className="text-xs text-fg-muted" role="status" data-testid="clipping-notice">{state.notice}</p>}
          </section>
        )}

        {source && derived.words.length > 0 && (
          <section className="ck-group flex flex-col gap-2" aria-label="Find a moment">
            <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => { event.preventDefault(); if (query.trim()) go(() => actions.search(query)); }}>
              <label className="flex min-w-0 flex-1 basis-60 flex-col gap-1 text-xs text-fg-muted">Find the moment where…
                <input className="app-input w-full text-sm" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="they talk about the first job" data-testid="clipping-query" />
              </label>
              <button type="submit" className="app-button app-secondary" disabled={!query.trim()}>Find the words (free)</button>
              <button type="button" className="app-button app-quiet" disabled={Boolean(busy) || !query.trim() || !text.ready} onClick={() => go(() => actions.ask(query))}>Ask the text model</button>
            </form>
            <span className="text-[11px] text-fg-muted">The text model also finds a moment told in other words: {plural(planWindows(derived.sentences, 1800).length, 'request')} to {text.label}. <PriceLine ask={text.price} /></span>
            {state.found && (
              <ul className="flex flex-col gap-1" data-testid="clipping-found">
                {state.found.length === 0 && <li className="text-xs text-fg-muted">Nothing found. Try other words, or ask the text model.</li>}
                {state.found.map((place) => (
                  <li key={`${place.first}-${place.last}`} className="flex items-center gap-2 text-xs">
                    <span className="shrink-0 text-fg-muted">{clipClock(place.start)}</span><span className="min-w-0 flex-1 truncate" dir="auto" title={place.text}>{place.text}</span>
                    <button type="button" className="app-button app-secondary !px-2 !py-1 text-[11px]" onClick={() => go(() => actions.addFound(place))} aria-label={`Make a clip from ${clipClock(place.start)}`}>Make a clip</button>
                  </li>
                ))}
                {state.found.length > 0 && <li><button type="button" className="text-xs text-accent underline" onClick={actions.clearFound}>Close the results</button></li>}
              </ul>
            )}
          </section>
        )}

        {source && clips.length > 0 && (
          <div className="ck-split">
            <div className="ck-split__main flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <h3 className="m-0 text-sm font-semibold">{plural(shown.length, 'moment')}, best first</h3>
                {rejected > 0 && <label className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={showRejected} onChange={(event) => setShowRejected(event.target.checked)} />Show {rejected} rejected</label>}
                <div className="ml-auto flex gap-2">
                  <button type="button" className="app-button app-quiet !px-2 !py-1 text-[11px]" onClick={() => go(async () => { notify(await copyToClipboard(clipsToText(list)) ? `Times of ${plural(list.length, 'clip')} copied.` : 'The times could not be copied.'); })}>Copy the times</button>
                  <button type="button" className="app-button app-quiet !px-2 !py-1 text-[11px]" onClick={() => downloadTextFile(`${source.name.replace(/\.[^.]+$/, '')}-clips.csv`, withByteOrderMark(clipsToCsv(list)), 'text/csv;charset=utf-8')}>Save as CSV</button>
                </div>
              </div>
              <ul className={settings.timesOnly ? 'flex flex-col gap-2' : 'grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-3'} data-testid="clipping-grid">
                {shown.map((clip) => {
                  const check = !settings.timesOnly && needsCropCheck(clip, state.cuts ?? [], axis);
                  const picture = state.pictures[clip.id];
                  const at = cropAt(clip.crop, actions.shots(clip.id), Math.min(clip.end - 0.1, clip.start + 1));
                  return (
                    <li key={clip.id}>
                      <button type="button" onClick={() => actions.select(clip.id)} aria-pressed={clip.id === selected?.id} data-testid="clipping-card"
                        className={`flex h-full w-full flex-col gap-1 rounded-lg border p-2 text-left ${clip.id === selected?.id ? 'border-accent' : 'border-line'} ${clip.status === 'rejected' ? 'opacity-60' : ''}`}>
                        {!settings.timesOnly && (
                          <span className="block w-full overflow-hidden rounded bg-inset" style={{ aspectRatio: `${shape.width} / ${shape.height}` }}>
                            {picture && <img src={picture} alt="" className="h-full w-full object-cover" style={{ objectPosition: objectPosition(at, size) }} />}
                          </span>
                        )}
                        <span className="text-xs"><strong className="text-sm">{clip.score}</strong> <span className="text-fg-muted">Hook score</span></span>
                        <span className="line-clamp-2 text-xs font-semibold" dir="auto">{clip.title}</span>
                        <span className="text-[11px] text-fg-muted">{clipClock(clip.start)}, {Math.round(clip.end - clip.start)} s</span>
                        <span className={`text-[11px] ${clip.status === 'approved' ? 'text-success' : check ? 'text-warn' : 'text-fg-muted'}`}>
                          {clip.status === 'rejected' ? 'Rejected' : [clip.status === 'approved' && 'Approved', check && 'Check the crop', actions.isExported(clip) && 'Saved'].filter(Boolean).join(', ') || 'New'}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {!settings.timesOnly && (
                <details className="ck-group">
                  <summary className="cursor-pointer text-sm font-semibold">Caption style</summary>
                  <div className="mt-2"><CaptionStylePicker value={settings.captionStyleId} onChange={(id) => { if (id) actions.setSettings({ captionStyleId: id, captionOverrides: {} }); }} overrides={settings.captionOverrides} onOverridesChange={(captionOverrides) => actions.setSettings({ captionOverrides })} sample={derived.words.slice(selected?.first ?? 0, (selected?.first ?? 0) + 4).map((word) => word.text).join(' ')} bundledFonts noneTitle="No change" noneHint="Turn captions off for one clip with its Captions button." /></div>
                </details>
              )}
              {!settings.timesOnly && <p className="app-page__note">Files are saved {state.folder ? <>in <span className="break-all">{state.folder}</span>.</> : 'in a folder you choose at the first export.'} <button type="button" className="text-accent underline" disabled={Boolean(busy)} onClick={() => go(actions.chooseFolder)}>{state.folder ? 'Change' : 'Choose now'}</button> Exporting is free: it runs on this computer.</p>}
            </div>
            {selected && <ClipInspector clip={selected} onSendToTimeline={(clip) => go(() => sendToTimeline(clip))} onOpenSettings={onOpenSettings} onSuggest={() => go(() => actions.suggestCrop([selected.id]))} />}
          </div>
        )}
      </div>
    </div>
  );
};

export default ClippingWorkspace;
