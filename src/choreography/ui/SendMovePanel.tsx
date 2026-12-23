/** Sends the camera move of one score shot to a Storyboard shot. The user sees every change before it is made. */
import React, { useEffect, useMemo, useState } from 'react';
import type { ShotPrompt } from '../../types.ts';
import { applyMove, matchStoryboardShot, readCameraMove } from '../cameraMove.ts';
import type { ChoreographyScore } from '../types.ts';
import { Note, Panel } from './parts.tsx';
import type { Choreography } from './useChoreography.ts';

export const SendMovePanel: React.FC<{ score: ChoreographyScore; activeShotId: string | undefined; shotPrompts: ShotPrompt[]; desk: Choreography }> = ({ score, activeShotId, shotPrompts, desk }) => {
  const [picked, setPicked] = useState('');
  const [target, setTarget] = useState('');
  const [withPicture, setWithPicture] = useState(true);
  const [clipLength, setClipLength] = useState(false);
  const [error, setError] = useState('');
  const shot = score.shots.find((entry) => entry.id === picked) ?? score.shots.find((entry) => entry.id === activeShotId) ?? score.shots[0];
  const match = shot ? matchStoryboardShot(score, shot, shotPrompts)?.shot : undefined;
  useEffect(() => setTarget(''), [shot?.id]);
  const chosen = target || (match === undefined ? 'new' : String(match));
  const goal = shotPrompts.find((entry) => String(entry.shot) === chosen);
  const words = useMemo(() => (shot ? readCameraMove(score, shot).words : ''), [score, shot]);
  const changes = useMemo(() => (shot && goal ? applyMove(goal, score, shot, { clipLength, ...(withPicture ? { frameUrl: 'new' } : {}) }).changes : []), [score, shot, goal, clipLength, withPicture]);
  if (!shot) return <Panel title="Send a move to the Storyboard"><Note>Write a shot first.</Note></Panel>;
  return (
    <Panel title="Send a move to the Storyboard" hint="Puts the camera movement, lens, focus and pace of one shot into a Storyboard shot. Your own words stay.">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-xs">Shot of this score
          <select className="app-select" value={shot.id} onChange={(event) => setPicked(event.target.value)}>
            {score.shots.map((entry) => <option key={entry.id} value={entry.id}>{entry.label || entry.id}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 text-xs">Goes to
          <select className="app-select" value={chosen} onChange={(event) => setTarget(event.target.value)}>
            {shotPrompts.map((entry) => <option key={entry.shot} value={String(entry.shot)}>{`Shot ${entry.shot}: ${(entry.shotLabel || entry.description || '').slice(0, 50)}`}</option>)}
            <option value="new">A new shot at the end</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={withPicture} onChange={(event) => setWithPicture(event.target.checked)} />Picture from the stage as the sketch</label>
        <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={clipLength || chosen === 'new'} disabled={chosen === 'new'} onChange={(event) => setClipLength(event.target.checked)} />Clip length too</label>
      </div>
      <p>{words}</p>
      {goal && changes.length ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <caption className="sr-only">What changes in Storyboard shot {goal.shot}</caption>
            <thead><tr className="text-fg-muted"><th className="py-1 pr-3 font-medium">Changes</th><th className="py-1 pr-3 font-medium">Now</th><th className="py-1 font-medium">After</th></tr></thead>
            <tbody>{changes.map((entry) => (
              <tr key={entry.label} className="border-t border-line align-top">
                <th scope="row" className="py-1 pr-3 font-medium">{entry.label}</th><td className="whitespace-pre-wrap py-1 pr-3 text-fg-muted">{entry.before}</td><td className="whitespace-pre-wrap py-1">{entry.after}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="app-button app-primary" disabled={!desk.canSend || Boolean(goal && !changes.length)} onClick={() => {
          setError('');
          try { desk.send(shot.id, chosen === 'new' ? null : Number(chosen), { withPicture, clipLength }); } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); }
        }}>Send to the Storyboard</button>
        {desk.canUndo ? <button type="button" className="app-button" onClick={desk.undoSend}>Undo</button> : null}
        {error ? <Note bad>{error}</Note> : desk.message ? <Note>{desk.message}</Note> : null}
      </div>
    </Panel>
  );
};
