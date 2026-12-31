// What background runs need from the editor window, set by App (plan 109).
export const runBridge: { save: null | (() => Promise<boolean>); isWorker: boolean; shotIdOf: (page: string, itemId: string) => string | undefined } = { save: null, isWorker: false, shotIdOf: () => undefined };
