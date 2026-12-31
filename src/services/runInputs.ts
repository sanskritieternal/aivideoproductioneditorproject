// Which of the person's edits make the rest of an Autonomous run stale (plan 109). The run never mixes them in by itself:
// what they touch is held until the person chooses.
import { same, type ProjectParts } from './projectMerge.ts';

export type InputChange = { id: string; label: string; what: string };
export type Stale = { changes: InputChange[]; shots: string[]; references: string[]; everything: boolean };

const SHOT_INPUTS = ['description', 'prompt', 'motionPrompt', 'voiceoverText', 'imageUrl', 'startFrameUrl', 'endFrameUrl', 'characters', 'environment', 'clipSeconds', 'musicCue', 'sfxCue'];
const REFERENCE_INPUTS = ['name', 'description', 'prompt', 'imageUrl'];
/** Words about the whole film: every later step reads them. */
const BIBLE_INPUTS = ['visualStyle', 'aspectRatio', 'frameMode', 'tone', 'voiceSource'];

const words = (keys: string[]) => keys.join(', ');

/**
 * What the project would be if only the run had changed it since the person last saw it: what it showed then, and, for every
 * value the run itself changed (base to made), what it holds now. A save may file the run's own picture under another name.
 */
export const expectedAfterRun = (seen: ProjectParts, base: ProjectParts, made: ProjectParts, current: ProjectParts): ProjectParts => {
  const expected: ProjectParts = { ...seen };
  for (const part of ['shotPrompts', 'references'] as const) {
    const byId = (list: any[] = []) => new Map(list.map((record) => [record.shotId ?? record.id, record]));
    const [before, after, now] = [byId(base[part]), byId(made[part]), byId(current[part])];
    expected[part] = (seen[part] || []).map((record: any) => {
      const id = record.shotId ?? record.id;
      const own = Object.keys(after.get(id) || {}).filter((key) => !same(before.get(id)?.[key], after.get(id)[key]));
      return own.length && now.has(id) ? { ...record, ...Object.fromEntries(own.map((key) => [key, now.get(id)[key]])) } : record;
    });
  }
  return expected;
};

/** `base` is what the run works from; `now` is the project as it stands. Only what the run has yet to use counts. */
export const staleInputs = (base: ProjectParts, now: ProjectParts): Stale => {
  const changes: InputChange[] = [];
  const bible = BIBLE_INPUTS.filter((key) => !same(base.storyBible?.[key], now.storyBible?.[key]));
  if (bible.length) changes.push({ id: 'storyBible', label: 'Story settings', what: words(bible) });

  const references: string[] = [];
  for (const before of base.references || []) {
    const after = (now.references || []).find((entry: any) => entry.id === before.id);
    const changed = after ? REFERENCE_INPUTS.filter((key) => !same(before[key], after[key])) : ['removed'];
    if (!changed.length) continue;
    references.push(before.id);
    changes.push({ id: before.id, label: before.name || 'Reference', what: words(changed) });
  }

  const shots: string[] = [];
  const names = new Set((base.references || []).filter((entry: any) => references.includes(entry.id)).map((entry: any) => entry.name));
  for (const before of base.shotPrompts || []) {
    const id = before.shotId;
    const after = (now.shotPrompts || []).find((entry: any) => entry.shotId === id);
    // A clip that exists is finished work; nothing later reads its words again.
    if (before.videoUrl) continue;
    const changed = after ? SHOT_INPUTS.filter((key) => !same(before[key], after[key])) : ['removed'];
    const uses = [...(before.characters || []), before.environment].filter((name) => names.has(name));
    if (!changed.length && !uses.length) continue;
    shots.push(id);
    changes.push({ id, label: `Shot ${before.shot}`, what: changed.length ? words(changed) : `its reference changed (${words(uses)})` });
  }
  return { changes, shots, references, everything: bible.length > 0 };
};
