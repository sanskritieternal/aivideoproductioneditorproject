import type { ReferenceItem, ShotPrompt } from '../types';

/**
 * The pictures of who and what a shot names: its characters first (a wrong face is the failure that shows most), then its
 * location, then its products and props. Matched by the exact name the shot lists, so "Pip" never pulls in "Pip's Mum".
 * A reference without a picture is skipped. Used by Filming for models that take a start frame and reference pictures together.
 */
export const castReferencesForShot = <T extends Pick<ReferenceItem, 'name' | 'type' | 'imageUrl'>>(
  references: readonly T[],
  shot: Pick<ShotPrompt, 'characters' | 'environment' | 'products'>,
  limit = 4,
): T[] => {
  const key = (name: string | null | undefined) => (name || '').trim().toLowerCase();
  const find = (name: string | null | undefined, types: ReadonlyArray<ReferenceItem['type']>): T | undefined => {
    const wanted = key(name);
    return wanted ? references.find((reference) => reference.imageUrl && types.includes(reference.type) && key(reference.name) === wanted) : undefined;
  };
  const picked: T[] = [];
  const add = (reference: T | undefined) => { if (reference && !picked.includes(reference)) picked.push(reference); };
  for (const name of shot.characters || []) add(find(name, ['character']));
  add(find(shot.environment, ['environment']));
  for (const name of (shot.products || []) as string[]) add(find(name, ['product', 'prop']));
  return picked.slice(0, Math.max(0, limit));
};
