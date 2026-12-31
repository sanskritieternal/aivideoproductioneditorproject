// A drag on a slider, a number or a colour wheel changes the same setting of the same clip many times. Those changes are one undo step
// (audit F-0049). Anything else (another clip, another setting, a clip added or removed) starts a new step.
export const dragStepKey = <T extends { id: string }>(before: readonly T[], after: readonly T[]): string | null => {
  if (before.length !== after.length) return null;
  let changed: string | null = null;
  for (let index = 0; index < after.length; index += 1) {
    const from = before[index] as Record<string, unknown>;
    const to = after[index] as Record<string, unknown>;
    if (from === to) continue;
    if (from.id !== to.id) return null;
    const fields = Array.from(new Set([...Object.keys(from), ...Object.keys(to)]))
      .filter((key) => from[key] !== to[key] && JSON.stringify(from[key]) !== JSON.stringify(to[key]));
    if (fields.length === 0) continue;
    if (changed) return null;
    changed = `${String(to.id)}:${fields.sort().join(',')}`;
  }
  return changed;
};
