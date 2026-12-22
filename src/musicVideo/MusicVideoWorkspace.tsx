import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { hearingRoute, textRoute } from '../clipping/clippingApp';
import { PriceLine } from '../components/PriceLine';
import { confirmAction, notify } from '../services/appDialogs';
import { listedBatchCost } from '../services/batchEstimate';
import type { MediaItem } from '../types';
import type { StudioToolProps } from '../workspaces/studioToolsRegistry';
import { TIMING_TEXT, linesIn } from './lyrics';
import { musicVideoStore } from './musicVideoApp';
import type { MusicStudio, ShotModel } from './musicVideoStore';
import { PACES, clock, sectionAt, type MusicShot, type Pace } from './shotPlan';
import { strengthOf, type SongSection } from './songSections';

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));
const plural = (count: number, one: string) => `${count} ${one}${count === 1 ? '' : 's'}`;
const SMALL = 'app-button !px-2 !py-1 text-[11px]';
const LEVEL: Record<string, number> = { quiet: 0.2, medium: 0.6, strong: 0.95 };

/** The model and the price, before anything is sent. */
const priceOf = ({ label, kind }: ShotModel, shots: MusicShot[]): string => {
  const cost = listedBatchCost(shots.map((shot) => ({ label, kind, seconds: Math.max(5, Math.ceil(shot.to - shot.from)) })));
  return cost.priced === 0 ? 'Cost: not in the price list. Check the price at the provider.' : `Cost: about $${cost.total.toFixed(2)}${kind === 'video' ? ', more when the model only makes longer clips' : ''}.`;
};

const MusicVideoWorkspace: React.FC<StudioToolProps> = ({ studio, onAddGeneratedMedia, onOpenSettings, onNavigate }) => {
  const store = musicVideoStore();
  const state = useSyncExternalStore(store.subscribe, store.getState, store.getState);
  const { actions } = store;
  const player = useRef<HTMLAudioElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [time, setTime] = useState(0);
  const [openShot, setOpenShot] = useState('');
  const [withLyrics, setWithLyrics] = useState(true);
  const host = studio as MusicStudio | undefined;
  const media = host?.context.getState().mediaItems ?? [];
  const songs = media.filter((item) => item.type === 'audio');
  const song = media.find((item) => item.id === state.songId);
  const { analysis, sections, lines, shots, busy } = state;

  useEffect(() => { if (host) actions.restore(host); }, [host]);

  if (!host) return <div className="pk-empty">Open the editor again to use this page.</div>;
  /** Runs what a button does. The store keeps the reason when a long step fails; short ones are shown as a notice. */
  const go = (work: () => unknown) => { void (async () => { try { await work(); } catch (error) { if (store.getState().error !== messageOf(error)) notify(messageOf(error), { tone: 'warning', key: 'music-video' }); } })(); };
  const lose = (what: string) => (shots.some((shot) => shot.prompt) ? confirmAction(what, { confirmLabel: 'Go on', danger: true }) : Promise.resolve(true));

  const choose = (choice: string | MediaItem) => go(async () => {
    if (!(await lose('Another song starts a new plan. The planned shots on this page are lost; shots in the storyboard stay.'))) return;
    await actions.chooseSong(host, choice);
  });
  const addFile = (file: File | undefined) => {
    if (!file) return;
    const item: MediaItem = { id: `song-${Date.now()}`, name: file.name, type: 'audio', url: URL.createObjectURL(file), source: 'upload' };
    onAddGeneratedMedia(item);
    choose(item);
  };
  const seek = (to: number) => { if (player.current) { player.current.currentTime = to; void player.current.play().catch(() => {}); } };

  const hearing = hearingRoute((analysis?.seconds ?? 0) / 60);
  const text = textRoute();
  const requests = actions.requestsForPlan();
  const approved = shots.filter((shot) => shot.approved);
  const board = (shot: MusicShot) => store.boardShot(host, shot);
  const noPicture = actions.waiting(host, 'image');
  const noFilm = actions.waiting(host, 'video');
  const guessed = lines.some((line) => line.how === 'estimated');

  const make = (kind: 'image' | 'video') => go(async () => {
    try {
      const made = await actions.generate(host, kind, (model, list) => confirmAction(
        `${plural(list.length, kind === 'image' ? 'picture' : 'film')} with ${model.label}. ${priceOf(model, list)} The model is the one chosen on the Project page.`,
        { title: kind === 'image' ? 'Make the pictures?' : 'Make the films?', confirmLabel: kind === 'image' ? `Make ${plural(list.length, 'picture')}` : `Make ${plural(list.length, 'film')}` },
      ));
      if (made.made) notify(store.getState().notice, { tone: 'success', key: 'music-video' });
    } finally { onNavigate('MUSIC_VIDEO'); }
  });
  const place = () => go(async () => {
    await actions.toTimeline(host, { at: host.context.getState().timelineClips.length ? host.context.getState().playheadPosition : 0, lyrics: withLyrics });
    notify(store.getState().notice, { tone: 'success', key: 'music-video' });
  });

  return (
    <div className="app-page-scroll" data-testid="music-video-page">
      <div className="app-page pb-20">
        <header className="app-page__head">
          <div className="min-w-0">
            <h2>Music Video</h2>
            <p className="app-page__note break-words">{analysis ? [state.songName, clock(analysis.seconds), analysis.beatFound ? `${Math.round(analysis.bpm ?? 0)} beats a minute` : 'no clear beat found: cuts are on half seconds', plural(sections.length, 'section')].join(', ') : 'A song and its lyrics become shots that are cut on the beat, with timed lyrics.'}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {busy && <button type="button" className="app-button app-danger" disabled={state.stopping} onClick={actions.stop}>{state.stopping ? 'Stopping…' : 'Stop'}</button>}
            {state.songId && !busy && <button type="button" className="app-button app-quiet" onClick={() => go(async () => { if (await lose('The plan on this page is lost. Shots in the storyboard and clips on the timeline stay.')) actions.close(); })}>Start again</button>}
          </div>
        </header>

        {busy && (
          <div className="flex flex-col gap-1" role="status" data-testid="music-video-progress">
            <div className="h-1.5 overflow-hidden rounded-full bg-inset" role="progressbar" aria-label={state.step || 'Working'} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(state.progress * 100)}><div className="h-full rounded-full bg-accent transition-all" style={{ width: `${Math.max(2, state.progress * 100)}%` }} /></div>
            <span className="text-xs text-fg-muted">{state.stopping ? 'Stopping. What is running now is finished first.' : state.step}</span>
          </div>
        )}
        {state.error && <p className="text-xs text-danger" role="alert">{state.error}</p>}
        {state.notice && !busy && <p className="text-xs text-fg-muted" role="status">{state.notice}</p>}

        <section className="ck-group flex flex-col gap-3" aria-label="Song and lyrics">
          <h3 className="m-0 text-sm font-semibold">1. Song and lyrics</h3>
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex min-w-0 flex-1 basis-56 flex-col gap-1 text-xs text-fg-muted">Song from the Media Bin
              <select className="app-select !border-[var(--app-border)] w-full" value={state.songId} disabled={Boolean(busy)} onChange={(event) => { if (event.target.value) choose(event.target.value); }} data-testid="music-video-song">
                <option value="">{songs.length ? 'Choose a song…' : 'No sound in the Media Bin yet'}</option>
                {songs.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <button type="button" className="app-button app-secondary" disabled={Boolean(busy)} onClick={() => picker.current?.click()}>Choose a file…</button>
            <input ref={picker} type="file" accept="audio/*" className="hidden" aria-label="Song file" onChange={(event) => { addFile(event.target.files?.[0]); event.target.value = ''; }} />
          </div>
          {song && <audio ref={player} controls src={song.url} className="w-full" onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)} />}
          <p className="app-page__note">Use only a song you made or have the right to use. Finding the beats and the sections is free and happens on this computer.</p>
          <label className="flex flex-col gap-1 text-xs text-fg-muted">Lyrics, one line for each sung line. Hindi, Gujarati and other scripts work.
            <textarea className="app-input !border-[var(--app-border)] w-full text-sm" rows={6} dir="auto" value={state.lyrics} disabled={Boolean(busy)} placeholder={'[Verse]\nFirst line\nSecond line'} onChange={(event) => actions.setLyrics(event.target.value)} onBlur={() => { if (analysis && !lines.some((line) => line.how === 'hand' || line.how === 'heard')) go(actions.timeLines); }} data-testid="music-video-lyrics" />
          </label>
        </section>

        {analysis && (
          <section className="ck-group flex flex-col gap-3" aria-label="Sections">
            <h3 className="m-0 text-sm font-semibold">2. Sections</h3>
            <div className="relative flex h-12 w-full overflow-hidden rounded-lg border border-line" aria-hidden="true">
              {sections.map((section) => (
                <button key={section.id} type="button" tabIndex={-1} onClick={() => seek(section.from)} className="relative h-full min-w-0 border-r border-line bg-inset text-left" style={{ width: `${((section.to - section.from) / analysis.seconds) * 100}%` }} title={`${section.name}, ${clock(section.from)}`}>
                  <span className="absolute inset-x-0 bottom-0 bg-accent-soft" style={{ height: `${20 + section.energy * 80}%` }} />
                  <span className="relative block truncate px-1.5 text-[11px]">{section.name}</span>
                </button>
              ))}
              <span className="pointer-events-none absolute inset-y-0 w-0.5 bg-accent" style={{ left: `${(time / analysis.seconds) * 100}%` }} />
            </div>
            <ul className="flex flex-col gap-1.5">
              {sections.map((section, i) => <SectionRow key={section.id} section={section} last={i === sections.length - 1} busy={Boolean(busy)} onPlay={() => seek(section.from)} />)}
            </ul>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className={`${SMALL} app-secondary`} disabled={Boolean(busy)} onClick={() => actions.splitSection(time)}>New section at {clock(time)}</button>
              <span className="text-[11px] text-fg-muted">Parts with the same letter sound alike. Give them names such as Verse or Chorus: the plan uses them.</span>
            </div>
          </section>
        )}

        {analysis && lines.length + (state.lyrics.trim() ? 0 : 1) > 0 && (
          <section className="ck-group flex flex-col gap-3" aria-label="Times of the lyrics">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="m-0 text-sm font-semibold">3. Times of the lyrics</h3>
              <button type="button" className={`app-button ${guessed ? 'app-primary' : 'app-secondary'} ml-auto`} disabled={Boolean(busy)} onClick={() => go(() => actions.hearLines(host))} data-testid="music-video-hear">Find the times in the song</button>
            </div>
            <span className="text-[11px] text-fg-muted">The song goes to {hearing.label}. <PriceLine ask={hearing.price} /> {state.lyrics.trim() ? '' : 'Without lyrics, the heard words become the lines.'}</span>
            {guessed && <p className="text-xs text-warn">These times are a guess. Find them in the song, or play the song and press Now when a line begins.</p>}
            {lines.length > 0 && (
              <ul className="flex max-h-80 flex-col gap-1 overflow-y-auto" data-testid="music-video-lines">
                {lines.map((line) => (
                  <li key={line.id} className={`flex flex-wrap items-center gap-2 rounded px-1.5 py-1 text-xs ${time >= line.from && time < line.to ? 'bg-accent-soft' : ''}`}>
                    <input key={`${line.id}-${line.from}`} type="number" step={0.1} min={0} className="app-input !border-[var(--app-border)] !w-20" aria-label={`Start of "${line.text}" in seconds`} defaultValue={line.from.toFixed(1)} disabled={Boolean(busy)} onBlur={(event) => { const from = Number(event.target.value); if (Number.isFinite(from) && Math.abs(from - line.from) > 0.05) actions.setLine(line.id, { from }); }} />
                    <button type="button" className={`${SMALL} app-secondary`} disabled={Boolean(busy)} onClick={() => actions.tapLine(line.id, player.current?.currentTime ?? 0)} aria-label={`"${line.text}" begins now`}>Now</button>
                    <button type="button" className="min-h-7 min-w-0 flex-1 truncate py-1 text-left" dir="auto" title={line.text} onClick={() => seek(line.from)}>{line.text}</button>
                    <span className={`text-[11px] ${line.how === 'estimated' ? 'text-warn' : 'text-fg-muted'}`}>{TIMING_TEXT[line.how]}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {analysis && (
          <section className="ck-group flex flex-col gap-3" aria-label="Shots">
            <h3 className="m-0 text-sm font-semibold">4. Shots</h3>
            <label className="flex flex-col gap-1 text-xs text-fg-muted">Story, place and look (optional)
              <textarea className="app-input !border-[var(--app-border)] w-full text-sm" rows={2} dir="auto" value={state.wish} onChange={(event) => actions.setWish(event.target.value)} placeholder="For example: a girl walks through an old town at dawn, warm light, film look" data-testid="music-video-wish" />
            </label>
            <div className="flex flex-wrap items-end gap-2">
              <label className="flex flex-col gap-1 text-xs text-fg-muted">How fast it cuts
                <select className="app-select !border-[var(--app-border)]" value={state.pace} disabled={Boolean(busy)} onChange={(event) => actions.setPace(event.target.value as Pace)}>{Object.entries(PACES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>
              </label>
              <button type="button" className="app-button app-secondary" disabled={Boolean(busy)} onClick={() => go(async () => { if (await lose('New cut points remove the texts of the planned shots on this page.')) actions.cut(); })} data-testid="music-video-cut">{shots.length ? 'New cut points' : 'Only the cut points'} (free)</button>
              <button type="button" className={`app-button ${requests ? 'app-primary' : 'app-secondary'}`} disabled={Boolean(busy) || !text.ready || !requests} onClick={() => go(() => actions.plan(host))} data-testid="music-video-plan">{shots.some((shot) => shot.prompt) ? 'Plan the open shots' : 'Plan the shots'}</button>
            </div>
            <span className="text-[11px] text-fg-muted">{requests ? <>{plural(requests, 'request')} to {text.label}. <PriceLine ask={text.price} /></> : 'Every shot has a plan.'}</span>
            {!text.ready && <span className="text-xs text-warn">{text.reason} <button type="button" className="text-accent underline" onClick={onOpenSettings}>Open Settings</button></span>}
            {shots.length > 0 && (
              <>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span>{plural(shots.length, 'shot')}, {approved.length} approved</span>
                  <button type="button" className={`${SMALL} app-secondary ml-auto`} disabled={!shots.some((shot) => shot.prompt && !shot.approved)} onClick={() => actions.approveAll()} data-testid="music-video-approve-all">Approve all planned shots</button>
                  <button type="button" className={`${SMALL} app-quiet`} disabled={!approved.length} onClick={() => actions.approveAll(false)}>Approve none</button>
                </div>
                <ul className="flex flex-col gap-1.5" data-testid="music-video-shots">
                  {shots.map((shot, i) => {
                    const made = board(shot);
                    const sung = linesIn(lines, shot.from, shot.to).map((line) => line.text).join(' / ');
                    const open = openShot === shot.id;
                    return (
                      <li key={shot.id} className={`rounded-lg border p-2 ${shot.approved ? 'border-accent' : 'border-line'}`}>
                        <div className="flex items-start gap-2 text-xs">
                          {made?.imageUrl ? <img src={made.imageUrl} alt="" className="h-12 w-20 shrink-0 rounded object-cover" /> : <span className="grid h-12 w-20 shrink-0 place-items-center rounded bg-inset text-[11px] text-fg-muted">No picture</span>}
                          <button type="button" className="min-w-0 flex-1 text-left" aria-expanded={open} onClick={() => setOpenShot(open ? '' : shot.id)}>
                            <span className="text-fg-muted">{i + 1}. {clock(shot.from)}, {(shot.to - shot.from).toFixed(1)} s, {sectionAt(sections, shot)?.name}{made ? `, storyboard shot ${made.shot}` : ''}{made?.videoUrl ? ', filmed' : ''}</span>
                            <span className="block break-words" dir="auto">{shot.description || shot.prompt || 'No plan yet. Open it to write one.'}</span>
                            {sung && <span className="block truncate text-[11px] text-fg-muted" dir="auto">Sung: {sung}</span>}
                          </button>
                          <label className="flex shrink-0 items-center gap-1.5"><input type="checkbox" checked={shot.approved} disabled={!shot.prompt.trim()} onChange={(event) => actions.editShot(shot.id, { approved: event.target.checked })} />Approved</label>
                        </div>
                        {open && (
                          <div className="mt-2 flex flex-col gap-2 text-xs text-fg-muted">
                            {([['description', 'What happens', 1], ['prompt', 'The picture', 3], ['motion', 'Movement and camera', 2]] as const).map(([key, label, rows]) => (
                              <label key={key} className="flex flex-col gap-1">{label}<textarea className="app-input !border-[var(--app-border)] w-full text-sm" rows={rows} dir="auto" value={shot[key]} onChange={(event) => actions.editShot(shot.id, { [key]: event.target.value })} /></label>
                            ))}
                            {shot.characters.length > 0 && <span>In the shot: {shot.characters.join(', ')}</span>}
                            <div className="flex flex-wrap gap-2">
                              <button type="button" className={`${SMALL} app-secondary`} onClick={() => seek(shot.from)}>Play from here</button>
                              <button type="button" className={`${SMALL} app-quiet`} disabled={Boolean(busy)} onClick={() => go(() => actions.splitShot(shot.id))}>Cut in two on a beat</button>
                              <button type="button" className={`${SMALL} app-quiet`} disabled={Boolean(busy) || i === shots.length - 1} onClick={() => go(() => actions.joinShot(shot.id))}>Join with the next</button>
                              {shot.prompt && <button type="button" className={`${SMALL} app-quiet`} disabled={Boolean(busy)} onClick={() => actions.editShot(shot.id, { description: '', prompt: '', motion: '', characters: [] })}>Clear, to plan it again</button>}
                            </div>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </section>
        )}

        {analysis && (
          <section className="ck-group flex flex-col gap-3" aria-label="Make the music video">
            <h3 className="m-0 text-sm font-semibold">5. Make it</h3>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className={`app-button ${noPicture.length ? 'app-primary' : 'app-secondary'}`} disabled={Boolean(busy) || !noPicture.length} onClick={() => make('image')} data-testid="music-video-pictures">Make {plural(noPicture.length, 'picture')}…</button>
              <button type="button" className={`app-button ${!noPicture.length && noFilm.length ? 'app-primary' : 'app-secondary'}`} disabled={Boolean(busy) || !noFilm.length} onClick={() => make('video')} data-testid="music-video-films">Make {plural(noFilm.length, 'film')}…</button>
              <button type="button" className="app-button app-quiet" disabled={Boolean(busy) || !approved.length} onClick={() => go(() => { const list = actions.toStoryboard(host); notify(`${plural(list.length, 'shot')} written into the storyboard.`, { tone: 'success', key: 'music-video' }); })}>Only write them into the storyboard</button>
            </div>
            <span className="text-[11px] text-fg-muted">You see the model and the price first, and nothing is sent before you agree. The Project page opens while the shots are made, and this page comes back at the end.</span>
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className={`app-button ${!noPicture.length && !noFilm.length && approved.length ? 'app-primary' : 'app-secondary'}`} disabled={Boolean(busy) || (!shots.length && !lines.length)} onClick={place} data-testid="music-video-timeline">Put it on the timeline (free)</button>
              <label className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={withLyrics} onChange={(event) => setWithLyrics(event.target.checked)} />With the lyrics</label>
              <button type="button" className="app-button app-quiet" onClick={() => onNavigate('EDIT')}>Open the timeline</button>
            </div>
          </section>
        )}
      </div>
    </div>
  );
};

const SectionRow: React.FC<{ section: SongSection; last: boolean; busy: boolean; onPlay: () => void }> = ({ section, last, busy, onPlay }) => {
  const { actions } = musicVideoStore();
  return (
    <li className="flex flex-wrap items-center gap-2 text-xs">
      <button type="button" className={`${SMALL} app-quiet w-24 text-left`} onClick={onPlay} aria-label={`Play ${section.name} from ${clock(section.from)}`}>{clock(section.from)}</button>
      <input className="app-input !border-[var(--app-border)] !w-40" value={section.name} aria-label={`Name of the section at ${clock(section.from)}`} onChange={(event) => actions.setSection(section.id, { name: event.target.value })} />
      <select className="app-select !border-[var(--app-border)] !w-28" value={strengthOf(section.energy)} aria-label={`How strong the music is in ${section.name}`} onChange={(event) => actions.setSection(section.id, { energy: LEVEL[event.target.value] })}>
        <option value="quiet">Quiet</option><option value="medium">Medium</option><option value="strong">Strong</option>
      </select>
      <span className="text-fg-muted">{Math.round(section.to - section.from)} s, sounds like {section.group}</span>
      {!last && <button type="button" className={`${SMALL} app-quiet`} disabled={busy} onClick={() => actions.joinSection(section.id)}>Join with the next</button>}
    </li>
  );
};

export default MusicVideoWorkspace;
