/** MCP tools: Choreography Sketchbook. Nothing here costs money. */
import { createLivePageModule } from '../livePageTools.ts';
import { registerStudioToolModule } from '../toolModules.ts';

export const CHOREOGRAPHY_TOOL_MODULE = createLivePageModule({
  id: 'choreography',
  label: 'Choreography Sketchbook',
  prefix: 'choreography_',
  ns: 'choreography',
  workspace: 'CHOREOGRAPHY',
  pageName: 'Choreography Sketchbook',
  settingsHelp: 'This page has no settings.',
  actions: [
    { name: 'set_score', action: 'setScore', description: 'Replace the score text. The old text is kept in the Library as "Before the agent change". Lines: "entity <id> <x> <y> <z> [label] [kind=] [style=] [color=#rrggbb] [model=] [size=] [turn=]", "shot <id> [label]" with "cam", "lookAt", "focal", "aperture", "focus <m> [<m>]", "time <start> <duration>", "maneuver", "easing", "roll", "revolutions", "direction", "rig", "waypoint", "observer".', parameters: { scoreText: { type: 'string' } }, required: ['scoreText'] },
    { name: 'save_score', action: 'saveScore', description: 'Save the open score in the Library. The same name replaces the saved one.', parameters: { name: { type: 'string' } }, required: ['name'] },
    { name: 'set_time', action: 'setTime', description: 'Move the time slider, to look at the stage at this moment.', parameters: { seconds: { type: 'number' } }, required: ['seconds'] },
    { name: 'send_move', action: 'sendMove', description: 'Put the camera move, lens, focus and pace of one score shot into a Storyboard shot. Leave storyboardShot out to make a new shot at the end. Prompt, characters and other words stay. Returns what changed.', parameters: { shotId: { type: 'string', description: 'Id from info.shots.' }, storyboardShot: { type: 'number', description: 'Number from info.storyboardShots.' }, withPicture: { type: 'boolean', description: 'Use the picture from the stage as the sketch (default true).' }, clipLength: { type: 'boolean', description: 'Set the clip length too (default false).' } }, required: ['shotId'] },
    { name: 'send_pictures', action: 'sendPictures', description: 'Use the stage picture of every score shot as the sketch of its Storyboard shot. Sketches of these shots are replaced.' },
    { name: 'live_cut', action: 'liveCut', description: 'Cut between the cameras of the score and save the result as a new score in the Library. The open score does not change.', parameters: { cuts: { type: 'array', description: 'In time order: [{ "atSec": 0, "shotId": "wide" }, ...]', items: { type: 'object', properties: { atSec: { type: 'number' }, shotId: { type: 'string' } } } }, endSec: { type: 'number' }, name: { type: 'string' } }, required: ['cuts', 'endSec', 'name'] },
  ],
});
registerStudioToolModule(CHOREOGRAPHY_TOOL_MODULE);
