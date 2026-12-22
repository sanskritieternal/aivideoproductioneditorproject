// Taking an item out of a list and putting it back where it was, for the "removed · Undo" notices (plan 103, FIX-08 and FIX-09).
type WithId = { id: string };

export const takeOut = <T extends WithId>(list: T[], id: string): { rest: T[]; item?: T; putBack: (current: T[]) => T[] } => {
  const index = list.findIndex((entry) => entry.id === id);
  const item = index < 0 ? undefined : list[index];
  return {
    rest: list.filter((entry) => entry.id !== id),
    item,
    // The list may have changed since: the item goes back to its old place, or to the end when the list is shorter now.
    putBack: (current) => (!item || current.some((entry) => entry.id === id) ? current : [...current.slice(0, index), item, ...current.slice(index)]),
  };
};

/** Everything that was cleared comes back first; what was added since stays after it. */
export const putAllBack = <T extends WithId>(before: T[], current: T[]): T[] => {
  const ids = new Set(before.map((entry) => entry.id));
  return [...before, ...current.filter((entry) => !ids.has(entry.id))];
};
