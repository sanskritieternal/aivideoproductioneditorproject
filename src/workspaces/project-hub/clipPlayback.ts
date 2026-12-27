/**
 * Why a clip would not play, in words (APP-1098). A blank clip used to leave nothing behind: the browser's reason was thrown away. The
 * Error log now gets this line, so the next report says whether the file was missing, damaged, an unsupported format or a blocked address.
 */
export type MediaErrorLike = { code?: number; message?: string } | null | undefined;

const CODE_WORDS: Record<number, string> = {
  1: 'loading was stopped',
  2: 'a network or file read error',
  3: 'the file could not be decoded (damaged or cut short)',
  4: 'the address is not reachable or the format is not supported',
};

/** The address without any query, and a short form of a long data/blob one, so the log line stays small. */
export const shortClipAddress = (src: string): string => {
  const value = String(src || '');
  if (/^data:/i.test(value)) return 'data: address';
  if (/^blob:/i.test(value)) return 'blob: address (made in this session)';
  return value.split('?')[0].slice(-160);
};

export const describeClipFailure = (error: MediaErrorLike, src: string): string => {
  const code = Number(error?.code) || 0;
  const why = CODE_WORDS[code] || 'the player gave no reason';
  const extra = error?.message ? ` (${String(error.message).slice(0, 120)})` : '';
  return `Clip would not play: ${why}${extra}. Address: ${shortClipAddress(src)}`;
};

/** A blob address made in this session can be gone; a saved file address is worth one more try. Both get one retry. */
export const MAX_CLIP_RETRIES = 1;
