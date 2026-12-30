/** Step 3: the world of the whole series (plan 108, stage 1): the world book, the map picture, the season filter and, for places, the stages. */
import React, { useState } from 'react';
import { ProjectWorldbuildingPanel } from '../components/ProjectWorldbuildingPanel';
import { useSavedDraft } from '../components/DraftBoxes';
import type { StepProps } from './SeriesBuilder';
import { SeasonFilterPanel } from './SeasonFilterPanel';
import { PlaceStagePanel } from './PlaceStagePanel';
import { WorldMapPicture } from './WorldMapPicture';
import { Field, Panel } from './seriesUi';
import { worldCounts } from './worldbook';
import type { SeriesWorld } from './types';

/** The world book with its own copy of the text: the series store answers too late to drive the boxes (audit F-0079). Keyed by the series. */
const WorldBook: React.FC<Pick<StepProps, 'series' | 'change' | 'goTo'>> = ({ series, change, goTo }) => {
  const { draft, change: edit, flush } = useSavedDraft<SeriesWorld>(series.worldbook, (patch) => change((entry) => ({ ...entry, worldbook: { ...entry.worldbook, ...patch } })));
  return (
    <div onBlur={flush}>
      <ProjectWorldbuildingPanel
        value={draft}
        onChange={(next) => edit({ ...draft, ...next })}
        onBack={() => goTo('cast')}
        backLabel="Back to the cast"
        onNext={() => goTo('season')}
        nextLabel="Season grid"
        onOpenConcept={() => goTo('cast')}
        conceptLabel="Cast"
        scriptReady
        conceptCount={series.cast.length}
      />
    </div>
  );
};

type Tab = 'book' | 'map' | 'seasons' | 'notes';
const TABS: Array<{ id: Tab; name: string }> = [{ id: 'book', name: 'World book' }, { id: 'map', name: 'Map picture' }, { id: 'seasons', name: 'Seasons' }, { id: 'notes', name: 'Notes' }];

export const WorldStep: React.FC<StepProps & { extra?: React.ReactNode }> = (props) => {
  const { series, change, goTo, extra } = props;
  const [tab, setTab] = useState<Tab>('book');
  const counts = worldCounts(series.worldbook);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Parts of the world">
          {TABS.map((entry) => <button key={entry.id} type="button" role="tab" aria-selected={tab === entry.id} className={`ck-setup__chip${tab === entry.id ? ' ck-setup__chip--on' : ''}`} onClick={() => setTab(entry.id)}>{entry.name}</button>)}
        </div>
        <p className="text-xs text-fg-muted">{counts.regions} places, {counts.factions} factions, {counts.environments} settings, {counts.glossary} terms</p>
      </div>
      {tab === 'book' && <WorldBook key={series.id} series={series} change={change} goTo={goTo} />}
      {tab === 'map' && <WorldMapPicture series={series} change={change} />}
      {tab === 'seasons' && <SeasonFilterPanel series={series} change={change} />}
      {tab === 'notes' && (
        <Panel title="Universe notes">
          <Field label="Notes: where and when the series plays, and what is true there" rows={6} value={series.worldbook.notes} onSave={(notes) => { void change((entry) => ({ ...entry, world: notes, worldbook: { ...entry.worldbook, notes } })); }} hint="This is the text that older versions kept in one box. It is added to the history of every project made from the series." />
          <Field label="Look prompt: words that go into every picture of this world" rows={3} value={series.worldbook.lookPrompt ?? ''} onSave={(lookPrompt) => { void change((entry) => ({ ...entry, worldbook: { ...entry.worldbook, lookPrompt } })); }} />
        </Panel>
      )}
      {tab === 'book' && <PlaceStagePanel series={series} change={change} project={props.project} />}
      {extra}
    </div>
  );
};
