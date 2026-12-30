import type { DirectorShot, DirectorTreatment, ShotPrompt } from '../types.ts';
import { LIGHTING_PRESET_OPTIONS, SHOT_TYPE_PRESET_OPTIONS, resolvePresetId, type PresetOption } from '../data/shotPresetIds.ts';
import { LIGHTING_ALIASES, SHOT_TYPE_ALIASES, normalizePresetId } from '../data/shotPresetNames.ts';

export type DirectorPlanValidation = {
  ok: boolean;
  errors: string[];
  warnings: string[];
  treatment: DirectorTreatment | null;
};

const text = (value: unknown) => typeof value === 'string' ? value.trim() : '';
const positive = (value: unknown) => Number.isInteger(Number(value)) && Number(value) > 0 ? Number(value) : undefined;
const strings = (value: unknown) => Array.isArray(value) ? value.map(text).filter(Boolean) : [];

/** Validate provider or imported JSON before it can reach a saved production plan. */
export const validateDirectorTreatment = (input: unknown): DirectorPlanValidation => {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!input || typeof input !== 'object') return { ok: false, errors: ['The shot plan must be a JSON object.'], warnings, treatment: null };
  const raw = input as any;
  if (!Array.isArray(raw.shots) || raw.shots.length === 0) return { ok: false, errors: ['The shot plan must contain at least one shot.'], warnings, treatment: null };
  const seenNumbers = new Set<number>();
  const seenSceneSlots = new Set<string>();
  const shots: DirectorShot[] = [];
  // Preset names a plan uses that the editor does not have, with the shots that use them (B-014).
  const unknownPresets = new Map<string, number[]>();
  const presetId = (kind: string, options: PresetOption[], aliases: Record<string, string>, value: string, fallback: string, shot: number) => {
    const written = value || fallback;
    const normalized = normalizePresetId(written);
    const known = resolvePresetId(options, aliases[normalized] || written);
    if (known) return known;
    const key = `${kind} “${written}”`;
    unknownPresets.set(key, [...(unknownPresets.get(key) || []), shot]);
    return written;
  };
  raw.shots.forEach((entry: any, index: number) => {
    const label = `Shot ${index + 1}`;
    if (!entry || typeof entry !== 'object') { errors.push(`${label} is not an object.`); return; }
    const shotNumber = positive(entry.shotNumber ?? entry.shot);
    const sceneNumber = positive(entry.sceneNumber);
    const sceneShotNumber = positive(entry.sceneShotNumber);
    const prompt = text(entry.prompt);
    const description = text(entry.description);
    if (!shotNumber) errors.push(`${label} needs a positive whole shotNumber.`);
    else if (seenNumbers.has(shotNumber)) errors.push(`Shot number ${shotNumber} is duplicated.`);
    else seenNumbers.add(shotNumber);
    if ((sceneNumber && !sceneShotNumber) || (!sceneNumber && sceneShotNumber)) errors.push(`${label} must provide both sceneNumber and sceneShotNumber.`);
    if (sceneNumber && sceneShotNumber) {
      const slot = `${sceneNumber}.${sceneShotNumber}`;
      if (seenSceneSlots.has(slot)) errors.push(`Scene shot ${slot} is duplicated.`);
      seenSceneSlots.add(slot);
    } else warnings.push(`${label} has no scene assignment.`);
    if (!description) errors.push(`${label} needs a description.`);
    if (!prompt) errors.push(`${label} needs a generation prompt.`);
    if (!shotNumber || !description || !prompt) return;
    shots.push({
      shotNumber,
      ...(sceneNumber ? { sceneNumber } : {}),
      ...(sceneShotNumber ? { sceneShotNumber } : {}),
      shotLabel: text(entry.shotLabel) || (sceneNumber && sceneShotNumber ? `${sceneNumber}.${sceneShotNumber}` : undefined),
      sceneSlugline: text(entry.sceneSlugline) || undefined,
      description,
      rationale: text(entry.rationale) || 'Imported production plan',
      shotTypePresetId: presetId('shot type', SHOT_TYPE_PRESET_OPTIONS, SHOT_TYPE_ALIASES, text(entry.shotTypePresetId), 'medium', shotNumber),
      lightingPresetId: presetId('lighting', LIGHTING_PRESET_OPTIONS, LIGHTING_ALIASES, text(entry.lightingPresetId), 'natural', shotNumber),
      cameraAngle: text(entry.cameraAngle) || 'eye-level',
      prompt,
      visualTriggers: strings(entry.visualTriggers),
      characters: strings(entry.characters),
      environment: text(entry.environment) || undefined,
      props: strings(entry.props),
      cameraMovement: text(entry.cameraMovement) || undefined,
    });
  });
  if (errors.length) return { ok: false, errors, warnings, treatment: null };
  for (const [name, numbers] of unknownPresets) {
    warnings.push(`Unknown ${name} (shot ${numbers.join(', ')}): the editor shows its default for it. Pick one in the shot inspector.`);
  }
  const sceneNumbers = Array.from(new Set(shots.map((shot) => shot.sceneNumber).filter((value): value is number => Boolean(value)))).sort((a, b) => a - b);
  const analysis = raw.analysis && typeof raw.analysis === 'object' ? raw.analysis : {};
  const treatment: DirectorTreatment = {
    analysis: {
      mood: text(analysis.mood) || 'Imported plan',
      visualTheme: text(analysis.visualTheme) || 'Project style',
      pacing: text(analysis.pacing) || 'As scripted',
      keySymbols: strings(analysis.keySymbols),
    },
    shots,
    coverage: raw.coverage?.scope === 'scenes'
      ? { scope: 'scenes', sceneNumbers: (Array.isArray(raw.coverage.sceneNumbers) ? raw.coverage.sceneNumbers : []).map(Number).filter((value) => Number.isInteger(value) && value > 0) }
      : { scope: 'all', sceneNumbers },
    warnings: Array.from(new Set([...strings(raw.warnings), ...warnings])),
  };
  return { ok: true, errors, warnings, treatment };
};

const stableShotKey = (shot: Pick<ShotPrompt, 'shot' | 'sceneNumber' | 'sceneShotNumber'>) => Number.isFinite(shot.sceneNumber) && Number.isFinite(shot.sceneShotNumber)
  ? `scene:${shot.sceneNumber}:${shot.sceneShotNumber}`
  : `shot:${shot.shot}`;

const productionFields: Array<keyof ShotPrompt> = [
  // The identity and the record of what each picture was made from travel with the media, or a changed prompt looks up to date.
  'shotId', 'mediaBaseline',
  'imageUrl', 'imageVersions', 'selectedVersionIndex', 'generatedBy', 'startFrameUrl', 'endFrameUrl', 'sketchUrl', 'frameChain', 'chainedFromShotId', 'chainedFromTake', 'previousStartFrameUrl',
  'videoUrl', 'videoVersions', 'selectedVideoIndex', 'voiceoverUrl', 'voiceoverText', 'motionPrompt', 'motionReferenceUrl',
  'contextReferences', 'analysisNotes', 'continuityReview', 'cinematographyCritique', 'creativeDNAOverride',
  'cameraPresetId', 'lensPresetId', 'cameraYaw', 'cameraPitch', 'angleKeepEverything', 'directorPersonaOverride',
  'outfitSelections', 'shotTypePresetId', 'lightingPresetId', 'cameraAngle', 'usePreviousShotContext', 'previousShotContextReason',
  'filmingContinuityRefinedPrompt', 'filmingContinuityRefinementSummary', 'filmingContinuityRefinementPasses',
];

/** Keep rendered media and downstream work when a validated plan retains a stable shot slot. */
/** What the person may have set by hand and a new plan also sets (audit F-0053): kept, or taken from the plan, as they choose. */
const planFields: Array<keyof ShotPrompt> = ['motionPrompt', 'shotTypePresetId', 'lightingPresetId', 'cameraAngle', 'cameraYaw', 'cameraPitch', 'angleKeepEverything', 'voiceoverText'];

/** Whether keeping and replacing would give different shots. */
export const planReplacesSettings = (existing: readonly ShotPrompt[], proposed: readonly ShotPrompt[]): boolean => {
  const byKey = new Map(existing.map((shot) => [stableShotKey(shot), shot]));
  return proposed.some((shot) => {
    const previous = byKey.get(stableShotKey(shot));
    return Boolean(previous) && planFields.some((field) => previous![field] !== undefined && previous![field] !== '' && previous![field] !== shot[field]);
  });
};

export const preserveShotProductionData = (existing: readonly ShotPrompt[], proposed: readonly ShotPrompt[], options: { takePlan?: boolean } = {}) => {
  const byKey = new Map(existing.map((shot) => [stableShotKey(shot), shot]));
  let preserved = 0;
  const shots = proposed.map((shot) => {
    const previous = byKey.get(stableShotKey(shot));
    if (!previous) return shot;
    const next = { ...shot };
    let copied = false;
    for (const field of productionFields) {
      if (options.takePlan && planFields.includes(field)) continue;
      if (previous[field] !== undefined) { (next as any)[field] = previous[field]; copied = true; }
    }
    if (copied) preserved += 1;
    return next;
  });
  return { shots, preserved };
};
