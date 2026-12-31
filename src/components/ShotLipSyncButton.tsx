/** "Lip sync" on a filmed shot: the character says the shot's recorded line, as a new take (plan 103, ADD-01). The other takes stay. */
import { takeHandSpend } from '../services/spendGuard';
import React, { useState } from 'react';
import type { ShotPrompt } from '../types';
import { runLipSync, urlVoice, type LipSyncRequest, type LipSyncSource } from '../services/lipSyncRun';
import { withLipSyncTake } from '../services/shotTakes';
import { notify } from '../services/appDialogs';
import { getVideoDuration } from '../utils/helpers';
import LipSyncDialog from './LipSyncDialog';

type Props = { shot: ShotPrompt; setShotPrompts: React.Dispatch<React.SetStateAction<ShotPrompt[]>> };

export const ShotLipSyncButton: React.FC<Props> = ({ shot, setShotPrompts }) => {
  const [source, setSource] = useState<LipSyncSource | null>(null);
  const [busy, setBusy] = useState(false);
  if (!shot.videoUrl) return null;
  const videoUrl = shot.videoUrl;

  const open = async () => {
    try {
      setSource({ name: `Shot ${shot.shot}`, url: videoUrl, start: 0, seconds: await getVideoDuration(videoUrl) });
    } catch {
      notify(`The clip of shot ${shot.shot} could not be read.`, { tone: 'error' });
    }
  };
  const start = (request: LipSyncRequest) => {
    setBusy(true);
    notify(`Lip sync of shot ${shot.shot} started. Activity shows its progress.`);
    takeHandSpend('fal').then(() => runLipSync(request))
      .then(({ item, note }) => {
        setShotPrompts((shots) => shots.map((entry) => ((shot.shotId ? entry.shotId === shot.shotId : entry.shot === shot.shot) ? withLipSyncTake(entry, item) : entry)));
        notify(`Shot ${shot.shot} has a new take with lip sync. ${note}`.trim(), { tone: 'success' });
      })
      .catch((error) => notify(`Lip sync of shot ${shot.shot} failed: ${error instanceof Error ? error.message : String(error)}`, { tone: 'error' }))
      .finally(() => setBusy(false));
  };

  return (
    <>
      <button type="button" className="text-[10px] text-accent hover:text-accent font-semibold disabled:opacity-50" disabled={busy} onClick={() => { void open(); }} title="Make the character in this clip say a recording, as a new take">
        {busy ? 'Lip sync is running…' : 'Lip sync…'}
      </button>
      {source && (
        <LipSyncDialog source={source} voices={shot.voiceoverUrl ? [urlVoice('shot-voice', `The recorded line of shot ${shot.shot}`, shot.voiceoverUrl)] : []} onStart={start} onClose={() => setSource(null)} />
      )}
    </>
  );
};
