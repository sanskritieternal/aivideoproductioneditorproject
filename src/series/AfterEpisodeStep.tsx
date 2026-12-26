/** Step 7: after the episode. What changed in the story, new things for the series, a check of the footage and the chapters (plan 108, stages 5, 6 and 9). */
import React, { useEffect, useState } from 'react';
import type { MatchReport } from '../cueTimeline/types';
import { ChaptersPanel } from './ChaptersPanel';
import { FactsPanel } from './FactsPanel';
import { FootageCheckPanel } from './FootageCheckPanel';
import { PromotePanel } from './PromotePanel';
import type { StepProps } from './SeriesBuilder';

const TABS = [{ id: 'facts', name: 'What changed' }, { id: 'new', name: 'New things' }, { id: 'footage', name: 'Footage check' }, { id: 'chapters', name: 'Chapters' }] as const;
type TabId = (typeof TABS)[number]['id'];

export const AfterEpisodeStep: React.FC<StepProps> = (props) => {
  const [tab, setTab] = useState<TabId>('facts');
  // The report of the footage check is kept while the window stays open; the score, the proof of the facts and the chapters are saved with the episode.
  const [report, setReport] = useState<{ episodeId: string; report: MatchReport } | null>(null);
  useEffect(() => { setReport((own) => (own && own.episodeId !== props.episodeId ? null : own)); }, [props.episodeId]);
  const mine = report && report.episodeId === props.episodeId ? report.report : null;
  const reports = { report: mine, setReport: (next: MatchReport | null) => setReport(next ? { episodeId: props.episodeId, report: next } : null) };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="After the episode">
        {TABS.map((entry) => <button key={entry.id} type="button" role="tab" aria-selected={tab === entry.id} className={`ck-setup__chip${tab === entry.id ? ' ck-setup__chip--on' : ''}`} onClick={() => setTab(entry.id)}>{entry.name}</button>)}
      </div>
      {tab === 'facts' && <FactsPanel {...props} />}
      {tab === 'new' && <PromotePanel {...props} />}
      {tab === 'footage' && <FootageCheckPanel {...props} {...reports} />}
      {tab === 'chapters' && <ChaptersPanel {...props} report={mine} />}
    </div>
  );
};
