/**
 * For a form that holds a copy of saved settings while something else can save them too (the Settings page and its
 * endpoint form, audit F-0099): a field the person changed on this screen stays, every other field takes what is saved now.
 */
export const keepYours = <T extends object>(held: T, readAt: T, savedNow: T): T => {
  const out = { ...savedNow } as Record<string, unknown>;
  for (const [key, value] of Object.entries(held)) if (value !== (readAt as Record<string, unknown>)[key]) out[key] = value;
  return out as T;
};

/** What a voiceover was made from: a changed text or voice means the old recording must not be sent again (audit F-0016). */
export const voiceoverKey = (text: string, model: string, voice: string, format: string): string => JSON.stringify([text.trim(), model, voice, format]);
