/** After the episode, tab 3: does the footage show the script? A video model watches the cut (plan 108, stage 9). */
import React, { useEffect, useRef, useState } from 'react';
import { PriceLine } from '../components/PriceLine';
import { GEMINI_MODEL } from '../data/modelLifecycle';
import { makeMatchReport, matchCounts, MATCH_STATUS_LABELS, MAX_MATCH_PARTS, splitScriptParts } from '../cueTimeline/matchReport';
import type { MatchReport } from '../cueTimeline/types';
import { notify } from '../services/appDialogs';
import { planAnalysisRoute, readAnalysisRouteState } from '../services/analysisRouting';
import { checkSpend, recordSpend } from '../services/spendGuard';
import { proofSummary } from './afterHelpers';
import { markVerified, seasonTrend, toEpisodeFidelity } from './fidelity';
import { changeEpisode, findEpisode } from './series';
import type { StepProps } from './SeriesBuilder';
import { Panel } from './seriesUi';

const MODELS = [{ id: GEMINI_MODEL.textFlash, label: 'Gemini Flash (quick)' }, { id: GEMINI_MODEL.textPro, label: 'Gemini Pro (careful)' }];
const COLOR = { shown: 'text-success', partly: 'text-warn', missing: 'text-danger', unchecked: 'text-fg-subtle' } as const;
export type ReportProps = { report: MatchReport | null; setReport: (report: MatchReport | null) => void };

const Bar: React.FC<{ label: string; value: number | null }> = ({ label, value }) => (
  <div className="flex items-center gap-2 text-xs text-fg" data-testid="fidelity-bar">
    <span className="w-24 shrink-0 text-fg-muted">{label}</span>
    <div className="h-2 min-w-0 flex-1 overflow-hidden rounded bg-surface" role="img" aria-label={value === null ? `${label}: not checked` : `${label}: ${value} percent`}>{value !== null && <div className="h-full bg-accent" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />}</div>
    <span className="w-20 shrink-0 text-right">{value === null ? 'not checked' : `${value}%`}</span>
  </div>
);

export const FootageCheckPanel: React.FC<StepProps & ReportProps> = ({ series, change, episodeId, report, setReport }) => {
  const [model, setModel] = useState<string>(MODELS[0].id);
  const [source, setSource] = useState<{ url: string; name: string } | null>(null);
  const [typed, setTyped] = useState('');
  const [seconds, setSeconds] = useState(0);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const made = useRef<string | null>(null);
  useEffect(() => () => { if (made.current) URL.revokeObjectURL(made.current); }, []);
  const info = findEpisode(series, episodeId);
  if (!info) return <p className="text-sm text-fg-muted">Make an episode first.</p>;
  const { episode, season, number } = info;
  const route = planAnalysisRoute('deep', readAnalysisRouteState(), model);
  const parts = splitScriptParts(episode.script);
  const fidelity = episode.fidelity;
  const trend = seasonTrend(series, season.id);
  const facts = episode.after?.facts ?? [];
  const pickFile = (file: File | undefined) => {
    if (!file) return;
    if (made.current) URL.revokeObjectURL(made.current);
    made.current = URL.createObjectURL(file);
    setSource({ url: made.current, name: file.name });
    setSeconds(0);
  };
  const useUrl = () => {
    if (!/^https?:\/\//i.test(typed.trim())) { setProblem('Give an http or https address of a video.'); return; }
    setProblem('');
    setSource({ url: typed.trim(), name: typed.trim().split(/[?#]/)[0].split('/').pop() || 'video' });
    setSeconds(0);
  };
  const check = async () => {
    if (!source || busy) return;
    setProblem('');
    if (!route.ready) { setProblem(route.reason); return; }
    const gate = checkSpend({ provider: 'gemini' });
    if (!gate.ok) { setProblem(gate.reason || 'The spending limit is reached.'); return; }
    setBusy(true);
    try {
      const { askVideoJson } = await import('../services/geminiService');
      const result = await makeMatchReport({ parts, durationSec: seconds, videoName: source.name, model }, async (prompt, schema) => {
        recordSpend({ provider: 'gemini' });
        return askVideoJson({ video: source.url, prompt, schema, model, fps: seconds <= 60 ? 2 : 1, note: 'Series footage check' });
      });
      setReport(result);
      await change((entry) => changeEpisode(entry, episodeId, (own) => ({ ...own, fidelity: toEpisodeFidelity(result, own.script), ...(own.after ? { after: { ...own.after, facts: markVerified(own.after.facts, result) } } : {}) })));
      notify('The check is finished and saved. A part the model did not answer is "not checked", not "missing".', { tone: 'success' });
    } catch (error) {
      const text = error instanceof Error ? error.message : 'The check failed.';
      setProblem(source.url.startsWith('blob:') && /fetch/i.test(text) ? 'The video file is no longer open. Choose it again.' : text);
    } finally { setBusy(false); }
  };
  const counts = report ? matchCounts(report) : null;
  return (
    <div className="space-y-4">
      <Panel title={`Does the footage show the script? Episode ${number}`}>
        <p className="text-xs text-fg-muted">A video model watches the cut and says for each part of the script: shown, partly shown or missing. This page takes a video file or a web address. It does not pick the cut of the project by itself.</p>
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs text-fg-muted">Video file<input type="file" accept="video/*" className="mt-1 block text-xs text-fg" onChange={(event) => pickFile(event.target.files?.[0])} /></label>
          <label className="min-w-0 flex-1 text-xs text-fg-muted">or web address<input className="app-input mt-1 w-full text-sm text-fg" value={typed} placeholder="https://..." onChange={(event) => setTyped(event.target.value)} /></label>
          <button type="button" className="app-button app-secondary" disabled={!typed.trim()} onClick={useUrl}>Use this address</button>
        </div>
        {source && <video key={source.url} src={source.url} controls preload="metadata" aria-label="Video to check" className="max-h-48 rounded-lg border border-line bg-surface" onLoadedMetadata={(event) => setSeconds(Math.round(event.currentTarget.duration * 10) / 10)} />}
        <div className="flex flex-wrap items-center gap-3">
          <label className="text-xs text-fg-muted">Model <select className="app-select ml-1 text-sm" value={model} onChange={(event) => setModel(event.target.value)}>{MODELS.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}</select></label>
          <PriceLine ask={{ provider: 'gemini', kind: 'analysis', model, units: 1 }} />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="app-button app-primary" disabled={!source || !seconds || !parts.length || busy} onClick={() => { void check(); }}>{busy ? 'Watching...' : 'Check the footage'}</button>
          <span className="text-[11px] text-fg-muted">{!episode.script.trim() ? 'Write the script first.' : `${parts.length} script part${parts.length === 1 ? '' : 's'}${parts.length > MAX_MATCH_PARTS ? `. One check takes at most ${MAX_MATCH_PARTS}.` : '.'}${source && !seconds ? ' Waiting for the video to load.' : ''}`}</span>
        </div>
        {!route.ready && <p className="text-xs text-warn">{route.reason}</p>}
        {problem && <p className="text-xs text-danger" role="alert">{problem}</p>}
        <p className="text-[11px] text-fg-muted">Prefer to look yourself? Use manual cues instead (free): open Script Cue Timeline in the sidebar, load the cut, and set the cue of each part by hand. You can also type the time of each part on the Chapters tab.</p>
      </Panel>
      <Panel title="Result">
        {!fidelity ? <p className="text-xs text-fg-muted">Not checked yet. A part that is not checked is never counted as missing.</p> : (
          <>
            <p className="text-sm font-semibold text-fg">Score: {fidelity.total === null ? 'not checked' : `${fidelity.total}%`} <span className="text-[11px] font-normal text-fg-muted">({fidelity.model}, {new Date(fidelity.at).toLocaleString()})</span></p>
            <div className="space-y-1">{fidelity.scenes.map((scene) => <Bar key={scene.scene} label={`Scene ${scene.scene}`} value={scene.score} />)}</div>
          </>
        )}
        {counts && <p className="text-xs text-fg-muted">{(['shown', 'partly', 'missing', 'unchecked'] as const).map((key) => `${counts[key]} ${MATCH_STATUS_LABELS[key].toLowerCase()}`).join(', ')}</p>}
        {report && report.parts.length > 0 && (
          <ul className="max-h-64 space-y-1 overflow-auto text-xs" data-testid="match-parts">
            {report.parts.map((part) => <li key={part.id} className="text-fg" dir="auto"><span className={COLOR[part.status]}>{MATCH_STATUS_LABELS[part.status]}</span>: {part.quote.slice(0, 120)}{part.seen ? <span className="text-fg-muted"> ({part.seen})</span> : null}</li>)}
          </ul>
        )}
        {facts.length > 0 && <p className="text-xs text-fg-muted">Facts proved by the footage: {proofSummary(facts)}.</p>}
      </Panel>
      <Panel title={`Season trend, ${season.title || 'this season'}`}>
        {!trend.points.length ? <p className="text-xs text-fg-muted">No episode of this season is checked yet.</p> : (
          <>
            <div className="space-y-1">{trend.points.map((point) => <Bar key={point.episodeId} label={`Episode ${point.number}`} value={point.total} />)}</div>
            <p className="text-xs text-fg-muted">Average {trend.average === null ? 'not known' : `${trend.average}%`}{trend.delta === null ? '' : `, ${trend.delta >= 0 ? 'up' : 'down'} ${Math.abs(trend.delta)} points from the first to the last`}. Episodes that are not checked are left out.</p>
          </>
        )}
      </Panel>
    </div>
  );
};
