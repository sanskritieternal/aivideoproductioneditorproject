/**
 * Camera move, storyboard camera and free-view lens: the tools the Classic tab had (plan 110).
 */
import React, { useSyncExternalStore, useState } from 'react';
import { Pause, Play, Square, Trash2 } from 'lucide-react';
import type { MediaItem, SetDesignState, ShotPrompt } from '../../types';
import { setDesignBus } from '../../setdesign/bus.ts';
import { CAMERA_MOVE_PRESETS, DEFAULT_CAMERA_PATH, exportCameraPath, sortKeyframes } from '../../setdesign/cameraPath.ts';
import { cameraPlayer } from '../../setdesign/cameraPlayer.ts';
import { NumberField, Prop, runCommand } from './ui.tsx';

/** Records the move into the project media, as the Classic tab did. */
export const recordCameraMove = async (addMedia: ((item: MediaItem) => void) | undefined) => {
  const path = setDesignBus.getScene().cameraPath || DEFAULT_CAMERA_PATH;
  setDesignBus.run('view.camera', { on: false });
  const blob = await cameraPlayer.record(path);
  addMedia?.({ id: `camera-move-${Date.now()}`, name: `camera_move_${Date.now()}.webm`, type: 'video', url: URL.createObjectURL(blob), source: 'generated', generatedBy: 'Set Design Camera Move', duration: path.durationSeconds });
  return { durationSeconds: path.durationSeconds, fps: path.fps, savedTo: 'media (WebM, generatedBy "Set Design Camera Move")' };
};

export const playCameraMove = (action: string) => {
  const path = setDesignBus.getScene().cameraPath || DEFAULT_CAMERA_PATH;
  if (action === 'play') { setDesignBus.run('view.camera', { on: false }); void cameraPlayer.play(path); }
  else if (action === 'pause') cameraPlayer.pause();
  else if (action === 'stop') cameraPlayer.stop(path);
  else throw new Error('action must be play, pause or stop.');
  return { action, durationSeconds: path.durationSeconds, keyframes: path.keyframes.length };
};

type Props = {
  scene: SetDesignState;
  shots: ShotPrompt[];
  onError: (message: string) => void;
  addMedia?: (item: MediaItem) => void;
};

const CameraMovePanel: React.FC<Props> = ({ scene, shots, onError, addMedia }) => {
  const player = useSyncExternalStore(cameraPlayer.subscribe, cameraPlayer.getState);
  const [shot, setShot] = useState('');
  const path = scene.cameraPath || DEFAULT_CAMERA_PATH;
  const keyframes = sortKeyframes(path.keyframes);
  const run = (id: string, args: Record<string, unknown>) => runCommand(id, args, onError);
  const act = (action: () => unknown) => { try { action(); } catch (error) { onError(error instanceof Error ? error.message : String(error)); } };
  const record = () => {
    recordCameraMove(addMedia)
      .then(() => onError('Camera move saved to Media. Use it as a motion reference in Video Gen.'))
      .catch((error) => onError(error instanceof Error ? error.message : String(error)));
  };

  return (
    <>
      <div className="sdx-left__section" data-automation-id="setdesign-storyboard-camera">
        <div className="sdx-left__title">Storyboard camera</div>
        <div style={{ display: 'flex', gap: 4 }}>
          <select aria-label="Storyboard camera shot" className="sdx-select" style={{ flex: 1, minWidth: 0 }} value={shot} onChange={(event) => setShot(event.target.value)} data-automation-id="setdesign-shot-camera">
            <option value="">{shots.length ? 'Pick a shot' : 'No shots yet'}</option>
            {shots.map((entry) => <option key={entry.shot} value={entry.shot}>Shot {entry.shot}</option>)}
          </select>
          <button type="button" className="sdx-btn" disabled={!shot} onClick={() => run('camera.from_shot', { shotNumber: Number(shot), apply: 'view' })} data-automation-id="setdesign-shot-camera-apply">Apply preset</button>
        </div>
        <Prop label="Free view FOV"><NumberField value={scene.camera.fov || 45} unit="°" digits={0} step={1} min={5} max={120} onChange={(v) => run('view.set', { fov: v })} automationId="setdesign-view-fov" /></Prop>
      </div>
      <div className="sdx-left__section" data-automation-id="setdesign-camera-move">
        <div className="sdx-left__title">Camera move · {keyframes.length} keyframes</div>
        <div className="sdx-chips">
          {CAMERA_MOVE_PRESETS.map((preset) => <button key={preset.id} type="button" className="sdx-chip" title="Build this move from the current view" onClick={() => run('cameraPath.settings', { preset: preset.id, from: 'view' })} data-automation-id={`setdesign-move-preset-${preset.id}`}>{preset.label}</button>)}
        </div>
        <button type="button" className="sdx-btn" onClick={() => run('cameraPath.add_keyframe', { from: 'view' })} data-automation-id="setdesign-move-add">Add keyframe from view</button>
        {keyframes.map((kf, index) => (
          <div key={kf.id} style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
            <span className="sdx-note">{index + 1}</span>
            <div style={{ flex: 1, minWidth: 0 }}><NumberField value={kf.time} unit="s" digits={1} step={0.1} min={0} max={600} onChange={(v) => run('cameraPath.update_keyframe', { id: kf.id, time: v })} /></div>
            <button type="button" className="sdx-btn" title="Jump to this keyframe" onClick={() => { run('view.camera', { on: false }); cameraPlayer.seek(path, kf.time); }}>View</button>
            <button type="button" className="sdx-btn" title="Overwrite with the current view" onClick={() => run('cameraPath.update_keyframe', { id: kf.id, from: 'view' })}>Set</button>
            <button type="button" className="sdx-btn sdx-btn--icon" title="Delete keyframe" aria-label="Delete keyframe" onClick={() => run('cameraPath.remove_keyframes', { ids: [kf.id] })}><Trash2 size={12} /></button>
          </div>
        ))}
        <Prop label="Duration"><NumberField value={path.durationSeconds} unit="s" digits={1} step={0.5} min={0.5} max={600} onChange={(v) => run('cameraPath.settings', { durationSeconds: v })} automationId="setdesign-move-duration" /></Prop>
        <Prop label="FPS">
          <select aria-label="FPS" className="sdx-select" style={{ width: '100%' }} value={path.fps} onChange={(event) => run('cameraPath.settings', { fps: Number(event.target.value) })}>
            {[24, 25, 30].map((fps) => <option key={fps} value={fps}>{fps}</option>)}
          </select>
        </Prop>
        <Prop label="Easing">
          <select aria-label="Easing" className="sdx-select" style={{ width: '100%' }} value={path.easing || 'smooth'} onChange={(event) => run('cameraPath.settings', { easing: event.target.value })}>
            <option value="smooth">Smooth</option>
            <option value="linear">Linear</option>
          </select>
        </Prop>
        <label className="sdx-check"><input type="checkbox" checked={!!path.loop} onChange={(event) => run('cameraPath.settings', { loop: event.target.checked })} /> Loop</label>
        <input type="range" aria-label="Camera move time" min={0} max={path.durationSeconds} step={0.05} value={player.time} disabled={keyframes.length < 2 || player.recording} onChange={(event) => { run('view.camera', { on: false }); cameraPlayer.seek(path, Number(event.target.value)); }} />
        <div className="sdx-note">{player.time.toFixed(1)} s of {path.durationSeconds} s</div>
        <div style={{ display: 'flex', gap: 4 }}>
          <button type="button" className="sdx-btn" style={{ flex: 1 }} disabled={keyframes.length < 2 || player.recording} onClick={() => act(() => playCameraMove(player.playing ? 'pause' : 'play'))} data-automation-id="setdesign-move-play">{player.playing ? <Pause size={12} /> : <Play size={12} />} {player.playing ? 'Pause' : 'Play'}</button>
          <button type="button" className="sdx-btn sdx-btn--icon" title="Stop" aria-label="Stop" disabled={player.recording} onClick={() => act(() => playCameraMove('stop'))}><Square size={12} /></button>
        </div>
        <button type="button" className="sdx-btn sdx-btn--primary" disabled={keyframes.length < 2 || player.recording} onClick={record} data-automation-id="setdesign-move-record">{player.recording ? 'Recording…' : 'Record to Media'}</button>
        <button type="button" className="sdx-btn" disabled={!keyframes.length} onClick={() => { void navigator.clipboard?.writeText(JSON.stringify(exportCameraPath(path), null, 2)).then(() => onError('Camera path copied.')).catch(() => onError('Could not copy.')); }}>Copy path JSON</button>
      </div>
    </>
  );
};

export default CameraMovePanel;
