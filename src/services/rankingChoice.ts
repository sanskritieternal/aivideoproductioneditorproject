/**
 * Which model ranks a shot's references on the Filming page (APP-502 phase 2, stage 2b). Same two places as the
 * review model: a default for all projects (localStorage, its own key) and a choice for one project (the Filming
 * page's per-project UI prefs). "inherit" follows the default; "embeddings" keeps today's Gemini embedding ranking.
 * Ranking reads text only, so any text model could serve; the list starts with the providers that have an adapter.
 */
import { currentModelId } from '../data/modelLifecycle.ts';
import type { TextProviderId } from './referenceRankingProviders.ts';

export type RankingModelOption = { provider: TextProviderId; model: string; label: string };

/** The provider names the person sees. */
export const TEXT_PROVIDER_LABELS: Record<TextProviderId, string> = {
  gemini: 'Gemini',
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  deepseek: 'DeepSeek',
  moonshot: 'Kimi (Moonshot)',
  zai: 'GLM (Z.ai)',
  dashscope: 'Qwen (Alibaba)',
};

/** Listed, not yet run live (plan 49 convention). Each needs one real ranking before it counts as verified. */
export const RANKING_MODELS: readonly RankingModelOption[] = [
  { provider: 'gemini', model: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite' },
  { provider: 'gemini', model: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash' },
  { provider: 'openai', model: 'gpt-5-nano', label: 'OpenAI gpt-5-nano' },
  { provider: 'anthropic', model: 'claude-haiku-5-5', label: 'Claude Haiku 5.5' },
  { provider: 'anthropic', model: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5' },
  // The four below are OpenAI-compatible hosts. The ids are the ones the shared registry lists (hostedTextModels.ts), none run with a real key yet.
  { provider: 'deepseek', model: 'deepseek-chat', label: 'DeepSeek Chat' },
  { provider: 'moonshot', model: 'kimi-k2-0905-preview', label: 'Kimi K2' },
  { provider: 'zai', model: 'glm-4.6', label: 'GLM 4.6' },
  { provider: 'zai', model: 'glm-4.5-air', label: 'GLM 4.5 Air' },
  { provider: 'dashscope', model: 'qwen-plus', label: 'Qwen Plus' },
  { provider: 'dashscope', model: 'qwen-flash', label: 'Qwen Flash' },
  { provider: 'dashscope', model: 'qwen3-max', label: 'Qwen3 Max' },
];

/** The stored choice: 'inherit' follows the default, 'embeddings' is the current Gemini embedding ranking, or a model. */
export type RankingSelection = 'inherit' | 'embeddings' | { provider: TextProviderId; model: string };

export type EffectiveRanking = { mode: 'model'; provider: TextProviderId; model: string } | { mode: 'embeddings' };

export const RANKING_DEFAULT_KEY = 'reference-ranking-default';

export const isOfferedRankingModel = (provider: string, model: string): boolean =>
  RANKING_MODELS.some((option) => option.provider === provider && option.model === model);

/** Validate a stored selection. Anything unknown is treated as 'inherit', so a bad value never blocks a batch. */
export const parseRankingSelection = (raw: unknown): RankingSelection => {
  if (raw === 'embeddings' || raw === 'inherit') return raw;
  if (raw && typeof raw === 'object') {
    const provider = (raw as { provider?: unknown }).provider;
    const saved = (raw as { model?: unknown }).model;
    // A choice saved for a model that has stopped follows it to its replacement (data/modelLifecycle.ts).
    const model = provider === 'gemini' && typeof saved === 'string' ? currentModelId(saved) : saved;
    if (typeof provider === 'string' && typeof model === 'string' && isOfferedRankingModel(provider, model)) {
      return { provider: provider as TextProviderId, model };
    }
  }
  return 'inherit';
};

/** Apply the default to a project's selection. With nothing set anywhere, ranking stays on embeddings (today's behaviour). */
export const resolveRanking = (projectSelection: RankingSelection | undefined, defaultSelection: RankingSelection | undefined): EffectiveRanking => {
  const chosen = projectSelection && projectSelection !== 'inherit' ? projectSelection : defaultSelection;
  if (!chosen || chosen === 'inherit' || chosen === 'embeddings') return { mode: 'embeddings' };
  return { mode: 'model', provider: chosen.provider, model: chosen.model };
};

export const readRankingDefault = (): RankingSelection => {
  if (typeof localStorage === 'undefined') return 'inherit';
  try {
    const raw = localStorage.getItem(RANKING_DEFAULT_KEY);
    return raw ? parseRankingSelection(JSON.parse(raw)) : 'inherit';
  } catch {
    return 'inherit';
  }
};

export const writeRankingDefault = (selection: RankingSelection): void => {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(RANKING_DEFAULT_KEY, JSON.stringify(selection));
  } catch {
    // Storage full or blocked: the choice still applies for this session through the component state.
  }
};

export const rankingSelectionToOptionValue = (selection: RankingSelection): string =>
  typeof selection === 'string' ? selection : `${selection.provider}:${selection.model}`;

export const rankingOptionValueToSelection = (value: string): RankingSelection => {
  if (value === 'inherit' || value === 'embeddings') return value;
  const [provider, ...rest] = value.split(':');
  return parseRankingSelection({ provider, model: rest.join(':') });
};

export const describeRankingSelection = (selection: RankingSelection): string => {
  if (selection === 'inherit' || selection === 'embeddings') return 'Gemini embeddings only';
  return RANKING_MODELS.find((option) => option.provider === selection.provider && option.model === selection.model)?.label ?? selection.model;
};

/** What the batch dialog says when a model ranks the references: one paid call per shot. Empty when the embedding ranking is used. */
export const rankingBatchWarning = (effective: EffectiveRanking, clipCount: number): string => {
  if (effective.mode !== 'model') return '';
  const label = RANKING_MODELS.find((option) => option.provider === effective.provider && option.model === effective.model)?.label ?? effective.model;
  return `Reference ranking uses ${label} (your ${TEXT_PROVIDER_LABELS[effective.provider]} key): one paid call for each of the ${clipCount} shot${clipCount === 1 ? '' : 's'}. Turn it off with "Ranking model" under "Continuity & context memory".`;
};
