/** One page with a picture of every shot, to save or to use as the sketches of the Storyboard. */
import React, { useEffect, useState } from 'react';
import { triggerDownload } from '../../utils/helpers.ts';
import { drawContactSheet, MAX_SHEET_SHOTS, sheetShots } from '../contactSheet.ts';
import type { ChoreographyScore } from '../types.ts';
import { Note, Panel } from './parts.tsx';
import type { Choreography } from './useChoreography.ts';

export const ContactSheetPanel: React.FC<{ score: ChoreographyScore; desk: Choreography }> = ({ score, desk }) => {
  const [sheet, setSheet] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => setSheet(''), [score]);
  const count = desk.pairs().length;
  const make = async () => {
    setBusy(true);
    setError('');
    try { setSheet(await drawContactSheet(score, sheetShots(score).map((shot) => desk.picture(shot)), 'Contact sheet')); } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); } finally { setBusy(false); }
  };
  return (
    <Panel title="Contact sheet" hint={`One picture of each shot, seen through its lens, with the lens and the move below it.${score.shots.length > MAX_SHEET_SHOTS ? ` Only the first ${MAX_SHEET_SHOTS} shots fit.` : ''}`}>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="app-button" disabled={busy || !score.shots.length} onClick={() => void make()}>{busy ? 'Drawing...' : 'Make the sheet'}</button>
        <button type="button" className="app-button" disabled={!sheet} onClick={() => triggerDownload(sheet, 'contact-sheet.png')}>Save as PNG</button>
        <button type="button" className="app-button" disabled={!count || !desk.canSend} title="Replaces the sketch of these shots. You can undo it." onClick={() => { setError(''); try { desk.sendPictures(); } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); } }}>
          {count ? `Use as sketches of ${count} Storyboard shots` : 'Use as Storyboard sketches'}
        </button>
      </div>
      {error ? <Note bad>{error}</Note> : null}
      {sheet ? <img src={sheet} alt={`Contact sheet with ${sheetShots(score).length} shots`} className="max-h-[480px] w-full rounded-md border border-line object-contain" /> : null}
    </Panel>
  );
};
