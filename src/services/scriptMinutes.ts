/** The most minutes the AI Writer is asked for in one go. */
export const MAX_SCRIPT_MINUTES = 180;
/** Quick choices shown beside the Custom box. */
export const SCRIPT_MINUTE_CHOICES: readonly number[] = [1, 3, 5, 10, 15, 20, 30, 45, 60];
/** Spoken words plus action lines per minute of screen time, for a rough word target. */
const WORDS_PER_MINUTE = 150;

/** A whole number of minutes from what was typed, or null when it is empty, not a number, or out of range. */
export const parseScriptMinutes = (text: unknown): number | null => {
  const value = typeof text === 'number' ? text : Number(String(text ?? '').trim().replace(',', '.'));
  if (!Number.isFinite(value) || value < 1 || value > MAX_SCRIPT_MINUTES) return null;
  return Math.round(value);
};

export const scriptWordTarget = (minutes: number): number => minutes * WORDS_PER_MINUTE;

/** The length rule given to the writer for a chosen number of minutes; it replaces the rule of the project type. */
export const scriptMinutesInstruction = (minutes: number): string =>
  `Write a script for about ${minutes} minute${minutes === 1 ? '' : 's'} of screen time: about ${scriptWordTarget(minutes)} words of scene headings, action lines and dialogue together. Write every scene in full and do not stop early, summarise or leave "to be continued" notes. Keep the complete scene structure of a finished script.`;
