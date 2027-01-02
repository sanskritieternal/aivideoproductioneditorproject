import type { Niche, Run } from './types.ts';
import { NICHE_SECTIONS } from './types.ts';

// Older libraries and film snapshots contain the shipped rules as plain text.
const previousCartoonRules = new Map<string, string | null>([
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

// Only the original shipped lines are updated. Other rules and hand-made niches remain intact.
const previousGenreRules = new Map<string, Map<string, string | null>>([
  ['Cartoon', previousCartoonRules],
  ['Horror', new Map([
    ["No harm to children or animals shown on screen.", "Keep injury off screen. Use sound and reactions to convey danger."],
    ["Low-angle or off-centre framing leaves empty space where the threat could be; never frame a child in distress from above or from the foot of the bed.", "Low-angle or off-centre framing leaves empty space where the threat could be. Use the framing specified in the brief."],
    ["A scare level above stylised, or any harm to a child or animal.", "A scare level above stylised, or a scene that would show injury."],
    ["No gore or graphic harm; no child or animal harmed on screen", "No gore or on-screen injury"],
  ])],
  ['Action', new Map([
    ["No harm to children or animals shown on screen.", "Keep injury off screen. Show the action through movement and reactions."],
  ])],
  ['Comedy', new Map([
    ["No joke that depends on cruelty to a child or animal.", "No joke that depends on cruelty to a person or animal."],
  ])],
]);

export function currentGenreNiche(niche: Niche): Niche {
  const rules = previousGenreRules.get(niche.id);
  if (!rules || niche.origin !== 'import') return niche;
  const sections = { ...niche.sections };
  for (const { key } of NICHE_SECTIONS) {
    sections[key] = (sections[key] ?? []).flatMap(line => rules.has(line) ? rules.get(line) ?? [] : line);
  }
  return { ...niche, sections };
}

const previousChannelDefault = 'frightening moments; fighting; anything unsafe for a child to copy; real brands';
export function currentCartoonAvoid(value: string): string {
  if (value === previousChannelDefault) return 'real brands';
  const suffix = '; ' + previousChannelDefault;
  return value.endsWith(suffix) ? value.slice(0, -suffix.length) + '; real brands' : value;
}

export function currentGenreRun(run: Run): Run {
  const niche = run.snapshots?.niche;
  const cartoon = niche?.id === 'Cartoon' || run.brief?.niche === 'Cartoon';
  if (!cartoon && (!niche || !previousGenreRules.has(niche.id))) return run;
  return {
    ...run,
    brief: cartoon && run.brief?.mustAvoid ? { ...run.brief, mustAvoid: currentCartoonAvoid(run.brief.mustAvoid) } : run.brief,
    snapshots: niche ? { ...run.snapshots, niche: currentGenreNiche(niche) } : run.snapshots,
  };
}
