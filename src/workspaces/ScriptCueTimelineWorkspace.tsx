import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { projectSerial } from '../services/lateResults';
import type { ShotPrompt } from '../types.ts';
import { ActionBar } from '../components/calm/CalmParts';
import {
  autoFillCuesFromReviews,
  createCue,
  createCueFromSelection,
  deleteCue,
  exportCuesJson,
  findActiveCue,
  findActiveCuesWithBuffers,
  groupCuesByCategory,
  importCuesJson,
  realignCues,
  reorderCues,
  updateCue,
} from '../cueTimeline/cueTimelineService.ts';
import {
  CUE_CATEGORY_COLORS,
  DEFAULT_TIMING_BUFFERS,
  EMPTY_CUE_TIMELINE_STATE,
  type CueTimelineState,
  type CueTimingBuffers,
  type ScriptCue,
  type ScriptCueCategory,
} from '../cueTimeline/types.ts';
import { generateCuesFromScript } from '../cueTimeline/aiCueGenerator.ts';
import { MatchReportPanel, type NewRequest } from '../cueTimeline/MatchReportPanel';
import { askStructuredJson } from '../services/geminiService';
import { getPipelineTextAvailability } from '../services/pipelineTextService.ts';

/**
 * Script Cue Timeline: loads a reference video (a file or a URL) and lets the user mark
 * time-coded cues against it (scene/shot labels, notes, an optional auto-filled review score)
 * to check whether filmed footage matches the script. Entirely new, self-contained page; it does
 * not touch Scene Map, Previs, the Library or Director/Review.
 */

interface ScriptCueTimelineWorkspaceProps {
  state: CueTimelineState;
  onChange: (next: CueTimelineState) => void;
  shotPrompts: ShotPrompt[];
  /** The project's screenplay/script text, plain text. May be empty or missing for a project with no script yet. */
  scriptText?: string;
  /** Adds a change request on the Requests page and gives back its id. */
  onCreateRequest?: (input: NewRequest, shot: ShotPrompt) => string;
}

const DEFAULT_CUE_WINDOW_SEC = 3;
const CARD_CLUSTER_GAP_SEC = 2.5;
const CATEGORY_ORDER: ScriptCueCategory[] = ['dialogue', 'action', 'camera', 'shot', 'audio', 'vfx', 'transition', 'environment'];
const CATEGORY_LABELS: Record<ScriptCueCategory, string> = {
  dialogue: 'Dialogue', action: 'Action', camera: 'Camera', shot: 'Shot',
  audio: 'Audio', vfx: 'VFX', transition: 'Transition', environment: 'Environment',
};

type ViewMode = 'list' | 'timeline' | 'cards' | 'compact';

const formatSeconds = (value: number): string => {
  if (!Number.isFinite(value) || value < 0) return '0:00.0';
  const minutes = Math.floor(value / 60);
  const seconds = (value % 60).toFixed(1).padStart(4, '0');
  return `${minutes}:${seconds}`;
};

const parseTimeInput = (text: string, fallback: number): number => {
  const parsed = Number(text);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
};

/** Character offset of a Range boundary into a single plain-text container, by summing text-node lengths before it. */
const textOffsetWithin = (root: Node, node: Node, offsetInNode: number): number => {
  let total = 0;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let current = walker.nextNode();
  while (current) {
    if (current === node) return total + offsetInNode;
    total += current.textContent?.length ?? 0;
    current = walker.nextNode();
  }
  return total;
};

const CategorySwatch: React.FC<{ category?: ScriptCueCategory }> = ({ category }) => (
  <span
    aria-hidden="true"
    title={category ? CATEGORY_LABELS[category] : 'Uncategorized'}
    style={{
      display: 'inline-block',
      width: '0.7rem',
      height: '0.7rem',
      borderRadius: '50%',
      marginRight: '0.4rem',
      background: category ? CUE_CATEGORY_COLORS[category] : 'var(--apple-hairline, #999)',
      flex: '0 0 auto',
    }}
  />
);

const CategorySelect: React.FC<{ value?: ScriptCueCategory; onChange: (value: ScriptCueCategory | undefined) => void }> = ({ value, onChange }) => (
  <select
    className="app-input"
    aria-label="Cue category"
    value={value ?? ''}
    onChange={(e) => onChange(e.target.value ? (e.target.value as ScriptCueCategory) : undefined)}
  >
    <option value="">Uncategorized</option>
    {CATEGORY_ORDER.map((cat) => (
      <option key={cat} value={cat}>{CATEGORY_LABELS[cat]}</option>
    ))}
  </select>
);

const ScriptCueTimelineWorkspace: React.FC<ScriptCueTimelineWorkspaceProps> = ({ state, onChange, shotPrompts, scriptText, onCreateRequest }) => {
  const safeState = state ?? EMPTY_CUE_TIMELINE_STATE;
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const scriptPanelRef = useRef<HTMLPreElement | null>(null);
  const activeCueNodeRef = useRef<HTMLElement | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [urlDraft, setUrlDraft] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [autoFillMessage, setAutoFillMessage] = useState<string | null>(null);
  const [view, setView] = useState<ViewMode>('list');
  const [selectedCueId, setSelectedCueId] = useState<string | null>(null);
  const [loopActive, setLoopActive] = useState(false);
  const [followPlayback, setFollowPlayback] = useState(false);
  const [resyncMessage, setResyncMessage] = useState<string | null>(null);
  const [scriptSelection, setScriptSelection] = useState<{ text: string; startIndex: number; endIndex: number } | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiMessage, setAiMessage] = useState<string | null>(null);
  const lastSyncedScriptRef = useRef<string | null>(null);

  const hasScript = Boolean(scriptText && scriptText.trim());

  // Track the script text we last resynced against; starts as the first non-empty script we ever see.
  useEffect(() => {
    if (hasScript && lastSyncedScriptRef.current === null) {
      lastSyncedScriptRef.current = scriptText as string;
    }
  }, [hasScript, scriptText]);

  const sortedCues = useMemo(() => reorderCues(safeState).cues, [safeState]);
  const activeCue = useMemo(() => findActiveCue(sortedCues, currentTime), [sortedCues, currentTime]);
  const timingBuffers: CueTimingBuffers = safeState.timingBuffers ?? DEFAULT_TIMING_BUFFERS;
  const activeCuesWithBuffers = useMemo(
    () => findActiveCuesWithBuffers(sortedCues, currentTime, timingBuffers),
    [sortedCues, currentTime, timingBuffers],
  );
  const selectedCue = useMemo(
    () => sortedCues.find((cue) => cue.id === selectedCueId) ?? activeCue ?? null,
    [sortedCues, selectedCueId, activeCue],
  );
  const grouped = useMemo(() => groupCuesByCategory(sortedCues), [sortedCues]);
  const duration = videoRef.current?.duration || Math.max(...sortedCues.map((c) => c.endSec), currentTime, 1);

  const textAvailability = getPipelineTextAvailability();

  const handleFileChosen = useCallback((file: File | null) => {
    if (!file) return;
    if (safeState.videoSource?.kind === 'file' && safeState.videoSource.url.startsWith('blob:')) {
      URL.revokeObjectURL(safeState.videoSource.url);
    }
    const url = URL.createObjectURL(file);
    onChange({ ...safeState, videoSource: { kind: 'file', url, fileName: file.name } });
  }, [onChange, safeState]);

  const handleLoadUrl = useCallback(() => {
    const trimmed = urlDraft.trim();
    if (!trimmed) return;
    onChange({ ...safeState, videoSource: { kind: 'url', url: trimmed } });
  }, [onChange, safeState, urlDraft]);

  const handleTimeUpdate = useCallback(() => {
    const el = videoRef.current;
    if (!el) return;
    setCurrentTime(el.currentTime);
    if (loopActive && selectedCue && selectedCue.endSec > selectedCue.startSec && el.currentTime >= selectedCue.endSec) {
      el.currentTime = selectedCue.startSec;
    }
  }, [loopActive, selectedCue]);

  const handleSeek = useCallback((value: number) => {
    const el = videoRef.current;
    if (el) el.currentTime = value;
    setCurrentTime(value);
  }, []);

  const handleAddCueAtCurrentTime = useCallback(() => {
    const start = currentTime;
    const end = start + DEFAULT_CUE_WINDOW_SEC;
    onChange(createCue(safeState, { label: 'New cue', startSec: start, endSec: end }));
  }, [currentTime, onChange, safeState]);

  const handleUpdateCue = useCallback((id: string, patch: Partial<ScriptCue>) => {
    onChange(updateCue(safeState, id, patch));
  }, [onChange, safeState]);

  const handleDeleteCue = useCallback((id: string) => {
    onChange(deleteCue(safeState, id));
    if (selectedCueId === id) setSelectedCueId(null);
  }, [onChange, safeState, selectedCueId]);

  const handleExport = useCallback(() => {
    const json = exportCuesJson(safeState);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'script-cue-timeline.json';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, [safeState]);

  const handleImportFile = useCallback(async (file: File | null) => {
    if (!file) return;
    setImportError(null);
    try {
      const text = await file.text();
      const imported = importCuesJson(text);
      if (imported.length === 0) {
        setImportError('No valid cues found in that file.');
        return;
      }
      onChange({ ...safeState, cues: [...safeState.cues, ...imported] });
    } catch {
      setImportError('Could not read that file.');
    }
  }, [onChange, safeState]);

  const handleAutoFill = useCallback(() => {
    const seeded = autoFillCuesFromReviews(shotPrompts);
    if (seeded.length === 0) {
      setAutoFillMessage('No shots with take reviews were found.');
      return;
    }
    // Never overwrite a cue the user already placed real times on: only add a seeded cue
    // for a shot that has no existing cue with a real (non-zero) window yet.
    const shotIdsWithRealTiming = new Set(
      safeState.cues.filter((cue) => cue.shotId && (cue.startSec > 0 || cue.endSec > 0)).map((cue) => cue.shotId),
    );
    const additions = seeded.filter((cue) => !cue.shotId || !shotIdsWithRealTiming.has(cue.shotId));
    if (additions.length === 0) {
      setAutoFillMessage('Every reviewed shot already has a cue with times set.');
      return;
    }
    onChange({ ...safeState, cues: [...safeState.cues, ...additions] });
    setAutoFillMessage(`Added ${additions.length} cue${additions.length === 1 ? '' : 's'} from reviewed shots.`);
  }, [onChange, safeState, shotPrompts]);

  // --- Script panel: highlight-to-create-cue -------------------------------------------------

  const handleScriptMouseUp = useCallback(() => {
    const panel = scriptPanelRef.current;
    const selection = typeof window !== 'undefined' ? window.getSelection() : null;
    if (!panel || !selection || selection.isCollapsed || selection.rangeCount === 0) {
      setScriptSelection(null);
      return;
    }
    const range = selection.getRangeAt(0);
    if (!panel.contains(range.startContainer) || !panel.contains(range.endContainer)) {
      setScriptSelection(null);
      return;
    }
    const text = selection.toString();
    if (!text.trim()) {
      setScriptSelection(null);
      return;
    }
    const startIndex = textOffsetWithin(panel, range.startContainer, range.startOffset);
    const endIndex = textOffsetWithin(panel, range.endContainer, range.endOffset);
    setScriptSelection({ text, startIndex: Math.min(startIndex, endIndex), endIndex: Math.max(startIndex, endIndex) });
  }, []);

  const handleAddCueFromSelection = useCallback(() => {
    if (!scriptSelection) return;
    onChange(createCueFromSelection(safeState, scriptSelection, currentTime, DEFAULT_CUE_WINDOW_SEC));
    setScriptSelection(null);
    if (typeof window !== 'undefined') window.getSelection()?.removeAllRanges();
  }, [scriptSelection, safeState, currentTime, onChange]);

  // --- Resync ---------------------------------------------------------------------------------

  const handleResync = useCallback(() => {
    if (!hasScript) return;
    const oldText = lastSyncedScriptRef.current ?? '';
    const newText = scriptText as string;
    const realigned = realignCues(safeState.cues, oldText, newText);
    onChange({ ...safeState, cues: realigned });
    lastSyncedScriptRef.current = newText;
    setResyncMessage(`Resynced ${realigned.length} cue${realigned.length === 1 ? '' : 's'}.`);
  }, [hasScript, scriptText, safeState, onChange]);

  // --- Timing buffers ---------------------------------------------------------------------------

  const handleBufferChange = useCallback((patch: Partial<CueTimingBuffers>) => {
    onChange({ ...safeState, timingBuffers: { ...timingBuffers, ...patch } });
  }, [onChange, safeState, timingBuffers]);

  // --- Nudge + loop -----------------------------------------------------------------------------

  const handleNudge = useCallback((field: 'startSec' | 'endSec', deltaSec: number) => {
    if (!selectedCue) return;
    const nextValue = Math.max(0, selectedCue[field] + deltaSec);
    handleUpdateCue(selectedCue.id, { [field]: nextValue } as Partial<ScriptCue>);
  }, [selectedCue, handleUpdateCue]);

  const handlePlayCue = useCallback(() => {
    if (!selectedCue) return;
    const el = videoRef.current;
    if (!el) return;
    el.currentTime = selectedCue.startSec;
    setCurrentTime(selectedCue.startSec);
    void el.play();
  }, [selectedCue]);

  // --- Auto-scroll-follow -----------------------------------------------------------------------

  const followKey = activeCuesWithBuffers[0]?.id ?? activeCue?.id ?? null;
  useEffect(() => {
    if (!followPlayback) return;
    const node = activeCueNodeRef.current;
    if (node) node.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [followPlayback, followKey, view]);

  // --- AI cue generation ------------------------------------------------------------------------

  const latestRef = useRef(safeState); latestRef.current = safeState;
  const handleGenerateWithAi = useCallback(async () => {
    if (!hasScript || aiBusy) return;
    setAiBusy(true);
    setAiMessage(null);
    const startedIn = projectSerial();
    try {
      const result = await generateCuesFromScript(scriptText as string, safeState.cues, askStructuredJson);
      if (result.ok === false) {
        setAiMessage(result.error);
        return;
      }
      if (projectSerial() !== startedIn) return;
      // Onto the cues as they are now, not as they were at the click (audit F-0325).
      onChange({ ...latestRef.current, cues: [...latestRef.current.cues, ...result.cues] });
      setAiMessage(`Added ${result.cues.length} cue${result.cues.length === 1 ? '' : 's'} from the AI. Set their real times below.`);
    } finally {
      setAiBusy(false);
    }
  }, [hasScript, aiBusy, scriptText, safeState, onChange]);

  const hasVideo = Boolean(safeState.videoSource);
  const hasCues = safeState.cues.length > 0;

  const cueRef = useCallback((cue: ScriptCue) => (node: HTMLElement | null) => {
    if (node && (activeCue?.id === cue.id || activeCuesWithBuffers.some((c) => c.id === cue.id))) {
      activeCueNodeRef.current = node;
    }
  }, [activeCue, activeCuesWithBuffers]);

  const renderCueEditorRow = (cue: ScriptCue) => (
    <li
      key={cue.id}
      ref={cueRef(cue)}
      className={activeCue?.id === cue.id ? 'app-card' : undefined}
      style={{ borderLeft: `3px solid ${cue.category ? CUE_CATEGORY_COLORS[cue.category] : 'transparent'}`, paddingLeft: '0.4rem' }}
      onClick={() => setSelectedCueId(cue.id)}
    >
      <CategorySwatch category={cue.category} />
      <input
        className="app-input"
        type="text"
        value={cue.label}
        onChange={(e) => handleUpdateCue(cue.id, { label: e.target.value })}
        aria-label="Cue label"
      />
      <CategorySelect value={cue.category} onChange={(category) => handleUpdateCue(cue.id, { category })} />
      <label>
        Start
        <input
          className="app-input"
          type="number"
          step={0.1}
          min={0}
          value={cue.startSec}
          onChange={(e) => handleUpdateCue(cue.id, { startSec: parseTimeInput(e.target.value, cue.startSec) })}
        />
      </label>
      <label>
        End
        <input
          className="app-input"
          type="number"
          step={0.1}
          min={0}
          value={cue.endSec}
          onChange={(e) => handleUpdateCue(cue.id, { endSec: parseTimeInput(e.target.value, cue.endSec) })}
        />
      </label>
      <input
        className="app-input"
        type="text"
        placeholder="Note"
        value={cue.note ?? ''}
        onChange={(e) => handleUpdateCue(cue.id, { note: e.target.value })}
        aria-label="Cue note"
      />
      {cue.quote ? <span title={cue.quote} style={{ fontStyle: 'italic', opacity: 0.8 }}>&ldquo;{cue.quote.slice(0, 40)}{cue.quote.length > 40 ? '…' : ''}&rdquo;</span> : null}
      {typeof cue.autoScore === 'number' ? <span>Score: {cue.autoScore.toFixed(1)}</span> : null}
      <button type="button" className="app-button" onClick={() => handleSeek(cue.startSec)}>Seek here</button>
      <button type="button" className="app-button" onClick={() => handleDeleteCue(cue.id)}>Delete</button>
    </li>
  );

  const renderListView = () => (
    !hasCues ? (
      <p>No cues yet. Load a video and use "Add cue at current time", or import a cues file.</p>
    ) : (
      <ul>{sortedCues.map(renderCueEditorRow)}</ul>
    )
  );

  const renderCompactView = () => (
    !hasCues ? <p>No cues yet.</p> : (
      <table className="app-table" style={{ width: '100%' }}>
        <thead>
          <tr><th>Category</th><th>Label</th><th>Start</th><th>End</th></tr>
        </thead>
        <tbody>
          {sortedCues.map((cue) => (
            <tr
              key={cue.id}
              ref={cueRef(cue) as any}
              onClick={() => { setSelectedCueId(cue.id); handleSeek(cue.startSec); }}
              style={{ cursor: 'pointer', background: activeCue?.id === cue.id ? 'var(--app-highlight, rgba(0,0,0,0.05))' : undefined }}
            >
              <td><CategorySwatch category={cue.category} />{cue.category ? CATEGORY_LABELS[cue.category] : 'Uncategorized'}</td>
              <td>{cue.label}</td>
              <td>{formatSeconds(cue.startSec)}</td>
              <td>{formatSeconds(cue.endSec)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    )
  );

  const renderCardsView = () => {
    if (!hasCues) return <p>No cues yet.</p>;
    const clusters: ScriptCue[][] = [];
    for (const cue of sortedCues) {
      const lastCluster = clusters[clusters.length - 1];
      const lastCue = lastCluster?.[lastCluster.length - 1];
      if (lastCue && cue.startSec - lastCue.endSec <= CARD_CLUSTER_GAP_SEC) {
        lastCluster.push(cue);
      } else {
        clusters.push([cue]);
      }
    }
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
        {clusters.map((cluster, index) => (
          <div key={cluster[0].id} className="app-card" style={{ padding: '0.5rem' }}>
            <div style={{ fontSize: 'var(--fs-2xs)', opacity: 0.7 }}>
              Group {index + 1} — {formatSeconds(cluster[0].startSec)} to {formatSeconds(cluster[cluster.length - 1].endSec)}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginTop: '0.3rem' }}>
              {cluster.map((cue) => (
                <button
                  key={cue.id}
                  type="button"
                  ref={cueRef(cue) as any}
                  className="app-button"
                  onClick={() => { setSelectedCueId(cue.id); handleSeek(cue.startSec); }}
                  style={{ borderLeft: `3px solid ${cue.category ? CUE_CATEGORY_COLORS[cue.category] : 'transparent'}` }}
                >
                  <CategorySwatch category={cue.category} />{cue.label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  };

  const renderTimelineView = () => {
    if (!hasCues) return <p>No cues yet.</p>;
    const lanes: Array<[ScriptCueCategory | 'uncategorized', ScriptCue[]]> = [
      ...CATEGORY_ORDER.filter((cat) => grouped[cat]?.length).map((cat) => [cat, grouped[cat] as ScriptCue[]] as [ScriptCueCategory, ScriptCue[]]),
      ...(grouped.uncategorized?.length ? [['uncategorized', grouped.uncategorized] as ['uncategorized', ScriptCue[]]] : []),
    ];
    const playheadPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
    return (
      <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
        <div
          style={{ position: 'absolute', top: 0, bottom: 0, left: `${playheadPct}%`, width: '2px', background: 'var(--app-accent, red)', zIndex: 2, pointerEvents: 'none' }}
        />
        {lanes.map(([key, cues]) => (
          <div key={key} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <div style={{ width: '7rem', flex: '0 0 auto', fontSize: 'var(--fs-2xs)' }}>
              {key === 'uncategorized' ? 'Uncategorized' : CATEGORY_LABELS[key as ScriptCueCategory]}
            </div>
            <div style={{ position: 'relative', flex: '1 1 auto', height: '1.6rem', background: 'var(--app-card, rgba(0,0,0,0.04))', borderRadius: 'var(--radius-sm, 4px)' }}>
              {cues.map((cue) => {
                const leftPct = duration > 0 ? Math.max(0, (cue.startSec / duration) * 100) : 0;
                const widthPct = duration > 0 ? Math.max(0.5, ((cue.endSec - cue.startSec) / duration) * 100) : 1;
                return (
                  <button
                    key={cue.id}
                    type="button"
                    ref={cueRef(cue) as any}
                    title={`${cue.label} (${formatSeconds(cue.startSec)}–${formatSeconds(cue.endSec)})`}
                    onClick={() => { setSelectedCueId(cue.id); handleSeek(cue.startSec); }}
                    style={{
                      position: 'absolute',
                      left: `${leftPct}%`,
                      width: `${widthPct}%`,
                      top: '0.15rem',
                      bottom: '0.15rem',
                      background: key === 'uncategorized' ? 'var(--apple-hairline, #999)' : CUE_CATEGORY_COLORS[key as ScriptCueCategory],
                      border: activeCue?.id === cue.id ? '2px solid var(--app-text)' : 'none',
                      borderRadius: '3px',
                      cursor: 'pointer',
                      padding: 0,
                    }}
                  />
                );
              })}
            </div>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="app-page-scroll">
      <div className="app-page cue-page">
      <ActionBar title="Script Cue Timeline" hint="Sync the script against a reference video and mark time-coded cues to check footage against it.">
        <button type="button" className="app-button" onClick={handleAutoFill}>Auto-fill from Review all takes</button>
        <button type="button" className="app-button" onClick={handleExport} disabled={!hasCues}>Export cues</button>
        <label className="app-button app-input-file">
          Import cues
          <input
            type="file"
            accept="application/json"
            onChange={(e) => { void handleImportFile(e.target.files?.[0] ?? null); e.target.value = ''; }}
            style={{ display: 'none' }}
          />
        </label>
        <button type="button" className="app-button" onClick={handleResync} disabled={!hasScript}>Resync cues</button>
      </ActionBar>

      {importError ? <p role="alert">{importError}</p> : null}
      {autoFillMessage ? <p>{autoFillMessage}</p> : null}
      {resyncMessage ? <p>{resyncMessage}</p> : null}

      <section className="app-card">
        <h2>Script</h2>
        {!hasScript ? (
          <p>This project has no script text yet.</p>
        ) : (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.4rem', flexWrap: 'wrap' }}>
              <span>{scriptSelection ? `${scriptSelection.text.length} characters selected` : 'Select text in the script to create a cue from it.'}</span>
              <button type="button" className="app-button" disabled={!scriptSelection} onClick={handleAddCueFromSelection}>
                Add cue here
              </button>
              <button
                type="button"
                className="app-button"
                disabled={aiBusy || !textAvailability.available}
                title={textAvailability.available ? 'Ask the configured text model to propose cues from this script' : textAvailability.reason}
                onClick={() => { void handleGenerateWithAi(); }}
              >
                {aiBusy ? 'Generating…' : 'Generate cues with AI'}
              </button>
            </div>
            {!textAvailability.available ? <p className="sg-hint">{textAvailability.reason}</p> : null}
            {aiMessage ? <p>{aiMessage}</p> : null}
            <pre
              ref={scriptPanelRef}
              onMouseUp={handleScriptMouseUp}
              style={{
                maxHeight: '320px',
                overflow: 'auto',
                fontFamily: 'var(--font-mono, monospace)',
                fontSize: '0.85rem',
                padding: '0.6rem',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--apple-hairline)',
                background: 'var(--app-card, transparent)',
                color: 'var(--app-text)',
                whiteSpace: 'pre-wrap',
                margin: 0,
              }}
            >
              {scriptText}
            </pre>
          </>
        )}
      </section>

      <section className="app-card">
        <h2>Reference video</h2>
        {!hasVideo ? (
          <p>Load a video to scrub through it and place cues. You can use a file on this computer, or a remote URL.</p>
        ) : null}
        <div className="cue-row">
          <label className="app-button app-input-file">
            Choose video file
            <input
              type="file"
              accept="video/*"
              onChange={(e) => handleFileChosen(e.target.files?.[0] ?? null)}
              style={{ display: 'none' }}
            />
          </label>
          <input
            className="app-input"
            type="text"
            placeholder="https://example.com/reference.mp4"
            value={urlDraft}
            onChange={(e) => setUrlDraft(e.target.value)}
          />
          <button type="button" className="app-button" onClick={handleLoadUrl}>Load URL</button>
        </div>

        {hasVideo ? (
          <>
            <video
              ref={videoRef}
              src={safeState.videoSource!.url}
              controls
              onTimeUpdate={handleTimeUpdate}
              onLoadedMetadata={handleTimeUpdate}
              style={{ width: '100%', maxHeight: '420px' }}
            />
            <div>
              <input
                type="range"
                min={0}
                max={Math.max(videoRef.current?.duration || 0, currentTime, 1)}
                step={0.1}
                value={currentTime}
                onChange={(e) => handleSeek(Number(e.target.value))}
                style={{ width: '100%' }}
              />
              <div>
                Now playing: {formatSeconds(currentTime)}
                {' — '}
                {activeCue ? `Cue: ${activeCue.label}` : 'No cue at this time'}
              </div>
            </div>
            <button type="button" className="app-button app-primary" onClick={handleAddCueAtCurrentTime}>
              Add cue at current time
            </button>
            <label style={{ marginLeft: '0.6rem' }}>
              <input type="checkbox" checked={followPlayback} onChange={(e) => setFollowPlayback(e.target.checked)} />
              {' '}Follow playback
            </label>
          </>
        ) : null}
      </section>

      <MatchReportPanel
        state={safeState}
        onChange={onChange}
        scriptText={scriptText ?? ''}
        selection={scriptSelection}
        shots={shotPrompts}
        getDuration={() => videoRef.current?.duration || 0}
        onSeek={handleSeek}
        onCreateRequest={onCreateRequest}
      />

      {selectedCue ? (
        <section className="app-card">
          <h2>Selected cue: {selectedCue.label}</h2>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center' }}>
            <div>
              <strong>Start</strong> {formatSeconds(selectedCue.startSec)}
              {[-0.5, -0.1, 0.1, 0.5].map((delta) => (
                <button key={`start-${delta}`} type="button" className="app-button" onClick={() => handleNudge('startSec', delta)}>
                  {delta > 0 ? '+' : ''}{delta}s
                </button>
              ))}
            </div>
            <div>
              <strong>End</strong> {formatSeconds(selectedCue.endSec)}
              {[-0.5, -0.1, 0.1, 0.5].map((delta) => (
                <button key={`end-${delta}`} type="button" className="app-button" onClick={() => handleNudge('endSec', delta)}>
                  {delta > 0 ? '+' : ''}{delta}s
                </button>
              ))}
            </div>
            <button type="button" className="app-button app-primary" onClick={handlePlayCue}>Play cue</button>
            <label>
              <input type="checkbox" checked={loopActive} onChange={(e) => setLoopActive(e.target.checked)} />
              {' '}Loop
            </label>
          </div>
        </section>
      ) : null}

      <section className="app-card">
        <h3>Timing buffers</h3>
        <label>
          Before (seconds)
          <input
            className="app-input"
            type="number"
            step={0.1}
            min={0}
            value={timingBuffers.globalBeforeSec}
            onChange={(e) => handleBufferChange({ globalBeforeSec: parseTimeInput(e.target.value, timingBuffers.globalBeforeSec) })}
          />
        </label>
        <label>
          After (seconds)
          <input
            className="app-input"
            type="number"
            step={0.1}
            min={0}
            value={timingBuffers.globalAfterSec}
            onChange={(e) => handleBufferChange({ globalAfterSec: parseTimeInput(e.target.value, timingBuffers.globalAfterSec) })}
          />
        </label>
      </section>

      <section className="app-card">
        <h2>Cues</h2>
        <div role="group" aria-label="View" className="cue-row">
          {(['list', 'timeline', 'cards', 'compact'] as ViewMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              className={view === mode ? 'app-button app-primary' : 'app-button'}
              onClick={() => setView(mode)}
            >
              {mode.charAt(0).toUpperCase() + mode.slice(1)}
            </button>
          ))}
        </div>
        {view === 'list' ? renderListView() : null}
        {view === 'timeline' ? renderTimelineView() : null}
        {view === 'cards' ? renderCardsView() : null}
        {view === 'compact' ? renderCompactView() : null}
      </section>
      </div>
    </div>
  );
};

export default ScriptCueTimelineWorkspace;
