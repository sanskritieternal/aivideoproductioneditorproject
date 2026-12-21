// The rules of one film (the Rules card on the first wizard page): the niche's rules, with some turned off and some added for this film only.
// The run keeps its own adjusted copy of the niche (snapshots.niche), so every step, the checks and Run all read the adjusted rules without any
// change of their own. The Library niche is never changed. Plain code (no browser), so it runs under node's test runner. GEN-063.

import { NICHE_SECTIONS, type Niche, type NicheSectionKey, type RunRules } from './types.ts';

export const DEFAULT_RUN_RULES: RunRules = { mode: 'niche', off: {}, added: {} };

/** The line that names the niche's default structure. It cannot be turned off: the structure of the film starts from it. */
export const isStructureLine = (line: string): boolean => /default structure/i.test(line);

/** Rules whose removal deserves a second thought: what the content never does, and the closing lines it must carry. */
export const PROTECTED_SECTIONS: NicheSectionKey[] = ['never', 'disclaimers'];

export const rulesOf = (run: { rules?: RunRules }): RunRules => ({ ...DEFAULT_RUN_RULES, ...(run.rules ?? {}), off: run.rules?.off ?? {}, added: run.rules?.added ?? {} });

const clean = (lines: string[] | undefined): string[] => (lines ?? []).map((line) => line.replace(/\s+/g, ' ').trim()).filter(Boolean);

const emptySections = (): Record<NicheSectionKey, string[]> => Object.fromEntries(NICHE_SECTIONS.map((info) => [info.key, [] as string[]])) as Record<NicheSectionKey, string[]>;

/** The niche a film works from after its rules choice. With no niche in the Library, added rules still make a small niche of their own. */
export const applyRunRules = (niche: Niche | null, rules: RunRules | undefined, now: string = new Date().toISOString()): Niche | null => {
  const chosen = { ...DEFAULT_RUN_RULES, ...(rules ?? {}), off: rules?.off ?? {}, added: rules?.added ?? {} };
  if (chosen.mode === 'niche') return niche;
  const sections = emptySections();
  if (chosen.mode === 'none') {
    if (!niche) return null;
    // The use-when line and the default structure line stay: they say what the niche is, not how the film must be made.
    sections.useWhen = [...(niche.sections.useWhen ?? [])];
    sections.scriptAndShots = (niche.sections.scriptAndShots ?? []).filter(isStructureLine);
    return { ...niche, sections };
  }
  for (const info of NICHE_SECTIONS) {
    const off = new Set(clean(chosen.off[info.key]));
    const kept = (niche?.sections[info.key] ?? []).filter((line) => info.key === 'useWhen' || isStructureLine(line) || !off.has(line.replace(/\s+/g, ' ').trim()));
    sections[info.key] = [...kept, ...clean(chosen.added[info.key]).filter((line) => info.key !== 'useWhen')];
  }
  if (!niche) {
    if (!NICHE_SECTIONS.some((info) => sections[info.key].length)) return null;
    return { origin: 'user', edited: false, createdAt: now, updatedAt: now, id: 'General', name: 'General', defaultStructureId: '', sections } as Niche;
  }
  return { ...niche, sections };
};

/** How many rules are turned off and how many were added, for the one-line summary of the card. */
export const rulesSummary = (rules: RunRules | undefined): { off: number; added: number } => {
  const chosen = rulesOf({ rules });
  const count = (map: Partial<Record<NicheSectionKey, string[]>>) => NICHE_SECTIONS.reduce((sum, info) => sum + clean(map[info.key]).length, 0);
  return chosen.mode === 'choose' ? { off: count(chosen.off), added: count(chosen.added) } : { off: 0, added: 0 };
};

/** A niche for the Library from the film's rules (the "Save as a new niche" button): the adjusted sections under a new name. */
export const nicheFromRules = (applied: Niche, id: string, name: string, now: string = new Date().toISOString()): Niche => ({
  ...applied, id, name, origin: 'user', edited: false, createdAt: now, updatedAt: now, sourceName: undefined,
});
