/** After the episode, tab 2: new things the episode project made that the series does not have yet (plan 108, stage 6). */
import React, { useMemo, useState } from 'react';
import { notify } from '../services/appDialogs';
import { alreadyInSeries } from './afterHelpers';
import { acceptPromotion, dismissPromotion, findNewThings, lookAgain, PROMOTION_NAMES, sortedOffers } from './promote';
import type { StepProps } from './SeriesBuilder';
import { Panel } from './seriesUi';
import type { Promotion } from './types';

const Row: React.FC<{ item: Promotion; onAccept: (item: Promotion) => void; onDismiss: (item: Promotion) => void }> = ({ item, onAccept, onDismiss }) => {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(item.name);
  const [summary, setSummary] = useState(item.summary);
  return (
    <article className="rounded-lg border border-line bg-surface p-3 text-xs text-fg" data-testid="promotion-row">
      <p className="font-semibold">{item.name} <span className="font-normal text-fg-muted">({PROMOTION_NAMES[item.kind]})</span></p>
      {editing ? (
        <div className="mt-2 space-y-2">
          <label className="block text-fg-muted">Name<input className="app-input mt-1 w-full text-sm text-fg" value={name} onChange={(event) => setName(event.target.value)} /></label>
          <label className="block text-fg-muted">Summary<textarea className="app-textarea mt-1 w-full text-sm text-fg" rows={2} value={summary} onChange={(event) => setSummary(event.target.value)} /></label>
          <div className="flex gap-2"><button type="button" className="app-button app-primary" disabled={!name.trim()} onClick={() => onAccept({ ...item, name: name.trim(), summary: summary.trim() })}>Accept with these words</button><button type="button" className="app-button app-secondary" onClick={() => setEditing(false)}>Cancel</button></div>
        </div>
      ) : (
        <>
          {item.summary && <p className="mt-1 text-fg-muted" dir="auto">{item.summary}</p>}
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" className="app-button app-primary" onClick={() => onAccept(item)}>Accept</button>
            <button type="button" className="app-button app-secondary" onClick={() => setEditing(true)}>Edit, then accept</button>
            <button type="button" className="app-button app-secondary" onClick={() => onDismiss(item)}>Not for the series</button>
          </div>
        </>
      )}
    </article>
  );
};

export const PromotePanel: React.FC<StepProps> = ({ series, change, episodeId, storyBible, references }) => {
  const linked = storyBible.seriesEpisode?.episodeId === episodeId;
  const offers = useMemo(() => (linked ? sortedOffers(findNewThings(series, storyBible, references)) : []), [series, storyBible, references, linked]);
  const dismissed = (series.promotions ?? []).filter((entry) => entry.status === 'dismissed');
  const source = { references, worldbuilding: storyBible.worldbuilding };
  const accept = (item: Promotion) => {
    let result: ReturnType<typeof acceptPromotion> | null = null;
    void change((entry) => { result = acceptPromotion(entry, item, source); return result.series; }).then((saved) => {
      if (!saved || !result) return;
      notify(result.existed ? `"${item.name}" is already in the series. Only empty fields were filled${result.filled ? ` (${result.filled})` : ''}. Nothing was replaced.` : `"${item.name}" is now in the series.`, { tone: 'success' });
    });
  };
  const present = linked ? alreadyInSeries(series, references) : [];
  return (
    <div className="space-y-4">
      <Panel title="New things from this episode">
        <p className="text-xs text-fg-muted">When the episode project makes a character, place, prop or world entry that the series does not have, you can take it in. A picture or text the series already has is never replaced.</p>
        {!linked && <p className="text-xs text-warn">The open project is not this episode. Open the project of this episode (Episodes step, "Open") to see what it made.</p>}
        {linked && !offers.length && <p className="text-xs text-fg-muted">Nothing new. Everything this episode made is already in the series, or you said "not for the series".</p>}
        {offers.map((item) => (
          <Row key={item.id} item={item}
            onAccept={accept}
            onDismiss={(own) => { void change((entry) => dismissPromotion(entry, own)); }} />
        ))}
        {present.length > 0 && (
          <div className="border-t border-line pt-3">
            <p className="text-xs text-fg-muted">Already in the series: {present.map((item) => item.name).join(', ')}.</p>
            <button type="button" className="app-button app-secondary mt-2" onClick={() => { present.forEach((item) => accept(item)); }}>Fill empty fields</button>
          </div>
        )}
      </Panel>
      <Panel title="Said no before">
        {!dismissed.length ? <p className="text-xs text-fg-muted">Nothing was dismissed.</p> : <p className="text-xs text-fg-muted" dir="auto">{dismissed.map((item) => item.name).join(', ')}</p>}
        <button type="button" className="app-button app-secondary" disabled={!dismissed.length} onClick={() => { void change((entry) => lookAgain(entry)); }}>Look again</button>
        <p className="text-[11px] text-fg-muted">Offers the dismissed things once more. Accepted things stay accepted.</p>
      </Panel>
    </div>
  );
};
