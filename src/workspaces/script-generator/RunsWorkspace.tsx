import React, { useMemo, useState } from 'react';
import { formatDayTime } from '../../utils/formatDay';
import { confirmAction, notify } from '../../services/appDialogs';
import { getPipelineTextAvailability } from '../../services/pipelineTextService';
import { askDescription, choicesOf, runFromDescription } from '../../scriptgen/describeFilm.ts';
import { createRun } from '../../scriptgen/brief.ts';
import { DuplicateIcon, TrashIcon } from '../../components/icons';
import { RESEARCH_MODE_LABELS, defaultResearchMode, type ResearchMode } from '../../scriptgen/research.ts';
import { contextForRun } from '../../scriptgen/checker/index.ts';
import { RUN_STATES, checkText, duplicateRun, filterRuns, importedText, nicheName, runCheck, stepLabel, stepReached, type RunState } from '../../scriptgen/runList.ts';
import { setCurrentRunId } from './currentRun';
import { getScriptGenStore, notifyLibraryChanged, useLibrary } from './useLibrary';
import { StatusLine } from './StatusLine';
import { ActionBar } from '../../components/calm/CalmParts';
import '../generatorsCalm.css';
import '../calmBodiesH.css';

type Props = { onOpenWizard: () => void };

const ScriptGeneratorRunsWorkspace: React.FC<Props> = ({ onOpenWizard }) => {
  const library = useLibrary();
  const [creating, setCreating] = useState(false);
  const [topic, setTopic] = useState('');
  const [nicheId, setNicheId] = useState('General');
  const [mode, setMode] = useState<'step-by-step' | 'run-all'>('step-by-step');
  const [researchChoice, setResearchChoice] = useState<ResearchMode | ''>('');
  const [description, setDescription] = useState('');
  const [describing, setDescribing] = useState(false);
  const [describeError, setDescribeError] = useState('');
  const researchMode: ResearchMode = researchChoice || defaultResearchMode(nicheId);
  const [search, setSearch] = useState('');
  const [nicheFilter, setNicheFilter] = useState('all');
  const [stateFilter, setStateFilter] = useState<RunState | 'all'>('all');
  const all = useMemo(() => [...library.runs].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [library.runs]);
  const runs = useMemo(() => filterRuns(all, { search, niche: nicheFilter, state: stateFilter }), [all, search, nicheFilter, stateFilter]);
  const checks = useMemo(() => new Map(runs.map((run) => [run.id, runCheck(run, contextForRun(run, library))])), [runs, library]);
  const nicheNames = useMemo(() => [...new Set(all.map((run) => run.brief.niche || 'General'))].sort(), [all]);

  const start = async () => {
    if (!topic.trim()) return;
    const run = { ...createRun(topic, nicheId, mode, { niches: library.niches, structures: library.structures, styles: library.styles, frameRules: library.settings.frameRules }), researchMode };
    await getScriptGenStore().runs.put(run);
    setCurrentRunId(run.id);
    notifyLibraryChanged();
    setCreating(false); setTopic(''); setResearchChoice('');
    onOpenWizard();
  };
  /** Reads the written description with the model and starts a run from it; the brief opens with a card that says what was understood. */
  const startFromDescription = async () => {
    const text = description.trim();
    if (!text) return;
    setDescribing(true); setDescribeError('');
    try {
      const { askStructuredJson } = await import('../../services/scriptWriterAsk');
      const lib = { niches: library.niches, structures: library.structures, styles: library.styles, frameRules: library.settings.frameRules };
      const found = await askDescription(askStructuredJson, text, choicesOf({ niches: library.niches, styles: library.styles, extras: library.extras }), { styles: library.styles, variations: library.settings.variations });
      const run = runFromDescription(text, found, lib, library.settings, { approvalMode: mode, researchMode: researchChoice });
      await getScriptGenStore().runs.put(run);
      setCurrentRunId(run.id);
      notifyLibraryChanged();
      setCreating(false); setTopic(''); setDescription(''); setResearchChoice('');
      notify(`Started from your description. ${found.understood.length} thing${found.understood.length === 1 ? '' : 's'} understood; the brief shows which.`, { tone: 'info' });
      onOpenWizard();
    } catch (error) {
      setDescribeError(error instanceof Error ? error.message : String(error));
    } finally { setDescribing(false); }
  };
  const textModel = getPipelineTextAvailability();
  const open = (id: string) => { setCurrentRunId(id); onOpenWizard(); };
  const copy = async (id: string) => {
    const original = library.runs.find((run) => run.id === id);
    if (!original) return;
    await getScriptGenStore().runs.put(duplicateRun(original));
    notifyLibraryChanged();
  };
  const remove = async (id: string, name: string) => {
    if (!await confirmAction(`Delete the run "${name}"? Its brief is deleted with it.`, { title: 'Delete run', confirmLabel: 'Delete', danger: true })) return;
    await getScriptGenStore().runs.remove(id);
    notifyLibraryChanged();
  };

  return (
    <div className="sg-page">
      <ActionBar title="Script Generator runs" hint="One run is one film: the brief, the research, the bible, the script and the shots, the check, the extras and the import into a project. Open a run to carry on where it stopped.">
        <button type="button" className="app-button app-primary" onClick={() => setCreating(true)}>New run</button>
      </ActionBar>
      {library.loaded && library.niches.length === 0 && <p className="sg-notice" role="status">The Library has no niches yet. You can still start a run with the niche General, or import the old folder in Generator settings first.</p>}
      {creating && (
        <section className="sg-card" aria-label="New run">
          <h2>New run</h2>
          <label className="sg-field sg-field--wide"><span className="sg-field__label">Topic</span>
            <textarea className="sg-input sg-textarea" rows={2} autoFocus placeholder="For example: Why kites fly on Makar Sankranti" value={topic} onChange={(event) => setTopic(event.target.value)} />
          </label>
          <label className="sg-field sg-field--wide"><span className="sg-field__label">Or describe the film in your own words</span>
            <textarea className="sg-input sg-textarea" rows={4} aria-label="Describe your film" placeholder="A 90 second vertical cartoon about a shy hedgehog hosting a forest party, girl's voice, 1080p, no niche rules, TikTok and YouTube Shorts posts, run everything" value={description} onChange={(event) => setDescription(event.target.value)} />
            <span className="sg-hint">Say whatever you know: the topic, niche, length, seconds per shot, aspect ratio, video and picture size, voice, look, card lengths, extras, whether to use the niche rules, and Run all. What you leave out comes from the niche's default setup. The brief opens so you can check it.</span>
            <span className="sg-example">Example: A 2 minute 3D family cartoon about a little robot gardener and a lost firefly, 16:9, 1080p, 8 second shots, warm tone, narrator plus characters, YouTube Shorts and TikTok posts.</span>
          </label>
          {describeError && <p className="sg-warning" role="alert">{describeError}</p>}
          <div className="sg-actions"><button type="button" className="app-button app-primary" disabled={!description.trim() || describing || !textModel.available} title={textModel.available ? 'Read the description and start the brief' : textModel.reason} onClick={() => { void startFromDescription(); }}>{describing ? 'Reading your description…' : 'Start from the description'}</button></div>
          <div className="sg-grid">
            <label className="sg-field"><span className="sg-field__label">Niche</span>
              <select className="sg-input" value={nicheId} onChange={(event) => { setNicheId(event.target.value); setResearchChoice(''); }}>
                <option value="General">General (no niche rules)</option>
                {library.niches.map((niche) => <option key={niche.id} value={niche.id}>{niche.name}</option>)}
              </select>
            </label>
            <label className="sg-field"><span className="sg-field__label">Research</span>
              <select className="sg-input" aria-label="Research" value={researchMode} onChange={(event) => setResearchChoice(event.target.value as ResearchMode)}>
                {(['full', 'light', 'none'] as ResearchMode[]).map((entry) => <option key={entry} value={entry}>{RESEARCH_MODE_LABELS[entry]}{entry === defaultResearchMode(nicheId) ? ' (the niche default)' : ''}</option>)}
              </select>
            </label>
            <fieldset className="sg-field"><legend className="sg-field__label">Approval</legend>
              <label className="sg-chip"><input type="radio" name="approval" checked={mode === 'step-by-step'} onChange={() => setMode('step-by-step')} /> Stop after each step</label>
              <label className="sg-chip" title="The app's model goes through the steps by itself. With full research it stops at the research sources, because you have to open and tick each one; with light or no research it does not."><input type="radio" name="approval" checked={mode === 'run-all'} onChange={() => setMode('run-all')} /> Run all (the model goes through the steps{researchMode === 'full' ? '; it stops at the research sources for you to tick' : ''})</label>
            </fieldset>
          </div>
          <div className="sg-actions">
            <button type="button" className="app-button app-secondary" onClick={() => setCreating(false)}>Cancel</button>
            <button type="button" className="app-button app-primary" disabled={!topic.trim()} onClick={() => { void start(); }}>Start the brief</button>
          </div>
        </section>
      )}
      <div className="sg-page__body">
        {library.loaded && all.length === 0 && !creating && <p className="sg-hint">No runs yet. Press New run to start one.</p>}
        {all.length > 0 && (
          <>
            <div className="sg-grid" role="search" aria-label="Filter the runs">
              <label className="sg-field"><span className="sg-field__label">Search</span>
                <input className="sg-input" type="search" placeholder="Name or topic" value={search} onChange={(event) => setSearch(event.target.value)} />
              </label>
              <label className="sg-field"><span className="sg-field__label">Niche</span>
                <select className="sg-input" value={nicheFilter} onChange={(event) => setNicheFilter(event.target.value)}>
                  <option value="all">All</option>
                  {nicheNames.map((name) => <option key={name} value={name}>{nicheName(library.niches, name)}</option>)}
                </select>
              </label>
              <label className="sg-field"><span className="sg-field__label">State</span>
                <select className="sg-input" value={stateFilter} onChange={(event) => setStateFilter(event.target.value as RunState | 'all')}>
                  <option value="all">All</option>
                  {RUN_STATES.map((state) => <option key={state.key} value={state.key}>{state.label}</option>)}
                </select>
              </label>
            </div>
            {runs.length === 0 ? <p className="sg-hint">No run matches the filters.</p> : (
              <div className="sg-table-wrap">
                <table className="sg-table sg-runs">
                  <thead><tr><th>Run</th><th>Niche</th><th>Planned</th><th>Step reached</th><th>Check</th><th>Imported</th><th>Changed</th><th aria-label="Actions" /></tr></thead>
                  <tbody>
                    {runs.map((run) => (
                      <tr key={run.id}>
                        <td><button type="button" className="sg-link" onClick={() => open(run.id)}>{run.name}</button></td>
                        <td>{nicheName(library.niches, run.brief.niche)}</td>
                        <td>{run.brief.lengthSeconds ? `${run.brief.lengthSeconds} s` : ''}</td>
                        <td>{stepReached(run.approved) ? `${stepReached(run.approved)}. ` : ''}{stepLabel(run.approved, Boolean(run.script?.approved))}</td>
                        <td>{checkText(checks.get(run.id) ?? null)}</td>
                        <td>{importedText(run)}</td>
                        <td>{formatDayTime(run.updatedAt)}</td>
                        <td className="sg-row-actions">
                          <button type="button" className="app-button app-secondary" onClick={() => open(run.id)}>Open</button>
                          <button type="button" className="app-icon-button sg-icon-btn" aria-label={`Duplicate ${run.name}`} title="Duplicate" onClick={() => { void copy(run.id); }}><DuplicateIcon className="sg-icon-btn__icon" /></button>
                          <button type="button" className="app-icon-button sg-icon-btn sg-icon-btn--danger" aria-label={`Delete ${run.name}`} title="Delete" onClick={() => { void remove(run.id, run.name); }}><TrashIcon className="sg-icon-btn__icon" /></button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>
      <StatusLine library={library} />
    </div>
  );
};

export default ScriptGeneratorRunsWorkspace;
