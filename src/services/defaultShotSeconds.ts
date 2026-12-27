/**
 * The seconds a Filming shot starts with (APP-933). Order of choice:
 *  0. (Applied by the caller) a length planned for that one shot.
 *  1. The model does not take a length (fixed) -> its own fixed length.
 *  2. The user's own default for this model -> the model's option nearest to it.
 *  3. The project format has a planned shot length -> the model's option nearest to it.
 *  4. Otherwise the model's built-in default -> the model's option nearest to it.
 * The user can still pick any other option in the dropdown afterwards.
 */
export interface ShotSecondsConfig {
  supported: boolean;
  options: number[];
  fallback: number;
}

export const closestSeconds = (options: number[], wanted: number): number =>
  options.reduce((best, value) => (Math.abs(value - wanted) < Math.abs(best - wanted) ? value : best), options[0]);

const positive = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;

export const defaultShotSeconds = (
  config: ShotSecondsConfig,
  projectSeconds?: number | null,
  modelDefault?: number | null,
  userDefault?: number | null,
): number => {
  if (!config.supported || config.options.length === 0) return config.fallback;
  if (positive(userDefault)) return closestSeconds(config.options, userDefault);
  if (typeof projectSeconds === 'number' && Number.isFinite(projectSeconds) && projectSeconds > 0) {
    return closestSeconds(config.options, projectSeconds);
  }
  const own = typeof modelDefault === 'number' && Number.isFinite(modelDefault) && modelDefault > 0 ? modelDefault : config.fallback;
  return closestSeconds(config.options, own);
};

/**
 * Seconds a package or "Use my defaults" import just set must survive the format change that arrives with it (APP-1128): the effect that starts
 * a model or format change from the default length would otherwise put the format's own length (6 s for an explainer) over the imported 8 s.
 * `pin` is 'fresh' for the first run after the import, 'held' for the runs after it. A new model resets it, unless it makes the chosen seconds.
 */
export type ImportedSecondsPin = 'fresh' | 'held' | null;

export const nextImportedSecondsPin = (
  pin: ImportedSecondsPin,
  change: { modelChanged: boolean; seconds: number; config: ShotSecondsConfig },
): { keep: boolean; pin: ImportedSecondsPin } => {
  if (!pin) return { keep: false, pin: null };
  const makes = change.config.supported && change.config.options.includes(change.seconds);
  if (change.modelChanged && pin === 'held') return { keep: false, pin: null };
  if (change.modelChanged && !makes) return { keep: false, pin: null };
  return { keep: true, pin: 'held' };
};
