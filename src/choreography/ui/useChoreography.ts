/** The state of the sketchbook page that its panels and agents share: score edits, sending to the Storyboard and models. */
import { useRef, useState } from 'react';
import type { ShotPrompt } from '../../types.ts';
import { matchStoryboardShot, sendMove, type SendOptions } from '../cameraMove.ts';
import { sheetShots, sheetTime } from '../contactSheet.ts';
import { addModel } from '../glbModel.ts';
import { parseScore } from '../scoreParser.ts';
import { saveScore } from '../scoreLibrary.ts';
import type { ChoreographyStage } from '../choreographyStage.ts';
import type { ChoreographyShotScore, ChoreographyState } from '../types.ts';

type Undo = { before: ShotPrompt[]; added: number[] };

export const useChoreography = (options: {
  state: ChoreographyState;
  onChange: (next: ChoreographyState) => void;
  shotPrompts: ShotPrompt[];
  onShotPromptsChange?: (next: ShotPrompt[]) => void;
  stage: React.MutableRefObject<ChoreographyStage | null>;
  /** The stage shows a live cut, not the typed score. */
  cutting: boolean;
}) => {
  const latest = useRef(options);
  latest.current = options;
  const [undo, setUndo] = useState<Undo | null>(null);
  const [message, setMessage] = useState('');

  const change = (part: Partial<ChoreographyState>) => {
    const next = { ...latest.current.state, ...part };
    latest.current = { ...latest.current, state: next };
    latest.current.onChange(next);
  };
  const putShots = (next: ShotPrompt[]) => {
    if (!latest.current.onShotPromptsChange) throw new Error('The Storyboard is not open here.');
    latest.current = { ...latest.current, shotPrompts: next };
    latest.current.onShotPromptsChange!(next);
  };
  const score = () => parseScore(latest.current.state.scoreText).score;
  const shotById = (id: string): ChoreographyShotScore => {
    const shot = score().shots.find((entry) => entry.id === id);
    if (!shot) throw new Error(`The score has no shot "${id}".`);
    return shot;
  };
  const picture = (shot: ChoreographyShotScore): string => {
    if (latest.current.cutting) throw new Error('Keep or throw away the live cut first.');
    const url = latest.current.stage.current?.captureShot(sheetTime(shot)) ?? '';
    if (!url) throw new Error('The 3D stage could not make a picture on this computer.');
    return url;
  };

  const send = (shotId: string, target: number | null, choices: { withPicture?: boolean; clipLength?: boolean }) => {
    const shot = shotById(shotId);
    const sendOptions: SendOptions = { clipLength: choices.clipLength, ...(choices.withPicture ? { frameUrl: picture(shot) } : {}) };
    const before = latest.current.shotPrompts;
    // Parsed again above, so look the shot up in the same score object.
    const now = score();
    const out = sendMove(before, target, now, now.shots.find((entry) => entry.id === shotId)!, sendOptions);
    putShots(out.shotPrompts);
    setUndo({ before: target === null ? [] : before.filter((entry) => entry.shot === target), added: target === null ? [out.shotNumber] : [] });
    setMessage(`The move is in Storyboard shot ${out.shotNumber}.`);
    return { storyboardShot: out.shotNumber, changes: out.changes };
  };

  /** The storyboard shot of every score shot that has one. Two score shots never share one. */
  const pairs = () => {
    const now = score();
    const used = new Set<number>();
    return sheetShots(now).flatMap((shot) => {
      const target = matchStoryboardShot(now, shot, latest.current.shotPrompts);
      if (!target || used.has(target.shot)) return [];
      used.add(target.shot);
      return [{ shot, target }];
    });
  };
  const sendPictures = () => {
    const list = pairs();
    if (!list.length) throw new Error('No shot of this score has a shot in the Storyboard yet.');
    const urls = new Map(list.map(({ shot, target }) => [target.shot, picture(shot)]));
    const before = latest.current.shotPrompts;
    putShots(before.map((entry) => (urls.has(entry.shot) ? { ...entry, sketchUrl: urls.get(entry.shot) } : entry)));
    setUndo({ before: before.filter((entry) => urls.has(entry.shot)), added: [] });
    setMessage(`${list.length} pictures are now the sketches of Storyboard shots ${list.map(({ target }) => target.shot).join(', ')}.`);
    return { storyboardShots: list.map(({ target }) => target.shot) };
  };
  const undoSend = () => {
    if (!undo) return;
    const back = new Map(undo.before.map((entry) => [entry.shot, entry]));
    putShots(latest.current.shotPrompts.filter((entry) => !undo.added.includes(entry.shot)).map((entry) => back.get(entry.shot) ?? entry));
    setUndo(null);
    setMessage('The Storyboard is as it was before.');
  };

  return {
    latest, message, canUndo: undo !== null, canSend: Boolean(options.onShotPromptsChange),
    setText: (scoreText: string) => change({ scoreText }),
    saveAs: (name: string, text: string) => { const next = saveScore(latest.current.state, name, text); change({ savedScores: next.savedScores }); },
    send, sendPictures, undoSend, pairs, picture,
    addModelFile: async (file: File) => {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const models = addModel(latest.current.state.models, file.name, bytes);
      change({ models });
      return models[models.length - 1];
    },
    removeModel: (id: string) => change({ models: (latest.current.state.models ?? []).filter((entry) => entry.id !== id) }),
  };
};
export type Choreography = ReturnType<typeof useChoreography>;
