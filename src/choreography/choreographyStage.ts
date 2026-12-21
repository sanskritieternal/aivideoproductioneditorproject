/**
 * Choreography Sketchbook — a plain `three` imperative renderer for the score's 3D view.
 *
 * Deliberately NOT a React component, so the pure math (depth-of-field plane distances, camera
 * interpolation) can be unit-tested headlessly, and so the WebGL-touching class stays out of
 * React's render lifecycle. Only the plain `three` npm package is used — no Scene Map / 3D Previs
 * helper code, no new dependency, and orbit is hand-rolled (no OrbitControls import) per the
 * isolation rule for this page.
 *
 * Active-shot rule (v1, documented per the brief): at a given time t, the "active" shot is the
 * last shot whose [startSec, startSec + durationSec) window contains t, or — before the first
 * shot starts or after the last shot ends — the nearest shot in time. This is a hard cut per
 * shot, not a smooth interpolation between shots; a sketchbook does not need to ease between
 * cameras to be useful, and a hard cut matches "the active shot at time t" closer to how the
 * shot list itself will be read.
 */

import * as THREE from 'three';
import type { ChoreographyScore, ChoreographyShotScore } from './types.ts';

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

/** Total length of the score: the latest shot end, or 0 when there are no shots. */
export function getScoreDurationSec(score: ChoreographyScore): number {
  return (score.shots || []).reduce((max, shot) => Math.max(max, shot.startSec + shot.durationSec), 0);
}

/**
 * Depth-of-field near/far plane distances from the camera, approximated from the aperture f-stop.
 *
 * Simplification (documented, not physically exact): a real circle-of-confusion calculation needs
 * the focal length, the subject distance and a sensor-size constant together; for a sketchbook we
 * only have the f-stop and the focal length, so we approximate the *total* depth of field band as
 * inversely proportional to the f-stop and directly proportional to the square of the focal length
 * (longer lenses and wider apertures both narrow the band), centred on a fixed assumed subject
 * distance. This gives a visibly tighter band for f/1.8 than for f/16, which is all this sketch
 * view needs to show — it is not a substitute for a real depth-of-field calculator.
 */
export function computeDofPlaneDistances(focalLengthMm: number, apertureStop: number, subjectDistance = 4): { nearDistance: number; farDistance: number } {
  const focal = Number.isFinite(focalLengthMm) && focalLengthMm > 0 ? focalLengthMm : 35;
  const aperture = Number.isFinite(apertureStop) && apertureStop > 0 ? apertureStop : 4;
  const focalFactor = (focal / 35) * (focal / 35);
  // Half-band width grows with f-stop (narrower aperture => deeper focus) and shrinks with focal length.
  const halfBand = Math.max(0.05, (aperture / focalFactor) * 0.35);
  const nearDistance = Math.max(0.05, subjectDistance - halfBand);
  const farDistance = subjectDistance + halfBand;
  return { nearDistance, farDistance };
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

interface EntityVisual {
  mesh: THREE.Mesh;
  sprite: THREE.Sprite;
}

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
  private cameraHelper: THREE.CameraHelper | null = null;
  private dofNearPlane: THREE.Mesh | null = null;
  private dofFarPlane: THREE.Mesh | null = null;
  private entityVisuals = new Map<string, EntityVisual>();
  private score: ChoreographyScore = { entities: [], shots: [] };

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
    this.isDragging = true;
    this.lastPointer = { x: event.clientX, y: event.clientY };
  };

  private onPointerMove = (event: PointerEvent) => {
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
      const ambient = new THREE.AmbientLight(0xffffff, 1);
      this.scene.add(ambient);

      this.cameraHelper = null;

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
    if (!this.camera) return;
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
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      (sprite.material as THREE.SpriteMaterial).map?.dispose();
      (sprite.material as THREE.SpriteMaterial).dispose();
    });
    this.entityVisuals.clear();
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

  /** Replaces the score and rebuilds the entity meshes. Safe to call before setTime. */
  setScore(score: ChoreographyScore): void {
    this.score = score;
    if (!this.scene) return;

    this.clearEntityVisuals();
    score.entities.forEach((entity) => {
      const geometry = new THREE.SphereGeometry(0.2, 12, 12);
      const material = new THREE.MeshBasicMaterial({ color: 0x4da6ff });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(entity.x, entity.y, entity.z);
      this.scene!.add(mesh);

      const sprite = this.makeLabelSprite(entity.label || entity.id);
      sprite.position.set(entity.x, entity.y + 0.5, entity.z);
      this.scene!.add(sprite);

      this.entityVisuals.set(entity.id, { mesh, sprite });
    });
  }

  /** Positions the camera helper and DoF planes for the shot active at timeSec. */
  setTime(timeSec: number): void {
    if (!this.scene) return;

    if (this.cameraHelper) {
      this.scene.remove(this.cameraHelper);
      this.cameraHelper = null;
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

    const shot = findActiveShot(this.score.shots, timeSec);
    if (!shot) return;

    const shotCamera = new THREE.PerspectiveCamera(
      2 * Math.atan(12 / shot.focalLengthMm) * (180 / Math.PI),
      16 / 9,
      0.1,
      50,
    );
    shotCamera.position.set(shot.camPos.x, shot.camPos.y, shot.camPos.z);
    shotCamera.lookAt(shot.lookAt.x, shot.lookAt.y, shot.lookAt.z);
    shotCamera.updateProjectionMatrix();
    shotCamera.updateMatrixWorld(true);

    this.cameraHelper = new THREE.CameraHelper(shotCamera);
    this.scene.add(this.cameraHelper);

    const subjectDistance = shotCamera.position.distanceTo(
      new THREE.Vector3(shot.lookAt.x, shot.lookAt.y, shot.lookAt.z),
    ) || 4;
    const { nearDistance, farDistance } = computeDofPlaneDistances(shot.focalLengthMm, shot.apertureStop, subjectDistance);

    const direction = new THREE.Vector3(shot.lookAt.x, shot.lookAt.y, shot.lookAt.z)
      .sub(shotCamera.position)
      .normalize();

    const makePlane = (distance: number, color: number) => {
      const geometry = new THREE.PlaneGeometry(3, 2);
      const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.18, side: THREE.DoubleSide });
      const plane = new THREE.Mesh(geometry, material);
      const point = shotCamera.position.clone().add(direction.clone().multiplyScalar(distance));
      plane.position.copy(point);
      plane.lookAt(shotCamera.position);
      return plane;
    };

    this.dofNearPlane = makePlane(nearDistance, 0x66ccff);
    this.dofFarPlane = makePlane(farDistance, 0xff9966);
    this.scene.add(this.dofNearPlane);
    this.scene.add(this.dofFarPlane);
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
    if (this.cameraHelper) this.scene?.remove(this.cameraHelper);
    if (this.dofNearPlane) {
      this.scene?.remove(this.dofNearPlane);
      this.dofNearPlane.geometry.dispose();
      (this.dofNearPlane.material as THREE.Material).dispose();
    }
    if (this.dofFarPlane) {
      this.scene?.remove(this.dofFarPlane);
      this.dofFarPlane.geometry.dispose();
      (this.dofFarPlane.material as THREE.Material).dispose();
    }
    this.renderer?.dispose();
    this.renderer = null;
    this.scene = null;
    this.camera = null;
  }
}
