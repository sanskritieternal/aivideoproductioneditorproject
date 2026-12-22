import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActionBar } from '../components/calm/CalmParts';
import type { ChoreographyState } from '../choreography/types.ts';
import { importFromShotPrompts, parseScore, serializeScore } from '../choreography/scoreParser.ts';
import { ChoreographyStage, getScoreDurationSec } from '../choreography/choreographyStage.ts';
import { exportChoreographyVideo } from '../choreography/videoExporter.ts';
import type { ExportChoreographyVideoResult } from '../choreography/videoExporter.ts';
import { deleteScore, getScoreText, listScores, saveScore } from '../choreography/scoreLibrary.ts';
import { triggerDownload } from '../utils/helpers.ts';
import type { ShotPrompt } from '../types.ts';

type PovMode = 'scripted' | 'free' | 'stageCam';
type AnglePreset = 'top' | 'iso' | 'front' | 'side';
type LabelMode = 'all' | 'cast' | 'camera' | 'off';
type CameraTrack = 'stage' | 'observer';

type RecordState =
  | { status: 'idle' }
  | { status: 'recording'; done: number; total: number }
  | { status: 'done'; bytes: number }
  | { status: 'error'; message: string };

interface ChoreographySketchbookWorkspaceProps {
  state: ChoreographyState;
  onChange: (next: ChoreographyState) => void;
  shotPrompts: ShotPrompt[];
}

/**
 * Choreography Sketchbook — a text-first "choreography as code" editor: type a short score
 * describing entities and camera shots, see it played on a simple 3D stage, and optionally sync
 * it to a reference video. Fully controlled: every edit to the score text goes through onChange,
 * nothing is kept only in local state, matching how Previs/Scene Map are controlled (the parent
 * owns persistence).
 *
 * Self-contained by design: no imports from Scene Map or 3D Previs, only the plain `three`
 * package via ChoreographyStage, so future upstream merges to those pages cannot conflict here.
 */
const ChoreographySketchbookWorkspace: React.FC<ChoreographySketchbookWorkspaceProps> = ({
  state,
  onChange,
  shotPrompts,
}) => {
  const scoreText = state?.scoreText ?? '';
  const parsed = useMemo(() => parseScore(scoreText), [scoreText]);
  const { score, errors } = parsed;

  const [timeSec, setTimeSec] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [pendingImport, setPendingImport] = useState<string | null>(null);
  const [referenceVideoUrl, setReferenceVideoUrl] = useState<string | null>(null);

  const [povMode, setPovMode] = useState<PovMode>('scripted');
  const [labelMode, setLabelMode] = useState<LabelMode>('all');
  const [cameraTrack, setCameraTrack] = useState<CameraTrack>('stage');
  const [telemetryText, setTelemetryText] = useState('');
  const [telemetryCopied, setTelemetryCopied] = useState(false);

  const [libraryName, setLibraryName] = useState('');
  const [pendingLoadId, setPendingLoadId] = useState<string | null>(null);
  const [recordState, setRecordState] = useState<RecordState>({ status: 'idle' });
  const recordCancelRef = useRef(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<ChoreographyStage | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const playRafRef = useRef<number | null>(null);
  const lastTickRef = useRef<number | null>(null);

  const durationSec = useMemo(() => Math.max(0.01, getScoreDurationSec(score)), [score]);

  // Hidden when no shot in the score has a second ("observer") camera — the common
  // single-camera case then looks exactly as it did before this track existed.
  const hasObserverCamera = useMemo(
    () => score.shots.some((shot) => Boolean((shot as { observerCamera?: unknown }).observerCamera)),
    [score],
  );

  const savedScores = useMemo(() => listScores(state), [state]);

  useEffect(() => {
    if (!canvasRef.current) return undefined;
    const stage = new ChoreographyStage(canvasRef.current);
    stageRef.current = stage;
    return () => {
      stage.dispose();
      stageRef.current = null;
    };
  }, []);

  useEffect(() => {
    stageRef.current?.setScore(score);
  }, [score]);

  useEffect(() => {
    stageRef.current?.setTime(timeSec);
    if (videoRef.current && Math.abs(videoRef.current.currentTime - timeSec) > 0.1) {
      videoRef.current.currentTime = timeSec;
    }
    setTelemetryText(stageRef.current?.getTelemetryText(timeSec, cameraTrack) ?? '');
  }, [timeSec, cameraTrack, score]);

  useEffect(() => {
    stageRef.current?.setPOV(povMode);
  }, [povMode]);

  useEffect(() => {
    stageRef.current?.setLabelMode(labelMode);
  }, [labelMode]);

  useEffect(() => {
    stageRef.current?.setActiveCameraTrack(cameraTrack);
  }, [cameraTrack]);

  useEffect(() => {
    // Keep the playhead inside the score's own length when the score text changes underneath it.
    setTimeSec((prev) => Math.min(prev, durationSec));
  }, [durationSec]);

  useEffect(() => {
    if (!isPlaying) {
      if (playRafRef.current !== null) cancelAnimationFrame(playRafRef.current);
      playRafRef.current = null;
      lastTickRef.current = null;
      return undefined;
    }
    const tick = (now: number) => {
      if (lastTickRef.current === null) lastTickRef.current = now;
      const deltaSec = (now - lastTickRef.current) / 1000;
      lastTickRef.current = now;
      setTimeSec((prev) => {
        const next = prev + deltaSec;
        if (next >= durationSec) {
          setIsPlaying(false);
          return durationSec;
        }
        return next;
      });
      playRafRef.current = requestAnimationFrame(tick);
    };
    playRafRef.current = requestAnimationFrame(tick);
    return () => {
      if (playRafRef.current !== null) cancelAnimationFrame(playRafRef.current);
      playRafRef.current = null;
      lastTickRef.current = null;
    };
  }, [isPlaying, durationSec]);

  const handleScoreTextChange = (value: string) => {
    onChange({ scoreText: value });
  };

  const handleImportClick = () => {
    const imported = importFromShotPrompts(shotPrompts || []);
    const text = serializeScore(imported);
    if (!scoreText.trim()) {
      onChange({ scoreText: text });
      return;
    }
    setPendingImport(text);
  };

  const confirmImport = () => {
    if (pendingImport !== null) {
      onChange({ scoreText: pendingImport });
    }
    setPendingImport(null);
  };

  const cancelImport = () => setPendingImport(null);

  const handleReferenceVideoFile = (file: File | null) => {
    if (referenceVideoUrl) URL.revokeObjectURL(referenceVideoUrl);
    if (!file) {
      setReferenceVideoUrl(null);
      return;
    }
    setReferenceVideoUrl(URL.createObjectURL(file));
  };

  useEffect(() => () => {
    if (referenceVideoUrl) URL.revokeObjectURL(referenceVideoUrl);
  }, [referenceVideoUrl]);

  const handleSnapAngle = (preset: AnglePreset) => {
    stageRef.current?.snapAngle(preset);
  };

  const handleCopyTelemetry = () => {
    if (!telemetryText) return;
    void navigator.clipboard?.writeText(telemetryText);
    setTelemetryCopied(true);
    window.setTimeout(() => setTelemetryCopied(false), 1500);
  };

  const handleSnapshotPng = () => {
    const dataUrl = stageRef.current?.exportFrameDataURL();
    if (!dataUrl) return;
    triggerDownload(dataUrl, 'choreography-frame.png');
  };

  const handleRecordVideo = async () => {
    const stage = stageRef.current;
    if (!stage) return;
    setIsPlaying(false);
    recordCancelRef.current = false;
    setRecordState({ status: 'recording', done: 0, total: 1 });
    const result: ExportChoreographyVideoResult = await exportChoreographyVideo({
      score,
      stage,
      onProgress: (done, total) => {
        if (recordCancelRef.current) return;
        setRecordState({ status: 'recording', done, total });
      },
    });
    // Put the live stage back where the time slider says it should be, after stepping it
    // through every export frame.
    stage.setTime(timeSec);
    // Plain `if (result.ok)` does not narrow this union under this project's tsconfig (no
    // strictNullChecks); checking which field is present does.
    if ('error' in result) {
      setRecordState({ status: 'error', message: result.error });
    } else {
      setRecordState({ status: 'done', bytes: result.bytes });
    }
  };

  const handleCancelRecording = () => {
    recordCancelRef.current = true;
    setRecordState({ status: 'idle' });
  };

  const handleSaveToLibrary = () => {
    if (!libraryName.trim()) return;
    onChange(saveScore(state, libraryName.trim(), scoreText));
    setLibraryName('');
  };

  const handleLoadFromLibraryClick = (id: string) => {
    if (!scoreText.trim()) {
      const text = getScoreText(state, id);
      if (text !== null) onChange({ ...state, scoreText: text });
      return;
    }
    setPendingLoadId(id);
  };

  const confirmLoadFromLibrary = () => {
    if (pendingLoadId !== null) {
      const text = getScoreText(state, pendingLoadId);
      if (text !== null) onChange({ ...state, scoreText: text });
    }
    setPendingLoadId(null);
  };

  const cancelLoadFromLibrary = () => setPendingLoadId(null);

  const handleDeleteFromLibrary = (id: string) => {
    onChange(deleteScore(state, id));
  };

  const formatSavedAt = (iso: string): string => {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return iso;
    return date.toLocaleString();
  };

  return (
    <div className="app-page-scroll" style={{ padding: '1rem' }}>
      <ActionBar
        title="Choreography Sketchbook"
        hint="Write a short camera score, see it played on a simple 3D stage."
      >
        <button type="button" className="app-button" onClick={handleImportClick}>
          Import from Storyboard
        </button>
      </ActionBar>

      {pendingImport !== null ? (
        <div className="ck-group" style={{ margin: '0.75rem 0', padding: '0.75rem', border: '1px solid var(--apple-hairline)', borderRadius: 'var(--radius-md)' }}>
          <p style={{ margin: '0 0 0.5rem 0' }}>
            Replace your current score with one built from the Storyboard&apos;s shots? Your typed score will be lost.
          </p>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button type="button" className="app-button app-primary" onClick={confirmImport}>Replace score</button>
            <button type="button" className="app-button" onClick={cancelImport}>Cancel</button>
          </div>
        </div>
      ) : null}

      <div style={{ display: 'flex', gap: '1rem', marginTop: '0.75rem', minHeight: '420px' }}>
        <div style={{ flex: '1 1 320px', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <label htmlFor="choreography-score-text" style={{ fontWeight: 600 }}>Score</label>
          <textarea
            id="choreography-score-text"
            value={scoreText}
            onChange={(event) => handleScoreTextChange(event.target.value)}
            spellCheck={false}
            style={{
              flex: '1 1 auto',
              minHeight: '320px',
              fontFamily: 'var(--font-mono, monospace)',
              fontSize: '0.85rem',
              padding: '0.6rem',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--apple-hairline)',
              background: 'var(--app-card, transparent)',
              color: 'var(--app-text)',
              resize: 'vertical',
            }}
          />
          {errors.length > 0 ? (
            <ul style={{ color: 'var(--app-danger, #d9534f)', fontSize: '0.8rem', margin: 0, paddingLeft: '1.1rem' }}>
              {errors.map((error, index) => (
                <li key={`${index}-${error}`}>{error}</li>
              ))}
            </ul>
          ) : (
            <div style={{ fontSize: '0.8rem', color: 'var(--app-text-muted, inherit)' }}>
              {score.entities.length} entities, {score.shots.length} shots.
            </div>
          )}
        </div>

        <div style={{ flex: '1 1 320px', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <label style={{ fontWeight: 600 }}>3D stage</label>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.4rem' }}>
            <div role="group" aria-label="Point of view" style={{ display: 'flex', gap: '0.25rem' }}>
              {(['scripted', 'free', 'stageCam'] as PovMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  className={`app-button${povMode === mode ? ' app-primary' : ''}`}
                  onClick={() => setPovMode(mode)}
                >
                  {mode === 'scripted' ? 'Scripted' : mode === 'free' ? 'Free Orbit' : 'Stage Cam'}
                </button>
              ))}
            </div>

            <div role="group" aria-label="Snap angle" style={{ display: 'flex', gap: '0.25rem' }}>
              {(['top', 'iso', 'front', 'side'] as AnglePreset[]).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className="app-button"
                  disabled={povMode !== 'free'}
                  onClick={() => handleSnapAngle(preset)}
                  title={povMode !== 'free' ? 'Switch to Free Orbit to snap the view' : undefined}
                >
                  {preset === 'top' ? 'Top' : preset === 'iso' ? 'Iso' : preset === 'front' ? 'Front' : 'Side'}
                </button>
              ))}
            </div>

            <label htmlFor="choreography-label-mode" style={{ fontSize: '0.8rem' }}>
              Labels
              <select
                id="choreography-label-mode"
                value={labelMode}
                onChange={(event) => setLabelMode(event.target.value as LabelMode)}
                style={{ marginLeft: '0.35rem' }}
              >
                <option value="all">All</option>
                <option value="cast">Cast</option>
                <option value="camera">Camera</option>
                <option value="off">Off</option>
              </select>
            </label>

            {hasObserverCamera ? (
              <div role="group" aria-label="Camera track" style={{ display: 'flex', gap: '0.25rem' }}>
                {(['stage', 'observer'] as CameraTrack[]).map((track) => (
                  <button
                    key={track}
                    type="button"
                    className={`app-button${cameraTrack === track ? ' app-primary' : ''}`}
                    onClick={() => setCameraTrack(track)}
                  >
                    {track === 'stage' ? 'Stage' : 'Observer'}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <canvas
            ref={canvasRef}
            style={{
              width: '100%',
              height: '320px',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--apple-hairline)',
              background: '#101418',
            }}
          />
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <button type="button" className="app-button" onClick={() => setIsPlaying((prev) => !prev)}>
              {isPlaying ? 'Pause' : 'Play'}
            </button>
            <input
              type="range"
              min={0}
              max={durationSec}
              step={0.05}
              value={Math.min(timeSec, durationSec)}
              onChange={(event) => {
                setIsPlaying(false);
                setTimeSec(Number(event.target.value));
              }}
              style={{ flex: '1 1 auto' }}
              aria-label="Choreography time"
            />
            <span style={{ fontSize: '0.8rem', minWidth: '4.5rem', textAlign: 'right' }}>
              {timeSec.toFixed(1)}s / {durationSec.toFixed(1)}s
            </span>
            <button type="button" className="app-button" onClick={handleSnapshotPng}>
              Save PNG
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <label style={{ fontWeight: 600 }}>Telemetry</label>
              <button type="button" className="app-button" onClick={handleCopyTelemetry} disabled={!telemetryText}>
                {telemetryCopied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <textarea
              readOnly
              value={telemetryText}
              placeholder="No telemetry at this time."
              rows={2}
              style={{
                fontFamily: 'var(--font-mono, monospace)',
                fontSize: '0.78rem',
                padding: '0.5rem',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--apple-hairline)',
                background: 'var(--app-card, transparent)',
                color: 'var(--app-text)',
                resize: 'vertical',
              }}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="app-button app-primary"
              disabled={recordState.status === 'recording'}
              onClick={handleRecordVideo}
            >
              {recordState.status === 'recording' ? 'Recording…' : 'Record Video'}
            </button>
            {recordState.status === 'recording' ? (
              <>
                <progress value={recordState.done} max={recordState.total} style={{ flex: '1 1 auto' }} />
                <span style={{ fontSize: '0.8rem' }}>
                  {Math.round((recordState.done / Math.max(1, recordState.total)) * 100)}%
                </span>
                <button type="button" className="app-button" onClick={handleCancelRecording}>Cancel</button>
              </>
            ) : null}
            {recordState.status === 'done' ? (
              <span style={{ fontSize: '0.8rem', color: 'var(--app-text-muted, inherit)' }}>
                Saved ({Math.max(1, Math.round(recordState.bytes / 1024))} KB).
              </span>
            ) : null}
            {recordState.status === 'error' ? (
              <span style={{ fontSize: '0.8rem', color: 'var(--app-danger, #d9534f)' }}>
                {recordState.message}
              </span>
            ) : null}
          </div>

          <label htmlFor="choreography-reference-video" style={{ fontWeight: 600, marginTop: '0.5rem' }}>
            Reference video (optional)
          </label>
          <input
            id="choreography-reference-video"
            type="file"
            accept="video/*"
            onChange={(event) => handleReferenceVideoFile(event.target.files?.[0] ?? null)}
          />
          {referenceVideoUrl ? (
            <video
              ref={videoRef}
              src={referenceVideoUrl}
              controls
              style={{ width: '100%', maxHeight: '220px', borderRadius: 'var(--radius-md)' }}
              onTimeUpdate={(event) => {
                const next = (event.target as HTMLVideoElement).currentTime;
                if (Math.abs(next - timeSec) > 0.1) setTimeSec(next);
              }}
            />
          ) : null}
        </div>
      </div>

      <div className="ck-group" style={{ marginTop: '1rem', padding: '0.75rem', border: '1px solid var(--apple-hairline)', borderRadius: 'var(--radius-md)' }}>
        <label style={{ fontWeight: 600 }}>Library</label>
        <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem', flexWrap: 'wrap' }}>
          <input
            type="text"
            value={libraryName}
            onChange={(event) => setLibraryName(event.target.value)}
            placeholder="Name this score"
            aria-label="Score name"
            style={{ flex: '1 1 220px', padding: '0.4rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--apple-hairline)' }}
          />
          <button type="button" className="app-button app-primary" onClick={handleSaveToLibrary} disabled={!libraryName.trim()}>
            Save current score
          </button>
        </div>

        {pendingLoadId !== null ? (
          <div style={{ margin: '0.75rem 0', padding: '0.75rem', border: '1px solid var(--apple-hairline)', borderRadius: 'var(--radius-md)' }}>
            <p style={{ margin: '0 0 0.5rem 0' }}>
              Replace your current score with this saved one? Your typed score will be lost.
            </p>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button type="button" className="app-button app-primary" onClick={confirmLoadFromLibrary}>Replace score</button>
              <button type="button" className="app-button" onClick={cancelLoadFromLibrary}>Cancel</button>
            </div>
          </div>
        ) : null}

        {savedScores.length === 0 ? (
          <div style={{ fontSize: '0.8rem', color: 'var(--app-text-muted, inherit)', marginTop: '0.5rem' }}>
            No saved scores yet.
          </div>
        ) : (
          <ul style={{ listStyle: 'none', margin: '0.5rem 0 0 0', padding: 0, display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
            {savedScores.map((entry) => (
              <li key={entry.id} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <span style={{ fontWeight: 600 }}>{entry.name}</span>
                <span style={{ fontSize: '0.78rem', color: 'var(--app-text-muted, inherit)' }}>
                  {formatSavedAt(entry.updatedAt)}
                </span>
                <button type="button" className="app-button" onClick={() => handleLoadFromLibraryClick(entry.id)}>Load</button>
                <button type="button" className="app-button" onClick={() => handleDeleteFromLibrary(entry.id)}>Delete</button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

export default ChoreographySketchbookWorkspace;
