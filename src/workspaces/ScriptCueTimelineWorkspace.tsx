import React, { useCallback, useMemo, useRef, useState } from 'react';
import type { ShotPrompt } from '../types.ts';
import { ActionBar } from '../components/calm/CalmParts';
import {
  autoFillCuesFromReviews,
  createCue,
  deleteCue,
  exportCuesJson,
  findActiveCue,
  importCuesJson,
  reorderCues,
  updateCue,
} from '../cueTimeline/cueTimelineService.ts';
import { EMPTY_CUE_TIMELINE_STATE, type CueTimelineState, type ScriptCue } from '../cueTimeline/types.ts';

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
}

const DEFAULT_CUE_WINDOW_SEC = 3;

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

const ScriptCueTimelineWorkspace: React.FC<ScriptCueTimelineWorkspaceProps> = ({ state, onChange, shotPrompts }) => {
  const safeState = state ?? EMPTY_CUE_TIMELINE_STATE;
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [urlDraft, setUrlDraft] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [autoFillMessage, setAutoFillMessage] = useState<string | null>(null);

  const sortedCues = useMemo(() => reorderCues(safeState).cues, [safeState]);
  const activeCue = useMemo(() => findActiveCue(sortedCues, currentTime), [sortedCues, currentTime]);

  const handleFileChosen = useCallback((file: File | null) => {
    if (!file) return;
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
    if (el) setCurrentTime(el.currentTime);
  }, []);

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
  }, [onChange, safeState]);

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

  const hasVideo = Boolean(safeState.videoSource);
  const hasCues = safeState.cues.length > 0;

  return (
    <div className="app-page-scroll">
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
      </ActionBar>

      {importError ? <p role="alert">{importError}</p> : null}
      {autoFillMessage ? <p>{autoFillMessage}</p> : null}

      <section className="app-card">
        <h2>Reference video</h2>
        {!hasVideo ? (
          <p>Load a video to scrub through it and place cues. You can use a file on this computer, or a remote URL.</p>
        ) : null}
        <div>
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
          </>
        ) : null}
      </section>

      <section className="app-card">
        <h2>Cues</h2>
        {!hasCues ? (
          <p>No cues yet. Load a video and use "Add cue at current time", or import a cues file.</p>
        ) : (
          <ul>
            {sortedCues.map((cue) => (
              <li key={cue.id} className={activeCue?.id === cue.id ? 'app-card' : undefined}>
                <input
                  className="app-input"
                  type="text"
                  value={cue.label}
                  onChange={(e) => handleUpdateCue(cue.id, { label: e.target.value })}
                  aria-label="Cue label"
                />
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
                {typeof cue.autoScore === 'number' ? <span>Score: {cue.autoScore.toFixed(1)}</span> : null}
                <button type="button" className="app-button" onClick={() => handleSeek(cue.startSec)}>Seek here</button>
                <button type="button" className="app-button" onClick={() => handleDeleteCue(cue.id)}>Delete</button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};

export default ScriptCueTimelineWorkspace;
