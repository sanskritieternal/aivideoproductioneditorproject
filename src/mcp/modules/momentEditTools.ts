/** MCP tools: "Edit a moment" on the Timeline page. One paid change in a part of a clip; the rest of the clip stays the original file. */
import { putMoment, clipIsUsable, changesPerson, MOMENT_KINDS, MOMENT_MODEL, MOMENT_SIZES, momentUnits, planMoment, refusedChange, type MomentKind, type MomentSize } from '../../momentEdit/momentPlan.ts';
import type { MomentRequest, MomentResult } from '../../momentEdit/momentRun.ts';
import { checkLikeness, LIKENESS_ANSWERS, type LikenessAnswer } from '../../services/aiChange.ts';
import { priceText } from '../../services/priceLine.ts';
import type { MediaItem } from '../../types';
import { timelineFps } from '../../utils/timecode.ts';
import { guardPaidTools } from '../paidGuard.ts';
import { createServiceLoader } from '../serviceLoader.ts';
import { findClip, numArg, registerStudioToolModule, type StudioToolContext, type StudioToolModule } from '../toolModules.ts';

type Services = { run: (request: MomentRequest) => Promise<MomentResult>; seconds: (media: MediaItem) => Promise<number> };
export const momentEditServices = createServiceLoader<Services>(async () => {
  const [{ runMoment }, { getVideoDuration }] = await Promise.all([import('../../momentEdit/momentRun.ts'), import('../../utils/helpers.ts')]);
  return { run: runMoment, seconds: async (media) => getVideoDuration(media.url).catch(() => media.duration ?? 0) };
});

const PART = {
  clipId: { type: 'string' as const, description: 'Timeline clip id (default: the selected clip).' },
  from: { type: 'number' as const, description: 'Start of the part on the timeline, in seconds.' },
  to: { type: 'number' as const, description: 'End of the part on the timeline, in seconds.' },
  size: { type: 'string' as const, enum: [...MOMENT_SIZES], description: 'Size of the new part. Default 720p; 480p is cheapest.' },
};
const planOf = async (args: Record<string, unknown>, ctx: StudioToolContext) => {
  const clip = findClip(ctx, args.clipId);
  const state = ctx.getState();
  const media = state.mediaItems.find((item) => item.id === clip.mediaId);
  const problem = clipIsUsable(clip, media, state.timelineTracks);
  if (problem || !media) throw new Error(problem);
  const plan = planMoment(clip, numArg(args, 'from'), numArg(args, 'to'), timelineFps(), await (await momentEditServices.get()).seconds(media));
  if (plan.problem) throw new Error(plan.problem);
  const size: MomentSize = MOMENT_SIZES.includes(args.size as MomentSize) ? args.size as MomentSize : '720p';
  return { clip, media, plan, size, price: priceText({ provider: 'fal', kind: 'video', model: MOMENT_MODEL.priceModel, units: momentUnits(plan.sendSeconds, size) }) };
};

export const MOMENT_EDIT_TOOL_MODULE: StudioToolModule = guardPaidTools({
  id: 'moment-edit',
  label: 'Edit: a moment',
  tools: [
    {
      name: 'moment_edit_price',
      description: 'What "Edit a moment" would send and cost for a part of a timeline clip. Nothing is sent. Free.',
      parameters: { type: 'object', properties: PART, required: ['from', 'to'] },
      handler: async (args, ctx) => { const { clip, plan, size, price } = await planOf(args, ctx); return { clipId: clip.id, from: plan.from, to: plan.to, sentSeconds: Math.round(plan.sendSeconds * 100) / 100, size, model: MOMENT_MODEL.label, price }; },
    },
    {
      name: 'moment_edit_run',
      description: `Make ONE change in a part of a timeline clip (${MOMENT_MODEL.label}): light, place, camera angle, or remove an object or a person. Only that part is sent, with up to a second on each side; before and after it the clip stays the original file. The new part goes into the timeline as one undo step. When a person is changed, likeness is the user's own answer to "Who is in the video?": ask the user, never assume it. Watermarks, logos and faces are not changed. Takes several minutes.`,
      writes: true,
      cost: 'paid',
      parameters: {
        type: 'object',
        properties: {
          ...PART,
          kind: { type: 'string', enum: MOMENT_KINDS.map((entry) => entry.id), description: 'What kind of change it is.' },
          instruction: { type: 'string', description: 'The one change, in a sentence. For a removal: what to remove.' },
          changesPerson: { type: 'boolean', description: 'True when a person looks different after the change.' },
          likeness: { type: 'string', enum: LIKENESS_ANSWERS.map((answer) => answer.id), description: 'Needed when a person is changed. own: the user is in the video. agreed: the person agreed (needs person). synthetic: an AI-made or drawn character. not-agreed: stops.' },
          person: { type: 'string', description: 'Name of the person who agreed. Stays in the project.' },
        },
        required: ['from', 'to', 'kind', 'instruction'],
      },
      handler: async (args, ctx) => {
        const kind = args.kind as MomentKind;
        if (!MOMENT_KINDS.some((entry) => entry.id === kind)) throw new Error(`kind must be one of ${MOMENT_KINDS.map((entry) => entry.id).join(', ')}.`);
        const instruction = typeof args.instruction === 'string' ? args.instruction : '';
        const refused = refusedChange(kind, instruction);
        if (refused) throw new Error(refused);
        const asks = changesPerson(kind, instruction, args.changesPerson === true);
        const check = asks ? checkLikeness(args.likeness as LikenessAnswer, typeof args.person === 'string' ? args.person : '') : null;
        if (check && (!check.consent || !LIKENESS_ANSWERS.some((answer) => answer.id === args.likeness))) throw new Error(`${check.message || 'likeness is not valid.'} Ask the user who is in the video and pass likeness.`);
        const { clip, media, plan, size, price } = await planOf(args, ctx);
        const result = await (await momentEditServices.get()).run({ media, plan, kind, instruction, size, personTicked: args.changesPerson === true, ...(check?.consent ? { consent: check.consent } : {}) });
        ctx.actions.addMediaItem(result.item);
        const next = result.fits ? putMoment(ctx.getState().timelineClips, { clipId: clip.id, mediaId: clip.mediaId, speed: clip.speed || 1, start: plan.start, seconds: plan.seconds }, result.item, () => `clip-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`) : null;
        if (next) ctx.actions.setTimelineClips(next);
        return { mediaId: result.item.id, name: result.item.name, inTimeline: Boolean(next), price, ...(next ? {} : { note: result.note || 'The clip changed in the meantime, so the new part is only in the Media Bin.' }) };
      },
    },
  ],
});

registerStudioToolModule(MOMENT_EDIT_TOOL_MODULE);
