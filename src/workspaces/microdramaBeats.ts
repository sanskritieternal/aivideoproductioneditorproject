/** The three beats of a 90-second microdrama screenplay, as a bar (plan 96 stage 6). Pure, so a test can check it. */
export type BeatId = 'hook' | 'escalation' | 'freeze';

export interface BeatSegment {
  id: BeatId;
  label: string;
  /** Start and end second of the beat. */
  from: number;
  to: number;
  /** Share of the whole 90 seconds, in percent. */
  widthPercent: number;
  /** True when the beat's checklist item passes. */
  done: boolean;
}

export const MICRODRAMA_LENGTH_SECONDS = 90;
/** The climax reversal the screenplay must reach, in seconds. */
export const REVERSAL_SECOND = 40;

export function buildBeatSegments(pass: { hook: boolean; escalation: boolean; freeze: boolean }): BeatSegment[] {
  const parts: Array<Omit<BeatSegment, 'widthPercent' | 'done'>> = [
    { id: 'hook', label: 'Hook', from: 0, to: 15 },
    { id: 'escalation', label: 'Escalation', from: 15, to: 60 },
    { id: 'freeze', label: 'Freeze', from: 60, to: 90 },
  ];
  return parts.map((part) => ({
    ...part,
    widthPercent: ((part.to - part.from) / MICRODRAMA_LENGTH_SECONDS) * 100,
    done: pass[part.id],
  }));
}

export const reversalPositionPercent = (): number => (REVERSAL_SECOND / MICRODRAMA_LENGTH_SECONDS) * 100;

// ---- the shot a microdrama adds to the storyboard (audit C-026) ----------------------------------------------------------------
// The old code wrote the subgenre id into lightingPresetId and a street name that was never chosen into environment. Both fields mean something
// to the rest of the app, so they now carry a lighting preset id the app has (or nothing) and the environment the person picked (or nothing).

import type { ShotPrompt } from '../types';

/** The lighting preset (data/shotPresetIds.ts) that fits each subgenre's lighting words; a subgenre not listed gets none. */
export const SUBGENRE_LIGHTING_PRESET: Record<string, string> = {
  contemporary: 'natural',
  billionaire: 'dramatic',
  enemies_to_lovers: 'dramatic',
  historical: 'candle',
  fantasy: 'fantasy',
  smalltown: 'golden',
};

export type MicrodramaShotInput = {
  shot: number;
  prompt: string;
  description: string;
  characterName: string;
  /** The name of the environment preset the person applied, or null when none was. */
  environmentName: string | null;
  /** A focal length written like "48mm". */
  focalLength: string;
  subgenreId: string;
};

export function buildMicrodramaShot(input: MicrodramaShotInput): ShotPrompt {
  const mm = Number.parseInt(input.focalLength, 10);
  // "Asha (baker, yellow apron)" and "Asha: baker" both name Asha; the rest is how they look.
  const first = input.characterName.split(/[(,:]/)[0].trim();
  const lighting = SUBGENRE_LIGHTING_PRESET[input.subgenreId];
  return {
    shot: input.shot,
    prompt: input.prompt,
    description: input.description,
    characters: first ? [first] : [],
    environment: input.environmentName,
    ...(Number.isFinite(mm) && mm > 0 ? { focalLengthMm: mm } : {}),
    ...(lighting ? { lightingPresetId: lighting } : {}),
  };
}
