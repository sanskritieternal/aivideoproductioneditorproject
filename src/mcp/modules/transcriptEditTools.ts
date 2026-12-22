/**
 * MCP tools: editing a timeline clip by its words (Timeline page, "Edit by words…"). Turning speech into words can cost credits, so it needs
 * confirm; reading the words, the clean-up list and the cut itself are free. One cut is one undo step.
 */
import { buildSentences } from '../../clipping/sentences.ts';
import { clipProblem, cutRanges, joinRanges, rangesOfWords, sourceSpan, suggestCuts, wordsInClip, type CutSuggestion } from '../../transcriptEdit/cutPlan.ts';
import { knownWords, type Heard } from '../../transcriptEdit/hearClip.ts';
import type { MediaItem, TimelineClip } from '../../types';
import { timelineFps } from '../../utils/timecode.ts';
import { guardPaidTools } from '../paidGuard.ts';
import { createServiceLoader } from '../serviceLoader.ts';
import { findClip, numArg, registerStudioToolModule, type StudioToolContext, type StudioToolModule } from '../toolModules.ts';

type Services = { hear: (media: MediaItem, span: { from: number; to: number }) => Promise<Heard> };
export const transcriptEditServices = createServiceLoader<Services>(async () => ({ hear: (await import('../../transcriptEdit/hearApp.ts')).hearClipWithServices }));

const CLIP = { type: 'string' as const, description: 'Timeline clip id (default: the selected clip).' };
const CLEAN = { pauseOver: { type: 'number' as const, description: 'Offer pauses longer than this, in seconds (default 0.8).' }, pauseKeep: { type: 'number' as const, description: 'Seconds of a pause that stay (default 0.3).' } };

const target = (args: Record<string, unknown>, ctx: StudioToolContext): { clip: TimelineClip; media: MediaItem } => {
  const clip = findClip(ctx, args.clipId);
  const state = ctx.getState();
  const media = state.mediaItems.find((item) => item.id === clip.mediaId);
  const problem = clipProblem(clip, media, state.timelineTracks);
  if (problem || !media) throw new Error(problem);
  return { clip, media };
};
const wordsOf = (clip: TimelineClip, media: MediaItem): Heard => {
  const heard = knownWords(media, sourceSpan(clip));
  if (!heard) throw new Error('This clip has no words yet. Call transcript_listen first (it can cost credits).');
  return heard;
};
const secondsOnTimeline = (clip: TimelineClip, time: number) => Math.round((clip.start + (time - (clip.sourceIn ?? 0)) / (clip.speed || 1)) * 1000) / 1000;
const describe = (clip: TimelineClip, heard: Heard) => {
  const { first, last } = wordsInClip(heard.words, clip);
  return {
    clipId: clip.id, heardBy: heard.by, timesAreEstimated: heard.estimated, firstWord: first, lastWord: last,
    sentences: first < 0 ? [] : buildSentences(heard.words).filter((entry) => entry.last >= first && entry.first <= last).map((entry) => {
      const from = Math.max(first, entry.first);
      const to = Math.min(last, entry.last);
      return { firstWord: from, lastWord: to, start: secondsOnTimeline(clip, heard.words[from].start), end: secondsOnTimeline(clip, heard.words[to].end), text: heard.words.slice(from, to + 1).map((word) => word.text).join(' ') };
    }),
  };
};
const cleanOptions = (args: Record<string, unknown>) => ({ pauseOver: Math.max(0.3, numArg(args, 'pauseOver', 0.8)), pauseKeep: Math.max(0, numArg(args, 'pauseKeep', 0.3)) });
const listed = (clip: TimelineClip, list: CutSuggestion[]) => list.map((entry) => ({ id: entry.id, kind: entry.kind, text: entry.text, start: secondsOnTimeline(clip, entry.from), seconds: Math.round((entry.to - entry.from) * 100) / 100, clear: entry.on }));

export const TRANSCRIPT_EDIT_TOOL_MODULE: StudioToolModule = guardPaidTools({
  id: 'transcript-edit',
  label: 'Edit: by words',
  tools: [
    {
      name: 'transcript_listen',
      description: 'Turn the speech of one timeline clip into words, with the transcription service chosen in Settings. Only the used part of the clip is sent. Words that are known already are returned without a request.',
      cost: 'paid',
      parameters: { type: 'object', properties: { clipId: CLIP } },
      handler: async (args, ctx) => {
        const { clip, media } = target(args, ctx);
        const heard = knownWords(media, sourceSpan(clip)) ?? await (await transcriptEditServices.get()).hear(media, sourceSpan(clip));
        return describe(clip, heard);
      },
    },
    {
      name: 'transcript_get',
      description: 'Read the words of a timeline clip by sentence, with the place of each word in the list (word numbers are used by transcript_cut) and the time on the timeline. Free.',
      parameters: { type: 'object', properties: { clipId: CLIP } },
      handler: (args, ctx) => { const { clip, media } = target(args, ctx); return describe(clip, wordsOf(clip, media)); },
    },
    {
      name: 'transcript_find_fillers',
      description: 'List the filler words and long pauses of a timeline clip, to look at before cutting. Nothing is changed. "clear: false" means it may be a real word. Free.',
      parameters: { type: 'object', properties: { clipId: CLIP, ...CLEAN } },
      handler: (args, ctx) => { const { clip, media } = target(args, ctx); return { clipId: clip.id, found: listed(clip, suggestCuts(wordsOf(clip, media).words, sourceSpan(clip), cleanOptions(args))) }; },
    },
    {
      name: 'transcript_cut',
      description: 'Cut words, filler words or pauses out of a timeline clip and close the timeline up, picture and linked sound together, as one undo step. Give word ranges (from transcript_get) and/or ids (from transcript_find_fillers, with the same pause settings).',
      writes: true,
      parameters: {
        type: 'object',
        properties: {
          clipId: CLIP,
          words: { type: 'array', description: 'Ranges of word numbers to cut, both ends included.', items: { type: 'object', properties: { from: { type: 'number' }, to: { type: 'number' } }, required: ['from', 'to'] } },
          ids: { type: 'array', description: 'Ids from transcript_find_fillers.', items: { type: 'string' } },
          moveOthers: { type: 'boolean', description: 'Titles, captions and later clips on the other tracks move along (default true).' },
          ...CLEAN,
        },
      },
      handler: (args, ctx) => {
        const { clip, media } = target(args, ctx);
        const { words } = wordsOf(clip, media);
        const span = sourceSpan(clip);
        const { first, last } = wordsInClip(words, clip);
        const removed: number[] = [];
        for (const range of Array.isArray(args.words) ? args.words as Array<{ from: number; to: number }> : []) {
          if (!Number.isInteger(range?.from) || !Number.isInteger(range?.to) || range.from > range.to || range.from < first || range.to > last) throw new Error(`Word range ${range?.from}-${range?.to} is not in this clip (its words are ${first}-${last}).`);
          for (let i = range.from; i <= range.to; i += 1) removed.push(i);
        }
        const ids = Array.isArray(args.ids) ? args.ids.map(String) : [];
        const offered = suggestCuts(words, span, cleanOptions(args));
        const unknown = ids.filter((id) => !offered.some((entry) => entry.id === id));
        if (unknown.length) throw new Error(`Not in the list: ${unknown.join(', ')}. Call transcript_find_fillers with the same pause settings.`);
        const ranges = joinRanges([...rangesOfWords(words, removed, span), ...offered.filter((entry) => ids.includes(entry.id))]);
        if (!ranges.length) throw new Error('Say what to cut: words and/or ids.');
        const state = ctx.getState();
        const result = cutRanges(state.timelineClips, clip.id, ranges, { tracks: state.timelineTracks, fps: timelineFps(), moveOthers: args.moveOthers !== false, makeId: () => `clip-${Date.now()}-${Math.random().toString(16).slice(2, 10)}` });
        if (!result.ranges.length) throw new Error('These cuts are shorter than one frame, so nothing was changed.');
        ctx.actions.setTimelineClips(result.clips);
        return { cuts: result.ranges.length, removedSeconds: Math.round(result.removedSeconds * 1000) / 1000, pieces: result.pieces, notes: result.notes };
      },
    },
  ],
});

registerStudioToolModule(TRANSCRIPT_EDIT_TOOL_MODULE);
