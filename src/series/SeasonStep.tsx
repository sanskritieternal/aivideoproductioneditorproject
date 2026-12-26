/** Step 3: the season grid, the episode breaks and the paywall point. */
import React, { useState } from 'react';
import { confirmAction, notify } from '../services/appDialogs';
import { addEpisode, moveBreak, removeEpisode, splitParagraphs } from './episodeBreaks';
import { changeEpisode, changeSeason, episodeState, findEpisode, newSeason } from './series';
import type { StepProps } from './SeriesBuilder';
import { Field, Panel } from './seriesUi';
import { SeasonTimeline } from './SeasonTimeline';
import { SeriesSearchBox } from './SeriesSearchBox';
import type { SeriesEpisode } from './types';

const STATE_CLASS: Record<string, string> = { Finished: 'text-success', Final: 'text-success', '480p draft': 'text-accent', Script: 'text-fg', Planned: 'text-fg-muted' };
const GRID: Array<{ key: 'goal' | 'hook' | 'turn' | 'payoff' | 'cliffhanger'; label: string }> = [{ key: 'goal', label: 'Goal: what the main person wants' }, { key: 'hook', label: 'Hook: the first seconds' }, { key: 'turn', label: 'Turn: what changes' }, { key: 'payoff', label: 'Payoff: what the viewer gets' }, { key: 'cliffhanger', label: 'Cliffhanger: the open question' }];

const BreakMover: React.FC<StepProps & { seasonId: string; index: number; close: () => void }> = ({ series, change, seasonId, index, close }) => {
  const season = series.seasons.find((entry) => entry.id === seasonId);
  const left = season?.episodes[index];
  const right = season?.episodes[index + 1];
  if (!left || !right) return null;
  const text = (episode: SeriesEpisode) => splitParagraphs(left.source && right.source ? episode.source : episode.script);
  const move = async (by: number) => {
    let kept = false;
    let moved = false;
    await change((entry) => { const result = moveBreak(entry, seasonId, index, by); kept = result.scriptsKept; moved = result.moved; return result.series; });
    if (!moved) notify('The break cannot move further: each episode keeps at least one paragraph.', { tone: 'warning' });
    else if (kept) notify('The story text moved. The scripts were already changed, so they stay as they are. Check them.', { tone: 'warning' });
  };
  return (
    <div className="space-y-2 rounded-lg border border-accent bg-surface p-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs font-semibold text-fg">Break between episode {index + 1} and {index + 2}</p><button type="button" className="app-button app-quiet" onClick={close}>Close</button></div>
      <div className="grid gap-3 text-xs md:grid-cols-2">
        <div><p className="text-fg-muted">Episode {index + 1} ends with</p><p className="whitespace-pre-wrap text-fg" dir="auto">{(text(left).slice(-1)[0] ?? 'No text yet').slice(-400)}</p></div>
        <div><p className="text-fg-muted">Episode {index + 2} starts with</p><p className="whitespace-pre-wrap text-fg" dir="auto">{(text(right)[0] ?? 'No text yet').slice(0, 400)}</p></div>
      </div>
      <div className="flex flex-wrap gap-2">{([[-5, '5 paragraphs earlier'], [-1, 'Earlier'], [1, 'Later'], [5, '5 paragraphs later']] as const).map(([by, label]) => <button key={by} type="button" className="app-button app-secondary" onClick={() => { void move(by); }}>{label}</button>)}</div>
    </div>
  );
};

const SeasonGrid: React.FC<StepProps> = (props) => {
  const { series, change, episodeId, pick, goTo } = props;
  const [breakAt, setBreakAt] = useState<{ seasonId: string; index: number } | null>(null);
  const found = findEpisode(series, episodeId);
  const set = (next: Partial<SeriesEpisode>) => { void change((entry) => changeEpisode(entry, episodeId, next)); };
  let number = 0;
  return (
    <div className="space-y-4">
      {series.seasons.map((season) => {
        const index = season.episodes.findIndex((episode) => episode.id === episodeId);
        return (
          <Panel key={season.id} title={season.title}>
            <Field label="Goal of the season" value={season.goal} onSave={(goal) => { void change((entry) => changeSeason(entry, season.id, (old) => ({ ...old, goal }))); }} />
            {!season.episodes.length ? <p className="text-xs text-fg-muted">No episodes yet. Import a story in step 1, or add an episode.</p> : (
              <div className="overflow-x-auto rounded-lg border border-line">
                <table className="w-full min-w-[640px] table-fixed text-left text-xs">
                  <thead className="text-fg-muted"><tr><th scope="col" className="w-12 p-2">Ep.</th><th scope="col" className="p-2">Hook</th><th scope="col" className="p-2">Turn</th><th scope="col" className="p-2">Cliffhanger</th><th scope="col" className="p-2">Open secrets</th><th scope="col" className="w-24 p-2">State</th></tr></thead>
                  <tbody>
                    {season.episodes.map((episode) => {
                      number += 1;
                      const paywall = season.paywallAfterEpisodeId === episode.id;
                      return (
                        <tr key={episode.id} aria-selected={episode.id === episodeId} className={`cursor-pointer border-t border-line align-top ${episode.id === episodeId ? 'bg-accent/10' : 'hover:bg-card'} ${paywall ? 'border-b-2 border-b-warn' : ''}`} onClick={() => pick(episode.id)}>
                          <td className="p-2"><button type="button" className="font-semibold text-accent" aria-label={`Choose episode ${number}`} onClick={() => pick(episode.id)}>{number}</button></td>
                          {[episode.hook, episode.turn, episode.cliffhanger, episode.openSecrets.join('; ')].map((text, cell) => <td key={cell} className="break-words p-2 text-fg" dir="auto"><span className="line-clamp-4">{text || <span className="text-fg-muted">Empty</span>}</span></td>)}
                          <td className={`p-2 font-semibold ${STATE_CLASS[episodeState(episode)]}`}>{episodeState(episode)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className="app-button app-secondary" disabled={season.episodes.length < 2 || index < 0} onClick={() => setBreakAt({ seasonId: season.id, index: Math.min(index, season.episodes.length - 2) })}>Move episode break</button>
              <button type="button" className="app-button app-secondary" onClick={() => { void change((entry) => addEpisode(entry, season.id, index >= 0 ? episodeId : undefined)); }}>Add episode</button>
              <label className="text-xs text-fg-muted">Paywall point <select className="app-select mt-1 text-sm" value={season.paywallAfterEpisodeId ?? ''} onChange={(event) => { const paywallAfterEpisodeId = event.target.value || undefined; void change((entry) => changeSeason(entry, season.id, (old) => ({ ...old, paywallAfterEpisodeId }))); }}><option value="">None</option>{season.episodes.map((episode) => <option key={episode.id} value={episode.id}>after episode {findEpisode(series, episode.id)?.number}</option>)}</select></label>
            </div>
            {breakAt?.seasonId === season.id && <BreakMover {...props} {...breakAt} close={() => setBreakAt(null)} />}
          </Panel>
        );
      })}
      {found && (
        <Panel key={episodeId} title={`Episode ${found.number}`} end={<button type="button" className="app-button app-secondary" onClick={() => goTo('episodes')}>Open its script</button>}>
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="Title" value={found.episode.title} onSave={(title) => set({ title })} />
            {GRID.map(({ key, label }) => <Field key={key} label={label} rows={2} value={found.episode[key]} onSave={(value) => set({ [key]: value })} />)}
            <Field label="Open secrets, one on each line" rows={3} value={found.episode.openSecrets.join('\n')} onSave={(value) => set({ openSecrets: value.split('\n').map((line) => line.trim()).filter(Boolean) })} />
          </div>
          <button type="button" className="app-button app-quiet text-danger" onClick={() => { void confirmAction(`Delete episode ${found.number} from the series? Its script and plan are deleted. Projects made from it stay.`, { confirmLabel: 'Delete the episode', danger: true }).then((yes) => { if (yes) void change((entry) => removeEpisode(entry, found.season.id, episodeId)); }); }}>Delete this episode</button>
        </Panel>
      )}
      <button type="button" className="app-button app-secondary" onClick={() => { void change((entry) => ({ ...entry, seasons: [...entry.seasons, newSeason(entry.seasons.length + 1)] })); }}>Add a season</button>
    </div>
  );
};

/** Step 4: the season grid, or the timeline of all seasons (plan 108). */
export const SeasonStep: React.FC<StepProps & { timelineSearch?: React.ReactNode }> = (props) => {
  const search = props.timelineSearch ?? <SeriesSearchBox series={props.series} pick={props.pick} />;
  const [view, setView] = useState<'grid' | 'timeline'>('grid');
  return (
    <div className="space-y-3">
      <div className="flex gap-2" role="tablist" aria-label="View of the seasons">
        <button type="button" role="tab" aria-selected={view === 'grid'} className={`ck-setup__chip${view === 'grid' ? ' ck-setup__chip--on' : ''}`} onClick={() => setView('grid')}>Season grid</button>
        <button type="button" role="tab" aria-selected={view === 'timeline'} className={`ck-setup__chip${view === 'timeline' ? ' ck-setup__chip--on' : ''}`} onClick={() => setView('timeline')}>Timeline</button>
      </div>
      {view === 'grid' ? <SeasonGrid {...props} /> : <SeasonTimeline {...props} search={search} />}
    </div>
  );
};
