// A starting voice for the narrator (plan 56 stage 4): a free Edge voice in the film's language and of the narrator's type. The app has
// no saved project language, so the language is read from the writing of the narrated lines (Devanagari is Hindi, Gujarati script is
// Gujarati, and so on); Latin letters mean English. The narrator's type (man, woman, boy or girl) comes from the narrator character.
// Pure code (no browser), so it runs under node's test runner.

import type { VoiceType } from './videoNarrationPrompt.ts';

export type ScriptLanguage = { /** Edge locale prefix, for example "hi". */ code: string; /** Name for the screen. */ label: string; /** The locale tried first, for example "hi-IN". */ locale: string };

type ScriptRange = { from: number; to: number; language: ScriptLanguage };
const range = (from: number, to: number, code: string, label: string, locale: string): ScriptRange => ({ from, to, language: { code, label, locale } });
const RANGES: ScriptRange[] = [
  range(0x0900, 0x097f, 'hi', 'Hindi', 'hi-IN'),
  range(0x0980, 0x09ff, 'bn', 'Bengali', 'bn-IN'),
  range(0x0a00, 0x0a7f, 'pa', 'Punjabi', 'pa-IN'),
  range(0x0a80, 0x0aff, 'gu', 'Gujarati', 'gu-IN'),
  range(0x0b80, 0x0bff, 'ta', 'Tamil', 'ta-IN'),
  range(0x0c00, 0x0c7f, 'te', 'Telugu', 'te-IN'),
  range(0x0c80, 0x0cff, 'kn', 'Kannada', 'kn-IN'),
  range(0x0d00, 0x0d7f, 'ml', 'Malayalam', 'ml-IN'),
];
const ENGLISH: ScriptLanguage = { code: 'en', label: 'English', locale: 'en-US' };

/** The languages a film can be set to on Project Setup (the ones the free Edge voice suggestion knows). */
export const SCRIPT_LANGUAGES: ScriptLanguage[] = [ENGLISH, ...RANGES.map((entry) => entry.language)];
export const languageForCode = (code: string | null | undefined): ScriptLanguage | null => SCRIPT_LANGUAGES.find((entry) => entry.code === code) || null;
/** The language a plain wish names, for example "Hindi in Devanagari" is Hindi; null when it starts with no language the app knows. */
export const languageForName = (name: string | null | undefined): ScriptLanguage | null => { const first = (name || '').trim().split(/[\s(,]/)[0].toLowerCase(); return SCRIPT_LANGUAGES.find((entry) => entry.label.toLowerCase() === first) || null; };

/**
 * The language the lines are written in: the script with the most letters when it holds at least a third of all the letters, else
 * English when the writing is Latin, else null (no letters, or a script this does not know). Devanagari is read as Hindi although
 * Marathi and Nepali use it too: a film in one of those can pick its voice by hand.
 */
export const detectScriptLanguage = (texts: string[]): ScriptLanguage | null => {
  const counts = new Map<ScriptLanguage, number>();
  let letters = 0;
  let latin = 0;
  for (const text of texts) {
    for (const char of String(text || '')) {
      const code = char.codePointAt(0) || 0;
      if (!/\p{L}/u.test(char)) continue;
      letters += 1;
      const found = RANGES.find((entry) => code >= entry.from && code <= entry.to);
      if (found) counts.set(found.language, (counts.get(found.language) || 0) + 1);
      else if (/\p{Script=Latin}/u.test(char)) latin += 1;
    }
  }
  if (letters === 0) return null;
  let best: ScriptLanguage | null = null;
  let bestCount = 0;
  for (const [language, count] of counts) if (count > bestCount) { best = language; bestCount = count; }
  if (best && bestCount * 3 >= letters) return best;
  return latin * 3 >= letters ? ENGLISH : null;
};

export type SuggestVoice = { name: string; locale: string; gender: string };

/** Voices worth trying first, by the exact Edge name; the first one the list has wins. */
const PREFERRED: Record<string, { Male: string[]; Female: string[] }> = {
  'hi-IN': { Male: ['hi-IN-MadhurNeural'], Female: ['hi-IN-SwaraNeural'] },
  'gu-IN': { Male: ['gu-IN-NiranjanNeural'], Female: ['gu-IN-DhwaniNeural'] },
  'bn-IN': { Male: ['bn-IN-BashkarNeural'], Female: ['bn-IN-TanishaaNeural'] },
  'ta-IN': { Male: ['ta-IN-ValluvarNeural'], Female: ['ta-IN-PallaviNeural'] },
  'te-IN': { Male: ['te-IN-MohanNeural'], Female: ['te-IN-ShrutiNeural'] },
  'kn-IN': { Male: ['kn-IN-GaganNeural'], Female: ['kn-IN-SapnaNeural'] },
  'ml-IN': { Male: ['ml-IN-MidhunNeural'], Female: ['ml-IN-SobhanaNeural'] },
  'en-US': { Male: ['en-US-GuyNeural', 'en-US-AndrewNeural'], Female: ['en-US-AriaNeural', 'en-US-JennyNeural'] },
};

export type NarratorSuggestion = {
  name: string;
  locale: string;
  language: string;
  /** The narrator's type as used: man or woman (a boy or a girl has no free voice and gets the adult one). */
  type: 'man' | 'woman';
  /** The narrator character does not say, so a man's voice was taken (the Script Generator's own default). */
  assumed: boolean;
  /** The narrator is a boy or a girl and no child voice was used. */
  adultInstead: boolean;
};

/**
 * A voice from the list for the language and the narrator's type; null when the list has none in that language. The type is
 * `null` when nobody says: then a man's voice is taken and the answer says it was assumed.
 */
export const suggestNarratorVoice = (input: { language: ScriptLanguage | null; type: VoiceType | null; voices: SuggestVoice[] }): NarratorSuggestion | null => {
  const { language, type, voices } = input;
  if (!language) return null;
  const adult: 'man' | 'woman' = type === 'woman' || type === 'girl' ? 'woman' : 'man';
  const gender = adult === 'woman' ? 'Female' : 'Male';
  const inLanguage = voices.filter((voice) => voice.locale === language.locale || voice.locale.toLowerCase().startsWith(`${language.code}-`));
  if (inLanguage.length === 0) return null;
  const ofGender = inLanguage.filter((voice) => voice.gender === gender);
  const pool = ofGender.length > 0 ? ofGender : inLanguage;
  const preferred = PREFERRED[language.locale]?.[gender as 'Male' | 'Female'] || [];
  const voice = preferred.map((name) => pool.find((entry) => entry.name === name)).find(Boolean)
    || pool.find((entry) => entry.locale === language.locale)
    || pool[0];
  return { name: voice.name, locale: voice.locale, language: language.label, type: adult, assumed: type === null, adultInstead: type === 'boy' || type === 'girl' };
};

/**
 * Whether the suggested voice is chosen for the film without a click: only for a film with no narrator and no recording, and once for
 * each film. The panel stays open when another film is opened, so "once" has to be per film and not per panel (APP-573).
 */
export const shouldApplySuggestion = (input: { narratorUnset: boolean; noRecordingsYet: boolean; film: string; appliedFor: string | null }): boolean =>
  input.narratorUnset && input.noRecordingsYet && input.appliedFor !== input.film;

/** "Madhur (Hindi, man)": the short name Edge voices are shown by, the language and the type. */
export const describeSuggestion = (suggestion: NarratorSuggestion, shortName: string): string =>
  `${shortName} (${suggestion.language}, ${suggestion.type}${suggestion.assumed ? ', assumed: the narrator has no type set' : ''}${suggestion.adultInstead ? ', no free child voice' : ''})`;
