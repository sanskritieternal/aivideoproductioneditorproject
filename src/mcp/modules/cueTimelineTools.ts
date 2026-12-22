/** MCP tools: Script Cue Timeline — compare the loaded clip with the script and work through the match report. */
import { createLivePageModule } from '../livePageTools.ts';
import { registerStudioToolModule } from '../toolModules.ts';

export const CUE_TIMELINE_TOOL_MODULE = createLivePageModule({
  id: 'cue-timeline',
  label: 'Script Cue Timeline',
  prefix: 'cue_timeline_',
  ns: 'cueTimeline',
  workspace: 'SCRIPT_CUE_TIMELINE',
  pageName: 'Script Cue Timeline',
  settingsHelp: 'Key: model (video model id, listed in info.models).',
  actions: [
    { name: 'load_video', action: 'loadVideo', description: 'Load the clip to check from an http or https address.', parameters: { url: { type: 'string' } }, required: ['url'] },
    { name: 'check_clip', action: 'checkClip', description: 'A video model watches the loaded clip and marks each script part shown, partly shown or missing, with suggested times. Suggestions are not cues until confirmed, and cues that have a time are never changed. The result is in info.report.', parameters: { shotId: { type: 'string', description: 'Compare with this shot only (info.shots). Left out: the whole script.' } }, cost: 'paid' },
    { name: 'confirm_times', action: 'confirmTimes', description: 'Turn suggested times into cues. Ask the user first: this means a person looked at them.', parameters: { partIds: { type: 'array', items: { type: 'string' }, description: 'Part ids of info.report.parts. Left out: all that have a suggested time.' } } },
    { name: 'set_result', action: 'setResult', description: 'Set and confirm the result of one part.', parameters: { partId: { type: 'string' }, status: { type: 'string', enum: ['shown', 'partly', 'missing'] } }, required: ['partId', 'status'] },
    { name: 'send_to_requests', action: 'sendToRequests', description: 'Add one change request with all confirmed missing and partly shown parts that are not in Requests yet.', parameters: { shotId: { type: 'string', description: 'The shot to make again. Left out: the shot of the report.' } } },
  ],
});
registerStudioToolModule(CUE_TIMELINE_TOOL_MODULE);
