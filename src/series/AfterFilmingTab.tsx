/** What can be done with the filmed clips: lip sync here, character swap and clipping on their own pages (plan 103, IMP-03). */
import React, { useEffect, useState } from 'react';
import type { ShotPrompt, Workspace } from '../types';
import { EmptyState } from '../components/calm/CalmParts';
import { PriceLine } from '../components/PriceLine';
import { ShotLipSyncButton } from '../components/ShotLipSyncButton';
import { LIP_SYNC_MODELS } from '../services/lipSync';
import { getVideoDuration } from '../utils/helpers';
import { AFTER_STEPS, filmedShots, takeCount } from './afterFilming';

type Props = { shotPrompts: ShotPrompt[]; setShotPrompts: React.Dispatch<React.SetStateAction<ShotPrompt[]>>; /** Opens the page of a step; a step that works on one clip gets the shot. */
  onOpenPage?: (page: Workspace, shot?: ShotPrompt) => void };

export const AfterFilming: React.FC<Props> = ({ shotPrompts, setShotPrompts, onOpenPage }) => {
  const filmed = filmedShots(shotPrompts);
  const [picked, setPicked] = useState<number | null>(null);
  const shot = filmed.find((entry) => entry.shot === picked) ?? filmed[0];
  const [length, setLength] = useState<{ url: string; seconds: number } | null>(null);
  const url = shot?.videoUrl;
  useEffect(() => {
    let stale = false;
    if (url) getVideoDuration(url).then((value) => { if (!stale) setLength({ url, seconds: Math.round(value * 10) / 10 }); }).catch(() => undefined);
    return () => { stale = true; };
  }, [url]);
  const seconds = (length && length.url === url ? length.seconds : 0) || shot?.clipSeconds || 5;
  return (
    <div className="space-y-4">
      <p className="text-sm text-fg-muted">These steps are optional. The price is shown before anything is sent, and an old take is never replaced.</p>
      {!shot ? <EmptyState title="No filmed shots yet" text="Film the shots in Project work first. Then you can change a clip here." /> : (
        <div className="flex flex-wrap items-center gap-3">
          <label className="text-xs text-fg-muted">Shot <select className="app-select mt-1 text-sm" value={shot.shot} onChange={(event) => setPicked(Number(event.target.value))}>{filmed.map((entry) => <option key={entry.shot} value={entry.shot}>Shot {entry.shot} ({takeCount(entry)} {takeCount(entry) === 1 ? 'take' : 'takes'})</option>)}</select></label>
          <video key={shot.videoUrl} src={shot.videoUrl} controls preload="metadata" aria-label={`Clip of shot ${shot.shot}`} className="max-h-48 rounded-lg border border-line bg-surface" />
        </div>
      )}
      <div className="grid gap-3 md:grid-cols-3">
        {AFTER_STEPS.map((step) => (
          <section key={step.id} className="flex flex-col gap-2 rounded-xl border border-line bg-panel p-4">
            <h3 className="text-sm font-semibold text-fg">{step.name}</h3>
            <p className="text-xs text-fg-muted">{step.about}</p>
            <p className="text-xs text-fg-muted">{step.result}</p>
            {step.run === 'lip-sync' && shot && (
              <div className="mt-auto space-y-1">
                {LIP_SYNC_MODELS.map((model) => <div key={model.id} className="text-[11px] text-fg-muted">{model.label}: <PriceLine ask={{ provider: 'fal', kind: 'video', model: model.endpoint, units: model.units(seconds) }} /></div>)}
                <p className="text-[11px] text-fg-muted">The price is for the whole clip, {seconds} s. The next window shows it for your clip and voice.</p>
                <ShotLipSyncButton key={shot.shotId ?? shot.shot} shot={shot} setShotPrompts={setShotPrompts} />
              </div>
            )}
            {step.price && shot && <PriceLine ask={step.price(seconds)} />}
            {step.opens && (
              <div className="mt-auto space-y-2">
                {!step.price && <p className="text-[11px] text-fg-muted">The page shows the price before it starts.</p>}
                <button type="button" className="app-button app-secondary" disabled={!onOpenPage || (step.needs === 'clip' && !shot)} onClick={() => onOpenPage?.(step.opens!.page, step.needs === 'clip' ? shot : undefined)}>{step.opens.label}</button>
              </div>
            )}
          </section>
        ))}
      </div>
    </div>
  );
};
