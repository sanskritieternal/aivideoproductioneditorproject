// "Add to this project": a card of another project copied into the open one (audit F-0124). The copy gets its own id;
// its files are copied into this project's folder by the next save, so it never leans on the other folder.
import type { ReferenceItem } from '../types';

const sameName = (a?: string, b?: string) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();

export const nameTaken = (cards: ReferenceItem[], card: ReferenceItem): boolean => cards.some((entry) => entry.type === card.type && sameName(entry.name, card.name));

export const copyCardFor = (cards: ReferenceItem[], card: ReferenceItem, id: string): ReferenceItem => {
  let name = card.name;
  for (let n = 2; cards.some((entry) => entry.type === card.type && sameName(entry.name, name)); n += 1) name = `${card.name} (${n})`;
  const copy = JSON.parse(JSON.stringify(card)) as ReferenceItem & Record<string, unknown>;
  for (const key of Object.keys(copy)) if (/^isGenerating/.test(key)) delete copy[key];
  return { ...copy, id, name };
};
