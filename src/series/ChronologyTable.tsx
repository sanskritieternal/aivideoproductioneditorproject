/** Chronology (plan 108, stage 14): release order and story order, a story time for each episode, flashbacks and warnings. */
import React, { useMemo, useState } from 'react';
import { notify } from '../services/appDialogs';
import type { StepProps } from './SeriesBuilder';
import { Panel } from './seriesUi';
import { setFlashback, setStoryTime } from './castTimeOps';
import { hasStoryTime, orderWarnings, releaseOrder, storyOrder } from './chronology';
import { findEpisode } from './series';

export const ChronologyTable: React.FC<StepProps> = ({ series, change, episodeId, pick }) => {
  const [order, setOrder] = useState<'release' | 'story'>('release');
  const rows = useMemo(() => (order === 'story' ? storyOrder(series).map((item) => ({ ...item, place: item.storyNumber })) : releaseOrder(series).map((item) => ({ ...item, place: item.releaseNumber, moved: false }))), [series, order]);
  const warnings = useMemo(() => orderWarnings(series), [series]);
  const anyTime = hasStoryTime(series);
  const run = (work: (entry: typeof series) => typeof series) => { void change((entry) => { try { return work(entry); } catch (problem) { notify(problem instanceof Error ? problem.message : String(problem), { tone: 'error' }); return entry; } }); };
  return (
    <div className="space-y-4">
      <Panel title="Order of the episodes" end={
        <div className="flex gap-1" role="group" aria-label="Order of the episodes">
          <button type="button" className={`ck-setup__chip${order === 'release' ? ' ck-setup__chip--on' : ''}`} aria-pressed={order === 'release'} onClick={() => setOrder('release')}>Release order</button>
          <button type="button" className={`ck-setup__chip${order === 'story' ? ' ck-setup__chip--on' : ''}`} aria-pressed={order === 'story'} onClick={() => setOrder('story')}>Story order</button>
        </div>}>
        <p className="text-xs text-fg-muted">Release order is how viewers see the episodes, and the story so far always follows it. Story order is when things happen in the story. {anyTime ? '' : 'No episode has a story time yet, so the two orders are the same.'}</p>
        <div className="overflow-auto rounded-lg border border-line">
          <table className="w-full text-left text-xs">
            <thead className="bg-surface text-fg-muted"><tr><th className="p-2">{order === 'story' ? 'Story' : 'Release'}</th><th className="p-2">Episode</th><th className="p-2">Story time (words)</th><th className="p-2">Story order (number)</th><th className="p-2">Flashback</th></tr></thead>
            <tbody>
              {rows.map((row) => {
                const found = findEpisode(series, row.episodeId);
                const episode = found?.episode;
                if (!episode) return null;
                return (
                  <tr key={row.episodeId} className={`border-t border-line ${row.episodeId === episodeId ? 'bg-accent/10' : ''}`}>
                    <td className="p-2">{row.place}{row.moved ? ' (moved)' : ''}</td>
                    <td className="p-2"><button type="button" className="underline" onClick={() => pick(row.episodeId)}>Ep. {found.number}: {episode.title || 'Untitled'}</button></td>
                    <td className="p-2"><input className="app-input w-full text-xs" aria-label={`Story time of episode ${found.number}`} placeholder="Year 10, 1998, three days later" defaultValue={episode.storyTime?.label ?? ''} key={`l-${row.episodeId}-${episode.storyTime?.label ?? ''}`} onBlur={(event) => { if (event.target.value.trim() !== (episode.storyTime?.label ?? '')) run((entry) => setStoryTime(entry, row.episodeId, { label: event.target.value, order: String(episode.storyTime?.order ?? '') })); }} /></td>
                    <td className="p-2"><input className="app-input w-24 text-xs" aria-label={`Story order of episode ${found.number}`} placeholder={String(found.number)} defaultValue={episode.storyTime ? String(episode.storyTime.order) : ''} key={`o-${row.episodeId}-${episode.storyTime?.order ?? ''}`} onBlur={(event) => { if (event.target.value.trim() !== (episode.storyTime ? String(episode.storyTime.order) : '')) run((entry) => setStoryTime(entry, row.episodeId, { label: episode.storyTime?.label ?? '', order: event.target.value })); }} /></td>
                    <td className="p-2"><label className="inline-flex items-center gap-1"><input type="checkbox" checked={row.flashback} onChange={(event) => run((entry) => setFlashback(entry, row.episodeId, event.target.checked))} />{row.flashback ? 'Yes' : 'No'}</label></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-[11px] text-fg-muted">An order of 0 puts an episode before episode 1; 2.5 puts it between episode 2 and 3. Leave both empty to clear. A flashback is a part of the episode, so mark parts in the script first.</p>
      </Panel>
      <Panel title="Warnings" end={<span className={`text-xs ${warnings.length ? 'text-warn' : 'text-success'}`}>{warnings.length ? `${warnings.length} to look at` : 'None'}</span>}>
        {warnings.length === 0 ? <p className="text-xs text-fg-muted">No facts are in the wrong order. A warning appears when two facts about the same subject have story times in the opposite order to the episodes.</p> : (
          <ul className="space-y-2">{warnings.map((warning) => (
            <li key={`${warning.earlier.factId}-${warning.later.factId}`} className="text-xs"><span className="text-warn">{warning.message}</span>
              <span className="ml-2 inline-flex gap-1"><button type="button" className="app-button app-quiet" onClick={() => pick(warning.earlier.episodeId)}>Episode {warning.earlier.episodeNumber}</button><button type="button" className="app-button app-quiet" onClick={() => pick(warning.later.episodeId)}>Episode {warning.later.episodeNumber}</button></span></li>))}
          </ul>
        )}
      </Panel>
    </div>
  );
};
