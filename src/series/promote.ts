/**
 * Promoting new things to the series (plan 108, stage 6). An episode project can make a new character, place, prop, region, faction, environment or
 * term. The series offers to take it in. Nothing is taken without the owner saying yes, and nothing that the series already has is replaced. Pure.
 */
import type { ReferenceItem, StoryBible, WorldbuildingState } from '../types';
import { newId, takeCast } from './series.ts';
import { isSliceId } from './worldbook.ts';
import { plainName, textMark } from './textMatch.ts';
import type { Promotion, PromotionKind, Series } from './types.ts';

export const PROMOTION_NAMES: Record<PromotionKind, string> = { character: 'Character', place: 'Place', prop: 'Prop', region: 'Map region', faction: 'Faction', environment: 'Environment', glossary: 'Word' };
const KIND_OF: Partial<Record<ReferenceItem['type'], PromotionKind>> = { character: 'character', environment: 'place', prop: 'prop', product: 'prop' };

/** The same thing in two episodes has the same id, so a dismissal holds for the whole series. */
export const promotionId = (kind: PromotionKind, name: string): string => `promo-${kind}-${textMark(plainName(name))}`;
const short = (text: string | undefined, max = 140): string => String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

const stored = (series: Series): Promotion[] => series.promotions ?? [];
const upsert = (series: Series, promotion: Promotion): Series => ({ ...series, promotions: [...stored(series).filter((entry) => entry.id !== promotion.id), promotion] });

/** The things of the episode project that the series does not have yet. Dismissed and accepted ones are not offered. */
export const findNewThings = (series: Series, bible: Pick<StoryBible, 'worldbuilding' | 'seriesEpisode'>, references: ReferenceItem[]): Promotion[] => {
  const episodeId = bible.seriesEpisode?.episodeId ?? '';
  const known = new Set(stored(series).filter((entry) => entry.status !== 'new').map((entry) => entry.id));
  const found = new Map<string, Promotion>();
  const offer = (kind: PromotionKind, name: string, summary: string) => {
    const clean = name?.trim();
    if (!clean) return;
    const id = promotionId(kind, clean);
    if (known.has(id) || found.has(id)) return;
    found.set(id, { id, episodeId, kind, name: clean, summary: short(summary), status: 'new' });
  };

  for (const reference of references) {
    const kind = KIND_OF[reference.type];
    if (!kind || isSliceId(reference.id) || !reference.name?.trim()) continue;
    const castKind = kind === 'place' ? 'place' : kind;
    if (series.cast.some((member) => member.kind === castKind && plainName(member.name) === plainName(reference.name))) continue;
    offer(kind, reference.name, reference.description);
  }

  const world = bible.worldbuilding;
  const book = series.worldbook;
  const has = (names: string[], name: string) => names.some((entry) => plainName(entry) === plainName(name));
  if (world) {
    for (const entry of world.mapRegions ?? []) if (!isSliceId(entry.id) && !has(book.mapRegions.map((own) => own.name), entry.name)) offer('region', entry.name, entry.summary);
    for (const entry of world.factions ?? []) if (!isSliceId(entry.id) && !has(book.factions.map((own) => own.name), entry.name)) offer('faction', entry.name, [entry.archetype, entry.agenda].filter(Boolean).join('; '));
    for (const entry of world.environments ?? []) if (!isSliceId(entry.id) && !has(book.environments.map((own) => own.name), entry.name)) offer('environment', entry.name, entry.description);
    for (const entry of world.glossary ?? []) if (!isSliceId(entry.id) && !has(book.glossary.map((own) => own.term), entry.term)) offer('glossary', entry.term, entry.meaning);
  }
  return [...found.values()];
};

/** Where the full data of a thing can be read from. Without it a bare entry is made from the name and the summary. */
export type PromotionSource = { references?: ReferenceItem[]; worldbuilding?: WorldbuildingState };

const done = (series: Series, promotion: Promotion, status: Promotion['status']): Series => upsert(series, { ...promotion, status });

export type AcceptResult = { series: Series; added: number; filled: number; /** The series already had this name, so no second entry was made. */ existed: boolean };

/**
 * Takes one thing into the series. A character, place or prop goes through `takeCast`: a member the series has keeps every picture and text it has, and only
 * empty fields are filled. A world entry is added with a new id; an entry whose name the world book has is left as it is.
 */
export const acceptPromotion = (series: Series, promotion: Promotion, source: PromotionSource = {}): AcceptResult => {
  const name = plainName(promotion.name);
  if (promotion.kind === 'character' || promotion.kind === 'place' || promotion.kind === 'prop') {
    const wanted = promotion.kind === 'place' ? 'environment' : promotion.kind;
    const reference = (source.references ?? []).find((entry) => plainName(entry.name) === name && KIND_OF[entry.type] === promotion.kind);
    const item: ReferenceItem = reference ?? ({ id: promotion.id, type: wanted, name: promotion.name, description: promotion.summary, prompt: '', imageUrl: null, isGenerating: false } as ReferenceItem);
    const taken = takeCast(series, [item]);
    return { series: done(taken.series, promotion, 'accepted'), added: taken.added, filled: taken.filled, existed: taken.added === 0 };
  }

  const world = series.worldbook;
  const from = source.worldbuilding;
  const book = (() => {
    if (promotion.kind === 'region') {
      if (world.mapRegions.some((entry) => plainName(entry.name) === name)) return null;
      const own = from?.mapRegions.find((entry) => plainName(entry.name) === name);
      return { ...world, mapRegions: [...world.mapRegions, { id: newId('region'), kind: 'landmark' as const, summary: promotion.summary, climate: '', terrain: '', x: 50, y: 50, color: '#8a8f98', notes: '', ...own, name: promotion.name, factionIds: [] }] };
    }
    if (promotion.kind === 'faction') {
      if (world.factions.some((entry) => plainName(entry.name) === name)) return null;
      const own = from?.factions.find((entry) => plainName(entry.name) === name);
      return { ...world, factions: [...world.factions, { id: newId('faction'), archetype: '', influence: '', leader: '', color: '#8a8f98', agenda: promotion.summary, beliefs: '', allies: '', rivals: '', notes: '', ...own, name: promotion.name, baseRegionId: undefined }] };
    }
    if (promotion.kind === 'environment') {
      if (world.environments.some((entry) => plainName(entry.name) === name)) return null;
      const own = from?.environments.find((entry) => plainName(entry.name) === name);
      return { ...world, environments: [...world.environments, { id: newId('environment'), containerType: 'region' as const, biome: '', mood: '', purpose: '', description: promotion.summary, hazards: '', resources: '', notes: '', ...own, name: promotion.name, linkedRegionId: undefined }] };
    }
    if (world.glossary.some((entry) => plainName(entry.term) === name)) return null;
    const own = from?.glossary.find((entry) => plainName(entry.term) === name);
    return { ...world, glossary: [...world.glossary, { id: newId('term'), meaning: promotion.summary, ...own, term: promotion.name }] };
  })();
  return { series: done(book ? { ...series, worldbook: book } : series, promotion, 'accepted'), added: book ? 1 : 0, filled: 0, existed: !book };
};

/** The owner said no. The thing is not offered again, in any episode, until `lookAgain`. */
export const dismissPromotion = (series: Series, promotion: Promotion): Series => done(series, promotion, 'dismissed');

/** "Look again": the dismissed things can be offered once more. Accepted ones stay on record. */
export const lookAgain = (series: Series): Series => ({ ...series, promotions: stored(series).filter((entry) => entry.status !== 'dismissed') });

/** Offers that were not yet answered, from the list `findNewThings` made, with a stable order: people first, then places, props and the world. */
export const sortedOffers = (offers: Promotion[]): Promotion[] => {
  const order: PromotionKind[] = ['character', 'place', 'prop', 'region', 'faction', 'environment', 'glossary'];
  return [...offers].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || a.name.localeCompare(b.name));
};
