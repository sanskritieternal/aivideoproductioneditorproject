import React, { useMemo, useSyncExternalStore } from 'react';
import type { StoryBible } from '../../types';
import { getPipelineTextAvailability, getPipelineTextSelection, describePipelineTextSelection, type PipelineTextSelection } from '../../services/pipelineTextService';
import { getProvidersWithSavedKey } from '../../services/modelProviderRegistry';
import { resolveTextTarget } from '../../services/customEndpoints';
import { listModels } from '../../services/modelPrefs';
import { modelChoiceVersion, subscribeModelChoice } from '../../services/modelChoiceEvents';
import { FILM_TEXT_GLOBAL, filmTextSelection, filmTextValue } from './filmTextValue';

type Option = { value: string; label: string };

/**
 * "Pipeline text for this film" on Setup: follow the global choice from AI providers, Models, or give this film its own model (plan 107).
 * Only connections that are ready are offered, plus the film's current choice even if it has stopped being ready, so it is never hidden.
 */
export const FilmTextChoice: React.FC<{ storyBible: StoryBible; updateBible: (patch: Partial<StoryBible>) => void }> = ({ storyBible, updateBible }) => {
  useSyncExternalStore(subscribeModelChoice, modelChoiceVersion, modelChoiceVersion);
  const override = storyBible.pipelineTextOverride?.enabled ? storyBible.pipelineTextOverride.selection : null;
  const current = filmTextValue(override);
  const options = useMemo(() => {
    const list: Option[] = [];
    const add = (selection: PipelineTextSelection, label: string) => { if (getPipelineTextAvailability(selection).available) list.push({ value: filmTextValue(selection), label }); };
    add({ providerId: 'gemini-api' }, 'Gemini API');
    add({ providerId: 'claude-code-agent' }, 'Claude Code (sign-in)');
    add({ providerId: 'codex-agent' }, 'Codex (sign-in)');
    add({ providerId: 'gemini-cli-agent' }, 'Gemini CLI (sign-in)');
    const configured = new Set(getProvidersWithSavedKey());
    for (const item of listModels({ media: 'text', configuredProviders: configured })) {
      const target = resolveTextTarget(item.providerId);
      if (!target || (!target.apiKey && !target.local)) continue;
      const alias = item.record.aliases.settings?.[0] || '';
      const modelId = alias.startsWith(`${item.providerId}/`) ? alias.slice(item.providerId.length + 1) : alias;
      if (modelId) list.push({ value: filmTextValue({ providerId: 'local-server', remoteProviderId: item.providerId, modelId }), label: `${item.providerLabel} · ${item.label}` });
    }
    return list;
  // The options depend on saved keys, which only change while Settings is open.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const shown = current !== FILM_TEXT_GLOBAL && !options.some((option) => option.value === current) && override
    ? [{ value: current, label: `${describePipelineTextSelection(override)} (not ready)` }, ...options]
    : options;
  return (
    <>
      <select
        className="rounded-md border border-line bg-panel px-2 py-1 text-xs text-fg"
        aria-label="Pipeline text for this film"
        value={current}
        onChange={(event) => {
          const selection = filmTextSelection(event.target.value);
          updateBible({ pipelineTextOverride: selection ? { enabled: true, selection } : undefined });
        }}
      >
        <option value={FILM_TEXT_GLOBAL}>Follow the global choice: {describePipelineTextSelection(getPipelineTextSelection())}</option>
        {shown.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
      <span className="text-xs text-fg-muted">The global choice is set in Settings, AI providers, Models.</span>
    </>
  );
};

export default FilmTextChoice;
