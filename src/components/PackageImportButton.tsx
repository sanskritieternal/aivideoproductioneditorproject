import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import type { ReferenceItem, SceneWallState, ShotPrompt, StoryBible } from '../types';
import { applyProjectPackage, parseProjectPackage, summarizeProjectPackage, type ParsedProjectPackage, type ProjectPackageSummary } from '../services/projectPackage';
import type { ImportRow } from '../services/projectSetup';
import { notify } from '../services/appDialogs';
import { requestProjectSnapshot, requestSaveSoon } from '../services/saveSoon';
import { markPackageExtraAssetsApplied } from '../services/shotLinks';

type Props = {
  storyBible: StoryBible;
  setStoryBible: React.Dispatch<React.SetStateAction<StoryBible>>;
  references: ReferenceItem[];
  setReferences: React.Dispatch<React.SetStateAction<ReferenceItem[]>>;
  shotPrompts: ShotPrompt[];
  setShotPrompts: React.Dispatch<React.SetStateAction<ShotPrompt[]>>;
  sceneWallState?: SceneWallState | null;
  onChangeSceneWallState?: (next: SceneWallState) => void;
  /** Called with the package after it is applied: fills the Setup page's empty fields and says what it did. */
  onSetupFromPackage?: (pkg: ParsedProjectPackage) => ImportRow[];
  /** Called after the menu item is used, so a surrounding menu can close. */
  onDone?: () => void;
};

type Preview = { folder: string; pkg: ParsedProjectPackage; summary: ProjectPackageSummary; unread: string[] };

const TEXT_FILE = /\.(md|markdown|txt|fountain)$/i;

const readFolder = async (folder: string): Promise<{ files: Array<{ name: string; text: string }>; unread: string[] }> => {
  const electron = window.electron as any;
  const listDir = electron?.mediaBrowse?.listDir;
  const readFile = electron?.project?.readFile;
  if (!listDir || !readFile) throw new Error('Importing a folder needs the desktop app.');
  const read = async (path: string) => new TextDecoder('utf-8').decode(await readFile({ filePath: path }));
  const listing = await listDir({ dirPath: folder });
  if (!listing?.ok) throw new Error(listing?.error || `Could not read ${folder}.`);
  const entries = listing.entries as Array<{ name: string; path: string; isDir: boolean; size: number }>;
  const wanted = entries.filter((entry) => !entry.isDir && TEXT_FILE.test(entry.name));
  // The Extras folder holds the YouTube metadata sheet and the finished extras of the Script Generator's builder; they keep the folder in their name so the reader can tell them from the five files.
  const extras = entries.find((entry) => entry.isDir && /^extras$/i.test(entry.name));
  const extrasPaths = new Set<string>();
  if (extras) {
    const inner = await listDir({ dirPath: extras.path });
    if (inner?.ok) {
      const found = (inner.entries as typeof entries).filter((entry) => !entry.isDir && TEXT_FILE.test(entry.name));
      for (const entry of found) extrasPaths.add(entry.path);
      wanted.push(...found);
    }
  }
  const files: Array<{ name: string; text: string }> = [];
  const unread: string[] = [];
  for (const entry of wanted) {
    if (entry.size > 5_000_000) { unread.push(`"${entry.name}" is larger than 5 MB and was skipped.`); continue; }
    try { files.push({ name: extrasPaths.has(entry.path) ? `Extras/${entry.name}` : entry.name, text: await read(entry.path) }); } catch (error) { unread.push(`"${entry.name}" could not be read: ${error instanceof Error ? error.message : String(error)}`); }
  }
  if (files.length === 0) throw new Error(`No .md, .txt or .fountain files were found in ${folder}.`);
  return { files, unread };
};

/** Imports a script package folder (brief, research, bible, script, shots, Extras) into the open project, with a preview first. */
export const PackageImportButton: React.FC<Props> = ({ storyBible, setStoryBible, references, setReferences, shotPrompts, setShotPrompts, sceneWallState, onChangeSceneWallState, onSetupFromPackage, onDone }) => {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);

  const choose = async () => {
    onDone?.();
    const electron = window.electron as any;
    if (!electron?.project?.selectFolder) { notify('Importing a folder needs the desktop app.', { tone: 'warning' }); return; }
    setBusy(true);
    try {
      const folder = await electron.project.selectFolder();
      if (!folder) return;
      const { files, unread } = await readFolder(folder);
      const pkg = parseProjectPackage(files);
      if (Object.keys(pkg.files).length === 0) throw new Error(`Nothing was recognised. ${pkg.warnings.join(' ')}`.trim());
      const summary = summarizeProjectPackage(pkg, { storyBible, references, shotPrompts, sceneWall: sceneWallState ?? null });
      setPreview({ folder, pkg, summary, unread });
    } catch (error) {
      notify(`Import failed: ${error instanceof Error ? error.message : String(error)}`, { tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const apply = () => {
    if (!preview) return;
    // The saved project is kept as a version first, so an import can be undone with Restore Earlier Version.
    requestProjectSnapshot('before-import');
    const result = applyProjectPackage({ storyBible, references, shotPrompts, sceneWall: sceneWallState ?? null }, preview.pkg);
    markPackageExtraAssetsApplied();
    setStoryBible(() => result.state.storyBible);
    setReferences(() => result.state.references);
    setShotPrompts(() => result.state.shotPrompts);
    if (result.state.sceneWall && onChangeSceneWallState) onChangeSceneWallState(result.state.sceneWall);
    const setupRows = onSetupFromPackage ? onSetupFromPackage(preview.pkg) : [];
    const setupFilled = setupRows.filter((row) => row.result === 'filled').length;
    const setupKept = setupRows.filter((row) => row.result === 'kept').length;
    const r = result.report as unknown as Record<string, unknown>;
    notify(`Imported ${preview.summary.shots} shots, ${preview.summary.newReferences + preview.summary.updatedReferences} references${preview.summary.chapters ? `, ${preview.summary.chapters} chapters` : ''}${r && Array.isArray(r.skipped) && r.skipped.length ? `. ${r.skipped.length} item(s) were skipped.` : '.'}${setupFilled || setupKept ? ` Setup: ${setupFilled} setting${setupFilled === 1 ? '' : 's'} filled from the package${setupKept ? `, ${setupKept} you already chose kept` : ''} (see the Setup page).` : ''}`, { tone: 'success' });
    setPreview(null);
    // The import is a bulk action: write the project now instead of waiting for the next autosave.
    requestSaveSoon();
  };

  const s = preview?.summary;
  const warnings = preview ? [...preview.unread, ...preview.pkg.warnings] : [];
  return (
    <>
      <button type="button" className="app-menu-item" disabled={busy} onClick={() => { void choose(); }}>
        {busy ? 'Reading the folder…' : 'Script package folder…'}
      </button>
      {preview && s && createPortal(
        <div className="app-confirm__backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setPreview(null); }}>
          <div className="app-confirm" role="dialog" aria-modal="true" aria-label="Import preview" style={{ width: 'min(720px, 94vw)', maxHeight: '90vh', overflow: 'auto' }}>
            <h2 className="app-confirm__title">Import this package?</h2>
            <p className="app-confirm__message">{preview.folder}</p>
            <ul className="text-sm" style={{ margin: '8px 0 8px 18px', listStyle: 'disc' }}>
              {s.title && <li>Title: {s.title}</li>}
              <li>{s.scriptWords} words of script{s.replacesScript ? ' (replaces the current script; the old one is kept as a revision)' : ''}</li>
              <li>{s.shots} shots in {s.scenes} scenes ({s.newShots} new, {s.updatedShots} updated), {s.narratedShots} with narration</li>
              <li>{s.characters} characters, {s.environments} places, {s.props} props ({s.newReferences} new, {s.updatedReferences} updated)</li>
              {s.chapters > 0 && <li>{s.chapters} chapters</li>}
              {s.extraAssets > 0 && <li>{s.extraAssets} extra asset{s.extraAssets === 1 ? '' : 's'} (thumbnails, posters; the pictures are made later)</li>}
              {s.sources > 0 && <li>{s.sources} research sources, {s.glossaryTerms} glossary terms</li>}
              {s.filmLook && <li>Film look: {s.filmLook}{s.filmLookOverrides > 0 ? `; ${s.filmLookOverrides} shot${s.filmLookOverrides === 1 ? '' : 's'} with their own film look setting` : ''}</li>}
              {preview.pkg.story.publishDetails ? <li>YouTube publish details (title options, description, tags, settings)</li> : null}
              {s.extras.length > 0 ? <li>Finished extras for the Publishing tab: {s.extras.join(', ')}</li> : null}
              {preview.pkg.story.moodboardNotes ? <li>{Object.keys(preview.pkg.story.moodboardNotes as Record<string, string>).length} moodboard notes</li> : null}
              <li>Read as: {Object.entries(preview.pkg.files).map(([kind, name]) => `${kind} (${name})`).join(', ')}</li>
            </ul>
            {s.overwrites.length > 0 && (
              <div className="text-sm">
                <strong>These will be replaced:</strong>
                <ul style={{ margin: '4px 0 8px 18px', listStyle: 'disc' }}>
                  {s.overwrites.map((entry) => <li key={entry.field}><em>{entry.field}</em>: "{entry.before}" → "{entry.after}"</li>)}
                </ul>
              </div>
            )}
            {warnings.length > 0 && (
              <div className="text-sm">
                <strong>Notes ({warnings.length}):</strong>
                <ul style={{ margin: '4px 0 8px 18px', listStyle: 'disc' }}>{warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul>
              </div>
            )}
            <p className="text-xs" style={{ opacity: 0.8 }}>Generated images and clips are kept. Nothing is generated by the import.</p>
            <div className="app-confirm__actions">
              <button type="button" className="app-button app-secondary" onClick={() => setPreview(null)}>Cancel</button>
              <button type="button" className="app-button app-primary" onClick={apply}>Import into this project</button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
};
