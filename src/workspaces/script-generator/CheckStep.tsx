import React, { useMemo, useState } from 'react';
import { notify } from '../../services/appDialogs';
import { getPipelineTextAvailability } from '../../services/pipelineTextService';
import { fixAll, fixFor, fixesFor, prepareFix, type IssueFix } from '../../scriptgen/fixes.ts';
import type { RunChange } from './runUpdate';
import { contextForRun } from '../../scriptgen/checker/index.ts';
import { approveCheck, packageFiles, packageReport, reopenCheck } from '../../scriptgen/package.ts';
import type { Run } from '../../scriptgen/types.ts';
import { CHECK_AREAS, HAND_STEPS, STEP_NAMES, exportPackage, folderBridge, plainIssueText, stepOfFile } from '../../scriptgen/packageView.ts';
import { downloadText } from './ui';
import type { Library } from './useLibrary';
import { useAgentRoute } from './AgentRouteNotice';

type Props = { run: Run; library: Library; commit: (next: RunChange, immediate?: boolean) => void; onGoToStep?: (step: number) => void };

export const CheckStep: React.FC<Props> = ({ run, library, commit, onGoToStep }) => {
  const ctx = useMemo(() => contextForRun(run, library), [run.snapshots, library]); // eslint-disable-line react-hooks/exhaustive-deps
  const report = useMemo(() => packageReport(run, ctx), [run, ctx]);
  const files = useMemo(() => packageFiles(run, ctx.presetAliases, library.extras), [run, ctx, library.extras]);
  const locked = run.approved.includes(5);
  const [message, setMessage] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);
  const imported = report.imported;
  const [fixing, setFixing] = useState<string | null>(null);
  const agent = useAgentRoute(library.settings, run, commit);
  const availability = agent.availability(getPipelineTextAvailability());
  const allTexts = useMemo(() => [...report.errors, ...report.warnings].map((issue) => issue.text), [report]);
  const fixList = useMemo(() => fixesFor(allTexts), [allTexts]);
  const ask = async () => (await import('../../services/scriptWriterAsk')).askStructuredJson;

  const approve = () => {
    try { commit(approveCheck(run, ctx), true); setMessage({ tone: 'info', text: 'The package is approved. Step 6, the extras, is next; step 7 then imports the package into the open project.' }); } catch (error) { setMessage({ tone: 'error', text: error instanceof Error ? error.message : String(error) }); }
  };
  const bridge = folderBridge();
  const exportFolder = async () => {
    if (!bridge) return;
    try {
      const result = await exportPackage(run.name, files, bridge);
      if (result) { setMessage({ tone: 'info', text: `Wrote ${result.written.length} files into ${result.folder}.` }); notify(`Wrote the package into ${result.folder}.`, { tone: 'info' }); }
    } catch (error) { setMessage({ tone: 'error', text: error instanceof Error ? error.message : String(error) }); }
  };
  const fixKey = (fix: IssueFix) => `${fix.kind}:${fix.target}`;
  const canFix = (fix: IssueFix) => !locked && !fixing && (!fix.ai || availability.available);
  const fixOne = async (fix: IssueFix) => {
    if (fix.ai && agent.intercept(() => { void fixOne(fix); })) return;
    setFixing(fixKey(fix)); setMessage(null);
    try {
      const step = await prepareFix(fix.ai ? await ask() : null, run, fix);
      // The model took a while: apply the repair to the newest run, so what was changed meanwhile is kept (GEN-087).
      let note = '';
      commit((current) => { const result = step(current); note = result.note; return result.run; }, true);
      setMessage({ tone: 'info', text: note });
    }
    catch (error) { setMessage({ tone: 'error', text: error instanceof Error ? error.message : String(error) }); } finally { setFixing(null); }
  };
  const fixEverything = async () => {
    if (fixList.some((fix) => fix.ai) && agent.intercept(() => { void fixEverything(); })) return;
    setFixing('all'); setMessage(null);
    try {
      const result = await fixAll(fixList.some((fix) => fix.ai) ? await ask() : null, run, allTexts, (done, total) => setMessage({ tone: 'info', text: `Fixing ${done} of ${total}…` }));
      commit((current) => result.replay(current), true);
      setMessage(result.failure ? { tone: 'error', text: `${result.notes.length ? `Done so far: ${result.notes.length} repairs. ` : ''}Stopped: ${result.failure}` } : { tone: 'info', text: `${result.notes.length} repairs done. Read the lists again, then approve.` });
    } catch (error) { setMessage({ tone: 'error', text: error instanceof Error ? error.message : String(error) }); } finally { setFixing(null); }
  };
  const fixButton = (text: string) => {
    const fix = fixFor(text);
    if (!fix) return null;
    return <> <button type="button" className="sg-link" disabled={!canFix(fix)} title={fix.ai && !availability.available ? availability.reason : ''} onClick={() => { void fixOne(fix); }}>{fixing === fixKey(fix) ? 'Fixing…' : fix.ai ? 'AI Fix' : 'Fix'}</button></>;
  };
  const goTo = (file: string) => {
    const step = stepOfFile(file);
    return onGoToStep ? <> <button type="button" className="sg-link" onClick={() => onGoToStep(step)}>Go to step {step}, {STEP_NAMES[step]}</button></> : null;
  };
  const downloadAll = () => { for (const file of files) downloadText(file.name, file.text); notify(`Downloading ${files.length} files.`, { tone: 'info' }); };

  return (
    <>
      {agent.notice}
      {message && <p className={message.tone === 'error' ? 'sg-warning' : 'sg-notice'} role={message.tone === 'error' ? 'alert' : 'status'}>{message.text}</p>}
      <div className="sg-wizard">
        <div className="sg-wizard__form">
          <section className="sg-card" aria-label="Check">
            <div className="sg-editor__head"><h2>Step 5: Check and package</h2></div>
            <p className="sg-hint" aria-label="Package summary">{report.summary}</p>
            {locked && <p className="sg-notice" role="status">The package is approved. <button type="button" className="sg-link" onClick={() => { commit(reopenCheck(run), true); setMessage(null); }}>Reopen it</button> to change it.</p>}
            <p className="sg-hint">This runs the generator's own checker on all five files together, then reads them the way the app's package importer does. Errors have to be fixed in the step they belong to.</p>
          </section>
          <section className="sg-card">
            <div className="sg-editor__head"><h3>Errors ({report.errors.length})</h3>
              {fixList.length > 0 && <button type="button" className="app-button app-secondary" disabled={locked || Boolean(fixing)} title={fixList.some((fix) => fix.ai) && !availability.available ? availability.reason : `${fixList.length} repairs: ${fixList.filter((fix) => fix.ai).length} ask the model`} onClick={() => { void fixEverything(); }}>{fixing === 'all' ? 'Fixing…' : `Fix all (${fixList.length})`}</button>}</div>
            {report.errors.length === 0 ? <p className="sg-hint">No errors.</p> : (
              <ul className="sg-warnings sg-errors">{report.errors.slice(0, 60).map((issue, index) => <li key={index}><strong>{issue.file}</strong>: {plainIssueText(issue.text)}{goTo(issue.file)}{fixButton(issue.text)}</li>)}</ul>
            )}
            {report.errors.length > 60 && <p className="sg-hint">… and {report.errors.length - 60} more.</p>}
          </section>
          <section className="sg-card">
            <h3>Warnings ({report.warnings.length})</h3>
            {report.warnings.length === 0 ? <p className="sg-hint">No warnings.</p> : (
              <ul className="sg-warnings">{report.warnings.slice(0, 60).map((issue, index) => <li key={index}><strong>{issue.file}</strong>: {plainIssueText(issue.text)}{goTo(issue.file)}{fixButton(issue.text)}</li>)}</ul>
            )}
            {report.warnings.length > 60 && <p className="sg-hint">… and {report.warnings.length - 60} more.</p>}
          </section>
          <section className="sg-card" aria-label="What the checker looks at">
            <h3>What the checker looks at</h3>
            <ul className="sg-hint">{CHECK_AREAS.map((area) => <li key={area.name}><strong>{area.name}</strong>: {area.looksAt}</li>)}</ul>
          </section>
        </div>
        <aside className="sg-wizard__side">
          <section className="sg-card" aria-label="What the importer reads">
            <h3>What the app's importer reads</h3>
            {!imported ? <p className="sg-warning">The importer recognised none of the files.</p> : (
              <ul className="sg-hint">
                <li>{imported.title ? `Title: ${imported.title}` : 'No title'}</li>
                <li>{imported.shots} shots in {imported.scenes} scenes, {imported.narratedShots} with narration</li>
                <li>{imported.characters} characters, {imported.environments} places, {imported.props} props</li>
                <li>{imported.scriptWords} words of script{imported.chapters ? `, ${imported.chapters} chapters` : ''}{imported.sources ? `, ${imported.sources} research sources` : ''}</li>
              </ul>
            )}
            {report.importWarnings.length > 0 && <ul className="sg-warnings">{report.importWarnings.slice(0, 10).map((text, index) => <li key={index}>{text}</li>)}</ul>}
          </section>
          <section className="sg-card">
            <h3>Approve</h3>
            <div className="sg-actions">{locked ? <span className="pk-chip pk-chip--ok">✓ Package approved</span> : <button type="button" className="app-button app-primary" disabled={report.errors.length > 0} title={report.errors.length ? 'Fix the errors first' : ''} onClick={approve}>Approve the package</button>}</div>
          </section>
          <section className="sg-card">
            <div className="sg-editor__head"><h3>The files</h3><button type="button" className="app-button app-secondary" onClick={downloadAll}>Download all</button></div>
            <ul className="sg-hint">
              {files.map((file) => <li key={file.name}>{file.name} ({file.text.split('\n').length} lines) <button type="button" className="sg-link" onClick={() => downloadText(file.name.split('/').pop() ?? file.name, file.text)}>Download</button></li>)}
            </ul>
            <p className="sg-hint">Put the files in one folder (the YouTube file in an Extras folder inside it) and import it in a project (menu: Script package folder…), or let step 7 import them without files.</p>
            <div className="sg-actions">
              <button type="button" className="app-button app-secondary" disabled={!bridge} title={bridge ? 'Choose a folder; the files are written into a new folder named after the run' : 'Writing a folder needs the desktop app'} onClick={() => { void exportFolder(); }}>Export as folder…</button>
            </div>
          </section>
          <section className="sg-card" aria-label="Package">
            <h3>Package: {run.name}</h3>
            <p className="sg-hint">Stored in the app. Things to do by hand in the app:</p>
            <ul className="sg-hint">{HAND_STEPS.map((text) => <li key={text}>{text}</li>)}</ul>
          </section>
        </aside>
      </div>
    </>
  );
};

export default CheckStep;
