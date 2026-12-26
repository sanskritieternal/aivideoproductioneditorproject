/** Keeps the "Story so far" block of the plot beats of a project in step with the series (plan 108, stage 5). Pure. */
const HEAD = 'Story so far:\n';

/** Replaces the old story so far in the plot beats by the new one. Beats the owner wrote stay as they are. */
export const refreshStoryText = (plotBeats: string | undefined, was: string | undefined, now: string | undefined): string | undefined => {
  const text = plotBeats ?? '';
  const oldBlock = was?.trim() ? `${HEAD}${was.trim()}` : '';
  const newBlock = now?.trim() ? `${HEAD}${now.trim()}` : '';
  if (oldBlock === newBlock) return plotBeats;
  if (oldBlock && text.includes(oldBlock)) return text.replace(oldBlock, newBlock).replace(/\n{3,}/g, '\n\n').trim();
  if (!newBlock) return plotBeats;
  return [text.trim(), newBlock].filter(Boolean).join('\n\n');
};
