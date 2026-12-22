/** Makes the ads of a run, two at a time. One that fails does not stop the others; after Stop nothing new is started. */
export const runAds = async <T>(ads: string[], steps: { make: (ad: string) => Promise<T>; onStart?: (ad: string) => void; onDone: (ad: string, made: T) => void; onFail: (ad: string, reason: string) => void; stopped: () => boolean }, atOnce = 2): Promise<void> => {
  const queue = [...ads];
  const work = async () => {
    while (queue.length && !steps.stopped()) {
      const ad = queue.shift() as string;
      steps.onStart?.(ad);
      let made: T;
      try { made = await steps.make(ad); } catch (error) { steps.onFail(ad, error instanceof Error ? error.message : String(error)); continue; }
      steps.onDone(ad, made);
    }
  };
  await Promise.all(Array.from({ length: Math.min(atOnce, ads.length) }, work));
};
