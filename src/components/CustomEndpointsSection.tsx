import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { confirmAction } from '../services/appDialogs';
import {
  deleteEndpoint, endpointFormat, endpointMedia, endpointModels, ensureEndpointHostAllowed, fetchEndpointModels, isLocalHostName, readEndpointKey,
  readEndpoints, saveEndpoint, validateEndpointBaseUrl, type CustomEndpoint, type CustomEndpointModel,
} from '../services/customEndpoints';
import {
  ENDPOINT_FORMAT_LABELS, ENDPOINT_MEDIA, ENDPOINT_MEDIA_LABELS, ENDPOINT_PLACEHOLDERS, defaultJsonMapping,
  type EndpointFormat, type EndpointMapping, type EndpointMedia,
} from '../services/endpointMapping';
import { probeEndpoint, type EndpointProbeResult } from '../services/endpointRunner';
import { endpointFetch } from '../services/endpointTransport';
import { cleanVeoOptions, isVeoStudioOnline, type VeoStudioOptions } from '../services/veoStudioOnline';
import { localHttp } from '../services/localLlmService';
import { ENDPOINT_PRESETS, type EndpointPreset } from '../services/endpointPresets';
import type { ImportedEndpoint } from '../services/endpointImport';
import EndpointImportPanel from './EndpointImportPanel';
import { isEndpointAppDefault, makeEndpointModelAppDefault } from '../services/aiProviderDefaults';
import { hostedTextAlias } from '../services/hostedTextModels';

type Draft = {
  id?: string;
  media: EndpointMedia;
  format: EndpointFormat;
  label: string;
  baseUrl: string;
  apiKey: string;
  removeKey: boolean;
  modelsText: string;
  /** The model a picker should start with. Blank uses the first model of the list. */
  defaultModelId: string;
  voice: string;
  mapping: EndpointMapping;
  completeText: string;
  failureText: string;
  durationsText: string;
  /** VEO Studio's online API options (only shown for that address). */
  veo: VeoStudioOptions;
};

const parseModelLines = (text: string): CustomEndpointModel[] =>
  text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => {
    const [id, ...rest] = line.split('|');
    return { id: id.trim(), label: (rest.join('|').trim() || id.trim()) };
  });

const modelLinesText = (models: readonly CustomEndpointModel[]) => models.map((model) => (model.label && model.label !== model.id ? `${model.id} | ${model.label}` : model.id)).join('\n');

const listText = (values?: readonly (string | number)[]) => values?.join(', ') || '';
const parseList = (text: string) => text.split(',').map((value) => value.trim()).filter(Boolean);

const draftFor = (endpoint?: CustomEndpoint): Draft => {
  const media = endpoint ? endpointMedia(endpoint) : 'text';
  const mapping = endpoint?.mapping || defaultJsonMapping(media);
  return {
    id: endpoint?.id,
    media,
    format: endpoint ? endpointFormat(endpoint) : 'openai',
    label: endpoint?.label || '',
    baseUrl: endpoint?.baseUrl || '',
    apiKey: '',
    removeKey: false,
    modelsText: modelLinesText(endpoint?.models || []),
    defaultModelId: endpoint?.defaultModelId || '',
    voice: endpoint?.voice || '',
    mapping,
    completeText: listText(mapping.completeValues),
    failureText: listText(mapping.failureValues),
    durationsText: listText(mapping.durationOptions),
    veo: cleanVeoOptions(endpoint?.veo),
  };
};

const draftFromPreset = (preset: EndpointPreset): Draft => {
  const mapping = preset.mapping || defaultJsonMapping(preset.media);
  return {
    ...draftFor(), media: preset.media, format: preset.format, label: preset.label, baseUrl: preset.baseUrl, modelsText: preset.modelsText, voice: preset.voice || '', mapping,
    completeText: listText(mapping.completeValues), failureText: listText(mapping.failureValues), durationsText: listText(mapping.durationOptions),
  };
};

const draftFromImport = (imported: ImportedEndpoint): Draft => {
  const mapping = imported.mapping || defaultJsonMapping(imported.media);
  return {
    ...draftFor(), media: imported.media, format: imported.format, label: imported.label, baseUrl: imported.baseUrl, modelsText: modelLinesText(imported.models), voice: imported.voice, mapping,
    completeText: listText(mapping.completeValues), failureText: listText(mapping.failureValues), durationsText: listText(mapping.durationOptions),
  };
};

const draftMapping = (draft: Draft): EndpointMapping => ({
  ...draft.mapping,
  completeValues: parseList(draft.completeText),
  failureValues: parseList(draft.failureText),
  durationOptions: draft.media === 'video' && draft.durationsText.trim() ? parseList(draft.durationsText).map(Number) : undefined,
});

const URL_PLACEHOLDER: Record<EndpointFormat, string> = { openai: 'https://api.example.com/v1', json: 'http://127.0.0.1:8000' };

const FORMAT_HINTS: Record<EndpointMedia, string> = {
  text: 'OpenAI-compatible: POST chat/completions. The base URL is the API root, usually ending in /v1.',
  image: 'OpenAI-compatible: POST images/generations. It takes a prompt only (no reference pictures).',
  video: 'OpenAI-compatible: POST videos, then videos/{id} until it is done, then videos/{id}/content. It takes a prompt only.',
  audio: 'OpenAI-compatible: POST audio/speech with a voice name; the answer is the sound.',
};

/** Asks for the desktop's one-time approval of a new internet host before anything, a key included, is sent to it. */
const allowHost = async (baseUrl: string, label: string): Promise<string | null> => {
  const checked = validateEndpointBaseUrl(baseUrl);
  if (checked.ok === false) return checked.error;
  if (checked.local) return null;
  const allowed = await ensureEndpointHostAllowed(checked.host, label || checked.host);
  return allowed.ok ? null : allowed.error || 'Not allowed.';
};

const Result: React.FC<{ result: EndpointProbeResult | null }> = ({ result }) => (result
  ? <span className={`settings-provider__test-result settings-provider__test-result--${result.ok ? 'works' : 'rejected'}`} role="status">{result.message}</span>
  : null);

const EndpointCard: React.FC<{ endpoint: CustomEndpoint; onEdit: () => void; onRemoved: () => void }> = ({ endpoint, onEdit, onRemoved }) => {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<EndpointProbeResult | null>(null);
  const hasKey = Boolean(readEndpointKey(endpoint.id));
  const checked = validateEndpointBaseUrl(endpoint.baseUrl);
  const local = checked.ok && checked.local;
  const ready = hasKey || local;
  const veo = isVeoStudioOnline(endpoint);
  const models = endpointModels(endpoint);

  const test = async () => {
    setBusy(true);
    setResult(null);
    try {
      const refused = await allowHost(endpoint.baseUrl, endpoint.label);
      setResult(refused ? { ok: false, message: refused } : await probeEndpoint(
        { baseUrl: endpoint.baseUrl, format: endpointFormat(endpoint), media: endpointMedia(endpoint), mapping: endpoint.mapping, apiKey: readEndpointKey(endpoint.id) },
        { http: localHttp, fetchFn: endpointFetch },
      ));
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!await confirmAction(`Remove ${endpoint.label} and its saved key?`, { confirmLabel: 'Remove endpoint', danger: true })) return;
    deleteEndpoint(endpoint.id);
    onRemoved();
  };

  return (
    <div className={`settings-provider ${ready ? 'settings-provider--on' : ''}`} data-provider-id={endpoint.id}>
      <div className="settings-provider__head">
        <div className="settings-provider__name">
          <span className={`settings-provider__dot ${ready ? 'settings-provider__dot--on' : ''}`} aria-hidden="true" />
          <strong>{endpoint.label}</strong>
          <span className="pk-chip">{ENDPOINT_MEDIA_LABELS[endpointMedia(endpoint)]}</span>
          <span className="pk-chip">{veo ? 'VEO Studio online' : ENDPOINT_FORMAT_LABELS[endpointFormat(endpoint)]}</span>
          <span className={`pk-chip ${hasKey ? 'pk-chip--ok' : local ? '' : 'pk-chip--warn'}`}>{hasKey ? 'key saved' : 'no key'}</span>
        </div>
      </div>
      <p className="pk-hint settings-endpoint__where">{endpoint.baseUrl} · {models.map((model) => model.label).join(', ') || 'no models'}</p>
      {veo && <p className="pk-hint">{endpointMedia(endpoint) === 'text' ? 'VEO Studio has no text API, so nothing is offered from this endpoint. You can remove it.' : `The editor sends VEO Studio’s own requests to this address.${endpointMedia(endpoint) === 'audio' ? '' : endpointMedia(endpoint) === 'video' ? ' Start and end frames and reference pictures are uploaded with the request.' : ' Reference pictures are uploaded with the request.'}`}</p>}
      <div className="settings-provider__test">
        <button type="button" className="edit-text-btn edit-text-btn--outline" disabled={busy} onClick={() => { void test(); }} data-automation-id={`settings.endpoint.${endpoint.id}.test`}>{busy ? 'Testing…' : 'Test'}</button>
        <button type="button" className="edit-text-btn edit-text-btn--outline" onClick={onEdit}>Edit</button>
        <button type="button" className="edit-text-btn edit-text-btn--outline" onClick={() => { void remove(); }}>Remove</button>
        <Result result={result} />
      </div>
    </div>
  );
};

const MAPPING_FIELDS: Array<{ key: keyof EndpointMapping; label: string; placeholder: string; media?: 'text' | 'file' }> = [
  { key: 'textField', label: 'Field with the answer text', placeholder: 'choices.0.message.content', media: 'text' },
  { key: 'resultUrlField', label: 'Field with a link to the result', placeholder: 'data.0.url', media: 'file' },
  { key: 'base64Field', label: 'Field with the result as base64', placeholder: 'data.0.b64_json', media: 'file' },
  { key: 'errorField', label: 'Field with an error message', placeholder: 'error.message' },
  { key: 'jobIdField', label: 'Field with the job ID (queued jobs)', placeholder: 'id', media: 'file' },
  { key: 'statusField', label: 'Field with the job status', placeholder: 'status', media: 'file' },
  { key: 'statusPath', label: 'Status path', placeholder: 'jobs/{{jobId}}', media: 'file' },
  { key: 'downloadPath', label: 'Download path (when the answer has no link)', placeholder: 'jobs/{{jobId}}/download', media: 'file' },
  { key: 'authHeader', label: 'Key header', placeholder: 'Authorization' },
];

const NUMBER_FIELDS: Array<{ key: 'pollIntervalMs' | 'maxPolls' | 'requestTimeoutSec'; label: string; placeholder: string; scale: number }> = [
  { key: 'pollIntervalMs', label: 'Polling interval (seconds)', placeholder: '3', scale: 1000 },
  { key: 'maxPolls', label: 'Maximum status checks', placeholder: '120', scale: 1 },
  { key: 'requestTimeoutSec', label: 'Request timeout (seconds, 30 to 3600)', placeholder: '300', scale: 1 },
];

const EndpointForm: React.FC<{ initial: Draft; onClose: () => void; onSaved: (note: string) => void }> = ({ initial, onClose, onSaved }) => {
  const [draft, setDraft] = useState<Draft>(initial);
  const [message, setMessage] = useState<EndpointProbeResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [reveal, setReveal] = useState(false);
  // New pictures and clips start on a saved endpoint's model only when the app default is that endpoint, so say so and offer it (APP-1127).
  const kindForDefault = draft.media === 'image' || draft.media === 'video' ? draft.media : null;
  const [makeDefault, setMakeDefault] = useState(() => Boolean(initial.id && (initial.media === 'image' || initial.media === 'video') && isEndpointAppDefault(initial.media, initial.id)));
  const json = draft.format === 'json';
  const savedKey = draft.id ? Boolean(readEndpointKey(draft.id)) : false;
  const modelChoices = parseModelLines(draft.modelsText);
  const set = (patch: Partial<Draft>) => { setDraft((current) => ({ ...current, ...patch })); setMessage(null); };
  const setMapping = (patch: Partial<EndpointMapping>) => set({ mapping: { ...draft.mapping, ...patch } });
  const setVeo = (patch: Partial<VeoStudioOptions>) => set({ veo: { ...draft.veo, ...patch } });
  // A new type or format starts from that kind's own request template.
  const switchKind = (media: EndpointMedia, format: EndpointFormat) => {
    const mapping = defaultJsonMapping(media);
    set({ media, format, mapping, completeText: '', failureText: '', durationsText: '', defaultModelId: '' });
  };
  // The saved key is only used for the address it was saved with.
  const keyToUse = () => {
    if (draft.apiKey.trim()) return draft.apiKey.trim();
    if (!draft.id || draft.removeKey) return '';
    const before = readEndpoints().find((item) => item.id === draft.id);
    try { return before && new URL(before.baseUrl).origin === new URL(draft.baseUrl.trim()).origin ? readEndpointKey(draft.id) : ''; } catch { return ''; }
  };

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try { await action(); } finally { setBusy(false); }
  };
  const test = () => run(async () => {
    const refused = await allowHost(draft.baseUrl, draft.label);
    setMessage(refused ? { ok: false, message: refused } : await probeEndpoint(
      { baseUrl: draft.baseUrl, format: draft.format, media: draft.media, mapping: draft.mapping, apiKey: keyToUse() },
      { http: localHttp, fetchFn: endpointFetch },
    ));
  });
  const fetchModels = () => run(async () => {
    const refused = await allowHost(draft.baseUrl, draft.label);
    if (refused) { setMessage({ ok: false, message: refused }); return; }
    const checked = validateEndpointBaseUrl(draft.baseUrl);
    if (checked.ok === false) return;
    const result = await fetchEndpointModels({ baseUrl: checked.baseUrl, apiKey: keyToUse() }, endpointFetch);
    if (result.ok === false) { setMessage({ ok: false, message: result.error }); return; }
    setDraft((current) => ({ ...current, modelsText: modelLinesText(result.models), defaultModelId: '' }));
    setMessage({ ok: true, message: `${result.models.length} models found. Remove the lines you do not want.` });
  });
  const save = () => run(async () => {
    let models = parseModelLines(draft.modelsText);
    if (!models.length && json) models = [{ id: 'default', label: draft.label.trim() || 'default' }];
    if (!models.length) { setMessage({ ok: false, message: 'Add at least one model id (one per line), or use Fetch models.' }); return; }
    const refused = await allowHost(draft.baseUrl, draft.label);
    if (refused) { setMessage({ ok: false, message: refused }); return; }
    const result = saveEndpoint({
      id: draft.id, label: draft.label, baseUrl: draft.baseUrl, models, apiKey: draft.apiKey, removeKey: draft.removeKey,
      media: draft.media, format: draft.format, voice: draft.voice, ...(json ? { mapping: draftMapping(draft) } : {}),
      veo: draft.veo, defaultModelId: draft.defaultModelId || undefined,
    });
    if (result.ok === false) { setMessage({ ok: false, message: result.error }); return; }
    let defaultNote = '';
    if (makeDefault && kindForDefault) {
      const chosenId = result.endpoint.defaultModelId || endpointModels(result.endpoint)[0]?.id;
      const done = chosenId ? makeEndpointModelAppDefault(kindForDefault, hostedTextAlias(result.endpoint.id, chosenId)) : false;
      defaultNote = done ? ` New ${kindForDefault === 'image' ? 'pictures' : 'clips'} now start on this model.` : ' The model could not be made the default; choose it in Settings, Defaults.';
    }
    onSaved(`Saved ${result.endpoint.label}.${defaultNote}${result.keyDropped ? ' The address moved to another server, so the old key was forgotten. Edit it to enter the new key.' : ''}`);
  });

  const host = (() => { try { return new URL(draft.baseUrl.trim()).hostname; } catch { return ''; } })();
  const veoForm = !json && draft.media !== 'text' && isVeoStudioOnline({ baseUrl: draft.baseUrl.trim(), format: 'openai' });

  return (
    <div className="settings-provider settings-endpoint-form" data-testid="custom-endpoint-form">
      <div className="settings-provider__head"><div className="settings-provider__name"><strong>{draft.id ? `Edit ${initial.label}` : 'New endpoint'}</strong></div></div>
      <div className="settings-grid">
        <label className="pk-field"><span>Type</span>
          <select value={draft.media} onChange={(event) => switchKind(event.target.value as EndpointMedia, draft.format)} disabled={Boolean(draft.id)}>
            {ENDPOINT_MEDIA.map((media) => <option key={media} value={media}>{ENDPOINT_MEDIA_LABELS[media]}</option>)}
          </select>
        </label>
        <label className="pk-field"><span>Request format</span>
          <select value={draft.format} onChange={(event) => switchKind(draft.media, event.target.value as EndpointFormat)}>
            {(['openai', 'json'] as const).map((format) => <option key={format} value={format}>{ENDPOINT_FORMAT_LABELS[format]}</option>)}
          </select>
        </label>
        <label className="pk-field"><span>Name</span><input value={draft.label} maxLength={40} placeholder="My server" onChange={(event) => set({ label: event.target.value })} /></label>
        <label className="pk-field"><span>Base URL</span><input value={draft.baseUrl} placeholder={URL_PLACEHOLDER[draft.format]} spellCheck={false} onChange={(event) => set({ baseUrl: event.target.value })} /></label>
        <div className="pk-field settings-grid__wide"><span>API key</span>
          <span className="settings-provider__field">
            <input type={reveal ? 'text' : 'password'} autoComplete="off" spellCheck={false} aria-label="Endpoint API key" value={draft.apiKey} placeholder={savedKey ? 'Key saved (type to replace)' : 'Optional for a server on your own computer or network'} onChange={(event) => set({ apiKey: event.target.value, removeKey: false })} />
            <button type="button" className="settings-provider__eye" onClick={() => setReveal((value) => !value)} aria-label={reveal ? 'Hide the endpoint key' : 'Show the endpoint key'} aria-pressed={reveal}>{reveal ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}</button>
          </span>
          {savedKey && <label className="settings-check"><input type="checkbox" checked={draft.removeKey} onChange={(event) => set({ removeKey: event.target.checked, apiKey: '' })} /> Forget the saved key</label>}
        </div>
        {draft.media === 'audio' && <label className="pk-field settings-grid__wide"><span>Voice name (used when the page picks none)</span><input value={draft.voice} placeholder="alloy" onChange={(event) => set({ voice: event.target.value })} /></label>}
        {veoForm && draft.media === 'video' && (
          <>
            <label className="pk-field"><span>Quality (1080p is for Veo 3.1 Lite)</span>
              <select value={draft.veo.quality || '720p'} onChange={(event) => setVeo({ quality: event.target.value as VeoStudioOptions['quality'] })}>
                <option value="720p">720p (default)</option>
                <option value="1080p">1080p</option>
              </select>
            </label>
            <label className="settings-check settings-grid__wide"><input type="checkbox" checked={Boolean(draft.veo.autoRewrite)} onChange={(event) => setVeo({ autoRewrite: event.target.checked })} /> Reword a prompt the safety filter refuses, and try again</label>
          </>
        )}
        {veoForm && draft.media === 'image' && (!draft.modelsText.trim() || draft.modelsText.includes('nano-banana-2.1') || draft.defaultModelId === 'nano-banana-2.1') && (
          <label className="pk-field"><span>Thinking (Nano Banana 2.1 only)</span>
            <select value={draft.veo.thinking || ''} onChange={(event) => setVeo({ thinking: (event.target.value || undefined) as VeoStudioOptions['thinking'] })}>
              <option value="">Default (low)</option>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
            {draft.defaultModelId && draft.defaultModelId !== 'nano-banana-2.1' && (
              <small className="text-xs text-fg-subtle">Not sent for {draft.defaultModelId} — applies only when generating with nano-banana-2.1.</small>
            )}
          </label>
        )}
        {veoForm && draft.media === 'audio' && (
          <>
            <label className="pk-field"><span>Voice type</span>
              <select value={draft.veo.voiceType || ''} onChange={(event) => setVeo({ voiceType: (event.target.value || undefined) as VeoStudioOptions['voiceType'] })}>
                <option value="">Follows the voice</option>
                <option value="premium">Premium</option>
                <option value="global">Global</option>
                <option value="standard">Standard</option>
              </select>
            </label>
            {draft.veo.voiceType && draft.veo.voiceType !== 'premium' && (
              <label className="pk-field"><span>Speed (0.5 to 2)</span><input type="number" min="0.5" max="2" step="0.1" value={draft.veo.speed ?? ''} placeholder="1" onChange={(event) => setVeo({ speed: event.target.value === '' ? undefined : Number(event.target.value) })} /></label>
            )}
            {draft.veo.voiceType === 'premium' && (
              <label className="pk-field settings-grid__wide"><span>Instructions (premium voices, up to 400 characters)</span><textarea rows={2} maxLength={400} value={draft.veo.instructions || ''} onChange={(event) => setVeo({ instructions: event.target.value })} /></label>
            )}
          </>
        )}
        <label className="pk-field settings-grid__wide"><span>{json ? 'Models (optional, one per line, “id | name”)' : 'Models (one per line, “id | name”)'}</span><textarea rows={3} value={draft.modelsText} spellCheck={false} onChange={(event) => set({ modelsText: event.target.value })} /></label>
        {modelChoices.length > 1 && (
          <label className="pk-field"><span>Default model</span>
            <select value={modelChoices.some((model) => model.id === draft.defaultModelId) ? draft.defaultModelId : modelChoices[0].id} onChange={(event) => { set({ defaultModelId: event.target.value }); if (kindForDefault) setMakeDefault(true); }}>
              {modelChoices.map((model) => <option key={model.id} value={model.id}>{model.label}</option>)}
            </select>
          </label>
        )}
        {kindForDefault && (
          <label className="settings-check settings-grid__wide">
            <input type="checkbox" checked={makeDefault} onChange={(event) => setMakeDefault(event.target.checked)} data-testid="endpoint-make-default" />
            <span>Start new {kindForDefault === 'image' ? 'pictures' : 'clips'} on this model (sets Settings, Defaults to this endpoint). Without it, the Default model above only applies once Defaults is set to a custom endpoint.</span>
          </label>
        )}
      </div>
      {!json && <p className="pk-hint">{isVeoStudioOnline({ baseUrl: draft.baseUrl.trim() }) ? (draft.media === 'text' ? 'VEO Studio has no text API.' : 'VEO Studio’s online API: the editor sends its own requests and offers the models of this type.') : FORMAT_HINTS[draft.media]}</p>}
      {json && (
        <>
          <p className="pk-hint">Fill this from your server’s API documentation. Paths are added to the base URL. Placeholders: {ENDPOINT_PLACEHOLDERS.map((name) => `{{${name}}}`).join(', ')}. Field names are dot paths into the JSON answer; leave the result fields empty when the answer is the file itself.{draft.media !== 'text' && draft.media !== 'audio' ? ' Put {{imageBase64}} in the body if your server takes a start or reference picture.' : ''}</p>
          <div className="settings-grid">
            <label className="pk-field settings-grid__wide"><span>Submit path</span><input value={draft.mapping.submitPath} placeholder="generate" spellCheck={false} onChange={(event) => setMapping({ submitPath: event.target.value })} /></label>
            <label className="pk-field settings-grid__wide"><span>JSON request body</span><textarea rows={3} value={draft.mapping.requestBody} spellCheck={false} onChange={(event) => setMapping({ requestBody: event.target.value })} /></label>
            {MAPPING_FIELDS.filter((field) => !field.media || (field.media === 'text') === (draft.media === 'text')).map((field) => (
              <label className="pk-field" key={field.key}><span>{field.label}</span><input value={(draft.mapping[field.key] as string) || ''} placeholder={field.placeholder} spellCheck={false} onChange={(event) => setMapping({ [field.key]: event.target.value })} /></label>
            ))}
            {draft.media !== 'text' && (
              <>
                <label className="pk-field"><span>Complete statuses (comma-separated)</span><input value={draft.completeText} placeholder="complete, completed, succeeded, success" onChange={(event) => set({ completeText: event.target.value })} /></label>
                <label className="pk-field"><span>Failed statuses (comma-separated)</span><input value={draft.failureText} placeholder="failed, error, cancelled" onChange={(event) => set({ failureText: event.target.value })} /></label>
              </>
            )}
            {draft.media === 'video' && <label className="pk-field"><span>Clip lengths in seconds (comma-separated)</span><input value={draft.durationsText} placeholder="2, 3, 4, 5, 6, 8, 10" onChange={(event) => set({ durationsText: event.target.value })} /></label>}
            {NUMBER_FIELDS.filter((field) => draft.media !== 'text' || field.key === 'requestTimeoutSec').map((field) => (
              <label className="pk-field" key={field.key}><span>{field.label}</span><input type="number" min="0" value={draft.mapping[field.key] === undefined ? '' : draft.mapping[field.key]! / field.scale} placeholder={field.placeholder} onChange={(event) => setMapping({ [field.key]: event.target.value === '' ? undefined : Number(event.target.value) * field.scale })} /></label>
            ))}
          </div>
        </>
      )}
      {host && !isLocalHostName(host) && <p className="pk-hint">An address on the internet must use https. On the desktop you are asked once to allow {host} before the editor sends your key to it.</p>}
      <div className="settings-provider__test">
        <button type="button" className="edit-text-btn edit-text-btn--outline" disabled={busy || !draft.baseUrl.trim()} onClick={() => { void test(); }}>Test</button>
        {!json && <button type="button" className="edit-text-btn edit-text-btn--outline" disabled={busy || !draft.baseUrl.trim()} onClick={() => { void fetchModels(); }}>Fetch models</button>}
        <button type="button" className="edit-text-btn edit-text-btn--primary" disabled={busy} onClick={() => { void save(); }}>Save endpoint</button>
        <button type="button" className="edit-text-btn" onClick={onClose}>Cancel</button>
        <Result result={message} />
      </div>
    </div>
  );
};

type Props = {
  /** Called after an endpoint was saved or removed, so the page can refresh its model lists. */
  onChanged: () => void;
  /** The saved self-hosted video / VEO Studio connection, shown first. */
  mainConnection?: React.ReactNode;
};

/** Every self-hosted or user-added API, of any kind, as one list (APP-398). */
export const CustomEndpointsSection: React.FC<Props> = ({ onChanged, mainConnection }) => {
  const [editing, setEditing] = useState<Draft | null>(null);
  const [note, setNote] = useState('');
  const [importing, setImporting] = useState(false);
  const [, setRevision] = useState(0);
  const changed = () => { setRevision((value) => value + 1); onChanged(); };
  const endpoints = readEndpoints();

  return (
    <section className="pk-stack settings-endpoints" data-testid="custom-endpoints">
      <h4 className="settings-group__title settings-group__title--page">Custom endpoints <span className="pk-chip">{endpoints.length} added</span></h4>
      <p className="pk-hint">Your own or self-hosted APIs for text, images, video or voice. Add as many as you like; their models appear in the model pickers of Settings, Make Image, Make Video, the Bulk queue and the Voice page (Custom server). Project Hub and Node Space use only the main video connection. Each endpoint is saved as soon as you press Save endpoint.</p>
      <div className="settings__providers">
        {mainConnection}
        {endpoints.map((endpoint) => (editing?.id === endpoint.id
          ? <EndpointForm key={endpoint.id} initial={editing} onClose={() => setEditing(null)} onSaved={(text) => { setEditing(null); setNote(text); changed(); }} />
          : <EndpointCard key={endpoint.id} endpoint={endpoint} onEdit={() => { setNote(''); setEditing(draftFor(endpoint)); }} onRemoved={() => { setNote(`Removed ${endpoint.label}.`); changed(); }} />))}
        {editing && !editing.id && <EndpointForm initial={editing} onClose={() => { setEditing(null); setNote(''); }} onSaved={(text) => { setEditing(null); setNote(text); changed(); }} />}
        {importing && !editing && <EndpointImportPanel
          onClose={() => setImporting(false)}
          onImported={(imported, warning) => {
            setImporting(false);
            setEditing(draftFromImport(imported));
            setNote(`${warning ? `${warning} ` : ''}Imported ${imported.label}. Check the address first: your key will be sent to ${new URL(imported.baseUrl).host}. Then add the key, press Test and Save endpoint.`);
          }}
        />}
      </div>
      {note && <p className="pk-hint" role="status">{note}</p>}
      {!editing && !importing && (
        <div className="settings-endpoints__presets" data-testid="endpoint-presets">
          <span className="pk-hint">Quick add:</span>
          {ENDPOINT_MEDIA.map((media) => (
            <div key={media} className="settings-endpoints__preset-row">
              <span className="pk-hint">{ENDPOINT_MEDIA_LABELS[media]}</span>
              {ENDPOINT_PRESETS.filter((preset) => preset.media === media).map((preset) => <button key={preset.id} type="button" className="edit-text-btn edit-text-btn--outline" onClick={() => { setNote(preset.hint); setEditing(draftFromPreset(preset)); }} data-automation-id={`settings.endpoint.preset.${preset.id}`}>{preset.buttonLabel}</button>)}
            </div>
          ))}
        </div>
      )}
      {!editing && !importing && (
        <div className="settings-endpoints__preset-row">
          <button type="button" className="edit-text-btn edit-text-btn--outline settings-endpoints__add" onClick={() => { setNote(''); setEditing(draftFor()); }} data-automation-id="settings.endpoint.add">Add endpoint</button>
          <button type="button" className="edit-text-btn edit-text-btn--outline settings-endpoints__add" onClick={() => { setNote(''); setImporting(true); }} data-automation-id="settings.endpoint.import">Import</button>
        </div>
      )}
    </section>
  );
};

export default CustomEndpointsSection;
