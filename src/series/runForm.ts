/**
 * What is typed on the Season run page (the episodes ticked, the spending limit, the pause rule), kept outside the page so that leaving the Series
 * page while a run goes on, and coming back, does not clear it (APP-1137). One form for each series; it lasts until the app is closed.
 */
export type PauseChoice = 'never' | 'each-step' | 'before-spending';
export type RunForm = { picked: string[]; writeMissing: boolean; pause: PauseChoice | null; cap: string };

const EMPTY: RunForm = { picked: [], writeMissing: false, pause: null, cap: '' };
const forms = new Map<string, RunForm>();
const listeners = new Set<() => void>();

export const subscribeForm = (listener: () => void): (() => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const getForm = (seriesId: string): RunForm => forms.get(seriesId) ?? EMPTY;
export const patchForm = (seriesId: string, patch: Partial<RunForm>): void => {
  forms.set(seriesId, { ...getForm(seriesId), ...patch });
  listeners.forEach((listener) => listener());
};
