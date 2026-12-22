/** Script and clip: asks a video model which script parts the clip shows, and lets the user confirm every answer. */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeRequest, ShotPrompt } from '../types';
import { PriceLine } from '../components/PriceLine';
import { useLivePage } from '../mcp/livePage';
import { GEMINI_MODEL } from '../data/modelLifecycle.ts';
import { askVideoJson } from '../services/geminiService';
import { planAnalysisRoute, readAnalysisRouteState } from '../services/analysisRouting.ts';
import { checkSpend, recordSpend } from '../services/spendGuard.ts';
import {
  confirmAllTimes, confirmPartTime, makeMatchReport, markRequested, matchCounts, MATCH_STATUS_LABELS, MAX_MATCH_PARTS,
  partCue, requestForParts, setPartResult, shotParts, splitScriptParts, timeIsOpen, waitingForRequest,
} from './matchReport.ts';
import type { CueTimelineState, MatchPart, MatchStatus } from './types.ts';

export type NewRequest = { type: ChangeRequest['type']; targetName: string; action: ChangeRequest['action']; note?: string };

const MODELS = [
  { id: GEMINI_MODEL.textFlash, label: 'Gemini Flash (quick)' },
  { id: GEMINI_MODEL.textPro, label: 'Gemini Pro (careful)' },
];
const STATUS_CLASS: Record<MatchStatus, string> = { shown: 'text-success', partly: 'text-warn', missing: 'text-danger', unchecked: 'text-fg-subtle' };
const clock = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;

export const MatchReportPanel: React.FC<{
  state: CueTimelineState;
  onChange: (next: CueTimelineState) => void;
  scriptText: string;
  selection: { text: string; startIndex: number; endIndex: number } | null;
  shots: ShotPrompt[];
  getDuration: () => number;
  onSeek: (seconds: number) => void;
  /** Adds a request with the existing Requests function and gives back its id. */
  onCreateRequest?: (input: NewRequest, shot: ShotPrompt) => string;
}> = ({ state, onChange, scriptText, selection, shots, getDuration, onSeek, onCreateRequest }) => {
  const [scope, setScope] = useState('script');
  const [model, setModel] = useState<string>(MODELS[0].id);
  const [requestShot, setRequestShot] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);
  // The answer can come minutes later: it is added to the cues as they are then, not as they were at the click.
  const latest = useRef(state);
  latest.current = state;
  const commit = useCallback((next: CueTimelineState) => { latest.current = next; onChange(next); }, [onChange]);

  const shotKey = (shot: ShotPrompt) => shot.shotId || String(shot.shot);
  const findShot = useCallback((key: string) => shots.find((s) => shotKey(s) === key), [shots]);
  useEffect(() => { if (selection) setScope('selection'); else setScope((now) => (now === 'selection' ? 'script' : now)); }, [selection]);

  const partsFor = useCallback((wanted: string) => {
    if (wanted === 'selection') return selection ? splitScriptParts(scriptText.slice(selection.startIndex, selection.endIndex), selection.startIndex) : [];
    if (wanted === 'script') return splitScriptParts(scriptText);
    const shot = findShot(wanted);
    return shot ? shotParts(shot) : [];
  }, [selection, scriptText, findShot]);
  const parts = useMemo(() => partsFor(scope), [partsFor, scope]);

  const route = planAnalysisRoute('deep', readAnalysisRouteState(), model);
  const report = state.matchReport;
  const counts = report ? matchCounts(report) : null;
  const source = state.videoSource;
  const videoName = source ? source.fileName || source.url.split(/[?#]/)[0].split('/').pop() || 'video' : '';
  const waiting = waitingForRequest(report);
  const targetShot = findShot(requestShot || report?.shotId || '');
  const openTimes = report?.parts.filter((p) => timeIsOpen(state, p)).length ?? 0;
  const scriptChanged = Boolean(report && !report.shotId && report.parts.some((p) => !scriptText.includes(p.quote)));

  const check = async (wanted: string): Promise<void> => {
    if (busy) throw new Error('A check is already running.');
    if (!source) throw new Error('Load a video first.');
    if (!route.ready) throw new Error(route.reason);
    const list = partsFor(wanted);
    const gate = checkSpend({ provider: 'gemini' });
    if (!gate.ok) throw new Error(gate.reason);
    const durationSec = getDuration();
    setBusy(true);
    setMessage(null);
    try {
      const made = await makeMatchReport({ parts: list, durationSec, videoName, model, ...(findShot(wanted) ? { shotId: wanted } : {}) }, async (prompt, schema) => {
        recordSpend({ provider: 'gemini' });
        return askVideoJson({ video: source.url, prompt, schema, model, fps: durationSec <= 60 ? 2 : 1, note: 'Script and clip check' });
      });
      commit({ ...latest.current, matchReport: made });
      setMessage({ text: 'Check finished. Nothing is confirmed yet: look at each part.' });
    } catch (error) {
      const text = error instanceof Error ? error.message : 'The check failed.';
      throw new Error(source.url.startsWith('blob:') && /fetch/i.test(text) ? 'The video file is no longer open. Choose it again under "Reference video".' : text);
    } finally {
      setBusy(false);
    }
  };

  const send = (shotRef?: string): string => {
    const shot = shotRef ? shots.find((s) => shotKey(s) === shotRef || String(s.shot) === shotRef) : targetShot;
    const list = waitingForRequest(latest.current.matchReport);
    if (!onCreateRequest) throw new Error('Requests are not available here.');
    if (!list.length) throw new Error('First confirm which parts are missing.');
    if (!shot) throw new Error('Choose the shot that has to be made again.');
    const id = onCreateRequest(requestForParts(list, shot), shot);
    commit(markRequested(latest.current, list.map((p) => p.id), id));
    setMessage({ text: `Added a request for shot ${shot.shot} with ${list.length} part${list.length === 1 ? '' : 's'}. You find it on the Requests page.` });
    return id;
  };
  const guard = (work: () => unknown) => { void (async () => { try { await work(); } catch (error) { setMessage({ text: error instanceof Error ? error.message : String(error), bad: true }); } })(); };

  useLivePage('cueTimeline', {
    settings: { model: { value: model, type: 'string', options: MODELS.map((m) => m.id), set: (value: string) => { if (!MODELS.some((m) => m.id === value)) throw new Error(`Unknown model. Choose ${MODELS.map((m) => m.id).join(' or ')}.`); setModel(String(value)); } } },
    info: () => ({
      video: source ? { name: videoName, durationSec: getDuration() } : null,
      ready: route.ready, reason: route.reason, busy,
      models: MODELS, maxParts: MAX_MATCH_PARTS,
      shots: shots.map((s) => ({ shotId: shotKey(s), shot: s.shot })),
      cues: state.cues,
      report: report ? { ...report, counts, parts: report.parts.map((p) => ({ ...p, timeIs: partCue(state, p) ? 'confirmed' : timeIsOpen(state, p) ? 'suggested' : 'none', cue: partCue(state, p) ?? null })) } : null,
    }),
    actions: {
      loadVideo: (args) => {
        const url = String(args.url ?? '');
        if (!/^https?:\/\//i.test(url)) throw new Error('Give an http or https address of a video.');
        commit({ ...latest.current, videoSource: { kind: 'url', url } });
      },
      checkClip: async (args) => {
        const wanted = args.shotId !== undefined ? String(args.shotId) : 'script';
        if (wanted !== 'script' && !findShot(wanted)) throw new Error('No shot has this shotId.');
        await check(wanted);
      },
      confirmTimes: (args) => {
        const ids = Array.isArray(args.partIds) ? args.partIds.map(String) : null;
        commit(ids ? ids.reduce((next, id) => confirmPartTime(next, id), latest.current) : confirmAllTimes(latest.current));
      },
      setResult: (args) => {
        const status = String(args.status) as 'shown' | 'partly' | 'missing';
        if (!['shown', 'partly', 'missing'].includes(status)) throw new Error('status is shown, partly or missing.');
        if (!latest.current.matchReport?.parts.some((p) => p.id === args.partId)) throw new Error('No part has this id.');
        commit(setPartResult(latest.current, String(args.partId), status));
      },
      sendToRequests: (args) => ({ requestId: send(args.shotId !== undefined ? String(args.shotId) : undefined) }),
    },
  });

  const row = (part: MatchPart) => {
    const cue = partCue(state, part);
    return (
      <li key={part.id} className="border-t border-line py-2 grid gap-2 md:grid-cols-[110px_1fr_auto] items-start" data-automation-id="match-part">
        <label className="grid gap-1">
          <span className="sr-only">Result of this part</span>
          <select className={`app-input text-xs font-semibold ${STATUS_CLASS[part.status]}`} value={part.status} onChange={(e) => commit(setPartResult(latest.current, part.id, e.target.value as 'shown'))}>
            {part.status === 'unchecked' && <option value="unchecked">{MATCH_STATUS_LABELS.unchecked}</option>}
            {(['shown', 'partly', 'missing'] as const).map((s) => <option key={s} value={s}>{MATCH_STATUS_LABELS[s]}</option>)}
          </select>
          <span className={`text-[11px] ${part.checked ? 'text-success' : 'text-fg-muted'}`}>{part.checked ? 'You confirmed this' : 'Not confirmed'}</span>
        </label>
        <div className="min-w-0 text-sm">
          <div className="text-fg break-words">{part.quote}</div>
          {part.seen && <div className="text-xs text-fg-muted mt-0.5">{part.seen}</div>}
          {part.requestId && <div className="text-xs text-success mt-0.5">In Requests</div>}
        </div>
        <div className="flex flex-wrap gap-1 items-center justify-end text-xs">
          {cue ? (
            <button type="button" className="app-button app-quiet" onClick={() => onSeek(cue.startSec)}>Cue {clock(cue.startSec)} – {clock(cue.endSec)}</button>
          ) : timeIsOpen(state, part) ? (
            <button type="button" className="app-button app-quiet text-warn" title="The model suggests this time. Press to look at it." onClick={() => onSeek(part.startSec!)}>Suggested {clock(part.startSec)} – {clock(part.endSec!)}</button>
          ) : null}
          {(timeIsOpen(state, part) || (!part.checked && part.status !== 'unchecked')) && (
            <button type="button" className="app-button app-secondary" onClick={() => commit(part.startSec !== undefined && part.status !== 'missing' ? confirmPartTime(latest.current, part.id) : setPartResult(latest.current, part.id, part.status as 'shown'))}>
              {part.status === 'missing' ? 'Yes, missing' : part.startSec === undefined ? 'Confirm' : cue ? 'Confirm, keep my cue' : 'Confirm time'}
            </button>
          )}
        </div>
      </li>
    );
  };

  return (
    <section className="app-card" data-automation-id="match-report">
      <h2>Does the clip show the script?</h2>
      <p className="text-xs text-fg-muted">A video model watches the clip and compares it with the script. Its times are suggestions. Only the ones you confirm become cues, and cues that already have a time are never changed.</p>
      <div className="flex flex-wrap gap-2 items-end my-2">
        <label className="grid gap-1 text-xs text-fg-muted">Compare with
          <select className="app-input" value={scope} onChange={(e) => setScope(e.target.value)}>
            <option value="script">The whole script</option>
            {selection && <option value="selection">The selected text</option>}
            {shots.map((s) => <option key={shotKey(s)} value={shotKey(s)}>Shot {s.shot}{s.description ? `: ${s.description.slice(0, 40)}` : ''}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs text-fg-muted">Model
          <select className="app-input" value={model} onChange={(e) => setModel(e.target.value)}>
            {MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
        </label>
        <button type="button" className="app-button app-secondary" disabled={busy || !source || !parts.length || parts.length > MAX_MATCH_PARTS || !route.ready} onClick={() => guard(() => check(scope))}>{busy ? 'Watching the clip…' : `Check ${parts.length} part${parts.length === 1 ? '' : 's'}`}</button>
        <PriceLine ask={{ provider: 'gemini', kind: 'analysis', model, units: 1 }} />
      </div>
      {!source && <p className="text-xs text-fg-muted">Load a video under "Reference video" first.</p>}
      {source && !route.ready && <p className="text-xs text-warn">{route.reason}</p>}
      {parts.length > MAX_MATCH_PARTS && <p className="text-xs text-warn">One check takes at most {MAX_MATCH_PARTS} parts. Select the piece of the script this clip shows, or choose its shot.</p>}
      {message && <p role={message.bad ? 'alert' : 'status'} className={`text-xs ${message.bad ? 'text-danger' : 'text-fg'}`}>{message.text}</p>}
      {report && counts && (
        <>
          <p className="text-sm mt-3">
            <strong>{report.videoName}</strong>: {counts.shown} shown, {counts.partly} partly shown, {counts.missing} missing{counts.unchecked ? `, ${counts.unchecked} not checked` : ''}.
          </p>
          {source && videoName !== report.videoName && <p className="text-xs text-warn">This report is about another video than the one loaded now.</p>}
          {scriptChanged && <p className="text-xs text-warn">The script was changed after this check.</p>}
          <ul className="list-none p-0 m-0">{report.parts.map(row)}</ul>
          {report.extra.length > 0 && (
            <div className="mt-2">
              <h3>In the clip, but not in the script</h3>
              <ul className="list-none p-0 m-0 text-xs">{report.extra.map((x, i) => <li key={i}><button type="button" className="app-button app-quiet text-xs" onClick={() => onSeek(x.startSec)}>{clock(x.startSec)}</button> {x.what}</li>)}</ul>
            </div>
          )}
          <div className="flex flex-wrap gap-2 items-end mt-3">
            {openTimes > 0 && <button type="button" className="app-button app-secondary" onClick={() => commit(confirmAllTimes(latest.current))}>Confirm all {openTimes} suggested times</button>}
            {onCreateRequest && shots.length > 0 && (
              <>
                <label className="grid gap-1 text-xs text-fg-muted">Shot to make again
                  <select className="app-input" value={targetShot ? shotKey(targetShot) : ''} onChange={(e) => setRequestShot(e.target.value)}>
                    <option value="">Choose a shot</option>
                    {shots.map((s) => <option key={shotKey(s)} value={shotKey(s)}>Shot {s.shot}</option>)}
                  </select>
                </label>
                <button type="button" className="app-button app-secondary" disabled={!waiting.length || !targetShot} title={waiting.length ? undefined : 'Confirm the missing parts first'} onClick={() => guard(() => send())}>Send {waiting.length} part{waiting.length === 1 ? '' : 's'} to Requests</button>
              </>
            )}
            <button type="button" className="app-button app-quiet" onClick={() => { const { matchReport: _gone, ...rest } = latest.current; commit(rest); setMessage(null); }}>Remove report</button>
          </div>
        </>
      )}
    </section>
  );
};
