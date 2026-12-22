/** MCP tools: B-roll finder. Each tool runs the page's own handler. Hearing a clip, asking the text model and making a clip can cost credits, so they need confirm. */
import { createLivePageModule } from '../livePageTools.ts';
import { registerStudioToolModule } from '../toolModules.ts';

const clipId = { type: 'string' as const, description: 'Timeline clip id from broll_get_state, info.clips.' };

export const BROLL_TOOL_MODULE = createLivePageModule({
  id: 'broll',
  label: 'Edit: B-roll Finder',
  prefix: 'broll_',
  ns: 'broll',
  workspace: 'B_ROLL' as never,
  pageName: 'B-roll Finder',
  settingsHelp: 'Keys: provider pexels|pixabay, orientation landscape|portrait|any, keepSound (default false: stock sound is off), videoModel (an id from info.videoModels).',
  actions: [
    { name: 'read_clip', description: 'Show the spoken lines of a timeline clip, from its saved words or its subtitles. Free.', parameters: { clipId }, required: ['clipId'] },
    { name: 'read_script', description: 'Show the lines of the project script. Free.' },
    { name: 'hear_clip', description: 'Turn the speech of a clip without words into lines, with the transcription service from Settings. Starts and returns at once: read broll_get_state until info.busy is empty.', parameters: { clipId }, required: ['clipId'], cost: 'paid' },
    { name: 'suggest', description: 'Let the text model suggest what to show for each line that has no idea yet. Starts and returns at once.', cost: 'paid' },
    { name: 'choose_line', description: 'Choose the line the next video is placed at.', parameters: { lineId: { type: 'string', description: 'Line id from info.lines.' } }, required: ['lineId'] },
    { name: 'search', description: 'Search free stock video. Simple English words work best.', parameters: { query: { type: 'string', description: 'What to see, at most 100 characters.' } }, required: ['query'] },
    { name: 'place_video', description: 'Fetch a found video and put it on a track above the main clip, at the chosen line or at the playhead. Source, author, licence and address are saved with it. No other clip changes.', parameters: { key: { type: 'string', description: 'Key from info.results.' } }, required: ['key'], producesMedia: true },
    { name: 'place_again', description: 'Put a stock or AI clip that is in the project above the main clip once more.', parameters: { mediaId: { type: 'string', description: 'mediaId from info.used.' } }, required: ['mediaId'] },
    { name: 'make_clip', description: 'Make a clip with the chosen video model. It goes to the media bin; place it with broll_place_again. Starts and returns at once.', parameters: { prompt: { type: 'string', description: 'What the clip shows.' }, seconds: { type: 'number', description: 'Length; the nearest one the model has is used.' } }, required: ['prompt'], cost: 'paid' },
  ],
});

registerStudioToolModule(BROLL_TOOL_MODULE);
