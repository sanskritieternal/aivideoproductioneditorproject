import type { Niche, Run } from './types.ts';
import { NICHE_SECTIONS } from './types.ts';

// Older libraries and film snapshots contain the shipped rules as plain text.
const previousRules = new Map<string, string | null>([
  ["The project is an original animated story for children or families: adventure, comedy, friendship, fairy tale, mystery, animal stories.", "Original animated stories for the audience named in the brief."],
  ["Keep everything age-appropriate and emotionally honest.", null],
  ["Show failure and conflict as things that can be mended.", null],
  ["No fear or peril beyond the level set in the brief; the default is \"stylised, nothing graphic\". A scare never lingers.", null],
  ["Child safety: camera motion is gentle (a glide or a locked frame); nothing frightening unless the brief sets a fear level, and then it never lingers.", null],
  ["No abrupt snap zooms, whip pans or shake; a sudden zoom can read as a scare to a young viewer.", null],
  ["Characters are drawn or animated, never real-looking children; no child in bed, bath or distress framed from above or from the foot of the bed.", null],
  ["Scare or peril above the default level.", null],
  ["No shot exceeds the brief's fear level", null],
  ["Only when an episode gives real-world safety, health or behaviour guidance: \"This story is for fun and general guidance. For anything that worries you, talk to a parent, guardian or trusted adult.\"", null],
]);

export function currentCartoonNiche(niche: Niche): Niche {
  if (niche.id !== 'Cartoon' || niche.origin !== 'import') return niche;
  const sections = { ...niche.sections };
  for (const { key } of NICHE_SECTIONS) {
    sections[key] = (sections[key] ?? []).flatMap(line => previousRules.has(line) ? previousRules.get(line) ?? [] : line);
  }
  return { ...niche, sections };
}

const previousChannelDefault = 'frightening moments; fighting; anything unsafe for a child to copy; real brands';
export function currentCartoonAvoid(value: string): string {
  if (value === previousChannelDefault) return 'real brands';
  const suffix = '; ' + previousChannelDefault;
  return value.endsWith(suffix) ? value.slice(0, -suffix.length) + '; real brands' : value;
}

export function currentCartoonRun(run: Run): Run {
  const niche = run.snapshots?.niche;
  if (niche?.id !== 'Cartoon' && run.brief?.niche !== 'Cartoon') return run;
  return {
    ...run,
    brief: run.brief?.mustAvoid ? { ...run.brief, mustAvoid: currentCartoonAvoid(run.brief.mustAvoid) } : run.brief,
    snapshots: niche ? { ...run.snapshots, niche: currentCartoonNiche(niche) } : run.snapshots,
  };
}
