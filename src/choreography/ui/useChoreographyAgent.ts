/** What agents can read and do on the Choreography Sketchbook page. */
import { useLivePage } from '../../mcp/livePage';
import { readCameraMove } from '../cameraMove.ts';
import { focusAt, focusRange } from '../lens.ts';
import { getScoreDurationSec } from '../choreographyStage.ts';
import { addCut, liveCameras, scoreFromCuts, type LiveCut } from '../liveCut.ts';
import { parseScore, serializeScore } from '../scoreParser.ts';
import type { Choreography } from './useChoreography.ts';

const round = (value: number): number | null => (Number.isFinite(value) ? Math.round(value * 100) / 100 : null);

export const useChoreographyAgent = (desk: Choreography, setTime: (seconds: number) => void): void => {
  const now = () => parseScore(desk.latest.current.state.scoreText);
  useLivePage('choreography', {
    settings: {},
    info: () => {
      const { state, shotPrompts } = desk.latest.current;
      const { score, errors } = now();
      return {
        scoreText: state.scoreText, errors, durationSec: getScoreDurationSec(score),
        shots: score.shots.map((shot) => {
          const move = readCameraMove(score, shot);
          const distance = Math.hypot(shot.lookAt.x - shot.camPos.x, shot.lookAt.y - shot.camPos.y, shot.lookAt.z - shot.camPos.z);
          const range = focusRange(shot.focalLengthMm, shot.apertureStop, focusAt(shot, 0, distance));
          return { id: shot.id, label: shot.label, startSec: shot.startSec, durationSec: shot.durationSec, move: move.words, preset: move.presetId, sharpFromM: round(range.nearM), sharpToM: round(range.farM) };
        }),
        savedScores: (state.savedScores ?? []).map(({ id, name }) => ({ id, name })),
        models: (state.models ?? []).map(({ id, fileName, bytes }) => ({ id, fileName, bytes })),
        storyboardShots: shotPrompts.map((entry) => ({ shot: entry.shot, label: entry.shotLabel || entry.description, movement: entry.cameraMovementPreset ?? null })),
      };
    },
    actions: {
      setScore: (args) => {
        const text = String(args.scoreText ?? '');
        const { errors, score } = parseScore(text);
        if (!score.shots.length) throw new Error(`This score has no shot. ${errors.join(' ')}`);
        const before = desk.latest.current.state.scoreText;
        if (before.trim() && before !== text) desk.saveAs('Before the agent change', before);
        desk.setText(text);
        return { errors, savedOldScoreAs: before.trim() && before !== text ? 'Before the agent change' : null };
      },
      saveScore: (args) => { const name = String(args.name ?? '').trim(); if (!name) throw new Error('Give a name.'); desk.saveAs(name, desk.latest.current.state.scoreText); return { saved: name }; },
      setTime: (args) => { setTime(Math.max(0, Number(args.seconds) || 0)); return { seconds: args.seconds }; },
      sendMove: (args) => desk.send(String(args.shotId ?? ''), args.storyboardShot === undefined ? null : Number(args.storyboardShot), { withPicture: args.withPicture !== false, clipLength: args.clipLength === true }),
      sendPictures: () => desk.sendPictures(),
      liveCut: (args) => {
        const name = String(args.name ?? '').trim();
        if (!name) throw new Error('Give a name.');
        const { score } = now();
        const cameras = liveCameras(score);
        const list = (Array.isArray(args.cuts) ? args.cuts : []) as { atSec?: unknown; shotId?: unknown }[];
        const cuts = list.reduce<LiveCut[]>((all, cut) => {
          const cameraId = String(cut.shotId ?? '');
          const atSec = Number(cut.atSec);
          if (!cameras.some((camera) => camera.id === cameraId) || !Number.isFinite(atSec) || atSec < (all[all.length - 1]?.atSec ?? 0)) throw new Error('Each cut needs a shotId of this score and a time after the cut before it.');
          return addCut(all, { atSec, cameraId });
        }, []);
        const made = scoreFromCuts(score, cuts, Number(args.endSec));
        if (!made.shots.length) throw new Error('No cut is before endSec.');
        desk.saveAs(name, serializeScore(made));
        return { saved: name, shots: made.shots.map(({ id, label, startSec, durationSec }) => ({ id, label, startSec, durationSec })) };
      },
    },
  });
};
