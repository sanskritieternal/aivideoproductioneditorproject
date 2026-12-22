/** MCP tools: Split into Layers. Each tool runs the page's own handler. Looking for the parts and splitting can cost credits, so they need confirm. */
import { createLivePageModule } from '../livePageTools.ts';
import { registerStudioToolModule } from '../toolModules.ts';

const percent = (description: string) => ({ type: 'number' as const, description });

export const LAYER_SPLIT_TOOL_MODULE = createLivePageModule({
  id: 'layersplit',
  label: 'Edit: Split into Layers',
  prefix: 'layersplit_',
  ns: 'layersplit',
  workspace: 'LAYER_SPLIT' as never,
  pageName: 'Split into Layers',
  settingsHelp: 'Keys: fillModel (the model that fills the gaps behind the parts).',
  actions: [
    { name: 'open_picture', description: 'Open a picture of the media bin.', parameters: { mediaId: { type: 'string', description: 'Id from layersplit_get_state, info.pictures.' } }, required: ['mediaId'] },
    { name: 'find_parts', description: 'Let the picture model from Settings name the parts and where they are. Starts and returns at once: read layersplit_get_state until info.busy is empty.', cost: 'paid' },
    { name: 'add_part', description: 'Add a part to cut out, in front of the others.', parameters: { name: { type: 'string' }, x: percent('Left edge, percent of the width.'), y: percent('Top edge, percent of the height.'), width: percent('Percent of the width.'), height: percent('Percent of the height.') }, required: ['name', 'x', 'y', 'width', 'height'] },
    { name: 'remove_part', description: 'Take a part off the list.', parameters: { partId: { type: 'string', description: 'Id from info.parts.' } }, required: ['partId'] },
    { name: 'split', description: 'Cut out every part (one paid request each) and fill the gaps behind them (one paid request). Starts and returns at once. What was made before for the same boxes is used again.', cost: 'paid' },
    { name: 'send_to', description: 'Open the finished layers in the Photo, Design or Composite page. A design that has something on it keeps it.', parameters: { page: { type: 'string', enum: ['photo', 'design', 'composite'] } }, required: ['page'] },
  ],
});

registerStudioToolModule(LAYER_SPLIT_TOOL_MODULE);
