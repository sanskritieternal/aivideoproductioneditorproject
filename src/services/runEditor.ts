// The editor window's side of background runs (plan 109): it allows each spend and puts each result into its own project,
// on screen when that project is open, otherwise into its saved copy.
import { appendNew, mergeRun, recordKey, recordLabel, type RunOutput } from './runMerge.ts';

type List = 'shotPrompts' | 'references';

export type OpenProject = {
  path: string | null;
  records: (list: List) => any[];
  update: (list: List | 'mediaItems', change: (records: any[]) => any[]) => void;
  addUsage: (entries: any[]) => void;
};

export type SavedChange = { field: string; value: (previous: any) => any };

export const samePath = (a: string | null | undefined, b: string | null | undefined) => {
  const tidy = (value: string) => value.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
  return Boolean(a && b && tidy(a) === tidy(b));
};

const describe = (conflicts: Array<{ label: string; reason: string }>, orphaned: Array<{ label: string }>) => [
  ...conflicts.map((entry) => `${entry.label}: ${entry.reason}`),
  ...orphaned.map((entry) => `${entry.label} is no longer in the project. The file is kept in the project folder.`),
].join(' ');

const merge = (output: RunOutput, records: any[]) => mergeRun([output.before], [output.after], records, recordKey, recordLabel);

const changesOf = (output: RunOutput): SavedChange[] => {
  const changes: SavedChange[] = [{ field: output.list, value: (previous: any[] = []) => merge(output, previous).records }];
  if (output.media.length) changes.push({ field: 'mediaItems', value: (previous: any[] = []) => appendNew([], output.media, previous) });
  return changes;
};

export const createRunApplier = (openProject: () => OpenProject, writeSaved: (folder: string, changes: SavedChange[], usage: any[]) => Promise<void>) => {
  // One at a time: two results for a closed project must not write its file over each other.
  let chain: Promise<unknown> = Promise.resolve();
  return (projectPath: string, outputs: RunOutput[]): Promise<{ review?: string }> => {
    const next = chain.then(async () => {
      const notes: string[] = [];
      const open = openProject();
      if (samePath(open.path, projectPath)) {
        for (const output of outputs) {
          const result = merge(output, open.records(output.list));
          notes.push(describe(result.conflicts, result.orphaned));
          for (const change of changesOf(output)) open.update(change.field as List, change.value);
          if (output.usage.length) open.addUsage(output.usage);
        }
      } else {
        for (const output of outputs) {
          let note = '';
          const changes = changesOf(output);
          changes[0] = {
            field: output.list,
            value: (previous: any[] = []) => {
              const result = merge(output, previous);
              note = describe(result.conflicts, result.orphaned);
              return result.records;
            },
          };
          await writeSaved(projectPath, changes, output.usage);
          notes.push(note);
        }
      }
      const review = notes.filter(Boolean).join(' ');
      return review ? { review } : {};
    });
    chain = next.catch(() => {});
    return next;
  };
};
