// The rules of the search for every long dropdown of the app (SelectSearchEnhancer.tsx). Pure, so node's test runner reads it.

/** A dropdown with this many choices or more gets a search box; shorter ones stay the plain browser list. */
export const MIN_OPTIONS_FOR_SEARCH = 8;

export type SelectFacts = { multiple: boolean; size: number; disabled: boolean; optionCount: number; optOut: boolean };

export const shouldSearch = (facts: SelectFacts, min: number = MIN_OPTIONS_FOR_SEARCH): boolean =>
  !facts.multiple && facts.size <= 1 && !facts.disabled && !facts.optOut && facts.optionCount >= min;

export type SelectChoice = { /** The position of the option in the select. */ index: number; value: string; label: string; group?: string; disabled?: boolean };

const norm = (text: string): string => text.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');

/** Every typed word has to appear in the label or its group heading; an empty search keeps everything. */
export const choicesFor = (choices: readonly SelectChoice[], query: string): SelectChoice[] => {
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...choices];
  return choices.filter((choice) => {
    const haystack = norm(`${choice.label} ${choice.group || ''}`);
    return words.every((word) => haystack.includes(word));
  });
};

/** Which row to mark first: the first match while searching, else the choice the select shows now (-1 when none). */
export const startIndex = (shown: readonly SelectChoice[], currentValue: string, query: string): number => {
  if (query.trim()) return shown.findIndex((choice) => !choice.disabled);
  return shown.findIndex((choice) => choice.value === currentValue && !choice.disabled);
};

/** The row after an arrow key over the rows that can be chosen, wrapping at both ends. */
export const stepRow = (shown: readonly SelectChoice[], from: number, delta: 1 | -1): number => {
  const count = shown.length;
  if (count === 0) return -1;
  let at = from;
  for (let tries = 0; tries < count; tries += 1) {
    at = (at + delta + count) % count;
    if (!shown[at].disabled) return at;
  }
  return -1;
};
