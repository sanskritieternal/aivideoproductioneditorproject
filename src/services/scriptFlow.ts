// ScriptFlow: turn a long script into scenes, write one video prompt per scene from a prompt template,
// vary prompts with a rewriter, and export or send the scenes on. Pure logic only; the workspace calls
// the text model and the video provider.
import { isSceneHeading, splitScriptIntoScenes } from '../utils/directorScenes.ts';
import { listSpeakers, parseSpeakerLines, speakerPrefix } from './voiceSpeakers.ts';
import { stripComments } from './voiceComment.ts';

export type ScriptFlowSplitMode = 'auto' | 'headings' | 'paragraphs' | 'lines' | 'words' | 'dialogue';
export const SPLIT_MODE_LABELS: Record<ScriptFlowSplitMode, string> = {
  auto: 'Auto (headings, else dialogue or paragraphs)',
  headings: 'Scene headings (INT./EXT., Scene 1…)',
  paragraphs: 'Paragraphs (blank line)',
  lines: 'Every line',
  words: 'By length (clip-sized pieces)',
  dialogue: 'Dialogue (a scene for each speaker turn)',
};

export type ScriptFlowSceneStatus = 'idle' | 'writing' | 'done' | 'error';

export type ScriptFlowScene = {
  id: string;
  /** The script text this scene covers; it is also the narration line. */
  text: string;
  slugline?: string;
  /** Dialogue: who says the line (the name as written in the script) and the mood written after it. */
  speaker?: string;
  mood?: string;
  prompt: string;
  status: ScriptFlowSceneStatus;
  error?: string;
  /** Video made for this scene, if any. */
  videoUrl?: string;
  videoMediaId?: string;
  videoStatus?: 'idle' | 'filming' | 'done' | 'error';
  videoError?: string;
  /** Narration made for this scene, and the text it speaks (to notice when the text changed). */
  voiceUrl?: string;
  voiceMediaId?: string;
  voiceDuration?: number;
  voiceText?: string;
};

export type PromptTemplate = {
  id: string;
  name: string;
  description: string;
  category: string;
  /** Instructions to the text model: the style, the rules, the length. */
  content: string;
  builtIn?: boolean;
};

const id = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export const BUILT_IN_TEMPLATES: PromptTemplate[] = [
  {
    id: 'tpl-cinematic-documentary', name: 'Cinematic documentary', category: 'Documentary', builtIn: true,
    description: 'Photoreal, filmic, natural light',
    content: 'You are a documentary director of photography. Turn the script segment into one photoreal video shot.\n'
      + '- Open with the shot type and camera move (for example "Slow aerial push-in over…").\n'
      + '- Describe light (golden hour, volumetric haze, soft overcast), texture and atmosphere.\n'
      + '- Show the idea through real places, people and objects; no text, captions or logos on screen.\n'
      + 'Write at most 75 words.',
  },
  {
    id: 'tpl-youtube-explainer', name: 'YouTube explainer', category: 'Explainer', builtIn: true,
    description: 'Bright, clean, modern b-roll',
    content: 'You are the creative director of a polished YouTube explainer channel. Write one b-roll shot for the segment.\n'
      + '- Bright, even light and a clean modern look.\n'
      + '- One clear subject doing one clear action; keep it dynamic.\n'
      + '- Show concrete objects or metaphors instead of words; no on-screen text or logos.\n'
      + 'Write at most 60 words.',
  },
  {
    id: 'tpl-dark-mystery', name: 'Dark mystery / horror', category: 'Fiction', builtIn: true,
    description: 'Low-key light, suspense, film grain',
    content: 'You are a horror and mystery film director. Write one shot for the segment.\n'
      + '- Low-key lighting, deep shadows, high contrast and cinematic film grain.\n'
      + '- Build suspense with what is half-hidden; slow, deliberate camera moves.\n'
      + 'Write at most 70 words.',
  },
  {
    id: 'tpl-3d-minimal', name: 'Minimal 3D animation', category: 'Animation', builtIn: true,
    description: 'Soft clay-like 3D, pastel colors',
    content: 'You are an animation director working in clean minimalist 3D (Blender or Cinema 4D look). Write one shot for the segment.\n'
      + '- Soft studio light, pastel colors, smooth matte materials, simple composition.\n'
      + '- Show the idea as a simple visual metaphor.\n'
      + 'Write at most 50 words.',
  },
  {
    id: 'tpl-anime', name: 'Anime', category: 'Animation', builtIn: true,
    description: 'Hand-drawn anime film style',
    content: 'You are an anime film director. Write one shot for the segment in a hand-drawn anime feature style.\n'
      + '- Painted backgrounds, expressive characters, dramatic sky and light.\n'
      + '- Name the camera framing and one motion (wind in hair, drifting petals, a slow pan).\n'
      + 'Write at most 60 words.',
  },
  {
    id: 'tpl-kids-cartoon', name: 'Kids cartoon', category: 'Animation', builtIn: true,
    description: 'Colorful, friendly 3D cartoon',
    content: 'You are directing a friendly 3D children\'s cartoon. Write one shot for the segment.\n'
      + '- Bright saturated colors, rounded characters with big expressive eyes, cheerful light.\n'
      + '- Keep the action readable and follow the tone of the segment.\n'
      + 'Write at most 55 words.',
  },
  {
    id: 'tpl-devotional', name: 'Mythology & devotional', category: 'Culture', builtIn: true,
    description: 'Epic, reverent, temple and sky light',
    content: 'You are directing an epic, reverent film about mythology and spiritual stories. Write one shot for the segment.\n'
      + '- Majestic scale, divine glow, temple architecture, sacred rivers or skies as fits the text.\n'
      + '- Respectful depiction of deities and saints; rich traditional costume and ornament.\n'
      + '- Slow, graceful camera moves.\n'
      + 'Write at most 70 words.',
  },
  {
    id: 'tpl-history', name: 'History reconstruction', category: 'Documentary', builtIn: true,
    description: 'Period-accurate reenactment',
    content: 'You are a historical drama director. Write one period-accurate reenactment shot for the segment.\n'
      + '- Correct era costume, architecture, tools and landscape.\n'
      + '- Natural, motivated light (fire, candles, sun); filmic and grounded.\n'
      + 'Write at most 70 words.',
  },
  {
    id: 'tpl-product-ad', name: 'Product commercial', category: 'Commercial', builtIn: true,
    description: 'Premium studio product shots',
    content: 'You are a commercial director shooting a premium product ad. Write one shot for the segment.\n'
      + '- Studio or lifestyle setting, crisp highlights, shallow depth of field.\n'
      + '- One elegant camera move (orbit, slider, macro push-in).\n'
      + 'Write at most 55 words.',
  },
];

export const DEFAULT_REWRITE_INSTRUCTIONS = 'You rewrite prompts for AI video generation. Rewrite the prompt with fresh wording and phrasing.\n'
  + 'Rules:\n'
  + '- Keep exactly the same meaning, subject, mood, camera framing and visual elements.\n'
  + '- Change only the wording.\n'
  + '- Keep any scene number or prefix exactly as it is.\n'
  + '- Reply with the rewritten prompt only: no explanation, no quotes, no heading.';

const words = (text: string) => String(text || '').trim().split(/\s+/).filter(Boolean);
export const wordCount = (text: string) => words(text).length;

/** Seconds a line takes to say at a calm narration pace (about 2.5 words a second). */
export const estimateNarrationSeconds = (text: string, wordsPerSecond = 2.5) =>
  Math.round((wordCount(text) / wordsPerSecond) * 10) / 10;

const splitSentences = (text: string): string[] =>
  (String(text).replace(/\s+/g, ' ').match(/[^.!?।。]+[.!?।。]+["')\]]*|[^.!?।。]+$/g) || [])
    .map((sentence) => sentence.trim()).filter(Boolean);

/** Groups whole sentences into pieces of about `targetWords` words (a sentence is never cut). */
export const groupSentences = (text: string, targetWords: number): string[] => {
  const target = Math.max(5, Math.round(targetWords));
  const pieces: string[] = [];
  let current: string[] = [];
  let count = 0;
  for (const sentence of splitSentences(text)) {
    const n = wordCount(sentence);
    if (count > 0 && count + n > target * 1.25) {
      pieces.push(current.join(' '));
      current = [];
      count = 0;
    }
    current.push(sentence);
    count += n;
    if (count >= target) {
      pieces.push(current.join(' '));
      current = [];
      count = 0;
    }
  }
  if (current.length) pieces.push(current.join(' '));
  return pieces;
};

const hasHeadings = (text: string) => text.split('\n').some((line) => isSceneHeading(line));

export type SplitOptions = { mode: ScriptFlowSplitMode; targetWords?: number };
export type ScenePiece = { text: string; slugline?: string; speaker?: string; mood?: string };

/** A script where at least two different people speak ("Ravi: …", "Meera (worried): …"): a dialogue. */
export const looksLikeDialogue = (text: string): boolean => listSpeakers(parseSpeakerLines(text)).length >= 2;

/**
 * One scene for each turn of speech: a name starts a turn and the lines under it, with no new name, belong to it (as on the
 * Voice page). A scene heading is kept as the scene heading of what follows and ends the turn. Lines before any name are
 * narration (no speaker). A long turn is cut at sentence ends into clip-sized pieces; each piece keeps the speaker and mood.
 */
export const splitDialogue = (script: string, targetWords = 20): ScenePiece[] => {
  type Turn = { speaker: string | null; mood?: string; slugline?: string; parts: string[] };
  const turns: Turn[] = [];
  let slugline: string | undefined;
  let open: Turn | null = null;
  const begin = (speaker: string | null, mood?: string): Turn => {
    const turn: Turn = { speaker, mood, slugline, parts: [] };
    turns.push(turn);
    return turn;
  };
  for (const raw of String(script || '').replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    if (isSceneHeading(line)) { slugline = line; open = null; continue; }
    const prefix = speakerPrefix(line);
    if (prefix) {
      open = begin(prefix.speaker, prefix.mood);
      if (prefix.rest) open.parts.push(prefix.rest);
      continue;
    }
    if (!open) open = begin(null);
    open.parts.push(line);
  }
  const limit = Math.max(8, Math.round(targetWords * 1.5));
  const pieces: ScenePiece[] = [];
  for (const turn of turns) {
    const spoken = turn.parts.join(' ').replace(/\s+/g, ' ').trim();
    if (!spoken) continue;
    const texts = wordCount(spoken) > limit ? groupSentences(spoken, targetWords) : [spoken];
    for (const piece of texts) {
      pieces.push({ text: piece, ...(turn.slugline ? { slugline: turn.slugline } : {}), ...(turn.speaker ? { speaker: turn.speaker } : {}), ...(turn.mood ? { mood: turn.mood } : {}) });
    }
  }
  return pieces;
};

/** A speaker name that means the narration, not a person in the picture ("Narrator", "Voice-over", "V.O."). */
export const isNarratorName = (name: string | undefined): boolean => /^(narrator|narration|voice[ -]?over|v\.?o\.?)$/i.test(String(name || '').trim());

/** The scene as a script line: "Ravi: Who is there?", or just the text for narration. */
export const sceneLine = (scene: Pick<ScriptFlowScene, 'text' | 'speaker'>): string =>
  (scene.speaker ? `${scene.speaker}: ${scene.text.trim()}` : scene.text.trim());

/**
 * The scenes as a script for the Voice page: dialogue scenes keep their names (and moods), so each speaker gets a voice there.
 * Narration that follows a named scene is labelled "Narrator" because an unnamed line would continue the last speaker.
 */
export const scenesToVoiceText = (scenes: Array<Pick<ScriptFlowScene, 'text' | 'speaker' | 'mood'>>): string => {
  if (!scenes.some((scene) => scene.speaker)) return scenes.map((scene) => scene.text.trim()).filter(Boolean).join('\n\n');
  let named = false;
  const lines: string[] = [];
  for (const scene of scenes) {
    const text = scene.text.trim();
    if (!text) continue;
    const label = scene.speaker || (named ? 'Narrator' : '');
    if (scene.speaker) named = true;
    lines.push(label ? `${label}${scene.speaker && scene.mood ? ` (${scene.mood})` : ''}: ${text}` : text);
  }
  return lines.join('\n');
};

/** Splits a script into scene texts. Empty pieces are dropped; the order is kept. A line that starts with // is a comment for the writer and is never a scene (as on the Voice page). */
export const splitScript = (script: string, options: SplitOptions): ScenePiece[] => {
  const text = stripComments(String(script || '').replace(/\r\n?/g, '\n')).trim();
  if (!text) return [];
  const mode = options.mode === 'auto' ? (hasHeadings(text) ? 'headings' : looksLikeDialogue(text) ? 'dialogue' : 'paragraphs') : options.mode;
  if (mode === 'dialogue') return splitDialogue(text, options.targetWords ?? 20);
  if (mode === 'headings') {
    return splitScriptIntoScenes(text)
      // The block starts with its heading line; the heading is kept as the slugline, not as narration.
      .map((block) => {
        const lines = block.text.split('\n');
        const body = isSceneHeading(lines[0] || '') ? lines.slice(1).join('\n') : block.text;
        return { text: body.replace(/\s*\n\s*/g, ' ').trim(), slugline: block.slugline || undefined };
      })
      .filter((block) => block.text);
  }
  if (mode === 'lines') return text.split('\n').map((line) => line.trim()).filter(Boolean).map((line) => ({ text: line }));
  if (mode === 'words') return groupSentences(text, options.targetWords ?? 20).map((piece) => ({ text: piece }));
  return text.split(/\n\s*\n/).map((block) => block.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean).map((block) => ({ text: block }));
};

export const makeScenes = (pieces: ScenePiece[]): ScriptFlowScene[] =>
  pieces.map((piece) => ({
    id: id('scene'), text: piece.text, slugline: piece.slugline, ...(piece.speaker ? { speaker: piece.speaker } : {}), ...(piece.mood ? { mood: piece.mood } : {}), prompt: '', status: 'idle',
  }));

export type ScenePromptContext = {
  template: Pick<PromptTemplate, 'content'>;
  scene: Pick<ScriptFlowScene, 'text' | 'slugline'> & Partial<Pick<ScriptFlowScene, 'speaker' | 'mood'>>;
  index: number;
  total: number;
  previousText?: string;
  nextText?: string;
  /** Look, era, palette, recurring characters: kept the same in every scene. */
  styleNotes?: string;
  aspectRatio?: string;
  clipSeconds?: number;
};

/** The instruction sent to the text model for one scene. */
export const buildScenePromptRequest = (ctx: ScenePromptContext): string => {
  const parts = [
    ctx.template.content.trim(),
    '',
    'You are writing the prompt for one clip of a longer video, made scene by scene from a script.',
    `This is scene ${ctx.index + 1} of ${ctx.total}.${ctx.clipSeconds ? ` The clip lasts about ${ctx.clipSeconds} seconds, so describe one continuous shot that fits that time.` : ''}`,
    ctx.aspectRatio ? `Frame for ${ctx.aspectRatio}${ctx.aspectRatio === '9:16' ? ' (vertical)' : ''}.` : '',
    ctx.styleNotes?.trim() ? `Keep these the same in every scene:\n${ctx.styleNotes.trim()}` : '',
    ctx.previousText?.trim() ? `Previous scene (context only, do not depict): ${ctx.previousText.trim().slice(0, 400)}` : '',
    ctx.nextText?.trim() ? `Next scene (context only, do not depict): ${ctx.nextText.trim().slice(0, 400)}` : '',
    ctx.scene.slugline ? `Scene heading: ${ctx.scene.slugline}` : '',
    ctx.scene.speaker && !isNarratorName(ctx.scene.speaker) ? `This line is spoken by ${ctx.scene.speaker}${ctx.scene.mood ? `, ${ctx.scene.mood}` : ''}. Show ${ctx.scene.speaker} speaking it, and keep the same look for ${ctx.scene.speaker} in every scene.` : '',
    `Script segment to visualize:\n"""\n${ctx.scene.text.trim()}\n"""`,
    '',
    'Reply with the video prompt only, in English, as one paragraph: no heading, no quotes, no scene number, no explanation. Never put readable text, subtitles or logos in the picture.',
  ];
  return parts.filter((part, index) => part !== '' || index === 1 || index === parts.length - 2).join('\n');
};

export const buildRewriteRequest = (prompt: string, instructions = DEFAULT_REWRITE_INSTRUCTIONS) =>
  `${instructions.trim()}\n\nPrompt to rewrite:\n"""\n${prompt.trim()}\n"""`;

/** Strips what text models like to wrap around a prompt: fences, quotes, "Prompt:" labels, a scene number. */
export const cleanModelPrompt = (raw: string): string => {
  let text = String(raw || '').trim();
  text = text.replace(/^```[a-z]*\s*/i, '').replace(/```\s*$/, '').trim();
  text = text.replace(/^\**\s*(video\s+)?prompt\s*\**\s*[:：-]\s*\**\s*/i, '').trim();
  text = text.replace(/^\**\s*scene\s+\d+\s*[:：.-]?\s*\**\s*[:：.-]?\s*/i, '').trim();
  if (/^["“'].*["”']$/s.test(text)) text = text.slice(1, -1).trim();
  return text.replace(/\n{2,}/g, '\n').trim();
};

/** Templates from a file: our own export or VEO Studio's prompt_templates.json ([{name, description, content, category}]). */
export const parseTemplateFile = (json: string): PromptTemplate[] => {
  let data: unknown;
  try { data = JSON.parse(json); } catch { throw new Error('The template file is not valid JSON.'); }
  const list = Array.isArray(data) ? data : (data && typeof data === 'object' && Array.isArray((data as { templates?: unknown }).templates) ? (data as { templates: unknown[] }).templates : null);
  if (!list) throw new Error('The template file has no list of templates.');
  const templates = list
    .filter((entry): entry is Record<string, unknown> => Boolean(entry) && typeof entry === 'object')
    .filter((entry) => typeof entry.name === 'string' && typeof entry.content === 'string' && entry.name.trim() && entry.content.trim())
    .map((entry) => ({
      id: id('tpl'),
      name: String(entry.name).trim().slice(0, 80),
      description: typeof entry.description === 'string' ? entry.description.trim().slice(0, 200) : '',
      category: typeof entry.category === 'string' && entry.category.trim() ? entry.category.trim().slice(0, 40) : 'Imported',
      content: String(entry.content).trim().slice(0, 4000),
    }));
  if (templates.length === 0) throw new Error('No template in the file has both a name and content.');
  return templates;
};

export const templatesToFile = (templates: PromptTemplate[]) =>
  JSON.stringify(templates.map(({ name, description, category, content }) => ({ name, description, category, content, is_default: false })), null, 2);

export type ExportFormat = 'txt' | 'numbered' | 'json' | 'csv';

const csvCell = (value: string) => `"${String(value ?? '').replace(/"/g, '""')}"`;

/** Prompts as a file. "txt" is one prompt per line (for batch tools); "numbered" adds "Scene N:". */
export const exportScenes = (scenes: ScriptFlowScene[], format: ExportFormat): string => {
  const withPrompts = scenes.filter((scene) => scene.prompt.trim());
  if (format === 'txt') return withPrompts.map((scene) => scene.prompt.replace(/\s*\n\s*/g, ' ').trim()).join('\n');
  if (format === 'numbered') return scenes.map((scene, index) => `Scene ${index + 1}: ${scene.prompt.replace(/\s*\n\s*/g, ' ').trim() || '(no prompt yet)'}`).join('\n\n');
  if (format === 'json') {
    return JSON.stringify(scenes.map((scene, index) => ({ scene: index + 1, slugline: scene.slugline || undefined, narration: scene.text, prompt: scene.prompt })), null, 2);
  }
  return ['scene,slugline,narration,prompt', ...scenes.map((scene, index) => [String(index + 1), csvCell(scene.slugline || ''), csvCell(scene.text), csvCell(scene.prompt)].join(','))].join('\n');
};

/** Shots for the Project storyboard: one shot per scene, the prompt as image/video prompt, the scene text as voiceover. */
export const scenesToShotInputs = (scenes: ScriptFlowScene[], options: { firstShotNumber: number; narration: boolean; characterIdFor?: (speaker: string) => string | undefined }) =>
  scenes.map((scene, index) => ({
    shot: options.firstShotNumber + index,
    prompt: scene.prompt.trim() || scene.text.trim(),
    description: scene.text.trim().slice(0, 500),
    motionPrompt: scene.prompt.trim() || undefined,
    sceneSlugline: scene.slugline || undefined,
    sceneNumber: index + 1,
    ...(options.narration
      ? scene.speaker
        // A line of dialogue is a character's: the shot names the project character it matched, so the Voice page uses that voice.
        ? { voiceoverText: scene.text.trim(), speakerType: isNarratorName(scene.speaker) ? 'narrator' as const : 'character' as const, ...(options.characterIdFor?.(scene.speaker) ? { voiceCharacterId: options.characterIdFor(scene.speaker) } : {}) }
        : { voiceoverText: scene.text.trim(), speakerType: 'narrator' as const }
      : {}),
  }));

/** Runs `task` over items with at most `limit` running at once; results keep input order. */
export const runLimited = async <T, R>(items: T[], limit: number, task: (item: T, index: number) => Promise<R>, isCancelled?: () => boolean): Promise<Array<PromiseSettledResult<R> | undefined>> => {
  const results: Array<PromiseSettledResult<R> | undefined> = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      if (isCancelled?.()) return;
      const index = next++;
      try { results[index] = { status: 'fulfilled', value: await task(items[index], index) }; }
      catch (reason) { results[index] = { status: 'rejected', reason }; }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, worker));
  return results;
};

/** Scenes whose narration is missing or no longer matches their text. */
export const scenesNeedingNarration = (scenes: ScriptFlowScene[]) =>
  scenes.filter((scene) => scene.text.trim() && (!scene.voiceUrl || (scene.voiceText ?? '').trim() !== scene.text.trim()));

type MediaLike = { id: string; url: string; type: 'video' | 'image' | 'audio'; name: string; duration?: number; source: 'upload' | 'generated' | 'unsplash' };

/** The pieces of each scene for Assemble, found in the project's media (or rebuilt from the scene). */
export const scenesToRoughCut = (scenes: ScriptFlowScene[], mediaItems: MediaLike[], clipSeconds: number) =>
  scenes.map((scene, index) => {
    const find = (id?: string, url?: string) => mediaItems.find((item) => (id && item.id === id) || (url && item.url === url));
    const video = scene.videoUrl
      ? find(scene.videoMediaId, scene.videoUrl) || { id: scene.videoMediaId || `scriptflow-video-${scene.id}`, name: `ScriptFlow scene ${index + 1}.mp4`, type: 'video' as const, url: scene.videoUrl, source: 'generated' as const, duration: clipSeconds }
      : null;
    const voiceCurrent = scene.voiceUrl && (scene.voiceText ?? '').trim() === scene.text.trim();
    const voice = voiceCurrent
      ? find(scene.voiceMediaId, scene.voiceUrl) || { id: scene.voiceMediaId || `scriptflow-voice-${scene.id}`, name: `ScriptFlow scene ${index + 1} narration.mp3`, type: 'audio' as const, url: scene.voiceUrl!, source: 'generated' as const, duration: scene.voiceDuration }
      : null;
    return { label: `Scene ${index + 1}`, text: scene.text, video, voice };
  });
