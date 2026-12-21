/**
 * Choreography Sketchbook — "choreography as code" score format, parser and serializer.
 *
 * Pure and framework-free. Never throws: a bad line is recorded as a human-readable error
 * (with its 1-based line number) and skipped, and parsing continues with the rest of the text.
 *
 * Format (a simple line-based DSL, not real YAML — easier to hand-write and hand-parse than
 * YAML while staying human-typeable):
 *
 *   entity <id> <x> <y> <z> [label words...]
 *   shot <id> [label words...]
 *     cam <x> <y> <z>
 *     lookAt <x> <y> <z>
 *     focal <mm>
 *     aperture <fstop>
 *     time <startSec> <durationSec>
 *
 * - Leading/trailing whitespace and indentation are ignored; indentation is cosmetic only.
 * - Blank lines are ignored.
 * - A line starting with `#` is a comment and is ignored.
 * - A `cam` / `lookAt` / `focal` / `aperture` / `time` line applies to the most recently started
 *   `shot` line. One outside any `shot` is an error for that line (skipped).
 * - An `entity` or `shot` line with too few / non-numeric numbers is an error for that line (skipped)
 *   and does not start a new entity/shot, so following sub-fields still fail with a clear reason.
 */

import type { ShotPrompt } from '../types.ts';
import type { ChoreographyEntity, ChoreographyScore, ChoreographyShotScore } from './types.ts';

interface ParseResult {
  score: ChoreographyScore;
  errors: string[];
}

const isFiniteNumber = (value: string | undefined): boolean => !!value && value.trim() !== '' && Number.isFinite(Number(value));

const toNumber = (value: string): number => Number(value);

/** Splits a line into whitespace-separated tokens, keeping it simple (no quoting support). */
const tokenize = (line: string): string[] => line.trim().split(/\s+/).filter(Boolean);

export function parseScore(text: string): ParseResult {
  const entities: ChoreographyEntity[] = [];
  const shots: ChoreographyShotScore[] = [];
  const errors: string[] = [];

  let currentShot: ChoreographyShotScore | null = null;
  let autoEntityIndex = 0;
  let autoShotIndex = 0;

  const lines = text.split(/\r\n|\r|\n/);

  lines.forEach((rawLine, index) => {
    const lineNo = index + 1;
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) return;

    const tokens = tokenize(line);
    const keyword = tokens[0]?.toLowerCase();

    if (keyword === 'entity') {
      const id = tokens[1];
      const [xs, ys, zs] = [tokens[2], tokens[3], tokens[4]];
      if (!id) {
        errors.push(`Line ${lineNo}: "entity" needs a name, for example "entity hero 0 0 0".`);
        return;
      }
      if (!isFiniteNumber(xs) || !isFiniteNumber(ys) || !isFiniteNumber(zs)) {
        errors.push(`Line ${lineNo}: "entity ${id}" needs three numbers for x, y, z, for example "entity ${id} 0 0 0".`);
        return;
      }
      const label = tokens.slice(5).join(' ') || id;
      entities.push({ id, label, x: toNumber(xs), y: toNumber(ys), z: toNumber(zs) });
      currentShot = null;
      return;
    }

    if (keyword === 'shot') {
      const id = tokens[1] || `shot_${++autoShotIndex}`;
      const label = tokens.slice(2).join(' ') || undefined;
      currentShot = {
        id,
        label,
        camPos: { x: 0, y: 1.6, z: 5 },
        lookAt: { x: 0, y: 0, z: 0 },
        focalLengthMm: 35,
        apertureStop: 4,
        startSec: 0,
        durationSec: 3,
      };
      shots.push(currentShot);
      return;
    }

    if (keyword === 'cam' || keyword === 'lookat') {
      if (!currentShot) {
        errors.push(`Line ${lineNo}: "${tokens[0]}" with no "shot" line above it; this line is skipped.`);
        return;
      }
      const [xs, ys, zs] = [tokens[1], tokens[2], tokens[3]];
      if (!isFiniteNumber(xs) || !isFiniteNumber(ys) || !isFiniteNumber(zs)) {
        errors.push(`Line ${lineNo}: "${tokens[0]}" needs three numbers for x, y, z.`);
        return;
      }
      const point = { x: toNumber(xs), y: toNumber(ys), z: toNumber(zs) };
      if (keyword === 'cam') currentShot.camPos = point;
      else currentShot.lookAt = point;
      return;
    }

    if (keyword === 'focal' || keyword === 'aperture' || keyword === 'time') {
      if (!currentShot) {
        errors.push(`Line ${lineNo}: "${tokens[0]}" with no "shot" line above it; this line is skipped.`);
        return;
      }
      if (keyword === 'focal') {
        if (!isFiniteNumber(tokens[1])) {
          errors.push(`Line ${lineNo}: "focal" needs one number, the focal length in mm.`);
          return;
        }
        currentShot.focalLengthMm = toNumber(tokens[1]);
        return;
      }
      if (keyword === 'aperture') {
        if (!isFiniteNumber(tokens[1])) {
          errors.push(`Line ${lineNo}: "aperture" needs one number, the f-stop.`);
          return;
        }
        currentShot.apertureStop = toNumber(tokens[1]);
        return;
      }
      // time
      if (!isFiniteNumber(tokens[1]) || !isFiniteNumber(tokens[2])) {
        errors.push(`Line ${lineNo}: "time" needs two numbers, the start second and the duration in seconds.`);
        return;
      }
      currentShot.startSec = toNumber(tokens[1]);
      currentShot.durationSec = toNumber(tokens[2]);
      return;
    }

    errors.push(`Line ${lineNo}: "${tokens[0]}" is not a word this score understands; this line is skipped.`);
  });

  // autoEntityIndex is reserved for future unnamed-entity support; referenced here so it is not
  // flagged as unused while keeping the simple id scheme above readable.
  void autoEntityIndex;

  return { score: { entities, shots }, errors };
}

const fmt = (n: number): string => {
  if (!Number.isFinite(n)) return '0';
  // Keep round numbers short, but don't lose precision on the rest.
  const rounded = Math.round(n * 1000) / 1000;
  return String(rounded);
};

export function serializeScore(score: ChoreographyScore): string {
  const lines: string[] = [];

  score.entities.forEach((entity) => {
    const labelPart = entity.label && entity.label !== entity.id ? ` ${entity.label}` : '';
    lines.push(`entity ${entity.id} ${fmt(entity.x)} ${fmt(entity.y)} ${fmt(entity.z)}${labelPart}`);
  });

  if (score.entities.length > 0 && score.shots.length > 0) lines.push('');

  score.shots.forEach((shot, index) => {
    const labelPart = shot.label ? ` ${shot.label}` : '';
    lines.push(`shot ${shot.id}${labelPart}`);
    lines.push(`  cam ${fmt(shot.camPos.x)} ${fmt(shot.camPos.y)} ${fmt(shot.camPos.z)}`);
    lines.push(`  lookAt ${fmt(shot.lookAt.x)} ${fmt(shot.lookAt.y)} ${fmt(shot.lookAt.z)}`);
    lines.push(`  focal ${fmt(shot.focalLengthMm)}`);
    lines.push(`  aperture ${fmt(shot.apertureStop)}`);
    lines.push(`  time ${fmt(shot.startSec)} ${fmt(shot.durationSec)}`);
    if (index < score.shots.length - 1) lines.push('');
  });

  return lines.join('\n') + (lines.length > 0 ? '\n' : '');
}

/**
 * One-way import from the Storyboard's shots into a fresh choreography score. Read-only: this
 * never writes back to shotPrompts. Uses whatever of cameraAngle / cameraYaw / cameraPitch /
 * focalLengthMm / apertureStop / shotLabel / shot (number) / clipSeconds is present on each shot;
 * everything else falls back to a simple default so the import never throws.
 *
 * Camera placement is a coarse approximation, not a real reconstruction of the shot: yaw/pitch
 * (degrees) are turned into a camera position on a fixed-radius circle around the origin, aimed
 * back at the origin, purely so the imported shots are visibly distinct from one another on the
 * stage. This is a sketchbook starting point for the user to adjust, not a precise previs.
 */
export function importFromShotPrompts(shotPrompts: ShotPrompt[]): ChoreographyScore {
  const RADIUS = 4;
  let cursor = 0;

  const shots: ChoreographyShotScore[] = (shotPrompts || []).map((prompt, index) => {
    const yawDeg = typeof prompt?.cameraYaw === 'number' && Number.isFinite(prompt.cameraYaw) ? prompt.cameraYaw : 0;
    const pitchDeg = typeof prompt?.cameraPitch === 'number' && Number.isFinite(prompt.cameraPitch) ? prompt.cameraPitch : 0;
    const yawRad = (yawDeg * Math.PI) / 180;
    const pitchRad = (pitchDeg * Math.PI) / 180;

    const camPos = {
      x: Math.round(RADIUS * Math.sin(yawRad) * 100) / 100,
      y: Math.round((1.6 + RADIUS * Math.sin(pitchRad)) * 100) / 100,
      z: Math.round(RADIUS * Math.cos(yawRad) * 100) / 100,
    };

    const focalLengthMm = typeof prompt?.focalLengthMm === 'number' && Number.isFinite(prompt.focalLengthMm)
      ? prompt.focalLengthMm
      : 35;
    const apertureStop = typeof prompt?.apertureStop === 'number' && Number.isFinite(prompt.apertureStop)
      ? prompt.apertureStop
      : 4;
    const durationSec = typeof prompt?.clipSeconds === 'number' && Number.isFinite(prompt.clipSeconds) && prompt.clipSeconds > 0
      ? prompt.clipSeconds
      : 4;

    const startSec = cursor;
    cursor += durationSec;

    const labelParts = [
      prompt?.shotLabel || (typeof prompt?.shot === 'number' ? `Shot ${prompt.shot}` : undefined),
      prompt?.cameraAngle || undefined,
    ].filter(Boolean);

    return {
      id: prompt?.shotId || `shot_${index + 1}`,
      label: labelParts.join(' – ') || undefined,
      camPos,
      lookAt: { x: 0, y: 1, z: 0 },
      focalLengthMm,
      apertureStop,
      startSec,
      durationSec,
    };
  });

  return { entities: [{ id: 'subject', label: 'Subject', x: 0, y: 0, z: 0 }], shots };
}
