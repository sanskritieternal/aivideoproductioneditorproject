// Reference approval and priority (audit D-040, D-041 part): a reference picture can be a draft, approved or locked, and carries a priority
// from 1 (use only if nothing better) to 5 (always first). The ranking of references for a shot uses both, so the picture the person signed off
// is the one that is sent, and a locked reference is never replaced by accident. Pure functions; nothing here calls a model.

export type ApprovalState = 'draft' | 'approved' | 'locked';

export const APPROVAL_STATES: Array<{ id: ApprovalState; label: string; hint: string }> = [
  { id: 'draft', label: 'Draft', hint: 'Not signed off yet. Used when nothing approved matches.' },
  { id: 'approved', label: 'Approved', hint: 'Signed off. Preferred over drafts.' },
  { id: 'locked', label: 'Locked', hint: 'Signed off and protected: it is not regenerated or replaced until it is unlocked.' },
];

export const DEFAULT_PRIORITY = 3;

export const readApproval = (value: unknown): ApprovalState | undefined => (value === 'draft' || value === 'approved' || value === 'locked' ? value : undefined);
export const readPriority = (value: unknown): number => {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? Math.max(1, Math.min(5, Math.round(n))) : DEFAULT_PRIORITY;
};

export type RankableReference = { id?: string; name: string; imageUrl?: string | null; approval?: ApprovalState; priority?: number };

/** A reference is protected from regeneration or replacement while it is locked. */
export const isProtected = (reference: { approval?: ApprovalState }): boolean => reference.approval === 'locked';

export type RankOptions = {
  limit?: number;
  /** Leave out references that are still drafts, when at least one approved or locked reference matches. */
  preferApproved?: boolean;
};

export type RankedReference<T> = { reference: T; score: number; why: string[] };

const STATE_BONUS: Record<ApprovalState, number> = { draft: 0, approved: 3, locked: 5 };

/**
 * Ranks the references that have a picture and whose name appears in the shot's text, best first. A name hit counts 10 each (up to 3), the
 * priority 3 per step above 1, the approval state up to 5. Every entry says why it scored as it did, so a person can see and change it.
 */
export const rankReferencesForShot = <T extends RankableReference>(
  references: T[],
  shot: { description?: string; prompt?: string; characters?: string[]; environment?: string | null; products?: string[] },
  options: RankOptions = {},
): Array<RankedReference<T>> => {
  const haystack = [shot.description, shot.prompt, shot.environment, ...(shot.characters || []), ...(shot.products || [])].filter(Boolean).join(' ').toLowerCase();
  if (!haystack) return [];
  const limit = options.limit ?? 4;
  const scored = references
    .filter((reference) => reference.imageUrl && reference.name.trim().length > 1)
    .map((reference) => {
      const hits = Math.min(3, haystack.split(reference.name.trim().toLowerCase()).length - 1);
      const priority = readPriority(reference.priority);
      const state = readApproval(reference.approval);
      const why = [`${hits} name hit${hits === 1 ? '' : 's'}`, `priority ${priority}`, state ?? 'no approval set'];
      return { reference, hits, score: hits * 10 + (priority - 1) * 3 + (state ? STATE_BONUS[state] : 0), why };
    })
    .filter((entry) => entry.hits > 0);
  const anyApproved = scored.some((entry) => entry.reference.approval === 'approved' || entry.reference.approval === 'locked');
  const kept = options.preferApproved && anyApproved ? scored.filter((entry) => entry.reference.approval !== 'draft') : scored;
  return kept.sort((a, b) => b.score - a.score || a.reference.name.localeCompare(b.reference.name)).slice(0, limit).map(({ reference, score, why }) => ({ reference, score, why }));
};

/** What to say when something would replace a locked picture. */
export const lockedMessage = (reference: { name?: string }): string => `"${reference.name || 'This reference'}" is locked. Unlock it (Approval on its card) before making a new picture.`;
