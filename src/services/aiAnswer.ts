// An AI answer too short to be a prompt ("ok.", "Sure, here it is.") is refused: sent on, it would replace the shot's own action.
export const usablePrompt = (answer: string | null | undefined, what: string): string => {
  const text = String(answer || '').trim();
  if (text.split(/\s+/).filter(Boolean).length < 5) throw new Error(`The AI gave no usable ${what}${text ? ` (it answered "${text}")` : ''}. Your own words are unchanged; try again or write it yourself.`);
  return text;
};
