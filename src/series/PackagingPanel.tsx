/** Intro, end card, theme music and logo of the series (plan 108, stage 10). Saved in `series.packaging`. */
import React from 'react';
import { useBrandKits } from '../services/brandKitStore';
import { fileUrlOf } from '../utils/fileUrl';
import type { StepProps } from './SeriesBuilder';
import { Field, Panel } from './seriesUi';
import { addressOf } from './recapUi';
import type { SeriesPackaging } from './typesExtra';

type Slot = { key: 'intro' | 'endCard' | 'theme'; label: string; seconds: boolean; hint: string };
const SLOTS: Slot[] = [
  { key: 'intro', label: 'Intro clip', seconds: true, hint: 'A short opening, shown before every episode. A file path or an address.' },
  { key: 'endCard', label: 'End card', seconds: true, hint: 'The closing picture or clip after every episode.' },
  { key: 'theme', label: 'Theme music', seconds: false, hint: 'A music file for the intro. It is kept with the series only.' },
];

export const PackagingPanel: React.FC<Pick<StepProps, 'series' | 'change'>> = ({ series, change }) => {
  const pack: SeriesPackaging = series.packaging ?? {};
  const { kits, available } = useBrandKits();
  const kit = kits.find((entry) => entry.id === pack.brandKitId);
  const set = (patch: Partial<SeriesPackaging>) => { void change((entry) => ({ ...entry, packaging: { ...(entry.packaging ?? {}), ...patch } })); };
  const get = (key: Slot['key'], part: 'Url' | 'Name' | 'Seconds') => (pack as Record<string, string | number | undefined>)[`${key}${part}`];
  const setSlot = (key: Slot['key'], path: string) => {
    const url = addressOf(path, fileUrlOf);
    set({ [`${key}Url`]: url || undefined, [`${key}Name`]: url ? path.trim().split(/[\\/]/).pop() : undefined } as Partial<SeriesPackaging>);
  };
  return (
    <Panel title="Intro, end card and theme">
      <p className="text-xs text-fg-muted">These are kept for the whole series and added to the cut of every episode. They are not made again for each episode, so they cost nothing to add.</p>
      <div className="grid gap-3 md:grid-cols-3">
        {SLOTS.map((slot) => (
          <div key={slot.key} className="min-w-0 space-y-2 rounded-lg border border-line p-3">
            <Field label={slot.label} value={String(get(slot.key, 'Url') ?? '')} placeholder="C:\clips\intro.mp4" hint={slot.hint} onSave={(text) => setSlot(slot.key, text)} />
            {slot.seconds && <Field label="Seconds" type="number" value={String(get(slot.key, 'Seconds') ?? '')} onSave={(text) => { const value = Number(text); set({ [`${slot.key}Seconds`]: text.trim() && Number.isFinite(value) && value > 0 ? value : undefined } as Partial<SeriesPackaging>); }} />}
            {get(slot.key, 'Url') ? <button type="button" className="app-button app-quiet text-danger" onClick={() => setSlot(slot.key, '')}>Remove</button> : <p className="text-[11px] text-fg-muted">Nothing chosen.</p>}
          </div>
        ))}
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <label className="block text-xs text-fg-muted">Brand Kit (its logo goes on the finished video)
          <select className="app-select mt-1 w-full text-sm text-fg" value={pack.brandKitId ?? ''} disabled={!available} onChange={(event) => set({ brandKitId: event.target.value || undefined })}>
            <option value="">{available ? 'No brand kit' : 'Brand kits need the desktop app'}</option>
            {kits.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
          </select>
          {kit && (
            <span className="mt-1 flex flex-wrap gap-2">
              {kit.intro && <button type="button" className="app-button app-quiet" onClick={() => set({ introUrl: kit.intro!.url, introName: kit.intro!.name })}>Use the kit's opening clip as the intro</button>}
              {kit.outro && <button type="button" className="app-button app-quiet" onClick={() => set({ endCardUrl: kit.outro!.url, endCardName: kit.outro!.name })}>Use the kit's closing clip as the end card</button>}
            </span>
          )}
        </label>
        <label className="flex items-start gap-2 text-sm text-fg">
          <input type="checkbox" className="mt-1" checked={pack.mode !== 'manual'} onChange={(event) => set({ mode: event.target.checked ? 'final-cut' : 'manual' })} />
          <span>Added when the final cut is made<span className="block text-xs text-fg-muted">{pack.mode === 'manual' ? 'Off: the strip is only a guide. You add the clips yourself.' : 'On: the recap, intro and end card are put around the episode for you.'}</span></span>
        </label>
      </div>
    </Panel>
  );
};
