/**
 * Tells every page that shows "which model does this job" when the choice changes, so the Models page, Agents and Local AI never show
 * different answers (plan 107). The choice itself is stored by pipelineTextService (pipeline text) and pictureCheckProvider (picture checks).
 */
const listeners = new Set<() => void>();
let version = 0;

export const emitModelChoiceChanged = (): void => {
  version += 1;
  for (const listener of [...listeners]) {
    try { listener(); } catch { /* one broken listener must not stop the others */ }
  }
};

export const subscribeModelChoice = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

/** Changes whenever a choice does; the snapshot for a React external store. */
export const modelChoiceVersion = (): number => version;
