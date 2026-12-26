/** The Series page (plan 108): the list of series, and one open series with its steps. */
import React, { useState } from 'react';
import { SeriesBuilder, type SeriesPageProps } from '../series/SeriesBuilder';
import { SeriesListPage } from '../series/SeriesListPage';
import { useSeries } from '../series/useSeries';
import type { RecentProject } from '../types';
import './calmPages.css';

type Props = SeriesPageProps & { recentProjects?: RecentProject[] };

const SeriesWorkspace: React.FC<Props> = (props) => {
  const { loaded, error, all, series, open, savedOnDisk } = useSeries();
  // The page opens on the list; "Open" goes into the series.
  const [view, setView] = useState<'list' | 'series'>('list');
  const [step, setStep] = useState<string | undefined>();
  if (!loaded) return <div className="app-page-scroll"><p className="p-6 text-sm text-fg-muted">Loading...</p></div>;
  return (
    <div className="app-page-scroll">
      <div className="mx-auto w-full max-w-[1500px] space-y-4 p-4 md:p-6">
        {view === 'series' && series
          ? <SeriesBuilder {...props} initialStep={step} onList={() => { setView('list'); setStep(undefined); }} />
          : <SeriesListPage all={all} error={error} savedOnDisk={savedOnDisk} storyBible={props.storyBible} references={props.references} recentProjects={props.recentProjects} open={(id, first) => { open(id); setStep(first); setView('series'); }} />}
      </div>
    </div>
  );
};

export default SeriesWorkspace;
