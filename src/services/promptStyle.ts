/**
 * Model-specific prompt shaping.
 *
 * Every image and video model reads prompts differently: Midjourney wants a parameter
 * strip (--ar, --stylize, --no …) after terse scene phrases; Gemini/Nano Banana and
 * Nano Banana 3 (id `imagen`) want narrative prose with no parameters at all (aspect ratio is an API field);
 * Flux ignores negatives; Seedream reads each clause as a directive; Ideogram wants the
 * in-image text first and quoted; Veo wants cinematography first and `Name says: "…"`;
 * Kling wants short action plus clearly separated camera sentences; Seedance wants
 * numbered shots without hard timings; LTX wants 4–8 sentences with [performance cues];
 * Hailuo wants [Push in]-style camera brackets.
 *
 * The editor assembles prompts generically (subject, camera, lighting, aspect hints,
 * continuity notes…). `adaptPromptForModel` takes that generic text, classifies each
 * sentence, drops what the target model must not see (aspect text when the API sets the
 * ratio, negatives for models that ignore them) and re-orders / re-formats the rest the
 * way the model's own guide recommends. `promptStyleGuide` gives the same rules to the
 * LLM prompt writers so they draft in the right voice from the start.
 */

import { cleanNeverTerm, isPictureTerm, isStyleAnchorSentence, isStyleLockSentence, STYLE_ANCHOR_INSTRUCTION, STYLE_LOCK_NEGATIVES, stripPhotoWording, styleLockLead, styleLockTrail, styleLockWriterNote, type StyleLock } from './styleLock.ts';

export type PromptKind = 'image' | 'video';

export type PromptFamily =
  | 'midjourney'
  | 'gemini-image'
  | 'imagen'
  | 'flux'
  | 'seedream'
  | 'gpt-image'
  | 'ideogram'
  | 'krea'
  | 'wan-image'
  | 'generic-image'
  | 'veo'
  | 'kling'
  | 'seedance'
  | 'wan-video'
  | 'ltx'
  | 'hailuo'
  | 'generic-video';

export type PromptSlot =
  | 'text'        // in-image typography ("the sign reads 'OPEN'")
  | 'subject'     // who/what + action (default)
  | 'camera'      // shot size, movement, lens
  | 'lighting'
  | 'style'
  | 'aspect'      // aspect-ratio / framing hints
  | 'audio'       // dialogue, sound, music
  | 'reference'   // "use the input image as…"
  | 'continuity'  // "must keep consistent…", "continuity anchors…"
  | 'negative';   // "no …", "avoid …"

export type AdaptContext = {
  kind: PromptKind;
  aspectRatio?: string;
  hasReferences?: boolean;
  durationSeconds?: number;
  /** Extra negatives collected by the caller (e.g. a dedicated negative-prompt field). */
  negatives?: string[];
  /** Set when the project's look is a painted/illustrated medium: photography wording is kept out of image prompts. */
  styleLock?: StyleLock | null;
  /** True when the project's style frame is among the images sent with the prompt. */
  styleAnchor?: boolean;
  /** The prompt is already in its final order and is sent as written (Midjourney still gets its parameters). */
  asWritten?: boolean;
  /** Video with a style lock: the shot's character and place looks (see services/filmingLooks), put right after the medium. */
  looks?: string;
};

const CINEMASCOPE = /2\.39|2\.35|235:100|239:100|21:9|cinemascope|anamorphic/i;

export const resolvePromptFamily = (modelId: string | null | undefined, kind: PromptKind): PromptFamily => {
  const id = String(modelId || '').toLowerCase();
  if (kind === 'video') {
    if (id.startsWith('veo')) return 'veo';
    if (id.includes('kling')) return 'kling';
    if (id.includes('seedance')) return 'seedance';
    if (id.includes('wan')) return 'wan-video';
    if (id.includes('ltx')) return 'ltx';
    if (id.includes('hailuo') || id.includes('minimax')) return 'hailuo';
    return 'generic-video';
  }
  if (id === 'midjourney') return 'midjourney';
  if (id === 'nano-banana-2-fal' || id.startsWith('gemini') || id.includes('nano-banana')) return 'gemini-image';
  if (id === 'imagen') return 'imagen';
  if (id.startsWith('flux') || id.startsWith('machgen-flux')) return 'flux';
  if (id.includes('seedream')) return 'seedream';
  if (id.includes('gpt-image')) return 'gpt-image';
  if (id.includes('ideogram')) return 'ideogram';
  if (id.includes('krea')) return 'krea';
  if (id.includes('wan')) return 'wan-image';
  return 'generic-image';
};

// ---------------------------------------------------------------------------
// Sentence classification

const RX = {
  text: /(\btext\b|\bsign\b|\bcaption\b|\bheadline\b|\blogo\b|\btitle card\b|\btypography\b|\bletters?\b|\breads\s*["“']|\bsays\s*["“'](?!.*\bsays:)|"[^"]{1,60}"\s*(?:in|as)\s+\w+\s+(?:font|type|letters))/i,
  audio: /\b(audio|sound|sfx|dialogue|dialog|voice-?over|voice|music|score|ambien[ct]e?|whisper|shout|says:|speaks|line of dialogue|no subtitles)\b/i,
  aspect: /\b(aspect ratio|aspect-ratio|widescreen|vertical (?:cinema|frame|format)|portrait (?:format|orientation)|landscape (?:format|orientation)|9:16|16:9|4:3|3:4|1:1|2\.39:1|2\.35:1|21:9|cinemascope|letterbox|render container|safe zone|headroom|x-axis)\b/i,
  negative: /^\s*(no|without|avoid|never|do not|don't|exclude|free of)\b|\bwithout any\b|\bno (?:text|watermark|logo|people|blur)\b/i,
  reference: /\b(use (?:the )?(?:first |remaining |provided |input |reference |attached )?(?:image|images|photo|frame|map|sketch)s?\b|input images?\b|reference images?\b|as (?:a )?(?:strict )?(?:composition|style|character|identity|pose) reference|openpose|pose map|end frame reference|start frame)/i,
  continuity: /\b(continuity|must keep consistent|keep consistent|consistent with|same (?:face|outfit|wardrobe|character)|preserve (?:character|identity|wardrobe)|anchors?:|matching the previous|previous shot)\b/i,
  camera: /\b(camera|shot|close-?up|wide|medium|establishing|over-the-shoulder|ots|pov|dolly|push[- ]in|pull[- ]out|pan(?:s|ning)?|tilt|track(?:ing|s)?|crane|handheld|steadicam|gimbal|zoom|orbit|rack focus|depth of field|bokeh|\d{2,3}\s?mm|f\/\d|lens|anamorphic|low angle|high angle|dutch|bird'?s[- ]eye|top[- ]down|eye level|framing|frame|composition|rule of thirds|centered)\b/i,
  lighting: /\b(light(?:ing|s|ed)?|lit\b|golden hour|blue hour|magic hour|backlit|rim light|key light|fill light|practical|neon|shadows?|glow(?:ing)?|sunlight|moonlight|overcast|harsh|soft light|chiaroscuro|volumetric|haze|god rays|high[- ]key|low[- ]key|silhouette)\b/i,
  style: /\b(style|cinematic|film(?:ic| stock| grain)?|grain|photoreal(?:istic)?|realistic|illustration|anime|watercolor|oil painting|render(?:ed)?|3d|octane|unreal|kodak|fuji|portra|35mm film|analog|documentary|editorial|noir|look|aesthetic|palette|color grade|graded|mood|atmosphere|vibe|tone)\b/i,
};

/**
 * Whether a piece is only a list of things to keep out ("no text, no watermark"). A sentence that tells the story
 * ("No one notices the boy as he slips away.") is not: it would be cut out and sent as something to avoid (audit F-0447).
 */
const isNegativeList = (chunk: string): boolean => {
  const text = chunk.trim();
  const lead = /^(?:please\s+)?(?:and\s+|or\s+)?(?:no(?! one\b)|without|avoid|never|do not|don't|exclude|free of)\b/i;
  if (/["“]/.test(text) || !lead.test(text)) return false;
  if (/\b(?:he|she|they|his|her|their|him|them|is|are|was|were|has|have|had)\b/i.test(text)) return false;
  // "no shadows, no violence, no text except the title card" is a list however long its parts are.
  const clauses = stripTerminal(text).split(/\s*[,;]\s*/).filter(Boolean);
  if (clauses.length > 1 && clauses.every((clause) => lead.test(clause))) return true;
  return negativeTerms([text]).every((term) => term.split(/\s+/).length <= 5);
};

const FRAMING_WORDS = /^(?:aspect|ratio|widescreen|vertical|portrait|landscape|format|orientation|cinema|cinemascope|letterbox|render|container|safe|zone|headroom|x-axis|mobile|screen|frame|framed|framing|compose|composed|composition|keep|leave|use|with|for|a|an|the|in|of|and|or|to|on|at|is|it|as|ample|enough|clear|good|proper|space|area|edges|top|bottom|centre|center|centred|centered|subject|subjects|captions|text|ui|\d[\d.:]*)$/i;
/** Only about the shape of the frame, so it can be left out when the app sets the shape itself (audit F-0449). */
const isFramingOnly = (clause: string): boolean => stripTerminal(clause).split(/[^\p{L}\p{N}.:-]+/u).filter((word) => word && !FRAMING_WORDS.test(stripTerminal(word))).length <= 2;

// A story sentence with a camera term embedded after a comma ("He waits, close-up of his hands.") must stay in story order
// rather than being moved behind later subject sentences (APP-1221).
const CAMERA_LEAD_RX = /^\s*(?:(?:a|an|the|slow|fast|tight|wide|gentle|subtle|steady|static|locked|smooth|low|high|extreme|medium|cinematic|intimate|sweeping|handheld|aerial|macro|establishing)\s+)*(?:camera|shot|close-?up|wide|medium|establishing|over-the-shoulder|ots|pov|dolly|push[- ]in|pull[- ]out|pan(?:s|ning)?|tilt|track(?:ing|s)?|crane|handheld|steadicam|gimbal|zoom|orbit|rack focus|depth of field|bokeh|\d{2,3}\s?mm|f\/\d|lens|anamorphic|dutch|bird'?s[- ]eye|top[- ]down|eye level|framing|frame|composition|rule of thirds|centered)\b/i;
const EMBEDDED_CAMERA_RX = /,\s*[^,]*\b(?:close-?up|wide|medium|over-the-shoulder|ots|pov|dolly|push[- ]in|pull[- ]out|pan(?:s|ning)?|tilt|track(?:ing|s)?|crane|zoom|rack focus)\b/i;
const isCameraDirective = (text: string, words: number): boolean =>
  RX.camera.test(text) && words <= 28 && (CAMERA_LEAD_RX.test(text) || !EMBEDDED_CAMERA_RX.test(text));

export const classifyChunk = (chunk: string): PromptSlot => {
  const text = chunk.trim();
  if (!text) return 'subject';
  if (isNegativeList(text)) return 'negative';
  if (RX.reference.test(text)) return 'reference';
  if (RX.continuity.test(text)) return 'continuity';
  if (/\bsays:\s*["“]/.test(text)) return 'audio';
  if (RX.text.test(text) && /["“']/.test(text)) return 'text';
  if (RX.audio.test(text)) return 'audio';
  if (RX.aspect.test(text) && stripTerminal(text).split(/\s*[,;]\s*/).filter((clause) => RX.aspect.test(clause)).some(isFramingOnly)) return 'aspect';
  // Camera beats lighting beats style when a sentence mixes them; subject sentences rarely contain these terms alone.
  const words = text.split(/\s+/).length;
  if (isCameraDirective(text, words)) return 'camera';
  if (RX.lighting.test(text) && words <= 22) return 'lighting';
  if (RX.style.test(text) && words <= 22) return 'style';
  return 'subject';
};

/** Split on newlines and sentence boundaries, keeping quoted dialogue intact. */
export const splitPrompt = (prompt: string): string[] => {
  const out: string[] = [];
  for (const line of String(prompt || '').split(/\n+/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    // Protect decimals (2.39) and quoted spans from the sentence splitter.
    const DOT = '\u00B7DOT\u00B7';
    const protectedLine = trimmed
      .replace(/(\d)\.(\d)/g, (_m, l, r) => `${l}${DOT}${r}`)
      .replace(/"[^"]*"|“[^”]*”/g, (m) => m.split('.').join(DOT));
    // A sentence may also end with a quote whose final period was protected (…Now." Then…).
    for (const piece of protectedLine.split(new RegExp(`(?<=[.!?]["”]?|${DOT}["”])\\s+(?=\\S)`))) {
      const restored = piece.split(DOT).join('.').trim();
      if (restored) out.push(restored);
    }
  }
  return out;
};

type Bucketed = Record<PromptSlot, string[]>;

const BANNER_NEGATIVES = ['any other text', 'extra words', 'chapter numbers', 'subtitles', 'location or studio names'];

/** The exact words of a banner / title card: `the words "Living in Rhythm"`, `title reads "OPEN"`. */
const findBannerWords = (prompt: string): string | null => {
  // "Ravi says: …" is speech, not lettering to paint (audit F-0448); a sign or a card that says something is.
  const m = prompt.match(/\b(?:words?|reads?|(?:sign|board|banner|poster|card|screen|label)\s+says?|title|caption|banner|headline|lettering|text)\b[^"“\n]{0,40}["“]([^"”\n]{1,60})["”]/i);
  return m ? m[1].trim() : null;
};

const NEGATIVE_LEAD =/^\s*(no|without|avoid|never|do not|don't|exclude|free of)\b/i;

/**
 * A comma list with no full stop ("herb garden at dawn, soft mist, calm realism, no people, no text") is
 * one sentence to the splitter. Its "no …" clauses are the negatives; the rest is the description and must
 * not be sent to the model as something to avoid.
 */
const splitMixedNegative = (chunk: string): { negative: string; rest: string } | null => {
  if (NEGATIVE_LEAD.test(chunk) || /["“]/.test(chunk)) return null;
  const clauses = stripTerminal(chunk).split(/\s*[,;]\s*/).filter(Boolean);
  const negative = clauses.filter(isNegativeList);
  const rest = clauses.filter((clause) => !negative.includes(clause));
  if (!negative.length || !rest.length) return null;
  return { negative: negative.join(', '), rest: rest.join(', ') };
};

const bucket = (prompt: string): Bucketed => {
  const buckets: Bucketed = { text: [], subject: [], camera: [], lighting: [], style: [], aspect: [], audio: [], reference: [], continuity: [], negative: [] };
  for (const original of splitPrompt(prompt)) {
    const mixed = splitMixedNegative(original);
    if (mixed) buckets.negative.push(mixed.negative);
    const chunk = mixed ? mixed.rest : original;
    const slot = classifyChunk(chunk);
    if (slot !== 'aspect') {
      buckets[slot].push(chunk);
      continue;
    }
    // "Portrait of a woman …, grey uniform, vertical 9:16 framing" is a subject sentence with an aspect clause:
    // only the aspect clauses go to the aspect bucket; the rest is classified on its own instead of being dropped.
    const clauses = stripTerminal(chunk).split(/\s*[,;]\s*/).filter(Boolean);
    const aspectClauses = clauses.filter((clause) => RX.aspect.test(clause) && isFramingOnly(clause));
    const rest = clauses.filter((clause) => !aspectClauses.includes(clause)).join(', ');
    buckets.aspect.push(aspectClauses.join(', ') || chunk);
    if (rest.split(/\s+/).length >= 3) buckets[classifyChunk(rest)].push(rest);
  }
  return buckets;
};

const stripTerminal = (s: string) => s.replace(/[.\s]+$/, '');
const sentence = (s: string) => {
  const t = stripTerminal(s.trim());
  if (!t) return '';
  return /[.!?"”\]]$/.test(t) ? t : `${t}.`;
};
const joinSentences = (parts: string[]) => parts.map(sentence).filter(Boolean).join(' ');

/** "no text, no watermark" / "Avoid crowds" → ["text", "watermark", "crowds"] */
const negativeTerms = (chunks: string[]): string[] => {
  const terms: string[] = [];
  for (const chunk of chunks) {
    const cleaned = stripTerminal(chunk)
      // "Avoid: text" is what an earlier adapt pass wrote; re-reading it must not yield "Avoid: Avoid: text".
      .replace(/^\s*(?:please\s+)?(?:do not|don't|never|avoid|exclude|without(?: any)?|free of|no)(?:\s*:\s*|\s+)(?:(?:show(?:n|ing)?|include|depict)\b\s*:?\s*)?/i, '')
      .replace(/\b(?:no|without|avoid)\s+/gi, '');
    for (const term of cleaned.split(/\s*(?:,|;|\band\b|\bor\b)\s*/i)) {
      const t = term.trim().replace(/^(?:any|the|a|an)\s+/i, '');
      if (t && t.length < 60) terms.push(t);
    }
  }
  return Array.from(new Set(terms));
};

// ---------------------------------------------------------------------------
// Recipes

type Recipe = {
  order: PromptSlot[];
  /** How the pieces are glued: prose sentences, comma phrases, or one line each. */
  join: 'sentences' | 'phrases' | 'lines';
  /** Aspect text is dropped when the API sets the ratio; cinemascope framing hints stay because the app crops afterwards. */
  keepAspectText: 'never' | 'cinemascope' | 'always';
  negatives: 'param' | 'avoid-sentence' | 'drop';
  leadIn?: (b: Bucketed, ctx: AdaptContext) => string | null;
  finish?: (body: string, b: Bucketed, ctx: AdaptContext) => string;
};

const IMAGE_DEFAULT_ORDER: PromptSlot[] = ['subject', 'camera', 'lighting', 'style', 'text', 'reference', 'continuity', 'aspect'];

const RECIPES: Record<PromptFamily, Recipe> = {
  // Terse scene phrases, then the parameter strip. --ar / --v / --style come from the agent; we add --no.
  midjourney: {
    order: ['subject', 'lighting', 'camera', 'style', 'text', 'continuity'],
    join: 'phrases',
    keepAspectText: 'never',
    negatives: 'param',
  },
  // Gemini reads prose; keywords and parameters hurt. Aspect ratio is an API field.
  'gemini-image': { order: ['subject', 'lighting', 'camera', 'style', 'text', 'reference', 'continuity', 'aspect'], join: 'sentences', keepAspectText: 'cinemascope', negatives: 'avoid-sentence' },
  imagen: {
    order: IMAGE_DEFAULT_ORDER,
    join: 'sentences',
    keepAspectText: 'cinemascope',
    negatives: 'drop',
    leadIn: (b, ctx) => {
      if (ctx.styleLock) return null;
      const first = b.subject[0] || '';
      const photoreal = b.style.some((s) => /photo|realistic|cinematic|film/i.test(s)) || b.style.length === 0;
      return photoreal && !/^(a|an|the)\s+(photo|photograph|cinematic|film still|portrait)/i.test(first) ? 'A photo of' : null;
    },
  },
  // Subject + action + style + context, plain prose, no negatives at all.
  flux: { order: ['subject', 'style', 'lighting', 'camera', 'text', 'reference', 'continuity', 'aspect'], join: 'sentences', keepAspectText: 'cinemascope', negatives: 'drop' },
  // Each clause is a directive: format, subject, composition, lighting, in-image text, style.
  seedream: { order: ['camera', 'subject', 'lighting', 'text', 'style', 'reference', 'continuity', 'aspect'], join: 'lines', keepAspectText: 'cinemascope', negatives: 'avoid-sentence' },
  // Brief the photographer: scene → subject → key details → constraints.
  'gpt-image': { order: ['subject', 'camera', 'lighting', 'style', 'text', 'reference', 'continuity', 'aspect'], join: 'sentences', keepAspectText: 'cinemascope', negatives: 'avoid-sentence' },
  // Quoted text first, then style.
  ideogram: { order: ['text', 'subject', 'style', 'lighting', 'camera', 'reference', 'continuity', 'aspect'], join: 'sentences', keepAspectText: 'cinemascope', negatives: 'avoid-sentence' },
  krea: { order: ['subject', 'camera', 'lighting', 'style', 'text', 'reference', 'continuity', 'aspect'], join: 'sentences', keepAspectText: 'cinemascope', negatives: 'drop' },
  'wan-image': { order: IMAGE_DEFAULT_ORDER, join: 'sentences', keepAspectText: 'cinemascope', negatives: 'avoid-sentence' },
  'generic-image': { order: IMAGE_DEFAULT_ORDER, join: 'sentences', keepAspectText: 'cinemascope', negatives: 'avoid-sentence' },

  // Cinematography → subject/action → environment → lighting/style → audio. 3–6 sentences. Dialogue as `Name says: "…"`.
  veo: {
    order: ['camera', 'subject', 'lighting', 'style', 'reference', 'continuity', 'audio', 'aspect'],
    join: 'sentences',
    keepAspectText: 'cinemascope',
    negatives: 'avoid-sentence',
    finish: (body, b) => (b.audio.length === 0 ? `${body} Audio: natural ambient sound matching the scene, no music unless stated, no subtitles.` : body),
  },
  // Short. Action first, camera in its own clear sentences, negatives are a separate API field.
  kling: { order: ['subject', 'camera', 'lighting', 'style', 'reference', 'continuity', 'audio', 'aspect'], join: 'sentences', keepAspectText: 'cinemascope', negatives: 'drop' },
  // Numbered shots, no hard timings; camera move → subject action → position → sound.
  seedance: {
    order: ['camera', 'subject', 'lighting', 'style', 'reference', 'continuity', 'aspect'],
    join: 'sentences',
    keepAspectText: 'cinemascope',
    negatives: 'avoid-sentence',
    finish: (body, b, ctx) => {
      if (/\bshot\s*1\b/i.test(body)) return body;
      const sound = b.audio.length ? ` Sound: ${joinSentences(b.audio)}` : '';
      const seconds = ctx.durationSeconds ? `, ${ctx.durationSeconds}s` : '';
      return `1 shot${seconds}. Shot 1: ${body}${sound}`;
    },
  },
  // Subject + action + environment + camera + motion quality + style; multi-shot = summary then numbered shots.
  'wan-video': { order: ['subject', 'camera', 'style', 'lighting', 'reference', 'continuity', 'audio', 'aspect'], join: 'sentences', keepAspectText: 'cinemascope', negatives: 'avoid-sentence' },
  // Subject → action → camera → lighting → lens → constraints → negatives; long and explicit is good.
  ltx: { order: ['subject', 'camera', 'lighting', 'style', 'reference', 'continuity', 'audio', 'aspect'], join: 'sentences', keepAspectText: 'cinemascope', negatives: 'avoid-sentence' },
  // [Camera command] + subject + motion + environment + style + lighting + mood.
  hailuo: {
    order: ['subject', 'lighting', 'style', 'reference', 'continuity', 'audio', 'aspect'],
    join: 'sentences',
    keepAspectText: 'cinemascope',
    negatives: 'avoid-sentence',
    leadIn: (b) => {
      const moves: string[] = [];
      const text = b.camera.join(' ').toLowerCase();
      const map: Array<[RegExp, string]> = [
        [/push(?:es|ing)?[- ]?in|dolly in|move(?:s)? (?:in|closer|toward)/, 'Push in'], [/pull(?:s|ing)?[- ]?out|dolly out|move(?:s)? (?:back|away)/, 'Pull out'],
        [/pan(?:s|ning)? left/, 'Pan left'], [/pan(?:s|ning)? right/, 'Pan right'], [/truck left/, 'Truck left'], [/truck right/, 'Truck right'],
        [/tilt(?:s|ing)? up/, 'Tilt up'], [/tilt(?:s|ing)? down/, 'Tilt down'], [/pedestal up|crane up|rise/, 'Pedestal up'], [/pedestal down|crane down|descend/, 'Pedestal down'],
        [/zoom(?:s|ing)? in/, 'Zoom in'], [/zoom(?:s|ing)? out/, 'Zoom out'], [/track(?:ing|s)?|follow(?:s|ing)?/, 'Tracking shot'], [/handheld|shak/, 'Shake'], [/static|locked[- ]off|fixed/, 'Static shot'],
      ];
      for (const [rx, cmd] of map) if (rx.test(text) && !moves.includes(cmd)) moves.push(cmd);
      return moves.length ? `[${moves.slice(0, 3).join(', ')}]` : null;
    },
    finish: (body, b) => (b.camera.length ? `${body} ${joinSentences(b.camera.map((c) => c.replace(/^camera\b/i, 'The camera')))}` : body),
  },
  'generic-video': { order: ['subject', 'camera', 'lighting', 'style', 'reference', 'continuity', 'audio', 'aspect'], join: 'sentences', keepAspectText: 'cinemascope', negatives: 'avoid-sentence' },
};

// ---------------------------------------------------------------------------
// Public API

export const adaptPromptForModel = (modelId: string | null | undefined, prompt: string, ctx: AdaptContext): string => {
  let raw = String(prompt || '').trim();
  if (!raw) return raw;
  // A prompt written in its final order (the picture of one object: object, look, background, framing) is sent as written;
  // reshaping moved the object to the end, behind the look and the rules. Midjourney still needs its parameters.
  if (ctx.asWritten && resolvePromptFamily(modelId, ctx.kind) !== 'midjourney') return raw;
  const family = resolvePromptFamily(modelId, ctx.kind);
  const recipe = RECIPES[family];
  const lock = ctx.kind === 'image' ? ctx.styleLock || null : null;
  if (ctx.kind === 'image') {
    // A rendered shot's prompt is saved and adapted again on the next render: take out the
    // sentences an earlier pass added (they may also name a style the project no longer has).
    const chunks = splitPrompt(raw);
    const own = chunks.filter((chunk) => !isStyleLockSentence(chunk) && !isStyleAnchorSentence(chunk));
    const kept = lock ? own.map(stripPhotoWording).filter(Boolean) : own;
    if (lock || own.length !== chunks.length) raw = kept.join('\n');
    if (!raw) return raw;
  }
  const b = bucket(raw);
  if (ctx.kind === 'image' && ctx.styleAnchor) b.reference.push(STYLE_ANCHOR_INSTRUCTION);
  // A banner or title card names its exact words. Without this the model adds its own
  // ("CHAPTER ONE", the location name from a reference) because a banner looks unfinished without them.
  const bannerWords = ctx.kind === 'image' ? findBannerWords(raw) : null;
  if (bannerWords && !/\bthe only text shown is\b/i.test(raw)) b.text.push(`The only text shown is exactly "${bannerWords}"`);

  // Aspect text: only when the app crops afterwards (cinemascope) or the recipe always wants it.
  const wantsAspect = recipe.keepAspectText === 'always' || (recipe.keepAspectText === 'cinemascope' && CINEMASCOPE.test(String(ctx.aspectRatio || '')));
  if (!wantsAspect) b.aspect = [];

  const seenNegatives = new Set<string>();
  // A rule about the film ("shot shows danger to the birds", "beeping between words") is not a thing to keep out of a picture;
  // sent as "Avoid: ..." it makes the model draw it. The title-card exception of a no-text rule is dropped too.
  const pictureTerms = (terms: string[]): string[] => terms.map((term) => cleanNeverTerm(term)).filter((term) => term && isPictureTerm(term));
  const negatives = [...pictureTerms(negativeTerms(b.negative)), ...(bannerWords ? BANNER_NEGATIVES : []), ...pictureTerms((ctx.negatives || []).flatMap((n) => n.split(/\s*[,;\n]\s*/)).map((n) => n.trim()).filter(Boolean))]
    .filter((term) => (seenNegatives.has(term.toLowerCase()) ? false : (seenNegatives.add(term.toLowerCase()), true)));
  b.negative = [];

  // Hailuo folds camera into the bracket lead-in + a trailing sentence, so it is not part of the ordered body.
  const orderedSlots = recipe.order.filter((slot) => !(family === 'hailuo' && slot === 'camera'));
  const pieces: string[] = [];
  for (const slot of orderedSlots) pieces.push(...b[slot]);

  let body: string;
  if (recipe.join === 'phrases') {
    body = pieces.map((p) => stripTerminal(p).replace(/^(?:a|an|the)\s+/i, (m) => m)).filter(Boolean).join(', ');
  } else if (recipe.join === 'lines') {
    body = pieces.map(sentence).filter(Boolean).join('\n');
  } else {
    body = joinSentences(pieces);
  }

  const lead = recipe.leadIn ? recipe.leadIn(b, ctx) : null;
  if (lead) body = family === 'imagen' ? `${lead} ${body.charAt(0).toLowerCase()}${body.slice(1)}` : `${lead} ${body}`;
  if (recipe.finish) body = recipe.finish(body, b, ctx);

  // The medium opens and closes the prompt: models weight both ends most, and the style
  // sentence in the middle is easily outvoted by a human subject.
  if (lock) {
    if (recipe.join === 'phrases') {
      if (!body.toLowerCase().startsWith(lock.medium.toLowerCase())) body = `${lock.medium}, ${body}`;
      if (recipe.negatives === 'param') negatives.push(...STYLE_LOCK_NEGATIVES.filter((term) => !negatives.includes(term)));
    } else {
      const glue = recipe.join === 'lines' ? '\n' : ' ';
      body = `${styleLockLead(lock)}${glue}${body}${glue}${styleLockTrail(lock, { allowNegative: recipe.negatives !== 'drop' })}`;
    }
  }

  if (negatives.length) {
    if (recipe.negatives === 'param') body = `${body} --no ${negatives.join(', ')}`;
    else if (recipe.negatives === 'avoid-sentence') body = `${body}${recipe.join === 'lines' ? '\n' : ' '}Avoid: ${negatives.join(', ')}.`;
  }
  const finished = body.replace(/[ \t]+/g, ' ').replace(/ \n/g, '\n').trim();
  return ctx.kind === 'video' ? lockVideoPrompt(finished, ctx.styleLock || null, { looks: ctx.looks }) : finished;
};

// ---------------------------------------------------------------------------
// Style lock for video prompts (plan 52)

/** The line of character and place looks that a locked video prompt carries after the medium. */
export const VIDEO_LOOKS_LEAD = 'Looks to keep: ';
const isVideoLooksSentence = (sentence: string) => sentence.trim().startsWith(VIDEO_LOOKS_LEAD);
/** Words that ask a video model for filmed reality; a locked prompt drops them (stripPhotoWording handles "photoreal" and "a photo of"). */
const VIDEO_PHOTO_WORDS = /\s*\b(?:cinematic(?:ally)?|live[- ]action|photographic|realistic(?:ally)?|realism)\b/gi;
/** Lens and film wording in any clause, long or short: a locked prompt has no camera body, lens or film stock. */
const VIDEO_GEAR = /\b(?:lens(?:es)?|bokeh|film grain|depth of field|\d{2,3}\s?mm\b|anamorphic|dslr|aperture|f\/\d)/i;

const stripVideoPhotoWording = (raw: string): string => {
  const original = raw.trim();
  // Dialogue and on-screen words are quoted: never rewritten.
  if (!original || /["“”]/.test(original)) return original;
  const text = stripPhotoWording(original);
  if (!text) return '';
  const terminal = /[.!?]$/.test(text) ? text.slice(-1) : '.';
  const clauses = text.replace(/[.!?]+$/, '').split(/\s*[,;]\s*/)
    .map((clause) => clause.replace(VIDEO_PHOTO_WORDS, '').replace(/\s{2,}/g, ' ').trim())
    .filter((clause) => clause && !/^[:\-–—\s]*$/.test(clause) && !VIDEO_GEAR.test(clause));
  if (clauses.length === 0) return '';
  const joined = clauses.join(', ').replace(/:\s*$/, '').trim();
  if (!joined) return '';
  return `${/^[A-Z]/.test(original) ? joined.charAt(0).toUpperCase() + joined.slice(1) : joined}${terminal}`;
};

/**
 * A video prompt for a project in a painted or drawn medium (plan 52, P0-1/P0-2): the medium opens and closes the prompt,
 * the shot's looks follow the medium, and photo, lens and film wording is taken out. It can run again on its own output
 * (a filmed shot's prompt is saved and reused; Filming adds lens and sound text after the reshaping): the sentences an
 * earlier pass added are replaced, never repeated. Without a lock the prompt is returned as it is, apart from removing
 * such sentences left by an earlier locked pass.
 */
export const lockVideoPrompt = (prompt: string, lock: StyleLock | null, opts?: { looks?: string }): string => {
  const text = String(prompt || '').trim();
  if (!text) return text;
  const chunks = splitPrompt(text);
  const own = chunks.filter((chunk) => !isStyleLockSentence(chunk) && !isVideoLooksSentence(chunk));
  if (!lock) return own.length === chunks.length ? text : own.join(' ');
  const body = own.map(stripVideoPhotoWording).filter(Boolean);
  // Each look is cleaned on its own so the "; " between characters stays.
  const lookParts = String(opts?.looks || '').trim().replace(/^Looks to keep:\s*/i, '').replace(/[.\s]+$/, '').split(/\s*;\s*/)
    .map((part) => stripVideoPhotoWording(part).replace(/[.!?]+$/, '')).filter(Boolean);
  const looks = lookParts.length ? `${VIDEO_LOOKS_LEAD}${lookParts.join('; ')}.` : '';
  return [styleLockLead(lock), looks, ...body, styleLockTrail(lock, { allowNegative: false })]
    .filter(Boolean).join(' ').replace(/[ \t]+/g, ' ').trim();
};

/** One-paragraph instruction for LLM prompt writers so drafts already match the model's voice. */
export const promptStyleGuide = (modelId: string | null | undefined, kind: PromptKind, styleLock?: StyleLock | null): string => {
  const family = resolvePromptFamily(modelId, kind);
  if (styleLock && kind === 'image') {
    // The default guides for these three ask for a photograph in so many words.
    const artworkGuide: Partial<Record<PromptFamily, string>> = {
      'gemini-image': 'Target model: Gemini image (Nano Banana). Write one flowing narrative paragraph in full sentences, as if describing a finished artwork to a person. Lead with the main subject, then setting, then light and colour. No keyword lists, no commas-as-glue, no parameters and no aspect-ratio wording — the ratio is set separately.',
      imagen: 'Target model: Nano Banana 3. Start by naming the medium ("A miniature painting of …", "A watercolour illustration of …"). Describe framing, light source and time of day, colour and the texture of the medium. Full sentences, no parameters, no aspect-ratio wording.',
      'gpt-image': 'Target model: GPT Image. Brief an illustrator: scene → subject → key details → purpose → constraints. Describe framing, time of day, light source, colour and the texture of the medium. For edits write "Change: … Preserve: … Constraints: …". No parameters, no aspect-ratio wording.',
    };
    return `${artworkGuide[family] || promptStyleGuideFor(family)} ${styleLockWriterNote(styleLock)}`;
  }
  // The motion writer of a cartoon project was told nothing about the medium and wrote "Cinematic, photorealistic" (plan 52).
  if (styleLock && kind === 'video') return `${promptStyleGuideFor(family)} ${styleLockWriterNote(styleLock)}`;
  return promptStyleGuideFor(family);
};

const promptStyleGuideFor = (family: PromptFamily): string => {
  switch (family) {
    case 'midjourney':
      return 'Target model: Midjourney. Write terse scene phrases separated by commas in this order: subject and action, environment, lighting, medium/style. No full sentences, no "a photo of", no parameters (--ar, --v, --style are added automatically), no aspect-ratio wording, no negatives in the text.';
    case 'gemini-image':
      return 'Target model: Gemini image (Nano Banana). Write one flowing narrative paragraph in full sentences, as if describing a finished photograph to a person. Lead with the main subject, then setting, then light and style. No keyword lists, no commas-as-glue, no parameters and no aspect-ratio wording — the ratio is set separately.';
    case 'imagen':
      return 'Target model: Nano Banana 3. Start with "A photo of …" for photoreal results. Use concrete photography language: shot size, lens and aperture, light source and time of day, texture. Full sentences, no parameters, no aspect-ratio wording.';
    case 'flux':
      return 'Target model: FLUX. Plain prose, 30–80 words: main subject and action first, then critical style, then essential context. Never write negatives — say what should be there. No parameters, no aspect-ratio wording. Quote any in-image text and give colours as names or #RRGGBB.';
    case 'seedream':
      return 'Target model: Seedream. Write short directive clauses, one per line, in this order: format/shot, subject, composition, lighting, in-image text (quoted), style. Concrete physical and compositional facts; skip "beautiful" and "high quality". No parameters, no aspect-ratio wording.';
    case 'gpt-image':
      return 'Target model: GPT Image. Brief a photographer: scene → subject → key details → purpose → constraints. Describe lens, framing, time of day, light source, texture and believable imperfection. For edits write "Change: … Preserve: … Constraints: …". No parameters, no aspect-ratio wording.';
    case 'ideogram':
      return 'Target model: Ideogram. Put the exact in-image text first, in quotation marks, with font feel and placement; then subject, style and lighting. No parameters, no aspect-ratio wording.';
    case 'krea':
      return 'Target model: Krea 2. Natural language; name composition, light direction, colour palette and material texture. Medium length is fine. No parameters, no aspect-ratio wording.';
    case 'veo':
      return 'Target model: Veo 3.1. 3–6 sentences (100–150 words) in this order: cinematography (shot size, camera move, lens), subject with distinct traits, one clear action, environment, lighting/style, then audio. Dialogue as: Name says: "exact line" (no subtitles). Keep lines short — the clip is ~8 seconds. No parameters.';
    case 'kling':
      return 'Target model: Kling. 50–100 words. Subject and action first, then the camera in its own clear sentence ("Camera tracks beside the runner at low angle"). Describe visible motion: posture, speed, direction, contact with the ground. Negatives go in a separate field, not the prompt. No parameters.';
    case 'seedance':
      return 'Target model: Seedance. State the shot count and total length up front, then numbered shots ("Shot 1: …"). Per shot: camera move, subject action, position in frame, sound. Do not force second-precise timings. No parameters.';
    case 'wan-video':
      return 'Target model: Wan. Lead with the shot: subject and camera first, then wardrobe, light and set dressing. Order: subject + action + environment + camera + motion quality + style. Multi-shot: one-line summary, then numbered shots with time ranges. No parameters.';
    case 'ltx':
      return 'Target model: LTX-2. 4–8 sentences: subject → action → camera (explicit verbs: pushes in, tracks, tilts) → lighting → lens → constraints → negatives last as "Avoid: …". Dialogue in short phrases with [performance cues] between lines; direct acting with physical cues, not emotion labels. No parameters.';
    case 'hailuo':
      return 'Target model: Hailuo/MiniMax. Start with camera commands in square brackets, up to three, e.g. [Push in, Tilt up]; then subject, subject motion, environment, style, lighting, mood. No parameters.';
    case 'wan-image':
    case 'generic-image':
      return 'Write clear prose: subject and action, then setting, camera/framing, light, style. No parameters, no aspect-ratio wording.';
    case 'generic-video':
    default:
      return 'Write clear prose: subject and action, then environment, camera movement in its own sentence, light, style, then any sound. No parameters.';
  }
};
