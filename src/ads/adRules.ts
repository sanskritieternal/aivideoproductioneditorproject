/**
 * The rules of the ad studio: the grid, the scripts, the claims that must be confirmed, and what stops an ad. Pure code, so it runs under node's test runner.
 *
 * Every spoken sentence is a claim until something says it is not: the writing model may mark a sentence as "no claim", but a sentence with a number or a
 * strong word that is not in the user's own text stays a claim whatever the model says, and so does every sentence the user edits.
 */
import { unsupportedClaims } from '../reel/adScript.ts';
import { getReelLanguage, REEL_LANGUAGES } from '../reel/reelTypes.ts';
import { readJson } from '../motion/plan.ts';
import { MOTION_LANGUAGES } from '../motion/motionLanguages.ts';
import { checkLikeness } from '../services/aiChange.ts';
import type { AdFormatId, AdReference, AdReferenceKind, AdScript, AdSet } from './adTypes.ts';

export const MAX_HOOKS = 10;
export const MAX_ADS = 40;
export const AD_FORMATS: Array<{ id: AdFormatId; name: string; shape: string }> = [
  { id: 'unboxing', name: 'Unboxing', shape: 'the presenter opens a plain package, takes the product out and shows it to the camera' },
  { id: 'demo', name: 'Demo', shape: 'the presenter uses the product and shows how it works' },
  { id: 'problem', name: 'Problem and answer', shape: 'the presenter shows an everyday problem, then the product as the answer' },
];
export const formatName = (id: string): string => AD_FORMATS.find((format) => format.id === id)?.name ?? id;

export const newAdId = (start: string): string => `${start}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
export const newAdSet = (): AdSet => ({ id: newAdId('ads'), name: '', product: '', audience: '', offer: '', facts: '', language: 'English', aspect: '9:16', references: [], hooks: [], picks: [], scripts: {}, notes: {}, confirmed: [], model: '', seconds: 8, takes: [], updatedAt: Date.now() });

export const adKey = (hook: string, format: string, presenter: string): string => `${hook}|${format}|${presenter}`;
export const scriptKey = (ad: string): string => ad.split('|').slice(0, 2).join('|');
export const splitAd = (ad: string) => { const [hook, format, presenter] = ad.split('|'); return { hook, format: format as AdFormatId, presenter }; };

/** The ads that are on and still have their hook and presenter, in the order of the grid. */
export const chosenAds = (set: AdSet): string[] => {
  const on = new Set(set.picks);
  const people = set.references.filter((reference) => reference.kind === 'presenter');
  return set.hooks.flatMap((hook) => AD_FORMATS.flatMap((format) => people.map((person) => adKey(hook.id, format.id, person.id)))).filter((ad) => on.has(ad));
};
export const adLabel = (set: AdSet, ad: string): string => {
  const { hook, format, presenter } = splitAd(ad);
  return `${set.hooks.find((entry) => entry.id === hook)?.text ?? 'Hook'} · ${formatName(format)} · ${set.references.find((entry) => entry.id === presenter)?.name ?? 'Presenter'}`;
};

// ---- Names of the pictures ----

const TOKEN: Record<Exclude<AdReferenceKind, 'other'>, string> = { product: '@product', presenter: '@presenter', place: '@place' };
/** The pictures one ad uses, in order: product, presenter, place, then the others. The first of each kind counts, but the presenter is the ad's own. */
export const adPictures = (set: AdSet, ad: string): Array<AdReference & { token: string }> => {
  const { presenter } = splitAd(ad);
  const first = (kind: AdReferenceKind) => set.references.find((reference) => reference.kind === kind);
  const base = [first('product'), set.references.find((reference) => reference.id === presenter), first('place')].filter((entry): entry is AdReference => Boolean(entry));
  return [...base.map((entry) => ({ ...entry, token: TOKEN[entry.kind as 'product'] })), ...set.references.filter((entry) => entry.kind === 'other').map((entry) => ({ ...entry, token: `@other-${entry.id}` }))];
};
export const imageTag = (set: AdSet, id: string): string => `@image${set.references.findIndex((reference) => reference.id === id) + 1}`;
const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const swap = (text: string, pairs: Array<[string, string]>): string => pairs.reduce((now, [from, to]) => now.replace(new RegExp(`${escape(from)}(?![\\w-])`, 'gi'), () => to), text);
/** The action as the page shows it, with @image1, @image2. */
export const shownAction = (set: AdSet, ad: string, action: string): string => swap(action, adPictures(set, ad).map((entry) => [entry.token, imageTag(set, entry.id)]));
/** What the user typed, back to names that fit every presenter. */
export const keptAction = (set: AdSet, ad: string, shown: string): string => swap(shown, adPictures(set, ad).map((entry) => [imageTag(set, entry.id), entry.token]));

// ---- Sentences and claims ----

export const sentencesOf = (text: string): string[] => text.replace(/\s+/g, ' ')
  // A full stop inside a number ("9.50") is not followed by a space, so it does not cut.
  .split(/(?<=[.!?।؟…]["'”’)]?)\s+/)
  .map((part) => part.trim()).filter((part) => /[\p{L}\p{N}]/u.test(part));
const sameSentence = (text: string): string => text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}%₹$€£.,]+/gu, ' ').replace(/[.,]+(?=\s|$)/g, '').trim();

/** "I bought", "my skin": the words of a customer. An invented presenter must not say them. */
const CUSTOMER = [
  /\b(?:i|we)(?:'ve| have| had| was| am|'m|'d)?\s+(?:just |really |finally |only |never |always |been )*(?:bought|buying|ordered|ordering|tried|trying|used|using|stopped|switched|swapped|love|loved|lost|saved|recommend|wear|wore|own|owned|got|received|noticed|threw|replaced|slept)\b/i,
  /\bmy (?:skin|hair|life|back|sleep|family|kids?|husband|wife|friends?|mornings?|bills?|weight|results?|order|favou?rite)\b/i,
  /\bchanged my\b/i, /\bas a (?:customer|buyer|user)\b/i,
  /मैंने|मैने|हमने|મેં |અમે ખરીદ|मी (?:विकत|घेतल|वापर)/,
];
export const soundsLikeCustomer = (sentence: string): boolean => CUSTOMER.some((pattern) => pattern.test(sentence));

const allowedText = (set: AdSet): string[] => [set.product, set.audience, set.offer, set.facts].filter((text) => text.trim());
const reelId = (language: string): string | undefined => { const locale = MOTION_LANGUAGES.find((entry) => entry.name === language)?.locale.slice(0, 2); return REEL_LANGUAGES.find((entry) => entry.id === locale)?.id; };
const strongWords = (set: AdSet, sentence: string): string[] => unsupportedClaims([{ text: sentence, role: 'body', keyWords: [] }], allowedText(set), reelId(set.language)).map((claim) => claim.token);

export type AdClaim = { text: string; sentences: string[]; confirmed: boolean; /** Words that are in no text the user gave. */ notInFacts: string[]; hooks: string[] };

/** All that is said in the chosen ads and must be true. Sentences that make the same claim are one entry. */
export const claimsOf = (set: AdSet): AdClaim[] => {
  const yes = new Set(set.confirmed);
  const found = new Map<string, AdClaim>();
  const seen = new Set<string>();
  const look = (text: string, hook?: string) => {
    for (const sentence of sentencesOf(text)) {
      const key = sameSentence(sentence);
      const strong = strongWords(set, sentence);
      const note = set.notes[key];
      if (note === '' && !strong.length) continue;
      const claim = note || sentence;
      const entry = found.get(claim) ?? { text: claim, sentences: [], confirmed: true, notInFacts: [], hooks: [] };
      if (hook && !entry.hooks.includes(hook)) entry.hooks.push(hook);
      if (!seen.has(key)) {
        seen.add(key);
        entry.sentences.push(sentence);
        entry.confirmed = entry.confirmed && yes.has(key);
        entry.notInFacts = [...new Set([...entry.notInFacts, ...strong])];
      }
      found.set(claim, entry);
    }
  };
  const ads = chosenAds(set);
  for (const hook of set.hooks) if (ads.some((ad) => splitAd(ad).hook === hook.id)) look(hook.text, hook.id);
  for (const key of new Set(ads.map(scriptKey))) look(set.scripts[key]?.rest ?? '');
  return [...found.values()];
};
export const confirmClaim = (set: AdSet, claim: AdClaim): AdSet => ({ ...set, confirmed: [...new Set([...set.confirmed, ...claim.sentences.map(sameSentence)])] });
/** Takes the claim's sentences out of every script. A hook that says it goes with its ads. */
export const removeClaim = (set: AdSet, claim: AdClaim): AdSet => {
  const gone = new Set(claim.sentences.map(sameSentence));
  const scripts = Object.fromEntries(Object.entries(set.scripts).map(([key, script]) => [key, { ...script, rest: sentencesOf(script.rest).filter((sentence) => !gone.has(sameSentence(sentence))).join(' ') }]));
  const next = { ...set, scripts };
  return claim.hooks.reduce(removeHook, next);
};
export const removeHook = (set: AdSet, id: string): AdSet => ({
  ...set, hooks: set.hooks.filter((hook) => hook.id !== id), picks: set.picks.filter((ad) => splitAd(ad).hook !== id),
  scripts: Object.fromEntries(Object.entries(set.scripts).filter(([key]) => !key.startsWith(`${id}|`))),
});
export const removeReference = (set: AdSet, id: string): AdSet => ({
  ...set, references: set.references.filter((reference) => reference.id !== id), picks: set.picks.filter((ad) => splitAd(ad).presenter !== id),
  scripts: Object.fromEntries(Object.entries(set.scripts).map(([key, script]) => [key, { ...script, action: swap(script.action, [[`@other-${id}`, 'it']]) }])),
});

// ---- Length ----

export const wordsPerSecond = (language: string): number => { const id = reelId(language); return id ? getReelLanguage(id).wordsPerSecond : 2.4; };
export const wordCount = (text: string): number => text.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
/** Words that fit, with a second left for the picture. */
export const wordLimit = (set: AdSet): number => Math.max(6, Math.floor((set.seconds - 1) * wordsPerSecond(set.language)));
export const spokenText = (set: AdSet, ad: string): string => `${set.hooks.find((hook) => hook.id === splitAd(ad).hook)?.text ?? ''} ${set.scripts[scriptKey(ad)]?.rest ?? ''}`.trim();

// ---- What stops the run ----

/** Empty when every chosen ad may be made. */
export const adProblems = (set: AdSet, model: { references: number; label: string } | null): string[] => {
  const problems: string[] = [];
  const ads = chosenAds(set);
  if (!set.references.some((reference) => reference.kind === 'product')) problems.push('Add a picture of the product.');
  if (!set.references.some((reference) => reference.kind === 'presenter')) problems.push('Add a presenter.');
  if (!ads.length) problems.push('Switch on at least one ad in the grid.');
  if (ads.length > MAX_ADS) problems.push(`At most ${MAX_ADS} ads in one run. ${ads.length} are switched on.`);
  const people = [...new Set(ads.map((ad) => splitAd(ad).presenter))].map((id) => set.references.find((reference) => reference.id === id)!);
  for (const person of people) { const check = checkLikeness(person.who, person.person ?? ''); if (!check.ok) problems.push(`${person.name}: ${check.message}`); }
  const keys = [...new Set(ads.map(scriptKey))];
  const missing = keys.filter((key) => !set.scripts[key]?.action.trim()).length;
  if (missing) problems.push(`${missing} ${missing === 1 ? 'script is' : 'scripts are'} not written yet.`);
  const open = claimsOf(set).filter((claim) => !claim.confirmed).length;
  if (open) problems.push(`${open} ${open === 1 ? 'claim needs' : 'claims need'} your answer.`);
  const invented = new Set(ads.filter((ad) => people.some((person) => person.id === splitAd(ad).presenter && person.who === 'synthetic')).flatMap((ad) => sentencesOf(spokenText(set, ad)).filter(soundsLikeCustomer)));
  for (const sentence of invented) problems.push(`“${sentence}” sounds like a customer. An AI presenter is not one: change the words.`);
  const long = keys.filter((key) => { const ad = ads.find((entry) => scriptKey(entry) === key)!; return wordCount(spokenText(set, ad)) > wordLimit(set) * 1.15; }).length;
  if (long) problems.push(`${long} ${long === 1 ? 'script is' : 'scripts are'} too long for ${set.seconds} s. About ${wordLimit(set)} words fit.`);
  if (model) { const most = Math.max(0, ...ads.map((ad) => adPictures(set, ad).length)); if (most > model.references) problems.push(`${model.label} takes ${model.references} pictures and an ad here uses ${most}. Remove one, or choose another model.`); }
  return problems;
};

// ---- Asking the writing model ----

const about = (set: AdSet): string[] => [
  `Product: ${set.product.trim() || 'not named'}`,
  `Who it is for: ${set.audience.trim() || 'not stated, do not guess'}`,
  'FACTS (all you may say about the product):', set.facts.trim() || '(none: say only what can be seen in a picture of it)',
  `OFFER: ${set.offer.trim() || '(none: no price, discount or deadline)'}`,
];
const TRUTH = 'Say only what the FACTS and the OFFER say. No number, comparison, promise, award or result that is not there. The presenter speaks for the brand and is never a customer: no "I bought", "I use", "my skin", no reviews and no invented experience.';

export const buildHooksPrompt = (set: AdSet, count: number): string => [
  `Write ${count} different opening lines (hooks) in ${set.language} for a short video ad, spoken by a presenter.`,
  ...about(set), TRUTH,
  'Each hook is at most 9 words, reads aloud easily and takes a different angle: a question, a surprise, a problem, a fact.',
  ...(set.hooks.length ? ['Do not repeat these:', ...set.hooks.map((hook) => `- ${hook.text}`)] : []),
  'Reply with JSON only: {"hooks":[{"text":"...","claim":"the product claim it makes, as one plain English sentence, or an empty text when it makes none"}]}',
].join('\n');

export const buildScriptsPrompt = (set: AdSet, keys: string[]): string => {
  const others = set.references.filter((reference) => reference.kind === 'other');
  const place = set.references.find((reference) => reference.kind === 'place');
  return [
    `Write short video ads of ${set.seconds} seconds each. Each ad is one shot without a cut.`,
    ...about(set), TRUTH,
    `Name the pictures only like this: @presenter is the person, @product is the product${place ? `, @place is the place (${place.name})` : ''}${others.map((entry) => `, @other-${entry.id} is ${entry.name}`).join('')}.`,
    `For each ad write "action": in English, what @presenter does with @product${place ? ' in @place' : ''}, at most 45 words, only things a camera can see. Do not describe how they look. Show no effect of the product that the FACTS do not state. No words on the screen.`,
    `And "rest": in ${set.language}, what the presenter says after the hook, ending with a short, honest call to action. The hook and the rest together have at most ${wordLimit(set)} words.`,
    'Then list every sentence of every "rest" once in "sentences", copied exactly, with the product claim it makes as one plain English sentence, or an empty text when it makes none.',
    'ADS:',
    ...keys.map((key) => { const [hook, format] = key.split('|'); return `- id "${key}": hook "${set.hooks.find((entry) => entry.id === hook)?.text ?? ''}"; format: ${AD_FORMATS.find((entry) => entry.id === format)?.shape ?? format}`; }),
    'Reply with JSON only: {"ads":[{"id":"...","action":"...","rest":"..."}],"sentences":[{"text":"...","claim":"..."}]}',
  ].join('\n');
};

const tidy = (value: unknown, most: number): string => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, most) : '');
const readNotes = (value: unknown): Record<string, string> => Object.fromEntries((Array.isArray(value) ? value : []).flatMap((entry: { text?: unknown; claim?: unknown }) => {
  // A sentence without an answer keeps none, so it counts as a claim.
  if (!entry || typeof entry.claim !== 'string') return [];
  return sentencesOf(tidy(entry.text, 600)).map((sentence) => [sameSentence(sentence), tidy(entry.claim, 200)]);
}));
/** Adds the new hooks; each is switched on for nothing yet. */
export const addHooks = (set: AdSet, reply: string): AdSet => {
  const list = readJson(reply).hooks;
  const taken = new Set(set.hooks.map((hook) => sameSentence(hook.text)));
  const fresh = (Array.isArray(list) ? list : []).map((entry: { text?: unknown }) => tidy(entry?.text, 160)).filter((text) => { const key = sameSentence(text); if (!key || taken.has(key)) return false; taken.add(key); return true; }).slice(0, MAX_HOOKS - set.hooks.length);
  if (!fresh.length) throw new Error('The model gave no new hooks. Try again.');
  return { ...set, hooks: [...set.hooks, ...fresh.map((text) => ({ id: newAdId('h'), text }))], notes: { ...set.notes, ...readNotes(list) } };
};
/** Puts the written scripts in. Returns how many of the asked ones are missing. */
export const addScripts = (set: AdSet, keys: string[], reply: string): { set: AdSet; missing: number } => {
  const data = readJson(reply);
  const wanted = new Set(keys);
  const scripts = { ...set.scripts };
  for (const entry of Array.isArray(data.ads) ? data.ads as Array<{ id?: unknown; action?: unknown; rest?: unknown }> : []) {
    const action = tidy(entry?.action, 700);
    if (typeof entry?.id !== 'string' || !wanted.has(entry.id) || !action) continue;
    wanted.delete(entry.id);
    scripts[entry.id] = { action, rest: tidy(entry.rest, 700) };
  }
  if (wanted.size === keys.length) throw new Error('The model gave no script that could be read. Try again.');
  return { set: { ...set, scripts, notes: { ...set.notes, ...readNotes(data.sentences) } }, missing: wanted.size };
};

// ---- Asking the video model ----

/** The words for the video model. `nameOf` is how that model names picture 1, 2, 3. */
export const adPrompt = (set: AdSet, ad: string, nameOf: (index: number, name: string) => string): string => {
  const pictures = adPictures(set, ad);
  const script = set.scripts[scriptKey(ad)] as AdScript;
  const named = pictures.map((entry, index): [string, string] => [entry.token, nameOf(index, entry.name)]);
  const name = (kind: AdReferenceKind) => { const at = pictures.findIndex((entry) => entry.kind === kind); return at < 0 ? '' : named[at][1]; };
  const action = swap(script.action, named);
  return [
    'A short vertical-style social video filmed on a phone: natural light, small hand-held movement, one continuous shot without a cut.'.replace('vertical-style ', set.aspect === '9:16' ? 'upright ' : ''),
    /[.!?]$/.test(action) ? action : `${action}.`,
    `The person is ${name('presenter')}, with the same face, hair and clothes as in that picture. The product is ${name('product')}: keep its shape, colour and label exactly.${name('place') ? ` The place is ${name('place')}.` : ''}`,
    `They look into the camera and say in ${set.language}: "${spokenText(set, ad).replace(/"/g, '”')}"`,
    'Clear voice, quiet room sound, no music. No captions, no text and no logos added to the picture.',
  ].join(' ');
};

/** Ads that have no finished video yet from this model with the words as they are now. */
export const adsToMake = (set: AdSet, model: string, promptOf: (ad: string) => string): string[] => chosenAds(set).filter((ad) => !set.scripts[scriptKey(ad)] || !set.takes.some((take) => take.ad === ad && take.model === model && take.seconds === set.seconds && take.prompt === promptOf(ad)));

/** A saved set, read back with every part in its place. */
export const cleanAdSet = (value: unknown): AdSet | null => {
  const data = value as Partial<AdSet> | null;
  if (!data || typeof data.id !== 'string') return null;
  const base = newAdSet();
  const list = <T,>(entry: unknown): T[] => (Array.isArray(entry) ? entry.filter(Boolean) as T[] : []);
  const record = (entry: unknown) => (entry && typeof entry === 'object' && !Array.isArray(entry) ? entry : {});
  return { ...base, ...data, aspect: data.aspect === '16:9' ? '16:9' : '9:16', references: list(data.references), hooks: list(data.hooks), picks: list(data.picks), confirmed: list(data.confirmed), takes: list(data.takes), scripts: record(data.scripts) as AdSet['scripts'], notes: record(data.notes) as AdSet['notes'], seconds: Number(data.seconds) > 0 ? Number(data.seconds) : 8 } as AdSet;
};
