// The checker for a generated project. The same rules as check_project.py (see qa-reports/6_SCRIPT_GENERATOR_CHECKER.md), reading the
// structures and niche names from the Library instead of the generator folder.
import { youtubeDefinitionOf, youtubeLimitsOf } from '../extraLimits.ts';
import type { ExtraDefinition, Niche, RunSnapshots, ScriptGenSettings, Structure } from '../types.ts';
import type { CheckContext } from './core.ts';

export { checkProject } from './core.ts';
export type { CheckContext, CheckResult, ProjectFiles } from './core.ts';

/** The context the checker needs, taken from what the Library holds. The YouTube numbers come from the Library's YouTube extra, so editing one there changes the next check at once. */
export const contextFromLibrary = (library: { niches: Pick<Niche, 'id'>[]; structures: Pick<Structure, 'id' | 'beats'>[]; settings: Pick<ScriptGenSettings, 'frameRules'> & Partial<Pick<ScriptGenSettings, 'presetAliases'>>; extras?: Array<Pick<ExtraDefinition, 'id' | 'name' | 'limitNumbers' | 'checkedOn'>> }): CheckContext => ({
  nicheIds: library.niches.map((niche) => niche.id),
  structures: library.structures.map((structure) => ({ id: structure.id, beats: structure.beats })),
  frameMinSeconds: library.settings.frameRules.minSeconds,
  presetAliases: library.settings.presetAliases ?? {},
  cameraGrammar: true,
  lockWordLimit: 14,
  youtubeLimits: youtubeLimitsOf(library.extras),
  youtubeLimitsCheckedOn: youtubeDefinitionOf(library.extras)?.checkedOn ?? '',
});

/**
 * The context for checking one run. A run keeps its own copy of the niche, structure and frame rules from the moment its brief is
 * approved (mockups 02, 06 and 11), so the check judges it by that copy: editing or deleting a structure in the Library later must
 * not change the errors of a run that already used it. Where the run holds no copy (an old run) the Library's items are used.
 */
export const contextForRun = (
  run: { snapshots?: Pick<RunSnapshots, 'niche' | 'structure' | 'frameRules'> | null },
  library: Parameters<typeof contextFromLibrary>[0],
): CheckContext => {
  const base = contextFromLibrary(library);
  const copy = run.snapshots;
  if (!copy) return base;
  const nicheIds = copy.niche && !base.nicheIds.includes(copy.niche.id) ? [...base.nicheIds, copy.niche.id] : base.nicheIds;
  const structures = copy.structure
    ? [...base.structures.filter((structure) => structure.id !== copy.structure!.id), { id: copy.structure.id, beats: copy.structure.beats }]
    : base.structures;
  const minSeconds = Number(copy.frameRules?.minSeconds);
  return { ...base, nicheIds, structures, frameMinSeconds: Number.isFinite(minSeconds) && minSeconds > 0 ? minSeconds : base.frameMinSeconds };
};

/** The one-line summary the Python checker printed for a project. */
export const summaryLine = (name: string, result: { shots: number; scenes: number; errors: unknown[]; warnings: unknown[] }): string =>
  `${name}: ${result.shots} shots in ${result.scenes} scenes — ${result.errors.length} errors, ${result.warnings.length} warnings`;
