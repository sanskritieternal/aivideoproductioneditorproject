/**
 * Swap a person in a clip for a character (plan 103, ADD-02): the models, their limits, what they cost and how a long clip is divided.
 * The limits come from the models' own pages (read 2026-12-23). Pure code, so it runs under node's test runner.
 */

export type SwapModelId = 'h3-recast' | 'kling3-motion-pro' | 'kling3-motion-standard';
export type SwapResolution = '768P' | '1080P';

export type SwapModel = {
  id: SwapModelId;
  endpoint: string;
  label: string;
  use: string;
  /** `swap` keeps the scene and changes the people; `motion` puts one character in a new picture that copies the movement. */
  kind: 'swap' | 'motion';
  /** People that can be given at once. */
  people: number;
  minSeconds: number;
  maxSeconds: number;
  /** The longest single shot the model takes. */
  maxShotSeconds?: number;
};

export const SWAP_MODELS: SwapModel[] = [
  { id: 'h3-recast', endpoint: 'minimax/h3-max/recast', label: 'H3 Max Recast', use: 'keeps the scene, camera and cuts', kind: 'swap', people: 4, minSeconds: 5, maxSeconds: 30, maxShotSeconds: 15 },
  { id: 'kling3-motion-pro', endpoint: 'fal-ai/kling-video/v3/pro/motion-control', label: 'Kling 3 Motion Control Pro', use: 'your character copies the movement', kind: 'motion', people: 1, minSeconds: 3, maxSeconds: 30 },
  { id: 'kling3-motion-standard', endpoint: 'fal-ai/kling-video/v3/standard/motion-control', label: 'Kling 3 Motion Control Standard', use: 'your character copies the movement, cheaper', kind: 'motion', people: 1, minSeconds: 3, maxSeconds: 30 },
];

export const swapModel = (id: string): SwapModel => {
  const model = SWAP_MODELS.find((entry) => entry.id === id);
  if (!model) throw new Error(`There is no swap model called "${id}".`);
  return model;
};

export type SwapPiece = { start: number; seconds: number };

const EPS = 0.001;

/** The shots of a clip, from its cut times. */
export const shotsOf = (seconds: number, cuts: number[]): SwapPiece[] => {
  const marks = [0, ...[...new Set(cuts)].filter((cut) => cut > 0.2 && cut < seconds - 0.2).sort((a, b) => a - b), seconds];
  return marks.slice(1).map((end, index) => ({ start: marks[index], seconds: end - marks[index] }));
};

/**
 * Divides a clip into parts the model takes: at the cuts where that is possible, inside a shot only when the shot itself is too long.
 * Null when the clip is shorter than the model's minimum.
 */
export const planSwapPieces = (seconds: number, cuts: number[], model: SwapModel): SwapPiece[] | null => {
  if (!(seconds >= model.minSeconds - EPS)) return null;
  const shots = shotsOf(seconds, cuts);
  const forced = new Set<number>();
  const marks = new Set<number>([0, seconds]);
  for (const shot of shots) {
    marks.add(shot.start);
    const parts = model.maxShotSeconds ? Math.ceil(shot.seconds / model.maxShotSeconds - EPS) : 1;
    for (let i = 1; i < parts; i += 1) { const at = shot.start + (shot.seconds * i) / parts; marks.add(at); forced.add(at); }
  }
  const solve = (points: number[], clean: (at: number) => boolean): SwapPiece[] | null => {
    // Fewest parts; a part boundary inside a shot counts as three parts, so it is used only when nothing else fits.
    const best: Array<{ cost: number; from: number } | null> = points.map((_, index) => (index ? null : { cost: 0, from: -1 }));
    for (let to = 1; to < points.length; to += 1) {
      for (let from = to - 1; from >= 0; from -= 1) {
        const length = points[to] - points[from];
        if (length > model.maxSeconds + EPS) break;
        const before = best[from];
        if (before && length >= model.minSeconds - EPS) {
          const cost = before.cost + 1 + (clean(points[to]) ? 0 : 3);
          if (!best[to] || cost < best[to]!.cost) best[to] = { cost, from };
        }
        if (forced.has(points[from])) break;
      }
    }
    if (!best[points.length - 1]) return null;
    const pieces: SwapPiece[] = [];
    for (let at = points.length - 1; at > 0; at = best[at]!.from) pieces.unshift({ start: points[best[at]!.from], seconds: points[at] - points[best[at]!.from] });
    return pieces;
  };
  const atCuts = [...marks].sort((a, b) => a - b);
  const plain = solve(atCuts, () => true);
  if (plain) return plain;
  const grid = new Set(atCuts);
  for (let at = 0.5; at < seconds; at += 0.5) grid.add(at);
  return solve([...grid].sort((a, b) => a - b), (at) => marks.has(at));
};

export const swapProblem = (input: { seconds: number; people: number; model: SwapModel; canJoin: boolean; pieces: SwapPiece[] | null; speed?: number }): string | null => {
  const { seconds, people, model, pieces } = input;
  if (!(seconds > 0)) return 'Choose a video first.';
  if (input.speed !== undefined && Math.abs(input.speed - 1) > 0.001) return 'This clip plays at a changed speed. Set its speed to 1 first.';
  if (!people) return 'Choose the character that should be in the video.';
  if (people > model.people) return model.people === 1 ? `${model.label} takes one character.` : `${model.label} takes up to ${model.people} characters.`;
  if (!pieces) return `${model.label} needs a clip of at least ${model.minSeconds} seconds.`;
  if (pieces.length > 1 && !input.canJoin) return `This clip is longer than ${model.label} takes at once. The desktop app can divide it and join it again.`;
  if (pieces.length > 12) return 'This clip needs more than 12 parts. Split it on the timeline first.';
  return null;
};

/** Seconds to bill: each part has a minimum, and with H3 Max a very short shot counts as 2.5 s. The unit price is that of 768P. */
export const swapUnits = (pieces: SwapPiece[], cuts: number[], model: SwapModel, resolution: SwapResolution = '768P'): number => {
  if (model.id !== 'h3-recast') return pieces.reduce((sum, piece) => sum + piece.seconds, 0);
  const dear = resolution === '1080P' ? H3_RECAST_PER_SECOND['1080P'] / H3_RECAST_PER_SECOND['768P'] : 1;
  return dear * pieces.reduce((sum, piece) => {
    const inside = cuts.filter((cut) => cut > piece.start + EPS && cut < piece.start + piece.seconds - EPS).map((cut) => cut - piece.start);
    return sum + Math.max(model.minSeconds, shotsOf(piece.seconds, inside).reduce((total, shot) => total + Math.max(2.5, shot.seconds), 0));
  }, 0);
};

/** Output second plus the input picture (6,750 tokens a second at $0.022 per 1,000). fal's own example, 10 s at 768p for about $2.25, agrees. */
export const H3_RECAST_PER_SECOND: Record<SwapResolution, number> = { '768P': 0.085 + 0.1485, '1080P': 0.17 + 0.1485 };

export type SwapPerson = { name: string; imageUrl: string; /** Who in the video this character replaces, in the user's words. */ replaces?: string };

/** H3 Max replaces people from left to right in the order of the pictures; words are added only when the user wrote who is who. */
export const swapPrompt = (people: SwapPerson[], extra = ''): string => {
  const named = people.some((person) => person.replaces?.trim())
    ? people.map((person, index) => (person.replaces?.trim() ? `Replace ${person.replaces.trim()} with the person in photo ${index + 1}.` : '')).filter(Boolean) : [];
  return [...named, extra.trim()].filter(Boolean).join(' ');
};

export const buildSwapInput = (model: SwapModel, input: { videoUrl: string; people: SwapPerson[]; prompt?: string; resolution?: SwapResolution; keepSound?: boolean }): Record<string, unknown> => {
  if (model.kind === 'swap') {
    const prompt = swapPrompt(input.people, input.prompt);
    return { video_url: input.videoUrl, reference_image_urls: input.people.map((person) => person.imageUrl), resolution: input.resolution ?? '768P', ...(prompt ? { prompt } : {}) };
  }
  // Following the video's direction allows 30 s; following the picture's allows only 10.
  return { image_url: input.people[0].imageUrl, video_url: input.videoUrl, character_orientation: 'video', keep_original_sound: input.keepSound !== false, ...(input.prompt?.trim() ? { prompt: input.prompt.trim() } : {}) };
};
