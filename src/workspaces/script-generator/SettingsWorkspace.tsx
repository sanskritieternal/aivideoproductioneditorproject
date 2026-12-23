import MasterFolderCard from './MasterFolderCard';
import { formatDayTime } from '../../utils/formatDay';
import React, { useState } from 'react';
import { notify } from '../../services/appDialogs';
import { chooseGeneratorFolder, folderImportAvailable, readGeneratorFolder, type FolderRead } from '../../scriptgen/folderImport';
import { applyImportBundle } from '../../scriptgen/importers.ts';
import CheckFolderCard from './CheckFolderCard';
import { AiRouteCard, StorageCard } from './SettingsAiStorage';
import { getScriptGenStore, notifyLibraryChanged, useLibrary } from './useLibrary';
import { StatusLine } from './StatusLine';
import { ActionBar } from '../../components/calm/CalmParts';
import '../generatorsCalm.css';
import '../calmBodiesH.css';

const ScriptGeneratorSettingsWorkspace: React.FC = () => {
  const library = useLibrary();
  const [read, setRead] = useState<FolderRead | null>(null);
  const [overwrite, setOverwrite] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const desktop = folderImportAvailable();
  const count = (value: number) => (library.loaded ? value : '…');

  const choose = async () => {
    setBusy(true); setMessage(''); setRead(null);
    try {
      const folder = await chooseGeneratorFolder();
      if (!folder) return;
      setRead(await readGeneratorFolder(folder));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };

  const runImport = async () => {
    if (!read) return;
    setBusy(true);
    try {
      const store = getScriptGenStore();
      const result = await applyImportBundle(store, read.bundle, { overwrite });
      const settings = await store.getSettings();
      await store.saveSettings({ ...settings, imports: [{ at: new Date().toISOString(), folder: read.folder, counts: result.counts, skipped: result.skipped, warnings: read.bundle.warnings }, ...settings.imports].slice(0, 20) });
      notifyLibraryChanged();
      const total = Object.values(result.counts).reduce((sum, count) => sum + count, 0);
      setMessage(`Imported ${result.counts.niches} niches, ${result.counts.structures} structures, ${result.counts.styles} styles, ${result.counts.variations} variations and ${result.counts.extras} extras (${total} items).${result.skipped.length ? ` ${result.skipped.length} you had edited were left alone.` : ''}`);
      notify('Imported the old generator folder.', { tone: 'info' });
      setRead(null);
    } catch (error) {
      setMessage(`The import failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const b = read?.bundle;
  return (
    <div className="sg-page">
      <ActionBar title="Generator settings" hint="The Library lives in the app, on this computer. The old generator folder is read once, here; after that you edit in the Library and the folder is not read again." />
      <div className="sg-page__body sg-settings">
        <AiRouteCard library={library} />

        <StorageCard library={library} />

        <MasterFolderCard library={library} />

        <section className="sg-card">
          <h2>In the Library now</h2>
          <ul className="sg-counts">
            <li><strong>{count(library.niches.length)}</strong> niches</li>
            <li><strong>{count(library.structures.length)}</strong> structures</li>
            <li><strong>{count(library.styles.length)}</strong> visual styles</li>
            <li><strong>{count(library.settings.variations.length)}</strong> style variations</li>
            <li><strong>{count(library.extras.length)}</strong> extras</li>
          </ul>
        </section>

        <section className="sg-card">
          <h2>Import from the old generator folder (one time)</h2>
          <p className="sg-hint">Choose the folder that holds <code>Niches</code>, <code>Structures</code>, <code>Visual_Styles</code> and <code>Extras</code>. You see what was found before anything is saved. The folder itself is never changed.</p>
          {!desktop && <p className="sg-warning" role="status">Importing a folder needs the desktop app.</p>}
          <div className="sg-actions">
            <button type="button" className="app-button app-primary" disabled={!desktop || busy} onClick={() => { void choose(); }}>{busy && !read ? 'Reading the folder…' : 'Choose the folder…'}</button>
          </div>
          {message && <p className="sg-notice" role="status">{message}</p>}
          {read && b && (
            <div className="sg-preview-box">
              <p><strong>{read.folder}</strong></p>
              <ul className="sg-counts">
                <li><strong>{b.niches.length}</strong> niches</li>
                <li><strong>{b.structures.length}</strong> structures</li>
                <li><strong>{b.styles.length}</strong> styles</li>
                <li><strong>{b.variations.length}</strong> variations</li>
                <li><strong>{b.extras.length}</strong> extras</li>
              </ul>
              {read.missing.length > 0 && <p className="sg-hint">Not found: {read.missing.join(', ')}.</p>}
              {b.warnings.length > 0 && (
                <details open>
                  <summary>{b.warnings.length} thing(s) to know about</summary>
                  <ul className="sg-warnings">{b.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
                </details>
              )}
              <label className="sg-chip"><input type="checkbox" checked={overwrite} onChange={(event) => setOverwrite(event.target.checked)} /> Overwrite items I have already edited or made in the app</label>
              <div className="sg-actions">
                <button type="button" className="app-button app-secondary" onClick={() => setRead(null)}>Cancel</button>
                <button type="button" className="app-button app-primary" disabled={busy} onClick={() => { void runImport(); }}>{busy ? 'Importing…' : 'Import into the Library'}</button>
              </div>
            </div>
          )}
        </section>

        <CheckFolderCard library={library} />

        {library.settings.imports.length > 0 && (
          <section className="sg-card">
            <h2>Earlier imports</h2>
            <ul className="sg-history">
              {library.settings.imports.map((record) => (
                <li key={record.at}>
                  <strong>{formatDayTime(record.at)}</strong> — {record.folder}: {record.counts.niches} niches, {record.counts.structures} structures, {record.counts.styles} styles, {record.counts.extras} extras
                  {record.skipped.length > 0 && `, ${record.skipped.length} left alone`}
                </li>
              ))}
            </ul>
          </section>
        )}

      </div>
      <StatusLine library={library} />
    </div>
  );
};

export default ScriptGeneratorSettingsWorkspace;
