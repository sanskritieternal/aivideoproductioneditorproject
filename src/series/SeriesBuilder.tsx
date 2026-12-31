/** The micro drama series builder (plan 103, ADD-05): story, cast and world, season grid, episodes and review. */
import React, { useMemo, useRef, useState } from 'react';
import type { ReferenceItem, ReviewData, ShotPrompt, StoryBible, Workspace } from '../types';
import { EmptyState } from '../components/calm/CalmParts';
import { confirmAction, notify, promptText } from '../services/appDialogs';
import { CastStep } from './CastStep';
import { EpisodePanel } from './EpisodePanel';
import { EpisodesStep } from './EpisodesStep';
import { ReviewStep } from './ReviewStep';
import { AfterEpisodeStep } from './AfterEpisodeStep';
import { CastTimeStep } from './CastTimeStep';
import { PublishStep } from './PublishStep';
import { RecapStep } from './RecapStep';
import { SeasonRunStep } from './SeasonRunStep';
import { applyStagesToProject, stagesUsedBy } from './stageGlue';
import type { SeriesProjectExtras } from './projectExtras';
import { EMPTY_CHOREOGRAPHY_STATE } from '../choreography/types';
import { SeasonStep } from './SeasonStep';
import { resolveSetup } from './setupMap';
import { SetupStep } from './SetupStep';
import { WorldStep } from './WorldStep';
import { genreCard } from './genreCards';
import { languageName } from './seriesAi';
import { findEpisode, newId, newSeries, seriesFromProject } from './series';
import { buildEpisodeProject, chooseEpisodeFolder, episodeProjectName, isOpenEpisode, makeFinal, recordFinal, recordSend, refreshLocks, sendProblem } from './sendEpisode';
import { saveFile } from './seriesUi';
import { refreshStoryText } from './storyText';
import { mergeSlice } from './worldbook';
import { StoryStep } from './StoryStep';
import { backupName, makeBackup, parseBackup, restoreBackup } from './store';
import type { Series } from './types';
import { getSeriesStore, notifySeriesChanged, useSeries } from './useSeries';
import { writeProjectHubUiPrefs } from '../workspaces/project-hub/hubPrefs';
import { changeProjectMusicSource } from '../services/musicSource';
import { seriesShape } from './seriesShape';

type ProjectState = { storyBible: StoryBible; references: ReferenceItem[]; shotPrompts: ShotPrompt[] };
export type SeriesProject = SeriesProjectExtras & {
  /** The folder of the open project. */
  path: string | null;
  pickFolder?: () => Promise<string | null | undefined>;
  /** The app's own New project: it saves the open project first and refuses a folder that already holds one. Null = not made. */
  createNew?: (folder: string, name: string) => Promise<ProjectState | null>;
  /** The app's own Open project, which also saves the open one first. */
  open?: (folder: string, options?: { stay?: boolean }) => Promise<unknown>;
  apply: (next: ProjectState) => void;
  show: (page: Workspace, area?: 'script' | 'storyboard' | 'filming') => void;
  /** Opens Swap character with the clip of this shot; the result becomes a take of it. */
  swapClip?: (shot: ShotPrompt) => void;
  /** The app's autonomous run for saved projects (the Projects page "Run autonomous"). Resolves when it ends. */
  runAutonomous?: (paths: string[], budget?: number) => Promise<{ ok: boolean; message?: string } | void>;
  /** Puts a shot list into an episode project that is not open, without opening it. */
  writeShots?: (path: string, shots: ShotPrompt[]) => Promise<void>;
  /** Saves the open project and opens this one again, without leaving the page. */
  returnTo?: (path: string) => Promise<void>;
  /** The held state of the app's autonomous run, so the Season run page can show why it waits and press Resume or Stop (APP-1149). */
  autonomous?: { held: () => string | null; resume: () => void; stop: () => void };
  /** The newest state of the open project, read from the app (not from the props of a page that may be left). */
  state?: () => { storyBible: StoryBible; references: ReferenceItem[]; shotPrompts: ShotPrompt[]; path: string | null } | null;
};
export type SeriesPageProps = ProjectState & {
  setStoryBible: React.Dispatch<React.SetStateAction<StoryBible>>;
  setReferences: React.Dispatch<React.SetStateAction<ReferenceItem[]>>;
  setShotPrompts: React.Dispatch<React.SetStateAction<ShotPrompt[]>>;
  setReviewData?: React.Dispatch<React.SetStateAction<ReviewData>>;
  project?: SeriesProject;
  /** The Series page: back to the list, and the step to start on. */
  onList?: () => void;
  initialStep?: string;
};
/** What every step gets. `change` reads the newest saved series, changes it and saves it. */
export type StepProps = SeriesPageProps & {
  series: Series;
  change: (work: (series: Series) => Series) => Promise<Series | null>;
  episodeId: string;
  pick: (episodeId: string) => void;
  goTo: (step: StepId) => void;
  actions: { send: (episodeId: string, options?: { stay?: boolean; otherFolder?: boolean }) => Promise<void>; makeFinal: () => Promise<void>; updateOpen: () => Promise<void>; openLast: (episodeId: string) => Promise<void> };
  sending: boolean;
};

const STEPS = [{ id: 'setup', name: '0. Setup' }, { id: 'story', name: '1. Story' }, { id: 'cast', name: '2. Cast' }, { id: 'world', name: '3. World' }, { id: 'season', name: '4. Season grid' }, { id: 'episodes', name: '5. Episodes' }, { id: 'review', name: '6. Review' }, { id: 'after', name: '7. After the episode' }, { id: 'recap', name: '8. Recap and packaging' }, { id: 'run', name: '9. Season run' }, { id: 'publish', name: '10. Publishing and cost' }, { id: 'cast-time', name: '11. Cast over time' }] as const;
export type StepId = (typeof STEPS)[number]['id'];

export const SeriesBuilder: React.FC<SeriesPageProps> = (props) => {
  const { storyBible, setStoryBible, references, setReferences, project } = props;
  const { loaded, error, all, series, open, savedOnDisk } = useSeries();
  const [step, setStep] = useState<StepId>(() => (STEPS.some((entry) => entry.id === props.initialStep) ? (props.initialStep as StepId) : 'story'));
  const [picked, setPicked] = useState('');
  const [sending, setSending] = useState(false);
  const [menu, setMenu] = useState(false);
  const restoreInput = useRef<HTMLInputElement>(null);

  const episodes = useMemo(() => series?.seasons.flatMap((season) => season.episodes) ?? [], [series]);
  const linked = series && storyBible.seriesEpisode?.seriesId === series.id ? storyBible.seriesEpisode.episodeId : '';
  const episodeId = episodes.find((episode) => episode.id === picked)?.id ?? episodes.find((episode) => episode.id === linked)?.id ?? episodes[0]?.id ?? '';
  const found = series && episodeId ? findEpisode(series, episodeId) : null;

  const say = (problem: unknown) => notify(problem instanceof Error ? problem.message : String(problem), { tone: 'error' });
  const change: StepProps['change'] = async (work) => {
    if (!series) return null;
    try { const saved = await getSeriesStore().update(series.id, work); notifySeriesChanged(); return saved; } catch (problem) { say(problem); return null; }
  };
  const add = async (made: Series) => {
    try { await getSeriesStore().save(made); notifySeriesChanged(); open(made.id); setStep('story'); setPicked(''); } catch (problem) { say(problem); }
  };
  const start = async () => {
    const title = await promptText('What is the series called?', { title: 'New series', confirmLabel: 'Make it' });
    if (title?.trim()) await add(newSeries(title));
  };
  const remove = async () => {
    if (!series || !(await confirmAction(`Delete the series "${series.title}"? Its episodes, cast and season grid are deleted from this computer. Projects made from it stay. Save a backup first if you may need it.`, { confirmLabel: 'Delete the series', danger: true }))) return;
    try { await getSeriesStore().remove(series.id); notifySeriesChanged(); } catch (problem) { say(problem); }
  };
  const restore = async (file: File | undefined) => {
    if (!file) return;
    try {
      const result = await restoreBackup(getSeriesStore(), parseBackup(await file.text()), () => newId('series'));
      notifySeriesChanged();
      notify(`Backup read: ${result.added} added, ${result.copies} added as a copy because the one here is different, ${result.same} already here.`, { tone: 'success' });
    } catch (problem) { say(problem); }
  };

  const actions: StepProps['actions'] = {
    send: async (id, options) => {
      if (!series || sending) return;
      const fresh = await change((entry) => entry);
      if (!fresh) return;
      const problem = sendProblem(fresh, id);
      if (problem) { notify(problem, { tone: 'warning' }); return; }
      if (!project?.createNew || !project.pickFolder) { notify('Making a project needs the desktop app, which picks the folder and saves it.', { tone: 'warning' }); return; }
      setSending(true);
      try {
        const chosen = await chooseEpisodeFolder(fresh, id, project.pickFolder, { other: options?.otherFolder });
        if (!chosen) return;
        const { folder, seriesFolder } = chosen;
        // Chosen once: the next episode gets its own folder inside the same series folder (audit F-0074).
        if (seriesFolder) await change((entry) => ({ ...entry, folder: seriesFolder }));
        const name = episodeProjectName(fresh, id);
        const empty = await project.createNew(folder, name);
        if (!empty) return;
        const now = new Date().toISOString();
        const made = buildEpisodeProject(fresh, id, empty.storyBible, now);
        // The stages and camera scores of the places this episode uses go into the new project (plan 108, stage 8).
        const episodeNow = findEpisode(fresh, id)!.episode;
        const glue = stagesUsedBy(fresh, episodeNow).length && project.stage?.apply ? applyStagesToProject(fresh, episodeNow, { setDesign: null, choreography: EMPTY_CHOREOGRAPHY_STATE }) : null;
        if (glue && made.storyBible.seriesEpisode) made.storyBible.seriesEpisode = { ...made.storyBible.seriesEpisode, stages: glue.stageIds };
        project.apply(made);
        if (glue) {
          project.stage!.apply!({ setDesign: glue.project.setDesign, choreography: glue.project.choreography, appliedMark: glue.project.appliedMark, sceneApplied: Boolean(glue.project.setDesign), scoresAdded: glue.scoresAdded, note: glue.notes.join(' ') });
          if (glue.notes.length) notify(glue.notes.join(' '), { tone: 'success' });
        }
        if (made.setup.musicSource) changeProjectMusicSource(made.setup.musicSource);
        writeProjectHubUiPrefs(folder.trim().toLowerCase(), { ...made.setup.hub, ...(Object.keys(made.setup.setup).length ? { setup: made.setup.setup } : {}) } as Parameters<typeof writeProjectHubUiPrefs>[1]);
        await change((entry) => recordSend(entry, id, { path: folder, name }, now));
        const shape = resolveSetup(fresh, findEpisode(fresh, id)?.episode);
        notify(`"${name}" is a new project now: ${seriesShape(fresh, findEpisode(fresh, id)?.episode).format}, ${shape.videoResolution ?? '480p'} draft. The project that was open was saved first.`, { tone: 'success' });
        // A season run stays on the Series page; one episode sent by hand goes to its script.
        if (!options?.stay) project.show('PROJECT', 'script');
      } catch (problemHere) { say(problemHere); } finally { setSending(false); }
    },
    makeFinal: async () => {
      if (!series || !project || !storyBible.seriesEpisode) return;
      if (!(await confirmAction('Set the open project to 1080p for the final? The draft clips stay as takes. Nothing is filmed until you press Film, and the price is shown there.', { title: 'Make the final', confirmLabel: 'Set to 1080p' }))) return;
      setStoryBible((now) => makeFinal(now));
      await change((entry) => recordFinal(entry, storyBible.seriesEpisode!.episodeId));
      project.show('PROJECT', 'filming');
    },
    updateOpen: async () => {
      const fresh = await change((entry) => entry);
      if (!fresh) return;
      // Each part starts from its newest state, so a picture or clip that finished meanwhile stays.
      // The world entries of the episode are merged in: what the owner edited in the project stays, and the link keeps the new slice and story so far.
      setStoryBible((now) => {
        const next = refreshLocks(now, [], fresh).storyBible;
        const before = now.seriesEpisode;
        const after = next.seriesEpisode;
        if (!before || !after) return next;
        const merged = after.worldSlice && next.worldbuilding ? mergeSlice(next.worldbuilding, before.worldSlice, after.worldSlice) : next.worldbuilding;
        return { ...next, ...(merged ? { worldbuilding: merged } : {}), plotBeats: refreshStoryText(next.plotBeats, before.storySoFar, after.storySoFar) };
      });
      setReferences((now) => refreshLocks(storyBible, now, fresh).references);
      notify('The fixed words and looks of the series are in the open project now. Its script, shots, pictures and clips were not changed.', { tone: 'success' });
    },
    openLast: async (id) => {
      const last = series && findEpisode(series, id)?.episode.sends.slice(-1)[0];
      if (!last || !project?.open) return;
      if (last.projectPath === project.path) { project.show('PROJECT', 'storyboard'); return; }
      await project.open(last.projectPath);
    },
  };

  if (!loaded) return <p className="text-sm text-fg-muted">Loading...</p>;
  const backupButtons = (
    <>
      <button type="button" className="app-button app-quiet" onClick={() => restoreInput.current?.click()}>Restore a backup</button>
      <input ref={restoreInput} type="file" accept=".json,application/json" className="hidden" aria-label="Backup file" onChange={(event) => { void restore(event.target.files?.[0]); event.target.value = ''; }} />
    </>
  );
  const canCopy = Boolean(storyBible.script?.trim() || storyBible.microdrama?.hook?.trim() || storyBible.microdrama?.escalation?.trim());
  const copyButton = canCopy && <button type="button" className="app-button app-secondary" onClick={() => { void add(seriesFromProject(storyBible, references)); }}>Start from the open project</button>;
  if (!series) {
    return (
      <EmptyState title="No series yet" text="A series holds several episodes with one cast and one world. Each episode becomes its own project.">
        {error && <p className="text-xs text-danger">{error}</p>}
        <div className="mt-3 flex flex-wrap justify-center gap-2"><button type="button" className="app-button app-primary" onClick={() => { void start(); }}>New series</button>{copyButton}{backupButtons}</div>
      </EmptyState>
    );
  }

  const again = Boolean(found?.episode.sends.length);
  const stepProps: StepProps = { ...props, series, change, episodeId, pick: setPicked, goTo: setStep, actions, sending };
  const card = genreCard(series.genreId);
  const side = step === 'season' || step === 'episodes' || step === 'review' || step === 'after' || step === 'recap';
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="break-words text-lg font-semibold text-fg">{series.title}</h2>
          <p className="text-xs text-fg-muted">{[card?.name, languageName(series.language), series.setup?.format ?? '9:16', `${episodes.length} ${episodes.length === 1 ? 'episode' : 'episodes'} of ${series.episodeSeconds >= 120 ? `${Math.round(series.episodeSeconds / 60)} min` : `${series.episodeSeconds} s`}`].filter(Boolean).join(', ')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {props.onList && <button type="button" className="app-button app-quiet" onClick={props.onList}>All series</button>}
          <button type="button" className="app-button app-quiet" aria-expanded={menu} onClick={() => setMenu(!menu)}>Series and backup</button>
          <button type="button" className="app-button app-secondary" onClick={() => setStep('story')}>Import story or script</button>
          {found && <button type="button" className={`app-button ${again ? 'app-secondary' : 'app-primary'}`} disabled={sending} onClick={() => { void actions.send(episodeId); }}>{sending ? 'Making the project...' : again ? `Remake episode ${found.number}` : `Send episode ${found.number} to Project work`}</button>}
        </div>
      </div>
      {error && <p className="text-xs text-danger" role="alert">{error}</p>}
      {!savedOnDisk && <p className="text-xs text-warn">This window has no place to keep series. Save a backup before you close it.</p>}
      {menu && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-panel p-3">
          <label className="text-xs text-fg-muted">Open series <select className="app-select mt-1 text-sm" value={series.id} onChange={(event) => { open(event.target.value); setPicked(''); }}>{all.map((entry) => <option key={entry.id} value={entry.id}>{entry.title}</option>)}</select></label>
          <button type="button" className="app-button app-secondary" onClick={() => { void start(); }}>New series</button>
          {copyButton}
          {found && <button type="button" className="app-button app-secondary" disabled={sending} onClick={() => { void actions.send(episodeId, { otherFolder: true }); }}>Send episode {found.number} to another folder</button>}
          <button type="button" className="app-button app-secondary" onClick={() => saveFile(backupName([series]), makeBackup([series]))}>Save a backup</button>
          {all.length > 1 && <button type="button" className="app-button app-secondary" onClick={() => saveFile(backupName(all), makeBackup(all))}>Save all series</button>}
          {backupButtons}
          <button type="button" className="app-button app-quiet text-danger" onClick={() => { void remove(); }}>Delete the series</button>
        </div>
      )}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Steps of the series">
        {STEPS.map((entry) => <button key={entry.id} type="button" role="tab" aria-selected={step === entry.id} className={`ck-setup__chip${step === entry.id ? ' ck-setup__chip--on' : ''}`} onClick={() => setStep(entry.id)}>{entry.name}</button>)}
      </div>
      <div key={series.id} className={side ? 'grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_310px]' : ''}>
        <div className="min-w-0">
          {step === 'setup' && <SetupStep {...stepProps} />}
          {step === 'story' && <StoryStep {...stepProps} />}
          {step === 'cast' && <CastStep {...stepProps} />}
          {step === 'world' && <WorldStep {...stepProps} />}
          {step === 'season' && <SeasonStep {...stepProps} />}
          {step === 'episodes' && <EpisodesStep {...stepProps} />}
          {step === 'review' && <ReviewStep {...stepProps} />}
          {step === 'after' && <AfterEpisodeStep {...stepProps} />}
          {step === 'recap' && <RecapStep {...stepProps} />}
          {step === 'run' && <SeasonRunStep {...stepProps} />}
          {step === 'publish' && <PublishStep {...stepProps} />}
          {step === 'cast-time' && <CastTimeStep {...stepProps} />}
        </div>
        {side && found && <EpisodePanel {...stepProps} isOpen={isOpenEpisode(storyBible, series, episodeId)} />}
      </div>
    </div>
  );
};
