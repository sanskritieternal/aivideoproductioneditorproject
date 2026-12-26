/** The parts of one episode (chapters and storylines) as chips above the script (plan 108, stage 4). */
import React, { useState } from 'react';
import { confirmAction, notify, promptText } from '../services/appDialogs';
import { auteurBeatSpots, insertAuteurPart, insertMarker, joinPartBack, removeAuteurPart, renameAuteurPart, renamePart, resolvedParts, splitPartToEpisode, syncParts } from './parts';
import type { PartChange } from './parts';
import { markerSpots, partText } from './partHelpers';
import { changeEpisode, findEpisode } from './series';
import type { StepProps } from './SeriesBuilder';

export const PartsStrip: React.FC<Pick<StepProps, 'series' | 'change' | 'episodeId' | 'pick'>> = ({ series, change, episodeId, pick }) => {
  const [only, setOnly] = useState('');
  const [spot, setSpot] = useState(-1);
  const found = findEpisode(series, episodeId);
  if (!found) return null;
  const { episode } = found;
  const parts = resolvedParts(episode);
  // An Auteur Script gets no marker lines (they would count as beats). Its parts are kept beside the script, in front of a beat.
  const auteur = series.scriptMode === 'auteur';
  const spots = auteur ? auteurBeatSpots(episode.script).map((entry) => ({ label: entry.label, offset: entry.index })) : markerSpots(episode.script);
  const setScript = (script: string) => change((old) => changeEpisode(old, episodeId, (now) => syncParts({ ...now, script })));
  const setEpisode = (work: (now: typeof episode) => typeof episode) => change((old) => changeEpisode(old, episodeId, work));
  const add = async () => {
    const title = await promptText('What is the part called? For example "Intro" or "Beyond the Wall".', { title: 'Part marker', confirmLabel: 'Add the marker' });
    if (!title?.trim()) return;
    if (auteur) { await setEpisode((now) => insertAuteurPart(now, spots[spot]?.offset ?? spots.length - 1, title)); return; }
    const offset = spots[spot]?.offset ?? episode.script.length;
    await setScript(insertMarker(episode.script, offset, title));
  };
  const rename = async (id: string, now: string) => {
    const title = await promptText('New name of the part:', { title: 'Rename the part', defaultValue: now, confirmLabel: 'Rename' });
    if (!title?.trim() || title.trim() === now) return;
    if (auteur) await setEpisode((entry) => renameAuteurPart(entry, id, title));
    else await setScript(renamePart(episode.script, id, title));
  };
  const take = async (id: string, title: string) => {
    if (!(await confirmAction(`Take the marker "${title}" out? The script is not changed, only the part name goes.`, { confirmLabel: 'Take it out', danger: true }))) return;
    await setEpisode((entry) => removeAuteurPart(entry, id));
  };
  const apply = async (work: (series: Parameters<Parameters<typeof change>[0]>[0]) => PartChange, done: (result: PartChange) => string) => {
    let result: PartChange | null = null;
    await change((old) => { result = work(old); return result.ok ? result.series : old; });
    const made = result as PartChange | null;
    if (!made) return;
    if (!made.ok) { notify(made.error || 'This could not be done. Nothing was changed.', { tone: 'warning' }); return; }
    notify(done(made), { tone: 'success' });
    if (made.episodeId) pick(made.episodeId);
  };
  const split = async (id: string, title: string) => {
    if (!(await confirmAction(`Move "${title}" to its own episode? It becomes the next episode and stays marked in this script. You can put it back while neither episode is sent to Project work.`, { confirmLabel: 'Move it' }))) return;
    await apply((old) => splitPartToEpisode(old, episodeId, id), () => `"${title}" is the next episode now.`);
  };
  const shown = only ? partText(episode, only) : '';
  return (
    <div className="space-y-2 rounded-lg border border-line bg-surface p-3" aria-label="Parts of this episode">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-fg">Parts</span>
        {!parts.length && <span className="text-xs text-fg-muted">No parts yet. A part marker splits the script into chapters or storylines.{auteur ? ' In an Auteur Script the marker stands in front of a beat and is kept beside the script, so the beat numbers do not change.' : ''}</span>}
        {parts.map((part) => (
          <span key={part.id} className={`ck-setup__chip${only === part.id ? ' ck-setup__chip--on' : ''}`}>
            {part.title}{part.kind === 'storyline' ? ' (storyline)' : ''}{part.movedTo !== undefined ? ` (moved to episode ${part.movedTo})` : ''}
          </span>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-2 text-xs text-fg-muted">
        <label>Put the marker<select className="app-select ml-1 text-sm" value={spot} onChange={(event) => setSpot(Number(event.target.value))}>{spots.map((entry, index) => <option key={entry.label} value={index}>{entry.label}</option>)}</select></label>
        <button type="button" className="app-button app-secondary" onClick={() => { void add(); }}>Part marker</button>
        {!auteur && episode.partOf && <button type="button" className="app-button app-secondary" onClick={() => { void apply((old) => joinPartBack(old, episodeId), () => 'The part is back in its first episode.'); }}>Join back</button>}
      </div>
      {parts.map((part) => (
        <div key={part.id} className="flex flex-wrap items-center gap-2 text-xs text-fg">
          <span className="min-w-0 break-words font-medium">{part.title}</span>
          <button type="button" className="app-button app-quiet" onClick={() => { void rename(part.id, part.title); }}>Rename</button>
          {part.movedTo === undefined && <button type="button" className="app-button app-quiet" aria-pressed={only === part.id} onClick={() => setOnly(only === part.id ? '' : part.id)}>{only === part.id ? 'Show all' : 'Show only this part'}</button>}
          {auteur && <button type="button" className="app-button app-quiet" onClick={() => { void take(part.id, part.title); }}>Take the marker out</button>}
          {!auteur && part.movedTo === undefined && parts.length > 1 && <button type="button" className="app-button app-quiet" onClick={() => { void split(part.id, part.title); }}>Move to its own episode</button>}
        </div>
      ))}
      {only && <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-lg border border-line bg-panel p-3 text-xs text-fg" dir="auto" aria-label="Only this part, read only">{shown || 'This part has no text here.'}</pre>}
    </div>
  );
};
