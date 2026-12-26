import React, { useMemo, useState } from 'react';
import { ensureEndpointHostAllowed, fetchEndpointModels, saveEndpoint, validateEndpointBaseUrl, type CustomEndpointModel } from '../services/customEndpoints';
import { probeEndpoint } from '../services/endpointRunner';
import { endpointFetch } from '../services/endpointTransport';
import { ENDPOINT_PRESETS } from '../services/endpointPresets';
import { localHttp } from '../services/localLlmService';
import { setSavedPictureModel } from '../services/pictureCapableModels';
import { getModelProvider } from '../services/modelProviderRegistry';

/** Services with their own OpenAI-compatible address in the provider list. They normally have a key card under Connect; here only for a second key or another model. */
const HOSTED_STARTS: ReadonlyArray<{ id: string; label: string; baseUrl: string }> = (['deepseek', 'moonshot', 'dashscope', 'zai', 'xai', 'mistral', 'openrouter'] as const)
  .flatMap((id) => { const provider = getModelProvider(id); return provider?.baseUrl ? [{ id, label: provider.label, baseUrl: provider.baseUrl }] : []; });

const STARTS = [
  ...HOSTED_STARTS,
  ...ENDPOINT_PRESETS.filter((preset) => preset.media === 'text' && preset.format === 'openai' && !HOSTED_STARTS.some((start) => start.id === preset.id)).map((preset) => ({ id: preset.id, label: preset.buttonLabel, baseUrl: preset.baseUrl })),
];

/**
 * A short form for any service that speaks the OpenAI chat format (plan 107). It saves an ordinary custom endpoint, so the endpoint also shows
 * on the Custom endpoints tab and every list of endpoints: there is no second store. The first test message tells whether the address, key and
 * model work; until it succeeds nothing here claims the model is verified.
 */
export const AddCustomApi: React.FC<{ onSaved: (label: string) => void; onCancel: () => void }> = ({ onSaved, onCancel }) => {
  const [start, setStart] = useState('');
  const [label, setLabel] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [modelId, setModelId] = useState('');
  const [takesPictures, setTakesPictures] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const startOf = useMemo(() => new Map(STARTS.map((entry) => [entry.id, entry])), []);

  const choose = (id: string) => {
    setStart(id);
    const entry = startOf.get(id);
    if (entry) { setBaseUrl(entry.baseUrl); if (!label.trim()) setLabel(`My ${entry.label}`.slice(0, 40)); }
  };
  const allow = async (): Promise<string | null> => {
    const checked = validateEndpointBaseUrl(baseUrl);
    if (checked.ok === false) return checked.error;
    if (checked.local) return null;
    const allowed = await ensureEndpointHostAllowed(checked.host, label || checked.host);
    return allowed.ok ? null : allowed.error || 'Not allowed.';
  };
  const fetchModels = async () => {
    setBusy(true); setMessage(null);
    try {
      const refused = await allow();
      if (refused) { setMessage({ ok: false, text: refused }); return; }
      const checked = validateEndpointBaseUrl(baseUrl);
      if (checked.ok === false) return;
      const result = await fetchEndpointModels({ baseUrl: checked.baseUrl, apiKey: apiKey.trim() }, endpointFetch);
      if (result.ok === false) { setMessage({ ok: false, text: result.error }); return; }
      const first: CustomEndpointModel | undefined = result.models[0];
      if (first && !modelId.trim()) setModelId(first.id);
      setMessage({ ok: true, text: `${result.models.length} models found${first ? `; ${first.id} filled in. Replace it with the one you want.` : '.'}` });
    } finally { setBusy(false); }
  };
  const save = async (andTest: boolean) => {
    setBusy(true); setMessage(null);
    try {
      if (!modelId.trim()) { setMessage({ ok: false, text: 'Type a model id, or press Fetch models.' }); return; }
      const refused = await allow();
      if (refused) { setMessage({ ok: false, text: refused }); return; }
      const saved = saveEndpoint({ label, baseUrl, models: [{ id: modelId.trim(), label: modelId.trim() }], apiKey, media: 'text', format: 'openai' });
      if (saved.ok === false) { setMessage({ ok: false, text: saved.error }); return; }
      setSavedPictureModel(saved.endpoint.id, modelId.trim(), takesPictures);
      if (andTest) {
        const probe = await probeEndpoint({ baseUrl: saved.endpoint.baseUrl, format: 'openai', media: 'text', apiKey: apiKey.trim() }, { http: localHttp, fetchFn: endpointFetch });
        if (!probe.ok) { setMessage({ ok: false, text: `Saved ${saved.endpoint.label}, but the test failed: ${probe.message}` }); onSaved(saved.endpoint.label); return; }
      }
      onSaved(saved.endpoint.label);
    } finally { setBusy(false); }
  };

  return (
    <div className="settings-provider settings-endpoint-form" data-testid="add-custom-api">
      <div className="settings-provider__head"><div className="settings-provider__name"><strong>Add a custom API</strong></div></div>
      <p className="pk-hint">For any service that speaks the OpenAI chat format: DeepSeek, Kimi, Qwen, GLM, Grok, Mistral, Llama hosts such as Together, Groq or OpenRouter, or your own server. The key stays on this computer and is sent only to the address below.</p>
      <div className="settings-grid">
        <label className="pk-field"><span>Start from</span>
          <select value={start} onChange={(event) => choose(event.target.value)}>
            <option value="">Custom</option>
            {STARTS.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
          </select>
        </label>
        <label className="pk-field"><span>Name</span><input value={label} maxLength={40} onChange={(event) => setLabel(event.target.value)} placeholder="My Kimi" /></label>
        <label className="pk-field"><span>Base URL</span><input value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} placeholder="https://api.example.com/v1" /></label>
        <label className="pk-field"><span>API key</span><input type="password" autoComplete="off" value={apiKey} onChange={(event) => setApiKey(event.target.value)} /></label>
        <label className="pk-field"><span>Model id</span><input value={modelId} onChange={(event) => setModelId(event.target.value)} placeholder="the model's id from the service" /></label>
      </div>
      <label className="settings-check"><input type="checkbox" checked={takesPictures} onChange={(event) => setTakesPictures(event.target.checked)} /><span>This model can read pictures (offers it for Picture checks)</span></label>
      {message && <p className={`pk-alert ${message.ok ? 'pk-alert--info' : 'pk-alert--warn'}`} role="status">{message.text}</p>}
      <div className="pk-actions">
        <button type="button" className="btn-primary" disabled={busy} onClick={() => { void save(false); }}>Save</button>
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => { void save(true); }}>Save and test</button>
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => { void fetchModels(); }}>Fetch models</button>
        <button type="button" className="btn-secondary" disabled={busy} onClick={onCancel}>Cancel</button>
      </div>
      <p className="pk-hint">A new model shows as not verified until a real request succeeds.</p>
    </div>
  );
};

export default AddCustomApi;
