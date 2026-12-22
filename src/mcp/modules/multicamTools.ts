/** MCP tools: multicam (Timeline page, "Multicam…"). Lines up 2 to 6 videos of one event by their sound and writes the cut as ordinary clips. All local and free. */
import type { Alignment, AlignItem, placeMulticam as PlaceMulticam } from '../../multicam/multicamRun.ts';
import { cameraProblem, fullStretch, sharedStretch, tidySwitches, type Camera } from '../../multicam/switches.ts';
import type { MediaItem } from '../../types';
import { timelineFps } from '../../utils/timecode.ts';
import { createServiceLoader } from '../serviceLoader.ts';
import { numArg, registerStudioToolModule, type StudioToolContext, type StudioToolModule } from '../toolModules.ts';

type Services = { align: (items: AlignItem[]) => Promise<Alignment[]>; place: typeof PlaceMulticam; seconds: (media: MediaItem) => Promise<number> };
export const multicamServices = createServiceLoader<Services>(async () => {
  const [run, helpers] = await Promise.all([import('../../multicam/multicamRun.ts'), import('../../utils/helpers.ts')]);
  return { align: (items) => run.alignAll(items), place: run.placeMulticam, seconds: async (media) => (media.duration && media.duration > 0 ? media.duration : helpers.getVideoDuration(media.url)) };
});

const itemsOf = (ctx: StudioToolContext, value: unknown): MediaItem[] => {
  const ids = Array.isArray(value) ? value.map(String) : [];
  const items = ids.map((id) => { const item = ctx.getState().mediaItems.find((entry) => entry.id === id); if (!item) throw new Error(`Media item ${id} was not found (see media_list_bin).`); return item; });
  const problem = cameraProblem(items);
  if (problem) throw new Error(problem);
  if (items.some((item) => item.type !== 'video')) throw new Error('mediaIds takes videos. Give a separate recording as soundMediaId.');
  return items;
};
const MEDIA = { type: 'array' as const, description: '2 to 6 video ids from the Media Bin. The first one sets the clock.', items: { type: 'string' as const } };
const SOUND = { type: 'string' as const, description: 'Id of a separate sound recording of the event (optional).' };

export const MULTICAM_TOOL_MODULE: StudioToolModule = {
  id: 'multicam',
  label: 'Edit: Multicam',
  tools: [
    {
      name: 'multicam_align',
      description: 'Line up 2 to 6 videos of the same event by their sound, on this computer. Returns for each the offset in seconds from the start of the first one and how sure it is (sure, check, unsure). Nothing is changed. Free.',
      parameters: { type: 'object', properties: { mediaIds: MEDIA, soundMediaId: SOUND }, required: ['mediaIds'] },
      handler: async (args, ctx) => {
        const services = await multicamServices.get();
        const items = itemsOf(ctx, args.mediaIds);
        const extra = args.soundMediaId ? ctx.getState().mediaItems.find((item) => item.id === args.soundMediaId) : undefined;
        if (args.soundMediaId && !extra) throw new Error('soundMediaId was not found in the Media Bin.');
        const list = await Promise.all([...items, ...(extra ? [extra] : [])].map(async (media) => ({ media, seconds: await services.seconds(media) })));
        const result = await services.align(list);
        return { files: result.map((entry, i) => ({ mediaId: entry.mediaId, name: list[i].media.name, seconds: list[i].seconds, offset: entry.offset, sure: i === 0 ? 'reference' : entry.match?.sure ?? 'unsure', likeness: entry.match ? Math.round(entry.match.likeness * 100) / 100 : null, ...(entry.problem ? { problem: entry.problem } : {}) })) };
      },
    },
    {
      name: 'multicam_place',
      description: 'Write a multicam cut on the timeline as ordinary clips: pictures without sound, and one sound under them, on free tracks. One undo step. Give the offsets from multicam_align (correct them when it was not sure) and the switches: which camera is seen from which moment.',
      writes: true,
      parameters: {
        type: 'object',
        properties: {
          mediaIds: MEDIA,
          offsets: { type: 'array', description: 'One offset in seconds for each video, in the same order; the first is usually 0.', items: { type: 'number' } },
          switches: { type: 'array', description: 'Cuts in order. at: seconds on the clock of the first video; camera: 1 for the first video.', items: { type: 'object', properties: { at: { type: 'number' }, camera: { type: 'number' } }, required: ['at', 'camera'] } },
          soundCamera: { type: 'number', description: 'The camera whose sound is used (default 1).' },
          soundMediaId: SOUND,
          soundOffset: { type: 'number', description: 'Offset of the separate recording, needed with soundMediaId.' },
          from: { type: 'number', description: 'Start on the clock of the first video (default: where all cameras run).' },
          to: { type: 'number', description: 'End on that clock.' },
          startTime: { type: 'number', description: 'Where the cut starts on the timeline (default: the playhead).' },
        },
        required: ['mediaIds', 'offsets', 'switches'],
      },
      handler: async (args, ctx) => {
        const services = await multicamServices.get();
        const items = itemsOf(ctx, args.mediaIds);
        const offsets = (args.offsets as unknown[]) ?? [];
        if (offsets.length !== items.length || !offsets.every((value) => typeof value === 'number' && Number.isFinite(value))) throw new Error('offsets needs one number for each video.');
        const cameras: Camera[] = await Promise.all(items.map(async (media, i) => ({ mediaId: media.id, name: media.name, offset: offsets[i] as number, seconds: await services.seconds(media) })));
        const auto = sharedStretch(cameras);
        const whole = fullStretch(cameras);
        const stretch = { from: Math.max(whole.from, numArg(args, 'from', auto.from)), to: Math.min(whole.to, numArg(args, 'to', auto.to)) };
        if (!(stretch.to - stretch.from > 0.1)) throw new Error('from and to leave nothing to show.');
        const switches = tidySwitches(((args.switches as Array<{ at: number; camera: number }>) ?? []).map((entry) => {
          if (!Number.isFinite(entry?.at) || !Number.isInteger(entry?.camera) || entry.camera < 1 || entry.camera > cameras.length) throw new Error(`Each switch needs at (seconds) and camera (1 to ${cameras.length}).`);
          return { at: entry.at, camera: entry.camera - 1 };
        }));
        if (!switches.length) throw new Error('Give at least one switch: the camera that is seen first.');
        const soundCamera = Math.round(numArg(args, 'soundCamera', 1));
        if (soundCamera < 1 || soundCamera > cameras.length) throw new Error(`soundCamera must be 1 to ${cameras.length}.`);
        let sound: Parameters<Services['place']>[0]['sound'] = { camera: soundCamera - 1 };
        if (args.soundMediaId) {
          const media = ctx.getState().mediaItems.find((item) => item.id === args.soundMediaId && item.type === 'audio');
          if (!media) throw new Error('soundMediaId is not a sound in the Media Bin.');
          sound = { mediaId: media.id, offset: numArg(args, 'soundOffset'), seconds: await services.seconds(media) };
        }
        const placed = await services.place({ cameras, switches, stretch, sound, at: Math.max(0, numArg(args, 'startTime', ctx.getState().playheadPosition)), fps: timelineFps() }, () => {
          const state = ctx.getState();
          let tracks = state.timelineTracks;
          return {
            clips: state.timelineClips, tracks, mediaItems: state.mediaItems, addMedia: ctx.actions.addMediaItem, setClips: ctx.actions.setTimelineClips,
            addTrack: (type) => {
              const count = tracks.filter((track) => track.type === type).length + 1;
              const track = { id: `track-${type}-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`, name: `${type === 'video' ? 'V' : 'A'}${count}`, type, isLocked: false, isMuted: false, isTargeted: false, isSolo: false };
              tracks = [...tracks, track];
              ctx.actions.setTimelineTracks(tracks);
              return track.id;
            },
          };
        });
        return { clips: placed.clips.map(({ id, mediaId, trackId, start, end }) => ({ id, mediaId, trackId, start, end })), standIns: placed.standIns };
      },
    },
  ],
};

registerStudioToolModule(MULTICAM_TOOL_MODULE);
