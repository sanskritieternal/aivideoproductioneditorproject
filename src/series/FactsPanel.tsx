/** After the episode, tab 1: what changed in the story. Facts found by rules or by the text model, each with its proof line (plan 108, stage 5). */
import React, { useState } from 'react';
import { notify } from '../services/appDialogs';
import { addFacts, confirmAfter, editFact, newProposals, nextEpisodeId, removeFact, saveEndLooks } from './afterHelpers';
import { changeEpisode, findEpisode } from './series';
import type { StepProps } from './SeriesBuilder';
import { AiButton, Panel, useTextModel } from './seriesUi';
import { askFacts, endLooks, FACT_KINDS, rulesAfter } from './storyState';
import type { StateFact, StateFactKind } from './types';

type Draft = StateFact & { quoteMissing?: boolean };

const FactCard: React.FC<{ fact: Draft; saved: boolean; onAccept?: () => void; onSave: (patch: { text: string; kind: StateFactKind; label: string }) => void; onRemove: () => void }> = ({ fact, saved, onAccept, onSave, onRemove }) => {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(fact.text);
  const [kind, setKind] = useState<StateFactKind>(fact.kind);
  const [label, setLabel] = useState(fact.subject.label);
  return (
    <article className="rounded-lg border border-line bg-surface p-3 text-xs text-fg" data-testid="fact-card">
      <p className="font-semibold">{fact.subject.label || 'Story'} <span className="font-normal text-fg-muted">({fact.kind}{fact.ends ? ', ends something' : ''})</span>{!saved && <span className="ml-2 text-warn">Not saved yet</span>}</p>
      {open ? (
        <div className="mt-2 space-y-2">
          <label className="block text-fg-muted">Who or what<input className="app-input mt-1 w-full text-sm text-fg" value={label} onChange={(event) => setLabel(event.target.value)} /></label>
          <label className="block text-fg-muted">Kind<select className="app-select mt-1 w-full text-sm text-fg" value={kind} onChange={(event) => setKind(event.target.value as StateFactKind)}>{FACT_KINDS.map((entry) => <option key={entry} value={entry}>{entry}</option>)}</select></label>
          <label className="block text-fg-muted">What is true<textarea className="app-textarea mt-1 w-full text-sm text-fg" rows={2} value={text} onChange={(event) => setText(event.target.value)} /></label>
          <div className="flex gap-2"><button type="button" className="app-button app-primary" disabled={!text.trim()} onClick={() => { onSave({ text: text.trim(), kind, label: label.trim() }); setOpen(false); }}>Save the change</button><button type="button" className="app-button app-secondary" onClick={() => setOpen(false)}>Cancel</button></div>
        </div>
      ) : <p className="mt-1" dir="auto">{fact.text}</p>}
      <p className="mt-1 text-fg-muted" dir="auto">{fact.quote ? <>Proof: <q>{fact.quote}</q></> : fact.quoteMissing ? <span className="text-warn">The line the model named is not in the script, so no proof is shown. Check this one yourself.</span> : 'No matching line in the script, so no proof is shown.'}</p>
      {!open && (
        <div className="mt-2 flex flex-wrap gap-2">
          {!saved && onAccept && <button type="button" className="app-button app-primary" onClick={onAccept}>Accept</button>}
          <button type="button" className="app-button app-secondary" onClick={() => setOpen(true)}>Edit</button>
          <button type="button" className="app-button app-secondary" onClick={onRemove}>Remove</button>
        </div>
      )}
    </article>
  );
};

export const FactsPanel: React.FC<StepProps> = ({ series, change, episodeId, pick }) => {
  const { busy, run } = useTextModel();
  const [found, setFound] = useState<Draft[]>([]);
  const [looks, setLooks] = useState<Array<{ castId: string; lookId: string }> | null>(null);
  const info = findEpisode(series, episodeId);
  if (!info) return <p className="text-sm text-fg-muted">Make an episode first.</p>;
  const { episode, number } = info;
  const after = episode.after;
  const saved = after?.facts ?? [];
  const now = () => new Date().toISOString();
  const keep = (work: (current: typeof after) => NonNullable<typeof after>) => change((entry) => changeEpisode(entry, episodeId, (own) => ({ ...own, after: work(own.after) })));
  const offered = newProposals(saved, found);
  const mine = endLooks(series, episodeId);
  const shown = looks ?? after?.endLooks ?? mine;
  const name = (castId: string) => series.cast.find((member) => member.id === castId);
  const next = nextEpisodeId(series, episodeId);
  const confirmFacts = async () => {
    const done = await keep((current) => confirmAfter(current, now()));
    if (!done) return;
    notify(next ? `Facts of episode ${number} are confirmed.` : `Facts of episode ${number} are confirmed. This is the last episode.`, { tone: 'success' });
    if (next) pick(next);
  };
  return (
    <div className="space-y-4">
      <Panel title={`What changed in episode ${number}`}>
        <p className="text-xs text-fg-muted">The next episodes start from these facts. Nothing is saved until you press Accept. Every fact shows the line of the script that proves it.</p>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="app-button app-secondary" onClick={() => { setFound((now_) => [...now_, ...newProposals([...saved, ...now_], rulesAfter(series, episodeId, now()).facts)]); }}>Find with rules only</button>
          <span className="text-[11px] text-fg-muted">Free. Reads the plan of the episode: how it ends and the secrets still open.</span>
        </div>
        <AiButton name="Find facts" busy={busy} disabled={!episode.script.trim()} onClick={() => { void run('Find facts', async (ask) => { const result = await askFacts(series, episodeId, ask, now()); setFound((own) => [...own, ...newProposals([...saved, ...own], result.facts)]); }); }} />
        {!episode.script.trim() && <p className="text-[11px] text-warn">Write the script of this episode first. The model reads it.</p>}
        {offered.length > 0 && (
          <div className="space-y-2 border-t border-line pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs font-semibold text-fg">Found, not saved yet ({offered.length})</p><button type="button" className="app-button app-secondary" onClick={() => { void keep((current) => addFacts(current, offered, now())).then(() => setFound([])); }}>Accept all</button></div>
            {offered.map((fact) => (
              <FactCard key={fact.id} fact={fact} saved={false}
                onAccept={() => { void keep((current) => addFacts(current, [fact], now())).then(() => setFound((own) => own.filter((entry) => entry.id !== fact.id))); }}
                onSave={(patch) => setFound((own) => own.map((entry) => (entry.id === fact.id ? { ...entry, text: patch.text, kind: patch.kind, subject: { ...entry.subject, label: patch.label } } : entry)))}
                onRemove={() => setFound((own) => own.filter((entry) => entry.id !== fact.id))} />
            ))}
          </div>
        )}
      </Panel>
      <Panel title={`Facts saved for episode ${number} (${saved.length})`}>
        {!saved.length && <p className="text-xs text-fg-muted">No facts saved yet. Use one of the buttons above.</p>}
        {saved.map((fact) => (
          <FactCard key={fact.id} fact={fact} saved
            onSave={(patch) => { void keep((current) => editFact(current ?? confirmAfter(undefined, now()), fact.id, patch, now())); }}
            onRemove={() => { void keep((current) => removeFact(current ?? confirmAfter(undefined, now()), fact.id, now())); }} />
        ))}
      </Panel>
      <Panel title="How the characters end">
        {!shown.length ? <p className="text-xs text-fg-muted">No look was chosen for any character in this episode, so everyone starts the next episode as they started this one.</p> : (
          <ul className="space-y-1 text-xs text-fg">{shown.map((entry) => { const member = name(entry.castId); const look = member?.looks.find((own) => own.id === entry.lookId); return <li key={entry.castId}>{member?.name ?? 'Unknown'}: {look?.name || 'look'}</li>; })}</ul>
        )}
        <button type="button" className="app-button app-secondary" disabled={!mine.length} onClick={() => { setLooks(mine); void keep((current) => saveEndLooks(current, mine, now())); }}>Use at the start of the next episode</button>
        <p className="text-[11px] text-fg-muted">Saves the last look of each character. The next episode starts scene 1 with it when you chose no look yourself.</p>
      </Panel>
      <Panel title="Cliffhanger">
        <p className="text-sm text-fg" dir="auto">{episode.cliffhanger.trim() || 'No cliffhanger is written in the plan of this episode.'}</p>
        <p className="text-[11px] text-fg-muted">Edit it on the Episodes step. Its fact is added by "Find with rules only".</p>
      </Panel>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="app-button app-primary" onClick={() => { void confirmFacts(); }}>{next ? 'Confirm and go to the next episode' : 'Confirm the facts'}</button>
        <span className="text-[11px] text-fg-muted">{after?.checked ? 'Confirmed. A later change takes the confirm back.' : 'Until you confirm, the next episode marks these facts as "not confirmed".'}</span>
      </div>
    </div>
  );
};
