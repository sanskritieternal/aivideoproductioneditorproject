/** The list of series (plan 108, stage 2): make, open, rename, duplicate, archive, delete, back up and attach saved projects. */
import React, { useMemo, useRef, useState } from 'react';
import { EmptyState } from '../components/calm/CalmParts';
import { confirmAction, notify, promptText } from '../services/appDialogs';
import type { RecentProject, ReferenceItem, StoryBible } from '../types';
import { archiveSeries, attachProjects, countByFilter, duplicateSeries, FILTERS, filterSeries, listStatus, renameSeries, seriesStats, setStatus, sortSeries, unarchiveSeries, type AttachItem, type ListFilter, type ListSort } from './listModel';
import { newId, newSeries, seriesFromProject } from './series';
import { setSetupValue } from './setupMap';
import { Panel, saveFile } from './seriesUi';
import { exportPackage, importPackage, packageName } from './packageFile';
import type { Series } from './types';
import { SCRIPT_MODES, type ScriptMode, type SeriesStatus } from './typesExtra';
import { getSeriesStore, notifySeriesChanged } from './useSeries';
import { genreCard } from './genreCards';
import { languageName } from './seriesAi';

type Props = {
  all: Series[];
  error: string;
  savedOnDisk: boolean;
  open: (id: string, step?: string) => void;
  storyBible: StoryBible;
  references: ReferenceItem[];
  recentProjects?: RecentProject[];
};
const COLORS = ['#4f46e5,#1d2a5c', '#b45309,#5b2a0a', '#be185d,#4a0d2b', '#0e7490,#0a2f3a', '#15803d,#0c3d1f', '#6b21a8,#2b0b46'];
const hash = (text: string) => [...text].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 7);
const STATUS_TONE: Record<string, string> = { active: 'border-success text-success', paused: 'border-warn text-warn', finished: 'border-accent text-accent', archived: 'border-line text-fg-muted' };

const say = (problem: unknown) => notify(problem instanceof Error ? problem.message : String(problem), { tone: 'error' });
const save = async (made: Series) => { await getSeriesStore().save(made); notifySeriesChanged(); };

const NewSeriesForm: React.FC<{ onCancel: () => void; onMade: (series: Series) => void; canCopy: boolean; fromProject: () => Series }> = ({ onCancel, onMade, canCopy, fromProject }) => {
  const [title, setTitle] = useState('');
  const [language, setLanguage] = useState('en');
  const [format, setFormat] = useState('16:9');
  const [mode, setMode] = useState<ScriptMode>('plain-blueprint');
  const [start, setStart] = useState<'empty' | 'project' | 'story'>('empty');
  const languages = ['en', 'hi', 'ta', 'es', 'fr'];
  const submit = () => {
    const base = start === 'project' ? fromProject() : newSeries(title || 'New series');
    const made: Series = { ...base, title: title.trim() || base.title, language, scriptMode: mode, episodeSeconds: format === '9:16' ? base.episodeSeconds : Math.max(base.episodeSeconds, 600), setup: setSetupValue(setSetupValue(base.setup, 'format', format), 'language', language) };
    onMade(made);
  };
  return (
    <Panel title="New series">
      <div className="grid gap-3 md:grid-cols-3">
        <label className="block text-xs text-fg-muted md:col-span-3">Name<input className="app-input mt-1 w-full text-sm text-fg" value={title} placeholder="For example: The Silver Road" onChange={(event) => setTitle(event.target.value)} autoFocus /></label>
        <label className="block text-xs text-fg-muted">Language<select className="app-select mt-1 w-full text-sm text-fg" value={language} onChange={(event) => setLanguage(event.target.value)}>{languages.map((code) => <option key={code} value={code}>{languageName(code)}</option>)}</select></label>
        <label className="block text-xs text-fg-muted">Format<select className="app-select mt-1 w-full text-sm text-fg" value={format} onChange={(event) => setFormat(event.target.value)}><option value="16:9">16:9 (YouTube)</option><option value="9:16">9:16 (vertical)</option><option value="1:1">1:1 (square)</option></select></label>
      </div>
      <fieldset className="space-y-1" aria-label="Script mode"><legend className="text-xs text-fg-muted">Script mode</legend>
        {SCRIPT_MODES.map((entry) => <label key={entry.id} className="flex items-start gap-2 text-sm"><input type="radio" name="new-series-mode" checked={mode === entry.id} onChange={() => setMode(entry.id)} /><span><span className="text-fg">{entry.name}</span><span className="block text-xs text-fg-muted">{entry.about}</span></span></label>)}
      </fieldset>
      <fieldset className="space-y-1" aria-label="Start from"><legend className="text-xs text-fg-muted">Start from</legend>
        <label className="flex items-center gap-2 text-sm"><input type="radio" name="new-series-start" checked={start === 'empty'} onChange={() => setStart('empty')} />Empty</label>
        <label className={`flex items-center gap-2 text-sm ${canCopy ? '' : 'opacity-50'}`}><input type="radio" name="new-series-start" disabled={!canCopy} checked={start === 'project'} onChange={() => setStart('project')} />The open project (its script becomes episode 1 and its cast the series cast)</label>
        <label className="flex items-center gap-2 text-sm"><input type="radio" name="new-series-start" checked={start === 'story'} onChange={() => setStart('story')} />An imported story (opens the Story step next)</label>
      </fieldset>
      <div className="flex gap-2"><button type="button" className="app-button app-primary" onClick={submit}>Create series</button><button type="button" className="app-button app-quiet" onClick={onCancel}>Cancel</button></div>
    </Panel>
  );
};

const AttachPanel: React.FC<{ series: Series[]; recent: RecentProject[]; onClose: () => void }> = ({ series, recent, onClose }) => {
  const [target, setTarget] = useState(series[0]?.id ?? '');
  const [picked, setPicked] = useState<Record<string, { on: boolean; season: number; episode: number }>>({});
  const chosen = series.find((entry) => entry.id === target);
  const next = chosen ? chosen.seasons.reduce((sum, season) => sum + season.episodes.length, 0) + 1 : 1;
  const items: AttachItem[] = recent.filter((project) => picked[project.path]?.on).map((project) => ({ path: project.path, name: project.name, season: picked[project.path].season, episode: picked[project.path].episode }));
  const apply = async () => {
    if (!chosen || !items.length) return;
    const result = attachProjects(chosen, items, new Date().toISOString());
    try { await save(result.series); notify(`${result.added} ${result.added === 1 ? 'project' : 'projects'} attached to "${chosen.title}". ${result.skipped.join(' ')} The projects keep their folders and get their link when you open them.`, { tone: result.added ? 'success' : 'warning' }); onClose(); } catch (problem) { say(problem); }
  };
  return (
    <Panel title="Attach existing projects">
      {!series.length && <p className="text-xs text-fg-muted">Make a series first.</p>}
      {series.length > 0 && (
        <>
          <label className="block text-xs text-fg-muted">Series<select className="app-select ml-2 text-sm text-fg" value={target} onChange={(event) => setTarget(event.target.value)}>{series.map((entry) => <option key={entry.id} value={entry.id}>{entry.title}</option>)}</select></label>
          {recent.length === 0 && <p className="text-xs text-fg-muted">No saved projects were found in the recent list. Open the project once on the Projects page, then come back.</p>}
          <div className="max-h-64 space-y-1 overflow-auto">
            {recent.map((project, index) => {
              const entry = picked[project.path] ?? { on: false, season: 1, episode: next + index };
              return (
                <div key={project.path} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-line px-2 py-1">
                  <label className="flex min-w-0 items-center gap-2 text-sm"><input type="checkbox" checked={entry.on} onChange={(event) => setPicked((now) => ({ ...now, [project.path]: { ...entry, on: event.target.checked } }))} /><span className="truncate">{project.name}</span></label>
                  <span className="text-xs text-fg-muted">Season <input aria-label={`Season of ${project.name}`} type="number" min={1} className="app-input w-14 text-xs" value={entry.season} onChange={(event) => setPicked((now) => ({ ...now, [project.path]: { ...entry, season: Math.max(1, Number(event.target.value) || 1) } }))} /> Episode <input aria-label={`Episode number of ${project.name}`} type="number" min={1} className="app-input w-14 text-xs" value={entry.episode} onChange={(event) => setPicked((now) => ({ ...now, [project.path]: { ...entry, episode: Math.max(1, Number(event.target.value) || 1) } }))} /></span>
                </div>
              );
            })}
          </div>
        </>
      )}
      <div className="flex gap-2"><button type="button" className="app-button app-primary" disabled={!items.length} onClick={() => { void apply(); }}>Attach {items.length || ''}</button><button type="button" className="app-button app-quiet" onClick={onClose}>Close</button></div>
    </Panel>
  );
};

export const SeriesListPage: React.FC<Props> = ({ all, error, savedOnDisk, open, storyBible, references, recentProjects = [] }) => {
  const [filter, setFilter] = useState<ListFilter>('all');
  const [sort, setSort] = useState<ListSort>('saved');
  const [query, setQuery] = useState('');
  const [form, setForm] = useState(false);
  const [attach, setAttach] = useState(false);
  const restore = useRef<HTMLInputElement>(null);
  const shown = useMemo(() => sortSeries(filterSeries(all, filter, query), sort), [all, filter, query, sort]);
  const counts = useMemo(() => countByFilter(all), [all]);
  const canCopy = Boolean(storyBible.script?.trim() || storyBible.microdrama?.hook?.trim() || storyBible.microdrama?.escalation?.trim());
  const run = async (work: () => Promise<void>) => { try { await work(); } catch (problem) { say(problem); } };
  const update = (id: string, change: (series: Series) => Series) => run(async () => { await getSeriesStore().update(id, change); notifySeriesChanged(); });
  const rename = async (series: Series) => { const title = await promptText('New name of the series', { title: 'Rename', defaultValue: series.title, confirmLabel: 'Rename' }); if (title?.trim()) await update(series.id, (entry) => renameSeries(entry, title)); };
  const remove = async (series: Series) => {
    if (!(await confirmAction(`Delete the series "${series.title}"? Its world, cast, seasons and scripts are deleted from this computer. Projects made from it stay on disk and keep working. Save a backup first if you may need it.`, { title: 'Delete the series', confirmLabel: 'Delete the series', danger: true }))) return;
    await run(async () => { await getSeriesStore().remove(series.id); notifySeriesChanged(); });
  };
  const doRestore = async (file: File | undefined) => {
    if (!file) return;
    await run(async () => {
      const store = getSeriesStore();
      const here = new Set((await store.list()).map((entry) => entry.id));
      const read = importPackage(await file.text(), here, () => newId('series'));
      for (const entry of read) await store.put(entry);
      notifySeriesChanged();
      const copies = read.filter((entry) => entry.title.endsWith('(imported)')).length;
      notify(`Read ${read.length} series: ${read.length - copies} added, ${copies} added as a copy because the same series is here. Nothing was replaced.`, { tone: 'success' });
    });
  };
  const made = (series: Series, step?: string) => run(async () => { await save(series); setForm(false); open(series.id, step); });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h2 className="text-lg font-semibold text-fg">Series</h2><p className="text-xs text-fg-muted">{shown.length} of {all.length} {all.length === 1 ? 'series' : 'series'} shown. A series holds the world, the cast and the seasons; every episode becomes its own project.</p></div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="app-button app-primary" onClick={() => { setForm(true); setAttach(false); }}>New series</button>
          <button type="button" className="app-button app-secondary" onClick={() => { setAttach(true); setForm(false); }}>Attach existing projects</button>
          <button type="button" className="app-button app-secondary" onClick={() => restore.current?.click()}>Import package</button>
          <input ref={restore} type="file" accept=".json,application/json" className="hidden" aria-label="Series package or backup file" onChange={(event) => { void doRestore(event.target.files?.[0]); event.target.value = ''; }} />
          {all.length > 0 && <button type="button" className="app-button app-quiet" onClick={() => saveFile(packageName(all), exportPackage(all))}>Save all series</button>}
        </div>
      </div>
      {error && <p className="text-xs text-danger" role="alert">{error}</p>}
      {!savedOnDisk && <p className="text-xs text-warn">This window has no place to keep series. Save a backup before you close it.</p>}
      {form && <NewSeriesForm canCopy={canCopy} onCancel={() => setForm(false)} fromProject={() => seriesFromProject(storyBible, references)} onMade={(series) => { void made(series, series.source ? undefined : 'setup'); }} />}
      {attach && <AttachPanel series={all.filter((entry) => !entry.archivedAt)} recent={recentProjects} onClose={() => setAttach(false)} />}
      <div className="flex flex-wrap items-center gap-2">
        <input className="app-input min-w-[220px] flex-1 text-sm" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by name, language or story" aria-label="Search series" />
        <div className="flex flex-wrap gap-1" role="group" aria-label="Filter">{FILTERS.map((entry) => <button key={entry.id} type="button" aria-pressed={filter === entry.id} className={`ck-setup__chip${filter === entry.id ? ' ck-setup__chip--on' : ''}`} onClick={() => setFilter(entry.id)}>{entry.name} {counts[entry.id]}</button>)}</div>
        <select className="app-select text-sm" value={sort} onChange={(event) => setSort(event.target.value as ListSort)} aria-label="Sort"><option value="saved">Last saved</option><option value="name">Name</option><option value="episodes">Most episodes</option></select>
      </div>
      {all.length === 0 && !form && <EmptyState title="No series yet" text="A series holds several episodes with one cast and one world. Each episode becomes its own project."><div className="mt-3 flex justify-center"><button type="button" className="app-button app-primary" onClick={() => setForm(true)}>New series</button></div></EmptyState>}
      {all.length > 0 && shown.length === 0 && <p className="text-sm text-fg-muted">No series match. Try another search or filter.</p>}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {shown.map((series) => {
          const status = listStatus(series);
          const stats = seriesStats(series);
          const colors = (COLORS[hash(series.id) % COLORS.length]).split(',');
          return (
            <article key={series.id} className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-line bg-panel">
              <button type="button" className="flex h-24 items-end bg-cover bg-center p-3 text-left text-base font-bold text-white" style={{ backgroundImage: series.coverUrl ? `url(${series.coverUrl})` : `linear-gradient(135deg, ${colors[0]}, ${colors[1]})` }} onClick={() => open(series.id)} aria-label={`Open ${series.title}`}><span className="break-words drop-shadow">{series.title}</span></button>
              <div className="min-w-0 space-y-2 p-3">
                <div className="flex items-center justify-between gap-2"><span className="truncate text-xs text-fg-muted">{[genreCard(series.genreId)?.name, languageName(series.language)].filter(Boolean).join(' · ')}</span>
                  <select className={`rounded-full border bg-transparent px-2 py-0.5 text-xs ${STATUS_TONE[status]}`} value={series.status ?? 'active'} disabled={status === 'archived'} aria-label={`Status of ${series.title}`} onChange={(event) => { void update(series.id, (entry) => setStatus(entry, event.target.value as SeriesStatus)); }}>{status === 'archived' && <option value="active">archived</option>}<option value="active">active</option><option value="paused">paused</option><option value="finished">finished</option></select></div>
                <p className="text-xs text-fg">{stats.seasons} {stats.seasons === 1 ? 'season' : 'seasons'} · {stats.episodes.toLocaleString()} {stats.episodes === 1 ? 'episode' : 'episodes'} · {stats.filmed} filmed</p>
                <div className="h-2 overflow-hidden rounded-full border border-line bg-surface" role="progressbar" aria-valuenow={stats.percent} aria-valuemin={0} aria-valuemax={100} aria-label="Episodes filmed"><div className="h-full bg-accent" style={{ width: `${stats.percent}%` }} /></div>
                <p className="text-[11px] text-fg-muted">Saved {new Date(series.updatedAt || series.createdAt).toLocaleDateString()}</p>
                <div className="flex flex-wrap gap-1">
                  <button type="button" className="app-button app-secondary" onClick={() => open(series.id)}>Open</button>
                  <button type="button" className="app-button app-quiet" onClick={() => { void rename(series); }}>Rename</button>
                  <button type="button" className="app-button app-quiet" onClick={() => { void run(async () => { await save(duplicateSeries(series, new Date().toISOString())); notify(`Copied as "${series.title} copy". Project folders were not copied.`, { tone: 'success' }); }); }}>Duplicate</button>
                  <button type="button" className="app-button app-quiet" onClick={() => { void update(series.id, (entry) => (entry.archivedAt ? unarchiveSeries(entry) : archiveSeries(entry, new Date().toISOString()))); }}>{series.archivedAt ? 'Unarchive' : 'Archive'}</button>
                  <button type="button" className="app-button app-quiet" onClick={() => saveFile(packageName([series]), exportPackage(series))}>Export</button>
                  <button type="button" className="app-button app-quiet text-danger" onClick={() => { void remove(series); }}>Delete</button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
