/**
 * The limits, the cost note and the product text that go with the analysis tools (plan 38, APP-158).
 *
 * The three tools send pictures to a model: the bulk image to prompt, the video master prompt and the video
 * breakdown. Every run states what it will send first, stops at a hard cap, and asks for a yes above a threshold.
 * The text a tool shows about rights and about style descriptions lives here so a test can pin it.
 */

export const LIMITS = {
  /** Pictures in one image to prompt run. More are not read. */
  maxImagesPerRun: 200,
  /** A picture larger than this is left out (a camera RAW export, a wrong file). */
  maxImageBytes: 40 * 1024 * 1024,
  /** Model requests above which the run asks for a yes first. */
  confirmAboveRequests: 20,
  /** Frames the video master prompt reads. The default is 5; 12 is the most, however long the video is. */
  defaultFrames: 5,
  maxFrames: 12,
  /** Shots the breakdown sends to the model (the rest are listed with times only), and shots per model request. */
  maxShotsAnalysed: 40,
  shotsPerRequest: 6,
  /** Shots the table lists at most. */
  maxShotsListed: 200,
  /** A video file larger than this is refused (the cut finder reads the whole file, but nothing is uploaded). */
  maxVideoBytes: 8 * 1024 * 1024 * 1024,
} as const;

/** Shown on each tool, always. */
export const RIGHTS_NOTICE = 'Use this only on pictures and videos you made or have the right to analyse. The pictures are sent to the model you chose for picture checks (Settings, Agents, Picture checks).';

export const STYLE_NOTICE = 'The result describes a style and the kind of shot, not a person and not a scene to copy. Names of real people are not wanted: if one appears, remove it before you use the text. A prompt that recreates one exact scene of someone else\'s work is not what this is for.';

/** What the model is told on every request, so the answer stays a style description. */
export const STYLE_GUARD_RULES = [
  'Describe style, subject type, setting, camera and light only.',
  'Never write the name of a real person, a living artist, a studio or a brand; describe a person by age range, clothing, build and expression instead.',
  'Do not copy text, logos, signs or titles that are visible; say that there is a sign or a title card instead.',
  'Write what is plainly visible. Do not guess names, places or plots.',
];

export type CostInput = {
  /** Model requests the run will make (pictures, frames, batches). */
  requests: number;
  /** Pictures sent in all (a request can carry several). */
  pictures: number;
  /** What carries the requests: "Gemini · gemini-3.8-flash", "Claude Code", "Local model · qwen3.5". */
  routeLabel: string;
  routeKind: 'gemini' | 'claude-code' | 'local' | 'other' | 'picture-api';
  /** Optional extra line, for example the cap that applied. */
  extra?: string;
};

export const needsConfirmation = (requests: number): boolean => requests > LIMITS.confirmAboveRequests;

/**
 * One plain paragraph shown before a run. No money figures: the price of a request depends on the provider,
 * the plan and the day, so the note names the count and who bills it.
 */
export const describeCost = (input: CostInput): string => {
  const pictures = `${input.pictures} picture${input.pictures === 1 ? '' : 's'}`;
  const requests = `${input.requests} request${input.requests === 1 ? '' : 's'}`;
  const who = input.routeKind === 'claude-code' ? 'They count against your Claude Code sign-in and its limits; no Gemini key is used.'
    : input.routeKind === 'gemini' ? 'Google bills them to your Gemini key, or they come off its daily free limit.'
      : input.routeKind === 'local' ? 'They run on your own computer; nothing is billed.'
        : input.routeKind === 'picture-api' ? 'They are billed to your own account at that provider; no Gemini key is used.'
          : 'They are billed by the provider you set up.';
  const parts = [`This run sends ${pictures} in ${requests} to ${input.routeLabel}. ${who}`];
  if (input.extra) parts.push(input.extra);
  if (needsConfirmation(input.requests)) parts.push(`That is more than ${LIMITS.confirmAboveRequests} requests, so you will be asked to confirm before it starts.`);
  return parts.join(' ');
};

/**
 * Words that start with a capital in a row, away from the start of a sentence, can be the name of a person.
 * This is a hint for a note under the result, never a block: it will flag some places and styles too.
 */
const COMMON_CAPITALISED = new Set(['Subject', 'Setting', 'Camera', 'Lighting', 'Style', 'Pacing', 'Avoid', 'Look', 'Golden', 'Hour', 'Blue', 'Magic', 'Wide', 'Close', 'Medium', 'Dutch', 'Angle', 'Shot', 'Film', 'Noir', 'HDR', 'Technicolor', 'Kodak', 'Fuji', 'Studio', 'Ghibli', 'Pixar', 'Disney']);

export const flagLikelyNames = (text: string): string[] => {
  const found = new Set<string>();
  const clauses = String(text || '').split(/[\n.!?:;]+/);
  for (const clause of clauses) {
    const words = clause.trim().split(/\s+/).map((word) => word.replace(/^[("'“”‘’]+|[)"'“”‘’,]+$/g, ''));
    let run: string[] = [];
    const flush = () => {
      if (run.length >= 2 && !run.every((word) => COMMON_CAPITALISED.has(word))) found.add(run.join(' '));
      run = [];
    };
    words.forEach((word, index) => {
      const isName = index > 0 && /^[A-Z][a-z]{1,}$/.test(word) && !COMMON_CAPITALISED.has(word);
      if (isName) run.push(word);
      else flush();
    });
    flush();
  }
  return [...found].slice(0, 8);
};
