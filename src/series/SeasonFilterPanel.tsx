/** The season filter (plan 108, decision 6): which world entries a season can use. An episode picks from what its season allows. */
import React from 'react';
import { confirmAction } from '../services/appDialogs';
import type { StepProps } from './SeriesBuilder';
import { Panel } from './seriesUi';
import { entriesOf, entryVisible, episodesUsing, setAddedFrom, setHidden, USE_KEYS, type UseKey } from './worldbook';

const LABEL: Record<UseKey, string> = { regions: 'Places', factions: 'Factions', environments: 'Settings', glossary: 'Lore' };

export const SeasonFilterPanel: React.FC<Pick<StepProps, 'series' | 'change'>> = ({ series, change }) => {
  const seasons = series.seasons;
  const firstSeason = (key: UseKey, id: string) => Math.max(0, seasons.findIndex((season) => season.world?.added?.[key]?.includes(id)));
  const toggle = async (key: UseKey, id: string, name: string, seasonId: string, seasonTitle: string) => {
    const visible = entryVisible(series, seasonId, key, id);
    if (visible) {
      const season = seasons.find((entry) => entry.id === seasonId)!;
      const using = episodesUsing(season, key, id);
      if (using.length && !(await confirmAction(`${using.length} ${using.length === 1 ? 'episode' : 'episodes'} of ${seasonTitle} use "${name}". Hide it from the season? Those episodes keep their own choice.`, { title: 'Hide from the season', confirmLabel: 'Hide it' }))) return;
    }
    void change((entry) => setHidden(entry, seasonId, key, id, visible));
  };
  const total = USE_KEYS.reduce((sum, key) => sum + entriesOf(series.worldbook, key).length, 0);
  return (
    <Panel title="Which season can use what">
      <p className="text-xs text-fg-muted">Everything is open to every season at first. Hide an entry from a season, or say that it only exists from a season on. An episode picks its entries from what its season allows. Hiding an entry that an episode already uses asks first, and that episode keeps its own choice.</p>
      {total === 0 && <p className="text-xs text-fg-muted">The world book has no entries yet. Add places, factions and lore on the World book tab.</p>}
      {seasons.length === 1 && total > 0 && <p className="text-xs text-fg-muted">This series has one season, so there is nothing to filter yet.</p>}
      {USE_KEYS.map((key) => {
        const entries = entriesOf(series.worldbook, key);
        if (!entries.length) return null;
        return (
          <div key={key} className="min-w-0 overflow-x-auto">
            <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-fg-muted">{LABEL[key]}</h4>
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-fg-muted"><th className="py-1 pr-3 font-normal">Entry</th><th className="py-1 pr-3 font-normal">Exists from</th>{seasons.map((season) => <th key={season.id} className="py-1 pr-2 font-normal">{season.title}</th>)}</tr></thead>
              <tbody>
                {entries.map((entry) => (
                  <tr key={entry.id} className="border-t border-line">
                    <td className="py-1 pr-3 text-fg">{entry.name || '(no name)'}</td>
                    <td className="py-1 pr-3">
                      <select className="app-select text-xs" aria-label={`${entry.name} exists from season`} value={firstSeason(key, entry.id)} onChange={(event) => { const at = Number(event.target.value); void change((current) => (at === 0 ? { ...current, seasons: current.seasons.map((season) => (season.world?.added?.[key]?.includes(entry.id) ? { ...season, world: { ...season.world!, added: { ...season.world!.added!, [key]: season.world!.added![key].filter((id) => id !== entry.id) } } } : season)) } : setAddedFrom(current, current.seasons[at].id, key, entry.id))); }}>
                        {seasons.map((season, index) => <option key={season.id} value={index}>{index === 0 ? 'The start' : season.title}</option>)}
                      </select>
                    </td>
                    {seasons.map((season) => {
                      const visible = entryVisible(series, season.id, key, entry.id);
                      return <td key={season.id} className="py-1 pr-2"><label className="inline-flex items-center gap-1 text-xs"><input type="checkbox" checked={visible} aria-label={`${entry.name} in ${season.title}`} onChange={() => { void toggle(key, entry.id, entry.name, season.id, season.title); }} />{visible ? 'open' : 'hidden'}</label></td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}
    </Panel>
  );
};
