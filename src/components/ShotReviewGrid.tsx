import { ShotTakesButton } from './ShotTakesButton';
import type { ShotTakeKind } from '../utils/shotTakes';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ShotPrompt } from '../types';
import type { BatchSnapshot } from '../services/batchRun';
import { gridCells, gridScenes, gridSummary, sampleTimes, type GridCell, type GridMode } from '../services/shotGrid';

type Props = {
  shots: ShotPrompt[];
  mode: GridMode;
  snapshot: BatchSnapshot | null;
  title: string;
  onClose: () => void;
  /** Run one shot again (failed or unhappy with). */
  onRetry?: (shot: number) => void;
  /** Take the video model's sound off one shot's clip. */
  onRemoveSound?: (shot: number) => void;
  /** Put another take of a shot in use. Without it the takes can only be looked at. */
  onUseTake?: (shot: number, kind: ShotTakeKind, url: string) => void;
};

const STATE_LABEL: Record<GridCell['state'], string> = { done: 'Done', active: 'Running', pending: 'Waiting', failed: 'Failed', empty: 'Not made' };
const STATE_COLOUR: Record<GridCell['state'], string> = { done: '#34d399', active: '#60a5fa', pending: '#94a3b8', failed: '#f87171', empty: '#475569' };
/** The words under a picture use the theme's own colours; the bright ones above are for the border only. */
const STATE_TEXT: Record<GridCell['state'], string> = { done: 'var(--app-success)', active: 'inherit', pending: 'var(--app-muted)', failed: 'var(--app-danger)', empty: 'var(--app-muted)' };

/** Three still frames taken from a clip (start, middle, end), drawn into small canvases. */
const ClipFrames: React.FC<{ url: string }> = ({ url }) => {
  const refs = [useRef<HTMLCanvasElement | null>(null), useRef<HTMLCanvasElement | null>(null), useRef<HTMLCanvasElement | null>(null)];
  const [note, setNote] = useState('Loading clip…');
  useEffect(() => {
    let cancelled = false;
    const video = document.createElement('video');
    video.muted = true;
    video.preload = 'auto';
    video.src = url;
    const seek = (time: number) => new Promise<void>((resolve, reject) => {
      const done = () => { video.removeEventListener('seeked', done); resolve(); };
      video.addEventListener('seeked', done);
      video.addEventListener('error', () => reject(new Error('The clip could not be opened.')), { once: true });
      video.currentTime = time;
    });
    const run = async () => {
      await new Promise<void>((resolve, reject) => {
        video.addEventListener('loadedmetadata', () => resolve(), { once: true });
        video.addEventListener('error', () => reject(new Error('The clip could not be opened.')), { once: true });
      });
      const times = sampleTimes(video.duration);
      for (let index = 0; index < times.length; index += 1) {
        if (cancelled) return;
        await seek(Math.min(times[index], Math.max(0, video.duration - 0.05)));
        const canvas = refs[index].current;
        if (!canvas) continue;
        canvas.width = 480;
        canvas.height = Math.round((480 * (video.videoHeight || 9)) / (video.videoWidth || 16));
        canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);
      }
      if (!cancelled) setNote('');
    };
    run().catch((error: Error) => { if (!cancelled) setNote(error.message); });
    return () => { cancelled = true; video.removeAttribute('src'); video.load(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);
  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
        {refs.map((ref, index) => <canvas key={index} ref={ref} style={{ width: '100%', background: '#0f172a', borderRadius: 6 }} aria-label={['Start', 'Middle', 'End'][index] + ' of the clip'} />)}
      </div>
      {note && <p className="text-xs text-fg-subtle">{note}</p>}
    </div>
  );
};

export const ShotReviewGrid: React.FC<Props> = ({ shots, mode: initialMode, snapshot, title, onClose, onRetry, onRemoveSound, onUseTake }) => {
  const [mode, setMode] = useState<GridMode>(initialMode);
  const [scene, setScene] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const cells = useMemo(() => gridCells(shots, mode, snapshot, scene), [shots, mode, snapshot, scene]);
  const scenes = useMemo(() => gridScenes(shots), [shots]);
  const picked = selected === null ? null : shots.find((shot) => shot.shot === selected) || null;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('[data-testid="take-viewer"]')) onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return createPortal(
    <div className="app-confirm__backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="app-confirm" role="dialog" aria-modal="true" aria-label={title} style={{ width: 'min(1200px, 96vw)', maxWidth: '96vw', maxHeight: '92vh', overflow: 'auto' }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <h3 className="app-confirm__title" style={{ margin: 0 }}>{title}</h3>
          <span className="text-xs text-fg-subtle" role="status">{gridSummary(cells)}</span>
          <span style={{ flex: 1 }} />
          <select className="app-select" style={{ width: 'auto' }} aria-label="Show frames or clips" value={mode} onChange={(event) => setMode(event.target.value as GridMode)}>
            <option value="frames">Frames</option>
            <option value="clips">Clips</option>
          </select>
          <select className="app-select" style={{ width: 'auto' }} aria-label="Scene" value={scene === null ? '' : String(scene)} onChange={(event) => setScene(event.target.value === '' ? null : Number(event.target.value))}>
            <option value="">All scenes</option>
            {scenes.map((number) => <option key={number} value={number}>Scene {number}</option>)}
          </select>
          <button type="button" className="app-button app-secondary" onClick={onClose}>Close</button>
        </div>

        {picked && (
          <div style={{ margin: '12px 0', padding: 12, border: '1px solid var(--line-strong, #334155)', borderRadius: 8 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <strong>{picked.shotLabel || `Shot ${picked.shot}`}</strong>
              <span className="text-xs text-fg-subtle">Frame on the left, the clip's start, middle and end on the right.</span>
              <span style={{ flex: 1 }} />
              {onRemoveSound && picked.videoUrl && (
                <button type="button" className="app-button app-secondary text-xs" disabled={Boolean(picked.audioRemoved)} onClick={() => onRemoveSound(picked.shot)} title="Remove the video model's own sound from this clip file. The original is kept as .with-audio.">
                  {picked.audioRemoved ? 'Sound removed' : 'Remove sound from this clip'}
                </button>
              )}
              {(['image', 'video'] as const).map((kind) => (
                <React.Fragment key={kind}>
                  <ShotTakesButton shot={picked} kind={kind} label={kind === 'image' ? 'Picture large' : 'Clip large'} onUse={onUseTake ? (url) => onUseTake(picked.shot, kind, url) : undefined} />
                  <ShotTakesButton shot={picked} kind={kind} compare label={kind === 'image' ? 'Compare pictures' : 'Compare clips'} onUse={onUseTake ? (url) => onUseTake(picked.shot, kind, url) : undefined} />
                </React.Fragment>
              ))}
              {onRetry && <button type="button" className="app-button app-secondary text-xs" onClick={() => onRetry(picked.shot)}>Make this one again</button>}
              <button type="button" className="app-button app-secondary text-xs" onClick={() => setSelected(null)}>Hide</button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 10, marginTop: 8 }}>
              <div>{picked.imageUrl ? <img src={picked.imageUrl} alt={`Frame of shot ${picked.shot}`} style={{ width: '100%', borderRadius: 6 }} /> : <p className="text-xs text-fg-subtle">No frame yet.</p>}</div>
              <div>{picked.videoUrl ? <ClipFrames url={picked.videoUrl} /> : <p className="text-xs text-fg-subtle">No clip yet.</p>}</div>
            </div>
            {(picked.qa?.flags || []).length > 0 && <ul className="text-xs" style={{ marginTop: 8 }}>{picked.qa!.flags.map((flag, index) => <li key={index}>{flag.message}</li>)}</ul>}
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 10, marginTop: 12 }}>
          {cells.map((cell) => (
            <button
              key={cell.shot}
              type="button"
              onClick={() => setSelected(cell.shot)}
              title={cell.error || cell.flags.join(' ') || STATE_LABEL[cell.state]}
              style={{ textAlign: 'left', padding: 0, background: 'transparent', border: `2px solid ${selected === cell.shot ? '#fff' : STATE_COLOUR[cell.state]}`, borderRadius: 8, overflow: 'hidden', cursor: 'pointer' }}
            >
              <div style={{ aspectRatio: '16 / 9', background: 'var(--app-inset)', display: 'grid', placeItems: 'center' }}>
                {cell.media
                  ? (mode === 'clips'
                    ? <video src={cell.media} muted preload="metadata" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    : <img src={cell.media} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />)
                  : <span className="text-xs text-fg-muted">{STATE_LABEL[cell.state]}</span>}
              </div>
              <div style={{ padding: '4px 6px', display: 'flex', justifyContent: 'space-between', fontSize: 'var(--fs-2xs)' }}>
                <span>{cell.label}</span>
                <span style={{ color: STATE_TEXT[cell.state] }}>{cell.flags.length ? `⚠ ${STATE_LABEL[cell.state]}` : STATE_LABEL[cell.state]}</span>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>,
    document.body,
  );
};

/** A button that opens the grid. Keeps its own open state so pages only place it. */
export const ShotReviewButton: React.FC<Omit<Props, 'onClose'> & { label?: string }> = ({ label = 'Review grid', ...props }) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="app-button app-secondary" onClick={() => setOpen(true)} title="See every shot as a thumbnail, with its progress, and compare a frame with its clip">{label}</button>
      {open && <ShotReviewGrid {...props} onClose={() => setOpen(false)} />}
    </>
  );
};
