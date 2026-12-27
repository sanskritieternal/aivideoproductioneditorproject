import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { BUILT_IN_AGENTS } from '../services/agentRegistry';
import { isLocalAgentsAvailable, listLocalAgents, type LocalAgentInfo } from '../services/localAgentsService';
import { getLocalLlmConfig, listLocalModels, probeLocalServer, type LocalLlmModel } from '../services/localLlmService';
import { getPictureCheckSelection, setPictureCheckSelection } from '../services/pictureCheckProvider';
import { setPipelineTextSelection, getPipelineTextSelection } from '../services/pipelineTextService';
import { modelChoiceVersion, subscribeModelChoice } from '../services/modelChoiceEvents';

/**
 * The connections that are not rows of the model registry: Gemini with its key, the signed-in agents (Claude Code, Codex, Gemini CLI)
 * and the models installed on this computer. Each row says what it can do and sets the job with one button, through the same stored
 * choice as every other row on the Models page (plan 107).
 */
export const ModelsConnectionsList: React.FC<{ geminiKeySaved: boolean }> = ({ geminiKeySaved }) => {
  useSyncExternalStore(subscribeModelChoice, modelChoiceVersion, modelChoiceVersion);
  const text = getPipelineTextSelection();
  const picture = getPictureCheckSelection();
  const [agents, setAgents] = useState<LocalAgentInfo[]>([]);
  const [local, setLocal] = useState<{ online: boolean; provider: string; models: LocalLlmModel[] }>({ online: false, provider: '', models: [] });

  useEffect(() => {
    let live = true;
    if (isLocalAgentsAvailable()) void listLocalAgents().then((list) => { if (live) setAgents(list); });
    const config = getLocalLlmConfig();
    // A hosted model for text keeps its address in these settings: it is not a local server, so do not ask it as one.
    if (config.remoteProviderId) { setLocal({ online: false, provider: config.provider, models: [] }); return () => { live = false; }; }
    void probeLocalServer(config.provider, config.baseUrl).then(async (status) => {
      if (!live) return;
      if (!status.online) { setLocal({ online: false, provider: config.provider, models: [] }); return; }
      const models = await listLocalModels(config.provider, config.baseUrl).catch(() => []);
      if (live) setLocal({ online: true, provider: config.provider, models });
    }).catch(() => { if (live) setLocal({ online: false, provider: config.provider, models: [] }); });
    return () => { live = false; };
  }, []);

  const textIs = (providerId: string, modelId?: string) => text.providerId === providerId && (modelId === undefined || text.modelId === modelId) && !text.remoteProviderId;
  const row = (key: string, title: string, via: string, state: React.ReactNode, can: { text: boolean; pictures: boolean }, usedText: boolean, usedPicture: boolean, setText: () => void, setPicture: () => void, disabledReason = '') => (
    <div className="model-capability-row models-panel__row" key={key} data-connection={key}>
      <div className="model-capability-row__title"><strong>{title}</strong><span>{via}</span></div>
      <div className="model-capability-row__state">{state}<span>{[can.text ? 'text' : '', can.pictures ? 'pictures' : ''].filter(Boolean).join(', ')}</span></div>
      <div className="models-panel__actions">
        {can.text && (usedText ? <span className="model-capability-status">Used for pipeline text</span> : <button type="button" className="btn-secondary" disabled={Boolean(disabledReason)} title={disabledReason} onClick={setText}>Use for pipeline text</button>)}
        {can.pictures && (usedPicture ? <span className="model-capability-status">Used for picture checks</span> : <button type="button" className="btn-secondary" disabled={Boolean(disabledReason)} title={disabledReason} onClick={setPicture}>Use for picture checks</button>)}
        {disabledReason && <small>{disabledReason}</small>}
      </div>
    </div>
  );

  return (
    <div data-testid="models-connections">
      <section className="models-panel__group" data-provider-id="builtin">
        <h4>Gemini <small>API key</small></h4>
        {row('gemini', 'Gemini', 'Gemini API', <span className={`model-capability-status ${geminiKeySaved ? '' : ''}`}>{geminiKeySaved ? 'Key saved' : 'No key saved'}</span>, { text: true, pictures: true },
          text.providerId === 'gemini-api', picture.providerId === 'gemini',
          () => setPipelineTextSelection({ providerId: 'gemini-api' }), () => setPictureCheckSelection({ providerId: 'gemini' }), geminiKeySaved ? '' : 'Add a Gemini key in Connect first')}
      </section>
      <section className="models-panel__group" data-provider-id="agents">
        <h4>Sign-in agents <small>no API key</small></h4>
        {BUILT_IN_AGENTS.map((entry) => {
          const info = agents.find((agent) => agent.id === entry.id);
          const signedIn = info?.installed && info.login === 'signed-in';
          const reason = !isLocalAgentsAvailable() ? 'Works in the desktop app only' : !info?.installed ? 'Not installed on this computer' : '';
          return row(entry.id, entry.label, 'sign-in', <span className={`model-capability-status`}>{!info?.installed ? 'Not installed' : signedIn ? 'Signed in' : info.login === 'likely' ? 'Sign-in likely' : 'Sign-in unknown'}</span>,
            { text: entry.jobs.text, pictures: entry.jobs.pictures },
            Boolean(entry.textProviderId) && textIs(entry.textProviderId!), entry.id === 'claude-code' && picture.providerId === 'claude-code',
            () => setPipelineTextSelection({ providerId: entry.textProviderId! }), () => setPictureCheckSelection({ providerId: 'claude-code' }), reason);
        })}
      </section>
      <section className="models-panel__group" data-provider-id="local">
        <h4>On this computer <small>{local.provider || 'local server'}</small></h4>
        {!local.online && <p className="model-capability-panel__intro">No local server answers. Start Ollama or LM Studio (see On this computer), then reopen this page.</p>}
        {local.online && local.models.length === 0 && <p className="model-capability-panel__intro">The server is running but has no models installed yet.</p>}
        {local.models.map((model) => row(`local:${model.id}`, model.id, local.provider, <span className="model-capability-status">Installed{model.parameterSize ? ` · ${model.parameterSize}` : ''}</span>,
          { text: true, pictures: false },
          text.providerId === 'local-server' && !text.remoteProviderId && text.modelId === model.id, false,
          () => setPipelineTextSelection({ providerId: 'local-server', modelId: model.id }), () => undefined))}
      </section>
    </div>
  );
};

export default ModelsConnectionsList;
