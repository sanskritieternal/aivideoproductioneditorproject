/** What the series cost (plan 108, stage 12). Only the open project's usage ledger can be read; other episodes show a saved cost or "not read yet". */
import React, { useMemo } from 'react';
import { confirmAction, notify } from '../services/appDialogs';
import type { StepProps } from './SeriesBuilder';
import { Field, Panel } from './seriesUi';
import { costReport, ledgerFromUsage, money } from './costLedger';
import { extrasOf } from './projectExtras';
import { changeEpisode } from './series';

const TONE = { ok: 'text-success', warn80: 'text-warn', over: 'text-danger' } as const;

export const CostPanel: React.FC<Pick<StepProps, 'series' | 'change' | 'project' | 'storyBible' | 'pick'>> = ({ series, change, project, storyBible, pick }) => {
  const extras = extrasOf(project);
  const openId = storyBible.seriesEpisode?.seriesId === series.id ? storyBible.seriesEpisode.episodeId : '';
  const ledger = useMemo(() => (openId && extras.usage ? ledgerFromUsage(openId, extras.usage.entries, extras.usage.rates.length ? extras.usage.rates : undefined) : []), [openId, extras.usage]);
  const report = useMemo(() => costReport(series, ledger), [series, ledger]);
  const unit = series.budget?.currency || '$';
  const openRow = report.episodes.find((row) => row.episodeId === openId);
  const saveOpen = async () => {
    if (!openRow || openRow.source !== 'ledger') return;
    if (openRow.cost.partial && !(await confirmAction('Some prices of this episode are not known, so the saved number is only a lower bound. Save it anyway?', { confirmLabel: 'Save the lower bound' }))) return;
    void change((entry) => changeEpisode(entry, openRow.episodeId, { cost: { at: new Date().toISOString(), total: openRow.cost.total } }));
    notify(`The cost of episode ${openRow.number} is saved with the series.`, { tone: 'success' });
  };
  return (
    <Panel title="Cost" end={<span className={`text-sm font-semibold ${TONE[report.budget.state]}`}>{report.partial ? 'at least ' : ''}{money(report.series.total, unit)}</span>}>
      <p className={`text-xs ${TONE[report.budget.state]}`} role={report.budget.state === 'ok' ? undefined : 'alert'}>{report.budget.text}</p>
      {report.partial && <p className="text-xs text-warn">These are partial totals.{report.unread ? ` ${report.unread} episode${report.unread === 1 ? ' has' : 's have'} not been read yet (their projects are not open).` : ''}{report.series.partial ? ' Some prices are not in the price list; an unknown price is never counted as zero.' : ''}</p>}
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Budget for the whole series" type="number" value={series.budget?.limit ? String(series.budget.limit) : ''} placeholder="No budget" hint="You are warned at 80 percent and again when it is passed." onSave={(text) => { const limit = Number(text); void change((entry) => ({ ...entry, budget: { currency: entry.budget?.currency ?? '$', ...(text.trim() && Number.isFinite(limit) && limit > 0 ? { limit } : {}) } })); }} />
        <Field label="Currency sign" value={unit} onSave={(text) => { void change((entry) => ({ ...entry, budget: { ...(entry.budget ?? {}), currency: text.trim() || '$' } })); }} hint="Prices in the app are in dollars. This is only the sign shown." />
      </div>
      <div className="overflow-auto rounded-lg border border-line">
        <table className="w-full text-left text-xs">
          <thead className="bg-surface text-fg-muted"><tr><th className="p-2">Part</th><th className="p-2">Cost</th><th className="p-2">Where it comes from</th></tr></thead>
          <tbody>
            {report.seasons.map((season) => (
              <React.Fragment key={season.seasonId}>
                <tr className="border-t border-line bg-panel font-semibold text-fg"><td className="p-2">{season.title}</td><td className="p-2">{season.unread || season.cost.partial ? 'at least ' : ''}{money(season.cost.total, unit)}</td><td className="p-2 font-normal text-fg-muted">{season.unread ? `${season.unread} not read yet` : 'all read'}</td></tr>
                {report.episodes.filter((row) => row.seasonId === season.seasonId).map((row) => (
                  <tr key={row.episodeId} className={`border-t border-line ${row.episodeId === openId ? 'bg-accent/10' : ''}`}>
                    <td className="p-2"><button type="button" className="underline" onClick={() => pick(row.episodeId)}>Episode {row.number}: {row.title || 'Untitled'}</button></td>
                    <td className="p-2">{row.source === 'unread' ? '-' : `${row.cost.partial ? 'at least ' : ''}${money(row.cost.total, unit)}`}</td>
                    <td className="p-2 text-fg-muted">{row.source === 'ledger' ? `Open project${row.cost.partial ? ', some prices unknown' : ''}` : row.source === 'saved' ? 'Saved earlier' : 'Not read yet: open its project'}</td>
                  </tr>
                ))}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="app-button app-secondary" disabled={!openRow || openRow.source !== 'ledger'} onClick={() => { void saveOpen(); }}>Save the cost of the open episode</button>
        <span className="text-xs text-fg-muted">{extras.usage ? (openId ? 'The open project is an episode of this series.' : 'The open project is not an episode of this series.') : 'The usage ledger of the open project is not reachable from this page yet; saved costs are shown.'}</span>
      </div>
    </Panel>
  );
};
