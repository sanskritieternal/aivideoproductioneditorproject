// PRESET_IDS.md, made from the app's own lists, so the ids a generator writes can never differ from the ids the app accepts. Plain code.

import { CAMERA_MOVEMENT_PRESETS, CAMERA_PRESET_OPTIONS, LENS_PRESET_OPTIONS, LIGHTING_PRESET_OPTIONS, SHOT_TYPE_PRESET_OPTIONS } from '../../data/shotPresetIds.ts';
import { FOCUS_OPTIONS, PACE_OPTIONS, STABILITY_OPTIONS } from '../../data/cameraFeel.ts';
import { COMPOSITION_PRESETS } from '../../data/compositionData.ts';
import { WEATHER_PRESETS } from '../../data/weatherData.ts';
import { EYELINE_PRESETS, SCREEN_SIDE_PRESETS } from '../../data/eyelineData.ts';
import { FILM_LOOKS } from '../../data/filmLookData.ts';
import { AUDIO_POLICIES } from '../../services/audioPolicy.ts';
import { DIRECTOR_PERSONA_IDS } from '../../data/directorPersonaIds.ts';
import { VIDEO_RESOLUTION_LADDER } from '../../config/videoResolutionLadder.ts';
import { DNA_FIELDS, SCRIPT_LENGTHS, COMMERCIAL_SUBJECT_IDS } from '../bibleFields.ts';
import { PRODUCTION_FORMATS } from '../brief.ts';
import { TRANSITION_IDS } from '../shots.ts';
import { VOICE_SOURCES } from '../shotIds.ts';
import { SCRIPT_LANGUAGES } from '../../services/narratorSuggestion.ts';

type Option = { id: string; label?: string };

const table = (heading: string, field: string, options: Option[]): string[] => [
  `## ${heading} — \`${field}\``, '', '| Label in the app | Write this |', '|---|---|',
  ...options.map((option) => `| ${option.label ?? option.id} | \`${option.id}\` |`), '',
];

const list = (heading: string, field: string, ids: readonly string[]): string[] => [`## ${heading} — \`${field}\``, '', ids.map((id) => `\`${id}\``).join(', '), ''];

/** The whole file. Nothing in it is typed by hand: every id comes from the app's data. */
export const presetIdsMarkdown = (): string => {
  const lines: string[] = [
    '# Preset ids — what to write in the package files', '',
    'Generated from the app\'s own lists. The app shows a label and stores an id; the files must hold the **id**. A label is copied in as written and the app then shows "Auto" or "No Movement". Do not invent an id that is not in this file.', '',
    ...table('Camera movement', 'cameraMovementPreset, cameraMovementPreset2', CAMERA_MOVEMENT_PRESETS),
    ...table('Camera', 'cameraPresetId', CAMERA_PRESET_OPTIONS),
    ...table('Lens', 'lensPresetId', LENS_PRESET_OPTIONS),
    ...table('Shot type', 'shotTypePresetId', SHOT_TYPE_PRESET_OPTIONS),
    ...table('Lighting', 'lightingPresetId', LIGHTING_PRESET_OPTIONS),
    ...table('Focus', 'focusStyle', FOCUS_OPTIONS.filter((option) => option.id !== 'none')),
    ...table('Camera stability', 'cameraStability', STABILITY_OPTIONS.filter((option) => option.id !== 'none')),
    ...table('Camera pace', 'cameraPace', PACE_OPTIONS.filter((option) => option.id !== 'none')),
    ...table('Frame composition', 'compositionPresetId', COMPOSITION_PRESETS),
    ...table('Weather', 'weatherPresetId', WEATHER_PRESETS),
    ...table('Where the subject looks', 'eyelinePresetId', EYELINE_PRESETS),
    ...table('Side of the frame', 'screenSideId', SCREEN_SIDE_PRESETS),
    ...table('Sound policy', 'audioPolicy', AUDIO_POLICIES.filter((option) => option.id !== 'auto')),
    ...list('Video size', 'videoResolution (a shot or the project)', VIDEO_RESOLUTION_LADDER),
    ...list('Transitions', 'transitionOut.type', TRANSITION_IDS),
    ...list('Voice source of a shot', 'voiceSource', VOICE_SOURCES),
    ...list('Director personas', 'directorPersonaOverride, directorPersona', DIRECTOR_PERSONA_IDS),
    ...list('Production formats', 'productionFormat', PRODUCTION_FORMATS),
    ...list('Script length types', 'projectType', SCRIPT_LENGTHS),
    ...list('Commercial subjects', 'commercialSubject', COMMERCIAL_SUBJECT_IDS),
    ...list('Project language codes', 'projectLanguage', SCRIPT_LANGUAGES.map((language) => language.code)),
    '## Creative DNA — bible §10 and `creativeDNAOverride`', '', ...DNA_FIELDS.filter((field) => field.options).map((field) => `- \`${field.key}\`: ${field.options!.map((option) => `\`${option}\``).join(', ')}`), '',
    '## Film looks — `filmLook`, `filmLookSecondary`, `filmLookLayers`', '', '| Type | Label in the app | Write this |', '|---|---|---|',
    ...FILM_LOOKS.map((look) => `| ${look.type} | ${look.label} | \`${look.id}\` |`), '',
  ];
  return lines.join('\n');
};
