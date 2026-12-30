// Extracted from ProjectHubWorkspace.tsx (audit A-007, L-19): matching a shot to the concept references by name. Pure functions, moved as written.
import { matchesReferenceInText, handAddedContext } from '../../services/referenceTextMatch.ts';
import type { ShotPrompt, ReferenceItem } from '../../types';

export const normalizeRefName = (value?: string) => value?.trim().toLowerCase() || '';
export const matchesRefName = (a?: string, b?: string) => {
    const left = normalizeRefName(a);
    const right = normalizeRefName(b);
    if (!left || !right) return false;
    return left === right || left.includes(right) || right.includes(left);
};
const words = (value?: string) => ` ${normalizeRefName(value).replace(/['’]s\b/g, ' of').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim()} `;
/**
 * The one card a name on a shot means (audit F-0083): the card whose id the shot saved, then the exact name, then a card whose name
 * holds it (or is held by it) as whole words, and only when there is a single such card.
 */
export const refForName = (pool: ReferenceItem[], name?: string, ids: readonly string[] = []): ReferenceItem | undefined => {
    if (!normalizeRefName(name)) return undefined;
    const saved = pool.filter(ref => ids.includes(ref.id) && matchesRefName(ref.name, name));
    if (saved.length === 1) return saved[0];
    const exact = pool.find(ref => normalizeRefName(ref.name) === normalizeRefName(name));
    if (exact) return exact;
    const wanted = words(name);
    const close = pool.filter(ref => normalizeRefName(ref.name) && (words(ref.name).includes(wanted) || wanted.includes(words(ref.name))));
    return close.length === 1 ? close[0] : undefined;
};
export const alignShotToConcept = (shot: ShotPrompt, refs: ReferenceItem[]) => {
    const shotText = [
        shot.description,
        shot.prompt,
        shot.environment,
        ...(shot.characters || []),
        ...(shot.products || []),
    ].filter(Boolean).join(' ');
    const findTextMatches = (type: ReferenceItem['type'] | ReferenceItem['type'][]) =>
        refs.filter(ref => (Array.isArray(type) ? type.includes(ref.type) : ref.type === type) && matchesReferenceInText(shotText, ref));
    const resolveMatches = (names: string[], type: ReferenceItem['type'] | ReferenceItem['type'][]) => {
        const matched: string[] = [];
        const seen = new Set<string>();
        for (const name of names) {
            const ref = refForName(refs.filter(r => (Array.isArray(type) ? type.includes(r.type) : r.type === type)), name, [...(shot.characterIds || []), ...(shot.productIds || [])]);
            if (!ref?.name) continue;
            const key = normalizeRefName(ref.name);
            if (seen.has(key)) continue;
            seen.add(key);
            matched.push(ref.name.trim());
        }
        return matched;
    };
    const resolvedCharacters = resolveMatches(shot.characters || [], 'character');
    const resolvedProducts = resolveMatches(shot.products || [], ['product', 'prop']);
    const textCharacters = resolvedCharacters.length > 0 ? [] : findTextMatches('character').map(ref => ref.name.trim());
    const textProducts = resolvedProducts.length > 0 ? [] : findTextMatches(['product', 'prop']).map(ref => ref.name.trim());
    let resolvedEnvironment: string | null = null;
    if (shot.environment) {
        const env = refForName(refs.filter(r => r.type === 'environment'), shot.environment, shot.environmentId ? [shot.environmentId] : []);
        resolvedEnvironment = env?.name?.trim() || null;
    }
    if (!resolvedEnvironment) {
        resolvedEnvironment = findTextMatches('environment')[0]?.name?.trim() || null;
    }
    return {
        ...shot,
        characters: resolvedCharacters.length > 0 ? resolvedCharacters : textCharacters,
        products: resolvedProducts.length > 0 ? resolvedProducts : textProducts,
        environment: resolvedEnvironment,
    };
};
export const buildContextReferencesFromConcept = (shot: ShotPrompt, refs: ReferenceItem[]) => {
    const shotText = [
        shot.description,
        shot.prompt,
        shot.environment,
        ...(shot.characters || []),
        ...(shot.products || []),
    ].filter(Boolean).join(' ');
    const inConcept = (ctx: { name: string }) =>
        refs.some(ref => matchesRefName(ref.name, ctx.name));
    // The app's own entries are worked out again below; only what was added by hand is kept from before.
    const existing = handAddedContext(shot.contextReferences).filter(inConcept);
    const merged = [...existing];
    const seen = new Set(existing.map(ref => `${normalizeRefName(ref.name)}|${ref.tag || 'other'}`));
    const addReference = (
        reference: ReferenceItem,
        tag: 'lighting' | 'wardrobe' | 'props' | 'other',
        purpose: string,
        // 'listed' = the shot explicitly names this character/environment/product.
        // 'text' = nothing was listed for that slot, so this came from matching the
        // reference's name against the shot's free text instead - a real catch when the
        // shot mentions something by name but forgot to list it, but also the source of
        // false positives (a prop mentioned conceptually, not actually in frame).
        matchedBy: 'listed' | 'text'
    ) => {
        const name = reference.name?.trim() || 'Reference';
        const key = `${normalizeRefName(name)}|${tag}`;
        if (seen.has(key)) return;
        seen.add(key);
        merged.push({
            id: `ctx-${shot.shot}-${reference.id}-${tag}`,
            name,
            purpose,
            tag,
            imageUrl: reference.imageUrl || undefined,
            matchedBy,
        });
    };

    const characterNames = shot.characters || [];
    // A voice-only character (narrator or similar, heard but never shown) has no base-ref
    // image to attach - without this, an empty `characters: []` shot fell back to fuzzy
    // text matching and could pick them up just for being named in the shot's description.
    const visualCharacterRefs = refs.filter(ref => ref.type === 'character' && !ref.voiceOnly);
    const listed = (pool: ReferenceItem[], names: string[], ids: string[] = []) => Array.from(new Set(names.map(name => refForName(pool, name, ids)).filter((ref): ref is ReferenceItem => Boolean(ref))));
    const listedCharacterMatches = listed(visualCharacterRefs, characterNames, shot.characterIds);
    // Only use text matching fallback if NO explicit characters are defined (trust the AI)
    const textCharacterMatches = characterNames.length === 0 ? visualCharacterRefs.filter(ref => matchesReferenceInText(shotText, ref)) : [];
    listedCharacterMatches.forEach(ref => addReference(ref, 'wardrobe', 'Match character identity/wardrobe.', 'listed'));
    textCharacterMatches.forEach(ref => addReference(ref, 'wardrobe', 'Match character identity/wardrobe.', 'text'));

    const listedEnvironmentMatches = listed(refs.filter(ref => ref.type === 'environment'), shot.environment ? [shot.environment] : [], shot.environmentId ? [shot.environmentId] : []);
    // Only use text matching fallback if NO explicit environment is set
    const textEnvironmentMatches = !shot.environment ? refs.filter(ref => ref.type === 'environment' && matchesReferenceInText(shotText, ref)) : [];
    listedEnvironmentMatches.forEach(ref => addReference(ref, 'lighting', 'Match location, mood, and lighting.', 'listed'));
    textEnvironmentMatches.forEach(ref => addReference(ref, 'lighting', 'Match location, mood, and lighting.', 'text'));

    const productNames = shot.products || [];
    const listedProductMatches = listed(refs.filter(ref => ref.type === 'product' || ref.type === 'prop'), productNames, shot.productIds);
    // Only use text matching fallback if NO explicit products are defined
    // A title or chapter card (exact words in quotes) is text over a place: a prop that is only named
    // in its free text must not be pulled into it.
    const isTextCard = /\b(?:words?|reads?|says?|title|banner|caption)\b[^"“\n]{0,40}["“][^"”\n]{1,60}["”]/i.test(shot.prompt || '');
    const textProductMatches = productNames.length === 0 && !isTextCard ? refs.filter(ref => (ref.type === 'product' || ref.type === 'prop') && matchesReferenceInText(shotText, ref)) : [];
    listedProductMatches.forEach(ref => addReference(ref, 'props', ref.type === 'prop' ? 'Match this prop exactly.' : 'Match product/branding details.', 'listed'));
    textProductMatches.forEach(ref => addReference(ref, 'props', ref.type === 'prop' ? 'Match this prop exactly.' : 'Match product/branding details.', 'text'));

    return merged;
};


