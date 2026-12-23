import { formatDayTime } from '../utils/formatDay';
import React, { useCallback, useEffect, useState } from 'react';
import { notify } from '../services/appDialogs';
import {
  applyProjectMediaRelinks, listProjectMediaTrash, moveProjectMediaToTrash, restoreProjectMediaFromTrash, scanProjectMediaHealth, searchProjectMediaRelinks,
} from '../services/projectService';
import type { ProjectMediaReport } from '../types';
import { useDialogFocus } from '../hooks/useDialogFocus';

type Props = { folderPath: string; onClose: () => void };

const size = (bytes: number) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/**
 * Looks at the media folder of the saved project: files nothing uses, pictures or clips the project expects but cannot find, and copies of the
 * same file. Cleaning up moves files to the project's .trash folder (nothing is deleted) and can be undone. Relinking copies a found file to
 * the place the project expects it. The scan reads the last saved version, so save first.
 */
const MediaHealthDialog: React.FC<Props> = ({ folderPath, onClose }) => {
  const dialogRef = React.useRef<HTMLDivElement>(null);
  useDialogFocus(dialogRef, true, onClose);
  const [report, setReport] = useState<ProjectMediaReport | null>(null);
  const [trash, setTrash] = useState<Array<{ stamp: string; movedAt: string; files: string[] }>>([]);
  const [relinks, setRelinks] = useState<Array<{ path: string; found: string[] }> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    setBusy(true);
    try {
      setError(null);
      setReport(await scanProjectMediaHealth(folderPath));
      setTrash(await listProjectMediaTrash(folderPath));
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  }, [folderPath]);
  useEffect(() => { void refresh(); }, [refresh]);

  const unusedCopies = report ? report.duplicates.flatMap((group) => group.copies.filter((copy) => !copy.referenced).map((copy) => copy.path)) : [];
  const cleanable = report ? [...new Set([...report.orphans.map((file) => file.path), ...unusedCopies])] : [];

  const cleanUp = async (paths: string[]) => {
    setBusy(true);
    try {
      const result = await moveProjectMediaToTrash(folderPath, paths);
      notify(`${result.moved.length} file${result.moved.length === 1 ? '' : 's'} moved to the project's .trash folder${result.skipped.length ? `; ${result.skipped.length} left where they were` : ''}.`, { tone: 'success' });
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };
  const undo = async (stamp: string) => {
    setBusy(true);
    try {
      const result = await restoreProjectMediaFromTrash(folderPath, stamp);
      notify(`${result.restored.length} file${result.restored.length === 1 ? '' : 's'} put back${result.kept.length ? `; ${result.kept.length} stay in the trash because their place is taken again` : ''}.`, { tone: 'success' });
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };
  const search = async () => {
    setBusy(true);
    try {
      const result = await searchProjectMediaRelinks(folderPath);
      if (!result.cancelled) setRelinks(result.matches);
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };
  const relink = async () => {
    if (!relinks) return;
    setBusy(true);
    try {
      const pairs = relinks.filter((match) => match.found.length === 1).map((match) => ({ path: match.path, found: match.found[0] }));
      const result = await applyProjectMediaRelinks(folderPath, pairs);
      notify(`${result.done.length} file${result.done.length === 1 ? '' : 's'} copied back into the project${result.failed.length ? `; ${result.failed.length} could not be copied` : ''}.`, { tone: result.failed.length ? 'warning' : 'success' });
      setRelinks(null);
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };

  return (
    <div ref={dialogRef} className="app-confirm__backdrop" role="dialog" aria-modal="true" aria-label="Media health" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="app-confirm" style={{ maxWidth: 680, width: '94vw', maxHeight: '88vh', overflowY: 'auto' }} data-automation-id="media.health">
        <h2 className="app-confirm__title">Media health</h2>
        <p className="app-confirm__message">What is in this project's media folder and what the project uses. This reads the last saved version of the project. Cleaning up moves files to the project's .trash folder; nothing is deleted and you can put them back.</p>
        {error && <p className="pk-alert pk-alert--warn" role="alert">{error}</p>}
        {!report && !error && <p>Looking…</p>}
        {report && (
          <div className="space-y-3 text-sm">
            <p data-automation-id="media.health.summary">{report.files} files ({size(report.bytes)}), {report.referenced} used by the project.</p>
            <section>
              <h3 className="font-semibold">Not used by the project ({report.orphans.length}{report.orphans.length ? `, ${size(report.orphanBytes)}` : ''})</h3>
              {report.orphans.length === 0 ? <p className="text-fg-muted">None.</p> : (
                <ul className="max-h-32 overflow-y-auto text-xs text-fg-muted">{report.orphans.slice(0, 200).map((file) => <li key={file.path}>{file.path} · {size(file.size)}</li>)}{report.orphans.length > 200 ? <li>and {report.orphans.length - 200} more</li> : null}</ul>
              )}
            </section>
            <section>
              <h3 className="font-semibold">Copies of the same file ({report.duplicates.length} group{report.duplicates.length === 1 ? '' : 's'})</h3>
              {report.duplicates.length === 0 ? <p className="text-fg-muted">None.</p> : (
                <ul className="max-h-32 overflow-y-auto text-xs text-fg-muted">{report.duplicates.slice(0, 100).map((group) => <li key={group.hash}>{group.keep} has {group.copies.length} cop{group.copies.length === 1 ? 'y' : 'ies'} ({group.copies.filter((copy) => !copy.referenced).length} unused)</li>)}</ul>
              )}
            </section>
            <section>
              <h3 className="font-semibold">Expected by the project but not found ({report.missing.length})</h3>
              {report.missing.length === 0 ? <p className="text-fg-muted">None.</p> : (
                <>
                  <ul className="max-h-32 overflow-y-auto text-xs text-fg-muted">{report.missing.slice(0, 200).map((path) => <li key={path}>{path}</li>)}{report.missing.length > 200 ? <li>and {report.missing.length - 200} more</li> : null}</ul>
                  <button type="button" className="app-button app-secondary text-xs" disabled={busy} onClick={() => void search()} data-automation-id="media.health.relink">Look for them in another folder…</button>
                  {relinks && (
                    <div className="mt-2 text-xs" data-automation-id="media.health.relink.results">
                      <p>{relinks.filter((match) => match.found.length === 1).length} found exactly once, {relinks.filter((match) => match.found.length > 1).length} found more than once (not copied: check them by hand), {relinks.filter((match) => match.found.length === 0).length} not found.</p>
                      <button type="button" className="app-button app-primary text-xs" disabled={busy || !relinks.some((match) => match.found.length === 1)} onClick={() => void relink()}>Copy the ones found once into the project</button>
                    </div>
                  )}
                </>
              )}
            </section>
            {trash.length > 0 && (
              <section>
                <h3 className="font-semibold">Moved to the trash earlier</h3>
                <ul className="text-xs text-fg-muted">{trash.slice(0, 10).map((batch) => (
                  <li key={batch.stamp} className="flex items-center gap-2">
                    <span className="flex-1">{formatDayTime(batch.movedAt)} · {batch.files.length} file{batch.files.length === 1 ? '' : 's'}</span>
                    <button type="button" className="app-button app-secondary px-2 py-0.5 text-[10px]" disabled={busy} onClick={() => void undo(batch.stamp)}>Put back</button>
                  </li>
                ))}</ul>
              </section>
            )}
          </div>
        )}
        <div className="app-confirm__actions">
          <button type="button" className="app-button app-secondary" onClick={() => void refresh()} disabled={busy}>Scan again</button>
          <button type="button" className="app-button app-secondary" onClick={() => void cleanUp(cleanable)} disabled={busy || cleanable.length === 0} data-automation-id="media.health.cleanup">Move {cleanable.length} unused file{cleanable.length === 1 ? '' : 's'} to the trash</button>
          <button type="button" className="app-button app-primary" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
};

export default MediaHealthDialog;
