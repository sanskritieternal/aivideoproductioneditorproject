// How a line is said: a mood ("worried", "very angry", "whispering") or a speed becomes a change of the voice's controls.
//   - Edge, Azure and Windows have speed, pitch and volume (Windows no pitch); MiniMax and a custom server have speed only.
//   - ElevenLabs has no pitch or volume: a mood changes its speed and how steady (stability) and how exaggerated (style) the voice is.
//   - Gemini has none of these, but it takes a style instruction beside the text ("very sadly"): a mood becomes a short adverbial phrase there.
//   - ElevenLabs Eleven v3 (and later) takes no stability or style but is directed with bracketed audio tags ("[whispers] …", "[excited] …"), its own
//     documented way: a mood becomes one tag in front of the text. The other ElevenLabs models keep the speed, stability and style above.
//   Any other engine never gets a mood as words, so it is never read aloud.
// Written in a script as [mood: worried], [emotion: sad, tired], a bare [whispering], [speed: 1.2], or after a speaker's name,
// "Meera (worried): …". The numbers are a starting point written for this editor and not yet judged by ear.
// No imports: pure logic, shared by the script parser, the speaker and the pages.

export type Prosody = { rate: number; pitch: number; volume: number };

/** What a mood asks of ElevenLabs, as changes to the voice's own settings: speed in percent, stability and style in steps of 1 (0.1 = a tenth). */
export type Expression = { rate: number; stability: number; style: number };

/** `say`: the mood as Gemini is told to say a line, an adverbial phrase that "very" or "slightly" can go in front of ("very angrily"). */
/** `tag`: the mood as an Eleven v3 audio tag (without brackets); `degree`: whether "very" or "slightly" can go in front of it ("very sad", not "very whispers"). */
type MoodEntry = { label: string; say: string; tag: string; degree: boolean; rate: number; pitch: number; volume: number; stability: number; style: number; words: string[] };

/**
 * Speed in percent, pitch in Hz and volume in percent for Edge and the like, added to the voice's own settings; stability and style
 * for ElevenLabs (lower stability gives the voice a broader emotional range, a higher style exaggerates its manner).
 */
export const MOODS: Record<string, MoodEntry> = {
  whisper: { tag: 'whispers', degree: false, label: 'whispering', say: 'softly, in a whisper', rate: -10, pitch: -2, volume: -40, stability: 0.15, style: 0, words: ['whisper', 'whispers', 'whispering', 'whispered', 'hushed', 'quietly', 'softly'] },
  shout: { tag: 'shouts', degree: false, label: 'shouting', say: 'loudly, almost shouting', rate: 8, pitch: 6, volume: 40, stability: -0.2, style: 0.3, words: ['shout', 'shouts', 'shouting', 'shouted', 'yell', 'yells', 'yelling', 'yelled', 'loud', 'loudly'] },
  angry: { tag: 'angry', degree: true, label: 'angry', say: 'angrily', rate: 8, pitch: -2, volume: 20, stability: -0.2, style: 0.3, words: ['angry', 'anger', 'angrily', 'furious', 'rage', 'enraged', 'mad', 'irritated', 'annoyed'] },
  sad: { tag: 'sad', degree: true, label: 'sad', say: 'sadly', rate: -15, pitch: -6, volume: -10, stability: -0.1, style: 0.1, words: ['sad', 'sadly', 'sorrowful', 'crying', 'tearful', 'grieving', 'mournful', 'depressed', 'heartbroken', 'gloomy'] },
  happy: { tag: 'happy', degree: true, label: 'happy', say: 'cheerfully', rate: 8, pitch: 5, volume: 5, stability: -0.15, style: 0.2, words: ['happy', 'happily', 'cheerful', 'joyful', 'delighted', 'glad', 'pleased', 'smiling'] },
  excited: { tag: 'excited', degree: true, label: 'excited', say: 'excitedly', rate: 15, pitch: 8, volume: 15, stability: -0.25, style: 0.35, words: ['excited', 'thrilled', 'eager', 'enthusiastic', 'elated'] },
  afraid: { tag: 'scared', degree: true, label: 'afraid', say: 'fearfully, with a trembling voice', rate: 10, pitch: 8, volume: -10, stability: -0.2, style: 0.2, words: ['afraid', 'scared', 'frightened', 'terrified', 'fearful', 'nervous', 'trembling'] },
  worried: { tag: 'worried', degree: true, label: 'worried', say: 'anxiously', rate: 4, pitch: 3, volume: -8, stability: -0.1, style: 0.1, words: ['worried', 'anxious', 'concerned', 'uneasy', 'troubled'] },
  calm: { tag: 'calm', degree: true, label: 'calm', say: 'calmly', rate: -10, pitch: -2, volume: -10, stability: 0.15, style: 0, words: ['calm', 'calmly', 'relaxed', 'peaceful', 'soothing', 'steady'] },
  tender: { tag: 'gently', degree: true, label: 'tender', say: 'tenderly', rate: -10, pitch: 0, volume: -20, stability: 0.05, style: 0.1, words: ['tender', 'tenderly', 'gentle', 'gently', 'soft', 'loving', 'warm', 'affectionate'] },
  tired: { tag: 'tired', degree: true, label: 'tired', say: 'wearily', rate: -20, pitch: -6, volume: -15, stability: 0.1, style: 0, words: ['tired', 'exhausted', 'sleepy', 'weary', 'drained'] },
  serious: { tag: 'serious', degree: true, label: 'serious', say: 'seriously, in a firm tone', rate: -6, pitch: -4, volume: 5, stability: 0.15, style: 0, words: ['serious', 'stern', 'grave', 'solemn', 'firm', 'severe'] },
  urgent: { tag: 'urgently', degree: true, label: 'urgent', say: 'urgently', rate: 20, pitch: 3, volume: 15, stability: -0.1, style: 0.2, words: ['urgent', 'urgently', 'hurried', 'hurry', 'rushed', 'panicked', 'panicking'] },
  slow: { tag: 'slowly', degree: true, label: 'slowly', say: 'slowly', rate: -25, pitch: 0, volume: 0, stability: 0, style: 0, words: ['slow', 'slowly'] },
  fast: { tag: 'quickly', degree: true, label: 'quickly', say: 'quickly', rate: 25, pitch: 0, volume: 0, stability: 0, style: 0, words: ['fast', 'quickly', 'quick', 'rapid', 'rapidly'] },
};

const WORD_TO_MOOD = new Map<string, string>(Object.entries(MOODS).flatMap(([id, entry]) => entry.words.map((word) => [word, id] as const)));

/** "very" and the like make a mood stronger, "slightly" and the like weaker, for the next mood word. */
const MODIFIERS = new Map<string, number>([
  ['very', 1.5], ['really', 1.5], ['extremely', 1.5], ['deeply', 1.5], ['terribly', 1.5], ['so', 1.5], ['super', 1.5],
  ['slightly', 0.5], ['somewhat', 0.5], ['mildly', 0.5], ['bit', 0.5], ['little', 0.5], ['faintly', 0.5], ['a', 1], ['but', 1], ['and', 1], ['of', 1],
]);

export type MoodRead = {
  /** The moods found (ids of MOODS), in order, each once. */
  used: string[];
  /** Words that are not a mood the editor knows. */
  unknown: string[];
  /** The sum of what the moods ask for Edge and the like (before it is applied to a voice). */
  delta: Prosody;
  /** The sum of what the moods ask for ElevenLabs (stability and style; speed is in `delta.rate`). */
  expression: { stability: number; style: number };
  /** The moods as Gemini is told to say the line, one phrase each, with the strength words in front ("very sadly"). */
  says: string[];
  /** The moods as Eleven v3 audio tags without their brackets, with the strength words in front where they fit ("very sad"). */
  tags: string[];
};

const words = (text: string): string[] => String(text || '').toLowerCase().split(/[^\p{L}\p{N}'’-]+/u).filter(Boolean);
const round2 = (value: number) => Math.round(value * 100) / 100;

/** Reads "very angry, a bit tired" into moods and their sum; modifiers count for the next mood word only. */
export const readMood = (text: string): MoodRead => {
  const used: string[] = [];
  const unknown: string[] = [];
  const delta: Prosody = { rate: 0, pitch: 0, volume: 0 };
  const expression = { stability: 0, style: 0 };
  const says: string[] = [];
  const tags: string[] = [];
  let factor = 1;
  for (const word of words(text)) {
    const id = WORD_TO_MOOD.get(word);
    if (id) {
      // A mood named twice counts once.
      if (!used.includes(id)) {
        used.push(id);
        says.push(`${factor >= 1.5 ? 'very ' : factor <= 0.5 ? 'slightly ' : ''}${MOODS[id].say}`);
        tags.push(`${MOODS[id].degree ? (factor >= 1.5 ? 'very ' : factor <= 0.5 ? 'slightly ' : '') : ''}${MOODS[id].tag}`);
        delta.rate += MOODS[id].rate * factor;
        delta.pitch += MOODS[id].pitch * factor;
        delta.volume += MOODS[id].volume * factor;
        expression.stability += MOODS[id].stability * factor;
        expression.style += MOODS[id].style * factor;
      }
      factor = 1;
    } else if (MODIFIERS.has(word)) {
      if (MODIFIERS.get(word)! !== 1) factor = MODIFIERS.get(word)!;
    } else {
      unknown.push(word);
    }
  }
  return {
    used, unknown,
    delta: { rate: Math.round(delta.rate), pitch: Math.round(delta.pitch), volume: Math.round(delta.volume) },
    expression: { stability: round2(expression.stability), style: round2(expression.style) },
    says,
    tags,
  };
};

/** One mood of a line with its strength: -1 "slightly", 0 plain, 1 "very". */
export type MoodPart = { id: string; level: -1 | 0 | 1 };

/** The moods of "very angry, a bit tired" in order, each with its strength (the same reading as readMood, kept apart so it can be changed and written back). */
export const moodParts = (text: string): MoodPart[] => {
  const parts: MoodPart[] = [];
  let factor = 1;
  for (const word of words(text)) {
    const id = WORD_TO_MOOD.get(word);
    if (id) {
      if (!parts.some((part) => part.id === id)) parts.push({ id, level: factor >= 1.5 ? 1 : factor <= 0.5 ? -1 : 0 });
      factor = 1;
    } else if (MODIFIERS.has(word) && MODIFIERS.get(word)! !== 1) {
      factor = MODIFIERS.get(word)!;
    }
  }
  return parts;
};

/** Moods as words again ("very angry, slightly tired"): what moodParts reads back as the same moods. */
export const moodText = (parts: MoodPart[]): string => parts
  .filter((part) => MOODS[part.id])
  .map((part) => `${part.level > 0 ? 'very ' : part.level < 0 ? 'slightly ' : ''}${MOODS[part.id].label}`)
  .join(', ');

/** True when every word is a mood or a modifier and there is at least one mood: such a bare tag ([whispering], [very angry]) is a mood. */
export const isMoodPhrase = (text: string): boolean => {
  const read = readMood(text);
  return read.used.length > 0 && read.unknown.length === 0;
};

/** A sentence about the words of a mood the editor does not know, or null. */
export const moodProblem = (text: string): string | null => {
  const read = readMood(text);
  if (!read.unknown.length) return null;
  const known = Object.values(MOODS).map((entry) => entry.label).join(', ');
  return `"${read.unknown.join(' ')}" is not a mood the editor knows${read.used.length ? ' (the rest is used)' : ', so it changes nothing'}. Known: ${known}.`;
};

/** What a line asks for: moods as written, and a speed as a ratio (1.2 = a fifth faster). */
export type Delivery = { mood?: string; speed?: number };

export const mergeDelivery = (a: Delivery | undefined, b: Delivery | undefined): Delivery | undefined => {
  if (!a) return b;
  if (!b) return a;
  const mood = [a.mood, b.mood].filter(Boolean).join(', ');
  const speed = b.speed ?? a.speed;
  return { ...(mood ? { mood } : {}), ...(speed !== undefined ? { speed } : {}) };
};

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, Math.round(value)));

/** Which of speed, pitch and volume each engine takes (ElevenLabs is handled apart: speed, stability and style). */
export const PROSODY_ENGINES: Record<string, Array<keyof Prosody>> = {
  edge: ['rate', 'pitch', 'volume'],
  azure: ['rate', 'pitch', 'volume'],
  windows: ['rate', 'volume'],
  local: ['rate'],
  minimax: ['rate'],
  custom: ['rate'],
};

/** ElevenLabs' speed is kept to 0.7–1.2 (the reference gives no range, so a conservative one that is never refused). */
export const ELEVENLABS_RATE_RANGE = { low: -30, high: 20 } as const;

const speedPercent = (delivery: Delivery | undefined): number =>
  (delivery?.speed !== undefined && Number.isFinite(delivery.speed) && delivery.speed > 0 ? Math.round((delivery.speed - 1) * 100) : 0);

/** The change a delivery asks for: its moods added, and its speed as a change of rate (1.2 = +20). */
export const deliveryProsody = (delivery: Delivery | undefined): Prosody => {
  const delta = delivery?.mood ? readMood(delivery.mood).delta : { rate: 0, pitch: 0, volume: 0 };
  return { rate: delta.rate + speedPercent(delivery), pitch: delta.pitch, volume: delta.volume };
};

/** The change a delivery asks of an ElevenLabs voice: speed in percent (0.7–1.2 overall), stability and style within ±1. */
export const deliveryExpression = (delivery: Delivery | undefined): Expression => {
  const read = delivery?.mood ? readMood(delivery.mood) : null;
  const rate = (read?.delta.rate ?? 0) + speedPercent(delivery);
  const limit = (value: number) => Math.max(-1, Math.min(1, round2(value)));
  return {
    rate: clamp(rate, ELEVENLABS_RATE_RANGE.low, ELEVENLABS_RATE_RANGE.high),
    stability: limit(read?.expression.stability ?? 0),
    style: limit(read?.expression.style ?? 0),
  };
};

/**
 * How Gemini is told to say a line: its moods as phrases and a speed written out ("angrily and very quickly"), or '' for a line that asks
 * for nothing. A speed that is only a little off normal says nothing, because Gemini cannot be asked for a number.
 */
export const deliveryStyle = (delivery: Delivery | undefined): string => {
  if (!delivery) return '';
  const parts = delivery.mood ? readMood(delivery.mood).says.slice() : [];
  const speed = delivery.speed;
  if (speed !== undefined && Number.isFinite(speed) && speed > 0) {
    const phrase = speed >= 1.4 ? 'very quickly' : speed >= 1.15 ? 'quickly' : speed <= 0.7 ? 'very slowly' : speed <= 0.87 ? 'slowly' : '';
    // A mood that already says it is quick or slow is not told twice.
    if (phrase && !parts.some((part) => part.endsWith(phrase.replace('very ', '')))) parts.push(phrase);
  }
  return parts.join(' and ');
};

/**
 * How an Eleven v3 voice is directed: the moods and a speed as audio tags ("[very angry] [quickly]"), or '' for a line that asks for nothing.
 * The tags are plain words from the table, written for this editor; v3 reads any word in brackets in its own way.
 */
export const deliveryTags = (delivery: Delivery | undefined): string => {
  if (!delivery) return '';
  const parts = delivery.mood ? readMood(delivery.mood).tags.slice() : [];
  const speed = delivery.speed;
  if (speed !== undefined && Number.isFinite(speed) && speed > 0) {
    const phrase = speed >= 1.4 ? 'very quickly' : speed >= 1.15 ? 'quickly' : speed <= 0.7 ? 'very slowly' : speed <= 0.87 ? 'slowly' : '';
    if (phrase && !parts.some((part) => part.endsWith(phrase.replace('very ', '')))) parts.push(phrase);
  }
  return parts.map((part) => `[${part}]`).join(' ');
};

/** True for the ElevenLabs models that are directed with audio tags instead of stability and style: Eleven v3 and the later ones (eleven_v3, eleven_v4…). */
export const usesAudioTags = (modelId: string | undefined): boolean => /^eleven_v([3-9]|[1-9]\d)(_|$)/i.test(String(modelId || '').trim());

/** What an audio-tag model is sent: the tags in front of the line, or the line itself when there are none. */
export const audioTagsText = (text: string, tags: string | undefined): string => (tags && tags.trim() ? `${tags.trim()} ${text}` : text);

/**
 * True when this voice acts on a sound cue written inside a line ("Well [sighs] fine.", "[laughs] No!"): Eleven v3 and the later ElevenLabs
 * models, which take bracketed audio tags in the text itself. Every other voice would read the word aloud or ignore it, so it is left out.
 */
export const acceptsCues = (settings: { engine?: string; model?: string } | undefined): boolean => settings?.engine === 'elevenlabs' && usesAudioTags(settings.model);

/** One sentence about the sound cues of a line: what the voice it was made with did with them ('' when there are none). */
export const describeCues = (cues: string[] | undefined, engine: string, modelId?: string): string => {
  const names = [...new Set((cues || []).map((cue) => String(cue).trim()).filter(Boolean))].map((cue) => `[${cue}]`).join(' ');
  if (!names) return '';
  return acceptsCues({ engine, model: modelId })
    ? `Sound cues ${names}: sent to Eleven v3 where they stand (it acts on them as it sees fit)`
    : `Sound cues ${names}: left out, this voice does not act on them (Eleven v3 does)`;
};

/**
 * The voice settings with a line's delivery added. Edge, Azure and Windows get speed, pitch and volume (-50 to +100 %, -50 to +50 Hz,
 * -50 to +50 %), MiniMax and a custom server speed. An ElevenLabs voice gets `expression`: changes to its own speed, stability and
 * style, applied to the voice's stored settings when the line is spoken. A Gemini voice gets `style`: the line told how to be said (see
 * deliveryStyle). A line without delivery gets the settings back unchanged.
 */
export const withDelivery = <T extends { engine: string; rate: number; pitch: number; volume: number }>(settings: T, delivery: Delivery | undefined): T => {
  if (!delivery || (!delivery.mood && delivery.speed === undefined)) return settings;
  if (settings.engine === 'gemini') {
    const style = deliveryStyle(delivery);
    return style ? { ...settings, style } : settings;
  }
  // Eleven v3 takes no stability or style: it is directed with audio tags, kept in `style` like Gemini's instruction.
  if (settings.engine === 'elevenlabs' && usesAudioTags((settings as { model?: string }).model)) {
    const tags = deliveryTags(delivery);
    return tags ? { ...settings, style: tags } : settings;
  }
  if (settings.engine === 'elevenlabs') {
    const expression = deliveryExpression(delivery);
    return expression.rate || expression.stability || expression.style ? { ...settings, expression } : settings;
  }
  const dimensions = PROSODY_ENGINES[settings.engine];
  if (!dimensions) return settings;
  const delta = deliveryProsody(delivery);
  const next = { ...settings };
  if (dimensions.includes('rate')) next.rate = clamp(settings.rate + delta.rate, -50, 100);
  if (dimensions.includes('pitch')) next.pitch = clamp(settings.pitch + delta.pitch, -50, 50);
  if (dimensions.includes('volume')) next.volume = clamp(settings.volume + delta.volume, -50, 50);
  return next.rate === settings.rate && next.pitch === settings.pitch && next.volume === settings.volume ? settings : next;
};

/** "speed -10%, pitch -3 Hz, volume -40%" for what a delivery changes, or '' when it changes nothing. */
export const describeProsody = (prosody: Prosody): string => [
  prosody.rate ? `speed ${prosody.rate > 0 ? '+' : ''}${prosody.rate}%` : '',
  prosody.pitch ? `pitch ${prosody.pitch > 0 ? '+' : ''}${prosody.pitch} Hz` : '',
  prosody.volume ? `volume ${prosody.volume > 0 ? '+' : ''}${prosody.volume}%` : '',
].filter(Boolean).join(', ');

const signed = (value: number) => `${value > 0 ? '+' : ''}${value}`;

/** "speed -10%, stability -0.2, style +0.3" for what a delivery changes in an ElevenLabs voice. */
export const describeExpression = (expression: Expression): string => [
  expression.rate ? `speed ${signed(expression.rate)}%` : '',
  expression.stability ? `stability ${signed(expression.stability)}` : '',
  expression.style ? `style ${signed(expression.style)}` : '',
].filter(Boolean).join(', ');

/** A line's delivery for people: "worried: speed +4%, pitch +3 Hz, volume -8%", and a note when the engine ignores it. */
export const describeDelivery = (delivery: Delivery | undefined, engine: string, modelId?: string): string => {
  if (!delivery || (!delivery.mood && delivery.speed === undefined)) return '';
  const name = [delivery.mood, delivery.speed !== undefined ? `speed ${delivery.speed}×` : ''].filter(Boolean).join(', ');
  if (engine === 'elevenlabs' && usesAudioTags(modelId)) {
    const tags = deliveryTags(delivery);
    return tags ? `${name}: Eleven v3 is sent the audio tags ${tags} in front of the line (it follows them as it sees fit)` : `${name}: no change for this voice`;
  }
  if (engine === 'elevenlabs') return `${name}: ${describeExpression(deliveryExpression(delivery)) || 'no change for this voice'}`;
  if (engine === 'gemini') {
    const style = deliveryStyle(delivery);
    return style ? `${name}: Gemini is told to say it ${style} (an instruction in front of the line, which it follows as it sees fit)` : `${name}: no change for this voice`;
  }
  const dimensions = PROSODY_ENGINES[engine];
  if (!dimensions) return `${name}: this voice has no speed, pitch or volume to change, so the line is said as usual`;
  const delta = deliveryProsody(delivery);
  const used: Prosody = { rate: dimensions.includes('rate') ? delta.rate : 0, pitch: dimensions.includes('pitch') ? delta.pitch : 0, volume: dimensions.includes('volume') ? delta.volume : 0 };
  return `${name}: ${describeProsody(used) || 'no change for this voice'}`;
};
