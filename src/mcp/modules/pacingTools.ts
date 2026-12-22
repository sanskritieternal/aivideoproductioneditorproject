/** MCP tool: Analysis › Compare pace. Measures local videos with ffmpeg on this computer; free, nothing is uploaded. */
import { comparePace, HOOK_TEXT, MAX_REFERENCES, PACE_SENSITIVITY, planPace, readPace, type Pace, type PaceRaw } from '../../analysisTools/pacing.ts';
import { formatTimecode } from '../../analysisTools/framePlanner.ts';
import { getExtra } from '../projectExtras.ts';
import { registerStudioToolModule, type StudioToolModule } from '../toolModules.ts';

type Bridge = { measure: (payload: { filePath: string; threshold?: number; jobId?: string }) => Promise<Partial<PaceRaw> & { ok: boolean; error?: string }> };
const bridge = (): Bridge | undefined => (globalThis as { window?: { electron?: { pacing?: Bridge } } }).window?.electron?.pacing;
const MAX_LISTED = 200;

const describe = (pace: Pace) => ({
  ...pace,
  hook: pace.hookAt === null ? null : { at: formatTimecode(pace.hookAt), why: HOOK_TEXT[pace.hookWhy] },
  shotCount: pace.shots.length,
  shots: pace.shots.slice(0, MAX_LISTED).map((s) => ({ from: formatTimecode(s.start), to: formatTimecode(s.end) })),
  talk: pace.talk.slice(0, MAX_LISTED).map((s) => ({ from: formatTimecode(s.start), to: formatTimecode(s.end) })),
});

export const PACING_TOOL_MODULE: StudioToolModule = {
  id: 'pacing',
  label: 'Review: Compare pace',
  tools: [{
    name: 'analysis_compare_pace',
    description: `Measure shot length, talking time (an estimate from the sound), hook position and ending of up to ${MAX_REFERENCES} local reference videos and put them beside the user's episode. Free: ffmpeg on this computer, nothing is uploaded. Gives numbers with timecodes only. Use them for pace; never copy a reference's story, names or lines.`,
    parameters: {
      type: 'object',
      properties: {
        references: { type: 'array', items: { type: 'string' }, description: 'Full paths of the reference video files.' },
        episode: { type: 'string', description: "Full path of the user's episode. Left out: the storyboard plan of the open project is used when it has shots." },
        sensitivity: { type: 'string', enum: Object.keys(PACE_SENSITIVITY), description: 'How easily a change counts as a cut (default normal).' },
      },
      required: ['references'],
    },
    handler: async (args, ctx) => {
      const tools = bridge();
      if (!tools) throw new Error('Measuring a video works in the desktop app only.');
      const paths = (Array.isArray(args.references) ? args.references : []).map(String).filter(Boolean);
      if (paths.length > MAX_REFERENCES) throw new Error(`At most ${MAX_REFERENCES} references.`);
      if (!paths.length && !args.episode) throw new Error('Give at least one video.');
      const threshold = PACE_SENSITIVITY[(args.sensitivity as keyof typeof PACE_SENSITIVITY) ?? 'normal'] ?? PACE_SENSITIVITY.normal;
      const one = async (filePath: string, label: string): Promise<Pace> => {
        const out = await tools.measure({ filePath, threshold });
        if (!out.ok) throw new Error(`${label}: ${out.error || 'could not be measured.'}`);
        return readPace(out as PaceRaw);
      };
      const mine = args.episode ? await one(String(args.episode), 'Episode') : planPace(getExtra(ctx, 'shotPrompts') ?? []);
      const references: Pace[] = [];
      for (const [i, path] of paths.entries()) references.push(await one(path, `Reference ${i + 1}`));
      return { episodeFrom: args.episode ? 'video' : mine ? 'storyboard plan' : null, episode: mine ? describe(mine) : null, references: references.map(describe), comparison: comparePace(mine, references) };
    },
  }],
};
registerStudioToolModule(PACING_TOOL_MODULE);
