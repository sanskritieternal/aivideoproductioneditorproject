/** Compare looks on one scene, and read a look from a picture (plan 103, ADD-08). Pure code, so it runs under node's test runner. */

export type LookOption = { id: string; label: string; prompt: string; avoid?: string; image?: string };
export const MIN_COMPARE = 2;
export const MAX_COMPARE = 4;

/** Every picture gets the same scene words and only its own look, so the look is the one thing that differs. */
export const comparePrompt = (scene: string, look: LookOption): string => `${scene.trim().replace(/\s+/g, ' ')}\n\nVisual style: ${look.prompt.trim()}`;

export const avoidList = (look: LookOption): string[] => (look.avoid ?? '').split(',').map((word) => word.trim()).filter(Boolean);

export const compareProblem = (scene: string, looks: LookOption[]): string | null => {
  if (scene.trim().length < 8) return 'Describe the scene in a few words first.';
  if (looks.length < MIN_COMPARE) return 'Choose at least two looks.';
  if (looks.length > MAX_COMPARE) return `Choose at most ${MAX_COMPARE} looks.`;
  return null;
};

export const READ_LOOK_PROMPT = `Look at the picture and describe only HOW it is made, so that other scenes can be drawn the same way.
Answer with one JSON object and nothing else:
{"label": "2 to 4 words", "prompt": "medium, colours, light, contrast, texture, line or lens character, in one comma-separated line of 25 to 60 words", "avoid": "up to 5 things that would break this look, comma-separated"}
Start "prompt" with the medium (for example: watercolour painting, 35mm colour photograph, clay animation).
Do not describe the people, objects, place or story in the picture. Do not name an artist, film, studio, brand or real person.`;

const text = (value: unknown, max: number): string => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, max) : '');

/** Null when the model did not answer with a usable look. */
export const parseLookReading = (reply: string): { label: string; prompt: string; avoid?: string } | null => {
  const body = /\{[\s\S]*\}/.exec(reply)?.[0];
  if (!body) return null;
  try {
    const raw = JSON.parse(body) as Record<string, unknown>;
    const prompt = text(raw.prompt, 600);
    if (prompt.length < 15) return null;
    const avoid = Array.isArray(raw.avoid) ? raw.avoid.map((word) => text(word, 60)).filter(Boolean).join(', ') : text(raw.avoid, 300);
    return { label: text(raw.label, 40) || 'Look from a picture', prompt, ...(avoid ? { avoid } : {}) };
  } catch {
    return null;
  }
};
