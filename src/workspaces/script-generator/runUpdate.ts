import type { Run } from '../../scriptgen/types.ts';

/**
 * A change to the open run: the new run, or a function that makes it from the newest run.
 * Use the function form after anything slow (a model answer, a folder write): the run that was in hand when the work began may be out of date by
 * then, and saving it would throw away what was changed in the meantime (GEN-087).
 */
export type RunChange = Run | ((current: Run) => Run);

/** The run a change makes. A function change needs a current run; with none it makes nothing. */
export const applyRunChange = (current: Run | null, change: RunChange): Run | null => (typeof change === 'function' ? (current ? change(current) : null) : change);
