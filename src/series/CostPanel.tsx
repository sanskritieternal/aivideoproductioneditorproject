/** What the series cost (plan 108, stage 12). Only the open project's usage ledger can be read; other episodes show a saved cost or "not read yet". */
import React, { useMemo, useState } from 'react';
import { confirmAction, notify } from '../services/appDialogs';
import type { StepProps } from './SeriesBuilder';
import { Field, Panel } from './seriesUi';
import { costReport, ledgerFromUsage, money } from './costLedger';
import { extrasOf } from './projectExtras';
import { changeEpisode } from './series';
import { projectPathOf, readEpisodes, withReadings, type SummaryReader } from './progressRead';
import { readingNote } from './usageReading';
import { observedModelsWithoutRate } from '../utils/usageCost';
import { statProjectSummary } from '../services/projectService';

const TONE = { ok: 'text-success', warn80: 'text-warn', over: 'text-danger' } as const;

export const CostPanel: React.FC<Pick<StepProps, 'series' | 'change' | 'project' | 'storyBible' | 'pick'>> = ({ series, change, project, storyBible, pick }) => {
  const extras = extrasOf(project);
  const openId = storyBible.seriesEpisode?.seriesId === series.id ? storyBible.seriesEpisode.episodeId : '';
  const ledger = useMemo(() => (openId && extras.usage ? ledgerFromUsage(openId, extras.usage.entries, extras.usage.rates.length ? extras.usage.rates : undefined) : []), [openId, extras.usage]);
  const report = useMemo(() => costReport(series, ledger), [series, ledger]);
  const noRate = useMemo(() => (extras.usage ? observedModelsWithoutRate(extras.usage.entries, extras.usage.rates) : []), [extras.usage]);
  const unit = series.budget?.currency || '$';
  const openRow = report.episodes.find((row) => row.episodeId === openId);
  const savedOf = (episodeId: string) => series.seasons.flatMap((season) => season.episodes).find((episode) => episode.id === episodeId)?.cost;
  const sentEpisodes = series.seasons.flatMap((season) => season.episodes).filter((episode) => projectPathOf(episode));
  const [reading, setReading] = useState(false);
  // Reads the priced total of every sent episode project from its folder (desktop app); the open project is read from the open ledger instead.
  const readAll = async () => {
    if (!sentEpisodes.length) { notify('No episode of this series was sent to Project work yet, so there is no project to read.', { tone: 'info' }); return; }
    setReading(true);
    try {
      const readings = await readEpisodes(sentEpisodes.filter((episode) => episode.id !== openId), statProjectSummary as SummaryReader, new Date().toISOString());
      const withCost = new Map([...readings].filter(([, entry]) => entry.cost));
      if (!withCost.size) { notify('No project cost could be read. This needs the desktop app and the project folders to be where they were sent.', { tone: 'warning' }); return; }
      await change((entry) => withReadings(entry, withCost));
      notify(`Read the cost of ${withCost.size} episode project${withCost.size === 1 ? '' : 's'} from their folders.`, { tone: 'success' });
    } catch (error) {
      notify(`The projects could not be read: ${error instanceof Error ? error.message : String(error)}`, { tone: 'warning' });
    } finally { setReading(false); }
  };
  const saveOpen = async () => {
    if (!openRow || openRow.source !== 'ledger') return;
    if (openRow.cost.partial && !(await confirmAction('Some prices of this episode are not known, so the saved number is only a lower bound. Save it anyway?', { confirmLabel: 'Save the lower bound' }))) return;
    void change((entry) => changeEpisode(entry, openRow.episodeId, { cost: { at: new Date().toISOString(), total: openRow.cost.total, ...(openRow.cost.partial ? { partial: true } : {}) } }));
    notify(`The cost of episode ${openRow.number} is saved with the series.`, { tone: 'success' });
  };
  return (
    <Panel title="Cost" end={<span className={`text-sm font-semibold ${TONE[report.budget.state]}`}>{report.partial ? 'at least ' : ''}{money(report.series.total, unit)}</span>}>
      <p className={`text-xs ${TONE[report.budget.state]}`} role={report.budget.state === 'ok' ? undefined : 'alert'}>{report.budget.text}</p>
      {report.partial && <p className="text-xs text-warn">These are partial totals.{report.unread ? ` ${report.unread} episode${report.unread === 1 ? ' has' : 's have'} not been read yet (read them with the button below, or open their project).` : ''}{report.series.partial ? ' Some prices are not in the price list; an unknown price is never counted as zero.' : ''}</p>}
      {noRate.length > 0 && <p className="text-xs text-warn">No price is set for {noRate.map((entry) => entry.model).join(', ')}. A plan or gateway such as VEO Studio bills in its own way, so these calls are not counted. Type a rate for each model on the Cost page, and they are counted from then on.</p>}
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
                    <td className="p-2 text-fg-muted">{row.source === 'ledger' ? `Open project${row.cost.partial ? ', some prices unknown' : ''}` : row.source === 'saved' ? readingNote(savedOf(row.episodeId) ?? { at: '' }) : 'Not read yet: press "Read the costs of the sent projects" or open its project'}</td>
                  </tr>
                ))}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="app-button app-secondary" disabled={reading || !sentEpisodes.length} onClick={() => { void readAll(); }}>{reading ? 'Reading...' : 'Read the costs of the sent projects'}</button>
        <button type="button" className="app-button app-secondary" disabled={!openRow || openRow.source !== 'ledger'} onClick={() => { void saveOpen(); }}>Save the cost of the open episode</button>
        <span className="text-xs text-fg-muted">{extras.usage ? (openId ? 'The open project is an episode of this series.' : 'The open project is not an episode of this series.') : 'The usage ledger of the open project is not reachable from this page yet; saved costs are shown.'}</span>
      </div>
    </Panel>
  );
};
