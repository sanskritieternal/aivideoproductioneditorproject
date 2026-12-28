/**
 * Filming needs a motion prompt. When the shot has none, a text model writes one. If that
 * writer fails (its key is over quota, it is offline), the clip must not be lost: the video
 * model is a different service and can film from the shot's own prompt (APP-1145).
 *
 * A stop is not a failure and is passed on, and so is a failure when the shot has no prompt
 * to film from.
 */
export type MotionPromptResult = { text: string; fromFallback: boolean; reason?: string };

export const writeMotionPromptOrFallback = async (
  write: () => Promise<string>,
  fallbackText: string | undefined,
  isStop: (error: unknown) => boolean,
): Promise<MotionPromptResult> => {
  try {
    return { text: String(await write() ?? '').trim(), fromFallback: false };
  } catch (error) {
    if (isStop(error)) throw error;
    const fallback = String(fallbackText ?? '').trim();
    if (!fallback) throw error;
    return { text: fallback, fromFallback: true, reason: error instanceof Error ? error.message : String(error) };
  }
};
