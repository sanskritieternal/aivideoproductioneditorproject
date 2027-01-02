// Prompt composition for concept references, including the character base reference.

import { forObjectPicture, isNonHumanCharacter, peopleRuleFor } from '../../services/referencePromptRules';
import type { ReferenceItem } from '../../types';
import { lockPromptLines, recognitionSignatureLine } from '../../services/characterLocks';
import { characterReferenceNoteLines } from '../../services/characterPromptNotes';
import { CHARACTER_BACKGROUND_OPTIONS, CHARACTER_PERSPECTIVE_OPTIONS, ENVIRONMENT_TIME_OPTIONS, getOptionPrompt } from './referenceOptions';
import { formatCameraAngleHint } from './anglePresets';

export const composeReferencePrompt = (reference: ReferenceItem, opts?: { includeCamera?: boolean }) => {
    const includeCamera = opts?.includeCamera ?? false;
    const writtenPrompt = reference.prompt || reference.description || reference.name;
    // The model reads "family animation look" as people, so a picture of an object gets the look without that word.
    const basePrompt = reference.type === 'prop' || reference.type === 'product' || reference.type === 'environment' ? forObjectPicture(writtenPrompt) || writtenPrompt : writtenPrompt;
    const extras: string[] = [];
    if (reference.type === 'character') {
        // The base age was only used for age variants, so a prompt like "ambiguous middle age" drew someone far older.
        // A moth or a robot has no age in years: the line made the model draw a toddler for a moth (APP-941).
        if (reference.baseAge && !isNonHumanCharacter(reference) && !/\b\d{1,3}[- ]?(?:year|yr)s?[- ]?old\b|\bage[d]?\s*\d{1,3}\b/i.test(basePrompt)) {
            extras.push(`The person looks about ${reference.baseAge} years old, not older`);
        }
        // What makes the character recognisable comes first among the identity details.
        extras.push(recognitionSignatureLine(reference.recognitionSignature));
        extras.push(peopleRuleFor(reference));
        extras.push(getOptionPrompt(CHARACTER_BACKGROUND_OPTIONS, reference.characterBackground));
        extras.push(getOptionPrompt(CHARACTER_PERSPECTIVE_OPTIONS, reference.characterPerspective));
        extras.push(...lockPromptLines(reference.consistencyLocks, reference.consistencyLockStates));
        if (reference.consistencyNotes) {
            extras.push(reference.consistencyNotes);
        }
        // The design notes and the rules, only for a character whose switch is on (APP-205).
        extras.push(...characterReferenceNoteLines(reference));
    }
    if (reference.type === 'prop' || reference.type === 'product') {
        // A prop reference shows the object. Without this the picture adds the people who use it.
        const objectRule = peopleRuleFor(reference);
        if (objectRule) extras.push(objectRule);
    }
    if (reference.type === 'environment') {
        extras.push(peopleRuleFor(reference));
        extras.push(getOptionPrompt(ENVIRONMENT_TIME_OPTIONS, reference.environmentTimeOfDay));
    }
    if (includeCamera) {
        extras.push(formatCameraAngleHint(reference));
    }
    return [basePrompt, ...extras].filter(Boolean).join('. ');
};

/**
 * Neutral base (form-fitting base layer, T-pose) is right for humans whose wardrobe changes per scene.
 * Creatures, armour, uniforms, mechs and children get their first outfit instead — a neutral base
 * would be meaningless or inappropriate.
 */
export const OUTFIT_BASE_HINT_REGEX = /\b(creature|monster|beast|alien|dragon|robot|android|droid|mech|cyborg|animal|dog|cat|wolf|horse|bird|fish|insect|demon|ghost|zombie|skeleton|golem|elemental|spirit|soldier|trooper|knight|samurai|warrior|armou?r|armored|uniform|police|officer|firefighter|astronaut|spacesuit|space suit|pilot|nurse|doctor|surgeon|priest|monk|nun|mascot|costume|superhero|kreatur|monster|tier|soldat|ritter|rüstung|uniform|polizist|astronaut)\b/i;

export const isCartoonProject = (group?: string) => /\bcartoons?\b/i.test(group ?? '');

export const resolveBaseReferenceMode = (reference: ReferenceItem, cartoon = false): 'neutral' | 'outfit' => {
    if (reference.baseReferenceMode && reference.baseReferenceMode !== 'auto') return reference.baseReferenceMode;
    if (cartoon || isLikelyChildReference(reference)) return 'outfit';
    const text = [reference.name, reference.description, reference.prompt, ...(reference.tags || [])].filter(Boolean).join(' ');
    return OUTFIT_BASE_HINT_REGEX.test(text) ? 'outfit' : 'neutral';
};

/** `baseLayer: false` keeps the character dressed: it never asks for the underwear or swimsuit base layer, whatever the card says. */
export const composeCharacterBaseReferencePrompt = (reference: ReferenceItem, opts?: { includeCamera?: boolean; stylePrompt?: string; baseLayer?: boolean; cartoon?: boolean }) => {
    const mode = opts?.baseLayer === false ? 'outfit' : resolveBaseReferenceMode(reference, opts?.cartoon);
    const firstOutfit = reference.outfits?.[0];
    const outfitLine = firstOutfit
        ? `wearing their first outfit: ${[firstOutfit.name, firstOutfit.description || firstOutfit.prompt].filter(Boolean).join(' — ')}`
        : 'wearing their signature outfit exactly as described, complete and consistent';
    const enforcedBase: ReferenceItem = {
        ...reference,
        characterBackground: 'white',
        characterPerspective: reference.characterPerspective && reference.characterPerspective !== 'auto'
            ? reference.characterPerspective
            : 'full_body',
    };
    const basePrompt = composeReferencePrompt(enforcedBase, opts);
    return [
        basePrompt,
        // The project's style can go stale here otherwise - it's only ever baked into
        // reference.prompt once, the first time "Write prompt with AI" runs for that
        // character, and never touched again even if the style changes later or the prompt
        // was written/edited by hand.
        opts?.stylePrompt ? `Rendered in ${opts.stylePrompt}` : undefined,
        // "studio"/"clean studio reference look" read as a photography direction and pushed
        // human subjects toward a realistic photo look even under a painted/illustrated
        // style; say what the shot actually needs (plain background, nothing covering the
        // pose, even lighting) without implying photography.
        'plain neutral white or light gray background, nothing else in frame',
        mode === 'outfit'
            ? outfitLine
            : 'plain neutral form-fitting base layer (simple solid-color sports underwear or swimsuit), no outerwear, no shoes, no accessories',
        'full body visible, even lighting',
        'straight standing full-body t-pose, arms extended horizontally, neutral expression'
    ].filter(Boolean).join('. ');
};

export const CHILD_HINT_REGEX = /\b(child|kid|minor|teen|teenager|toddler|preteen|boy|girl|schoolboy|schoolgirl|kind|kinder|junge|maedchen|jugendlich|minderjaehrig)\b/i;
export const ADULT_HINT_REGEX = /\b(adult|grown-up|grownup|man|woman|middle-aged|elderly|senior)\b/i;

export const AGE_HINT_PATTERNS = [
    /\b(\d{1,2})\s*[- ]?\s*(?:year|yr)s?[- ]?old\b/gi,
    /\b(\d{1,2})\s*(?:yo|y\/o)\b/gi,
    /\bage\s*[:=]?\s*(\d{1,2})\b/gi,
    /\balter\s*[:=]?\s*(\d{1,2})\b/gi,
    /\b(\d{1,2})\s*jahre?\s*alt\b/gi,
];

export const extractAgeHint = (text: string): number | null => {
    const normalized = String(text || '').toLowerCase();
    for (const pattern of AGE_HINT_PATTERNS) {
        const match = pattern.exec(normalized);
        pattern.lastIndex = 0;
        if (match?.[1]) {
            const parsed = Number.parseInt(match[1], 10);
            if (Number.isFinite(parsed) && parsed > 0 && parsed < 120) {
                return parsed;
            }
        }
    }
    return null;
};

export const isLikelyChildReference = (reference: ReferenceItem): boolean => {
    const mergedText = [
        reference.name,
        reference.description,
        reference.prompt,
        reference.designNotes,
        reference.backstory,
        reference.personalityNotes,
        (reference.tags || []).join(' '),
    ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
    const age = extractAgeHint(mergedText);
    if (typeof age === 'number') {
        return age < 18;
    }
    const hasChildHint = CHILD_HINT_REGEX.test(mergedText);
    const hasAdultHint = ADULT_HINT_REGEX.test(mergedText);
    return hasChildHint && !hasAdultHint;
};

export const convertBlobUrlToDataUrl = async (url: string) => {
    if (!url.startsWith('blob:')) return url;
    try {
        const response = await fetch(url);
        const blob = await response.blob();
        return await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(String(reader.result || url));
            reader.onerror = () => resolve(url);
            reader.readAsDataURL(blob);
        });
    } catch {
        return url;
    }
};

export const stabilizeReferenceImageUrl = async (reference: ReferenceItem, url: string) => {
    if (reference.type !== 'product') return url;
    return convertBlobUrlToDataUrl(url);
};
