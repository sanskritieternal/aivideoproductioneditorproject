/** Step 4: the script and the looks of one episode, the check, and the way to Project work. */
import React, { useState } from 'react';
import { confirmAction, notify } from '../services/appDialogs';
import { BlueprintPanel } from './BlueprintPanel';
import { ChecklistPanel } from './ChecklistPanel';
import { EpisodeWorldBox } from './EpisodeWorldBox';
import { PartsStrip } from './PartsStrip';
import { writeAuteurEpisode } from './auteurMode';
import { syncParts } from './parts';
import type { ScriptCheck } from './scriptChecklist';
import { readScript, scriptPrompt, SCRIPT_SCHEMA } from './seriesAi';
import { changeEpisode, episodeState, findEpisode, setEpisodeLook } from './series';
import type { StepProps } from './SeriesBuilder';
import { AiButton, Field, Panel, useTextModel } from './seriesUi';
import { StorySoFarPanel } from './StorySoFarPanel';

/** Results stay while the app is open, so going to another step does not ask (and pay) again. */
const checks = new Map<string, ScriptCheck>();

export const EpisodesStep: React.FC<StepProps> = ({ series, change, episodeId, pick, setReviewData, shotPrompts, storyBible, project }) => {
  const { busy, run } = useTextModel();
  const [, redraw] = useState(0);
  const [member, setMember] = useState('');
  const [scene, setScene] = useState(2);
  const found = findEpisode(series, episodeId);
  if (!found) return <p className="text-sm text-fg-muted">Make an episode in step 1 or 3 first.</p>;
  const { episode, number } = found;
  const write = async () => {
    if (episode.script.trim() && !(await confirmAction('Write this script again? The script that is here now is replaced. This cannot be undone.', { confirmLabel: 'Write again', danger: true }))) return;
    await run('Write the script', async (ask) => {
      let script: string;
      if (series.scriptMode === 'auteur') {
        const made = await writeAuteurEpisode(series, episodeId, ask);
        if (made.ok === false) { notify(`The model did not give a valid Auteur Script. ${made.messages.join(' ')}`, { tone: 'warning' }); return; }
        script = made.script;
      } else script = readScript(await ask(scriptPrompt(series, episodeId), SCRIPT_SCHEMA));
      await change((entry) => changeEpisode(entry, episodeId, (now) => syncParts({ ...now, script })));
      notify(`The script of episode ${number} is written. Read it before you send it.`, { tone: 'success' });
    });
  };
  const chosen = series.cast.find((entry) => entry.id === member) ?? series.cast.find((entry) => entry.looks.length > 1);
  return (
    <div className="space-y-4">
      <label className="text-xs text-fg-muted">Episode <select className="app-select mt-1 text-sm" value={episodeId} onChange={(event) => pick(event.target.value)}>{series.seasons.flatMap((season) => season.episodes).map((entry, index) => <option key={entry.id} value={entry.id}>{index + 1}. {entry.title || 'No title'} ({episodeState(entry)})</option>)}</select></label>
      <Panel key={episodeId} title={`Script of episode ${number}`} end={<AiButton name="Write the script" busy={busy} onClick={() => { void write(); }} />}>
        <PartsStrip series={series} change={change} episodeId={episodeId} pick={pick} />
        <Field label="Script" rows={16} value={episode.script} onSave={(script) => { void change((entry) => changeEpisode(entry, episodeId, (now) => syncParts({ ...now, script }))); }} />
        {episode.source && episode.source !== episode.script && <details><summary className="cursor-pointer text-xs text-fg-muted">The piece of the story it comes from</summary><pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap rounded-lg border border-line bg-surface p-3 text-xs text-fg" dir="auto">{episode.source}</pre></details>}
      </Panel>
      <EpisodeWorldBox series={series} change={change} episodeId={episodeId} />
      <StorySoFarPanel series={series} change={change} episodeId={episodeId} setReviewData={setReviewData} shotPrompts={shotPrompts} storyBible={storyBible} />
      {series.scriptMode === 'plain-blueprint' && <BlueprintPanel series={series} change={change} episodeId={episodeId} project={project} />}
      {series.scriptMode === 'auteur' && <p className="rounded-xl border border-line bg-panel p-3 text-xs text-fg-muted">Auteur-only mode: this episode is an Auteur Script, one text. The writer makes an Auteur Script. A part marker stands in front of a beat and is kept beside the script, not in it, so the beat numbers and the Auteur check stay as they are. A part cannot be moved to its own episode in this mode.</p>}
      <Panel title="Looks in this episode">
        {!series.cast.length && <p className="text-xs text-fg-muted">Add the cast in step 2 first.</p>}
        <div className="grid gap-3 md:grid-cols-2">
          {series.cast.map((entry) => {
            const first = episode.looks.find((look) => look.castId === entry.id && (look.fromScene ?? 1) === 1)?.lookId ?? entry.looks[0]?.id ?? '';
            const later = episode.looks.filter((look) => look.castId === entry.id && (look.fromScene ?? 1) > 1);
            return (
              <div key={entry.id} className="text-xs text-fg-muted">
                <label><span className="mb-1 block">{entry.name}</span><select className="app-select w-full text-sm" value={first} onChange={(event) => { const lookId = event.target.value; void change((old) => changeEpisode(old, episodeId, (now) => setEpisodeLook(now, { castId: entry.id, lookId, fromScene: 1 }))); }}>{entry.looks.map((look) => <option key={look.id} value={look.id}>{look.name}</option>)}</select></label>
                {later.map((look) => <p key={look.fromScene} className="mt-1 text-fg">From scene {look.fromScene}: {entry.looks.find((item) => item.id === look.lookId)?.name} <button type="button" className="text-accent underline" onClick={() => { void change((old) => changeEpisode(old, episodeId, (now) => ({ ...now, looks: now.looks.filter((item) => !(item.castId === look.castId && item.fromScene === look.fromScene)) }))); }}>Take out</button></p>)}
              </div>
            );
          })}
        </div>
        {chosen && (
          <div className="flex flex-wrap items-end gap-2 border-t border-line pt-3 text-xs text-fg-muted">
            <label>Change the look of <select className="app-select mt-1 text-sm" value={chosen.id} onChange={(event) => setMember(event.target.value)}>{series.cast.filter((entry) => entry.looks.length > 1).map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</select></label>
            <label>from scene <input type="number" min={2} className="app-input mt-1 w-16 text-sm" value={scene} onChange={(event) => setScene(Math.max(2, Math.round(Number(event.target.value) || 2)))} /></label>
            <span>to</span>
            {chosen.looks.map((look) => <button key={look.id} type="button" className="app-button app-secondary" onClick={() => { void change((old) => changeEpisode(old, episodeId, (now) => setEpisodeLook(now, { castId: chosen.id, lookId: look.id, fromScene: scene }))); }}>{look.name}</button>)}
          </div>
        )}
      </Panel>
      <ChecklistPanel key={`check-${episodeId}`} title="Hook, turn and cliffhanger" script={episode.script} seconds={series.episodeSeconds} format={series.setup?.format} check={checks.get(episodeId) ?? null} onCheck={(check) => { checks.set(episodeId, check); redraw((count) => count + 1); }} />
    </div>
  );
};
