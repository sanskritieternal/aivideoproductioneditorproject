/** The Blueprint view of one episode: made from the plain script, never the other way round (plan 108, stage 7). */
import React, { useState } from 'react';
import { confirmAction, notify } from '../services/appDialogs';
import { auditWithStory, applyToPlain, askApplied, blueprintStale, continuityProtocolBlock, makeBlueprint, saveBlueprint } from './blueprint';
import type { Applied } from './blueprint';
import { auteurLibraryName } from './auteurSave';
import { blueprintName } from './blueprintName';
import { syncParts } from './parts';
import { changeEpisode, findEpisode } from './series';
import type { StepProps } from './SeriesBuilder';
import { extrasOf } from './projectExtras';
import { AiButton, Panel, useTextModel } from './seriesUi';

export const BlueprintPanel: React.FC<Pick<StepProps, 'series' | 'change' | 'episodeId' | 'project'>> = ({ series, change, episodeId, project }) => {
  const { busy, run } = useTextModel();
  const [problems, setProblems] = useState<string[]>([]);
  const [before, setBefore] = useState('');
  const [after, setAfter] = useState('');
  const [offer, setOffer] = useState<Applied | null>(null);
  const found = findEpisode(series, episodeId);
  if (!found) return null;
  const { episode, number } = found;
  const blueprint = episode.blueprint;
  const stale = blueprintStale(episode);
  const audit = blueprint ? auditWithStory(series, episodeId, blueprint.text) : [];
  const make = () => run('Make the Blueprint', async (ask) => {
    const result = await makeBlueprint(series, episodeId, ask);
    setProblems(result.messages);
    if (!result.ok) { notify('The Blueprint has errors, so it was not kept. They are listed under the button.', { tone: 'warning' }); return; }
    await change((old) => saveBlueprint(old, episodeId, result.text, new Date().toISOString()));
    notify(`The Blueprint of episode ${number} is made. The plain script was not changed.`, { tone: 'success' });
  });
  const open = async () => {
    if (!blueprint) return;
    const library = extrasOf(project).auteur;
    if (library) {
      // Saved in the Auteur script library under "<Series> S01E08 - Title" and selected there. A script of the same name is replaced only after a yes.
      const name = auteurLibraryName(series, episodeId);
      if (library.exists?.(name) && !(await confirmAction(`A script called "${name}" is already in the Auteur library. Replace its text with this Blueprint? This cannot be undone.`, { confirmLabel: 'Replace it', danger: true }))) return;
      const saved = await library.save(name, blueprint.text, series.title);
      if (saved) {
        notify(`The Blueprint is saved in the Auteur library as "${name}" and open on the page.`, { tone: 'success' });
        if (library.open) library.open(saved.id); else project?.show('AUTEUR_SCRIPT_STUDIO');
        return;
      }
      notify('The Blueprint could not be saved in the Auteur library. It is copied instead.', { tone: 'warning' });
    }
    try { await navigator.clipboard.writeText(blueprint.text); notify(`The Blueprint is copied. In Auteur Script Studio paste it and save it as "${blueprintName(series, episodeId)}".`, { tone: 'success' }); } catch { notify('The text could not be copied. Select it below and copy it by hand.', { tone: 'warning' }); }
    project?.show('AUTEUR_SCRIPT_STUDIO');
  };
  const ask = () => run('Find the place', async (send) => {
    const result = await askApplied(episode.script, { before: before.split(/\r?\n/), after: after.split(/\r?\n/) }, send);
    setOffer(result);
    if ('error' in result) notify(result.error, { tone: 'warning' });
  });
  const accept = async () => {
    if (!offer || 'error' in offer) return;
    const done = applyToPlain(episode.script, offer.before, offer.after);
    if ('error' in done) { notify(done.error, { tone: 'warning' }); return; }
    await change((old) => changeEpisode(old, episodeId, (now) => syncParts({ ...now, script: done.script })));
    setOffer(null); setBefore(''); setAfter('');
    notify('The change is in the plain script. Make the Blueprint again to bring it up to date.', { tone: 'success' });
  };
  return (
    <Panel title={`Blueprint of episode ${number}`} end={<AiButton name="Make the Blueprint" busy={busy} disabled={!episode.script.trim()} onClick={() => { void make(); }} />}>
      <p className="text-[11px] text-fg-muted">The Blueprint is a view of the plain script for Auteur Script Studio. Changes go back into the plain script only when you accept them below.</p>
      {problems.length > 0 && <ul className="list-disc pl-5 text-xs text-danger" role="alert">{problems.map((line) => <li key={line}>{line}</li>)}</ul>}
      {blueprint && (
        <>
          {stale && <p className="text-xs text-warn" role="status">STALE: the script changed after this Blueprint was made. Make it again to match.</p>}
          <label className="block text-xs text-fg-muted"><span className="mb-1 block">Blueprint text (read only)</span><textarea readOnly rows={10} className="app-textarea w-full font-mono text-xs text-fg" value={blueprint.text} /></label>
          <div className="rounded-lg border border-line bg-surface p-2"><p className="mb-1 text-xs font-semibold text-fg">Continuity protocol (read only, built from the story so far)</p><pre className="max-h-40 overflow-auto whitespace-pre-wrap text-xs text-fg-muted" dir="auto">{continuityProtocolBlock(series, episodeId) || 'Nothing to carry yet.'}</pre></div>
          {audit.length > 0 && <ul className="space-y-1 text-xs">{audit.map((note, index) => <li key={`${note.lensNumber}-${index}`} className={note.severity === 'warn' ? 'text-warn' : 'text-fg-muted'}>{note.lensName}{note.line ? `, line ${note.line}` : ''}: {note.message}</li>)}</ul>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className="app-button app-secondary" onClick={() => { void open(); }}>Open in Auteur Script Studio</button>
            {stale && <button type="button" className="app-button app-secondary" disabled={Boolean(busy)} onClick={() => { void make(); }}>Regenerate</button>}
          </div>
          <div className="space-y-2 border-t border-line pt-3">
            <p className="text-xs font-semibold text-fg">Apply a change card to the plain script</p>
            <div className="grid gap-2 md:grid-cols-2">
              <label className="text-xs text-fg-muted">Text before<textarea rows={3} className="app-textarea mt-1 w-full text-sm text-fg" value={before} onChange={(event) => { setBefore(event.target.value); setOffer(null); }} /></label>
              <label className="text-xs text-fg-muted">Text after<textarea rows={3} className="app-textarea mt-1 w-full text-sm text-fg" value={after} onChange={(event) => { setAfter(event.target.value); setOffer(null); }} /></label>
            </div>
            <AiButton name="Find the place" busy={busy} disabled={!before.trim()} onClick={() => { void ask(); }} />
            {offer && !('error' in offer) && (
              <div className="space-y-2 rounded-lg border border-line bg-surface p-3 text-xs">
                <p className="font-semibold text-fg">The plain script would change like this:</p>
                <pre className="whitespace-pre-wrap text-danger" dir="auto">{offer.before}</pre>
                <pre className="whitespace-pre-wrap text-success" dir="auto">{offer.after}</pre>
                {offer.note && <p className="text-fg-muted">{offer.note}</p>}
                <div className="flex gap-2"><button type="button" className="app-button app-primary" onClick={() => { void accept(); }}>Accept</button><button type="button" className="app-button app-quiet" onClick={() => setOffer(null)}>Refuse</button></div>
              </div>
            )}
          </div>
        </>
      )}
    </Panel>
  );
};
