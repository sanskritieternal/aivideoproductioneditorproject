/**
 * MCP tools: AI Clipping. Every tool runs the page's own handler, so the clips an agent makes are the clips the user sees. Finding moments, asking
 * the text model and asking for the speaker's place can cost credits, so they need confirm and pass the paid-tool check.
 */
import { createLivePageModule } from '../livePageTools.ts';
import { registerStudioToolModule } from '../toolModules.ts';

const clipId = { type: 'string' as const, description: 'Clip id from clipping_get_state, info.clips.' };
const query = { type: 'string' as const, description: 'What happens or is said in the moment.' };

export const CLIPPING_TOOL_MODULE = createLivePageModule({
  id: 'clipping',
  label: 'Create: AI Clipping',
  prefix: 'clipping_',
  ns: 'clipping',
  workspace: 'AI_CLIPPING' as never,
  pageName: 'AI Clipping',
  settingsHelp: 'Keys: wish (what the clips should be about), shape 9:16|4:5|1:1|16:9, count 1-20, minSeconds and maxSeconds 15-90, timesOnly (only the times: no cuts, crop or files), captionStyleId.',
  actions: [
    { name: 'open_video', description: 'Open a long video from this computer. Saved work on the same file is opened again.', parameters: { videoPath: { type: 'string', description: 'Full path of the video file.' } }, required: ['videoPath'] },
    { name: 'find_moments', description: 'Turn the speech into words and let the text model choose the best moments. Starts and returns at once: read clipping_get_state until info.busy is null. What was already heard is not paid for again.', cost: 'paid' },
    { name: 'search', description: 'Find a moment by the words that are said. Free; needs the transcript.', parameters: { query }, required: ['query'], writes: false },
    { name: 'ask', description: 'Find a moment by its meaning, with the text model. Starts and returns at once; the places come in info.found.', parameters: { query }, required: ['query'], cost: 'paid' },
    { name: 'add_found', description: 'Make a clip from a found place.', parameters: { index: { type: 'number', description: 'Place in info.found, from 0.' } }, required: ['index'] },
    { name: 'set_clip', description: 'Approve or reject a clip, change its title, or switch its captions.', parameters: { clipId, status: { type: 'string', enum: ['new', 'approved', 'rejected'] }, title: { type: 'string' }, captions: { type: 'boolean' } }, required: ['clipId'] },
    { name: 'trim_clip', description: 'Move the start or the end by one word or one sentence. A word is never cut, and the clip stays between 15 and 90 seconds.', parameters: { clipId, edge: { type: 'string', enum: ['start', 'end'] }, by: { type: 'string', enum: ['word', 'sentence'] }, direction: { type: 'number', description: '1 = later, -1 = earlier.' } }, required: ['clipId', 'edge', 'by', 'direction'] },
    { name: 'set_crop', description: 'Set where the subject is, for the shot at `time` or (point: true) for exactly that moment, so the frame glides between points.', parameters: { clipId, x: { type: 'number', description: 'Middle of the subject: 0 left, 1 right.' }, y: { type: 'number', description: '0 top, 1 bottom.' }, time: { type: 'number', description: 'Seconds in the original video, inside the clip.' }, point: { type: 'boolean' } }, required: ['clipId', 'x'] },
    { name: 'suggest_crop', description: 'Send one picture of each shot without a position to the picture model, which says where the speaker is. For one clip, or for all approved clips. Starts and returns at once.', parameters: { clipId }, cost: 'paid' },
    { name: 'export_approved', description: 'Save all approved clips as MP4 files. Free. The first time, the user is asked for a folder on the screen. Starts and returns at once.' },
    { name: 'send_to_timeline', description: 'Put one clip on the timeline at the playhead; it is saved as a file first. Free. Starts and returns at once.', parameters: { clipId }, required: ['clipId'] },
    { name: 'stop', description: 'Stop what is running. What was finished is kept.' },
  ],
});

registerStudioToolModule(CLIPPING_TOOL_MODULE);
