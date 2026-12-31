import React, { useEffect, useState } from 'react';
import { notify } from '../services/appDialogs';
import { keepProjectVersion, listProjectHistory, restoreProjectVersion, type ProjectHistoryEntry } from '../services/projectService';
import { describeHistoryEntry, keepReasonFor } from '../services/projectHistoryView';
import { useDialogFocus } from '../hooks/useDialogFocus';

type Props = {
  folderPath: string;
  onClose: () => void;
  /** Called after a version was put back; the app reloads the project from disk. */
  onRestored: () => void | Promise<void>;
  onBeforeRestore: () => Promise<void>;
};

/** Lists the older saved copies of project.json and puts one back. The current version is kept first, so a restore can be undone. */
const ProjectHistoryDialog: React.FC<Props> = ({ folderPath, onClose, onBeforeRestore, onRestored }) => {
  const [entries, setEntries] = useState<ProjectHistoryEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const dialogRef = React.useRef<HTMLDivElement>(null);
  useDialogFocus(dialogRef, true, () => { if (!busy) onClose(); });
  // The question is asked inside this dialog: a second overlay from the app's confirm host would open underneath it.
  const [asking, setAsking] = useState<string | null>(null);
  const [keepName, setKeepName] = useState('');

  useEffect(() => {
    let cancelled = false;
    listProjectHistory(folderPath)
      .then((list) => { if (!cancelled) setEntries(list); })
      .catch((e) => { if (!cancelled) setError(e instanceof Error ? e.message : String(e)); });
    return () => { cancelled = true; };
  }, [folderPath]);

  const keepNow = async () => {
    setBusy(true);
    try {
      await keepProjectVersion(folderPath, keepReasonFor(keepName));
      setEntries(await listProjectHistory(folderPath));
      setKeepName('');
      notify('Kept a copy of the last saved version.', { tone: 'success' });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const restore = async (entry: ProjectHistoryEntry) => {
    const info = describeHistoryEntry(entry);
    setAsking(null);
    setBusy(true);
    try {
      // What is open is saved first, so the copy kept of it holds the latest edits (audit F-0442).
      await onBeforeRestore();
      await restoreProjectVersion(folderPath, entry.file);
      await onRestored();
      notify(`Restored the version from ${info.when}.`, { tone: 'success' });
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div ref={dialogRef} className="app-confirm__backdrop" role="dialog" aria-modal="true" aria-label="Earlier versions of this project" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="app-confirm" style={{ maxWidth: 560, width: '92vw' }}>
        <h2 className="app-confirm__title">Earlier versions</h2>
        <p className="app-confirm__message">The editor keeps a few older copies of this project. Restoring one replaces the open project with it.</p>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '8px 0' }}>
          <input
            className="app-input" style={{ flex: 1 }} value={keepName} maxLength={40} placeholder="Name this version (for example: before the new ending)"
            aria-label="Name for the version to keep" onChange={(event) => setKeepName(event.target.value)}
            onKeyDown={(event) => { if (event.key === 'Enter' && !busy) void keepNow(); }}
          />
          <button type="button" className="app-button app-secondary" disabled={busy} onClick={() => void keepNow()} title="Keeps a copy of the project as it was last saved. Copies you keep are not thrown away with the automatic ones.">Keep this version</button>
        </div>
        {error && <p className="pk-alert pk-alert--warn" role="alert">{error}</p>}
        {entries === null && !error && <p className="app-muted">Looking for earlier versions…</p>}
        {entries && entries.length === 0 && <p className="app-muted">There are no earlier versions yet. A copy is kept when the project is saved, at most one every ten minutes.</p>}
        {entries && entries.length > 0 && (
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, maxHeight: '45vh', overflowY: 'auto' }}>
            {entries.map((entry) => {
              const info = describeHistoryEntry(entry);
              return (
                <li key={entry.file} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 0', borderBottom: '1px solid rgba(128,128,128,0.2)' }}>
                  <span style={{ flex: 1 }}>
                    <strong>{info.when}</strong><br />
                    <span className="app-muted">{info.what}{info.size ? ` · ${info.size}` : ''}</span>
                  </span>
                  {asking === entry.file ? (
                    <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <span className="app-muted" style={{ maxWidth: 200 }}>What is open now is kept as a version first.</span>
                      <button type="button" className="app-button app-secondary" disabled={busy} onClick={() => setAsking(null)}>Cancel</button>
                      <button type="button" className="app-button app-confirm__danger" disabled={busy} onClick={() => void restore(entry)}>Yes, restore</button>
                    </span>
                  ) : (
                    <button type="button" className="app-button app-secondary" disabled={busy} onClick={() => setAsking(entry.file)}>Restore</button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <div className="app-confirm__actions" style={{ marginTop: 12 }}>
          <button type="button" className="app-button app-secondary" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
};

export default ProjectHistoryDialog;
