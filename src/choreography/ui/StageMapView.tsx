/** Small map of the stage from above: people and things, the camera path, what the camera sees and which part is sharp. */
import React, { useMemo } from 'react';
import { buildStageMap } from '../stageMap.ts';
import type { ChoreographyScore } from '../types.ts';

const points = (list: { x: number; y: number }[]): string => list.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ');

export const StageMapView: React.FC<{ score: ChoreographyScore; timeSec: number }> = ({ score, timeSec }) => {
  const map = useMemo(() => buildStageMap(score, timeSec), [score, timeSec]);
  const size = Math.max(map.viewBox[2], map.viewBox[3]);
  const text = size * 0.045;
  return (
    <figure className="rounded-md border border-line bg-card p-2">
      <svg viewBox={map.viewBox.map((value) => value.toFixed(2)).join(' ')} role="img" aria-label="Map of the stage from above" style={{ width: '100%', height: 200 }}>
        {map.camera ? <polygon points={points(map.camera.wedge)} fill="rgb(var(--c-action))" fillOpacity={0.12} /> : null}
        {map.camera ? <polygon points={points(map.camera.sharp)} fill="rgb(var(--c-action))" fillOpacity={0.25} /> : null}
        {map.path.length ? <polyline points={points(map.path)} fill="none" stroke="rgb(var(--c-action))" strokeWidth={size * 0.006} strokeDasharray={`${size * 0.02} ${size * 0.012}`} /> : null}
        {map.cameras.map((camera) => <rect key={camera.id} x={camera.x - size * 0.012} y={camera.y - size * 0.012} width={size * 0.024} height={size * 0.024} fill={camera.active ? 'rgb(var(--c-action))' : 'var(--app-text-muted)'} />)}
        {map.things.map((thing) => (
          <g key={thing.id}>
            <circle cx={thing.x} cy={thing.y} r={size * 0.018} fill="var(--app-text)" />
            <text x={thing.x + size * 0.03} y={thing.y + text * 0.35} fontSize={text} fill="var(--app-text)">{thing.label}</text>
          </g>
        ))}
        {map.camera ? <circle cx={map.camera.x} cy={map.camera.y} r={size * 0.02} fill="rgb(var(--c-action))" stroke="var(--app-text)" strokeWidth={size * 0.005} /> : null}
      </svg>
      <figcaption className="text-xs text-fg-muted">Seen from above. The darker part of the camera view is sharp.</figcaption>
    </figure>
  );
};
