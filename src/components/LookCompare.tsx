/** World, Look: draw one scene in two to four looks side by side, then keep one (plan 103, ADD-08). */
import React, { useEffect, useRef, useState } from 'react';
import { PriceLine } from './PriceLine';
import type { PriceAsk } from '../services/priceLine';
import { compareProblem, MAX_COMPARE, type LookOption } from '../services/lookCompare';

type Result = { look: LookOption; url?: string; error?: string };
type Props = {
  looks: LookOption[];
  startWith: string[];
  scene: string;
  price: PriceAsk;
  visualStyle: string;
  onRender: (scene: string, look: LookOption) => Promise<string>;
  onLock: (look: LookOption, pictureUrl: string) => void;
  onClose: () => void;
};

const LookCompare: React.FC<Props> = ({ looks, startWith, scene: firstScene, price, visualStyle, onRender, onLock, onClose }) => {
  const [scene, setScene] = useState(firstScene);
  const [picked, setPicked] = useState<string[]>(startWith.slice(0, MAX_COMPARE));
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Result[]>([]);
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const chosen = picked.flatMap((id) => looks.find((look) => look.id === id) ?? []);
  const needle = query.trim().toLowerCase();
  const offered = looks.filter((look) => !picked.includes(look.id) && (!needle || `${look.label} ${look.prompt}`.toLowerCase().includes(needle))).slice(0, 12);
  const problem = compareProblem(scene, chosen);

  const make = async (targets: LookOption[]) => {
    setBusy(true);
    setResults((current) => (targets.length === 1 ? current.map((entry) => (entry.look.id === targets[0].id ? { look: entry.look } : entry)) : targets.map((look) => ({ look }))));
    await Promise.all(targets.map(async (look) => {
      let next: Result;
      try { next = { look, url: await onRender(scene, look) }; } catch (error) { next = { look, error: error instanceof Error ? error.message : String(error) }; }
      if (alive.current) setResults((current) => current.map((entry) => (entry.look.id === look.id ? next : entry)));
    }));
    if (alive.current) setBusy(false);
  };

  return (
    <div className="wb-look-group" data-testid="look-compare">
      <h4>Compare looks</h4>
      <label className="flex flex-col gap-1 text-xs text-fg-muted">
        Scene to draw
        <textarea className="wb-textarea wb-textarea--short" value={scene} onChange={(event) => setScene(event.target.value)} placeholder="A girl waits at a small railway station in the rain" />
      </label>
      <div className="wb-chips" aria-label="Looks to compare">
        {chosen.map((look) => <button key={look.id} type="button" className="wb-chip wb-chip--on" disabled={busy} title={`Leave out ${look.label}`} onClick={() => setPicked(picked.filter((id) => id !== look.id))}>{look.label} ×</button>)}
        {!chosen.length && <span className="wb-hint">No look chosen yet.</span>}
      </div>
      {picked.length < MAX_COMPARE && (
        <>
          <input type="search" className="wb-picker__search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search looks to add" aria-label="Search looks to compare" />
          <div className="wb-chips">
            {offered.map((look) => <button key={look.id} type="button" className="wb-chip" disabled={busy} title={look.prompt} onClick={() => setPicked([...picked, look.id])}>{look.label}</button>)}
          </div>
        </>
      )}
      <div className="wb-actions">
        <button type="button" className="wb-btn wb-btn--primary" disabled={busy || Boolean(problem)} onClick={() => { void make(chosen); }}>{busy ? 'Drawing…' : `Draw ${chosen.length || ''} pictures`}</button>
        <button type="button" className="wb-btn wb-btn--quiet" onClick={onClose}>Close</button>
        <PriceLine ask={{ ...price, units: Math.max(1, chosen.length) }} />
      </div>
      {problem && <p className="wb-hint" role="status">{problem}</p>}
      {results.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2" data-testid="look-compare-results">
          {results.map(({ look, url, error }) => (
            <figure key={look.id} className="flex flex-col gap-2 rounded-xl border border-line p-2">
              {url ? <img src={url} alt={`The scene as ${look.label}`} className="w-full rounded-lg" />
                : <div className="grid aspect-video place-items-center rounded-lg bg-card p-3 text-center text-xs text-fg-muted" role="status">{error ? <span className="text-warn">{error}</span> : 'Drawing…'}</div>}
              <figcaption className="flex flex-wrap items-center gap-2 text-sm">
                <span className="mr-auto font-semibold">{look.label}</span>
                {error && <button type="button" className="wb-btn wb-btn--quiet" disabled={busy} onClick={() => { void make([look]); }}>Try again</button>}
                {url && <button type="button" className="wb-btn wb-btn--primary" onClick={() => onLock(look, url)}>Use for the project</button>}
              </figcaption>
            </figure>
          ))}
        </div>
      )}
      <p className="wb-hint">"Use for the project" makes this the only look, and sends its picture as the style frame with every later picture. You can change both at any time.{visualStyle.trim() ? ` The Visual Style text of this project ("${visualStyle.trim().slice(0, 60)}") still goes first in later prompts, so change it too when it says something else.` : ''}</p>
    </div>
  );
};

export default LookCompare;
