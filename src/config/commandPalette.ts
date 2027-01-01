/**
 * Pure logic of the Ctrl K command palette (plan 96, stage 3): turn the pages of the sidebar into entries,
 * and filter them by what the user typed. No React here, so a plain test can run it.
 */
export type PaletteEntry = {
  /** A page id (`DASHBOARD`) or an action id (`action:settings`). */
  id: string;
  label: string;
  /** The group a page sits in, or "Action". Shown on the right and searched too. */
  group: string;
  description: string;
  kind: 'page' | 'action';
};

type NavLike = { groups: Array<{ name: string; items: Array<{ id: unknown; name: string; description: string }> }> };

export const buildPaletteEntries = (nav: NavLike, withActions = true): PaletteEntry[] => {
  const pages = nav.groups.flatMap((group) => group.items.map((item): PaletteEntry => ({
    id: String(item.id), label: item.name, group: group.name, description: item.description, kind: 'page',
  })));
  if (!withActions) return pages;
  return [
    ...pages,
    { id: 'action:settings', label: 'Settings', group: 'Action', description: 'Settings and API keys', kind: 'action' },
    { id: 'action:pricing', label: 'Pricing & Usage', group: 'Action', description: 'Cost, usage ledger, budget targets, invoice, and rates', kind: 'action' },
    { id: 'action:project', label: 'Open project folder', group: 'Action', description: 'Choose or switch the project folder', kind: 'action' },
  ];
};

/**
 * Score of `query` against `text`, or -1 for no match. Every character of the query must appear in order (a fuzzy match);
 * a prefix, a word start and a run of characters score higher.
 */
export const fuzzyScore = (text: string, query: string): number => {
  const t = text.toLowerCase();
  const q = query.toLowerCase().replace(/\s+/g, '');
  if (!q) return 0;
  if (t === q) return 1000;
  if (t.startsWith(q)) return 800 - t.length;
  const at = t.indexOf(q);
  if (at >= 0) return 600 - at - (t.length - q.length) / 100;
  let score = 0; let from = 0; let run = 0;
  for (const ch of q) {
    const found = t.indexOf(ch, from);
    if (found < 0) return -1;
    run = found === from ? run + 1 : 0;
    score += 10 + run * 5 + (found === 0 || /[\s\-_/]/.test(t[found - 1]) ? 15 : 0) - Math.min(found - from, 8);
    from = found + 1;
  }
  return score;
};

/** The entries that match, best first. An empty query returns all entries in their given order. */
export const filterPalette = (entries: PaletteEntry[], query: string): PaletteEntry[] => {
  if (!query.trim()) return entries;
  return entries
    .map((entry, index) => {
      const own = fuzzyScore(entry.label, query);
      const other = Math.max(fuzzyScore(entry.group, query), fuzzyScore(entry.description, query));
      // A label match always beats a match in the group or the description.
      const score = own >= 0 ? own + 2000 : other >= 0 ? other : -1;
      return { entry, index, score };
    })
    .filter((row) => row.score >= 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((row) => row.entry);
};

/** True when Ctrl/Cmd+K should open the palette (works everywhere, including Edit — split moved to Ctrl/Cmd+B). */
export const shouldOpenPalette = (event: { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean; defaultPrevented?: boolean }, _activeWorkspace?: string): boolean =>
  (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && !event.defaultPrevented
  && event.key.toLowerCase() === 'k';
