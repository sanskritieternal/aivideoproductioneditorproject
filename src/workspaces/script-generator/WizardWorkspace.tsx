import React, { useEffect, useMemo, useRef, useState } from 'react';
import { formatDay } from '../../utils/formatDay';
import { confirmAction, notify } from '../../services/appDialogs';
import { describePipelineTextSelection, getPipelineTextAvailability } from '../../services/pipelineTextService';
import {
  BRIEF_FIELDS, SETUP_BRIEF_KEYS, approveBrief, briefIssues, briefToText, lookLineFor, parseNumber, reopenBrief, withBrief, type BriefField, type BriefIssue, type RunLibrary,
} from '../../scriptgen/brief.ts';
import { applyResearchMode } from '../../scriptgen/research.ts';
import { briefExample } from '../../scriptgen/briefExamples.ts';
import { fillBriefWithAi, type AiMode } from '../../scriptgen/briefAi.ts';
import { hasForm } from '../../scriptgen/extraBuilder.ts';
import { extrasValue, isYoutubeId, wantedExtraIds } from '../../scriptgen/extraIds.ts';
import { choicesPanel, type ShotAction } from '../../scriptgen/sidePanel.ts';
import { ChoicesCard, ShotWarningCard } from './SidePanels';
import type { Run } from '../../scriptgen/types.ts';
import { useCurrentRunId } from './currentRun';
import BibleStep from './BibleStep';
import ScriptStep from './ScriptStep';
import ShotsStep from './ShotsStep';
import CheckStep from './CheckStep';
import ExtrasStep from './ExtrasStep';
import ImportStep, { type ProjectArea } from './ImportStep';
import type { ProjectLink } from './projectLink';
import ResearchStep from './ResearchStep';
import { BACKUP_SUFFIX } from '../../scriptgen/backup.ts';
import { channelsOf } from '../../scriptgen/channels.ts';
import { duplicateRun, openingStep } from '../../scriptgen/runList.ts';
import { getScriptGenStore, notifyLibraryChanged, useLibrary } from './useLibrary';
import { StatusLine } from './StatusLine';
import { useAgentRoute } from './AgentRouteNotice';
import RulesCard from './RulesCard';
import ResearchModeCard from './ResearchModeCard';
import FromDescriptionCard from './FromDescriptionCard';
import { useFilmFolder } from './useFilmFolder';
import { mergeDrafted, persistRun, applyRunChange, type RunChange } from './runUpdate';
import RunAllPanel from './RunAllPanel';
import { ActionBar } from '../../components/calm/CalmParts';
import '../generatorsCalm.css';
import '../calmBodiesH.css';

type Props = { onOpenRuns: () => void; /** The open project, for step 7. */ project?: ProjectLink | null; /** Opens the Project page on one of its tabs (step 7, after the import). */ onOpenProject?: (area: ProjectArea) => void };

/** Which part of the Setup card a brief field sits in (the parts of the Project Setup page). */
const SETUP_GROUP: Record<string, 'Clips' | 'Pictures' | 'Voice' | 'Music'> = {
  secondsPerShot: 'Clips', aspectRatio: 'Clips', videoResolution: 'Clips', chainLongShots: 'Clips', imageSize: 'Pictures', narrationLanguage: 'Voice', narratorVoice: 'Voice',
  musicVolume: 'Music', musicDuck: 'Music', musicFadeIn: 'Music', musicFadeOut: 'Music',
};

const STEPS = ['Brief', 'Research', 'Bible', 'Script + shots', 'Check', 'Extras', 'Import'];

const download = (name: string, text: string) => {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url; link.download = name;
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const ScriptGeneratorWizardWorkspace: React.FC<Props> = ({ onOpenRuns, project, onOpenProject }) => {
  const library = useLibrary();
  const runId = useCurrentRunId();
  const saved = library.runs.find((entry) => entry.id === runId) ?? null;
  const [draft, setDraft] = useState<Run | null>(null);
  const [viewStep, setViewStep] = useState(1);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<Run | null>(null);
  /** The newest run this page holds. A change made from a function starts from this, not from the run a slow job began with. */
  const latest = useRef<Run | null>(null);

  const runLibrary: RunLibrary = useMemo(() => ({ niches: library.niches, structures: library.structures, styles: library.styles, frameRules: library.settings.frameRules }), [library.niches, library.structures, library.styles, library.settings.frameRules]);

  // Open the run when the Library has loaded it, and again when another run is chosen (not when this page saves its own run).
  useEffect(() => {
    if (saved && (!draft || draft.id !== saved.id)) { latest.current = saved; base.current = saved; setDraft(saved); setMessage(null); setViewStep(openingStep(saved.approved, saved.step)); }
    // A job that runs on its own (Run all) saved this film: take its copy, unless an edit of this page is still waiting to be saved.
    else if (saved && draft && saved.updatedAt > draft.updatedAt && !pending.current) { latest.current = saved; base.current = saved; setDraft(saved); }
    if (!runId) { latest.current = null; setDraft(null); }
  }, [saved, runId]); // eslint-disable-line react-hooks/exhaustive-deps

  /** The stored copy this page last read or wrote: a save that finds another one there merges instead of writing over it. */
  const base = useRef<Run | null>(null);
  const flush = async () => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    const toSave = pending.current;
    pending.current = null;
    if (!toSave) return;
    const written = await persistRun(getScriptGenStore().runs, base.current, toSave);
    base.current = written;
    if (written !== toSave && !pending.current && latest.current?.id === written.id) { latest.current = written; setDraft(written); }
  };
  useEffect(() => () => { void flush(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const commit = (change: RunChange, immediate = false) => {
    const next = applyRunChange(latest.current ?? draft, change);
    if (!next) return;
    latest.current = next;
    setDraft(next);
    pending.current = next;
    if (timer.current) clearTimeout(timer.current);
    if (immediate) void flush(); else timer.current = setTimeout(() => { void flush(); }, 500);
  };

  const agent = useAgentRoute(library.settings, draft, commit);

  const issues: BriefIssue[] = useMemo(() => (draft ? briefIssues(draft.brief, { niches: library.niches, structures: library.structures, frameRules: library.settings.frameRules, extras: library.extras }) : []), [draft, library.niches, library.structures, library.extras, library.settings.frameRules]);
  const errors = issues.filter((issue) => issue.level === 'error');
  const text = draft ? briefToText(draft.brief, draft.defaulted) : '';
  const approved = Boolean(draft?.approved.includes(1));

  useFilmFolder(draft, library, commit);
  if (!runId || (library.loaded && !saved && !draft)) {
    return (
      <div className="sg-page">
        <header className="sg-page__head"><div><h1>Script Generator wizard</h1><p className="sg-hint">Open a run to work on its brief.</p></div>
          <button type="button" className="app-button app-primary" onClick={onOpenRuns}>Go to Runs</button></header>
        <StatusLine library={library} />
      </div>
    );
  }
  if (!draft) return <div className="sg-page"><p className="sg-hint">Opening the run…</p></div>;

  const setField = (key: string, value: string) => {
    let brief = { ...draft.brief, [key]: value };
    let defaulted = draft.defaulted.filter((entry) => entry !== key);
    if (key === 'niche') {
      const niche = library.niches.find((entry) => entry.id === value);
      if (niche?.defaultStructureId && (draft.defaulted.includes('structure') || !brief.structure)) { brief = { ...brief, structure: niche.defaultStructureId }; defaulted = [...new Set([...defaulted, 'structure'])]; }
    }
    commit(withBrief(draft, { brief, defaulted }, runLibrary));
  };
  const setStyle = (styleId: string, variationId: string) => {
    const style = library.styles.find((entry) => entry.id === styleId) ?? null;
    const variation = style ? library.settings.variations.find((entry) => entry.id === variationId && style.variationIds.includes(entry.id)) ?? null : null;
    const brief = style ? { ...draft.brief, visualStyle: lookLineFor(style, variation) } : draft.brief;
    commit(withBrief(draft, { brief, defaulted: draft.defaulted.filter((entry) => entry !== 'visualStyle'), styleId, variationId: variation?.id ?? '' }, runLibrary));
  };

  const askAi = async (mode: AiMode) => {
    if (agent.intercept(() => { void askAi(mode); })) return;
    if (mode === 'redo' && !await confirmAction('Ask the model to rewrite every field it may fill (promise, audience, length, format, voice, tone, lists and look)? Your own values will be replaced.', { title: 'Redo the brief with AI', confirmLabel: 'Redo all' })) return;
    setBusy(mode); setMessage(null);
    try {
      if (mode === 'redo' && library.settings.backupBeforeRedo) {
        const backup = duplicateRun(draft, new Date(), BACKUP_SUFFIX);
        await getScriptGenStore().runs.put(backup);
        notifyLibraryChanged();
        notify(`Saved a copy of this run as "${backup.name}".`, { tone: 'info' });
      }
      const { askStructuredJson } = await import('../../services/scriptWriterAsk');
      const niche = library.niches.find((entry) => entry.id.toLowerCase() === draft.brief.niche.trim().toLowerCase()) ?? null;
      const structure = library.structures.find((entry) => entry.id.toLowerCase() === (draft.brief.structure || niche?.defaultStructureId || '').toLowerCase()) ?? null;
      const result = await fillBriefWithAi(askStructuredJson, draft.brief, draft.defaulted, draft.styleId, draft.variationId, mode,
        { niche, structure, styles: library.styles, variations: library.settings.variations, topicType: draft.topicType }, { styles: library.styles, variations: library.settings.variations });
      // The answer took a while: only the fields it filled go onto the newest run (audit F-0069).
      commit((current) => withBrief(current, {
        brief: mergeDrafted(draft.brief, result.brief, current.brief),
        defaulted: mergeDrafted(draft.defaulted, result.defaulted, current.defaulted),
        styleId: mergeDrafted(draft.styleId, result.styleId, current.styleId),
        variationId: mergeDrafted(draft.variationId, result.variationId, current.variationId),
      }, runLibrary), true);
      setMessage({ tone: 'info', text: `Filled ${result.applied.length} field(s): ${result.applied.join(', ')}.${result.ignored.length ? ` Ignored: ${result.ignored.join('; ')}.` : ''}` });
    } catch (error) {
      setMessage({ tone: 'error', text: error instanceof Error ? error.message : String(error) });
    } finally {
      setBusy('');
    }
  };

  const approve = () => {
    if (errors.length) return;
    commit(applyResearchMode(approveBrief(draft, runLibrary)), true);
    setMessage({ tone: 'info', text: 'The brief is approved. Its niche, structure and look are now fixed for this run.' });
  };
  const reopen = () => { commit(reopenBrief(draft, runLibrary), true); setMessage(null); };
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); notify('Copied the brief text.', { tone: 'info' }); } catch { notify('Could not copy to the clipboard.', { tone: 'error' }); }
  };

  const availability = agent.availability(getPipelineTextAvailability());
  const locked = approved;
  const fieldIssues = (key: string) => issues.filter((issue) => issue.field === key);
  const selectedStyle = library.styles.find((entry) => entry.id === draft.styleId) ?? null;
  const offered = selectedStyle ? library.settings.variations.filter((entry) => selectedStyle.variationIds.includes(entry.id)) : [];
  const groups = [...new Set(library.styles.map((style) => style.group))].sort();

  const renderField = (field: BriefField) => {
    const value = draft.brief[field.key] ?? '';
    const example = briefExample(field.key, draft.brief.niche ?? '');
    const defaultMark = draft.defaulted.includes(field.key) && value ? <span className="sg-default"> (default)</span> : null;
    let control: React.ReactNode;
    if (field.kind === 'long') control = <textarea className="sg-input sg-textarea" rows={3} disabled={locked} value={value} onChange={(event) => setField(field.key, event.target.value)} />;
    else if (field.kind === 'select') {
      control = (
        <select className="sg-input" disabled={locked} value={value} onChange={(event) => setField(field.key, event.target.value)}>
          {value && !field.options!.includes(value) && <option value={value}>{value} (not allowed)</option>}
          {!value && <option value="">Choose…</option>}
          {field.options!.map((option) => <option key={option} value={option}>{option}</option>)}
        </select>
      );
    } else if (field.kind === 'niche') {
      control = (
        <select className="sg-input" disabled={locked} value={value} onChange={(event) => setField('niche', event.target.value)}>
          <option value="General">General (no niche rules)</option>
          {value && value !== 'General' && !library.niches.some((entry) => entry.id === value) && <option value={value}>{value} (not in the Library)</option>}
          {library.niches.map((niche) => <option key={niche.id} value={niche.id}>{niche.name}</option>)}
        </select>
      );
    } else if (field.kind === 'structure') {
      control = (
        <select className="sg-input" disabled={locked} value={value} onChange={(event) => setField('structure', event.target.value)}>
          <option value="">The niche's default</option>
          {value && !library.structures.some((entry) => entry.id === value) && <option value={value}>{value} (not in the Library)</option>}
          {library.structures.map((structure) => <option key={structure.id} value={structure.id}>{structure.name} ({structure.beats.length} beats)</option>)}
        </select>
      );
    } else if (field.kind === 'style') {
      control = (
        <div className="sg-style-pick">
          <div className="sg-grid">
            <select className="sg-input" aria-label="Style from the Library" disabled={locked} value={draft.styleId} onChange={(event) => setStyle(event.target.value, '')}>
              <option value="">Write my own look</option>
              {groups.map((group) => (
                <optgroup key={group} label={group}>
                  {library.styles.filter((style) => style.group === group).sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true })).map((style) => <option key={style.id} value={style.id}>{style.id} {style.name}</option>)}
                </optgroup>
              ))}
            </select>
            <select className="sg-input" aria-label="Variation" disabled={locked || offered.length === 0} value={draft.variationId} onChange={(event) => setStyle(draft.styleId, event.target.value)}>
              <option value="">{offered.length ? 'No variation' : 'No variations'}</option>
              {offered.map((variation) => <option key={variation.id} value={variation.id}>{variation.name}</option>)}
            </select>
          </div>
          <textarea className="sg-input sg-textarea" rows={3} aria-label="Look line" disabled={locked} value={value} onChange={(event) => setField('visualStyle', event.target.value)} />
        </div>
      );
    } else if (field.kind === 'extras') {
      // The extras of the Library that can be written (YouTube is built in), as tick boxes; the brief keeps the ids, "none" when nothing is ticked.
      const chosen = wantedExtraIds(value);
      const offered = [...(library.extras.some((extra) => isYoutubeId(extra.id)) ? [] : [{ id: 'youtube', name: 'YouTube metadata' }]), ...library.extras.filter((extra) => isYoutubeId(extra.id) || hasForm(extra))];
      const unknown = chosen.filter((id) => !offered.some((extra) => extra.id.toLowerCase() === id));
      const toggle = (id: string, on: boolean) => setField('extras', extrasValue(on ? [...new Set([...chosen, id])] : chosen.filter((entry) => entry !== id)));
      control = (
        <div className="sg-chips" role="group" aria-label="Extras">
          {offered.map((extra) => (
            <label key={extra.id} className="sg-chip"><input type="checkbox" disabled={locked} checked={chosen.includes(extra.id.toLowerCase())} onChange={(event) => toggle(extra.id.toLowerCase(), event.target.checked)} /> {extra.name}</label>
          ))}
          {unknown.map((id) => <label key={id} className="sg-chip"><input type="checkbox" disabled={locked} checked onChange={() => toggle(id, false)} /> {id} (not in the Library)</label>)}
          {chosen.length === 0 && <span className="sg-hint">none</span>}
        </div>
      );
    } else control = <input className="sg-input" disabled={locked} inputMode={field.kind === 'number' ? 'decimal' : undefined} value={value} onChange={(event) => setField(field.key, event.target.value)} />;
    return (
      <div key={field.key} className={`sg-field ${['long', 'style', 'extras'].includes(field.kind) ? 'sg-field--wide' : ''}`} data-field={field.key}>
        <span className="sg-field__label">{field.label}{field.required ? ' *' : ''}{defaultMark}</span>
        {control}
        <span className="sg-hint">{field.help}</span>
        {!locked && example && <span className="sg-example">Example: {example}</span>}
        {fieldIssues(field.key).map((issue, index) => <span key={index} className={issue.level === 'error' ? 'sg-issue-error' : 'sg-issue-warning'}>{issue.text}</span>)}
      </div>
    );
  };

  const general = issues.filter((issue) => !issue.field);
  const panel = choicesPanel(draft.brief, draft.snapshots, library.structures);
  const takeShotAction = (action: ShotAction) => {
    if (action.kind === 'dropExtra') setField('extras', 'none');
    else if (action.kind === 'raiseLength') setField('lengthSeconds', String(action.lengthSeconds));
    else setField('structure', action.structureId);
  };
  return (
    <div className="sg-page">
      <ActionBar title={draft.name} hint={`Script Generator wizard · run created ${formatDay(draft.createdAt)}`}>
        <button type="button" className="app-button app-secondary" onClick={() => { void flush().then(onOpenRuns); }}>Back to Runs</button>
      </ActionBar>
      {!availability.available && <p className="sg-warning" role="status">The AI buttons are off: {availability.reason} You can still fill every step by hand.</p>}
      <ol className="sg-steps" aria-label="Steps">
        {STEPS.map((name, index) => {
          const number = index + 1;
          const open = number === 1 || (number === 2 && approved) || (number === 3 && draft.approved.includes(2)) || (number === 4 && draft.approved.includes(3)) || (number === 5 && draft.approved.includes(4)) || (number === 6 && draft.approved.includes(5)) || (number === 7 && draft.approved.includes(5));
          const done = draft.approved.includes(number);
          const shown = number === viewStep && open;
          return (
            <li key={name} className={`sg-step ${shown ? 'is-active' : ''} ${done ? 'is-done' : ''} ${open ? '' : 'is-off'}`} aria-current={shown ? 'step' : undefined}>
              <button type="button" className="sg-step__button" disabled={!open} onClick={() => setViewStep(number)}
                title={open ? '' : number === 2 ? 'Approve the brief first' : number >= 6 ? 'Approve the package (step 5) first' : `Approve step ${number - 1} first`}>
                <span>{number}</span> {name}{done ? ' ✓' : ''}
              </button>
            </li>
          );
        })}
      </ol>
      {draft.approvalMode === 'run-all' && <RunAllPanel run={draft} library={library} onShowStep={setViewStep} />}
      {viewStep === 1 && agent.notice}
      {viewStep === 1 && message && <p className={message.tone === 'error' ? 'sg-warning' : 'sg-notice'} role={message.tone === 'error' ? 'alert' : 'status'}>{message.text}</p>}
      {viewStep === 7 && draft.approved.includes(5) ? <ImportStep run={draft} channel={channelsOf(library.settings).find((entry) => entry.id === draft.channel?.id) ?? null} aliases={library.settings.presetAliases} extras={library.extras} commit={commit} project={project} onOpenProject={onOpenProject} onOpenRuns={() => { void flush().then(onOpenRuns); }} /> : viewStep === 6 && draft.approved.includes(5) ? <ExtrasStep run={draft} library={library} commit={commit} /> : viewStep === 5 && draft.approved.includes(4) ? <CheckStep run={draft} library={library} commit={commit} onGoToStep={setViewStep} /> : viewStep === 4 && draft.approved.includes(3) ? <><ScriptStep run={draft} library={library} commit={commit} />{draft.script?.approved && <ShotsStep run={draft} library={library} commit={commit} />}</> : viewStep === 3 && draft.approved.includes(2) ? <BibleStep run={draft} library={library} commit={commit} /> : viewStep === 2 && approved ? <ResearchStep run={draft} library={library} commit={commit} project={project} /> : (
      <div className="sg-wizard">
        <div className="sg-wizard__form">
          <section className="sg-card" aria-label="Step 0: Setup">
            <div className="sg-editor__head"><h2>Step 0: Setup</h2></div>
            <p className="sg-hint">The film choices that Project Setup in the editor holds. Set them first; they are written in 1_Brief.md, and the editor fills its Project Setup from them when you import the package. Leave a box empty to follow the setting in the editor. Models, spending limits and generation speed stay in the editor.</p>
            {(['Clips', 'Pictures', 'Voice', 'Music'] as const).map((group) => (
              <div key={group}>
                <h3>{group}</h3>
                <div className="sg-grid sg-grid--brief">{SETUP_BRIEF_KEYS.filter((key) => SETUP_GROUP[key] === group).map((key) => BRIEF_FIELDS.find((field) => field.key === key)).filter((field): field is BriefField => Boolean(field)).map(renderField)}</div>
              </div>
            ))}
          </section>
          <FromDescriptionCard run={draft} />
          <RulesCard run={draft} library={library} locked={locked} commit={(next) => commit(next)} />
          <ResearchModeCard run={draft} locked={locked} commit={(next) => commit(next)} />
          <section className="sg-card">
            <div className="sg-editor__head">
              <h2>Step 1: Brief</h2>
              <div className="sg-actions">
                <button type="button" className="app-button app-secondary" disabled={locked || Boolean(busy) || !availability.available} title={availability.available ? 'Fill the empty fields and the defaults' : availability.reason} onClick={() => { void askAi('fill'); }}>{busy === 'fill' ? 'Asking…' : 'Fill empty fields with AI'}</button>
                <button type="button" className="app-button app-secondary" disabled={locked || Boolean(busy) || !availability.available} title={availability.available ? 'Rewrite every field the model may fill' : availability.reason} onClick={() => { void askAi('redo'); }}>{busy === 'redo' ? 'Asking…' : 'Redo all with AI'}</button>
              </div>
            </div>
            <p className="sg-hint">AI: {describePipelineTextSelection()}{availability.available ? '' : ` (not ready: ${availability.reason})`}. Change it in Settings; the wizard uses the same text model as the rest of the app.</p>
            {locked && <p className="sg-notice" role="status">The brief is approved. <button type="button" className="sg-link" onClick={reopen}>Reopen it</button> to change it.</p>}
            <div className="sg-grid sg-grid--brief">{BRIEF_FIELDS.filter((field) => !SETUP_BRIEF_KEYS.includes(field.key)).map(renderField)}</div>
          </section>
        </div>
        <aside className="sg-wizard__side">
          <ShotWarningCard panel={panel} disabled={locked} onAction={takeShotAction} />
          <section className="sg-card">
            <h3>Check</h3>
            {errors.length === 0 ? <p className="sg-hint">No errors.</p> : <ul className="sg-warnings sg-errors">{errors.map((issue, index) => <li key={index}>{issue.text}</li>)}</ul>}
            {general.length > 0 && <ul className="sg-warnings">{general.map((issue, index) => <li key={index}>{issue.text}</li>)}</ul>}
            <div className="sg-actions">
              {locked ? <span className="pk-chip pk-chip--ok">✓ Approved</span> : <button type="button" className="app-button app-primary" disabled={errors.length > 0} title={errors.length ? 'Fix the errors first' : ''} onClick={approve}>Approve the brief</button>}
            </div>
            <p className="sg-hint">Each step opens once the one before it is approved. The extras (step 6) are optional; the import (step 7) opens once the package is approved.</p>
          </section>
          <ChoicesCard panel={panel} />
          <section className="sg-card">
            <div className="sg-editor__head"><h3>1_Brief.md</h3>
              <div className="sg-actions">
                <button type="button" className="app-button app-secondary" onClick={() => { void copy(); }}>Copy</button>
                <button type="button" className="app-button app-secondary" onClick={() => download('1_Brief.md', text)}>Download</button>
              </div>
            </div>
            <pre className="sg-pre" aria-label="Brief text">{text}</pre>
          </section>
        </aside>
      </div>
      )}
      <StatusLine library={library} />
    </div>
  );
};

export default ScriptGeneratorWizardWorkspace;
