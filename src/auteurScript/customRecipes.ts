/**
 * Export recipes the user makes: which parts of the script go out, in which order, in one or more pieces.
 *
 * A recipe is saved with the project and can be shared as a small JSON file. A recipe file from somebody else is read field by
 * field; anything unknown is left out. The optional rewrite is one text-model step on the exported text. It never changes the script.
 */
import { promptStyleGuide } from '../services/promptStyle.ts';
import type { AuteurParsedScript, InlineTag, MacroState, SubState } from './types.ts';

export type RecipePart = 'action' | 'camera' | 'dialogue' | 'foley' | 'music' | 'onScreenText';
export const RECIPE_PARTS: { id: RecipePart; label: string }[] = [
  { id: 'action', label: 'Action' }, { id: 'camera', label: 'Camera' }, { id: 'dialogue', label: 'Speech' },
  { id: 'foley', label: 'Sound effects' }, { id: 'music', label: 'Music' }, { id: 'onScreenText', label: 'Text on screen' },
];

export interface CustomRecipe {
  id: string;
  name: string;
  /** Section names that go first, such as INTENT. '*' = every section except EXECUTION. */
  sections: string[];
  parts: RecipePart[];
  /** 'story' keeps the order of the beats; 'type' puts all camera lines together, then all speech, and so on. */
  order: 'story' | 'type';
  /** One piece of text for each beat, for models that make one clip at a time. Only with order 'story'. */
  onePerBeat: boolean;
  /** Write "Camera:", "Mara (urgent):" before the words. */
  labels: boolean;
  /** Target video model of the rewrite, '' = no rewrite. */
  modelId: string;
  /** What the rewrite must do besides fitting the model. */
  rewrite: string;
}

export const REWRITE_MODELS: { id: string; label: string }[] = [
  { id: 'veo-3.1', label: 'Veo' }, { id: 'kling', label: 'Kling' }, { id: 'seedance', label: 'Seedance' }, { id: 'wan', label: 'Wan' },
  { id: 'ltx', label: 'LTX' }, { id: 'hailuo', label: 'Hailuo' }, { id: 'other', label: 'Another video model' },
];

export const newRecipe = (): CustomRecipe => ({
  id: `recipe-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
  name: 'My recipe', sections: [], parts: ['action', 'camera', 'dialogue', 'foley'], order: 'story', onePerBeat: true, labels: true, modelId: '', rewrite: '',
});

const words = (value: unknown, max: number): string => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** Reads a recipe from saved or shared data. Null when it is not a recipe. */
export const readRecipe = (value: unknown): CustomRecipe | null => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  const name = words(raw.name, 60);
  const parts = Array.isArray(raw.parts) ? RECIPE_PARTS.map((p) => p.id).filter((id) => (raw.parts as unknown[]).includes(id)) : [];
  const sections = Array.isArray(raw.sections) ? [...new Set(raw.sections.map((s) => words(s, 60).toUpperCase()).filter((s) => s === '*' || /^[A-Z]+( [A-Z]+)*$/.test(s)))].slice(0, 20) : [];
  if (!name || (!parts.length && !sections.length)) return null;
  return {
    ...newRecipe(), name, parts, sections, order: raw.order === 'type' ? 'type' : 'story', onePerBeat: raw.onePerBeat === true && raw.order !== 'type', labels: raw.labels !== false,
    modelId: REWRITE_MODELS.some((m) => m.id === raw.modelId) ? String(raw.modelId) : '', rewrite: words(raw.rewrite, 500),
  };
};

export const RECIPE_FILE_KIND = 'auteur-export-recipe';
export const MAX_RECIPE_FILE_BYTES = 20_000;

export const recipeToFile = (recipe: CustomRecipe): string => {
  const { id: _own, ...rest } = recipe;
  return `${JSON.stringify({ kind: RECIPE_FILE_KIND, version: 1, recipe: rest }, null, 2)}\n`;
};

export const recipeFromFile = (text: string): CustomRecipe => {
  if (text.length > MAX_RECIPE_FILE_BYTES) throw new Error('This file is too large for a recipe.');
  let data: { kind?: unknown; recipe?: unknown } | null = null;
  try { data = JSON.parse(text.replace(/^\uFEFF/, '')); } catch { /* said below */ }
  const recipe = data && data.kind === RECIPE_FILE_KIND ? readRecipe(data.recipe) : null;
  if (!recipe) throw new Error('This file is not an export recipe.');
  return recipe;
};

/** Adds the recipe, or replaces the one with the same id. */
export const saveRecipe = (recipes: CustomRecipe[] | undefined, recipe: CustomRecipe): CustomRecipe[] => {
  const all = recipes ?? [];
  return all.some((entry) => entry.id === recipe.id) ? all.map((entry) => (entry.id === recipe.id ? recipe : entry)) : [...all, recipe];
};

// ---- running a recipe ------------------------------------------------------------------------------------------------------------

export type ExportPiece = { title: string; text: string };

/** The words of a line without the beat number and without the marked parts. */
export const actionWords = (line: SubState): string => {
  let text = line.rawLine.replace(/^S\d+(?=$|[\s.:])[.:]?\s*/i, '');
  for (const tag of line.tags) text = text.replace(tag.raw, ' ');
  return text.replace(/\s+/g, ' ').trim();
};

const tagWords = (tag: InlineTag, labels: boolean): string => {
  if (tag.kind === 'camera') return `Camera ${tag.cameraSlot ?? ''}`.trim();
  if (tag.kind === 'dialogue') return labels ? `${tag.speaker}${tag.tone ? ` (${tag.tone})` : ''}: "${tag.text}"` : `"${tag.text}"`;
  const label = tag.kind === 'foley' ? 'Sound' : tag.kind === 'music' ? 'Music' : 'On-screen text';
  return labels ? `${label}: ${tag.text}` : tag.text ?? '';
};

const lineParts = (line: SubState, recipe: CustomRecipe): { part: RecipePart; text: string }[] => {
  const out: { part: RecipePart; text: string }[] = [];
  const action = actionWords(line);
  const camera = line.tags.filter((tag) => tag.kind === 'camera');
  if (recipe.parts.includes('camera')) camera.forEach((tag) => out.push({ part: 'camera', text: tagWords(tag, recipe.labels) }));
  if (recipe.parts.includes('action') && action) out.push({ part: 'action', text: action });
  line.tags.filter((tag) => tag.kind !== 'camera' && recipe.parts.includes(tag.kind)).forEach((tag) => out.push({ part: tag.kind, text: tagWords(tag, recipe.labels) }));
  return out;
};

const beatLines = (state: MacroState): SubState[] => [state.firstLine, ...state.subStates];

export const runRecipe = (parsed: AuteurParsedScript, recipe: CustomRecipe): ExportPiece[] => {
  const nameOf = (block: AuteurParsedScript['blocks'][number]) => (block.kind === 'CUSTOM' ? (block.customName ?? '') : block.kind.replace(/_/g, ' ')).toUpperCase();
  const sections = parsed.blocks
    .filter((block) => block.kind !== 'EXECUTION' && block.bodyText && (recipe.sections.includes('*') || recipe.sections.includes(nameOf(block))))
    .map((block) => (recipe.labels ? `${nameOf(block)}:\n${block.bodyText}` : block.bodyText));
  if (recipe.order === 'type') {
    const groups = RECIPE_PARTS.filter((part) => recipe.parts.includes(part.id)).map((part) => {
      const lines = parsed.executionStates.flatMap((state) => beatLines(state).flatMap((line) => lineParts(line, recipe).filter((entry) => entry.part === part.id).map((entry) => `S${state.index}: ${entry.text}`)));
      return lines.length ? `${recipe.labels ? `${part.label.toUpperCase()}\n` : ''}${lines.join('\n')}` : '';
    }).filter(Boolean);
    const text = [...sections, ...groups].join('\n\n');
    return text ? [{ title: 'Whole script', text }] : [];
  }
  const beats = parsed.executionStates.map((state) => ({ title: `Beat ${state.index}`, text: beatLines(state).map((line) => lineParts(line, recipe).map((entry) => entry.text).join('\n')).filter(Boolean).join('\n') })).filter((piece) => piece.text);
  if (recipe.onePerBeat) return beats.length ? beats.map((piece) => ({ ...piece, text: [...sections, piece.text].join('\n\n') })) : sections.length ? [{ title: 'Sections', text: sections.join('\n\n') }] : [];
  const text = [...sections, ...beats.map((piece) => piece.text)].join('\n\n');
  return text ? [{ title: 'Whole script', text }] : [];
};

/** Words, and a rough token count: about 4 letters a token in Latin script, about 2 in Hindi and other scripts. Models count in their own way. */
export const countText = (text: string): { words: number; tokens: number; characters: number } => {
  const other = (text.match(/[^\u0000-\u024F\s]/g) ?? []).length;
  const latin = text.replace(/\s+/g, ' ').length - other;
  return { words: (text.match(/[\p{L}\p{M}\p{N}'’-]+/gu) ?? []).length, tokens: Math.ceil(latin / 4 + other / 2), characters: text.length };
};

// ---- the rewrite step ------------------------------------------------------------------------------------------------------------

const REWRITE_SCHEMA = {
  type: 'OBJECT',
  properties: { pieces: { type: 'ARRAY', items: { type: 'OBJECT', properties: { number: { type: 'NUMBER' }, text: { type: 'STRING' } }, required: ['number', 'text'] } } },
  required: ['pieces'],
};

export const buildRewritePrompt = (pieces: ExportPiece[], recipe: CustomRecipe): string => [
  'Rewrite each numbered text below as a prompt for an AI video model. Keep every fact, name, camera instruction and spoken line. Copy spoken lines letter by letter, in their own language and script. Add nothing that is not there.',
  promptStyleGuide(recipe.modelId === 'other' ? null : recipe.modelId, 'video'),
  recipe.rewrite ? `The writer also asks: ${recipe.rewrite}` : '',
  ...pieces.map((piece, i) => `TEXT ${i + 1} (${piece.title})\n---\n${piece.text}\n---`),
  'Answer with JSON: {"pieces": [{"number": 1, "text": "..."}]}, one entry for each text, in the same order.',
].filter(Boolean).join('\n\n');

/** All pieces in one request. A piece the model did not answer keeps its own text and is named in `missed`. */
export const rewritePieces = async (pieces: ExportPiece[], recipe: CustomRecipe, ask: (prompt: string, schema: Record<string, unknown>) => Promise<string>): Promise<{ pieces: ExportPiece[]; missed: string[] }> => {
  if (!pieces.length) throw new Error('There is nothing to rewrite.');
  if (!recipe.modelId) throw new Error('Choose the video model first.');
  const answer = await ask(buildRewritePrompt(pieces, recipe), REWRITE_SCHEMA);
  let data: { pieces?: unknown } | null = null;
  try { data = JSON.parse(String(answer).trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')); } catch { /* said below */ }
  const list = data && Array.isArray(data.pieces) ? data.pieces as { number?: unknown; text?: unknown }[] : [];
  const byNumber = new Map(list.filter((entry) => entry && typeof entry.text === 'string' && entry.text.trim()).map((entry) => [Number(entry.number), String(entry.text).trim()]));
  if (!pieces.some((_piece, i) => byNumber.has(i + 1))) throw new Error('The model gave no usable answer. Your exported text is unchanged.');
  return {
    pieces: pieces.map((piece, i) => ({ ...piece, text: byNumber.get(i + 1) ?? piece.text })),
    missed: pieces.filter((_piece, i) => !byNumber.has(i + 1)).map((piece) => piece.title),
  };
};
