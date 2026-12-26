/** One search box for the whole series (plan 108, stage 13): scripts, parts, facts, world entries and cast. Free and local. */
import React, { useDeferredValue, useMemo, useState } from 'react';
import { buildIndex, MIN_QUERY, search, type SearchHit } from './search';
import type { Series } from './types';

export const SeriesSearchBox: React.FC<{ series: Series; pick: (episodeId: string) => void }> = ({ series, pick }) => {
  const [text, setText] = useState('');
  const [chosen, setChosen] = useState<SearchHit | null>(null);
  const query = useDeferredValue(text);
  const index = useMemo(() => buildIndex(series), [series]);
  const result = useMemo(() => search(index, query, 8), [index, query]);
  const open = text.trim().length > 0;
  const take = (hit: SearchHit) => { setChosen(hit); if (hit.episodeId) pick(hit.episodeId); };
  return (
    <div className="relative min-w-[220px]">
      <input type="search" className="app-input w-full text-sm" aria-label="Search the series" placeholder="Search scripts, facts, world, cast" value={text} onChange={(event) => { setText(event.target.value); setChosen(null); }} />
      {open && (
        <div className="absolute right-0 z-20 mt-1 max-h-80 w-[min(26rem,90vw)] overflow-auto rounded-lg border border-line bg-panel p-2 text-sm shadow-lg" role="region" aria-label="Search results" aria-live="polite">
          {text.trim().length < MIN_QUERY && <p className="text-xs text-fg-muted">Type at least {MIN_QUERY} letters.</p>}
          {text.trim().length >= MIN_QUERY && result.total === 0 && <p className="text-xs text-fg-muted">Nothing found for "{text.trim()}".</p>}
          {result.groups.map((group) => (
            <div key={group.kind} className="mb-2">
              <p className="text-xs font-semibold text-fg">{group.label} <span className="font-normal text-fg-muted">({group.total})</span></p>
              <ul className="space-y-1">
                {group.hits.map((hit, at) => (
                  <li key={`${hit.id}-${hit.offset}-${at}`}>
                    <button type="button" className="w-full rounded px-1 py-0.5 text-left hover:bg-accent/10" onClick={() => take(hit)} title={hit.episodeId ? 'Open this episode' : 'Not part of an episode'}>
                      <span className="block text-xs text-fg-muted">{hit.label}{hit.episodeNumber ? `, episode ${hit.episodeNumber}` : ''}, line {hit.line}</span>
                      <span className="block text-xs text-fg">{hit.snippet}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {chosen && <p className="border-t border-line pt-2 text-xs text-fg-muted">{chosen.episodeId ? `Episode ${chosen.episodeNumber ?? ''} is open.` : 'This is a world or cast entry, not an episode.'} Line {chosen.line}: {chosen.snippet}</p>}
        </div>
      )}
    </div>
  );
};
