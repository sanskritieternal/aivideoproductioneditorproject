/** Floor plan with lights, beams and meters. Drag with the mouse, or select with Tab and move with the arrow keys. */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ensureHost, type StageHost } from '../planModel.ts';
import type { StageState } from '../../scene/stageModel.ts';
import { runBlockingCommand } from '../commands.ts';
import { buildPlanScene, planTheme, type PlanPrim } from '../planScene.ts';
import { lightingBounds } from '../lightingExport.ts';
import { lightPrims } from '../lightingOverlay.ts';
import { readLighting } from '../lightingRead.ts';

type Host = StageHost & { stage: StageState };
type Spot = { id: string; label: string; kind: 'light' | 'meter'; x: number; z: number };
type Props = { host: Host; shotId: string | null; selected: string | null; onSelect: (id: string) => void; onMove: (kind: Spot['kind'], id: string, x: number, z: number) => void; onRemove: (kind: Spot['kind'], id: string) => void };

const Prim: React.FC<{ p: PlanPrim }> = ({ p }) => {
  if (p.t === 'poly') { const points = p.pts.map((pt) => pt.join(',')).join(' '); const look = { fill: p.closed ? p.fill || 'none' : 'none', stroke: p.stroke, strokeWidth: p.sw, strokeDasharray: p.dash?.join(' '), opacity: p.opacity }; return p.closed ? <polygon points={points} {...look} /> : <polyline points={points} {...look} />; }
  if (p.t === 'circle') return <circle cx={p.cx} cy={p.cy} r={p.r} fill={p.fill || 'none'} stroke={p.stroke} strokeWidth={p.sw} strokeDasharray={p.dash?.join(' ')} opacity={p.opacity} />;
  if (p.t === 'text') return <text x={p.x} y={p.y} fontSize={p.size} fill={p.fill} textAnchor={p.anchor || 'start'} fontWeight={p.weight || 400} paintOrder="stroke" stroke={p.halo} strokeWidth={p.halo ? p.size * 0.28 : 0} strokeLinejoin="round">{p.text}</text>;
  return null;
};
const step = (v: number) => Math.round(v * 20) / 20;

export const LightingPlanMap: React.FC<Props> = ({ host, shotId, selected, onSelect, onMove, onRemove }) => {
  const box = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(640);
  const [drag, setDrag] = useState<{ spot: Spot; bounds: ReturnType<typeof lightingBounds>; moved: boolean } | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const watch = new ResizeObserver(([entry]) => setWidth(Math.max(200, entry.contentRect.width)));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  // While dragging the numbers follow, but nothing is saved until the button is let go.
  const shown = useMemo(() => {
    if (!drag?.moved) return host;
    const out = runBlockingCommand(host, drag.spot.kind === 'light' ? 'light.move' : 'meter.move', { id: drag.spot.id, x: drag.spot.x, z: drag.spot.z }, 0);
    return out.ok && out.host ? ensureHost(out.host) : host;
  }, [host, drag]);
  const own = useMemo(() => lightingBounds(host), [host]);
  const b = drag?.bounds ?? own;
  const [w, h] = [b.maxX - b.minX, b.maxZ - b.minZ];
  const height = Math.min(560, Math.max(260, (width * h) / w));
  const pxPerM = Math.min(width / w, height / h);
  const k = 1 / pxPerM;
  const timeS = host.stage.shots.find((shot) => shot.id === shotId)?.startS ?? 0;
  const plan = useMemo(() => buildPlanScene(shown, { timeS, pxPerM, view: b, theme: 'dark', showFrames: false, showPaths: false }).prims, [shown, timeS, pxPerM, b]);
  const lights = useMemo(() => lightPrims(shown, readLighting(shown, shotId), k, 'dark'), [shown, shotId, k]);
  const spots: Spot[] = [
    ...(shown.lights ?? []).filter((light) => light.position && !light.hidden && (light.type === 'spot' || light.type === 'area' || light.type === 'point')).map((light): Spot => ({ id: light.id, label: `Light ${light.name || light.id}`, kind: 'light', x: light.position!.x, z: light.position!.z })),
    ...(shown.stage.plan?.lighting?.meters ?? []).map((meter): Spot => ({ id: meter.id, label: `Light meter ${meter.name}`, kind: 'meter', x: meter.x, z: meter.z })),
  ];
  const at = (event: React.PointerEvent) => {
    const matrix = box.current?.getScreenCTM();
    if (!matrix) return null;
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    return { x: step(p.x), z: step(p.y) };
  };
  const colors = planTheme('dark');
  return (
    <svg
      ref={box} role="group" aria-label="Floor plan with lights, people, cameras and light meters" viewBox={`${b.minX} ${b.minZ} ${w} ${h}`} className="block w-full touch-none select-none rounded-md" style={{ height, background: colors.bg }}
      onPointerMove={(event) => { const p = drag && at(event); if (drag && p && (p.x !== drag.spot.x || p.z !== drag.spot.z)) setDrag({ ...drag, moved: true, spot: { ...drag.spot, ...p } }); }}
      onPointerUp={() => { if (drag?.moved) onMove(drag.spot.kind, drag.spot.id, drag.spot.x, drag.spot.z); setDrag(null); }}
      onPointerCancel={() => setDrag(null)}
    >
      <g pointerEvents="none">{plan.map((p, i) => <Prim key={i} p={p} />)}{lights.map((p, i) => <Prim key={`light-${i}`} p={p} />)}</g>
      {spots.map((spot) => (
        <circle
          key={spot.id} cx={spot.x} cy={spot.z} r={14 * k} fill="transparent" stroke={selected === spot.id ? colors.select : 'transparent'} strokeWidth={2.5 * k} className="cursor-move" style={{ outlineOffset: 2 }}
          role="button" tabIndex={0} aria-label={`${spot.label}. Move with the arrow keys.`} aria-pressed={selected === spot.id}
          onFocus={() => onSelect(spot.id)}
          onPointerDown={(event) => { if (event.button !== 0) return; box.current?.setPointerCapture(event.pointerId); onSelect(spot.id); setDrag({ spot, bounds: own, moved: false }); }}
          onKeyDown={(event) => {
            const by = event.shiftKey ? 1 : 0.25;
            const way = { ArrowLeft: [-by, 0], ArrowRight: [by, 0], ArrowUp: [0, -by], ArrowDown: [0, by] }[event.key];
            if (way) { event.preventDefault(); onMove(spot.kind, spot.id, step(spot.x + way[0]), step(spot.z + way[1])); }
            if (event.key === 'Delete') { event.preventDefault(); onRemove(spot.kind, spot.id); }
          }}
        />
      ))}
    </svg>
  );
};
