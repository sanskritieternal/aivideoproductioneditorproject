import { boardOf } from '../../services/moodboardBoard.ts';
import { calculateProjectProgress } from '../../services/projectProgress.ts';
import { getExportState } from '../../workspaces/export-pro/exportStore.ts';
import type { ReferenceItem, ShotPrompt, StoryBible } from '../../types.ts';
import { registerStudioToolModule, type StudioToolContext, type StudioToolModule } from '../toolModules.ts';

const progressFor = (ctx: StudioToolContext) => {
  const state = ctx.getState();
  const bible = (state.extras.storyBible || {}) as StoryBible;
  const references = (state.extras.references || []) as ReferenceItem[];
  const shots = (state.extras.shotPrompts || []) as ShotPrompt[];
  const timelineName = state.projectPath
    ? state.projectPath.replace(/[/\\]+$/, '').split(/[/\\]/).pop() || 'Sequence 01'
    : 'Sequence 01';
  const referenceCount = Math.max(
    boardOf(bible).items.length,
    references.filter((reference) => Boolean(reference.imageUrl)).length,
  );
  return calculateProjectProgress({
    hasProvider: Boolean(state.extras.apiKeyReady),
    referenceCount,
    shots,
    timelineClipCount: state.timelineClips.length,
    deliveryJobs: getExportState().queue,
    timelineName,
  });
};

const module: StudioToolModule = {
  id: 'project-progress',
  label: 'Project progress',
  tools: [{
    name: 'project_get_progress',
    description: 'Read separate, truthful setup-readiness, rendered-shot production, and device-local final-delivery progress for the current project.',
    parameters: { type: 'object', properties: {} },
    handler: (_args, ctx) => ({ ok: true, ...progressFor(ctx) }),
  }],
};

registerStudioToolModule(module);

export { progressFor };
