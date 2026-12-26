/** Step 11: the cast over time (plan 108, stages 13 and 14): time skips, relationships and chronology. */
import React, { useState } from 'react';
import { ChronologyTable } from './ChronologyTable';
import { RelationGraph } from './RelationGraph';
import type { StepProps } from './SeriesBuilder';
import { StagesTable } from './StagesTable';

type Tab = 'skips' | 'relations' | 'chronology';
const TABS: Array<{ id: Tab; name: string }> = [{ id: 'skips', name: 'Time skips' }, { id: 'relations', name: 'Relationships' }, { id: 'chronology', name: 'Chronology' }];

export const CastTimeStep: React.FC<StepProps> = (props) => {
  const [tab, setTab] = useState<Tab>('skips');
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Cast over time">
        {TABS.map((entry) => <button key={entry.id} type="button" role="tab" aria-selected={tab === entry.id} className={`ck-setup__chip${tab === entry.id ? ' ck-setup__chip--on' : ''}`} onClick={() => setTab(entry.id)}>{entry.name}</button>)}
      </div>
      {tab === 'skips' && <StagesTable {...props} />}
      {tab === 'relations' && <RelationGraph {...props} />}
      {tab === 'chronology' && <ChronologyTable {...props} />}
    </div>
  );
};
