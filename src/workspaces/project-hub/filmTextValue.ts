import type { PipelineTextProviderId, PipelineTextSelection } from '../../services/pipelineTextService.ts';

/** The Setup choice of "Pipeline text for this film" as a select value, and back (plan 107). `global` means follow the Models choice. */
export const FILM_TEXT_GLOBAL = 'global';

const PLAIN: readonly PipelineTextProviderId[] = ['gemini-api', 'codex-agent', 'claude-code-agent', 'gemini-cli-agent'];

export const filmTextValue = (selection: PipelineTextSelection | null | undefined): string => {
  if (!selection) return FILM_TEXT_GLOBAL;
  if (selection.providerId === 'local-server') {
    if (selection.remoteProviderId) return `api:${selection.remoteProviderId}:${selection.modelId || ''}`;
    return `local:${selection.modelId || ''}`;
  }
  return selection.providerId;
};

export const filmTextSelection = (value: string): PipelineTextSelection | null => {
  if (!value || value === FILM_TEXT_GLOBAL) return null;
  if ((PLAIN as readonly string[]).includes(value)) return { providerId: value as PipelineTextProviderId };
  const api = /^api:([^:]+):(.+)$/.exec(value);
  if (api) return { providerId: 'local-server', remoteProviderId: api[1], modelId: api[2] };
  const local = /^local:(.*)$/.exec(value);
  if (local) return { providerId: 'local-server', ...(local[1] ? { modelId: local[1] } : {}) };
  return null;
};
