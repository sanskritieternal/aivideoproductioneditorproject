/** MCP tools: reading, sending and exporting the lighting plan of Scene Map. Editing it goes through the scene_map_light_*, _setup_* and _meter_* commands. */
import { registerStudioToolModule, type StudioToolModule } from '../toolModules.ts';
import { LIGHT_FIXTURES, LIGHT_SHAPERS } from '../../scene/lightFixtures.ts';
import { gearList } from '../../shotdesigner/lightingExport.ts';
import { fileForAgent, lightingFile, putLightInShots } from '../../shotdesigner/lightingActions.ts';
import { lightingFrameSvg, readLighting } from '../../shotdesigner/lightingRead.ts';
import { getBridge, getHost } from '../../shotdesigner/session.ts';

const shotIdOf = (key: unknown): string | null => {
  if (key === undefined || key === null || key === '') return null;
  const shot = getHost().stage.shots.find((entry) => entry.id === key || `${entry.number}${entry.version}`.toUpperCase() === String(key).toUpperCase());
  if (!shot) throw new Error(`No shot "${key}".`);
  return shot.id;
};
const shotId = { type: 'string' as const, description: 'Shot ID or code such as 1A. Left out: the lights as they stand, seen by the active camera.' };

export const SCENE_LIGHTING_TOOL_MODULE: StudioToolModule = {
  id: 'scene-lighting',
  label: 'Lighting plan',
  tools: [
    {
      name: 'scene_map_lighting_list_gear',
      description: 'The real lights that can go on the plan, with watts, reflectors, brightness figures and the source of the figures, and the six light shapers.',
      parameters: { type: 'object', properties: {} },
      handler: () => ({ lights: LIGHT_FIXTURES, shapers: LIGHT_SHAPERS }),
    },
    {
      name: 'scene_map_lighting_get',
      description: 'Read the lighting of a shot: lights with role and direction, reading on the face, contrast, meters, power estimate, notes, words for AI shots and the gear list. Power is only an estimate; always tell the user an electrician must check it.',
      parameters: { type: 'object', properties: { shotId } },
      handler: (args) => { const host = getHost(); const reading = readLighting(host, shotIdOf(args.shotId)); return { ...reading, setups: host.stage.plan?.lighting?.setups ?? [], gearList: gearList(host) }; },
    },
    {
      name: 'scene_map_lighting_frame',
      description: 'Simple picture of a shot lit by the plan, as SVG.',
      parameters: { type: 'object', properties: { shotId } },
      handler: (args) => { const frame = lightingFrameSvg(getHost(), shotIdOf(args.shotId)); if (!frame) throw new Error('There is no camera in the plan.'); return frame; },
    },
    {
      name: 'scene_map_lighting_to_storyboard',
      description: 'Put the light words into the prompt of the linked Storyboard shots, and the lit picture as their sketch. A lighting preset of these shots is removed. Makes no AI picture and costs nothing.',
      writes: true,
      parameters: { type: 'object', properties: { shotIds: { type: 'array', items: { type: 'string' }, description: 'Shot IDs or codes. Left out: all.' }, withFrames: { type: 'boolean', description: 'Replace the sketch too (default true).' } } },
      handler: async (args) => { const { sent, skipped } = await putLightInShots(Array.isArray(args.shotIds) && args.shotIds.length ? (args.shotIds as unknown[]).map((key) => shotIdOf(key)!) : undefined, args.withFrames !== false); return { sent, skipped }; },
    },
    {
      name: 'scene_map_lighting_export',
      description: 'The lighting plan with gear list as PDF (base64), or the gear list as CSV text.',
      parameters: { type: 'object', properties: { format: { type: 'string', enum: ['pdf', 'csv'] } }, required: ['format'] },
      handler: (args) => fileForAgent(lightingFile(args.format === 'csv' ? 'csv' : 'pdf', getBridge()?.getProjectName?.() || 'Lighting plan')),
    },
  ],
};
registerStudioToolModule(SCENE_LIGHTING_TOOL_MODULE);
