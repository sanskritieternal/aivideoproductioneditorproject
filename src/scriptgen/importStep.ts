// Step 7, import: the approved package of step 5 (and the YouTube file and the finished extras of step 6) goes straight into the open project, with the
// same reading, preview and merge rules as the "Script package folder" import. Nothing is written to disk. Plain functions only
// (they run under node's test runner).

import { packageFiles } from './package.ts';
import {
  applyProjectPackage, parseProjectPackage, summarizeProjectPackage,
  type ParsedProjectPackage, type ProjectPackageState, type ProjectPackageSummary,
} from '../services/projectPackage.ts';
import { applyChannelToProject, type Channel } from './channels.ts';
import type { ExtraDefinition, ProjectImport, Run } from './types.ts';

export type ImportPreview = {
  pkg: ParsedProjectPackage;
  summary: ProjectPackageSummary;
  /** What the reader said about the files (unrecognised names, missing parts). */
  warnings: string[];
  /** True when the open project already has a script, shots or references that the import will merge with. */
  projectHasContent: boolean;
};

/** Read the run's package the way the importer does and say what it would change in the open project. Given the Library's extras, the finished extras of the builder go with it (to the Publishing tab). */
export const previewImport = (run: Run, state: ProjectPackageState, aliases?: Record<string, string>, extras: readonly ExtraDefinition[] = []): ImportPreview => {
  const pkg = parseProjectPackage(packageFiles(run, aliases, extras));
  return {
    pkg,
    summary: summarizeProjectPackage(pkg, state),
    warnings: pkg.warnings,
    projectHasContent: state.shotPrompts.length > 0 || state.references.length > 0 || Boolean((state.storyBible.script ?? '').trim()),
  };
};

export const importReady = (run: Run): boolean => [1, 2, 3, 4, 5].every((step) => run.approved.includes(step));

/** Merge the package into the project state (shots are matched by scene and line and references by name, so pictures already made survive). Given the film's channel, its narrator voice and character pictures fill what the project does not have yet. */
export const applyImport = (run: Run, state: ProjectPackageState, aliases?: Record<string, string>, extras: readonly ExtraDefinition[] = [], channel: Channel | null = null, options: { /** Remove the shots the film no longer has; they are kept unless the person asks. */ removeGoneShots?: boolean } = {}) => {
  if (!importReady(run)) throw new Error('Approve steps 1 to 5 first.');
  const pkg = parseProjectPackage(packageFiles(run, aliases, extras));
  if (Object.keys(pkg.files).length === 0) throw new Error(`Nothing was recognised in the package. ${pkg.warnings.join(' ')}`.trim());
  const applied = applyProjectPackage(state, pkg, { fromRun: run.name, replaceShots: options.removeGoneShots === true });
  const fromChannel = applyChannelToProject(applied.state, channel);
  return { ...applied, state: fromChannel.state, pkg, channelVoice: fromChannel.voice, channelPictures: fromChannel.pictures };
};

/** Step 7 is done once the package has been written into a project; the record says when, where and how much. */
export const approveImport = (run: Run, record: ProjectImport, now: string = new Date().toISOString()): Run => {
  if (!importReady(run)) throw new Error('Approve steps 1 to 5 first.');
  return { ...run, projectImport: record, approved: [...new Set([...run.approved, 7])].sort((a, b) => a - b), step: Math.max(run.step, 7), updatedAt: now };
};

/** Reopening step 7 forgets the record; the project keeps what was imported. */
export const reopenImport = (run: Run, now: string = new Date().toISOString()): Run => ({ ...run, projectImport: null, approved: run.approved.filter((step) => step < 7), updatedAt: now });
