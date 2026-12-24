import React, { useRef, useState } from 'react';
import { describePipelineTextSelection, getPipelineTextAvailability } from '../../services/pipelineTextService';
import { backupFileName, backupText, makeBackup, parseBackup, restoreBackup, restoreSummary, secondsText, testModel, type ModelTestResult } from '../../scriptgen/backup.ts';
import { bridgeLine, routeFor, type AiRoute } from '../../scriptgen/aiRoute.ts';
import { getStudioConnectStatus, testStudioConnection } from '../../services/studioConnectService';
import { packageFiles } from '../../scriptgen/package.ts';
import { exportPackage, folderBridge } from '../../scriptgen/packageView.ts';
import type { Library } from './useLibrary';
import { getScriptGenStore, notifyLibraryChanged } from './useLibrary';
import { downloadText } from './ui';

/** Where the AI runs: the app's text model (with a test), or an agent connected over MCP (with a test of the editor's MCP server). */
export const AiRouteCard: React.FC<{ library: Library }> = ({ library }) => {
  const [result, setResult] = useState<ModelTestResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [bridge, setBridge] = useState<{ ok: boolean; text: string } | null>(null);
  const route = routeFor(library.settings);
  const choose = async (next: AiRoute) => {
    const store = getScriptGenStore();
    await store.saveSettings({ ...await store.getSettings(), aiRoute: next });
    notifyLibraryChanged();
  };
  const testBridge = async () => {
    setBusy(true); setBridge(null);
    try {
      const line = bridgeLine(await getStudioConnectStatus());
      if (!line.running) { setBridge({ ok: false, text: line.message }); return; }
      const test = await testStudioConnection();
      setBridge({ ok: test.ok, text: test.ok ? line.message : `${line.message} The connection test said: ${test.message}` });
    } catch (error) { setBridge({ ok: false, text: error instanceof Error ? error.message : String(error) }); } finally { setBusy(false); }
  };
  const availability = getPipelineTextAvailability();
  const test = async () => {
    setBusy(true); setResult(null);
    try {
      const { askStructuredJson } = await import('../../services/geminiService');
      setResult(await testModel(askStructuredJson));
    } finally { setBusy(false); }
  };
  return (
    <section className="sg-card">
      <h2>Where the AI runs</h2>
      <label className="sg-chip"><input type="radio" name="sg-route" checked={route === 'app'} onChange={() => { void choose('app'); }} /> <strong>App model</strong> — the same text model as the rest of the app.</label>
      <p className="sg-hint">Now: {describePipelineTextSelection()}{availability.available ? '' : ` (not ready: ${availability.reason})`}. Change it in Settings.</p>
      <div className="sg-actions">
        <button type="button" className="app-button app-secondary" disabled={busy || !availability.available} title={availability.available ? 'Send one tiny request to the model' : availability.reason} onClick={() => { void test(); }}>{busy ? 'Asking the model…' : 'Test the model'}</button>
      </div>
      {result && <p className={result.ok ? 'sg-notice' : 'sg-warning'} role="status">{result.ok ? 'OK' : 'Failed'} in {secondsText(result.ms)}. {result.text}</p>}
      <label className="sg-chip"><input type="radio" name="sg-route" checked={route === 'mcp'} onChange={() => { void choose('mcp'); }} /> <strong>MCP agent</strong> — a connected agent (Claude Code, Codex) does the AI steps with the script_generator_* tools; the app model is not called.</label>
      {route === 'mcp' && <p className="sg-hint">The AI buttons in the wizard now wait for your agent. Ask it to run script_generator_list_runs, then script_generator_get_run for the run. Its answers are checked by the app the same way a model's are, and nothing is approved unless you say so.</p>}
      <div className="sg-actions">
        <button type="button" className="app-button app-secondary" disabled={busy} title="Check that the editor's MCP server is running" onClick={() => { void testBridge(); }}>Test the MCP bridge</button>
      </div>
      {bridge && <p className={bridge.ok ? 'sg-notice' : 'sg-warning'} role="status">{bridge.text}</p>}
    </section>
  );
};

/** Storage: one file with everything, restore from it, a run as a folder, and the backup before "Redo all with AI". */
export const StorageCard: React.FC<{ library: Library }> = ({ library }) => {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [overwrite, setOverwrite] = useState(false);
  const [runId, setRunId] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const bridge = folderBridge();
  const chosenId = library.runs.some((run) => run.id === runId) ? runId : (library.runs[0]?.id ?? '');

  const exportAll = async () => {
    setBusy(true);
    try {
      const backup = await makeBackup(getScriptGenStore());
      downloadText(backupFileName(), backupText(backup));
      setMessage(`Saved ${backup.niches.length} niches, ${backup.structures.length} structures, ${backup.styles.length} styles, ${backup.extras.length} extras and ${backup.runs.length} runs to a file.`);
    } catch (error) { setMessage(error instanceof Error ? error.message : String(error)); } finally { setBusy(false); }
  };

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const result = await restoreBackup(getScriptGenStore(), parseBackup(await file.text()), { overwrite });
      notifyLibraryChanged();
      setMessage(restoreSummary(result));
    } catch (error) { setMessage(`The restore failed: ${error instanceof Error ? error.message : String(error)}`); } finally {
      setBusy(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  const exportRun = async () => {
    const run = library.runs.find((entry) => entry.id === chosenId);
    if (!run || !bridge) return;
    setBusy(true);
    try {
      const result = await exportPackage(run.name, packageFiles(run, library.settings.presetAliases, library.extras), bridge);
      setMessage(result ? `Wrote ${result.written.length} files to ${result.folder}.` : 'Cancelled. Nothing was written.');
    } catch (error) { setMessage(error instanceof Error ? error.message : String(error)); } finally { setBusy(false); }
  };

  const setBackupBeforeRedo = async (value: boolean) => {
    const store = getScriptGenStore();
    await store.saveSettings({ ...await store.getSettings(), backupBeforeRedo: value });
    notifyLibraryChanged();
  };

  return (
    <section className="sg-card">
      <h2>Storage</h2>
      <p className="sg-hint">Runs and the Library are saved in the app's data on this computer.</p>
      <div className="sg-actions">
        <button type="button" className="app-button app-secondary" disabled={busy || !library.loaded} onClick={() => { void exportAll(); }}>Export everything</button>
        <button type="button" className="app-button app-secondary" disabled={busy} onClick={() => fileInput.current?.click()}>Import a backup…</button>
        <input ref={fileInput} type="file" accept=".json,application/json" hidden aria-label="Backup file" onChange={(event) => { void importFile(event.target.files?.[0]); }} />
      </div>
      <label className="sg-chip"><input type="checkbox" checked={overwrite} onChange={(event) => setOverwrite(event.target.checked)} /> Overwrite items I have edited or runs I changed</label>
      <div className="sg-actions">
        <select aria-label="Run to export" className="sg-input" style={{ width: 'auto', maxWidth: '22rem' }} value={chosenId} onChange={(event) => setRunId(event.target.value)} disabled={library.runs.length === 0}>
          {library.runs.length === 0 && <option value="">No runs yet</option>}
          {library.runs.map((run) => <option key={run.id} value={run.id}>{run.name}</option>)}
        </select>
        <button type="button" className="app-button app-secondary" disabled={busy || !bridge || !chosenId} title={bridge ? 'Write the run\'s package files into a new folder' : 'Needs the desktop app'} onClick={() => { void exportRun(); }}>Export a run as folder</button>
      </div>
      {!bridge && <p className="sg-hint">Exporting a run as a folder needs the desktop app.</p>}
      <label className="sg-chip"><input type="checkbox" checked={library.settings.backupBeforeRedo} onChange={(event) => { void setBackupBeforeRedo(event.target.checked); }} /> Back up a run before "Redo all with AI" (saves a copy named "… backup")</label>
      {message && <p className="sg-notice" role="status">{message}</p>}
    </section>
  );
};
