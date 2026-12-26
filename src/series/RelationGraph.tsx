/** Who stands to whom, by episode (plan 108, stage 14): a graph with an episode slider, a list to add and remove, and suggestions from the story facts. */
import React, { useMemo, useState } from 'react';
import { notify } from '../services/appDialogs';
import type { StepProps } from './SeriesBuilder';
import { Panel } from './seriesUi';
import { acceptSuggestion, addRelation, graphLayout, RELATION_KINDS, relationsAt, relationSpan, removeRelation, suggestFromFacts } from './relations';
import { findEpisode } from './series';
import type { RelationKind } from './typesExtra';

const COLOR: Record<RelationKind, { line: string; swatch: string; dash?: string }> = {
  family: { line: 'stroke-accent', swatch: 'bg-accent' }, ally: { line: 'stroke-success', swatch: 'bg-success' }, rival: { line: 'stroke-warn', swatch: 'bg-warn' },
  enemy: { line: 'stroke-danger', swatch: 'bg-danger' }, love: { line: 'stroke-accent', swatch: 'bg-accent', dash: '6 4' }, other: { line: 'stroke-fg-muted', swatch: 'bg-fg-muted' },
};
const W = 560;
const H = 340;

export const RelationGraph: React.FC<StepProps> = ({ series, change, episodeId }) => {
  const total = series.seasons.reduce((sum, season) => sum + season.episodes.length, 0);
  const startAt = findEpisode(series, episodeId)?.number ?? 1;
  const [at, setAt] = useState(startAt);
  const number = Math.min(Math.max(1, at), Math.max(1, total));
  const [draft, setDraft] = useState<{ a: string; b: string; kind: RelationKind; from: string; until: string; note: string }>({ a: '', b: '', kind: 'ally', from: '', until: '', note: '' });
  const [skipped, setSkipped] = useState<string[]>([]);
  const people = series.cast.filter((member) => member.kind === 'character');
  const nameOf = (id: string) => series.cast.find((member) => member.id === id)?.name || '(removed)';
  const edges = useMemo(() => relationsAt(series, number), [series, number]);
  const nodes = useMemo(() => graphLayout(people.map((member) => member.id), W, H), [people]);
  const pos = (id: string) => nodes.find((node) => node.name === id);
  const suggestions = useMemo(() => suggestFromFacts(series).filter((item) => !skipped.includes(item.factId + item.a + item.b)), [series, skipped]);
  const episodes = series.seasons.flatMap((season) => season.episodes.map((episode) => ({ id: episode.id, label: `Episode ${findEpisode(series, episode.id)?.number}: ${episode.title || 'Untitled'}` })));
  const current = episodes[number - 1];
  const say = (problem: unknown) => notify(problem instanceof Error ? problem.message : String(problem), { tone: 'error' });
  const add = () => {
    if (!draft.a || !draft.b) { notify('Choose two people.', { tone: 'warning' }); return; }
    void change((entry) => {
      try {
        const next = addRelation(entry, { a: draft.a, b: draft.b, kind: draft.kind, fromEpisodeId: draft.from || undefined, untilEpisodeId: draft.until || undefined, note: draft.note.trim() || undefined });
        if (next === entry) notify('These two already have this relation in that span.', { tone: 'info' });
        return next;
      } catch (problem) { say(problem); return entry; }
    });
  };
  if (people.length < 2) return <Panel title="Relationships"><p className="text-xs text-fg-muted">Add at least two characters to the cast first.</p></Panel>;
  return (
    <div className="space-y-4">
      <Panel title="Graph" end={<span className="text-xs text-fg-muted">{edges.length} relation{edges.length === 1 ? '' : 's'} in this episode</span>}>
        <label className="block text-xs text-fg-muted">Episode {number} of {total}{current ? `: ${current.label.replace(/^Episode \d+: /, '')}` : ''}
          <input type="range" min={1} max={Math.max(1, total)} value={number} className="mt-1 w-full" aria-label="Episode" onChange={(event) => setAt(Number(event.target.value))} />
        </label>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-2xl rounded-lg border border-line bg-surface" role="img" aria-label={`Relations in episode ${number}: ${edges.map((edge) => `${nameOf(edge.a)} and ${nameOf(edge.b)} are ${edge.kind}`).join(', ') || 'none'}`}>
          {edges.map((edge) => { const a = pos(edge.a); const b = pos(edge.b); return a && b ? <g key={edge.id}><line x1={a.x} y1={a.y} x2={b.x} y2={b.y} className={COLOR[edge.kind].line} strokeWidth={3} strokeDasharray={COLOR[edge.kind].dash} /><text x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 4} textAnchor="middle" fontSize={11} fill="currentColor" className="text-fg">{edge.kind}</text></g> : null; })}
          {nodes.map((node) => <g key={node.name}><circle cx={node.x} cy={node.y} r={9} fill="currentColor" className="text-accent" /><text x={node.x} y={node.y + 24} textAnchor="middle" fontSize={12} fill="currentColor" className="text-fg">{nameOf(node.name)}</text></g>)}
        </svg>
        <div className="flex flex-wrap gap-3 text-[11px] text-fg-muted">{RELATION_KINDS.map((kind) => <span key={kind.id} className="inline-flex items-center gap-1"><span className={`inline-block h-1 w-4 ${COLOR[kind.id].swatch}`} />{kind.name}</span>)}</div>
      </Panel>

      <Panel title="Relations">
        {(series.relations ?? []).length === 0 && <p className="text-xs text-fg-muted">No relations yet.</p>}
        <ul className="space-y-1 text-sm">{(series.relations ?? []).map((relation) => { const span = relationSpan(series, relation); return (
          <li key={relation.id} className="flex flex-wrap items-center gap-2 text-xs"><span className="text-fg">{nameOf(relation.a)} and {nameOf(relation.b)}: {relation.kind}</span><span className="text-fg-muted">episodes {span.from} to {Number.isFinite(span.until) ? span.until : 'the end'}{relation.note ? `, ${relation.note}` : ''}</span><button type="button" className="app-button app-quiet text-danger" onClick={() => { void change((entry) => removeRelation(entry, relation.id)); }}>Remove</button></li>); })}
        </ul>
        <div className="grid gap-2 md:grid-cols-3">
          {(['a', 'b'] as const).map((key) => <label key={key} className="text-xs text-fg-muted">{key === 'a' ? 'Person' : 'Other person'}<select className="app-select mt-1 w-full text-sm text-fg" value={draft[key]} onChange={(event) => setDraft({ ...draft, [key]: event.target.value })}><option value="">Choose</option>{people.map((member) => <option key={member.id} value={member.id}>{member.name || 'Unnamed'}</option>)}</select></label>)}
          <label className="text-xs text-fg-muted">Kind<select className="app-select mt-1 w-full text-sm text-fg" value={draft.kind} onChange={(event) => setDraft({ ...draft, kind: event.target.value as RelationKind })}>{RELATION_KINDS.map((kind) => <option key={kind.id} value={kind.id}>{kind.name}</option>)}</select></label>
          <label className="text-xs text-fg-muted">From<select className="app-select mt-1 w-full text-sm text-fg" value={draft.from} onChange={(event) => setDraft({ ...draft, from: event.target.value })}><option value="">The first episode</option>{episodes.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}</select></label>
          <label className="text-xs text-fg-muted">Until<select className="app-select mt-1 w-full text-sm text-fg" value={draft.until} onChange={(event) => setDraft({ ...draft, until: event.target.value })}><option value="">The end</option>{episodes.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}</select></label>
          <label className="text-xs text-fg-muted">Note<input className="app-input mt-1 w-full text-sm text-fg" value={draft.note} onChange={(event) => setDraft({ ...draft, note: event.target.value })} /></label>
        </div>
        <button type="button" className="app-button app-secondary" onClick={add}>Add the relation</button>
      </Panel>

      <Panel title="Suggestions from the story facts" end={<span className="text-xs text-fg-muted">Free, from the facts you confirmed</span>}>
        {suggestions.length === 0 ? <p className="text-xs text-fg-muted">No suggestions. They appear when a "relationship" fact in "After the episode" names two cast members.</p> : (
          <ul className="space-y-2">{suggestions.map((item) => (
            <li key={item.factId + item.a + item.b} className="flex flex-wrap items-center gap-2 text-xs"><span className="text-fg">{nameOf(item.a)} and {nameOf(item.b)}: {item.kind}</span><span className="text-fg-muted">from episode {findEpisode(series, item.fromEpisodeId)?.number}. "{item.note}"</span>
              <button type="button" className="app-button app-secondary" onClick={() => { void change((entry) => acceptSuggestion(entry, item)); }}>Accept</button>
              <button type="button" className="app-button app-quiet" onClick={() => setSkipped((now) => [...now, item.factId + item.a + item.b])}>Not now</button></li>))}
          </ul>
        )}
      </Panel>
    </div>
  );
};
