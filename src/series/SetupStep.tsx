/** Step 0: the defaults every new episode project starts with (plan 108, stage 2). Same fields and words as the project Setup page. */
import React, { useMemo } from 'react';
import { confirmAction, notify } from '../services/appDialogs';
import { DraftInput } from '../components/DraftBoxes';
import { convertSeriesMode } from './auteurMode';
import { FILMING_VIDEO_MODELS, REFERENCE_MODEL_LABELS } from '../workspaces/project-hub/modelCatalogs';
import type { StepProps } from './SeriesBuilder';
import { episodeFolderName, patternSeparatesEpisodes } from './sendEpisode';
import { Panel, useTextModel } from './seriesUi';
import { cleanSetup, SETUP_DEFAULTS, SETUP_FIELDS, SETUP_GROUPS, setSetupValue, setupSource, setupToProject, type SetupField } from './setupMap';
import { SCRIPT_MODES, type ScriptMode, type SeriesSetup } from './typesExtra';
import { getSeriesStore } from './useSeries';

/** The series store answers late, so typed boxes keep their own text and save after a short pause (audit F-0079). */
const PAUSE = 700;
const DEFAULTS_KEY = 'series_setup_defaults_v1';
const readDefaults = (): SeriesSetup => { try { return cleanSetup(JSON.parse(localStorage.getItem(DEFAULTS_KEY) || '{}')); } catch { return {}; } };
const SOURCE_NAME = { series: 'from series', you: 'from you', project: 'set here', episode: 'episode' } as const;

const Control: React.FC<{ field: SetupField; value: unknown; onSet: (value: string | number | boolean | undefined) => void; models: string[] }> = ({ field, value, onSet, models }) => {
  const id = `series-setup-${field.key}`;
  const fallback = (SETUP_DEFAULTS as Record<string, unknown>)[field.key];
  const shown = value ?? fallback;
  if (field.kind === 'switch') return <label className="inline-flex items-center gap-2 text-sm"><input id={id} type="checkbox" checked={Boolean(shown)} onChange={(event) => onSet(event.target.checked)} />{shown ? 'On' : 'Off'}</label>;
  if (field.kind === 'number') return <DraftInput id={id} type="number" min={0} delay={PAUSE} className="app-input w-full text-sm" value={value as number | undefined} format={(entry) => (entry === undefined ? '' : String(entry))} parse={(text) => (text === '' ? undefined : Number(text))} same={(text, entry) => (entry === undefined ? text === '' : text !== '' && Number(text) === entry)} placeholder={String(fallback ?? '')} onChange={onSet} />;
  if (field.kind === 'select') return <select id={id} className="app-select w-full text-sm" value={String(shown ?? '')} onChange={(event) => onSet(event.target.value)}>{field.options!.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>;
  const list = models.length ? `${id}-list` : undefined;
  return <><DraftInput id={id} list={list} delay={PAUSE} className="app-input w-full text-sm" value={String(value ?? '')} placeholder="Follows the app" onChange={(text) => onSet(text || undefined)} />{list && <datalist id={list}>{models.map((model) => <option key={model} value={model} />)}</datalist>}</>;
};

export const SetupStep: React.FC<StepProps> = ({ series, change, project }) => {
  const browse = async () => { const folder = await project?.pickFolder?.(); if (folder) await change((entry) => ({ ...entry, folder })); };
  const setup = series.setup ?? {};
  const text = useTextModel();
  const [progress, setProgress] = React.useState('');
  const changeMode = async (mode: ScriptMode) => {
    if (mode === series.scriptMode) return;
    const toOrFromAuteur = mode === 'auteur' || series.scriptMode === 'auteur';
    const withScript = series.seasons.reduce((sum, season) => sum + season.episodes.filter((episode) => episode.script.trim() || episode.plainBackup).length, 0);
    if (toOrFromAuteur && withScript > 0 && !(await confirmAction(mode === 'auteur' ? `${withScript} ${withScript === 1 ? 'episode is' : 'episodes are'} turned into Auteur Scripts with the text model (one question each, the price is shown on the buttons of the writer pages). Every episode keeps its plain text as a version. If one cannot be converted nothing changes.` : `${withScript} ${withScript === 1 ? 'episode goes' : 'episodes go'} back to the plain text kept when the series moved to Auteur. An episode with no kept plain text stops the change.`, { title: 'Change the script mode', confirmLabel: 'Change it' }))) return;
    if (!toOrFromAuteur || withScript === 0) { await change((entry) => ({ ...entry, scriptMode: mode })); return; }
    let result: Awaited<ReturnType<typeof convertSeriesMode>> | null = null;
    await text.run('Convert the episodes', async (ask) => { result = await convertSeriesMode(series, mode, ask, new Date().toISOString(), (done, total) => setProgress(`${done} of ${total} episodes`)); });
    setProgress('');
    if (!result) return;
    const done = result as Awaited<ReturnType<typeof convertSeriesMode>>;
    if (done.ok === true) { await change(() => done.series); notify(`Script mode changed. ${done.converted} ${done.converted === 1 ? 'episode' : 'episodes'} converted.`, { tone: 'success' }); } else notify(`Nothing was changed. ${done.errors.join(' ')}`, { tone: 'warning' });
  };
  const models = useMemo(() => ({ imageModel: Object.keys(REFERENCE_MODEL_LABELS), videoModel: [...FILMING_VIDEO_MODELS] as string[] }), []);
  const set = (key: SetupField['key'], value: string | number | boolean | undefined) => {
    void change((entry) => {
      const next = setSetupValue(entry.setup, key, value);
      return { ...entry, setup: next, ...(key === 'language' && typeof value === 'string' ? { language: value } : {}), ...(key === 'episodeMinutes' && typeof value === 'number' && value > 0 ? { episodeSeconds: Math.round(value * 60) } : {}) };
    });
  };
  const preview = setupToProject(setup);
  const rows = SETUP_FIELDS.filter((field) => setup[field.key] !== undefined);
  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-4">
        <Panel title="Script format">
          <div className="space-y-2" role="radiogroup" aria-label="Script mode">
            {SCRIPT_MODES.map((mode) => (
              <label key={mode.id} className="flex cursor-pointer items-start gap-2 text-sm">
                <input type="radio" name="series-script-mode" checked={series.scriptMode === mode.id} disabled={Boolean(text.busy)} onChange={() => { void changeMode(mode.id as ScriptMode); }} />
                <span><span className="font-medium text-fg">{mode.name}</span><span className="block text-xs text-fg-muted">{mode.about}</span></span>
              </label>
            ))}
          </div>
          {text.busy && <p className="text-xs text-accent" role="status">Converting the episodes{progress ? `: ${progress}` : ''}...</p>}
          <p className="text-xs text-fg-muted">The mode belongs to the whole series: part markers, the continuity check and the footage sync read the script text, and one series uses one format. Changing it later asks first, and every episode keeps its old text as a version.</p>
        </Panel>
        {SETUP_GROUPS.map((group) => (
          <Panel key={group} title={group}>
            <div className="grid gap-3 md:grid-cols-2">
              {SETUP_FIELDS.filter((field) => field.group === group).map((field) => {
                const source = setupSource(field.key, series);
                return (
                  <div key={field.key} className="min-w-0 text-xs text-fg-muted">
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <label htmlFor={`series-setup-${field.key}`}>{field.label}</label>
                      <span className="flex items-center gap-1"><span className="rounded-full border border-line px-2 text-[11px]">{SOURCE_NAME[source]}</span>{source === 'series' && <button type="button" className="app-button app-quiet text-[11px]" onClick={() => set(field.key, undefined)} aria-label={`Follow my defaults for ${field.label}`}>Reset</button>}</span>
                    </div>
                    <Control key={series.id} field={field} value={setup[field.key]} onSet={(value) => set(field.key, value)} models={field.key === 'imageModel' ? models.imageModel : field.key === 'videoModel' ? models.videoModel : []} />
                    <span className="mt-1 block text-[11px]">{field.hint}</span>
                  </div>
                );
              })}
            </div>
          </Panel>
        ))}
        <Panel title="Folder for the episode projects">
          <div className="grid gap-3 md:grid-cols-2">
            <div className="flex items-end gap-2"><label className="block min-w-0 flex-1 text-xs text-fg-muted">Series folder<DraftInput key={series.id} delay={PAUSE} className="app-input mt-1 w-full text-sm text-fg" value={series.folder ?? ''} placeholder="Chosen when you send the first episode" onChange={(folder) => { void change((entry) => ({ ...entry, folder: folder || undefined })); }} /></label>{project?.pickFolder && <button type="button" className="app-button app-secondary" onClick={() => { void browse(); }}>Browse</button>}</div>
            <label className="block text-xs text-fg-muted">Folder name<DraftInput key={series.id} delay={PAUSE} className="app-input mt-1 w-full text-sm text-fg" value={series.folderPattern ?? ''} placeholder="S{season}E{episode} - {title}" onChange={(folderPattern) => { void change((entry) => ({ ...entry, folderPattern: folderPattern || undefined })); }} /></label>
          </div>
          <p className="text-xs text-fg-muted">"Send episode" makes the project inside the series folder with this name. You can still choose another folder for one episode.</p>
          {series.folderPattern?.trim() && !patternSeparatesEpisodes(series.folderPattern) && <p className="text-xs text-warn" role="alert">This name has no {'{season}'}, {'{episode}'} or {'{title}'}, so every episode would get the same folder. The season and episode number are added to the end for you.</p>}
          {series.seasons[0]?.episodes[0] && <p className="text-xs text-fg-muted">Episode 1 goes to: {episodeFolderName(series, series.seasons[0].episodes[0].id)}</p>}
        </Panel>
      </div>
      <aside className="min-w-0 space-y-4 xl:sticky xl:top-2">
        <Panel title="A new episode project starts with">
          {rows.length === 0 && <p className="text-xs text-fg-muted">Nothing is set here, so a new project follows the app and your own defaults.</p>}
          <dl className="space-y-1 text-xs">
            {rows.map((field) => <div key={field.key} className="flex justify-between gap-2"><dt className="text-fg-muted">{field.label}</dt><dd className="min-w-0 break-words text-right text-fg">{typeof setup[field.key] === 'boolean' ? (setup[field.key] ? 'On' : 'Off') : String(setup[field.key])}</dd></div>)}
          </dl>
          {rows.length > 0 && <p className="text-[11px] text-fg-muted">They go into: {[...new Set(rows.map((field) => field.goesTo))].join(', ')}. {Object.keys(preview.hub).length + Object.keys(preview.setup).length + Object.keys(preview.bible).length + (preview.musicSource ? 1 : 0) + (preview.narratorRule ? 1 : 0)} saved fields of a project.</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className="app-button app-secondary" onClick={() => { try { localStorage.setItem(DEFAULTS_KEY, JSON.stringify(cleanSetup(setup))); notify('Saved as your defaults for new series.', { tone: 'success' }); } catch { notify('Your defaults could not be saved.', { tone: 'error' }); } }}>Save as my defaults</button>
            <button type="button" className="app-button app-secondary" onClick={() => { const mine = readDefaults(); if (!Object.keys(mine).length) { notify('You have not saved any defaults yet.', { tone: 'warning' }); return; } void change((entry) => ({ ...entry, setup: { ...mine, ...(entry.setup ?? {}) } })); notify('Your defaults fill the fields that are empty here.', { tone: 'success' }); }}>Use my defaults</button>
            <CopyFrom seriesId={series.id} onCopy={(from) => { void change((entry) => ({ ...entry, setup: { ...from } })); }} />
          </div>
        </Panel>
      </aside>
    </div>
  );
};

const CopyFrom: React.FC<{ seriesId: string; onCopy: (setup: SeriesSetup) => void }> = ({ seriesId, onCopy }) => {
  const [others, setOthers] = React.useState<Array<{ id: string; title: string; setup: SeriesSetup }>>([]);
  React.useEffect(() => { void getSeriesStore().list().then((all) => setOthers(all.filter((entry) => entry.id !== seriesId && entry.setup).map((entry) => ({ id: entry.id, title: entry.title, setup: entry.setup! })))).catch(() => setOthers([])); }, [seriesId]);
  if (!others.length) return null;
  return <select className="app-select text-sm" aria-label="Copy the setup of another series" value="" onChange={(event) => { const found = others.find((entry) => entry.id === event.target.value); if (found) onCopy(found.setup); }}><option value="">Copy from another series</option>{others.map((entry) => <option key={entry.id} value={entry.id}>{entry.title}</option>)}</select>;
};
