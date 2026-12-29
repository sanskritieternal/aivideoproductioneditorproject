/**
 * Inspector status line for the DepthMap node (model download, backend,
 * timing, errors) and a hint line for the 3D nodes.
 */
import React, { useEffect, useState } from 'react';
import { paramsAt, type CompNode, type Composition } from '../fusion-shared/compModel';
import { onCompInvalidate } from '../fusion-shared/compAsync';
import { DEPTH_MODEL, getDepthStatus, onDepthStatus, prepareDepthModel } from '../fusion-shared/depthEstimator';
import { clearDepthCache, depthNodeState, depthSpeedHint } from '../fusion-shared/depthNode';

const HINTS: Partial<Record<CompNode['type'], string>> = {
  text3d: 'Connect Text3D to an object input of a Renderer3D. Font file: full path to a .ttf or .otf file, for example C:/Windows/Fonts/arial.ttf.',
  card3d: 'Image plane in 3D space: the input is any 2D branch, the output goes to an object input of a Renderer3D.',
  camera3d: 'Connect the camera to the camera input of a Renderer3D. With "Depth displacement" the base position (without keyframes) projects the plate.',
  render3d: 'Plate goes to the background input, DepthMap to the depth input. Occlusion: objects disappear where the plate is closer. Match depth near and far to the scene (set Output to "Depth" to check).',
};

export const Node3dHint: React.FC<{ node: CompNode }> = ({ node }) => (HINTS[node.type] ? <p className="pe-hint">{HINTS[node.type]}</p> : null);

export const DepthStatusPanel: React.FC<{ comp: Composition; node: CompNode; time: number; automationId: string }> = ({ comp, node, time, automationId }) => {
  const [status, setStatus] = useState(getDepthStatus);
  const [, setTick] = useState(0);
  useEffect(() => onDepthStatus(setStatus), []);
  useEffect(() => onCompInvalidate(() => setTick((value) => value + 1)), []);
  const state = depthNodeState(comp, node, time);
  const mb = Math.round(DEPTH_MODEL.bytes / 1e6);
  const speedHint = depthSpeedHint(paramsAt(node, time), comp, status.lastInferenceMs ?? null);
  let text: string;
  if (state.engine === 'gradient') text = 'Gradient - no model needed.';
  else if (status.state === 'downloading') text = `Downloading model (${mb} MB, once, free) ... ${Math.round(status.progress * 100)} %`;
  else if (status.state === 'loading') text = 'Starting model ...';
  else if (state.error) text = `Error: ${state.error}`;
  else if (state.computing) text = 'Calculating depth ...';
  else if (state.ready) text = `Ready (${status.backend ?? '-'}${status.lastInferenceMs ? `, ${status.lastInferenceMs} ms per frame` : ''}).`;
  else text = `${DEPTH_MODEL.label}, runs locally. Downloaded when first needed (${mb} MB, once).`;
  return (
    <div className="pe-group" data-automation-id={`${automationId}-depth-status`}>
      <div className="pe-group__title">Depth estimation</div>
      <p className="pe-hint">{text}</p>
      {speedHint && <p className="pe-hint" data-automation-id={`${automationId}-depth-speed`}>{speedHint}</p>}
      <div style={{ display: 'flex', gap: 6 }}>
        <button type="button" className="pe-select" onClick={() => void prepareDepthModel().catch(() => undefined)} data-automation-id={`${automationId}-depth-prepare`}>
          Load model
        </button>
        <button type="button" className="pe-select" onClick={() => clearDepthCache(node.id)} data-automation-id={`${automationId}-depth-clear`}>
          Recalculate
        </button>
      </div>
    </div>
  );
};
