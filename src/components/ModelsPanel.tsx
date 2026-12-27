import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { ModelMediaKind } from '../services/modelCapabilityRegistry';
import { getModelRoutes, getModelProvider, listModelProviders, normalizeProviderId } from '../services/modelProviderRegistry';
import { groupModelItems, listModels, setModelEnabled, type ModelListItem } from '../services/modelPrefs';
import { useModelPrefs } from './ModelPicker';
import { AddModelPanel } from './AddModelPanel';
import { ModelEvidenceDetails } from './ModelEvidenceDetails';
import { buildIdPairs, clearReplaced, markReplaced, readReplacements, rewriteStoredChoices } from '../services/modelReplacements';
import { getProvidersWithSavedKey } from '../services/modelProviderRegistry';
import { registerCustomEndpoints, resolveTextTarget, subscribeCustomEndpoints } from '../services/customEndpoints';
import { getPipelineTextSelection, setPipelineTextSelection } from '../services/pipelineTextService';
import { getPictureCheckSelection, setPictureCheckSelection } from '../services/pictureCheckProvider';
import { modelReadsPictures } from '../services/pictureCapableModels';
import { getModelTestResult, runModelTest, type ModelTestJob } from '../services/modelTest';
import { modelChoiceVersion, subscribeModelChoice } from '../services/modelChoiceEvents';
import { ModelsInUse } from './ModelsInUse';
import { AddCustomApi } from './AddCustomApi';
import { ModelsConnectionsList } from './ModelsConnectionsList';

type MediaTab = 'all' | 'text' | 'image' | 'video' | 'audio' | 'other';

const TAB_LABELS: Record<MediaTab, string> = {
  all: 'All', text: 'Text', image: 'Image', video: 'Video', audio: 'Voice & audio', other: 'World & 3D',
};

const TAB_MEDIA: Record<Exclude<MediaTab, 'all'>, readonly ModelMediaKind[]> = {
  text: ['text'], image: ['image'], video: ['video'], audio: ['voice', 'music', 'sound', 'transcription'], other: ['world', '3d'],
};

type ModelsPanelProps = {
  /** Provider ids with a saved key or finished setup. */
  configuredProviders: ReadonlySet<string>;
  /** Models chosen as the default for image and video (the settings ids), so the page can mark them. */
  defaults?: { image?: string; video?: string };
  /** Called when the user makes a model the default. Only offered for image and video. */
  onMakeDefault?: (media: 'image' | 'video', settingsId: string, providerId: string) => void;
  /** Whether a provider can be the default for that media kind (the default lists are limited). */
  canMakeDefault?: (media: 'image' | 'video', providerId: string) => boolean;
};

/**
 * The Models page: every registered provider and model in one place, with what
 * each needs, whether its output was ever verified, and a switch that hides it
 * from every picker. Reads the shared registry, so a model added there (in code
 * or as a custom endpoint) shows up here without any change to this page.
 */
export const ModelsPanel: React.FC<ModelsPanelProps> = ({ configuredProviders: configuredFromSettings, defaults, onMakeDefault, canMakeDefault }) => {
  const prefs = useModelPrefs();
  const [rev, setRev] = useState(0);
  useEffect(() => { registerCustomEndpoints(); return subscribeCustomEndpoints(() => setRev((value) => value + 1)); }, []);
  // Settings knows the keys saved on its key cards; custom endpoints are read from storage.
  const configuredProviders = useMemo(() => new Set([...configuredFromSettings, ...getProvidersWithSavedKey()]), [configuredFromSettings, rev]);
  useSyncExternalStore(subscribeModelChoice, modelChoiceVersion, modelChoiceVersion);
  const [replacing, setReplacing] = useState<string | null>(null);
  const [newerKey, setNewerKey] = useState('');
  const [note, setNote] = useState('');
  const replacements = useMemo(() => readReplacements(), [rev, prefs]);
  const [tab, setTab] = useState<MediaTab>('all');
  const [query, setQuery] = useState('');
  const [providerFilter, setProviderFilter] = useState('');
  const [showOff, setShowOff] = useState(true);
  const [addingApi, setAddingApi] = useState(false);

  const all = useMemo(
    () => listModels({ configuredProviders, prefs, includeDisabled: true }),
    [configuredProviders, prefs],
  );
  const counts = useMemo(() => {
    const byProvider = new Map<string, number>();
    for (const item of all) byProvider.set(item.providerId, (byProvider.get(item.providerId) || 0) + 1);
    return byProvider;
  }, [all]);

  const needle = query.trim().toLowerCase();
  const visible = all.filter((item) => {
    if (tab !== 'all' && !TAB_MEDIA[tab].includes(item.record.media)) return false;
    if (providerFilter && item.providerId !== providerFilter) return false;
    if (!showOff && !item.enabled) return false;
    if (!needle) return true;
    return `${item.label} ${item.providerLabel} ${item.record.tasks.join(' ')} ${item.record.key}`.toLowerCase().includes(needle);
  });
  const groups = groupModelItems(visible);
  const offCount = all.filter((item) => !item.enabled).length;
  const providers = listModelProviders();

  const modelIdOf = (item: ModelListItem) => {
    const alias = item.record.aliases.settings?.[0] || '';
    return alias.startsWith(`${item.providerId}/`) ? alias.slice(item.providerId.length + 1) : alias;
  };
  // One stored choice for each job, written here and nowhere else (Agents and Local AI only show it).
  const useForText = (item: ModelListItem) => { setPipelineTextSelection({ providerId: 'local-server', modelId: modelIdOf(item), remoteProviderId: item.providerId }); };
  const useForPictures = (item: ModelListItem) => { setPictureCheckSelection({ providerId: 'api', remoteProviderId: item.providerId, modelId: modelIdOf(item) }); };

  const applyNewer = (old: ModelListItem) => {
    const newer = all.find((item) => item.record.key === newerKey);
    if (!newer) { setNote('Pick the newer model first.'); return; }
    const marked = markReplaced(old.record.key, newer.record.key);
    if (marked.ok === false) { setNote(marked.error); return; }
    setModelEnabled(old.record.key, false);
    const moved = rewriteStoredChoices(buildIdPairs(old.record, newer.record));
    setNote(`${old.label} is replaced by ${newer.label}. ${moved.changed} saved choice${moved.changed === 1 ? '' : 's'} moved. Projects that saved ${old.label} keep working.`);
    setReplacing(null); setNewerKey(''); setRev((value) => value + 1);
  };

  // One tiny request to the model itself; the result is kept so the row says "Worked on …" or why it failed.
  const [testing, setTesting] = useState<string | null>(null);
  const runTest = async (providerId: string, modelId: string, job: ModelTestJob) => {
    setTesting(`${providerId}|${modelId}|${job}`);
    try { await runModelTest(providerId, modelId, job); } finally { setTesting(null); }
  };
  const renderTest = (providerId: string, modelId: string, job: ModelTestJob, label: string, noKey: boolean) => {
    const busy = testing === `${providerId}|${modelId}|${job}`;
    const last = getModelTestResult(providerId, modelId, job);
    return (
      <>
        <button type="button" className="btn-secondary" disabled={noKey || testing !== null} title={noKey ? 'Add an API key first' : 'Sends one tiny request with your own key'} onClick={() => { void runTest(providerId, modelId, job); }}>{busy ? 'Testing…' : label}</button>
        {last && (
          <span className="model-capability-status" data-testid="model-test-result" data-test-ok={last.ok ? 'true' : 'false'} title={last.note}>
            {last.ok ? `${job === 'picture' ? 'Pictures' : 'Text'} worked ${last.at.slice(0, 10)} (${(last.ms / 1000).toFixed(1)} s)` : `${job === 'picture' ? 'Pictures' : 'Text'} test failed: ${last.note}`}
          </span>
        )}
      </>
    );
  };

  const renderRow = (item: ModelListItem) => {
    const { record } = item;
    const media = record.media;
    const settingsId = record.aliases.settings?.[0] || (media === 'image' ? record.aliases['image-workspace']?.[0] : media === 'video' ? record.aliases['video-workspace']?.[0] : undefined);
    const isDefault = (media === 'image' && defaults?.image === settingsId) || (media === 'video' && defaults?.video === settingsId);
    const canDefault = (media === 'image' || media === 'video') && Boolean(settingsId) && Boolean(onMakeDefault) && item.enabled
      && (canMakeDefault?.(media as 'image' | 'video', item.providerId) ?? true);
    const routes = getModelRoutes(record);
    return (
      <div
        className="model-capability-row models-panel__row"
        key={record.key}
        data-model-key={record.key}
        data-output-gate={item.gate}
        data-runtime-availability={item.availability}
        data-has-evidence={record.evidence ? 'true' : 'false'}
        data-enabled={item.enabled ? 'true' : 'false'}
      >
        <div className="model-capability-row__title">
          <strong>{item.label}{isDefault ? ' · default' : ''}</strong>
          <span>{record.media}</span>
        </div>
        <div className="model-capability-row__meta"><span>{record.tasks.join(', ')}</span><span>{record.entryPoints.join(', ')}</span></div>
        <div className="model-capability-row__state">
          <span className="model-capability-status">{item.gateLabel}</span>
          <span>{item.availabilityLabel}</span>
          {routes.length > 1 && <span>{routes.length} routes: {routes.map((route) => getModelProvider(route.providerId)?.label || route.providerId).join(', ')}</span>}
        </div>
        {record.evidence && <div className="model-capability-row__meta"><span>Checked {record.evidence.checkedAt} · {record.evidence.entryPoint}</span><span>{record.evidence.artifactChecks.join(', ')}</span></div>}
        <ModelEvidenceDetails record={record} />
        {record.notes && <div className="model-capability-row__meta"><span>{record.notes}</span></div>}
        <div className="models-panel__actions">
          <label className="settings-check">
            <input type="checkbox" checked={item.enabled} onChange={(event) => setModelEnabled(record.key, event.target.checked)} aria-label={`Show ${item.label} in pickers`} />
            <span>Show in pickers</span>
          </label>
          {media === 'text' && item.enabled && resolveTextTarget(item.providerId) && (() => {
            const target = resolveTextTarget(item.providerId)!;
            const noKey = !target.apiKey && !target.local;
            const text = getPipelineTextSelection();
            const picture = getPictureCheckSelection();
            const id = modelIdOf(item);
            const usedText = text.providerId === 'local-server' && text.remoteProviderId === item.providerId && text.modelId === id;
            const usedPicture = picture.providerId === 'api' && picture.remoteProviderId === item.providerId && picture.modelId === id;
            const reads = modelReadsPictures(item.providerId, id);
            return (
              <>
                {usedText ? <span className="model-capability-status">Used for pipeline text</span> : <button type="button" className="btn-secondary" disabled={noKey} title={noKey ? `Add an API key for ${target.label} first` : undefined} onClick={() => useForText(item)}>Use for pipeline text</button>}
                {reads && (usedPicture ? <span className="model-capability-status">Used for picture checks</span> : <button type="button" className="btn-secondary" disabled={noKey} title={noKey ? `Add an API key for ${target.label} first` : undefined} onClick={() => useForPictures(item)}>Use for picture checks</button>)}
                {noKey && <small>Add an API key first</small>}
                {renderTest(item.providerId, id, 'text', 'Test text', noKey)}
                {reads && renderTest(item.providerId, id, 'picture', 'Test pictures', noKey)}
              </>
            );
          })()}
          {replacements[record.key] && (
            <>
              <span className="model-capability-status">Replaced by {all.find((entry) => entry.record.key === replacements[record.key].by)?.label || replacements[record.key].by}</span>
              <button type="button" className="btn-secondary" onClick={() => { clearReplaced(record.key); setModelEnabled(record.key, true); setRev((value) => value + 1); }}>Undo</button>
            </>
          )}
          {!replacements[record.key] && replacing !== record.key && <button type="button" className="btn-secondary" onClick={() => { setReplacing(record.key); setNewerKey(''); setNote(''); }}>Newer version…</button>}
          {replacing === record.key && (
            <>
              <select value={newerKey} aria-label={`Newer version of ${item.label}`} onChange={(event) => setNewerKey(event.target.value)}>
                <option value="">Choose the newer model</option>
                {all.filter((entry) => entry.record.media === media && entry.record.key !== record.key && !replacements[entry.record.key]).map((entry) => <option key={entry.record.key} value={entry.record.key}>{entry.label} ({entry.providerLabel})</option>)}
              </select>
              <button type="button" className="btn-primary" onClick={() => applyNewer(item)}>Replace</button>
              <button type="button" className="btn-secondary" onClick={() => setReplacing(null)}>Cancel</button>
            </>
          )}
          {canDefault && !isDefault && (
            <button type="button" className="btn-secondary" onClick={() => onMakeDefault!(media as 'image' | 'video', settingsId!, normalizeProviderId(record.availability.providerSetting || record.provider))}>Make default</button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="models-panel" data-testid="models-panel">
      <p className="model-capability-panel__intro">
        Every model the Studio knows, in one list. “Show in pickers” hides a model from the model dropdowns (it never deletes it, and a project that already uses it keeps working).
        Configuration means a route can be tried; only “Live output verified” means the output was seen working.
      </p>
      <details className="models-panel__providers" data-testid="add-model-details">
        <summary>Add or update a model <small>new versions: Claude Opus 5.6, Seedance 3…</small></summary>
        <AddModelPanel onChanged={() => setRev((value) => value + 1)} />
      </details>
      {note && <p className="model-capability-panel__intro" role="status" data-testid="models-panel-note">{note}</p>}
      <ModelsInUse variant="cards" />
      <div className="pk-actions">
        <button type="button" className="btn-primary" onClick={() => setAddingApi((open) => !open)} aria-expanded={addingApi}>{addingApi ? 'Close' : 'Add custom API'}</button>
      </div>
      {addingApi && <AddCustomApi onCancel={() => setAddingApi(false)} onSaved={(saved) => { setAddingApi(false); setRev((value) => value + 1); setNote(`Saved ${saved}. Its model is in the list below with the Use for buttons.`); }} />}
      <p className="model-capability-panel__intro">The model chosen for a job is the one used. If it fails, the task says so: the Studio never switches provider or billing by itself. Choose with the buttons on each model below; Agents and On this computer only show the choice.</p>
      <ModelsConnectionsList geminiKeySaved={configuredProviders.has('gemini') || Boolean(typeof localStorage !== 'undefined' && localStorage.getItem('gemini_api_key'))} />
      <details className="models-panel__providers">
        <summary>Providers <small>{providers.length} registered</small></summary>
        <div className="model-capability-panel__list">
          {providers.map((provider) => {
            const keyState = provider.keyStorage ? (configuredProviders.has(provider.id) ? 'Key saved' : 'No key saved') : provider.kind === 'local' || provider.kind === 'agent' ? (configuredProviders.has(provider.id) ? 'Set up' : 'Needs local setup') : '';
            return (
              <div className="model-capability-row" key={provider.id} data-provider-id={provider.id}>
                <div className="model-capability-row__title"><strong>{provider.label}</strong><span>{provider.kind}</span></div>
                <div className="model-capability-row__meta"><span>{provider.media.join(', ')}</span><span>{counts.get(provider.id) || 0} models</span></div>
                <div className="model-capability-row__state"><span>{provider.status === 'planned' ? 'Planned: no model runs through it yet' : 'Integrated'}</span>{keyState && <span>{keyState}</span>}</div>
                {provider.notes && <div className="model-capability-row__meta"><span>{provider.notes}</span></div>}
              </div>
            );
          })}
        </div>
      </details>
      <div className="models-panel__filters">
        <div className="models-panel__tabs" role="tablist" aria-label="Model kind">
          {(Object.keys(TAB_LABELS) as MediaTab[]).map((key) => (
            <button key={key} type="button" role="tab" aria-selected={tab === key} className={`btn-secondary${tab === key ? ' is-active' : ''}`} onClick={() => setTab(key)}>{TAB_LABELS[key]}</button>
          ))}
        </div>
        <input type="search" value={query} placeholder="Search models" aria-label="Search models" onChange={(event) => setQuery(event.target.value)} />
        <select value={providerFilter} aria-label="Provider" onChange={(event) => setProviderFilter(event.target.value)}>
          <option value="">All providers</option>
          {[...counts.keys()].sort().map((id) => <option key={id} value={id}>{getModelProvider(id)?.label || id}</option>)}
        </select>
        <label className="settings-check"><input type="checkbox" checked={showOff} onChange={(event) => setShowOff(event.target.checked)} /><span>Include switched-off ({offCount})</span></label>
      </div>
      <p className="model-capability-panel__intro" data-testid="models-panel-count">{visible.length} of {all.length} models shown</p>
      <div className="model-capability-panel__list models-panel__list">
        {groups.length === 0 && <p className="model-capability-panel__intro">No model matches.</p>}
        {groups.map((group) => (
          <section key={group.providerId} className="models-panel__group" data-provider-id={group.providerId}>
            <h4>{group.providerLabel} <small>{group.items.length}</small></h4>
            {group.items.map(renderRow)}
          </section>
        ))}
      </div>
    </div>
  );
};

export default ModelsPanel;
