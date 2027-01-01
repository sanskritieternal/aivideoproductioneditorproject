// One compile step for a prompt (audit B-021, B-022).
//
// Two systems used to shape the same prompt one after the other on the standalone pages: the model guide (utils/modelPromptGuides:
// section order, default look, audio cues, text quoting, negative folding) and the per-model recipe (services/promptStyle: family order,
// joins, style lock, negatives). Both reordered, so the second undid the first and nobody could say which step put a word where it is.
//
// compilePrompt runs them as stages of one pipeline: the guide only assembles and checks the sections (they keep the order the page wrote
// them in), the recipe is the one that orders and joins for the model, and every stage reports what it did (provenance).
import { adaptPromptForModel, resolvePromptFamily, type AdaptContext, type PromptFamily } from './promptStyle.ts';
import { structurePromptForModel, type PromptBrief } from '../utils/modelPromptGuides.ts';

export type CompileStage = { stage: 'sections' | 'recipe'; detail: string };

export type CompileInput = {
  modelId: string | null | undefined;
  /** The label of the model, which helps the guide find it (the id and the label are matched together). */
  modelLabel?: string;
  /** What the page collected: named sections, or one written prompt. */
  brief: PromptBrief | string;
  /** Run the section stage (the page's "smart prompt structure" switch). Off: the text is only joined and shaped by the recipe. */
  structure?: boolean;
  formatSuffix?: string;
  appendDefaultStyle?: boolean;
  negative?: string;
  ctx: AdaptContext;
};

export type CompileResult = {
  /** What is sent to the model. */
  prompt: string;
  /** The text before the model recipe shaped it. */
  prepared: string;
  family: PromptFamily;
  guideLabel: string;
  notes: string[];
  provenance: CompileStage[];
};

export const compilePrompt = (input: CompileInput): CompileResult => {
  const kind = input.ctx.kind;
  const provenance: CompileStage[] = [];
  const notes: string[] = [];
  let prepared: string;
  let guideLabel = 'Plain';
  let negative = input.negative;
  if (input.structure !== false) {
    const structured = structurePromptForModel(`${input.modelId ?? ''} ${input.modelLabel ?? ''}`.trim(), input.brief, kind, {
      formatSuffix: input.formatSuffix, appendDefaultStyle: input.appendDefaultStyle, negative, keepOrder: true,
    });
    prepared = structured.prompt;
    guideLabel = structured.guide.label;
    notes.push(...structured.notes);
    negative = structured.negative;
    provenance.push({ stage: 'sections', detail: `Sections of the brief joined by the ${structured.guide.label} guide, in the order they were written${structured.notes.length ? `; ${structured.notes.join(' ')}` : ''}` });
  } else {
    const text = typeof input.brief === 'string' ? input.brief.trim() : Object.values(input.brief).filter((value): value is string => typeof value === 'string' && value.trim().length > 0).join('. ');
    prepared = [text, input.formatSuffix].filter(Boolean).join('. ');
    provenance.push({ stage: 'sections', detail: 'Text joined as written (smart structure is off)' });
  }
  const negatives = [...(input.ctx.negatives ?? []), ...(negative ? [negative] : [])];
  const family = resolvePromptFamily(input.modelId, kind);
  const prompt = adaptPromptForModel(input.modelId, prepared, { ...input.ctx, negatives: negatives.length ? negatives : undefined });
  provenance.push({ stage: 'recipe', detail: prompt.trim() === prepared.trim() ? `${family} recipe: the text was already in the order this model likes` : `${family} recipe: reordered and joined for this model${negatives.length ? '; negatives handled the way this model takes them' : ''}` });
  return { prompt, prepared, family, guideLabel, notes, provenance };
};

/**
 * Deterministic 32-bit FNV-1a hex hash of a compiled prompt (pure JS, works in Node and browser)
 * so UI history, takes, and MCP tools can track immutable prompt versions without crypto imports.
 */
export const promptVersionHash = (prompt: string): string => {
  const text = String(prompt ?? '').trim();
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `p_${(hash >>> 0).toString(16).padStart(8, '0')}`;
};

export type PromptDiff = {
  changed: boolean;
  beforeHash: string;
  afterHash: string;
  addedWords: string[];
  removedWords: string[];
};

/** Compares two compiled prompts at the word-set level for quick UI diff inspection. */
export const diffCompiledPrompts = (before: string, after: string): PromptDiff => {
  const beforeHash = promptVersionHash(before);
  const afterHash = promptVersionHash(after);
  if (beforeHash === afterHash && String(before ?? '').trim() === String(after ?? '').trim()) {
    return { changed: false, beforeHash, afterHash, addedWords: [], removedWords: [] };
  }
  const tokenize = (s: string) => new Set(String(s ?? '').toLowerCase().split(/[^a-z0-9']+/).filter(Boolean));
  const a = tokenize(before);
  const b = tokenize(after);
  const addedWords = [...b].filter((word) => !a.has(word));
  const removedWords = [...a].filter((word) => !b.has(word));
  return { changed: true, beforeHash, afterHash, addedWords, removedWords };
};
