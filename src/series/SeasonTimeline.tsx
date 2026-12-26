/** The timeline of the series (plan 108, stage 2): seasons that open and close, nine progress dots for each episode, and no episode limit. */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { statProjectSummary } from '../services/projectService';
import { resolvedParts } from './parts';
import { needsProgressRead, readProgress, withProgress, type SummaryReader } from './progressRead';
import type { StepProps } from './SeriesBuilder';
import { episodeNumbers, factsLabel, fidelityLabel, flattenTimeline, stepStates, windowRows, type TimelineOrder } from './timelineRows';
import { PROGRESS_STEPS, type StepState } from './typesExtra';

const ROW = 34;
const STEP_NAME: Record<string, string> = { setup: 'Setup', script: 'Script', world: 'World', concept: 'Concept', storyboard: 'Storyboard', filming: 'Filming', review: 'Review', marketing: 'Marketing', publishing: 'Publishing' };
const STATE_NAME: Record<StepState, string> = { done: 'done', part: 'part done', none: 'not started', unknown: 'unknown (the project folder was not found)' };
const DOT: Record<StepState, string> = { done: 'bg-success border-success', part: 'bg-warn border-warn', none: 'bg-surface border-line', unknown: 'bg-line border-line opacity-60' };
const TONE = { ok: 'text-success', warn: 'text-warn', muted: 'text-fg-muted' } as const;

export const SeasonTimeline: React.FC<StepProps & { search?: React.ReactNode }> = ({ series, change, episodeId, pick, search }) => {
  const [open, setOpen] = useState<Set<string>>(() => new Set(series.seasons[0] ? [series.seasons[0].id] : []));
  const [order, setOrder] = useState<TimelineOrder>('release');
  const [scroll, setScroll] = useState(0);
  const [height, setHeight] = useState(430);
  const box = useRef<HTMLDivElement>(null);
  const rows = useMemo(() => flattenTimeline(series, open, order), [series, open, order]);
  useEffect(() => { if (box.current) setHeight(box.current.clientHeight || 430); }, []);
  const { from, to } = windowRows(rows.length, scroll, height, ROW);
  const total = episodeNumbers(series);
  // The nine dots are read from the projects of the rows on screen, a few at a time, and kept with the time they were read.
  const asked = useRef(new Set<string>());
  useEffect(() => {
    const due = rows.slice(from, to).flatMap((row) => (row.kind === 'episode' ? [row.episode] : [])).filter((episode) => !asked.current.has(episode.id) && needsProgressRead(episode, Date.now()));
    if (!due.length) return;
    due.forEach((episode) => asked.current.add(episode.id));
    void readProgress(due, statProjectSummary as SummaryReader, new Date().toISOString()).then((readings) => { if (readings.size) void change((entry) => withProgress(entry, readings)); });
  }, [rows, from, to, change]);
  const toggle = (id: string) => setOpen((now) => { const next = new Set(now); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-fg-muted">{series.seasons.length} {series.seasons.length === 1 ? 'season' : 'seasons'}, {total.toLocaleString()} {total === 1 ? 'episode' : 'episodes'}. There is no limit; only the rows on screen are drawn.</p>
        <div className="flex flex-wrap items-center gap-2">
          {search}
          <div className="flex gap-1" role="group" aria-label="Order of the episodes">
            <button type="button" className={`ck-setup__chip${order === 'release' ? ' ck-setup__chip--on' : ''}`} aria-pressed={order === 'release'} onClick={() => setOrder('release')}>Release order</button>
            <button type="button" className={`ck-setup__chip${order === 'story' ? ' ck-setup__chip--on' : ''}`} aria-pressed={order === 'story'} onClick={() => setOrder('story')}>Story order</button>
          </div>
          <button type="button" className="app-button app-quiet" onClick={() => setOpen(open.size ? new Set() : new Set(series.seasons.map((season) => season.id)))}>{open.size ? 'Collapse all' : 'Open all'}</button>
        </div>
      </div>
      <div className="grid grid-cols-[44px_minmax(0,1fr)_minmax(0,1.4fr)_112px_58px_minmax(0,.9fr)] gap-2 px-2 text-xs text-fg-muted" aria-hidden><span>Ep.</span><span>Title</span><span>Parts</span><span>9 steps</span><span>Fidelity</span><span>Story so far</span></div>
      <div ref={box} className="relative h-[430px] overflow-auto rounded-lg border border-line bg-surface" tabIndex={0} aria-label="Episodes of the series" onScroll={(event) => setScroll(event.currentTarget.scrollTop)}>
        <div style={{ height: rows.length * ROW, position: 'relative' }}>
          {rows.slice(from, to).map((row, at) => {
            const top = (from + at) * ROW;
            if (row.kind === 'season') {
              return <button key={`s-${row.season.id}`} type="button" aria-expanded={row.open} className="absolute inset-x-0 flex items-center gap-2 border-b border-line bg-panel px-2 text-left text-sm font-semibold text-fg" style={{ top, height: ROW }} onClick={() => toggle(row.season.id)}><span aria-hidden>{row.open ? '▾' : '▸'}</span><span>{row.season.title}</span><span className="text-xs font-normal text-fg-muted">{row.count ? `episodes ${row.from} to ${row.to}` : 'no episodes yet'}</span></button>;
            }
            const { episode } = row;
            const steps = stepStates(episode);
            const facts = factsLabel(episode);
            const parts = resolvedParts(episode).map((part) => part.title);
            return (
              <div key={episode.id} role="button" tabIndex={0} aria-pressed={episodeId === episode.id} className={`absolute inset-x-0 grid cursor-pointer grid-cols-[44px_minmax(0,1fr)_minmax(0,1.4fr)_112px_58px_minmax(0,.9fr)] items-center gap-2 overflow-hidden whitespace-nowrap border-b border-line px-2 text-sm hover:bg-accent/10 ${episodeId === episode.id ? 'bg-accent/15' : ''}`} style={{ top, height: ROW }} onClick={() => pick(episode.id)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); pick(episode.id); } }}>
                <span>{row.number}</span>
                <span className="truncate text-fg">{episode.title || `Episode ${row.number}`}</span>
                <span className="truncate text-xs text-fg-muted">{parts.length ? parts.slice(0, 2).join(', ') + (parts.length > 2 ? ` +${parts.length - 2}` : '') : ''}</span>
                <span className="inline-flex gap-0.5" role="img" aria-label={PROGRESS_STEPS.map((step) => `${STEP_NAME[step]}: ${STATE_NAME[steps[step]]}`).join('. ')}>{PROGRESS_STEPS.map((step) => <span key={step} title={`${STEP_NAME[step]}: ${STATE_NAME[steps[step]]}`} className={`h-3 w-3 rounded-sm border ${DOT[steps[step]]}`} />)}</span>
                <span className="text-xs">{fidelityLabel(episode)}</span>
                <span className={`truncate text-xs ${TONE[facts.tone]}`}>{facts.text}</span>
              </div>
            );
          })}
        </div>
      </div>
      <p className="text-xs text-fg-muted" aria-live="polite">Drawing {to - from} of {rows.length} rows. Dots: <span className="inline-block h-2.5 w-2.5 rounded-sm border border-success bg-success align-middle" /> done, <span className="inline-block h-2.5 w-2.5 rounded-sm border border-warn bg-warn align-middle" /> part done, <span className="inline-block h-2.5 w-2.5 rounded-sm border border-line align-middle" /> not started, hatched grey: unknown (the project folder was not found).</p>
    </div>
  );
};
