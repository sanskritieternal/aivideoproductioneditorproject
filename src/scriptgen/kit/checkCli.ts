// The command-line checker of the generator kit (tools/check.mjs). It is the app's own project check (src/scriptgen/checker) bundled into one file,
// so a chat tool, an agent or a person can check a project folder without the app: node tools/check.mjs <project folder>.
// It reads the five project files and the YouTube extra, and the Library's niches, structures and limits from library.json beside this file.
// scripts/build-kit-checker.mjs makes the bundle; a test fails when the bundle is older than this code.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkProject, type CheckContext, type ProjectFiles } from '../checker/core.ts';

export const PROJECT_FILE_NAMES: Array<[keyof ProjectFiles, string]> = [
  ['brief', '1_Brief.md'], ['research', '2_Research.md'], ['bible', '3_Production_Bible.md'], ['script', '4_Script.txt'], ['shots', '5_Shots.md'], ['youtube', 'Extras/YouTube_Metadata.md'],
];

export type CheckCliResult = { exitCode: number; lines: string[] };

/** Reads a project folder and the Library context, runs the check and returns the lines to print and the exit code (0 clean, 1 errors, 2 could not run). */
export const runCheck = (folder: string, contextPath: string): CheckCliResult => {
  if (!folder || !existsSync(folder)) return { exitCode: 2, lines: [`The project folder was not found: ${folder || '(none given)'}`, 'Usage: node check.mjs <project folder>'] };
  if (!existsSync(contextPath)) return { exitCode: 2, lines: [`library.json was not found next to the checker (${contextPath}). Write the kit again from the app.`] };
  let context: CheckContext;
  try { context = JSON.parse(readFileSync(contextPath, 'utf8')) as CheckContext; } catch { return { exitCode: 2, lines: ['library.json could not be read. Write the kit again from the app.'] }; }
  const files: ProjectFiles = {};
  for (const [key, name] of PROJECT_FILE_NAMES) {
    const path = join(folder, name);
    if (existsSync(path)) files[key] = readFileSync(path, 'utf8');
  }
  const result = checkProject(files, context);
  const lines = [`Checked ${folder}`, `${result.errors.length} error${result.errors.length === 1 ? '' : 's'}, ${result.warnings.length} warning${result.warnings.length === 1 ? '' : 's'}; ${result.scenes} scenes, ${result.shots} shots.`];
  for (const error of result.errors) lines.push(`ERROR   ${error}`);
  for (const warning of result.warnings) lines.push(`warning ${warning}`);
  lines.push(result.errors.length ? 'Fix the errors, then check again. The app refuses to import a project with errors.' : 'No errors: the project can be imported.');
  return { exitCode: result.errors.length ? 1 : 0, lines };
};

const isMain = typeof process !== 'undefined' && process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
if (isMain) {
  const result = runCheck(process.argv[2] ? resolve(process.argv[2]) : '', join(dirname(fileURLToPath(import.meta.url)), 'library.json'));
  for (const line of result.lines) console.log(line);
  process.exit(result.exitCode);
}
