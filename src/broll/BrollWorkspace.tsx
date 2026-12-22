import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { copyToClipboard } from '../analysisTools/pictureIo';
import { hearingRoute, textRoute } from '../clipping/clippingApp';
import { clipClock } from '../clipping/clipTypes';
import { ActionBar, EmptyState } from '../components/calm/CalmParts';
import { PriceLine } from '../components/PriceLine';
import { useLivePage } from '../mcp/livePage';
import { notify } from '../services/appDialogs';
import type { StoryBible } from '../types';
import { CARD_TOKENS } from '../utils/cardTokens';
import type { StudioToolProps } from '../workspaces/studioToolsRegistry';
import { brollStore, routeSeconds, videoPrice, videoRoutes } from './brollApp';
import { clipRange } from './brollLines';
import type { Orientation, StockProviderId } from './brollTypes';
import { STOCK_PROVIDERS, creditLine, stockKey, stockProvider } from './stockProviders';

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));
const link = 'text-accent underline';

const BrollWorkspace: React.FC<StudioToolProps> = ({ onOpenSettings, studio: access }) => {
  const studioContext = access?.context;
  const store = brollStore();
  const state = useSyncExternalStore(store.subscribe, store.getState, store.getState);
  const { actions } = store;
  const [clipId, setClipId] = useState('');
  const [prompt, setPrompt] = useState('');
  const [routeId, setRouteId] = useState('');
  const [seconds, setSeconds] = useState(5);
  useEffect(() => { actions.connect(studioContext); }, [studioContext]);

  /** Runs what a button does, and shows what went wrong. */
  const go = (work: () => unknown) => { void (async () => { try { await work(); } catch (error) { notify(messageOf(error), { tone: 'warning', key: 'broll' }); } })(); };

  const studio = studioContext?.getState();
  const media = new Map((studio?.mediaItems ?? []).map((item) => [item.id, item]));
  const clips = (studio?.timelineClips ?? []).filter((clip) => { const item = media.get(clip.mediaId); return item && item.type !== 'image' && !item.stockSource && !clip.textConfig; }).sort((a, b) => a.start - b.start);
  const chosen = clips.find((clip) => clip.id === clipId) ?? clips.find((clip) => clip.id === studio?.selectedClipId) ?? clips[0];
  const hasScript = Boolean((studio?.extras.storyBible as StoryBible | undefined)?.script?.trim());
  const used = [...media.values()].filter((item) => item.stockSource);
  const range = chosen ? clipRange(chosen) : { start: 0, end: 0 };
  const hearing = hearingRoute((range.end - range.start) / 60);
  const text = textRoute();
  const needsHearing = state.from?.kind === 'clip' && state.from.id === chosen?.id && !state.lines.length;
  const provider = stockProvider(state.provider);
  const hasKey = Boolean(stockKey(state.provider));
  const line = state.lines.find((entry) => entry.id === state.lineId);
  const routes = videoRoutes();
  const route = routes.find((entry) => entry.id === routeId) ?? routes.find((entry) => !entry.unavailableReason()) ?? routes[0];
  const routeProblem = route?.unavailableReason() ?? null;
  const open = state.lines.filter((entry) => !state.ideas[entry.id]).length;
  const place = line?.start !== undefined ? `at ${clipClock(line.start)}, for the line you chose` : `at the playhead (${clipClock(studio?.playheadPosition ?? 0)})`;

  const chooseLine = (id: string) => { actions.select(id); setPrompt(store.getState().ideas[id]?.prompt ?? prompt); };
  const make = (wish: string, wanted: number) => { if (!route) throw new Error('Choose a video model.'); return actions.make(route.id, wish, routeSeconds(route, wanted)); };

  useLivePage('broll', {
    settings: {
      provider: { type: 'string', options: STOCK_PROVIDERS.map((entry) => entry.id), value: state.provider, set: (value: StockProviderId) => actions.setSettings({ provider: value }) },
      orientation: { type: 'string', options: ['landscape', 'portrait', 'any'], value: state.orientation, set: (value: Orientation) => actions.setSettings({ orientation: value }) },
      keepSound: { type: 'boolean', value: state.keepSound, set: (value: boolean) => actions.setSettings({ keepSound: value }) },
      videoModel: { type: 'string', options: routes.map((entry) => entry.id), value: route?.id ?? '', set: (value: string) => setRouteId(value) },
    },
    info: () => {
      const now = store.getState();
      return {
        clips: clips.map((clip) => ({ id: clip.id, name: media.get(clip.mediaId)?.name, start: clip.start, end: clip.end })), hasScript, keys: Object.fromEntries(STOCK_PROVIDERS.map((entry) => [entry.id, Boolean(stockKey(entry.id))])),
        from: now.from, lines: now.lines.map((entry) => ({ ...entry, idea: now.ideas[entry.id] ?? null })), lineId: now.lineId, searched: now.searched,
        results: now.results.map(({ key, name, seconds: length, width, height, author, pageUrl }) => ({ key, name, seconds: length, width, height, author, pageUrl })), busy: now.busy, making: now.making,
        used: used.map((item) => ({ mediaId: item.id, name: item.name, ...item.stockSource })), videoModels: routes.map((entry) => ({ id: entry.id, label: entry.label, ready: !entry.unavailableReason() })),
      };
    },
    actions: {
      read_clip: ({ clipId: id }) => { setClipId(String(id)); return { linesFound: actions.useClip(String(id)), hint: 'When linesFound is false, the clip must be heard first (hear_clip).' }; },
      read_script: () => { actions.useScript(); },
      hear_clip: ({ clipId: id }) => { void actions.hear(String(id)).catch((error) => notify(messageOf(error), { tone: 'warning', key: 'broll' })); return { started: true }; },
      suggest: () => { void actions.suggest().catch((error) => notify(messageOf(error), { tone: 'warning', key: 'broll' })); return { started: true }; },
      choose_line: ({ lineId }) => { chooseLine(String(lineId)); },
      search: async ({ query }) => { await actions.search(String(query)); },
      place_video: ({ key }) => actions.place(String(key)),
      place_again: ({ mediaId }) => actions.putAgain(String(mediaId)),
      make_clip: ({ prompt: wish, seconds: wanted }) => { if (!route || routeProblem) throw new Error(routeProblem || 'Choose a video model.'); void make(String(wish), Number(wanted) || 5).catch((error) => notify(messageOf(error), { tone: 'warning', key: 'broll' })); return { started: true, model: route.label }; },
    },
  });

  return (
    <div className="app-page-scroll studio-workspace" style={CARD_TOKENS}>
      <ActionBar title="B-roll Finder" hint="Find a picture for what is being said, and lay it over your main clip." />
      <div className="grid gap-4 p-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 360px), 1fr))', paddingBottom: 96 }}>
        <section className="pk-card" aria-labelledby="broll-lines" style={{ alignSelf: 'start' }}>
          <h2 id="broll-lines" className="text-sm font-semibold text-fg">1. What is said</h2>
          <p className="text-xs text-fg-muted">Optional. You can also go to step 2 and type your own words, which is free.</p>
          {clips.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <label className="grid min-w-0 flex-1 gap-1 text-xs font-semibold text-fg">Main clip
                <select className="app-select" value={chosen?.id ?? ''} onChange={(event) => setClipId(event.target.value)}>
                  {clips.map((clip) => <option key={clip.id} value={clip.id}>{clipClock(clip.start)} {media.get(clip.mediaId)?.name}</option>)}
                </select>
              </label>
              <button type="button" className="app-button app-secondary text-xs" disabled={Boolean(state.busy)} onClick={() => go(() => actions.useClip(chosen!.id))}>Read this clip</button>
            </div>
          ) : <p className="text-xs text-fg-muted">The timeline has no clip with sound yet.</p>}
          {hasScript && <div><button type="button" className="app-button app-secondary text-xs" disabled={Boolean(state.busy)} onClick={() => go(actions.useScript)}>Read the script</button></div>}
          {needsHearing && (
            <div className="pk-alert pk-alert--info">
              <p>This clip has no words yet. {hearing.label} can turn the speech into words.</p>
              <PriceLine ask={hearing.price} />
              <button type="button" className="app-button app-primary mt-2 text-xs" disabled={Boolean(state.busy)} onClick={() => go(() => actions.hear(chosen!.id))}>{state.busy === 'hear' ? 'Listening…' : 'Turn speech into words'}</button>
            </div>
          )}
          {state.lines.length > 0 && (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" className="app-button app-secondary text-xs" disabled={Boolean(state.busy) || !open || !text.ready} onClick={() => go(actions.suggest)}>{state.busy === 'ideas' ? 'Thinking…' : open === state.lines.length ? 'Suggest shots' : `Suggest for ${open} more`}</button>
                <span className="text-xs text-fg-muted">{text.label}. <PriceLine ask={text.price} /></span>
              </div>
              {!text.ready && <p className="pk-alert pk-alert--warn">{text.reason} <button type="button" className={link} onClick={onOpenSettings}>Open Settings</button></p>}
              <ul className="grid gap-1" aria-label="Lines" style={{ maxHeight: 460, overflowY: 'auto' }}>
                {state.lines.map((entry) => (
                  <li key={entry.id}>
                    <button type="button" className={`w-full rounded border p-2 text-left text-xs ${entry.id === state.lineId ? 'border-accent' : 'border-line'}`} aria-pressed={entry.id === state.lineId} onClick={() => chooseLine(entry.id)}>
                      {entry.start !== undefined && <span className="text-fg-muted">{clipClock(entry.start)} </span>}
                      <span className="text-fg" dir="auto">{entry.text}</span>
                      {state.ideas[entry.id] && <span className="mt-1 block text-accent">{state.ideas[entry.id].search}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        <div className="grid content-start gap-4">
          <section className="pk-card" aria-labelledby="broll-search">
            <h2 id="broll-search" className="text-sm font-semibold text-fg">2. Find a free stock video</h2>
            <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => { event.preventDefault(); go(() => actions.search()); }}>
              <label className="grid min-w-0 gap-1 text-xs font-semibold text-fg" style={{ flex: '1 1 14rem' }}>What do you want to see?
                <input className="app-input" value={state.query} maxLength={100} placeholder="city street at night" onChange={(event) => actions.setSettings({ query: event.target.value })} />
              </label>
              <label className="grid gap-1 text-xs font-semibold text-fg">From
                <select className="app-select" value={state.provider} onChange={(event) => actions.setSettings({ provider: event.target.value as StockProviderId })}>
                  {STOCK_PROVIDERS.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}{stockKey(entry.id) ? '' : ' (needs a key)'}</option>)}
                </select>
              </label>
              <label className="grid gap-1 text-xs font-semibold text-fg">Shape
                <select className="app-select" value={state.orientation} onChange={(event) => actions.setSettings({ orientation: event.target.value as Orientation })}>
                  <option value="landscape">Wide</option><option value="portrait">Tall</option><option value="any">Any</option>
                </select>
              </label>
              <button type="submit" className="app-button app-primary text-xs" disabled={Boolean(state.busy) || !hasKey || !state.query.trim()}>{state.busy === 'search' ? 'Searching…' : 'Search'}</button>
            </form>
            {!hasKey && <p className="pk-alert pk-alert--info">{provider.name} needs a key. The key and the videos are free. <button type="button" className={link} onClick={onOpenSettings}>Open Settings</button></p>}
            <label className="flex items-center gap-2 text-xs text-fg"><input type="checkbox" checked={state.keepSound} onChange={(event) => actions.setSettings({ keepSound: event.target.checked })} />Keep the sound of the stock video</label>
            {state.results.length > 0 && <p className="text-xs text-fg-muted">A video goes on a track above your main clip, {place}. The sound of your main clip stays the same.</p>}
            {state.busy === 'place' && <p className="pk-progress" role="status">Fetching the video… {state.progress ? `${Math.round(state.progress * 100)}%` : ''}</p>}
            {state.searched && !state.results.length && <EmptyState title="Nothing found" text={`${provider.name} has no video for "${state.searched}". Try fewer or simpler English words.`} />}
            <ul className="grid gap-3" aria-label="Stock videos" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))' }}>
              {state.results.map((video) => (
                <li key={video.key} className="flex flex-col gap-1 rounded border border-line bg-panel p-2 text-xs">
                  {video.picture && <img src={video.picture} alt={video.name} loading="lazy" referrerPolicy="no-referrer" className="w-full rounded bg-inset object-cover" style={{ aspectRatio: '16 / 9' }} />}
                  <span className="line-clamp-2 text-fg">{video.name}</span>
                  <span className="text-fg-muted">{Math.round(video.seconds)} s, {video.width} × {video.height}</span>
                  <span className="text-fg-muted">By {video.authorUrl ? <a className={link} href={video.authorUrl} target="_blank" rel="noreferrer">{video.author}</a> : video.author}, <a className={link} href={video.pageUrl} target="_blank" rel="noreferrer">{provider.name}</a></span>
                  <button type="button" className="app-button app-secondary mt-auto text-xs" disabled={Boolean(state.busy)} aria-label={`Put above the main clip: ${video.name}`} onClick={() => go(async () => { const made = await actions.place(video.key); notify(`The video is on the timeline at ${clipClock(made.start)}.`, { tone: 'success', key: 'broll' }); })}>Put above main clip</button>
                </li>
              ))}
            </ul>
            {state.results.length > 0 && <p className="text-xs text-fg-muted">Videos by <a className={link} href={provider.site} target="_blank" rel="noreferrer">{provider.name}</a>. <a className={link} href={provider.licenceUrl} target="_blank" rel="noreferrer">{provider.licence}</a>.</p>}
          </section>

          <section className="pk-card" aria-labelledby="broll-make">
            <h2 id="broll-make" className="text-sm font-semibold text-fg">Or make one with AI</h2>
            <label className="grid gap-1 text-xs font-semibold text-fg">What the clip shows
              <textarea className="app-input" rows={3} value={prompt} onChange={(event) => setPrompt(event.target.value)} />
            </label>
            <div className="flex flex-wrap items-end gap-2">
              <label className="grid min-w-0 flex-1 gap-1 text-xs font-semibold text-fg">Video model
                <select className="app-select" value={route?.id ?? ''} onChange={(event) => setRouteId(event.target.value)}>
                  {routes.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}{entry.unavailableReason() ? ' (not set up)' : ''}</option>)}
                </select>
              </label>
              <label className="grid gap-1 text-xs font-semibold text-fg">Length
                <select className="app-select" value={routeSeconds(route, seconds)} onChange={(event) => setSeconds(Number(event.target.value))}>
                  {(route?.durations().length ? route.durations() : [5]).map((entry) => <option key={entry} value={entry}>{entry} s</option>)}
                </select>
              </label>
            </div>
            <PriceLine ask={videoPrice(route, seconds)} />
            {routeProblem && <p className="pk-alert pk-alert--warn">{routeProblem} <button type="button" className={link} onClick={onOpenSettings}>Open Settings</button></p>}
            <div><button type="button" className="app-button app-secondary text-xs" disabled={Boolean(routeProblem) || !prompt.trim() || !studioContext} onClick={() => go(async () => { await make(prompt, seconds); notify('The AI clip is ready. Put it on the timeline from the list below.', { tone: 'success', key: 'broll' }); })}>Make the clip</button></div>
            {state.making.map((entry) => <p key={entry.id} className="pk-progress" role="status">{entry.prompt.slice(0, 60)}: {entry.message}</p>)}
          </section>

          <section className="pk-card" aria-labelledby="broll-used">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="broll-used" className="text-sm font-semibold text-fg">In this project</h2>
              {used.length > 0 && <button type="button" className="app-button app-quiet text-xs" onClick={() => go(async () => { await copyToClipboard(used.map((item) => creditLine(item.stockSource!)).join('\n')); notify('The credits are copied.', { tone: 'success', key: 'broll' }); })}>Copy the credits</button>}
            </div>
            {!used.length && <p className="text-xs text-fg-muted">Stock videos and AI clips you add are listed here with their source, author, licence and address.</p>}
            <ul className="grid gap-2">
              {used.map((item) => (
                <li key={item.id} className="rounded border border-line p-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2"><span className="min-w-0 flex-1 font-semibold text-fg">{item.name}</span>
                    <button type="button" className="app-button app-secondary text-xs" aria-label={`Put above the main clip: ${item.name}`} onClick={() => go(() => actions.putAgain(item.id))}>Put above main clip</button></div>
                  <p className="text-fg-muted">Source: {item.stockSource!.source}. {item.stockSource!.kind === 'ai' ? 'Model' : 'Author'}: {item.stockSource!.author}. Licence: {item.stockSource!.licenceUrl ? <a className={link} href={item.stockSource!.licenceUrl} target="_blank" rel="noreferrer">{item.stockSource!.licence}</a> : item.stockSource!.licence}.</p>
                  {item.stockSource!.address && <p className="break-all"><a className={link} href={item.stockSource!.address} target="_blank" rel="noreferrer">{item.stockSource!.address}</a></p>}
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
};

export default BrollWorkspace;
