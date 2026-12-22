/** Live camera cutting: while the scene runs, a number key cuts to a camera. The cuts become the shots of a new score. */
import { getScoreDurationSec } from './choreographyStage.ts';
import type { ChoreographyScore, ChoreographyShotScore } from './types.ts';

export type LiveCut = { atSec: number; cameraId: string };
export const MAX_LIVE_CAMERAS = 9;
export const MAX_LIVE_SEC = 600;
/** Two presses closer than this are one cut: the later one counts. */
const MIN_CUT_SEC = 0.1;

/** The cameras on the keys 1 to 9: the shots of the score, in their order. */
export const liveCameras = (score: ChoreographyScore): ChoreographyShotScore[] => {
  const seen = new Set<string>();
  return [...score.shots].sort((a, b) => a.startSec - b.startSec).filter((shot) => !seen.has(shot.id) && Boolean(seen.add(shot.id))).slice(0, MAX_LIVE_CAMERAS);
};

export const addCut = (cuts: LiveCut[], cut: LiveCut): LiveCut[] => {
  const at = Math.max(0, cut.atSec);
  const last = cuts[cuts.length - 1];
  if (last?.cameraId === cut.cameraId) return cuts;
  const kept = last && at - last.atSec < MIN_CUT_SEC ? cuts.slice(0, -1) : cuts;
  if (kept[kept.length - 1]?.cameraId === cut.cameraId) return kept;
  return [...kept, { atSec: kept.length ? at : kept === cuts ? at : last.atSec, cameraId: cut.cameraId }];
};

/** The score as it was cut: the same people and things, one shot for each cut. The first camera counts from the start. */
export const scoreFromCuts = (score: ChoreographyScore, cuts: LiveCut[], endSec: number): ChoreographyScore => {
  const cameras = new Map(liveCameras(score).map((shot) => [shot.id, shot]));
  const used = cuts.filter((cut) => cameras.has(cut.cameraId) && cut.atSec < endSec);
  return {
    entities: score.entities,
    shots: used.map((cut, i): ChoreographyShotScore => {
      const source = cameras.get(cut.cameraId)!;
      const start = i === 0 ? 0 : cut.atSec;
      const { maneuver, ...rest } = source;
      return {
        ...rest, id: `cut_${i + 1}`, label: source.label || source.id, startSec: Math.round(start * 100) / 100,
        durationSec: Math.max(0.01, Math.round(((used[i + 1]?.atSec ?? endSec) - start) * 100) / 100),
        // A dolly starts at the camera before it, which is another one after a cut.
        ...(maneuver && maneuver !== 'dolly' ? { maneuver } : {}),
      };
    }),
  };
};

export const liveLength = (score: ChoreographyScore): number => Math.min(MAX_LIVE_SEC, Math.max(1, getScoreDurationSec(score)));
