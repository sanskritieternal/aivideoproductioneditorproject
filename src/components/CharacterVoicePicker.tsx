// The voice of one character, chosen on the Character Sheet (plan 55 stage 2): any of the engines of the Voice page, that engine's own
// list of voices, a test line, and what is missing before it can speak. It edits the character's locked voice (ReferenceItem.voiceProfile),
// the same record the Voice page and Filming read. Voice lists load when asked: nothing is fetched while the sheet is only looked at.
import React, { useMemo, useRef, useState } from 'react';
import { describeProfile, profileSettings, profileUnusableReason, VOICE_PROFILE_ENGINES, type CharacterVoiceProfile } from '../services/characterVoice';
import { engineProblem, switchEngine, withModel, withVoice, type PickerEngine, type VoiceEnvironment } from '../services/characterVoicePicker';
import {
  GEMINI_ALL_VOICES, VOICE_ENGINE_LABELS, VOICE_ENGINE_NOTES, customVoiceProblem, edgeVoiceShortLabel, engineIsPaid, fetchEdgeVoices, fetchServerVoices, fetchWindowsVoices,
  filterEdgeVoices, hasAzureCredentials, isDesktopEngineAvailable, loadVoiceEndpoint, localeLabel, synthesizeVoice, type EdgeVoice, type VoiceEngine, type VoiceSettings, type WindowsVoice,
} from '../services/voiceStudio';
import type { ServerVoice } from '../services/voiceServer';
import { findEndpointChoice } from '../services/customEndpoints';
import { fetchElevenLabsVoices, type ElevenLabsVoice } from '../services/elevenLabsService';
import { fetchLocalVoiceStatus, type LocalVoiceInfo } from '../services/localVoice';
import { SARVAM_VOICES, sarvamVoiceLabel } from '../services/sarvamVoice';
import { confirmAction, notify } from '../services/appDialogs';

type Props = {
  characterName: string;
  profile?: CharacterVoiceProfile;
  /** The ElevenLabs output format saved on the character (a setting of the audio files; it is not part of the locked voice). */
  outputFormat?: string;
  /** The new locked voice, or undefined when the character is set back to no voice of its own. */
  onChange: (profile: CharacterVoiceProfile | undefined) => void;
  onOutputFormat: (format: string) => void;
  /** Whether to offer the ElevenLabs output format box. It is a setting of a character's files; the narrator has none. Default true. */
  showOutputFormat?: boolean;
};

type Option = { value: string; label: string };
type ListState = { status: 'idle' | 'loading' | 'ready' | 'error'; options: Option[]; error?: string };
const IDLE: ListState = { status: 'idle', options: [] };

const hasKey = (name: string) => { try { return Boolean(window.localStorage.getItem(name)?.trim()); } catch { return false; } };
const environment = (): VoiceEnvironment => ({
  keys: { gemini: hasKey('gemini_api_key'), elevenlabs: hasKey('elevenlabs_api_key'), replicate: hasKey('replicate_api_key'), sarvam: hasKey('sarvam_api_key') },
  desktop: (engine: PickerEngine) => isDesktopEngineAvailable(engine as VoiceEngine),
  azureReady: hasAzureCredentials(),
  customProblem: customVoiceProblem(),
});
const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));
const field = 'app-input app-input--compact text-xs';

/** Engines whose voices come from a list the app can load; the others are typed (MiniMax) or fixed (Gemini). */
const LOADABLE: ReadonlySet<string> = new Set(['edge', 'azure', 'windows', 'local', 'elevenlabs', 'custom']);

const CharacterVoicePicker: React.FC<Props> = ({ characterName, profile, outputFormat, onChange, onOutputFormat, showOutputFormat = true }) => {
  const [list, setList] = useState<ListState>(IDLE);
  const [loadedFor, setLoadedFor] = useState('');
  const [filter, setFilter] = useState('');
  const [testing, setTesting] = useState(false);
  const player = useRef<HTMLAudioElement | null>(null);
  const engine = profile?.engine || '';
  const env = useMemo(() => environment(), [engine]);
  const endpointName = findEndpointChoice(loadVoiceEndpoint(), 'audio')?.label;
  const problem = profile ? (engineProblem(profile.engine as PickerEngine, env) || profileUnusableReason(profile)) : null;
  // A list belongs to the engine it was loaded for: after another engine is chosen it is not shown.
  const shown = loadedFor === engine ? list : IDLE;

  const choose = (value: string) => {
    if (!value) { onChange(undefined); return; }
    onChange(switchEngine(profile, value));
  };

  const load = async () => {
    if (!profile) return;
    const forEngine = profile.engine;
    setLoadedFor(forEngine);
    setList({ status: 'loading', options: [] });
    try {
      let options: Option[] = [];
      if (forEngine === 'edge' || forEngine === 'azure') {
        const voices: EdgeVoice[] = await fetchEdgeVoices();
        options = voices.map((voice) => ({ value: voice.name, label: `${edgeVoiceShortLabel(voice.name)} · ${localeLabel(voice.locale)} · ${voice.gender}` }));
      } else if (forEngine === 'windows') {
        const voices: WindowsVoice[] = await fetchWindowsVoices();
        options = voices.map((voice) => ({ value: voice.name, label: `${voice.name.replace(/^Microsoft\s+/, '')} · ${localeLabel(voice.locale)} · ${voice.gender}` }));
      } else if (forEngine === 'local') {
        const status = await fetchLocalVoiceStatus();
        if (!status) throw new Error('Offline voices need the desktop app.');
        if (!status.installed) throw new Error('Install the offline voices first: Voice page, Local voices.');
        options = status.voices.map((voice: LocalVoiceInfo) => ({ value: voice.id, label: `${voice.label} · ${voice.gender}` }));
      } else if (forEngine === 'elevenlabs') {
        const voices: ElevenLabsVoice[] = await fetchElevenLabsVoices();
        options = voices.map((voice) => ({ value: voice.voice_id, label: `${voice.name}${voice.category ? ` · ${voice.category}` : ''}` }));
      } else if (forEngine === 'custom') {
        const voices: ServerVoice[] = await fetchServerVoices();
        options = voices.map((voice) => ({ value: voice.id, label: voice.label || voice.id }));
      }
      setList({ status: 'ready', options });
    } catch (error) {
      setList({ status: 'error', options: [], error: errorText(error) });
    }
  };

  const options = useMemo(() => {
    const query = filter.trim().toLowerCase();
    const found = query ? shown.options.filter((option) => option.label.toLowerCase().includes(query) || option.value.toLowerCase().includes(query)) : shown.options;
    return found.slice(0, 300);
  }, [shown.options, filter]);

  const test = async () => {
    if (!profile) return;
    const settings = { ...profileSettings(profile), engine: profile.engine as VoiceEngine } as VoiceSettings;
    if (engineIsPaid(settings.engine) && !(await confirmAction(`A short test line is spoken with ${VOICE_ENGINE_LABELS[settings.engine]}. It spends provider credits.`, { title: 'Test this voice?', confirmLabel: 'Speak the test' }))) return;
    setTesting(true);
    try {
      const item = await synthesizeVoice(`Hello, this is ${characterName || 'this character'}. This is how I sound.`, settings);
      player.current?.pause();
      player.current = new Audio(item.url);
      await player.current.play().catch(() => undefined);
    } catch (error) {
      notify(errorText(error), { tone: 'warning' });
    } finally {
      setTesting(false);
    }
  };

  const voiceValue = profile?.voice || '';
  const inList = shown.options.some((option) => option.value === voiceValue);

  return (
    <div className="flex flex-col gap-2" role="group" aria-label={`Voice of ${characterName || 'this character'}`} data-testid="character-voice-picker">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] uppercase tracking-wide text-fg-subtle">Voice</span>
        {profile && <button type="button" className="text-[10px] font-semibold text-accent" onClick={() => onChange(undefined)}>Remove voice</button>}
      </div>
      <select className="app-select app-select--compact text-xs" value={engine} onChange={(event) => choose(event.target.value)} aria-label="Voice engine">
        <option value="">No voice chosen (the default is used)</option>
        {VOICE_PROFILE_ENGINES.map((id) => <option key={id} value={id}>{VOICE_ENGINE_LABELS[id as VoiceEngine]}</option>)}
      </select>
      {profile && (
        <>
          <p className="text-[10px] text-fg-muted">{VOICE_ENGINE_NOTES[profile.engine as VoiceEngine]}</p>
          {profile.engine === 'custom' && endpointName && <p className="text-[10px] text-fg-muted" data-testid="character-voice-endpoint">Spoken by your voice endpoint {endpointName}, chosen on the Voice page.</p>}

          {profile.engine === 'gemini' && (
            <select className="app-select app-select--compact text-xs" value={voiceValue} onChange={(event) => onChange(withVoice(profile, event.target.value))} aria-label="Gemini voice">
              {GEMINI_ALL_VOICES.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          )}

          {profile.engine === 'sarvam' && (
            <select className="app-select app-select--compact text-xs" value={voiceValue} onChange={(event) => onChange(withVoice(profile, event.target.value))} aria-label="Sarvam voice">
              {SARVAM_VOICES.map((name) => <option key={name} value={name}>{sarvamVoiceLabel(name)}</option>)}
            </select>
          )}

          {LOADABLE.has(profile.engine) && (
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className="app-button app-secondary text-[11px]" onClick={() => void load()} disabled={shown.status === 'loading'}>
                {shown.status === 'loading' ? 'Loading…' : shown.status === 'ready' ? 'Reload voices' : profile.engine === 'elevenlabs' ? 'Fetch Voices' : 'Load voices'}
              </button>
              {shown.status === 'ready' && shown.options.length > 12 && (
                <input className={`${field} flex-1`} value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Search the list" aria-label="Search the voice list" />
              )}
            </div>
          )}
          {shown.status === 'error' && <p className="text-[10px] text-danger" role="alert">{shown.error}</p>}
          {shown.status === 'ready' && (
            <select className="app-select app-select--compact text-xs" value={inList ? voiceValue : ''} onChange={(event) => event.target.value && onChange(withVoice(profile, event.target.value))} aria-label="Voice from the list">
              <option value="">{shown.options.length ? 'Select voice…' : 'The list is empty'}</option>
              {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          )}

          {profile.engine !== 'gemini' && profile.engine !== 'sarvam' && (
            <input className={field} value={voiceValue} onChange={(event) => onChange(withVoice(profile, event.target.value))} aria-label="Voice name or id"
              placeholder={profile.engine === 'elevenlabs' ? 'ElevenLabs Voice ID (e.g. JBFqnCBsd6RMkjVDRZzb)' : profile.engine === 'minimax' ? 'MiniMax voice id (empty = default)' : profile.engine === 'custom' ? 'Voice name on your server' : 'Voice name'} />
          )}

          {profile.engine === 'elevenlabs' && (
            <>
              <input className={field} value={profile.model || ''} onChange={(event) => onChange(withModel(profile, event.target.value))} aria-label="ElevenLabs model id" placeholder="ElevenLabs Model ID (e.g. eleven_multilingual_v2)" />
              {showOutputFormat && <input className={field} value={outputFormat || ''} onChange={(event) => onOutputFormat(event.target.value)} aria-label="ElevenLabs output format" placeholder="ElevenLabs Output Format (e.g. mp3_44100_128)" />}
            </>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="app-button app-secondary text-[11px]" onClick={() => void test()} disabled={testing || Boolean(profileUnusableReason(profile))}>{testing ? 'Speaking…' : 'Test voice'}</button>
            <span className="text-[10px] text-fg-muted" data-testid="character-voice-summary">{describeProfile(profile)}</span>
          </div>
          {problem && <p className="text-[10px] text-warn" role="status">{problem}</p>}
          {profile.clone && <p className="text-[10px] text-fg-muted">A cloned voice. Open Voice, Character voices to change how it was made.</p>}
        </>
      )}
    </div>
  );
};

export default CharacterVoicePicker;
