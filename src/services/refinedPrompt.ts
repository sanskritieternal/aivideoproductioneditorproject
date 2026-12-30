// A self-refined picture prompt belongs to the settings it was made with (audit F-0058): change the light, the lens, the wardrobe or
// the look and it is no longer used.
import type { ShotPrompt } from '../types';

export const lookKey = (shot: ShotPrompt, project: readonly (string | undefined)[]): string => JSON.stringify([
  shot.prompt || shot.description || '', shot.shotTypePresetId, shot.lightingPresetId, shot.cameraAngle, shot.lensPresetId, shot.cameraPresetId,
  shot.cameraYaw, shot.cameraPitch, shot.directorPersonaOverride, shot.outfitSelections, shot.leaveOut, shot.creativeDNAOverride,
  shot.filmLookOverride, shot.compositionPresetId, shot.weatherPresetId, shot.focalLengthMm, shot.apertureStop, ...project,
].map((value) => value ?? null));

/** The saved refined prompt, when it was made with the settings the shot has now; else ''. */
export const usableRefinement = (shot: ShotPrompt, project: readonly (string | undefined)[]): string =>
  (shot.continuityRefinedFor === lookKey(shot, project) ? shot.continuityRefinedPrompt?.trim() || '' : '');
