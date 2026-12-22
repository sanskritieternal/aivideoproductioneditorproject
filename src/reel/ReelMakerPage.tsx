/** Reel Maker's two parts: one reel, and the ad studio with several short ads of one product. */
import React, { Suspense, useState } from 'react';
import type { StudioToolProps } from '../workspaces/studioToolsRegistry';
import ReelMakerWorkspace from './ReelMakerWorkspace';

const AdStudio = React.lazy(() => import('../ads/AdStudio'));

const ReelMakerPage: React.FC<StudioToolProps> = (props) => {
  const [part, setPart] = useState<'reel' | 'ads'>('reel');
  const [opened, setOpened] = useState(false);
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 gap-1 px-4 pt-4" role="tablist" aria-label="Parts of Reel Maker">
        {([['reel', 'Reel'], ['ads', 'UGC ads']] as const).map(([id, name]) => <button key={id} type="button" role="tab" aria-selected={part === id} className={`app-button text-xs ${part === id ? 'app-primary' : 'app-secondary'}`} onClick={() => { setPart(id); if (id === 'ads') setOpened(true); }}>{name}</button>)}
      </div>
      {/* The reel keeps its script and voice while the ads are open. */}
      <div className={part === 'reel' ? 'min-h-0 flex-1' : 'hidden'}><ReelMakerWorkspace {...props} /></div>
      {opened && <div className={part === 'ads' ? 'min-h-0 flex-1 overflow-y-auto p-4 pb-24' : 'hidden'}><Suspense fallback={<p className="text-xs text-fg-muted">Opening…</p>}><AdStudio onAddGeneratedMedia={props.onAddGeneratedMedia} onAddToTimeline={props.onAddToTimeline} /></Suspense></div>}
    </div>
  );
};
export default ReelMakerPage;
