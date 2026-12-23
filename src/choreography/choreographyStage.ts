/**
 * Choreography Sketchbook — a plain `three` imperative renderer for the score's 3D view.
 *
 * Deliberately NOT a React component, so the pure math (depth-of-field plane distances, camera
 * interpolation, easing) can be unit-tested headlessly, and so the WebGL-touching class stays out
 * of React's render lifecycle. Focus uses the shared depth-of-field formulas (lens.ts); orbit is hand-rolled.
 *
 * Active-shot rule (v1, documented per the brief): at a given time t, the "active" shot is the
 * last shot whose [startSec, startSec + durationSec) window contains t, or — before the first
 * shot starts or after the last shot ends — the nearest shot in time. The cut BETWEEN shots is
 * always instant, exactly as before; what is new (plan 102) is that WITHIN a shot the camera can
 * now move, driven by that shot's `maneuver` / `easing` fields (see interpolateManeuver below),
 * instead of sitting at one fixed pose for the whole shot.
 */

import * as THREE from 'three';
import { focusAt, focusRange, verticalFovDeg } from './lens.ts';
import { modelBytes } from './glbModel.ts';
import type {
  ChoreographyEasing,
  ChoreographyManeuver,
  ChoreographyModel,
  ChoreographyScore,
  ChoreographyShotScore,
} from './types.ts';

/** Finds the shot that is active at time t, by the hard-cut rule described above. Never throws. */
export function findActiveShot(shots: ChoreographyShotScore[], timeSec: number): ChoreographyShotScore | null {
  if (!shots || shots.length === 0) return null;
  const sorted = [...shots].sort((a, b) => a.startSec - b.startSec);
  let candidate = sorted[0];
  for (const shot of sorted) {
    if (timeSec >= shot.startSec) candidate = shot;
    if (timeSec >= shot.startSec && timeSec < shot.startSec + shot.durationSec) return shot;
  }
  return candidate;
}

/** The shot immediately before `shot` in start-time order, or null if it is first (or not found). */
export function findPreviousShot(shots: ChoreographyShotScore[], shot: ChoreographyShotScore): ChoreographyShotScore | null {
  if (!shots || shots.length === 0) return null;
  const sorted = [...shots].sort((a, b) => a.startSec - b.startSec);
  const index = sorted.findIndex((s) => s === shot || s.id === shot.id);
  if (index <= 0) return null;
  return sorted[index - 1];
}

/** Total length of the score: the latest shot end, or 0 when there are no shots. */
export function getScoreDurationSec(score: ChoreographyScore): number {
  return (score.shots || []).reduce((max, shot) => Math.max(max, shot.startSec + shot.durationSec), 0);
}

/** Linear interpolation helper for a point, used only if a caller wants to ease between two shots. */
export function lerpPoint(
  a: { x: number; y: number; z: number },
  b: { x: number; y: number; z: number },
  t: number,
): { x: number; y: number; z: number } {
  const clamped = Math.max(0, Math.min(1, t));
  return {
    x: a.x + (b.x - a.x) * clamped,
    y: a.y + (b.y - a.y) * clamped,
    z: a.z + (b.z - a.z) * clamped,
  };
}

const clamp01 = (t: number): number => {
  if (!Number.isFinite(t)) return 0;
  return Math.max(0, Math.min(1, t));
};

// ---------------------------------------------------------------------------------------------
// Easing (plan 102): a small set of named 0..1 -> 0..1(ish) curves. Each is a stylized, simple
// formula — documented inline — not a physical or perceptual model, matching the spirit of the
// DoF approximation above: good enough to make a sketchbook preview feel right, not a substitute
// for a real motion-design curve library.
// ---------------------------------------------------------------------------------------------

const smoothstep = (t: number): number => {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
};

/** Named easing curve, t in [0,1] -> a value usually in [0,1] ('pop' briefly overshoots past 1). */
export function easeValue(name: ChoreographyEasing | undefined, t: number): number {
  const c = clamp01(t);
  switch (name) {
    case 'linear':
      return c;
    case 'easeIn':
      // Simple quadratic ease-in: starts slow, accelerates.
      return c * c;
    case 'easeOut':
      // Simple quadratic ease-out: starts fast, decelerates.
      return 1 - (1 - c) * (1 - c);
    case 'accel':
      // Cubic ease-in: a stronger, more obviously "accelerating" ramp than easeIn.
      return c * c * c;
    case 'deccel':
      // Cubic ease-out: a stronger, more obviously "decelerating" ramp than easeOut.
      return 1 - (1 - c) ** 3;
    case 'expo':
      // Exponential ease-in, clamped at the ends so it lands exactly on 0 and 1.
      if (c <= 0) return 0;
      if (c >= 1) return 1;
      return Math.pow(2, 10 * (c - 1));
    case 'pop': {
      // "Back" ease: overshoots past 1 briefly near the end, then settles — a small bounce.
      const c1 = 1.70158;
      const c3 = c1 + 1;
      const raw = 1 + c3 * (c - 1) ** 3 + c1 * (c - 1) ** 2;
      return Math.max(-0.2, Math.min(1.2, raw));
    }
    case 'cruise': {
      // Trapezoid: smoothstep ramp over the first/last 20% of progress, flat (linear-rate) middle.
      if (c < 0.2) return smoothstep(c / 0.2) * 0.2;
      if (c > 0.8) return 0.8 + smoothstep((c - 0.8) / 0.2) * 0.2;
      return c;
    }
    case 'smooth':
    default:
      // Classic smoothstep: slow in, fast middle, slow out.
      return smoothstep(c);
  }
}

// ---------------------------------------------------------------------------------------------
// Camera maneuvers (plan 102): procedural, stylized within-shot camera motion. Plain vector math
// on {x,y,z} objects only (no THREE dependency) so this is fully unit-testable headlessly.
// ---------------------------------------------------------------------------------------------

export interface ManeuverVec3 { x: number; y: number; z: number }
export interface ManeuverPose {
  position: ManeuverVec3;
  lookAt: ManeuverVec3;
  roll: number;
}

const sub = (a: ManeuverVec3, b: ManeuverVec3): ManeuverVec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const add = (a: ManeuverVec3, b: ManeuverVec3): ManeuverVec3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
const scale = (a: ManeuverVec3, s: number): ManeuverVec3 => ({ x: a.x * s, y: a.y * s, z: a.z * s });
const lerp3 = (a: ManeuverVec3, b: ManeuverVec3, t: number): ManeuverVec3 => add(a, scale(sub(b, a), t));

const safeVec3 = (v: ManeuverVec3 | undefined | null): ManeuverVec3 => ({
  x: Number.isFinite(v?.x) ? (v as ManeuverVec3).x : 0,
  y: Number.isFinite(v?.y) ? (v as ManeuverVec3).y : 0,
  z: Number.isFinite(v?.z) ? (v as ManeuverVec3).z : 0,
});

/** Quadratic Bezier between a, control and b at t in [0,1]. */
const quadBezier = (a: ManeuverVec3, control: ManeuverVec3, b: ManeuverVec3, t: number): ManeuverVec3 => {
  const u = 1 - t;
  return {
    x: u * u * a.x + 2 * u * t * control.x + t * t * b.x,
    y: u * u * a.y + 2 * u * t * control.y + t * t * b.y,
    z: u * u * a.z + 2 * u * t * control.z + t * t * b.z,
  };
};

/** Catmull-Rom spline through 4 control points at t in [0,1] (p1..p2 is the segment being drawn). */
const catmullRom = (p0: ManeuverVec3, p1: ManeuverVec3, p2: ManeuverVec3, p3: ManeuverVec3, t: number): ManeuverVec3 => {
  const t2 = t * t;
  const t3 = t2 * t;
  const axis = (a: number, b: number, c: number, d: number): number => 0.5 * (
    2 * b
    + (-a + c) * t
    + (2 * a - 5 * b + 4 * c - d) * t2
    + (-a + 3 * b - 3 * c + d) * t3
  );
  return {
    x: axis(p0.x, p1.x, p2.x, p3.x),
    y: axis(p0.y, p1.y, p2.y, p3.y),
    z: axis(p0.z, p1.z, p2.z, p3.z),
  };
};

/**
 * Computes where the camera is partway through a shot (progress 0..1, already eased), given its
 * `maneuver`. `camPos`/`lookAt` are always treated as the shot's nominal end-of-shot pose (this
 * schema stores one pose per shot, not a from/to pair), so every maneuver is built to be exact —
 * or very close — at progress 1. Each formula is a stylized approximation, documented below, in
 * the same spirit as the DoF approximation above: good enough for a sketchbook preview, not a
 * physically-simulated camera rig.
 *
 * - cut / (unrecognized): the camera snaps to camPos/lookAt for the whole shot. No motion.
 * - dolly: a straight linear move from the PREVIOUS shot's end pose to this shot's camPos/lookAt.
 *   With no previous shot, this is the same as cut (there is nothing to dolly from).
 * - arc: camPos is treated as the end of a quadratic-bezier arc from a point offset in azimuth
 *   around lookAt, with the arc's midpoint lifted above the straight line (a "swing up and in").
 * - swoop: arc, plus a brief extra downward-then-up pitch of lookAt at the midpoint of the move.
 * - orbit: the camera revolves around lookAt at the radius/height implied by camPos, `revolutions`
 *   times (default 1), in `direction` (default 'cw'); at progress 0 and 1 (for revolutions=1) it
 *   is back at camPos.
 * - spiral: orbit, plus the radius and height ramp outward/upward over the course of the move.
 * - dive: camPos with a brief downward dip ("perigee") at the midpoint of the move.
 * - recoil: a fast, small kick away from camPos that decays back to camPos by the end (a settle).
 * - sweep: position stays at camPos; lookAt instead sweeps side-to-side in azimuth around camPos.
 * - spline: Catmull-Rom through `waypoints` (falls back to a fixed camPos/lookAt pose when there
 *   are fewer than 2 waypoints — there is nothing to draw a curve through).
 */
export function interpolateManeuver(
  shot: ChoreographyShotScore,
  progress: number,
  prevShot?: ChoreographyShotScore | null,
): ManeuverPose {
  const t = clamp01(progress);
  const camPos = safeVec3(shot?.camPos);
  const lookAt = safeVec3(shot?.lookAt);
  const roll = Number.isFinite(shot?.roll) ? (shot!.roll as number) : 0;
  const maneuver: ChoreographyManeuver = shot?.maneuver || 'cut';
  const revolutions = Number.isFinite(shot?.revolutions) && (shot!.revolutions as number) !== 0 ? (shot!.revolutions as number) : 1;
  const sign = shot?.direction === 'ccw' ? 1 : -1;

  switch (maneuver) {
    case 'dolly': {
      if (!prevShot) return { position: camPos, lookAt, roll };
      const fromPos = safeVec3(prevShot.camPos);
      const fromLook = safeVec3(prevShot.lookAt);
      return { position: lerp3(fromPos, camPos, t), lookAt: lerp3(fromLook, lookAt, t), roll };
    }

    case 'arc':
    case 'swoop': {
      const rel = sub(camPos, lookAt);
      const radius = Math.hypot(rel.x, rel.z) || 0.01;
      const baseAngle = Math.atan2(rel.z, rel.x);
      const startAngle = baseAngle - Math.PI / 6; // offset 30 degrees around lookAt
      const start: ManeuverVec3 = {
        x: lookAt.x + radius * Math.cos(startAngle),
        y: camPos.y,
        z: lookAt.z + radius * Math.sin(startAngle),
      };
      const liftBoost = maneuver === 'swoop' ? 0.5 : 0.3;
      const mid = add(lerp3(start, camPos, 0.5), { x: 0, y: radius * liftBoost, z: 0 });
      const position = quadBezier(start, mid, camPos, t);
      let pitchedLookAt = lookAt;
      if (maneuver === 'swoop') {
        // A brief extra pitch at the midpoint: dip the look target down then settle back up.
        const pitchWave = Math.sin(Math.PI * t) * radius * 0.15;
        pitchedLookAt = { x: lookAt.x, y: lookAt.y - pitchWave, z: lookAt.z };
      }
      return { position, lookAt: pitchedLookAt, roll };
    }

    case 'orbit':
    case 'spiral': {
      const rel = sub(camPos, lookAt);
      const radius = Math.hypot(rel.x, rel.z) || 0.01;
      const height = rel.y;
      const baseAngle = Math.atan2(rel.z, rel.x);
      const angle = baseAngle + sign * revolutions * 2 * Math.PI * t;
      const radiusNow = maneuver === 'spiral' ? radius * (1 + 0.3 * t) : radius;
      const heightNow = maneuver === 'spiral' ? height + radius * 0.3 * t : height;
      const position: ManeuverVec3 = {
        x: lookAt.x + radiusNow * Math.cos(angle),
        y: lookAt.y + heightNow,
        z: lookAt.z + radiusNow * Math.sin(angle),
      };
      return { position, lookAt, roll };
    }

    case 'dive': {
      const rel = sub(camPos, lookAt);
      const radius = Math.hypot(rel.x, rel.z) || 0.01;
      const dipWave = Math.sin(Math.PI * t) * radius * 0.4;
      const position: ManeuverVec3 = { x: camPos.x, y: camPos.y - dipWave, z: camPos.z };
      return { position, lookAt, roll };
    }

    case 'recoil': {
      const rel = sub(camPos, lookAt);
      const radius = Math.hypot(rel.x, rel.y, rel.z) || 0.01;
      const decay = Math.exp(-5 * t) * Math.sin(10 * t) * radius * 0.12;
      const dir = radius > 0 ? scale(rel, 1 / radius) : { x: 0, y: 0, z: 1 };
      const position = add(camPos, scale(dir, decay));
      return { position, lookAt, roll };
    }

    case 'sweep': {
      const rel = sub(lookAt, camPos);
      const dist = Math.hypot(rel.x, rel.z) || 0.01;
      const baseAngle = Math.atan2(rel.z, rel.x);
      const sweepSpan = Math.PI / 6; // +/-30 degrees total sweep
      const angle = baseAngle + sign * sweepSpan * (t - 0.5);
      const sweptLookAt: ManeuverVec3 = {
        x: camPos.x + dist * Math.cos(angle),
        y: lookAt.y,
        z: camPos.z + dist * Math.sin(angle),
      };
      return { position: camPos, lookAt: sweptLookAt, roll };
    }

    case 'spline': {
      const waypoints = (shot?.waypoints || []).map(safeVec3);
      if (waypoints.length < 2) return { position: camPos, lookAt, roll };
      const segments = waypoints.length - 1;
      const scaled = t * segments;
      const segmentIndex = Math.min(segments - 1, Math.floor(scaled));
      const localT = clamp01(scaled - segmentIndex);
      const p0 = waypoints[Math.max(0, segmentIndex - 1)];
      const p1 = waypoints[segmentIndex];
      const p2 = waypoints[Math.min(waypoints.length - 1, segmentIndex + 1)];
      const p3 = waypoints[Math.min(waypoints.length - 1, segmentIndex + 2)];
      const position = catmullRom(p0, p1, p2, p3, localT);
      return { position, lookAt, roll };
    }

    case 'cut':
    default:
      return { position: camPos, lookAt, roll };
  }
}

// ---------------------------------------------------------------------------------------------
// Three.js stage renderer
// ---------------------------------------------------------------------------------------------

interface EntityVisual {
  mesh: THREE.Object3D;
  sprite: THREE.Sprite;
}

type CameraTrack = 'stage' | 'observer';
type Pov = 'scripted' | 'free' | 'stageCam';
type LabelMode = 'all' | 'cast' | 'camera' | 'off';

const fmtNum = (n: number): string => {
  if (!Number.isFinite(n)) return '0';
  const rounded = Math.round(n * 1000) / 1000;
  return String(rounded);
};

/**
 * Imperative three.js stage. Construction is defensive: if the canvas cannot give a WebGL
 * context (for example in a headless test runner), the renderer is left unset and every method
 * becomes a no-op rather than throwing, so this module can still be imported and its pure
 * functions (above) exercised without a real GPU/context.
 */
export class ChoreographyStage {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private stageCameraHelper: THREE.CameraHelper | null = null;
  private observerCameraHelper: THREE.CameraHelper | null = null;
  private dofNearPlane: THREE.Mesh | null = null;
  private dofFarPlane: THREE.Mesh | null = null;
  private rigGroup: THREE.Group | null = null;
  private entityVisuals = new Map<string, EntityVisual>();
  private score: ChoreographyScore = { entities: [], shots: [] };
  private lastTimeSec = 0;
  private grid: THREE.GridHelper | null = null;
  /** Loaded models by id. `null` while a file is being read. */
  private models = new Map<string, { source: ChoreographyModel; object: THREE.Object3D | null }>();
  /** Called when a model file cannot be drawn. */
  onModelError: ((message: string) => void) | null = null;

  // Dual-camera / POV / label-mode state (plan 102).
  private activeCameraTrack: CameraTrack = 'stage';
  private pov: Pov = 'scripted';
  private labelMode: LabelMode = 'all';

  // Hand-rolled orbit state (no OrbitControls import, per the isolation rule for this page).
  private orbitRadius = 8;
  private orbitYaw = 0.6;
  private orbitPitch = 0.5;
  private orbitTarget = new THREE.Vector3(0, 1, 0);
  private isDragging = false;
  private lastPointer = { x: 0, y: 0 };
  private resizeObserver: ResizeObserver | null = null;
  private rafHandle: number | null = null;

  private onPointerDown = (event: PointerEvent) => {
    if (this.pov !== 'free') return;
    this.isDragging = true;
    this.lastPointer = { x: event.clientX, y: event.clientY };
  };

  private onPointerMove = (event: PointerEvent) => {
    if (this.pov !== 'free') return;
    if (!this.isDragging) return;
    const dx = event.clientX - this.lastPointer.x;
    const dy = event.clientY - this.lastPointer.y;
    this.lastPointer = { x: event.clientX, y: event.clientY };
    this.orbitYaw -= dx * 0.01;
    this.orbitPitch = Math.max(-1.4, Math.min(1.4, this.orbitPitch - dy * 0.01));
    this.applyOrbitCamera();
  };

  private onPointerUp = () => {
    this.isDragging = false;
  };

  private onWheel = (event: WheelEvent) => {
    if (this.pov !== 'free') return;
    event.preventDefault();
    this.orbitRadius = Math.max(1, Math.min(60, this.orbitRadius + event.deltaY * 0.01));
    this.applyOrbitCamera();
  };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    try {
      const hasContext = typeof canvas.getContext === 'function'
        && (canvas.getContext('webgl2') || canvas.getContext('webgl'));
      if (!hasContext) return;

      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
      this.renderer.setClearColor(0x000000, 0);
      const width = canvas.clientWidth || 640;
      const height = canvas.clientHeight || 360;
      this.renderer.setSize(width, height, false);

      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(50, width / Math.max(1, height), 0.05, 500);
      this.applyOrbitCamera();

      const grid = new THREE.GridHelper(20, 20, 0x556677, 0x334455);
      this.scene.add(grid);
      this.grid = grid;
      const ambient = new THREE.AmbientLight(0xffffff, 1);
      this.scene.add(ambient);
      const key = new THREE.DirectionalLight(0xffffff, 1.6);
      key.position.set(3, 6, 4);
      this.scene.add(key);

      canvas.addEventListener('pointerdown', this.onPointerDown);
      window.addEventListener('pointermove', this.onPointerMove);
      window.addEventListener('pointerup', this.onPointerUp);
      canvas.addEventListener('wheel', this.onWheel, { passive: false });

      if (typeof ResizeObserver !== 'undefined') {
        this.resizeObserver = new ResizeObserver(() => this.handleResize());
        this.resizeObserver.observe(canvas);
      }

      this.startRenderLoop();
    } catch {
      // Headless / unavailable WebGL context: leave the stage as a no-op shell.
      this.renderer = null;
    }
  }

  private handleResize() {
    if (!this.renderer || !this.camera) return;
    const width = this.canvas.clientWidth || 640;
    const height = this.canvas.clientHeight || 360;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  private applyOrbitCamera() {
    if (!this.camera || this.pov === 'stageCam') return;
    const x = this.orbitTarget.x + this.orbitRadius * Math.cos(this.orbitPitch) * Math.sin(this.orbitYaw);
    const y = this.orbitTarget.y + this.orbitRadius * Math.sin(this.orbitPitch);
    const z = this.orbitTarget.z + this.orbitRadius * Math.cos(this.orbitPitch) * Math.cos(this.orbitYaw);
    this.camera.position.set(x, y, z);
    this.camera.lookAt(this.orbitTarget);
  }

  private startRenderLoop() {
    const tick = () => {
      if (!this.renderer || !this.scene || !this.camera) return;
      this.renderer.render(this.scene, this.camera);
      this.rafHandle = requestAnimationFrame(tick);
    };
    this.rafHandle = requestAnimationFrame(tick);
  }

  private clearEntityVisuals() {
    if (!this.scene) return;
    this.entityVisuals.forEach(({ mesh, sprite }) => {
      this.scene!.remove(mesh);
      this.scene!.remove(sprite);
      // Copies of a model share its geometry; that goes when the model goes.
      if (!mesh.userData.shared) this.disposeObject3D(mesh);
      (sprite.material as THREE.SpriteMaterial).map?.dispose();
      (sprite.material as THREE.SpriteMaterial).dispose();
    });
    this.entityVisuals.clear();
  }

  private disposeObject3D(object: THREE.Object3D) {
    object.traverse((child) => {
      const mesh = child as THREE.Mesh | THREE.LineSegments;
      if ((mesh as THREE.Mesh).geometry) (mesh as THREE.Mesh).geometry.dispose();
      const material = (mesh as THREE.Mesh).material;
      if (Array.isArray(material)) material.forEach((m) => m.dispose());
      else if (material) (material as THREE.Material).dispose();
    });
  }

  private makeLabelSprite(label: string): THREE.Sprite {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#ffffff';
      ctx.font = '28px sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 8, canvas.height / 2);
    }
    const texture = new THREE.CanvasTexture(canvas);
    const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(material);
    sprite.scale.set(1.6, 0.4, 1);
    return sprite;
  }

  /**
   * Builds the mesh for one entity, shaped by `kind` and styled by `style`/`color`. Falls back to
   * the original sphere + solid color look when kind/style/color are absent, so the shipped
   * example score renders exactly as it did before plan 102. Cosmetic only — not an attempt at a
   * realistic model of a character/prop/marker, same spirit as the rest of this sketch renderer.
   */
  private makeEntityMesh(kind: string | undefined, style: string | undefined, color: string | undefined): THREE.Object3D {
    const colorValue = color && /^#?[0-9a-fA-F]{3,8}$/.test(color) ? new THREE.Color(color) : new THREE.Color(0x4da6ff);

    let geometry: THREE.BufferGeometry;
    if (kind === 'character') {
      geometry = new THREE.CapsuleGeometry(0.18, 0.5, 4, 8);
    } else if (kind === 'prop') {
      geometry = new THREE.BoxGeometry(0.3, 0.3, 0.3);
    } else if (kind === 'marker') {
      geometry = new THREE.RingGeometry(0.15, 0.2, 16);
    } else {
      geometry = new THREE.SphereGeometry(0.2, 12, 12);
    }

    const wireframe = style === 'wireframe';
    const opacity = style === 'glass' ? 0.35 : style === 'tape' ? 0.6 : 1;
    const emissiveIntensity = style === 'glow' ? 0.6 : 0;

    if (style === 'edges') {
      const edges = new THREE.EdgesGeometry(geometry);
      const material = new THREE.LineBasicMaterial({ color: colorValue });
      return new THREE.LineSegments(edges, material);
    }

    const material = new THREE.MeshStandardMaterial({
      color: colorValue,
      wireframe,
      transparent: opacity < 1,
      opacity,
      emissive: style === 'glow' ? colorValue : 0x000000,
      emissiveIntensity,
    });
    const mesh = new THREE.Mesh(geometry, material);
    if (kind === 'marker') mesh.rotation.x = -Math.PI / 2;
    return mesh;
  }

  /** The models of the project. Files that are already loaded are kept. */
  setModels(models: ChoreographyModel[]): void {
    for (const [id, entry] of this.models) {
      if (models.includes(entry.source)) continue;
      if (entry.object) this.disposeObject3D(entry.object);
      this.models.delete(id);
    }
    if (!this.scene) return;
    models.filter((model) => !this.models.has(model.id)).forEach((model) => {
      const entry: { source: ChoreographyModel; object: THREE.Object3D | null } = { source: model, object: null };
      this.models.set(model.id, entry);
      void (async () => {
        const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
        const bytes = modelBytes(model);
        const gltf = await new GLTFLoader().parseAsync(bytes.buffer as ArrayBuffer, '');
        if (this.models.get(model.id) !== entry || !this.scene) { this.disposeObject3D(gltf.scene); return; }
        entry.object = gltf.scene;
        this.setScore(this.score);
      })().catch(() => this.onModelError?.(`The model "${model.fileName}" could not be drawn.`));
    });
    this.setScore(this.score);
  }

  /** A copy of the model on the floor, its middle at the entity, as high as `sizeM` says. Null when it is not loaded. */
  private makeModel(entity: ChoreographyScore['entities'][number]): THREE.Object3D | null {
    const source = entity.model ? this.models.get(entity.model)?.object : null;
    if (!source) return null;
    const copy = source.clone(true);
    const box = new THREE.Box3().setFromObject(copy);
    const size = box.getSize(new THREE.Vector3());
    const middle = box.getCenter(new THREE.Vector3());
    const group = new THREE.Group();
    copy.position.sub(new THREE.Vector3(middle.x, box.min.y, middle.z));
    group.add(copy);
    if (entity.sizeM && size.y > 1e-6) group.scale.setScalar(entity.sizeM / size.y);
    group.rotation.y = ((entity.turnDeg ?? 0) * Math.PI) / 180;
    group.userData.shared = true;
    return group;
  }

  /** Replaces the score and rebuilds the entity meshes. Safe to call before setTime. */
  setScore(score: ChoreographyScore): void {
    this.score = score;
    if (!this.scene) return;

    this.clearEntityVisuals();
    score.entities.forEach((entity) => {
      const mesh = this.makeModel(entity) ?? this.makeEntityMesh(entity.kind, entity.style, entity.color);
      mesh.position.set(entity.x, entity.y, entity.z);
      this.scene!.add(mesh);

      const sprite = this.makeLabelSprite(entity.label || entity.id);
      const top = mesh.userData.shared ? new THREE.Box3().setFromObject(mesh).max.y : entity.y + 0.25;
      sprite.position.set(entity.x, top + 0.25, entity.z);
      this.scene!.add(sprite);

      this.entityVisuals.set(entity.id, { mesh, sprite });
    });
    this.applyLabelVisibility();
  }

  private clearShotVisuals() {
    if (!this.scene) return;
    if (this.stageCameraHelper) {
      this.scene.remove(this.stageCameraHelper);
      this.disposeObject3D(this.stageCameraHelper);
      this.stageCameraHelper = null;
    }
    if (this.observerCameraHelper) {
      this.scene.remove(this.observerCameraHelper);
      this.disposeObject3D(this.observerCameraHelper);
      this.observerCameraHelper = null;
    }
    if (this.dofNearPlane) {
      this.scene.remove(this.dofNearPlane);
      this.dofNearPlane.geometry.dispose();
      (this.dofNearPlane.material as THREE.Material).dispose();
      this.dofNearPlane = null;
    }
    if (this.dofFarPlane) {
      this.scene.remove(this.dofFarPlane);
      this.dofFarPlane.geometry.dispose();
      (this.dofFarPlane.material as THREE.Material).dispose();
      this.dofFarPlane = null;
    }
    if (this.rigGroup) {
      this.scene.remove(this.rigGroup);
      this.disposeObject3D(this.rigGroup);
      this.rigGroup = null;
    }
  }

  private makeShotCamera(pose: ManeuverPose, focalLengthMm: number): THREE.PerspectiveCamera {
    const camera = new THREE.PerspectiveCamera(
      verticalFovDeg(focalLengthMm),
      16 / 9,
      0.1,
      50,
    );
    camera.position.set(pose.position.x, pose.position.y, pose.position.z);
    camera.lookAt(pose.lookAt.x, pose.lookAt.y, pose.lookAt.z);
    camera.rotateZ((pose.roll * Math.PI) / 180);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    return camera;
  }

  private buildRig(shot: ChoreographyShotScore, pose: ManeuverPose): THREE.Group {
    const group = new THREE.Group();
    const material = new THREE.MeshBasicMaterial({ color: 0xffcc66 });

    if (shot.rig === 'tripod') {
      const legCount = 3;
      const legHeight = Math.max(0.2, pose.position.y);
      for (let i = 0; i < legCount; i += 1) {
        const angle = (i / legCount) * Math.PI * 2;
        const legGeometry = new THREE.CylinderGeometry(0.015, 0.015, legHeight, 6);
        const leg = new THREE.Mesh(legGeometry, material);
        const footX = pose.position.x + Math.cos(angle) * 0.3;
        const footZ = pose.position.z + Math.sin(angle) * 0.3;
        leg.position.set((pose.position.x + footX) / 2, legHeight / 2, (pose.position.z + footZ) / 2);
        leg.lookAt(footX, 0, footZ);
        leg.rotateX(Math.PI / 2);
        group.add(leg);
      }
      return group;
    }

    if (shot.rig === 'track' || shot.rig === 'spline') {
      const points = shot.rig === 'spline' && shot.waypoints && shot.waypoints.length >= 2
        ? shot.waypoints
        : [pose.position, pose.position];
      const start = points[0];
      const end = points[points.length - 1];
      const length = Math.max(0.4, Math.hypot(end.x - start.x, end.z - start.z));
      const midX = (start.x + end.x) / 2;
      const midZ = (start.z + end.z) / 2;
      const angle = Math.atan2(end.z - start.z, end.x - start.x);

      [-0.08, 0.08].forEach((offset) => {
        const railGeometry = new THREE.BoxGeometry(length, 0.02, 0.02);
        const rail = new THREE.Mesh(railGeometry, material);
        rail.position.set(midX, 0.02, midZ + offset);
        rail.rotation.y = -angle;
        group.add(rail);
      });

      const cartGeometry = new THREE.BoxGeometry(0.12, 0.08, 0.16);
      const cart = new THREE.Mesh(cartGeometry, material);
      cart.position.set(pose.position.x, 0.06, pose.position.z);
      group.add(cart);
      return group;
    }

    return group;
  }

  private applyLabelVisibility() {
    const showEntityLabels = this.labelMode === 'all' || this.labelMode === 'cast';
    const showRigAndCameras = this.labelMode !== 'off';
    this.entityVisuals.forEach(({ sprite }) => {
      sprite.visible = showEntityLabels;
    });
    if (this.stageCameraHelper) this.stageCameraHelper.visible = showRigAndCameras;
    if (this.observerCameraHelper) this.observerCameraHelper.visible = showRigAndCameras;
    if (this.rigGroup) this.rigGroup.visible = showRigAndCameras;
    if (this.dofNearPlane) this.dofNearPlane.visible = showRigAndCameras;
    if (this.dofFarPlane) this.dofFarPlane.visible = showRigAndCameras;
  }

  private showContext(visible: boolean) {
    [this.stageCameraHelper, this.observerCameraHelper, this.rigGroup, this.dofNearPlane, this.dofFarPlane].forEach((object) => { if (object) object.visible = visible; });
  }

  /** Positions the camera helper(s), DoF planes and rig sketch for the shot active at timeSec. */
  setTime(timeSec: number): void {
    this.lastTimeSec = timeSec;
    if (!this.scene) return;

    this.clearShotVisuals();

    const shot = findActiveShot(this.score.shots, timeSec);
    if (!shot) return;

    const prevShot = findPreviousShot(this.score.shots, shot);
    const rawProgress = shot.durationSec > 0 ? (timeSec - shot.startSec) / shot.durationSec : 1;
    const eased = easeValue(shot.easing, clamp01(rawProgress));
    const stagePose = interpolateManeuver(shot, eased, prevShot);

    const stageCamera = this.makeShotCamera(stagePose, shot.focalLengthMm);
    this.stageCameraHelper = new THREE.CameraHelper(stageCamera);
    const stageOpacity = this.activeCameraTrack === 'stage' ? 1 : 0.4;
    (this.stageCameraHelper.material as THREE.Material).transparent = true;
    (this.stageCameraHelper.material as THREE.Material).opacity = stageOpacity;
    this.scene.add(this.stageCameraHelper);

    if (shot.observerCamera) {
      const observerPose: ManeuverPose = {
        position: shot.observerCamera.camPos,
        lookAt: shot.observerCamera.lookAt,
        roll: 0,
      };
      const observerCamera = this.makeShotCamera(observerPose, shot.observerCamera.focalLengthMm);
      this.observerCameraHelper = new THREE.CameraHelper(observerCamera);
      const observerOpacity = this.activeCameraTrack === 'observer' ? 1 : 0.4;
      (this.observerCameraHelper.material as THREE.Material).transparent = true;
      (this.observerCameraHelper.material as THREE.Material).opacity = observerOpacity;
      this.scene.add(this.observerCameraHelper);
    }

    const drivenPose = this.activeCameraTrack === 'observer' && shot.observerCamera
      ? { position: shot.observerCamera.camPos, lookAt: shot.observerCamera.lookAt, roll: 0 }
      : stagePose;
    const drivenFocal = this.activeCameraTrack === 'observer' && shot.observerCamera
      ? shot.observerCamera.focalLengthMm
      : shot.focalLengthMm;
    const drivenAperture = this.activeCameraTrack === 'observer' && shot.observerCamera
      ? shot.observerCamera.apertureStop
      : shot.apertureStop;

    const subjectDistance = Math.hypot(
      drivenPose.lookAt.x - drivenPose.position.x,
      drivenPose.lookAt.y - drivenPose.position.y,
      drivenPose.lookAt.z - drivenPose.position.z,
    ) || 4;
    const drivenCamera = this.activeCameraTrack === 'observer' && shot.observerCamera ? shot.observerCamera : shot;
    const range = focusRange(drivenFocal, drivenAperture, focusAt(drivenCamera, clamp01(rawProgress), subjectDistance));

    const direction = new THREE.Vector3(
      drivenPose.lookAt.x - drivenPose.position.x,
      drivenPose.lookAt.y - drivenPose.position.y,
      drivenPose.lookAt.z - drivenPose.position.z,
    ).normalize();
    const positionVec = new THREE.Vector3(drivenPose.position.x, drivenPose.position.y, drivenPose.position.z);

    const makePlane = (distance: number, color: number) => {
      const geometry = new THREE.PlaneGeometry(3, 2);
      const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.18, side: THREE.DoubleSide });
      const plane = new THREE.Mesh(geometry, material);
      const point = positionVec.clone().add(direction.clone().multiplyScalar(distance));
      plane.position.copy(point);
      plane.lookAt(positionVec);
      return plane;
    };

    this.dofNearPlane = makePlane(range.nearM, 0x66ccff);
    this.scene.add(this.dofNearPlane);
    // No far plane when everything behind the focus is sharp.
    if (range.farM <= 100) {
      this.dofFarPlane = makePlane(range.farM, 0xff9966);
      this.scene.add(this.dofFarPlane);
    }

    if (shot.rig) {
      this.rigGroup = this.buildRig(shot, stagePose);
      this.scene.add(this.rigGroup);
    }

    this.applyLabelVisibility();

    if (this.pov === 'stageCam' && this.camera) {
      this.camera.position.set(drivenPose.position.x, drivenPose.position.y, drivenPose.position.z);
      this.camera.lookAt(drivenPose.lookAt.x, drivenPose.lookAt.y, drivenPose.lookAt.z);
      this.camera.rotateZ((drivenPose.roll * Math.PI) / 180);
      this.camera.fov = verticalFovDeg(drivenFocal);
      this.camera.updateProjectionMatrix();
      // Seen through the lens, the drawn camera and its planes would only be in the way.
      this.showContext(false);
    }
  }

  /**
   * Sets which camera mode drives the MAIN rendered camera:
   * - 'scripted' (default): the main camera is the free-orbit camera; the active shot's computed
   *   pose is shown only via the CameraHelper/DoF-planes/rig context geometry (today's behavior).
   * - 'free': same main-camera behavior as 'scripted', but is the mode name under which pointer
   *   drag / wheel orbiting is live (see onPointerMove/onWheel above, gated on `pov === 'free'`).
   *   In 'scripted' and 'stageCam' those handlers are no-ops, so the view holds still.
   * - 'stageCam': the main rendered camera itself becomes the active shot's stage camera pose (a
   *   first-person "what the stage camera sees" view) with that shot's lens. The drawn cameras, focus
   *   planes and rig are hidden then.
   */
  setPOV(mode: Pov): void {
    this.pov = mode;
    if (mode !== 'stageCam') {
      if (this.camera) { this.camera.fov = 50; this.camera.updateProjectionMatrix(); }
      this.applyOrbitCamera();
    }
    this.setTime(this.lastTimeSec);
  }

  /** Only meaningful in 'free' POV: repositions the orbit camera to a standard angle. */
  snapAngle(preset: 'top' | 'iso' | 'front' | 'side'): void {
    if (preset === 'top') {
      this.orbitPitch = 1.5;
      this.orbitYaw = 0;
    } else if (preset === 'iso') {
      this.orbitPitch = 0.6;
      this.orbitYaw = Math.PI / 4;
    } else if (preset === 'front') {
      this.orbitPitch = 0;
      this.orbitYaw = 0;
    } else if (preset === 'side') {
      this.orbitPitch = 0;
      this.orbitYaw = Math.PI / 2;
    }
    this.applyOrbitCamera();
  }

  /**
   * Returns the active shot's camera for `track` at `timeSec`, formatted as a short multi-line
   * text snippet in roughly the same DSL style as the score format, so a teammate's UI can put it
   * in a "Copy" button. Returns '' if there is no active shot, or that track is absent for it.
   */
  getTelemetryText(timeSec: number, track: CameraTrack): string {
    const shot = findActiveShot(this.score.shots, timeSec);
    if (!shot) return '';

    if (track === 'observer') {
      if (!shot.observerCamera) return '';
      const oc = shot.observerCamera;
      return [
        `cam ${fmtNum(oc.camPos.x)} ${fmtNum(oc.camPos.y)} ${fmtNum(oc.camPos.z)}`,
        `lookAt ${fmtNum(oc.lookAt.x)} ${fmtNum(oc.lookAt.y)} ${fmtNum(oc.lookAt.z)}`,
        `focal ${fmtNum(oc.focalLengthMm)}`,
        `aperture ${fmtNum(oc.apertureStop)}`,
      ].join('\n');
    }

    const prevShot = findPreviousShot(this.score.shots, shot);
    const rawProgress = shot.durationSec > 0 ? (timeSec - shot.startSec) / shot.durationSec : 1;
    const eased = easeValue(shot.easing, clamp01(rawProgress));
    const pose = interpolateManeuver(shot, eased, prevShot);
    return [
      `cam ${fmtNum(pose.position.x)} ${fmtNum(pose.position.y)} ${fmtNum(pose.position.z)}`,
      `lookAt ${fmtNum(pose.lookAt.x)} ${fmtNum(pose.lookAt.y)} ${fmtNum(pose.lookAt.z)}`,
      `focal ${fmtNum(shot.focalLengthMm)}`,
      `aperture ${fmtNum(shot.apertureStop)}`,
      ...(shot.focusM !== undefined ? [`focus ${fmtNum(focusAt(shot, clamp01(rawProgress), 0))}`] : []),
    ].join('\n');
  }

  /**
   * Controls which camera's CameraHelper/DoF-planes/rig are shown as the "active, driven" camera
   * at the current time: the active track is drawn at full opacity, the other (if present) at
   * about 40%. Re-applies immediately by re-running setTime at the last-known time.
   */
  setActiveCameraTrack(track: CameraTrack): void {
    this.activeCameraTrack = track;
    this.setTime(this.lastTimeSec);
  }

  /** Controls whether entity label sprites are shown, and/or rig/camera context geometry. */
  setLabelMode(mode: LabelMode): void {
    this.labelMode = mode;
    this.applyLabelVisibility();
    if (this.pov === 'stageCam') this.showContext(false);
  }

  /** Returns a PNG data URL snapshot of the canvas, or '' if there is no renderer. */
  exportFrameDataURL(): string {
    if (!this.renderer || !this.scene || !this.camera) return '';
    try {
      // The browser empties the drawing after it was shown, so draw it again right before it is read.
      this.renderer.render(this.scene, this.camera);
      return this.canvas.toDataURL('image/png');
    } catch {
      return '';
    }
  }

  /** What the camera of the shot at `timeSec` sees, as a clean picture without labels, grid or drawn cameras. '' without WebGL. */
  captureShot(timeSec: number, width = 960, height = 540): string {
    if (!this.renderer || !this.scene || !this.camera) return '';
    const before = { pov: this.pov, label: this.labelMode, track: this.activeCameraTrack, time: this.lastTimeSec, ratio: this.renderer.getPixelRatio() };
    try {
      this.labelMode = 'off';
      this.activeCameraTrack = 'stage';
      this.pov = 'stageCam';
      this.renderer.setPixelRatio(1);
      this.renderer.setSize(width, height, false);
      this.renderer.setClearColor(0x20262c, 1);
      this.camera.aspect = width / height;
      if (this.grid) this.grid.visible = false;
      this.setTime(timeSec);
      return this.exportFrameDataURL();
    } finally {
      if (this.grid) this.grid.visible = true;
      this.labelMode = before.label;
      this.activeCameraTrack = before.track;
      this.renderer.setPixelRatio(before.ratio);
      this.renderer.setClearColor(0x000000, 0);
      this.handleResize();
      this.lastTimeSec = before.time;
      this.setPOV(before.pov);
    }
  }

  /** Frees every three.js resource this stage created and stops the render loop. Safe to call twice. */
  dispose(): void {
    if (this.rafHandle !== null) {
      cancelAnimationFrame(this.rafHandle);
      this.rafHandle = null;
    }
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('wheel', this.onWheel);

    this.clearEntityVisuals();
    this.clearShotVisuals();
    this.models.forEach(({ object }) => { if (object) this.disposeObject3D(object); });
    this.models.clear();
    this.renderer?.dispose();
    this.renderer = null;
    this.scene = null;
    this.camera = null;
  }
}
