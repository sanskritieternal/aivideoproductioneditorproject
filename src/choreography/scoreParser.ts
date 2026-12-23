/**
 * Choreography Sketchbook — "choreography as code" score format, parser and serializer.
 *
 * Pure and framework-free. Never throws: a bad line is recorded as a human-readable error
 * (with its 1-based line number) and skipped, and parsing continues with the rest of the text.
 *
 * Format (a simple line-based DSL, not real YAML — easier to hand-write and hand-parse than
 * YAML while staying human-typeable):
 *
 *   entity <id> <x> <y> <z> [label words...] [kind=character|prop|marker] [style=<word>] [color=#rrggbb]
 *          [model=<word>] [size=<metres high>] [turn=<deg>]
 *   shot <id> [label words...]
 *     cam <x> <y> <z>
 *     lookAt <x> <y> <z>
 *     focal <mm>
 *     aperture <fstop>
 *     focus <metres> [<metres at the end>]   (absent: the look-at point is sharp)
 *     time <startSec> <durationSec>
 *     maneuver <cut|dolly|arc|swoop|orbit|sweep|spiral|dive|recoil|spline>
 *     easing <linear|smooth|easeIn|easeOut|cruise|accel|deccel|expo|pop>
 *     roll <deg>
 *     revolutions <n>
 *     direction <cw|ccw>
 *     waypoint <x> <y> <z>        (repeatable; each occurrence appends a waypoint)
 *     rig <tripod|track|spline>
 *     observer                    (no arguments; the cam/lookAt/focal/aperture lines that follow,
 *                                   up to the next shot/entity line or end of text, set up a second,
 *                                   independent "observer" camera for this shot instead of the
 *                                   stage camera)
 *
 * - Leading/trailing whitespace and indentation are ignored; indentation is cosmetic only.
 * - Blank lines are ignored.
 * - A line starting with `#` is a comment and is ignored.
 * - A `cam` / `lookAt` / `focal` / `aperture` / `time` line applies to the most recently started
 *   `shot` line (or, after an `observer` line, to that shot's observer camera instead). One
 *   outside any `shot` is an error for that line (skipped).
 * - An `entity` or `shot` line with too few / non-numeric numbers is an error for that line (skipped)
 *   and does not start a new entity/shot, so following sub-fields still fail with a clear reason.
 * - `maneuver` / `easing` / `direction` / `rig` with an unrecognized word are an error for that
 *   line (skipped), not a silent default — a silently-ignored typo would be worse than an error.
 */

import type { ShotPrompt } from '../types.ts';
import type {
  ChoreographyDirection,
  ChoreographyEasing,
  ChoreographyEntity,
  ChoreographyEntityKind,
  ChoreographyManeuver,
  ChoreographyRig,
  ChoreographyScore,
  ChoreographyShotScore,
} from './types.ts';

interface ParseResult {
  score: ChoreographyScore;
  errors: string[];
}

const isFiniteNumber = (value: string | undefined): boolean => !!value && value.trim() !== '' && Number.isFinite(Number(value));

const toNumber = (value: string): number => Number(value);

/** Splits a line into whitespace-separated tokens, keeping it simple (no quoting support). */
const tokenize = (line: string): string[] => line.trim().split(/\s+/).filter(Boolean);

const MANEUVERS: ChoreographyManeuver[] = ['cut', 'dolly', 'arc', 'swoop', 'orbit', 'sweep', 'spiral', 'dive', 'recoil', 'spline'];
const EASINGS: ChoreographyEasing[] = ['linear', 'smooth', 'easeIn', 'easeOut', 'cruise', 'accel', 'deccel', 'expo', 'pop'];
const DIRECTIONS: ChoreographyDirection[] = ['cw', 'ccw'];
const RIGS: ChoreographyRig[] = ['tripod', 'track', 'spline'];
const ENTITY_KINDS: ChoreographyEntityKind[] = ['character', 'prop', 'marker'];

export function parseScore(text: string): ParseResult {
  const entities: ChoreographyEntity[] = [];
  const shots: ChoreographyShotScore[] = [];
  const errors: string[] = [];

  let currentShot: ChoreographyShotScore | null = null;
  let inObserverBlock = false;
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
      currentShot = null;
      inObserverBlock = false;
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

      const rest = tokens.slice(5);
      const labelTokens: string[] = [];
      let kind: ChoreographyEntityKind | undefined;
      let style: string | undefined;
      let color: string | undefined;
      let badKindValue: string | null = null;
      let model: string | undefined;
      let sizeM: number | undefined;
      let turnDeg: number | undefined;
      let badNumber: string | null = null;

      rest.forEach((tok) => {
        const match = /^([a-zA-Z]+)=(.+)$/.exec(tok);
        if (!match) {
          labelTokens.push(tok);
          return;
        }
        const key = match[1].toLowerCase();
        const value = match[2];
        if (key === 'kind') {
          if (ENTITY_KINDS.includes(value as ChoreographyEntityKind)) kind = value as ChoreographyEntityKind;
          else badKindValue = value;
        } else if (key === 'style') {
          style = value;
        } else if (key === 'color') {
          color = value;
        } else if (key === 'model') {
          model = value;
        } else if (key === 'size' && model) {
          if (isFiniteNumber(value) && Number(value) > 0) sizeM = Number(value); else badNumber = tok;
        } else if (key === 'turn' && model) {
          if (isFiniteNumber(value)) turnDeg = Number(value); else badNumber = tok;
        } else {
          // Not a key this score understands; treat it as part of the label rather than erroring,
          // since a free-text label is allowed to contain an "=" character.
          labelTokens.push(tok);
        }
      });

      if (badKindValue !== null) {
        errors.push(`Line ${lineNo}: "kind=${badKindValue}" is not one of ${ENTITY_KINDS.join(', ')}; this line is skipped.`);
        return;
      }

      if (badNumber !== null) {
        errors.push(`Line ${lineNo}: "${badNumber}" needs a number, for example "size=1.8" or "turn=90"; this line is skipped.`);
        return;
      }

      const label = labelTokens.join(' ') || id;
      const entity: ChoreographyEntity = { id, label, x: toNumber(xs), y: toNumber(ys), z: toNumber(zs) };
      if (kind) entity.kind = kind;
      if (style !== undefined) entity.style = style;
      if (color !== undefined) entity.color = color;
      if (model !== undefined) entity.model = model;
      if (sizeM !== undefined) entity.sizeM = sizeM;
      if (turnDeg !== undefined) entity.turnDeg = turnDeg;
      entities.push(entity);
      return;
    }

    if (keyword === 'shot') {
      inObserverBlock = false;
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

    if (keyword === 'observer') {
      if (!currentShot) {
        errors.push(`Line ${lineNo}: "observer" with no "shot" line above it; this line is skipped.`);
        return;
      }
      if (tokens.length > 1) {
        errors.push(`Line ${lineNo}: "observer" takes no arguments; this line is skipped.`);
        return;
      }
      inObserverBlock = true;
      if (!currentShot.observerCamera) {
        currentShot.observerCamera = {
          camPos: { x: 0, y: 1.6, z: 5 },
          lookAt: { x: 0, y: 0, z: 0 },
          focalLengthMm: 35,
          apertureStop: 4,
        };
      }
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
      const target = inObserverBlock && currentShot.observerCamera ? currentShot.observerCamera : currentShot;
      if (keyword === 'cam') target.camPos = point;
      else target.lookAt = point;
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
        const target = inObserverBlock && currentShot.observerCamera ? currentShot.observerCamera : currentShot;
        target.focalLengthMm = toNumber(tokens[1]);
        return;
      }
      if (keyword === 'aperture') {
        if (!isFiniteNumber(tokens[1])) {
          errors.push(`Line ${lineNo}: "aperture" needs one number, the f-stop.`);
          return;
        }
        const target = inObserverBlock && currentShot.observerCamera ? currentShot.observerCamera : currentShot;
        target.apertureStop = toNumber(tokens[1]);
        return;
      }
      // time: always shot-level, even inside an observer block (shots have one time window).
      if (!isFiniteNumber(tokens[1]) || !isFiniteNumber(tokens[2])) {
        errors.push(`Line ${lineNo}: "time" needs two numbers, the start second and the duration in seconds.`);
        return;
      }
      currentShot.startSec = toNumber(tokens[1]);
      currentShot.durationSec = toNumber(tokens[2]);
      return;
    }

    if (keyword === 'focus') {
      if (!currentShot) {
        errors.push(`Line ${lineNo}: "focus" with no "shot" line above it; this line is skipped.`);
        return;
      }
      const good = (value: string | undefined) => isFiniteNumber(value) && Number(value) > 0;
      if (!good(tokens[1]) || (tokens[2] !== undefined && !good(tokens[2]))) {
        errors.push(`Line ${lineNo}: "focus" needs one distance in metres, or two for a focus pull, for example "focus 2 4".`);
        return;
      }
      const target = inObserverBlock && currentShot.observerCamera ? currentShot.observerCamera : currentShot;
      target.focusM = toNumber(tokens[1]);
      if (tokens[2] !== undefined) target.focusToM = toNumber(tokens[2]);
      else delete target.focusToM;
      return;
    }

    if (keyword === 'maneuver') {
      if (!currentShot) {
        errors.push(`Line ${lineNo}: "maneuver" with no "shot" line above it; this line is skipped.`);
        return;
      }
      const value = tokens[1];
      if (!value || !MANEUVERS.includes(value as ChoreographyManeuver)) {
        errors.push(`Line ${lineNo}: "maneuver" needs one of ${MANEUVERS.join(', ')}.`);
        return;
      }
      currentShot.maneuver = value as ChoreographyManeuver;
      return;
    }

    if (keyword === 'easing') {
      if (!currentShot) {
        errors.push(`Line ${lineNo}: "easing" with no "shot" line above it; this line is skipped.`);
        return;
      }
      const value = tokens[1];
      if (!value || !EASINGS.includes(value as ChoreographyEasing)) {
        errors.push(`Line ${lineNo}: "easing" needs one of ${EASINGS.join(', ')}.`);
        return;
      }
      currentShot.easing = value as ChoreographyEasing;
      return;
    }

    if (keyword === 'direction') {
      if (!currentShot) {
        errors.push(`Line ${lineNo}: "direction" with no "shot" line above it; this line is skipped.`);
        return;
      }
      const value = tokens[1]?.toLowerCase();
      if (!value || !DIRECTIONS.includes(value as ChoreographyDirection)) {
        errors.push(`Line ${lineNo}: "direction" needs one of ${DIRECTIONS.join(', ')}.`);
        return;
      }
      currentShot.direction = value as ChoreographyDirection;
      return;
    }

    if (keyword === 'rig') {
      if (!currentShot) {
        errors.push(`Line ${lineNo}: "rig" with no "shot" line above it; this line is skipped.`);
        return;
      }
      const value = tokens[1];
      if (!value || !RIGS.includes(value as ChoreographyRig)) {
        errors.push(`Line ${lineNo}: "rig" needs one of ${RIGS.join(', ')}.`);
        return;
      }
      currentShot.rig = value as ChoreographyRig;
      return;
    }

    if (keyword === 'roll' || keyword === 'revolutions') {
      if (!currentShot) {
        errors.push(`Line ${lineNo}: "${tokens[0]}" with no "shot" line above it; this line is skipped.`);
        return;
      }
      if (!isFiniteNumber(tokens[1])) {
        errors.push(`Line ${lineNo}: "${tokens[0]}" needs one number${keyword === 'roll' ? ', the roll in degrees.' : ', the number of turns.'}`);
        return;
      }
      if (keyword === 'roll') currentShot.roll = toNumber(tokens[1]);
      else currentShot.revolutions = toNumber(tokens[1]);
      return;
    }

    if (keyword === 'waypoint') {
      if (!currentShot) {
        errors.push(`Line ${lineNo}: "waypoint" with no "shot" line above it; this line is skipped.`);
        return;
      }
      const [xs, ys, zs] = [tokens[1], tokens[2], tokens[3]];
      if (!isFiniteNumber(xs) || !isFiniteNumber(ys) || !isFiniteNumber(zs)) {
        errors.push(`Line ${lineNo}: "waypoint" needs three numbers for x, y, z.`);
        return;
      }
      if (!currentShot.waypoints) currentShot.waypoints = [];
      currentShot.waypoints.push({ x: toNumber(xs), y: toNumber(ys), z: toNumber(zs) });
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

const focusLine = (fromM: number, toM: number | undefined): string => `  focus ${fmt(fromM)}${toM !== undefined ? ` ${fmt(toM)}` : ''}`;

export function serializeScore(score: ChoreographyScore): string {
  const lines: string[] = [];

  score.entities.forEach((entity) => {
    const labelPart = entity.label && entity.label !== entity.id ? ` ${entity.label}` : '';
    const kindPart = entity.kind ? ` kind=${entity.kind}` : '';
    const stylePart = entity.style !== undefined ? ` style=${entity.style}` : '';
    const colorPart = entity.color !== undefined ? ` color=${entity.color}` : '';
    const modelPart = entity.model === undefined ? '' : ` model=${entity.model}${entity.sizeM !== undefined ? ` size=${fmt(entity.sizeM)}` : ''}${entity.turnDeg !== undefined ? ` turn=${fmt(entity.turnDeg)}` : ''}`;
    lines.push(`entity ${entity.id} ${fmt(entity.x)} ${fmt(entity.y)} ${fmt(entity.z)}${labelPart}${kindPart}${stylePart}${colorPart}${modelPart}`);
  });

  if (score.entities.length > 0 && score.shots.length > 0) lines.push('');

  score.shots.forEach((shot, index) => {
    const labelPart = shot.label ? ` ${shot.label}` : '';
    lines.push(`shot ${shot.id}${labelPart}`);
    lines.push(`  cam ${fmt(shot.camPos.x)} ${fmt(shot.camPos.y)} ${fmt(shot.camPos.z)}`);
    lines.push(`  lookAt ${fmt(shot.lookAt.x)} ${fmt(shot.lookAt.y)} ${fmt(shot.lookAt.z)}`);
    lines.push(`  focal ${fmt(shot.focalLengthMm)}`);
    lines.push(`  aperture ${fmt(shot.apertureStop)}`);
    if (shot.focusM !== undefined) lines.push(focusLine(shot.focusM, shot.focusToM));
    lines.push(`  time ${fmt(shot.startSec)} ${fmt(shot.durationSec)}`);
    if (shot.maneuver !== undefined) lines.push(`  maneuver ${shot.maneuver}`);
    if (shot.easing !== undefined) lines.push(`  easing ${shot.easing}`);
    if (shot.roll !== undefined) lines.push(`  roll ${fmt(shot.roll)}`);
    if (shot.revolutions !== undefined) lines.push(`  revolutions ${fmt(shot.revolutions)}`);
    if (shot.direction !== undefined) lines.push(`  direction ${shot.direction}`);
    if (shot.rig !== undefined) lines.push(`  rig ${shot.rig}`);
    if (shot.waypoints && shot.waypoints.length > 0) {
      shot.waypoints.forEach((wp) => lines.push(`  waypoint ${fmt(wp.x)} ${fmt(wp.y)} ${fmt(wp.z)}`));
    }
    if (shot.observerCamera) {
      const oc = shot.observerCamera;
      lines.push('  observer');
      lines.push(`  cam ${fmt(oc.camPos.x)} ${fmt(oc.camPos.y)} ${fmt(oc.camPos.z)}`);
      lines.push(`  lookAt ${fmt(oc.lookAt.x)} ${fmt(oc.lookAt.y)} ${fmt(oc.lookAt.z)}`);
      lines.push(`  focal ${fmt(oc.focalLengthMm)}`);
      lines.push(`  aperture ${fmt(oc.apertureStop)}`);
      if (oc.focusM !== undefined) lines.push(focusLine(oc.focusM, oc.focusToM));
    }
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
