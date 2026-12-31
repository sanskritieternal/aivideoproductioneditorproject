/** Lip sync for a clip on the timeline: the choices, the job, and the new take put in the clip's place (plan 103, ADD-01). */
import { takeHandSpend } from '../services/spendGuard';
import React, { useRef, useState } from 'react';
import type { MediaItem, TimelineClip, TimelineTrack } from '../types';
import { putTakeInClip, runLipSync, voicesUnderClip, type LipSyncRequest } from '../services/lipSyncRun';
import { notify } from '../services/appDialogs';
import LipSyncDialog from './LipSyncDialog';

type Host = {
  timelineClips: TimelineClip[];
  timelineTracks: TimelineTrack[];
  mediaItems: MediaItem[];
  onAddGeneratedMedia: (item: MediaItem) => void;
  onUpdateClip: (clip: TimelineClip) => void;
};

export const useClipLipSync = (host: Host): { open: (clipId: string) => void; dialog: React.ReactNode } => {
  const [clipId, setClipId] = useState<string | null>(null);
  // The model works for minutes. The new take must go into the timeline as it is then, not as it was when the job began.
  const latest = useRef<Host | null>(host);
  latest.current = host;
  React.useEffect(() => () => { latest.current = null; }, []);

  const clip = host.timelineClips.find((entry) => entry.id === clipId);
  const media = clip && host.mediaItems.find((item) => item.id === clip.mediaId);

  const start = (request: LipSyncRequest, startedOn: TimelineClip) => {
    const add = host.onAddGeneratedMedia;
    notify('Lip sync started. Activity shows its progress, and you can keep editing.');
    takeHandSpend('fal').then(() => runLipSync(request)).then((result) => {
      add(result.item);
      const now = latest.current;
      const next = now && putTakeInClip(now.timelineClips.find((entry) => entry.id === startedOn.id), { mediaId: request.source.mediaId, start: request.source.start, seconds: request.source.seconds }, result);
      if (now && next) now.onUpdateClip(next);
      notify([next ? 'Lip sync is done. The clip uses the new take; the original is in the Media Bin.' : 'Lip sync is done. The clip changed in the meantime, so the new take is only in the Media Bin.', result.note].filter(Boolean).join(' '), { tone: 'success' });
    }).catch((error) => notify(`Lip sync failed: ${error instanceof Error ? error.message : String(error)}`, { tone: 'error' }));
  };

  return {
    open: setClipId,
    dialog: clip && media?.type === 'video' ? (
      <LipSyncDialog
        source={{ name: media.name, url: media.url, start: clip.sourceIn ?? 0, seconds: clip.end - clip.start, mediaId: media.id }}
        voices={voicesUnderClip(clip, host.timelineClips, host.timelineTracks, host.mediaItems)}
        speed={clip.speed}
        ramped={Boolean(clip.speedRamp)}
        onStart={(request) => start(request, clip)}
        onClose={() => setClipId(null)}
      />
    ) : null,
  };
};
