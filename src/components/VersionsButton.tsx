import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ShotPrompt, StoryBible } from '../types';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { notify } from '../services/appDialogs';
import { keepReplacedCopy } from '../services/keepWork';
import { readProjectMetaFile } from '../services/projectService';
import { diffScript, diffShots, readCopyName, restoredShots, type VersionKind } from '../services/versions';

type Props = {
  projectPath: string | null | undefined;
  className?: string;
} & (
  | { kind: 'script'; storyBible: StoryBible; updateBible: (changes: Partial<StoryBible>) => void }
  | { kind: 'shot-list'; shots: ShotPrompt[]; setShotPrompts: (next: ShotPrompt[]) => void }
);

type Version = { id: string; label: string; when: Date; load: () => Promise<string | ShotPrompt[]> };

const listCopies = async (projectPath: string, kind: VersionKind): Promise<Version[]> => {
  const list = (window as any).electron?.mediaBrowse?.listDir;
  if (!list) return [];
  let entries: Array<{ name: string }> = [];
  // No folder yet means no copies.
  try { entries = (await list({ dirPath: `${projectPath.replace(/[/\\]+$/, '')}/history/replaced` })).entries || []; } catch { return []; }
  return entries.flatMap(({ name }) => {
    const read = readCopyName(name);
    if (!read || read.kind !== kind) return [];
    return [{
      id: name,
      label: 'Saved copy',
      when: read.when,
      load: async () => {
        const data = JSON.parse((await readProjectMetaFile(projectPath, `history/replaced/${name}`)) || 'null');
        if (kind === 'script') return String(data?.script ?? '');
        if (!Array.isArray(data)) throw new Error('That copy could not be read.');
        return data as ShotPrompt[];
      },
    }];
  });
};

const VersionsDialog: React.FC<Props & { onClose: () => void }> = (props) => {
  const { kind, projectPath, onClose } = props;
  const [copies, setCopies] = useState<Version[]>([]);
  const [picked, setPicked] = useState<{ version: Version; data: string | ShotPrompt[] } | null>(null);
  const [error, setError] = useState('');
  // Asked inside this window: the app's own question box would open underneath it.
  const [asking, setAsking] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useDialogFocus(ref, true, onClose);
  const reload = () => { if (projectPath) void listCopies(projectPath, kind).then(setCopies); };
  useEffect(reload, [projectPath, kind]);

  const revisions: Version[] = props.kind === 'script'
    ? (props.storyBible.scriptRevisions || []).map((entry) => ({ id: entry.id, label: entry.label, when: new Date(entry.createdAt), load: async () => entry.script }))
    : [];
  const versions = [...revisions, ...copies].sort((a, b) => b.when.getTime() - a.when.getTime());

  const show = async (version: Version) => {
    setError('');
    setAsking(false);
    try { setPicked({ version, data: await version.load() }); } catch (e) { setPicked(null); setError(e instanceof Error ? e.message : String(e)); }
  };
  const openData = () => (props.kind === 'script' ? { script: props.storyBible.script || '' } : props.shots);
  const keep = async () => {
    setError('');
    try {
      await keepReplacedCopy(projectPath, kind, openData());
      reload();
      notify('Kept this version.', { tone: 'success' });
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  };
  const restore = async () => {
    if (!picked) return;
    const what = kind === 'script' ? 'script' : 'shot list';
    setAsking(false);
    try {
      // Nothing is replaced unless the copy of what is open was written.
      await keepReplacedCopy(projectPath, kind, openData());
    } catch (e) { setError(`Nothing was changed: the open ${what} could not be saved first. ${e instanceof Error ? e.message : String(e)}`); return; }
    if (props.kind === 'script') props.updateBible({ script: picked.data as string });
    else props.setShotPrompts(restoredShots(picked.data as ShotPrompt[], props.shots));
    notify(`The ${what} from ${picked.version.when.toLocaleString()} is back.`, { tone: 'success' });
    onClose();
  };

  const comparison = () => {
    if (!picked) return <p className="app-muted">Pick a version to compare it with the open one.</p>;
    if (props.kind === 'script') {
      const lines = diffScript(picked.data as string, props.storyBible.script || '');
      if (lines.every((line) => line.change === 'same')) return <p className="app-muted">The same as the open script.</p>;
      return (
        <pre style={{ whiteSpace: 'pre-wrap', fontSize: 'var(--fs-xs)', margin: 0 }}>
          {lines.map((line, i) => <div key={i} style={{ color: line.change === 'removed' ? 'var(--app-danger)' : line.change === 'added' ? 'var(--app-success)' : 'inherit' }}>{line.change === 'removed' ? '− ' : line.change === 'added' ? '+ ' : '  '}{line.text}</div>)}
        </pre>
      );
    }
    const changes = diffShots(picked.data as ShotPrompt[], props.shots);
    if (!changes.length) return <p className="app-muted">The same shots and words as the open list.</p>;
    return (
      <ul style={{ fontSize: 'var(--fs-xs)', margin: 0, paddingLeft: 18 }}>
        {changes.map((entry, i) => (
          <li key={i}><strong>Shot {entry.shot}</strong>: {entry.change}{entry.before ? <div style={{ color: 'var(--app-danger)' }}>− {entry.before}</div> : null}{entry.after ? <div style={{ color: 'var(--app-success)' }}>+ {entry.after}</div> : null}</li>
        ))}
      </ul>
    );
  };

  return createPortal(
    <div className="app-confirm__backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div ref={ref} className="app-confirm" role="dialog" aria-modal="true" aria-label={kind === 'script' ? 'Script versions' : 'Shot list versions'} data-testid="versions-dialog" style={{ width: 'min(1000px, 94vw)', maxWidth: '94vw', maxHeight: '90vh', overflow: 'auto' }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <h3 className="app-confirm__title" style={{ margin: 0 }}>{kind === 'script' ? 'Script versions' : 'Shot list versions'}</h3>
          <span style={{ flex: 1 }} />
          <button type="button" className="app-button app-secondary" disabled={!projectPath} onClick={() => void keep()}>Keep this version</button>
          <button type="button" className="app-button app-primary" disabled={!picked} onClick={() => setAsking(true)}>Restore</button>
          <button type="button" className="app-button app-secondary" onClick={onClose}>Close</button>
        </div>
        {asking && picked && (
          <div className="pk-alert pk-alert--warn" role="alertdialog" aria-label="Restore this version?" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ flex: 1 }}>Bring back the {kind === 'script' ? 'script' : 'shot list'} from {picked.version.when.toLocaleString()}? The open one is saved as a version first.</span>
            <button type="button" className="app-button app-primary" data-testid="versions-confirm" onClick={() => void restore()}>Yes, restore</button>
            <button type="button" className="app-button app-secondary" onClick={() => setAsking(false)}>Cancel</button>
          </div>
        )}
        {!projectPath && <p className="app-muted">Save the project to keep versions.</p>}
        {error && <p className="pk-alert pk-alert--warn" role="alert">{error}</p>}
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(200px, 1fr) 3fr', gap: 12, marginTop: 10 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: '65vh', overflow: 'auto' }}>
            {versions.length === 0 && <p className="app-muted">No earlier versions yet. One is saved before the app replaces your work, and when you press Keep this version.</p>}
            {versions.map((version) => (
              <button key={version.id} type="button" className={`app-button ${picked?.version.id === version.id ? 'app-primary' : 'app-secondary'}`} style={{ justifyContent: 'flex-start', textAlign: 'left' }} onClick={() => void show(version)}>
                {version.label} · {version.when.toLocaleString()}
              </button>
            ))}
          </div>
          <div style={{ maxHeight: '65vh', overflow: 'auto' }}>{comparison()}</div>
        </div>
      </div>
    </div>,
    document.body,
  );
};

/** Opens the earlier versions of the script or the shot list (audit WP-43). */
export const VersionsButton: React.FC<Props> = (props) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={props.className || 'app-button app-secondary'} onClick={() => setOpen(true)}>Versions</button>
      {open && <VersionsDialog {...props} onClose={() => setOpen(false)} />}
    </>
  );
};
