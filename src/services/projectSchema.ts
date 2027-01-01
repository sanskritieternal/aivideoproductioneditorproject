/**
 * Project file versioning.
 *
 * project.json carries `version`. Until now it was written and never read, and the saver copies only the keys it knows,
 * so a key added by a newer build (or by another branch of this app) was silently dropped on the next save.
 *
 * - A file with a higher version than this build understands opens read-only: saving over it could lose data.
 * - Top-level keys this build does not know are kept and written back unchanged.
 * - Migrations are an ordered list; each step upgrades exactly one version. The list is empty today (version 2 is
 *   current) and is where Release 1b adds the move to stable shot and scene ids.
 */

export const PROJECT_SCHEMA_VERSION = 2;

/** Top-level keys the saver writes itself. Anything else found on load is carried through untouched. */
export const KNOWN_PROJECT_KEYS: ReadonlySet<string> = new Set([
  'version', 'name', 'savedAt', 'storyBible', 'collaboration', 'sync', 'references', 'avatars', 'mediaItems',
  'timelineClips', 'timelineTracks', 'sequenceMarkers', 'moduleExtras', 'waveformCache', 'projectHub', 'reviewData',
  'namingTemplates', 'usageLedger', 'costSettings', 'nodeGraph', 'designCanvas', 'setDesign', 'sceneMap', 'sceneWall',
  'worldGen', 'previs', 'cueTimeline', 'choreography', 'auteurScript',
  // Added by the loader, never part of the file.
  'recovery', 'passthrough', 'schemaStatus',
]);

export type SchemaStatus =
  | { state: 'ok'; fileVersion: number }
  | { state: 'newer'; fileVersion: number; supported: number };

export const readFileVersion = (project: unknown): number => {
  const value = (project as { version?: unknown } | null)?.version;
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 1;
};

export const checkSchemaVersion = (fileVersion: number, supported: number = PROJECT_SCHEMA_VERSION): SchemaStatus =>
  fileVersion > supported ? { state: 'newer', fileVersion, supported } : { state: 'ok', fileVersion };

export const extractPassthrough = (project: unknown): Record<string, unknown> => {
  const out: Record<string, unknown> = {};
  if (!project || typeof project !== 'object') return out;
  for (const [key, value] of Object.entries(project as Record<string, unknown>)) {
    if (!KNOWN_PROJECT_KEYS.has(key)) out[key] = value;
  }
  return out;
};

/** Passthrough keys go first so a key the saver knows always wins. */
export const applyPassthrough = <T extends Record<string, unknown>>(known: T, passthrough: Record<string, unknown> | undefined): T =>
  ({ ...(passthrough || {}), ...known }) as T;

export type Migration = { from: number; to: number; migrate: (project: Record<string, unknown>) => Record<string, unknown> };

/** Release 1b appends here. Each entry must raise the version by exactly one. */
export const PROJECT_MIGRATIONS: Migration[] = [];

export const runMigrations = (
  project: Record<string, unknown>,
  migrations: Migration[] = PROJECT_MIGRATIONS,
  target: number = PROJECT_SCHEMA_VERSION,
): { project: Record<string, unknown>; migrated: boolean; from: number; to: number } => {
  const from = readFileVersion(project);
  let current = from;
  let next = project;
  while (current < target) {
    const step = migrations.find((m) => m.from === current);
    if (!step) break; // no step: the file keeps its version and still loads as before
    if (step.to !== current + 1) throw new Error(`Migration ${step.from}->${step.to} must raise the version by exactly one.`);
    next = { ...step.migrate(next), version: step.to };
    current = step.to;
  }
  return { project: next, migrated: current !== from, from, to: current };
};

// What was loaded from each folder, so the next save of that folder writes the unknown keys back.
const passthroughByFolder = new Map<string, Record<string, unknown>>();

export const rememberPassthrough = (folderPath: string, bag: Record<string, unknown>): void => {
  if (Object.keys(bag).length === 0) passthroughByFolder.delete(folderPath);
  else passthroughByFolder.set(folderPath, bag);
};

export const recalledPassthrough = (folderPath: string): Record<string, unknown> | undefined => passthroughByFolder.get(folderPath);

export const forgetPassthroughForTests = (): void => passthroughByFolder.clear();
