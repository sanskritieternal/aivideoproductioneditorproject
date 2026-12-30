/** The tools of a timeline clip that open a window of their own: Edit by words, Edit a moment and Multicam (plan 103, ADD-07 and ADD-10). */
import { takeHandSpend } from '../services/spendGuard';
import React, { useEffect, useRef, useState } from 'react';
import { putMoment } from '../momentEdit/momentPlan';
import { runMoment, type MomentRequest } from '../momentEdit/momentRun';
import MomentEditDialog from '../momentEdit/MomentEditDialog';
import { placeMulticam } from '../multicam/multicamRun';
import MulticamDialog from '../multicam/MulticamDialog';
import { notify } from '../services/appDialogs';
import TranscriptEditDialog from '../transcriptEdit/TranscriptEditDialog';
import type { MediaItem, TimelineClip, TimelineTrack } from '../types';
import { timelineFps } from '../utils/timecode';

type Host = {
  timelineClips: TimelineClip[];
  timelineTracks: TimelineTrack[];
  mediaItems: MediaItem[];
  playheadPosition: number;
  onAddGeneratedMedia: (item: MediaItem) => void;
  onAddTrack: (type: 'video' | 'audio') => string;
  onBatchUpdateClips: (clips: TimelineClip[]) => void;
};
export type ClipTool = { id: string; label: string; media: Array<MediaItem['type']>; open: (clipId: string) => void };

const makeId = () => `clip-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;

export const useClipTools = (host: Host): { tools: ClipTool[]; dialog: React.ReactNode } => {
  const [open, setOpen] = useState<{ tool: 'words' | 'moment' | 'multicam'; clipId: string } | null>(null);
  // A job can take minutes: its result goes into the timeline as it is then.
  const latest = useRef<Host | null>(host);
  latest.current = host;
  useEffect(() => { latest.current = latest.current ?? host; return () => { latest.current = null; }; }, []);
  const close = () => setOpen(null);

  const startMoment = (request: MomentRequest, clip: TimelineClip) => {
    const add = host.onAddGeneratedMedia;
    notify('The change is being made. Activity shows its progress, and you can keep editing.');
    takeHandSpend('fal').then(() => runMoment(request)).then((result) => {
      add(result.item);
      const now = latest.current;
      const next = now && result.fits ? putMoment(now.timelineClips, { clipId: clip.id, mediaId: clip.mediaId, speed: clip.speed || 1, start: request.plan.start, seconds: request.plan.seconds }, result.item, makeId) : null;
      if (now && next) now.onBatchUpdateClips(next);
      notify(next ? 'The change is in the timeline. Undo brings the old picture back; the original file is still in the Media Bin.' : result.note || 'The change is done. The clip was changed or closed in the meantime, so the new part is only in the Media Bin.', { tone: next ? 'success' : 'warning' });
    }).catch((error) => notify(`The change was not made: ${error instanceof Error ? error.message : String(error)}`, { tone: 'error' }));
  };

  const clip = open && host.timelineClips.find((entry) => entry.id === open.clipId);
  const media = clip && host.mediaItems.find((item) => item.id === clip.mediaId);
  const fps = timelineFps();
  let dialog: React.ReactNode = null;
  if (clip && media && open.tool === 'words') {
    dialog = <TranscriptEditDialog key={clip.id} clip={clip} media={media} clips={host.timelineClips} tracks={host.timelineTracks} fps={fps} onClose={close} onApply={(result) => {
      host.onBatchUpdateClips(result.clips);
      close();
      notify([`${result.ranges.length} cut${result.ranges.length === 1 ? '' : 's'} made, ${result.removedSeconds.toFixed(1)} s shorter. Undo brings everything back.`, ...result.notes].join(' '), { tone: 'success' });
    }} />;
  } else if (clip && media && open.tool === 'moment') {
    dialog = <MomentEditDialog key={clip.id} clip={clip} media={media} tracks={host.timelineTracks} fps={fps} playhead={host.playheadPosition} onClose={close} onStart={(request) => startMoment(request, clip)} />;
  } else if (clip && media && open.tool === 'multicam') {
    dialog = <MulticamDialog mediaItems={host.mediaItems} startWith={[media.id, ...host.timelineClips.filter((entry) => entry.id !== clip.id && entry.start < clip.end && entry.end > clip.start).map((entry) => entry.mediaId)].filter((id, i, all) => all.indexOf(id) === i)} playhead={host.playheadPosition} fps={fps} onClose={close} onPlace={async (plan) => {
      const placed = await placeMulticam(plan, () => {
        const now = latest.current ?? host;
        return { clips: now.timelineClips, tracks: now.timelineTracks, mediaItems: now.mediaItems, addTrack: now.onAddTrack, addMedia: now.onAddGeneratedMedia, setClips: now.onBatchUpdateClips };
      });
      close();
      notify(`The cut is on the timeline: ${placed.clips.length - 1} picture clip${placed.clips.length === 2 ? '' : 's'} and one sound clip.`, { tone: 'success' });
      return placed;
    }} />;
  }
  const tool = (id: 'words' | 'moment' | 'multicam', label: string, kinds: Array<MediaItem['type']>): ClipTool => ({ id, label, media: kinds, open: (clipId) => setOpen({ tool: id, clipId }) });
  return { tools: [tool('words', 'Edit by words…', ['video', 'audio']), tool('moment', 'Edit a moment…', ['video']), tool('multicam', 'Multicam…', ['video'])], dialog };
};
