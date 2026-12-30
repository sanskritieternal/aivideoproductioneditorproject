import React, { useMemo, useState } from 'react';
import { formatDayTime } from '../../utils/formatDay';
import type { RunChange } from './runUpdate';
import { confirmAction, notify } from '../../services/appDialogs';
import { applyImport, approveImport, importReady, previewImport, reopenImport } from '../../scriptgen/importStep.ts';
import { checkNewProject, defaultProjectName, resolveTarget, targetOptions, wantsFilmProject, type ImportTargetId } from '../../scriptgen/importTarget.ts';
import type { ProjectPackageState } from '../../services/projectPackage';
import type { StoryBible } from '../../types';
import { sceneWallCheck } from '../../scriptgen/sceneWallCheck.ts';
import type { Channel } from '../../scriptgen/channels.ts';
import type { ExtraDefinition, Run } from '../../scriptgen/types.ts';
import type { ProjectLink } from './projectLink';

export type ProjectArea = 'script' | 'storyboard' | 'publishing';
type Props = { run: Run; /** The film's channel, if it has one: its narrator voice and character pictures fill what the project does not have. */ channel?: Channel | null; aliases?: Record<string, string>; /** The Library's extras: the finished extras of the builder go to the project's Publishing tab. */ extras?: readonly ExtraDefinition[]; commit: (next: RunChange, immediate?: boolean) => void; project?: ProjectLink | null; onOpenProject?: (area: ProjectArea) => void; onOpenRuns?: () => void };

export const ImportStep: React.FC<Props> = ({ run, channel, aliases, extras, commit, project, onOpenProject, onOpenRuns }) => {
  const [message, setMessage] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const done = run.approved.includes(7);
  const ready = importReady(run);
  const [wanted, setWanted] = useState<ImportTargetId | null>(null);
  const [typedName, setTypedName] = useState<string | null>(null);
  // The film's own folder is used unless the person picks another; it can arrive after this step is shown.
  const [picked, setFolder] = useState<string | null>(null);
  const folder = picked ?? run.folder ?? null;
  const [tried, setTried] = useState(false);
  const [removeGone, setRemoveGone] = useState(false);
  const openHasContent = Boolean(project && (project.state.shotPrompts.length || project.state.references.length || project.state.storyBible.script?.trim()));
  const preferNew = wantsFilmProject({ filmFolder: run.folder, importedBefore: Boolean(run.projectImport), openFolder: project?.folder, openHasContent });
  const options = targetOptions({ hasOpenProject: Boolean(project), desktop: Boolean(project?.createNew && project?.pickFolder), preferNew });
  const choice = resolveTarget(wanted, options);
  const openState = project?.state ?? null;
  // A new project starts empty, so its preview is taken against an empty state; the open project's follows the open project.
  const emptyState = useMemo<ProjectPackageState>(() => ({ storyBible: { title: '' } as StoryBible, references: [], shotPrompts: [], sceneWall: null }), []);
  const state = choice === 'new' ? emptyState : openState;
  const preview = useMemo(() => (ready && state ? previewImport(run, state, aliases, extras) : null), [run, aliases, extras, state?.storyBible, state?.references, state?.shotPrompts, state?.sceneWall, ready]);
  const s = preview?.summary;
  const goneWithMedia = s?.goneShots.filter((entry) => entry.media.length) ?? [];
  const goneEmpty = (s?.goneShots.length ?? 0) - goneWithMedia.length;
  const removing = choice === 'update' && removeGone && Boolean(s?.goneShots.length);
  const record = run.projectImport;
  // Read from the open project as it is now, so after an import it shows the project the package went into. Nothing is switched on here.
  const wall = project ? sceneWallCheck(project.state) : null;
  const projectName = typedName ?? defaultProjectName(s?.title, run.topic);
  const check = checkNewProject(projectName, folder);
  const targetName = choice === 'new' ? check.name || 'the new project' : project?.name ?? 'the project';

  const chooseFolder = async () => {
    try { const picked = await project?.pickFolder?.(); if (picked) setFolder(picked); } catch (error) { setMessage({ tone: 'error', text: error instanceof Error ? error.message : String(error) }); }
  };

  const doImport = async () => {
    if (!project || !state || !preview || !choice) return;
    if (choice === 'new') { setTried(true); if (!check.ok) return; }
    const replaces = [
      ...(preview.summary.replacesScript ? ['the script (the old one is kept as a revision)'] : []),
      ...(preview.summary.overwrites.length ? [`${preview.summary.overwrites.length} story field(s)`] : []),
    ];
    if (removing) replaces.push(`${preview.summary.goneShots.length} shot(s) the film no longer has (they are removed from the storyboard)`);
    if (choice === 'update' && preview.projectHasContent) {
      const ok = await confirmAction(
        `"${project.name}" already has content. Shots are matched by scene and line and references by name, so pictures already made are kept${replaces.length ? `; this will replace ${replaces.join(' and ')}` : ''}. Import into it?`,
        { title: 'Import into this project?', confirmLabel: 'Import' },
      );
      if (!ok) return;
    }
    setBusy(true); setMessage(null);
    try {
      let into = state; let intoName = project.name;
      if (choice === 'new') {
        // Saves and closes the open project the normal way, then makes the empty project; the open project is left as it was saved.
        const made = await project.createNew?.(folder ?? '', check.name);
        if (!made) { setMessage({ tone: 'error', text: 'The new project was not created, so nothing was imported. The open project is unchanged.' }); return; }
        into = made; intoName = check.name;
      }
      const result = applyImport(run, into, aliases, extras, channel, { removeGoneShots: removing });
      project.apply(result.state);
      try { project.applySetup?.(result.pkg); } catch { /* the import is done; Setup keeps what it had */ }
      const counts = { shots: preview.summary.shots, scenes: preview.summary.scenes, references: preview.summary.newReferences + preview.summary.updatedReferences, scriptWords: preview.summary.scriptWords };
      // The answer took a while: put it on the newest run, so what was changed meanwhile is kept (GEN-087).
      commit((current) => approveImport(current, { at: new Date().toISOString(), projectName: intoName, ...counts }), true);
      notify(`Imported ${counts.shots} shots and ${counts.references} references into "${intoName}".${result.channelVoice ? ' The narrator voice came from the channel.' : ''}${result.channelPictures.length ? ` Pictures from the channel: ${result.channelPictures.join(', ')}.` : ''}`, { tone: 'success' });
    } catch (error) {
      setMessage({ tone: 'error', text: error instanceof Error ? error.message : String(error) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {message && <p className={message.tone === 'error' ? 'sg-warning' : 'sg-notice'} role={message.tone === 'error' ? 'alert' : 'status'}>{message.text}</p>}
      <div className="sg-wizard">
        <div className="sg-wizard__form">
          <section className="sg-card" aria-label="Import">
            <div className="sg-editor__head"><h2>Step 7: Import into the project</h2></div>
            <p className="sg-hint">Writes the approved package (brief, research, bible, script, shots{run.extras?.youtube ? ' and the YouTube extras' : ''}{preview && preview.summary.extras.length ? ` and the finished extras (${preview.summary.extras.join(', ')})` : ''}) into the open project or into a new project. It reads the files the way the "Script package folder" import does; nothing is saved to disk first.</p>
            {done && record && (
              <p className="sg-notice" role="status">
                Imported {formatDayTime(record.at)} into "{record.projectName}": {record.shots} shots in {record.scenes} scenes, {record.references} references, {record.scriptWords} words of script.{' '}
                <button type="button" className="sg-link" onClick={() => { commit(reopenImport(run), true); setMessage(null); }}>Reopen it</button> to import again (the project keeps what was imported; a second import merges into it).
              </p>
            )}
            {done && record && wall && <p className={wall.on ? 'sg-notice' : 'sg-warning'} role="status">{wall.text}</p>}
            {done && record && (
              <div className="sg-actions" aria-label="After the import">
                <button type="button" className="app-button app-primary" disabled={!onOpenProject} onClick={() => onOpenProject?.('script')}>Open the project</button>
                <button type="button" className="app-button app-secondary" disabled={!onOpenProject} onClick={() => onOpenProject?.('storyboard')}>Open Storyboard</button>
                <button type="button" className="app-button app-secondary" disabled={!onOpenProject} onClick={() => onOpenProject?.('publishing')}>Open Publishing</button>
                <button type="button" className="app-button app-secondary" disabled={!onOpenRuns} onClick={() => onOpenRuns?.()}>Back to Runs</button>
              </div>
            )}
            {!ready && <p className="sg-warning" role="alert">Approve steps 1 to 5 first.</p>}
            {ready && !project && <p className="sg-warning" role="alert">No project is open. Open or create one, then come back.</p>}
          </section>
          {preview && s && (
            <section className="sg-card" aria-label="What the import will do">
              <h3>What it will do to "{targetName}"</h3>
              <ul className="sg-hint">
                {s.title && <li>Title: {s.title}</li>}
                <li>{s.scriptWords} words of script{s.replacesScript ? ' (replaces the current script; the old one is kept as a revision)' : ''}</li>
                <li>{s.shots} shots in {s.scenes} scenes ({s.newShots} new, {s.updatedShots} updated), {s.narratedShots} with narration</li>
                <li>{s.characters} characters, {s.environments} places, {s.props} props ({s.newReferences} new, {s.updatedReferences} updated)</li>
                {s.chapters > 0 && <li>{s.chapters} chapters</li>}
                {s.extraAssets > 0 && <li>{s.extraAssets} extra asset{s.extraAssets === 1 ? '' : 's'} (thumbnails, posters; the pictures are made later)</li>}
                {s.sources > 0 && <li>{s.sources} research sources, {s.glossaryTerms} glossary terms</li>}
                {(s.musicCues > 0 || s.sfxCues > 0 || s.plannedTransitions > 0) && <li>Sound notes: {s.musicCues} music cue{s.musicCues === 1 ? '' : 's'}, {s.sfxCues} SFX, {s.plannedTransitions} transition{s.plannedTransitions === 1 ? '' : 's'} (written on the shots)</li>}
                {s.leaveOuts > 0 && <li>Leave out: {s.leaveOuts} shot{s.leaveOuts === 1 ? '' : 's'} with things their picture must not show (added to the picture prompt as "Do not include: ...")</li>}
                {s.moodboardNotes > 0 && <li>Moodboard notes: {s.moodboardNotes} (they become notes on the Moodboard)</li>}
                {s.filmLook && <li>Film look: {s.filmLook}{s.filmLookOverrides > 0 ? `; ${s.filmLookOverrides} shot${s.filmLookOverrides === 1 ? '' : 's'} with their own film look setting` : ''}</li>}
                {preview.pkg.story.publishDetails ? <li>YouTube extra: title options, description, tags, settings. It goes to the project's Publishing tab.</li> : null}
                {s.extras.length > 0 && <li>Finished extras: {s.extras.join(', ')}. They go to the project's Publishing tab (an extra imported before is replaced).</li>}
                {(s.missingReferenceImages > 0 || s.missingShotImages > 0) && <li>{s.missingReferenceImages} reference pictures and {s.missingShotImages} shot frames do not exist yet; they are made in the project.</li>}
              </ul>
              {s.changedLines.length > 0 && (
                <div className="sg-hint">
                  <strong>These shots get another line while holding media. Their recordings are marked out of date and can be recorded again:</strong>
                  <ul>{s.changedLines.map((entry) => <li key={entry.shot}>Shot {entry.shot} ({entry.media.join(', ')}): "{entry.before}" → "{entry.after}"</li>)}</ul>
                </div>
              )}
              {s.goneShots.length > 0 && (
                <div className="sg-hint">
                  <strong>The film no longer has {s.goneShots.length} shot{s.goneShots.length === 1 ? '' : 's'} of this project. They are kept unless you tick the box below.</strong>
                  {goneWithMedia.length > 0 && <ul>{goneWithMedia.map((entry) => <li key={entry.was}>Shot {entry.was}{entry.label ? ` (${entry.label})` : ''}{entry.line ? `: "${entry.line}"` : ''}: has {entry.media.join(', ')}{entry.shot !== entry.was ? `; kept as shot ${entry.shot}` : ''}</li>)}</ul>}
                  {goneEmpty > 0 && <p>{goneEmpty} of them {goneEmpty === 1 ? 'has' : 'have'} no picture, clip or recording.</p>}
                  <label className="sg-chip"><input type="checkbox" checked={removeGone} disabled={busy || done} onChange={(event) => setRemoveGone(event.target.checked)} /> Remove these shots from the storyboard</label>
                </div>
              )}
              {channel && (channel.narrator || channel.characters.some((entry) => entry.picture)) && <p className="sg-hint">Channel "{channel.name}": its narrator voice and character pictures are added where the project has none.</p>}
              {s.overwrites.length > 0 && (
                <div className="sg-hint">
                  <strong>These will be replaced:</strong>
                  <ul>{s.overwrites.map((entry) => <li key={entry.field}><em>{entry.field}</em>: "{entry.before}" → "{entry.after}"</li>)}</ul>
                </div>
              )}
              {preview.warnings.length > 0 && <ul className="sg-warnings">{preview.warnings.slice(0, 10).map((text, index) => <li key={index}>{text}</li>)}</ul>}
            </section>
          )}
        </div>
        <aside className="sg-wizard__side">
          <section className="sg-card">
            <h3>Import</h3>
            {ready && (
              <fieldset className="sg-field sg-field--wide" aria-label="Target" disabled={busy || done}>
                <legend className="sg-field__label">Target</legend>
                {options.choices.map((option) => (
                  <div key={option.id}>
                    <label className="sg-chip" title={option.reason}>
                      <input type="radio" name="import-target" checked={choice === option.id} disabled={!option.available} onChange={() => setWanted(option.id)} /> {option.label}
                    </label>
                    {!option.available && option.reason && <p className="sg-hint">{option.reason}</p>}
                  </div>
                ))}
                {choice === 'new' && (
                  <div className="sg-field">
                    <label className="sg-field__label" htmlFor="import-new-name">Project name</label>
                    <input id="import-new-name" className="sg-input" value={projectName} onChange={(event) => setTypedName(event.target.value)} aria-invalid={tried && Boolean(check.nameError)} />
                    {tried && check.nameError && <p className="sg-warning" role="alert">{check.nameError}</p>}
                    <p className="sg-hint">Folder: {folder ? <strong>{folder}</strong> : 'none chosen yet'} <button type="button" className="app-button app-secondary" onClick={() => { void chooseFolder(); }}>{folder ? 'Change folder…' : 'Choose folder…'}</button></p>
                    {tried && check.folderError && <p className="sg-warning" role="alert">{check.folderError}</p>}
                    <p className="sg-hint">Makes a new empty project here and imports the package into it. The open project{project ? ` ("${project.name}")` : ''} is saved first and stays as it is.</p>
                  </div>
                )}
              </fieldset>
            )}
            {choice === 'update' && <p className="sg-hint">{project ? <>Open project: <strong>{project.name}</strong>{preview?.projectHasContent ? ' (it already has content; you will be asked before anything is merged)' : ' (empty)'}. {wall?.text}</> : 'No project is open.'}</p>}
            <div className="sg-actions">
              <button type="button" className="app-button app-primary" disabled={!ready || !preview || !choice || busy || done} title={done ? 'Already imported; reopen the step to import again' : ''} onClick={() => { void doImport(); }}>
                {busy ? 'Importing…' : done ? 'Imported' : choice === 'new' ? 'Create the project and import' : `Import into ${project?.name ?? 'the project'}`}
              </button>
            </div>
          </section>
        </aside>
      </div>
    </>
  );
};

export default ImportStep;
