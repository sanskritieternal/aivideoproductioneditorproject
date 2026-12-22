// Turns each shot's planned music, sound effects and transition (notes from the script's
// section 16) into things the Timeline can hold. Pure functions: the page does the generating
// and the placing.

/** The transition names the Timeline uses (the values of `TransitionType`). Kept as plain strings so this file needs no app imports. */
export const TRANSITION_NAMES = {
  CROSS_FADE: 'Cross Fade', FADE_TO_BLACK: 'Fade to Black', FADE_TO_WHITE: 'Fade to White', DIP_TO_WHITE: 'Dip to White', ZOOM_IN: 'Zoom In',
  SWIPE_LEFT: 'Swipe Left', GLITCH_CUT: 'Glitch Cut', WHIP_PAN: 'Whip Pan',
  WHIP_PAN_LEFT: 'Whip Pan Left', WHIP_PAN_RIGHT: 'Whip Pan Right', PUSH_UP: 'Push Up', PUSH_DOWN: 'Push Down', LIGHTNING_FLASH: 'Lightning Flash', FILM_BURN: 'Film Burn',
} as const;
export type TransitionName = typeof TRANSITION_NAMES[keyof typeof TRANSITION_NAMES];
const TransitionType = TRANSITION_NAMES;

export type CueShot = {
  shot: number;
  musicCue?: string;
  sfxCue?: string;
  plannedTransition?: string;
};

/** Where a shot sits on the timeline, in seconds. */
export type ShotSpan = { start: number; end: number };

const TRANSITION_WORDS: Array<[RegExp, TransitionName]> = [
  [/dip\s*to\s*white/i, TransitionType.DIP_TO_WHITE],
  [/fade\s*to\s*white/i, TransitionType.FADE_TO_WHITE],
  [/fade\s*to\s*black|dip\s*to\s*black|fade\s*out/i, TransitionType.FADE_TO_BLACK],
  [/cross\s*[-_ ]?\s*(?:fade|dissolve)|dissolve/i, TransitionType.CROSS_FADE],
  [/whip\s*[-_ ]?\s*(?:pan\s*[-_ ]?\s*)?left/i, TransitionType.WHIP_PAN_LEFT],
  [/whip\s*[-_ ]?\s*(?:pan\s*[-_ ]?\s*)?right/i, TransitionType.WHIP_PAN_RIGHT],
  [/push\s*[-_ ]?\s*up|slide\s*[-_ ]?\s*up/i, TransitionType.PUSH_UP],
  [/push\s*[-_ ]?\s*down|slide\s*[-_ ]?\s*down/i, TransitionType.PUSH_DOWN],
  [/zoom/i, TransitionType.ZOOM_IN],
  [/swipe|wipe/i, TransitionType.SWIPE_LEFT],
  [/glitch/i, TransitionType.GLITCH_CUT],
  [/whip/i, TransitionType.WHIP_PAN],
  [/lightning|flash/i, TransitionType.LIGHTNING_FLASH],
  [/film\s*burn|burn/i, TransitionType.FILM_BURN],
];

export type ParsedTransition = { type: TransitionName; duration: number };

/** "cross fade, 1 s" / "CROSS_FADE 0.5" / "dip to white 2s" → type and length. null for a hard cut or unknown words. */
export const parseTransition = (text: string | null | undefined): ParsedTransition | null => {
  const value = String(text || '').trim();
  if (!value || /^(none|cut|hard cut|no transition)$/i.test(value)) return null;
  const match = TRANSITION_WORDS.find(([pattern]) => pattern.test(value));
  if (!match) return null;
  const seconds = /(\d+(?:[.,]\d+)?)\s*(?:s|sec|secs|seconds?)?\b/i.exec(value.replace(/[a-z_]+/gi, (word) => (/^(s|sec|secs|seconds?)$/i.test(word) ? word : ' ')));
  const parsed = seconds ? Number(seconds[1].replace(',', '.')) : NaN;
  const duration = Number.isFinite(parsed) && parsed > 0 ? Math.min(5, parsed) : 1;
  return { type: match[1], duration };
};

export type SoundItem = {
  kind: 'music' | 'sfx';
  prompt: string;
  /** Seconds on the timeline where the sound should start. */
  start: number;
  /** Seconds the sound should cover. */
  duration: number;
  shots: number[];
};

const cleanCue = (cue: string | undefined) => String(cue || '').replace(/\s+/g, ' ').trim();
/** A cue like "Calm strings; 16 s" keeps its words and drops the planned length. */
const cueWords = (cue: string) => cue.replace(/\s*[;,]\s*\d+(?:[.,]\d+)?\s*(?:s|sec|seconds?)\s*$/i, '').replace(/[;,\s]+$/, '').trim();
const isEmptyCue = (cue: string) => !cue || /^(none|n\/a|-|no music|no sfx|silence)$/i.test(cue);

/** ElevenLabs sound effects go up to 30 s. */
export const MAX_SFX_SECONDS = 30;
const MIN_SECONDS = 2;

/**
 * Music runs under consecutive shots with the same cue, so one piece covers them
 * (it is repeated on the Timeline when the shots last longer than the piece). Each shot's sound effects are made for that shot.
 */
export const planSoundItems = (shots: CueShot[], spans: Map<number, ShotSpan>): { items: SoundItem[]; skipped: string[] } => {
  const items: SoundItem[] = [];
  const skipped: string[] = [];
  const ordered = [...shots].sort((a, b) => a.shot - b.shot);

  let group: { text: string; shots: number[] } | null = null;
  const flush = () => {
    if (!group) return;
    const covered = group.shots.map((number) => spans.get(number)).filter((span): span is ShotSpan => Boolean(span));
    if (covered.length) {
      const start = Math.min(...covered.map((span) => span.start));
      const end = Math.max(...covered.map((span) => span.end));
      if (end - start > 0.5) items.push({ kind: 'music', prompt: group.text, start, duration: Math.max(MIN_SECONDS, Math.round((end - start) * 10) / 10), shots: group.shots });
    } else skipped.push(`Music for shot${group.shots.length === 1 ? '' : 's'} ${group.shots.join(', ')} has no clip on the timeline.`);
    group = null;
  };

  for (const shot of ordered) {
    const text = cueWords(cleanCue(shot.musicCue));
    if (isEmptyCue(text)) { flush(); continue; }
    const key = text.toLowerCase();
    if (group && group.text.toLowerCase() === key && shot.shot === group.shots[group.shots.length - 1] + 1) group.shots.push(shot.shot);
    else { flush(); group = { text, shots: [shot.shot] }; }
  }
  flush();

  for (const shot of ordered) {
    const text = cueWords(cleanCue(shot.sfxCue));
    if (isEmptyCue(text)) continue;
    const span = spans.get(shot.shot);
    if (!span) { skipped.push(`Sound effects for shot ${shot.shot} have no clip on the timeline.`); continue; }
    items.push({ kind: 'sfx', prompt: text, start: span.start, duration: Math.max(MIN_SECONDS, Math.min(MAX_SFX_SECONDS, Math.round((span.end - span.start) * 10) / 10)), shots: [shot.shot] });
  }
  return { items, skipped };
};

export type TransitionAssignment = { shot: number; type: TransitionName; duration: number };

/** Planned transitions per shot; the last shot has nothing after it, so its transition is left out. */
export const planTransitions = (shots: CueShot[], lastShot?: number): { assignments: TransitionAssignment[]; unreadable: string[] } => {
  const assignments: TransitionAssignment[] = [];
  const unreadable: string[] = [];
  const last = lastShot ?? Math.max(...shots.map((shot) => shot.shot), 0);
  for (const shot of shots) {
    const text = cleanCue(shot.plannedTransition);
    if (!text) continue;
    const parsed = parseTransition(text);
    if (shot.shot >= last) continue;
    if (!parsed) { if (!/^(none|cut|hard cut|no transition)$/i.test(text)) unreadable.push(`Shot ${shot.shot}: "${text}"`); continue; }
    assignments.push({ shot: shot.shot, ...parsed });
  }
  return { assignments, unreadable };
};
