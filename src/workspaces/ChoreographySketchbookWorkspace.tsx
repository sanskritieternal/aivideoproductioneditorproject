import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActionBar } from '../components/calm/CalmParts';
import type { ChoreographyState } from '../choreography/types.ts';
import { importFromShotPrompts, parseScore, serializeScore } from '../choreography/scoreParser.ts';
import { ChoreographyStage, getScoreDurationSec } from '../choreography/choreographyStage.ts';
import type { ShotPrompt } from '../types.ts';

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

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<ChoreographyStage | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const playRafRef = useRef<number | null>(null);
  const lastTickRef = useRef<number | null>(null);

  const durationSec = useMemo(() => Math.max(0.01, getScoreDurationSec(score)), [score]);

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
  }, [timeSec]);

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
    </div>
  );
};

export default ChoreographySketchbookWorkspace;
