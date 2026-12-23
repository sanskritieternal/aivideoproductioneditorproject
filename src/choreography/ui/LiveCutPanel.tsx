/** Live camera cutting: play the scene and press 1 to 9 to cut. The cuts become a new score. */
import React, { useEffect, useState } from 'react';
import { MAX_LIVE_SEC, liveCameras, type LiveCut } from '../liveCut.ts';
import type { ChoreographyScore } from '../types.ts';
import { Note, Panel } from './parts.tsx';

export type LiveState = { cuts: LiveCut[]; running: boolean; endSec: number };

export const LiveCutPanel: React.FC<{
  score: ChoreographyScore; live: LiveState | null; defaultSec: number;
  onStart: (seconds: number, cameraId: string) => void; onCut: (cameraId: string) => void; onStop: () => void;
  onUse: () => void; onSave: (name: string) => void; onDrop: () => void;
}> = ({ score, live, defaultSec, onStart, onCut, onStop, onUse, onSave, onDrop }) => {
  const [seconds, setSeconds] = useState('');
  const [name, setName] = useState('Live cut');
  const cameras = liveCameras(score);
  const onAir = live?.cuts[live.cuts.length - 1]?.cameraId;
  const running = Boolean(live?.running);
  const length = Math.max(1, Math.min(MAX_LIVE_SEC, Number(seconds) || Math.ceil(defaultSec)));
  useEffect(() => {
    if (!running) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const camera = /^[1-9]$/.test(event.key) ? cameras[Number(event.key) - 1] : undefined;
      if (!camera && event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      if (camera) onCut(camera.id); else onStop();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });
  return (
    <Panel title="Cut live" hint="Every shot of the score is a camera. Start, then press the number keys to cut from one to the other. Esc stops.">
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Cameras">
        {cameras.map((camera, i) => (
          <button key={camera.id} type="button" className={`app-button${running && onAir === camera.id ? ' app-primary' : ''}`} aria-pressed={running && onAir === camera.id} disabled={!running} onClick={() => onCut(camera.id)}>{`${i + 1} ${camera.label || camera.id}`}</button>
        ))}
      </div>
      {!live ? (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="flex items-center gap-2">Length in seconds<input className="app-input w-24" type="number" min={1} max={MAX_LIVE_SEC} value={seconds || Math.ceil(defaultSec)} onChange={(event) => setSeconds(event.target.value)} /></label>
          <button type="button" className="app-button" disabled={cameras.length < 2} onClick={() => onStart(length, cameras[0].id)}>Start cutting</button>
          {cameras.length < 2 ? <Note>Write two shots first.</Note> : null}
        </div>
      ) : live.running ? (
        <div className="flex items-center gap-2"><button type="button" className="app-button" onClick={onStop}>Stop</button><Note>{`${live.cuts.length} shots so far`}</Note></div>
      ) : (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span>{`${live.cuts.length} shots in ${live.endSec.toFixed(1)} seconds. The stage shows your cut.`}</span>
          <input className="app-input w-40" aria-label="Name of the new score" value={name} onChange={(event) => setName(event.target.value)} />
          <button type="button" className="app-button app-primary" disabled={!name.trim()} onClick={() => onSave(name.trim())}>Save in the Library</button>
          <button type="button" className="app-button" title="Your typed score is replaced" onClick={onUse}>Replace the score</button>
          <button type="button" className="app-button" onClick={onDrop}>Throw away</button>
        </div>
      )}
    </Panel>
  );
};
