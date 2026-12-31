import { withVoiceover } from '../utils/shotTakes';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { takeSpend } from '../services/spendGuard';
import { useKept, useKeptRef } from '../services/pageDrafts';
import { projectSerial } from '../services/lateResults';
import type { MediaItem, ReferenceItem, ShotPrompt } from '../types';
import type { StudioToolContext } from '../mcp/toolModules';
import { confirmAction, notify } from '../services/appDialogs';
import VoiceHistoryPanel from '../components/VoiceHistoryPanel';
import { clipsToSave, saveFinishedClip } from '../services/voiceHistoryClient';
import { placeDialogue, placeSounds, shotSpans } from '../services/cueTimeline';
import { estimateNarrationSeconds, wordCount } from '../services/scriptFlow';
import {
  BACKUP_ENGINES, BACKUP_ENGINE_LABELS, FAILURE_POLICY_LABELS, backupKeepsVoice, localBackupProblem, resolveBackupSettings, runVoiceBatch, voiceLanguage,
  type BackupEngine, type BackupSettings, type BatchOutcome, type ClipResult, type EdgeHealth, type FailurePolicy, type PrimarySettings,
} from '../services/voiceFallback';
import {
  DEFAULT_VOICE_FOR, GEMINI_ALL_VOICES, VOICE_ENGINES, VOICE_ENGINE_LABELS, VOICE_ENGINE_NOTES, checkEdgeHealth, edgeLanguages, edgeVoiceShortLabel,
  engineIsPaid, fetchEdgeVoices, fetchWindowsVoices, filterEdgeVoices, hasAzureCredentials, isDesktopEngineAvailable, isEdgeAvailable,
  loadAzureCredentials, loadBackupSettings, loadEdgeHealth, loadFavoriteVoices, loadVoiceServer, loadVoiceSettings, customVoiceProblem, localeLabel, recordEdgeHealth,
  saveAzureCredentials, saveBackupSettings, saveFavoriteVoices, saveVoiceSettings, splitIntoClips, synthesizeVoice, testAzureCredentials,
  usesNeuralVoiceList, loadSpeakerVoices, saveSpeakerVoices, speakerVoiceGroup,
  type AzureCredentials, type ClipSplit, type EdgeVoice, type VoiceEngine, type VoiceSettings, type WindowsVoice,
} from '../services/voiceStudio';
import {
  assignBackupSpeakerVoices, assignSpeakerVoices, groupBySpeaker, lineWithMood, listSpeakers, parseSpeakerLines, scriptFileToText, speakerPrefix, voiceForLine, type VoiceOption,
} from '../services/voiceSpeakers';
import { acceptsCues, audioTagsText, deliveryTags, describeCues, describeDelivery, moodProblem, usesAudioTags } from '../services/voiceMood';
import {
  PRONUNCIATIONS_CHANGED_EVENT, applyPronunciations, entryApplies, loadPronunciations, mergePronunciations, parsePronunciationJson, pronunciationContext,
  pronunciationScope, pronunciationsToJson, savePronunciations, scopeChoices, withScope, type PronunciationEntry, type PronunciationScope,
} from '../services/voicePronunciation';
import { KEY_TERM_LIMIT, buildKeyTerms, keyTermsEnabled, setKeyTermsEnabled } from '../services/voiceKeyTerms';
import { CAPTION_FORMATS, CAPTION_SHAPES, captionsAtTimes, captionsForClip, captionsForClips, describeTimingSource, type CaptionFormat, type CaptionShape } from '../services/voiceTiming';
import CaptionStylePicker from '../captionStyles/CaptionStylePicker';
import { CAPTION_STYLES, applyCaptionOverrides } from '../captionStyles/captionStyles';
import type { CaptionStyleOverrides } from '../captionStyles/captionStyleTypes';
import type { StyledAssOptions } from '../captionStyles/captionStylesAss';
import { withLineMeasures } from '../captionStyles/measuredCaptions';
import { describeScriptTools, extraSentCharacters, parseDirectives, parseScriptText, shownTimings, type ScriptNote } from '../services/voiceScript';
import { MAX_PIECE_CHOICES, forgetSpokenLines, lineStore, loadMaxPiece, loadRememberLines, measureSpeakerLevels, pendingVoiceCalls, planVoiceLine, saveMaxPiece, saveRememberLines, speakScripted, type SpeakStats } from '../services/voiceScripted';
import VoiceLineMemoryRow from '../components/VoiceLineMemoryRow';
import { answerStore } from '../services/voiceAnswersApp';
import { takesVary } from '../services/voiceLineCache';
import { voiceSetupProblems as collectVoiceProblems } from '../services/voiceCheck';
import { voiceLanguageNote } from '../services/voiceTranslate';
import { checkLabel, compareSpoken, describeChecks, type SpeechCheck } from '../services/voiceQc';
import { ELEVENLABS_KEY_STORAGE } from '../services/elevenLabsClone';
import { describeTrims, loadTrimChoice, saveTrimChoice, trimClip, type ClipTrim } from '../services/voiceTrim';
import { speakQuestionNote } from '../services/elevenLabsAccount';
import { MAX_COMPARE, SAMPLE_MODE_LABELS, hearKey, sampleTextFor, toggleCompare, type SampleMode } from '../services/voiceHear';
import { DIALOGUE_MODEL, dialogueProblem } from '../services/elevenDialogue';
import { generateDialogue } from '../services/elevenLabsService';
import { SARVAM_KEY_STORAGE, SARVAM_VOICES, sarvamVoiceLabel } from '../services/sarvamVoice';
import { DEFAULT_SPEECH_MODEL, fetchSpeechModels, modelLabel, modelLanguageNote, speechModelFor, type SpeechModel } from '../services/elevenLabsModels';
import { convertClipVoice } from '../services/voiceConvertClip';
import { clipLanguage, describeTargets, planCharacterConversions, type ConvertTarget } from '../services/voiceConvert';
import VoiceTranslateBox from '../components/VoiceTranslateBox';
import VoiceDubBox, { type DubState } from '../components/VoiceDubBox';
import VoiceSelfTestBox from '../components/VoiceSelfTestBox';
import ElevenVoiceSettingsBox from '../components/ElevenVoiceSettingsBox';
import VoiceDirectBox from '../components/VoiceDirectBox';
import { describeTuning, effectiveTuning, withVoiceTuning } from '../services/elevenLabsSettings';
import { describeDubPlacement, dubQuietAfter, fitDubLine, loadDubFitMode, planDubPlacements, saveDubFitMode, type DubEntry, type DubFitMode, type SpeakerSamplePlan } from '../services/voiceDub';
import { decodeMediaRanges } from '../services/voiceSampleDecode';
import type { SampleInput } from '../services/voiceSample';
import { applyOriginalSound, loadOriginalSoundMode, saveOriginalSoundMode, type OriginalSoundMode } from '../services/voiceDuck';
import {
  describeLevelling, isDialogue, layoutDialogue, loadDialogueOptions, matchSpeakerLevels, saveDialogueOptions, trackLabel,
  type DialogueLine, type DialogueOptions,
} from '../services/voiceDialogue';
import { transcribeClipWordTimings, transcriptionKeyTermsNote, transcriptionProviderLabel } from '../services/voiceCaptions';
import { downloadTextFile } from '../utils/fcpxmlExport';
import VoiceServerBox from '../components/VoiceServerBox';
import VoiceModelsPanel from '../components/VoiceModelsPanel';
import LocalVoicePanel from '../components/LocalVoicePanel';
import SpeakerToolsBox from '../components/SpeakerToolsBox';
import LocalWhisperBox from '../components/LocalWhisperBox';
import ScriptImportDialog from '../components/ScriptImportDialog';
import { SCRIPT_IMPORT_ACCEPT, isBookFileName } from '../services/scriptFileImport';
import { readScriptFileOffering } from '../services/scriptOcrFlow';
import { ASK_ABOVE_WORDS, chaptersToText, describeImport, limitScriptText, type ImportedScript } from '../services/scriptImport';
import { fetchLocalWhisperStatus, isLocalWhisperBridgeAvailable, type LocalWhisperStatus } from '../services/localWhisper';
import { checkClipsForDrift, fetchLocalSpeakerStatus, isSpeakerBridgeAvailable, type LocalSpeakerStatus } from '../services/localSpeaker';
import { VERDICT_LABELS, type DriftRow } from '../services/voiceDrift';
import { fetchLocalVoiceStatus, localVoiceLocale, type LocalVoiceStatus } from '../services/localVoice';
import { transcriptionIsFree } from '../services/transcriptionService';
import CharacterVoicesDialog from '../components/CharacterVoicesDialog';
import { describeProfile, profileSettings, referenceVoicesForGroups, voiceForShot, voiceForSpeaker, type CharacterVoiceMatch } from '../services/characterVoice';
import './generatorsCalm.css';
import { ActionBar } from '../components/calm/CalmParts';
import { DownloadIcon, PlayIcon, SearchIcon, TrashIcon } from '../components/icons';

type Props = {
  shotPrompts: ShotPrompt[];
  setShotPrompts: React.Dispatch<React.SetStateAction<ShotPrompt[]>>;
  onAddGeneratedMedia: (item: MediaItem) => void;
  onAddToTimeline: (item: MediaItem) => void;
  onSwitchToEdit: () => void;
  onOpenSettings: () => void;
  studioContext?: StudioToolContext;
  /** The project's characters (and other references): a character's locked voice speaks the lines that name them. */
  references: ReferenceItem[];
  setReferences: React.Dispatch<React.SetStateAction<ReferenceItem[]>>;
  /** Text handed over from ScriptFlow; consumed once. */
  initialText?: string | null;
  onConsumeInitialText?: () => void;
};

type Clip = {
  /** `text` is the line as captions show it (no directives); `raw` is the line as written, which "New take" speaks again. */
  id: string; text: string; status: 'waiting' | 'making' | 'done' | 'error'; item?: MediaItem; error?: string; addedToMedia?: boolean; engine?: string; speaker?: string | null;
  raw?: string;
  /** Which Speak (or Record) made the clip, and its place in that script: clips are placed and captioned in this order. */
  batch?: number;
  line?: number;
  /** A line that is only a pause: silence, no voice asked. */
  silent?: boolean;
  /** What a transcription heard when the clip was checked, against what was meant to be said (for the recording it was made for). */
  check?: SpeechCheck & { itemId: string };
  /** What the script said about the line's place in a dialogue: [interrupt], and a [pause] at its start or end. */
  interrupts?: boolean;
  leadingPause?: boolean;
  trailingPause?: boolean;
  /** The voice settings the clip was made with (engine, voice, speed…). */
  voice?: VoiceSettings;
  /** The voice the clip was changed into (ElevenLabs voice changer), for the recording it was changed in. */
  convertedTo?: { itemId: string; voiceId: string; label: string };
  /** Every recording of this line, oldest first, and which one is the clip now. */
  takes?: MediaItem[];
  take?: number;
};
/** Several speakers: the voice of each clip and who says it (null = lines before any name, main voice). */
type SpeakerBatch = { voices: string[]; speakers: Array<string | null> };
type OnMade = (text: string, item: MediaItem, engine: string) => void;

const ENGINE_SHORT: Record<string, string> = { edge: 'Edge', azure: 'Azure', windows: 'Windows', local: 'Local', gemini: 'Gemini', sarvam: 'Sarvam', elevenlabs: 'ElevenLabs', minimax: 'MiniMax', custom: 'Server' };
const formatDay = (ms: number) => new Date(ms).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

type ElevenVoice = { voice_id: string; name: string; labels?: Record<string, string>; preview_url?: string };

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));
const Slider: React.FC<{ label: string; value: number; min: number; max: number; unit: string; onChange: (value: number) => void }> = ({ label, value, min, max, unit, onChange }) => (
  <label className="flex flex-col gap-1 text-xs text-fg-muted">
    <span className="flex justify-between"><span>{label}</span><span className="tabular-nums text-fg">{value > 0 ? '+' : ''}{value}{unit}</span></span>
    <input type="range" min={min} max={max} step={1} value={value} onChange={(event) => onChange(Number(event.target.value))} onDoubleClick={() => onChange(0)} aria-label={label} />
  </label>
);

const VoiceStudioWorkspace: React.FC<Props> = ({ shotPrompts, setShotPrompts, onAddGeneratedMedia, onAddToTimeline, onSwitchToEdit, onOpenSettings, studioContext, references, setReferences, initialText, onConsumeInitialText }) => {
  const [settings, setSettings] = useState<VoiceSettings>(() => loadVoiceSettings());
  // The script, the clips and a running batch are kept outside the page, per project, so another page does not lose them (audit F-0107).
  const [text, setText] = useKept('voice', 'text', '', true);
  const [split, setSplit] = useKept<ClipSplit>('voice', 'split', 'paragraphs', true);
  const [clips, keepClips] = useKept<Clip[]>('voice', 'clips', () => []);
  // Every finished clip is also kept in the voice history (desktop app): once per media item, so a take that is chosen again is not saved twice.
  const [historyKey, setHistoryKey] = useState(0);
  const historySaved = useKeptRef('voice', 'historySaved', new Set<string>());
  // Saved as each clip is made, also when the page is closed by then: this is not an effect of the page.
  const saveHistory = (list: Clip[]) => {
    const bridge = window.electron?.voiceHistory;
    if (!bridge) return;
    const todo = clipsToSave(list, historySaved.current);
    if (!todo.length) return;
    for (const { item } of todo) historySaved.current.add(item.id);
    void (async () => {
      for (const { clip, item } of todo) {
        const result = await saveFinishedClip(bridge, clip, item, {
          readAudio: async (url) => { const blob = await (await fetch(url)).blob(); return { bytes: new Uint8Array(await blob.arrayBuffer()), mime: blob.type }; },
          now: () => Date.now(),
        });
        if (!result.ok) historySaved.current.delete(item.id);
      }
      setHistoryKey((key) => key + 1);
    })();
  };
  const setClips = (next: React.SetStateAction<Clip[]>) => keepClips((previous) => {
    const value = typeof next === 'function' ? next(previous) : next;
    saveHistory(value);
    return value;
  });
  const [busy, setBusy] = useKept<string | null>('voice', 'busy', null);
  const [edgeVoices, setEdgeVoices] = useState<EdgeVoice[]>([]);
  const [edgeError, setEdgeError] = useState<string | null>(null);
  const [elevenVoices, setElevenVoices] = useState<ElevenVoice[]>([]);
  // The speech models of the ElevenLabs account and the languages each lists (read once, free): a text in a language the chosen model does not list is flagged.
  const [speechModelList, setSpeechModelList] = useState<SpeechModel[]>([]);
  const [favorites, setFavorites] = useState<string[]>(() => loadFavoriteVoices());
  const [query, setQuery] = useState('');
  const [language, setLanguage] = useState('all');
  const [gender, setGender] = useState('all');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [sampling, setSampling] = useState<string | null>(null);
  const sampleAudio = useRef<HTMLAudioElement | null>(null);
  // Hearing voices: what a sample reads, up to four voices compared on one line, and recordings made once (the same engine, voice, settings and words).
  const [sampleMode, setSampleMode] = useState<SampleMode>(() => { try { return window.localStorage.getItem('voice_sample_mode_v1') === 'mine' ? 'mine' : 'standard'; } catch { return 'standard'; } });
  useEffect(() => { try { window.localStorage.setItem('voice_sample_mode_v1', sampleMode); } catch { /* storage blocked */ } }, [sampleMode]);
  const [tray, setTray] = useState<string[]>([]);
  const [hearLine, setHearLine] = useState('');
  const [heard, setHeard] = useState<Record<string, { item?: MediaItem; error?: string }>>({});
  const [hearBusy, setHearBusy] = useState(false);
  const [playingVoice, setPlayingVoice] = useState<string | null>(null);
  const heardCache = useRef(new Map<string, MediaItem>());
  const playToken = useRef(0);
  useEffect(() => { setTray([]); setHeard({}); }, [settings.engine]);
  // The ElevenLabs models are asked for once when the engine is chosen (free: no credits are used).
  useEffect(() => {
    if (settings.engine !== 'elevenlabs') return undefined;
    let alive = true;
    void fetchSpeechModels().then((list) => { if (alive) setSpeechModelList(list); });
    return () => { alive = false; };
  }, [settings.engine]);
  const cancelRef = useKeptRef('voice', 'cancel', false);
  const scriptFileRef = useRef<HTMLInputElement | null>(null);
  const edgeReady = isEdgeAvailable();
  const [backup, setBackup] = useState<BackupSettings>(() => loadBackupSettings());
  const [health, setHealth] = useState<EdgeHealth | null>(() => loadEdgeHealth());
  const [azure, setAzure] = useState<AzureCredentials>(() => loadAzureCredentials());
  const [azureStatus, setAzureStatus] = useState<string | null>(null);
  const [windowsVoices, setWindowsVoices] = useState<WindowsVoice[]>([]);
  const [localStatus, setLocalStatus] = useState<LocalVoiceStatus | null>(null);
  // A book or script file (DOCX, PDF, EPUB) with several chapters asks which to load.
  const [pendingImport, setPendingImport] = useState<ImportedScript | null>(null);
  // The offline speaker tools, and what the last "Check voices" found: a row for each clip, by the id of its audio.
  const [speakerStatus, setSpeakerStatus] = useState<LocalSpeakerStatus | null>(null);
  const [whisperStatus, setWhisperStatus] = useState<LocalWhisperStatus | null>(null);
  const [drift, setDrift] = useState<Record<string, DriftRow>>({});
  const [driftNote, setDriftNote] = useState<string | null>(null);
  const [showBackup, setShowBackup] = useState(false);
  const [readNames, setReadNames] = useState(false);
  const [speakerChoices, setSpeakerChoices] = useState<Record<string, Record<string, string>>>(() => loadSpeakerVoices());
  const [pronunciations, setPronunciations] = useState<PronunciationEntry[]>(() => loadPronunciations());
  const [showPronunciations, setShowPronunciations] = useState(false);
  const [keyTermsOn, setKeyTermsOn] = useState(() => keyTermsEnabled());
  const importInput = useRef<HTMLInputElement | null>(null);
  const [showScriptTools, setShowScriptTools] = useState(false);
  const [maxPiece, setMaxPiece] = useState<number>(() => loadMaxPiece());
  const [rememberLines, setRememberLines] = useState<boolean>(() => loadRememberLines());
  const [takeBusy, setTakeBusy] = useState<string | null>(null);
  const [checkOpen, setCheckOpen] = useState<string | null>(null);
  // Change voice: the clip whose panel is open, what it is changed into ("char:<id>" or "id"), a typed ElevenLabs voice id, noise removal.
  const [convertOpen, setConvertOpen] = useState<string | null>(null);
  const [convertTarget, setConvertTarget] = useState('');
  const [convertVoiceId, setConvertVoiceId] = useState('');
  const [convertNoise, setConvertNoise] = useState(false);
  const [dialogueOptions, setDialogueOptions] = useState<DialogueOptions>(() => loadDialogueOptions());
  const batchCounter = useKeptRef('voice', 'batch', 0);
  /** The clip being dubbed: the dub script is in the text box and each of its lines remembers when the original was said. */
  const [dub, setDub] = useKept<DubState | null>('voice', 'dub', null);
  const [dubSummary, setDubSummary] = useKept<string | null>('voice', 'dubSummary', null);
  const [dubOriginal, setDubOriginal] = useState<OriginalSoundMode>(() => loadOriginalSoundMode());
  const [dubFit, setDubFit] = useState<DubFitMode>(() => loadDubFitMode());
  /** The dub lines on the Timeline from the last "Place the dub": placing again replaces them, and the original sound follows the choice. */
  const dubPlaced = useKeptRef<{ clipIds: string[]; windows: Array<{ start: number; end: number }> } | null>('voice', 'dubPlaced', null);
  const textBox = useRef<HTMLTextAreaElement | null>(null);
  /** What the last batch asked of the voices and what it reused, for the message after it. */
  const statsRef = useRef<SpeakStats>({ calls: 0, reused: 0 });
  /** The voice settings each clip was made with, by media id, so "New take" speaks with the same voice. */
  const usedSettings = useKeptRef('voice', 'usedSettings', new Map<string, VoiceSettings>());

  useEffect(() => saveVoiceSettings(settings), [settings]);
  useEffect(() => saveMaxPiece(maxPiece), [maxPiece]);
  useEffect(() => saveDialogueOptions(dialogueOptions), [dialogueOptions]);
  // The quiet at the start and end of a voice clip is cut when it is placed as a dialogue or a dub (the audio itself is not changed).
  const [trimQuiet, setTrimQuiet] = useState(() => loadTrimChoice());
  useEffect(() => saveTrimChoice(trimQuiet), [trimQuiet]);
  /** What of a clip stays when it is placed: the whole clip, or the speech with a little air (voiceTrim.ts). */
  const trimFor = (item: MediaItem | undefined, fallbackSeconds: number): ClipTrim => {
    const whole: ClipTrim = { sourceIn: 0, length: (item?.duration && item.duration > 0 ? item.duration : fallbackSeconds), lead: 0, trail: 0, trimmed: false };
    if (!trimQuiet || !item) return whole;
    const cut = trimClip(item);
    return cut.trimmed ? cut : whole;
  };
  useEffect(() => saveOriginalSoundMode(dubOriginal), [dubOriginal]);
  useEffect(() => saveDubFitMode(dubFit), [dubFit]);
  useEffect(() => saveSpeakerVoices(speakerChoices), [speakerChoices]);
  useEffect(() => savePronunciations(pronunciations), [pronunciations]);
  // Agent tools can change the list while the page is open.
  useEffect(() => {
    const reload = () => setPronunciations(loadPronunciations());
    window.addEventListener(PRONUNCIATIONS_CHANGED_EVENT, reload);
    return () => window.removeEventListener(PRONUNCIATIONS_CHANGED_EVENT, reload);
  }, []);
  useEffect(() => saveFavoriteVoices(favorites), [favorites]);
  useEffect(() => saveBackupSettings(backup), [backup]);
  // Daily check that the free Edge voices still answer, so an outage shows before a batch runs.
  useEffect(() => {
    if (!edgeReady) return;
    let alive = true;
    checkEdgeHealth().then((result) => { if (alive && result) setHealth(result); }).catch(() => undefined);
    return () => { alive = false; };
  }, [edgeReady]);
  useEffect(() => {
    if ((settings.engine !== 'windows' && backup.engine !== 'windows') || windowsVoices.length || !isDesktopEngineAvailable('windows')) return;
    fetchWindowsVoices().then(setWindowsVoices).catch(() => undefined);
  }, [settings.engine, backup.engine, windowsVoices.length]);
  useEffect(() => {
    if (!isSpeakerBridgeAvailable()) return;
    fetchLocalSpeakerStatus().then(setSpeakerStatus).catch(() => undefined);
  }, []);
  useEffect(() => {
    if (!isLocalWhisperBridgeAvailable()) return;
    fetchLocalWhisperStatus().then(setWhisperStatus).catch(() => undefined);
  }, []);
  // The offline voice: what the desktop app says about it, read when its tab is shown (and kept for the speaker lists).
  useEffect(() => {
    // The status is also wanted when the offline voices are only the backup (their list and whether they are installed).
    if ((settings.engine !== 'local' && backup.engine !== 'local') || !isDesktopEngineAvailable('local')) return;
    fetchLocalVoiceStatus().then(setLocalStatus).catch(() => undefined);
  }, [settings.engine, backup.engine]);
  useEffect(() => {
    if (initialText && initialText.trim()) {
      setText(initialText);
      onConsumeInitialText?.();
    }
  }, [initialText, onConsumeInitialText]);
  useEffect(() => {
    if (!usesNeuralVoiceList(settings.engine) || !edgeReady || edgeVoices.length) return;
    fetchEdgeVoices().then((voices) => { setEdgeVoices(voices); setEdgeError(null); }).catch((error) => setEdgeError(errorText(error)));
  }, [settings.engine, edgeReady, edgeVoices.length]);

  const update = (patch: Partial<VoiceSettings>) => setSettings((previous) => ({ ...previous, ...patch }));
  // Edge and Azure share voice names, so switching between them keeps the chosen voice.
  const setEngine = (engine: VoiceEngine) => setSettings((previous) => ({ ...previous, engine, voice: previous.engine === engine || (usesNeuralVoiceList(previous.engine) && usesNeuralVoiceList(engine)) ? previous.voice : DEFAULT_VOICE_FOR[engine] }));
  const updateBackup = (patch: Partial<BackupSettings>) => setBackup((previous) => ({ ...previous, ...patch }));
  const backupLanguage = voiceLanguage(settings.voice) || '*';
  const backupVoice = backup.voices[backupLanguage] || backup.voices['*'] || '';
  const setBackupVoice = (voice: string) => setBackup((previous) => ({ ...previous, voices: { ...previous.voices, [backupLanguage]: voice } }));
  const saveAzure = (next: AzureCredentials) => { setAzure(next); saveAzureCredentials(next); setAzureStatus(null); };
  const testAzure = async () => {
    setAzureStatus('Checking…');
    const result = await testAzureCredentials(azure);
    setAzureStatus(result.ok ? `Working: ${result.count} voices in ${azure.region}.` : result.error || 'Check failed.');
  };
  const recheckEdge = async () => { const result = await checkEdgeHealth(true); if (result) setHealth(result); };

  const languages = useMemo(() => edgeLanguages(edgeVoices), [edgeVoices]);
  const shownVoices = useMemo(() => filterEdgeVoices(edgeVoices, { query, locale: language, gender, favoritesOnly, favorites }), [edgeVoices, query, language, gender, favoritesOnly, favorites]);
  const selectedEdge = edgeVoices.find((voice) => voice.name === settings.voice);
  const scriptLines = useMemo(() => parseSpeakerLines(text), [text]);
  // Directives in the text: [pause 1s], [[shown|spoken]]; what captions show and what the voice says can differ.
  // A sound cue like [laughs] is sent where it stands when the voice acts on it (Eleven v3 and later); for any other voice it is skipped and flagged.
  const script = useMemo(() => parseScriptText(text, { soundCues: acceptsCues(settings) }), [text, settings.engine, settings.model]);
  // A mood written after a speaker's name that the editor does not know changes nothing: say so like any other unknown tag.
  const moodWarnings = useMemo((): ScriptNote[] => [...new Set(scriptLines.map((line) => line.mood).filter((mood): mood is string => Boolean(mood)))].flatMap((mood) => {
    const problem = moodProblem(mood);
    return problem ? [{ tag: mood, code: 'unknown-mood' as const, level: 'warn' as const, message: `A speaker's mood: ${problem}` }] : [];
  }), [scriptLines]);
  const scriptWarnings = [...script.notes.filter((note) => note.level === 'warn'), ...moodWarnings];
  // Lines with a mood after the speaker's name count with the lines that have a [mood: …] or [speed: …] tag.
  const scriptSummary = describeScriptTools({ ...script, deliveries: script.deliveries + scriptLines.filter((line, index) => line.mood && (index === 0 || scriptLines[index - 1].mood !== line.mood || scriptLines[index - 1].speaker !== line.speaker)).length });
  const speakers = useMemo(() => listSpeakers(scriptLines), [scriptLines]);
  // Characters with a locked voice: a line that starts with their name uses it, and so does a shot that names them.
  const [characterDialog, setCharacterDialog] = useState(false);
  /** Samples (and the character to show first) the Character voices dialog opens with, when it is opened from a dub. */
  const [dialogSeed, setDialogSeed] = useState<{ characterId?: string; samples?: Record<string, SampleInput[]> } | null>(null);
  const [useCharacterVoices, setUseCharacterVoices] = useState(true);
  const characters = useMemo(() => references.filter((reference) => reference.type === 'character'), [references]);
  const lockedCount = characters.filter((entry) => entry.voiceProfile).length;
  // The voice (and the language it speaks) that the pronunciation rows are written for, and the key terms transcription would get.
  const voiceContext = useMemo(() => pronunciationContext(settings.voice, text), [settings.voice, text]);
  const keyTerms = useMemo(() => buildKeyTerms({ names: characters.map((entry) => entry.name), pronunciations }), [characters, pronunciations]);
  const termsForTranscription = keyTermsOn ? keyTerms.terms : [];
  const speakerCharacters = useMemo(() => {
    const found: Record<string, CharacterVoiceMatch<ReferenceItem> | null> = {};
    for (const name of speakers) found[name] = voiceForSpeaker(name, characters);
    return found;
  }, [speakers, characters]);
  const anyCharacterSpeaker = speakers.some((name) => Boolean(speakerCharacters[name]));
  const speakerGroups = useMemo(() => groupBySpeaker(scriptLines), [scriptLines]);
  // Speaker mode: one clip per line in its speaker's voice. Off when there are no names or names should be read.
  const speakerMode = speakers.length > 0 && !readNames;
  // A mood after the name ("Ravi (angry): …") goes with the line as a [mood: …] tag: the voice, the takes and the memory all see it.
  const pieces = useMemo(() => (speakerMode ? scriptLines.map((line) => lineWithMood(line)) : splitIntoClips(text, split)), [speakerMode, scriptLines, text, split]);
  /** The voices of the current engine that a speaker can get. MiniMax has no list (voice ids are typed). */
  const speakerOptions = useMemo((): VoiceOption[] => {
    if (usesNeuralVoiceList(settings.engine)) return edgeVoices.map((voice) => ({ id: voice.name, label: `${edgeVoiceShortLabel(voice.name)} · ${voice.gender === 'Female' ? '♀' : voice.gender === 'Male' ? '♂' : '•'} · ${localeLabel(voice.locale)}`, locale: voice.locale, gender: voice.gender }));
    if (settings.engine === 'windows') return windowsVoices.map((voice) => ({ id: voice.name, label: `${voice.name.replace(/^Microsoft\s+/, '')} · ${voice.locale}`, locale: voice.locale, gender: voice.gender }));
    if (settings.engine === 'local') return (localStatus?.voices || []).map((voice) => ({ id: voice.id, label: voice.label, locale: voice.locale, gender: voice.gender }));
    if (settings.engine === 'gemini') return GEMINI_ALL_VOICES.map((voice) => ({ id: voice, label: voice }));
    if (settings.engine === 'sarvam') return SARVAM_VOICES.map((voice) => ({ id: voice, label: sarvamVoiceLabel(voice) }));
    if (settings.engine === 'elevenlabs') return elevenVoices.map((voice) => ({ id: voice.voice_id, label: voice.name, gender: voice.labels?.gender }));
    return [];
  }, [settings.engine, edgeVoices, windowsVoices, localStatus, elevenVoices]);
  const speakerGroup = speakerVoiceGroup(settings.engine);
  const speakerVoices = useMemo(
    () => assignSpeakerVoices(speakers, settings.voice, speakerOptions, speakerChoices[speakerGroup] || {}),
    [speakers, settings.voice, speakerOptions, speakerChoices, speakerGroup],
  );
  const setSpeakerVoice = (speaker: string, voice: string) => setSpeakerChoices((previous) => ({ ...previous, [speakerGroup]: { ...(previous[speakerGroup] || {}), [speaker]: voice } }));
  const mainLanguage = voiceLanguage(settings.voice);

  const updatePronunciation = (index: number, patch: Partial<PronunciationEntry>) =>
    setPronunciations((previous) => previous.map((entry, position) => (position === index ? { ...entry, ...patch } : entry)));
  const exportPronunciations = () => {
    const url = URL.createObjectURL(new Blob([pronunciationsToJson(pronunciations)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'voice-pronunciations.json';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const importPronunciations = async (file: File) => {
    try {
      const incoming = parsePronunciationJson(await file.text());
      setPronunciations((previous) => mergePronunciations(previous, incoming));
      notify(`${incoming.length} word${incoming.length === 1 ? '' : 's'} imported. Words already in the list were updated.`, { tone: 'success' });
    } catch (error) {
      notify(errorText(error), { tone: 'warning' });
    }
  };
  const narratedShots = shotPrompts.filter((shot) => shot.voiceoverText?.trim());

  const toggleFavorite = (name: string) => setFavorites((previous) => (previous.includes(name) ? previous.filter((entry) => entry !== name) : [...previous, name]));

  /** The sample a voice reads: the standard sentence in its language (a Windows voice by its locale), or the first line of my text. */
  const sampleFor = (voice: string, engine: VoiceEngine = settings.engine): string =>
    sampleTextFor({ voice, locale: engine === 'windows' ? windowsVoices.find((entry) => entry.name === voice)?.locale : engine === 'local' ? localVoiceLocale(voice) || undefined : undefined, text, mode: sampleMode });
  /** The recording of a line in a voice. The same engine, voice, settings and words are made once, so hearing it again is free. */
  const hear = async (voice: string, line: string, engine: VoiceEngine = settings.engine): Promise<MediaItem> => {
    const chosen = { ...settings, engine, voice };
    const key = hearKey(chosen, line);
    const known = heardCache.current.get(key);
    if (known) return known;
    const item = await synthesizeVoice(line, chosen);
    heardCache.current.set(key, item);
    return item;
  };
  const stopAudio = () => { playToken.current += 1; sampleAudio.current?.pause(); setPlayingVoice(null); };
  const playUrl = async (id: string, url: string) => {
    stopAudio();
    const audio = new Audio(url);
    sampleAudio.current = audio;
    audio.onended = () => setPlayingVoice((current) => (current === id ? null : current));
    setPlayingVoice(id);
    await audio.play();
  };
  const playSample = async (voice: string, engine: VoiceEngine = settings.engine) => {
    setSampling(voice);
    try {
      await playUrl(voice, (await hear(voice, sampleFor(voice, engine), engine)).url);
    } catch (error) {
      notify(errorText(error), { tone: 'warning' });
    } finally {
      setSampling(null);
    }
  };
  const toggleTray = (voice: string) => {
    const next = toggleCompare(tray, voice);
    if (next.full) { notify(`Compare up to ${MAX_COMPARE} voices at a time. Remove one first.`, { tone: 'info' }); return; }
    setTray(next.list);
    setHeard({});
  };
  const compareText = () => hearLine.trim() || (tray[0] ? sampleFor(tray[0]) : '');
  /** One after another, each voice in the tray, so the ear can compare them. */
  const playInOrder = async (voices: string[], items: Record<string, { item?: MediaItem }>) => {
    const token = ++playToken.current;
    for (const voice of voices) {
      const item = items[voice]?.item;
      if (!item) continue;
      if (playToken.current !== token) return;
      await new Promise<void>((resolve) => {
        sampleAudio.current?.pause();
        const audio = new Audio(item.url);
        sampleAudio.current = audio;
        setPlayingVoice(voice);
        audio.onended = () => resolve();
        audio.onerror = () => resolve();
        audio.onpause = () => resolve();
        void audio.play().catch(() => resolve());
      });
    }
    if (playToken.current === token) setPlayingVoice(null);
  };
  /** Makes the line in every voice of the tray (the ones already heard are reused), then plays them in order. */
  const hearAll = async () => {
    if (tray.length < 2 || hearBusy) return;
    const line = compareText();
    if (!line) return;
    const todo = tray.filter((voice) => !heardCache.current.has(hearKey({ ...settings, voice }, line)));
    if (todo.length && engineIsPaid(settings.engine) && !(await confirmAction(`${todo.length} short recording${todo.length === 1 ? '' : 's'} will use ${VOICE_ENGINE_LABELS[settings.engine]} credits, one for each voice not heard on this line yet.`, { title: 'Hear all the voices?', confirmLabel: `Hear ${todo.length}` }))) return;
    stopAudio();
    setHearBusy(true);
    setHeard({});
    const results: Record<string, { item?: MediaItem; error?: string }> = {};
    let next = 0;
    const worker = async () => {
      while (next < tray.length) {
        const voice = tray[next++];
        try { results[voice] = { item: await hear(voice, line) }; } catch (error) { results[voice] = { error: errorText(error) }; }
        setHeard({ ...results });
      }
    };
    await Promise.all(Array.from({ length: Math.min(settings.engine === 'local' ? 1 : settings.engine === 'edge' || settings.engine === 'windows' ? 3 : 2, tray.length) }, worker));
    setHearBusy(false);
    await playInOrder(tray, results);
  };
  /** The voice of the tray chosen for the main voice or for a speaker of the script. */
  const useVoiceFor = (voice: string, target: string) => {
    if (!target) return;
    if (target === 'main') update({ voice }); else setSpeakerVoice(target, voice);
    notify(`${voiceLabel(voice)} is now the ${target === 'main' ? 'main voice' : `voice of ${target}`}.`, { tone: 'success' });
  };
  const voiceLabel = (id: string) => (usesNeuralVoiceList(settings.engine) ? edgeVoiceShortLabel(id)
    : settings.engine === 'windows' ? id.replace(/^Microsoft\s+/, '')
      : settings.engine === 'elevenlabs' ? (elevenVoices.find((entry) => entry.voice_id === id)?.name || id) : id);
  const trayToggle = (id: string) => (
    <button type="button" className={`app-button text-[11px] ${tray.includes(id) ? 'text-accent' : ''}`} title={tray.includes(id) ? 'Remove from the compare tray' : `Add to the compare tray (up to ${MAX_COMPARE}) to hear voices on one line`} aria-pressed={tray.includes(id)} onClick={() => toggleTray(id)} data-testid="compare-toggle">{tray.includes(id) ? '✓' : '+'}</button>
  );

  const loadElevenVoices = async () => {
    try {
      const list = await (await import('../services/elevenLabsService')).fetchElevenLabsVoices();
      setElevenVoices(list as ElevenVoice[]);
      if (!settings.voice && list[0]) update({ voice: list[0].voice_id });
    } catch (error) {
      notify(`${errorText(error)} Add your ElevenLabs key in Settings.`, { tone: 'warning' });
    }
  };

  /** Why an engine cannot run right now, or null. */
  const engineProblem = (engine: VoiceEngine, voice: string = settings.voice): string | null => {
    if (!isDesktopEngineAvailable(engine)) return `${VOICE_ENGINE_LABELS[engine]} need the desktop app. Choose another engine here in the browser.`;
    if (engine === 'azure' && !hasAzureCredentials(azure)) return 'Add your Azure Speech key and region first.';
    if (engine === 'windows' && !voice) return 'Choose a Windows voice.';
    if (engine === 'local' && localStatus && !localStatus.installed) return 'Install the offline voice first: open the Local voices tab and press Install.';
    if (engine === 'sarvam' && !window.localStorage.getItem(SARVAM_KEY_STORAGE)?.trim()) return 'Add your Sarvam key in Settings, AI providers.';
    if (engine === 'custom') return customVoiceProblem();
    return null;
  };

  /**
   * Checks every voice a batch needs before anything is spoken, so a run cannot fail on line 40 because one speaker's engine is not
   * set up. `fixed` holds a character's own voice for the lines that have one (null: the page's voice); `names` says whose line it is.
   */
  const voiceSetupProblems = (names: Array<string | null> | null, fixed: Array<VoiceSettings | null> | undefined): string[] => collectVoiceProblems(
    (fixed ?? [null]).map((entry, index) => ({ who: names?.[index] ?? null, own: entry ? { engine: entry.engine, voice: entry.voice } : null })),
    (engine, voice) => engineProblem(engine as VoiceEngine, voice),
    () => engineProblem(settings.engine),
  );

  /** The settings the backup runs with, or why it cannot run. */
  const backupTarget = async (): Promise<VoiceSettings | { unavailable: string }> => {
    const engine = backup.engine as VoiceEngine;
    if (!isDesktopEngineAvailable(engine)) return { unavailable: `${BACKUP_ENGINE_LABELS[backup.engine]} need the desktop app` };
    if (engine === 'azure' && !hasAzureCredentials(azure)) return { unavailable: 'no Azure Speech key and region are set' };
    if (engine === 'local') {
      const status = localStatus || await fetchLocalVoiceStatus().catch(() => null);
      if (status && !status.installed) return { unavailable: 'the offline voice is not installed yet (Local voices tab, Install)' };
      const chosen = resolveBackupSettings(settings, backup) as VoiceSettings;
      return chosen.voice ? chosen : { unavailable: localBackupProblem(settings.voice) };
    }
    // The Windows list may still be loading when Speak is pressed right after choosing the backup.
    const installed = engine === 'windows' && !windowsVoices.length ? await fetchWindowsVoices().catch(() => []) : windowsVoices;
    const resolved = resolveBackupSettings(settings, backup, installed) as VoiceSettings;
    if (engine === 'windows' && !resolved.voice) return { unavailable: 'no Windows voice is installed' };
    return resolved;
  };

  /** Speaks one line (pauses, [[shown|spoken]], long text cut at sentence ends) with the pronunciation list, and notes which voice made it. */
  const speakLine = async (value: string, chosen: VoiceSettings, take = 0): Promise<MediaItem> => {
    if (engineIsPaid(chosen.engine) && pendingVoiceCalls(value, chosen, { pronunciations }) > 0) await takeSpend('voice');
    const item = await speakScripted(value, chosen, {
      pronunciations,
      take,
      onStats: (stats) => { statsRef.current = { calls: statsRef.current.calls + stats.calls, reused: statsRef.current.reused + stats.reused }; },
    });
    usedSettings.current.set(item.id, chosen);
    return item;
  };

  /** Makes the clips with the chosen engine, then follows the backup rule if the free Edge voices are down. */
  const runBatchFlexible = async (texts: string[], label: string, speakerBatch?: SpeakerBatch, onMade?: OnMade): Promise<BatchOutcome<MediaItem> & { backupProblem?: string }> => {
    cancelRef.current = false;
    setBusy(`${label} 0 of ${texts.length}…`);
    const target = await backupTarget();
    // Several speakers in the backup: see assignBackupSpeakerVoices (Azure keeps each voice; Gemini/Windows pick distinct ones).
    let backupFor: ((index: number, resolved: PrimarySettings) => PrimarySettings) | undefined;
    if (speakerBatch && !('unavailable' in target)) {
      const named = [...new Set(speakerBatch.speakers.filter((name): name is string => Boolean(name)))];
      const installed = backup.engine === 'windows' && !windowsVoices.length ? await fetchWindowsVoices().catch(() => [] as WindowsVoice[]) : windowsVoices;
      const candidates: VoiceOption[] = backup.engine === 'gemini'
        ? GEMINI_ALL_VOICES.map((voice) => ({ id: voice }))
        : backup.engine === 'windows' ? installed.map((voice) => ({ id: voice.name, locale: voice.locale, gender: voice.gender }))
          : backup.engine === 'local' ? (localStatus?.voices || []).map((voice) => ({ id: voice.id, locale: voice.locale, gender: voice.gender })) : [];
      const primaryVoices = Object.fromEntries(named.map((name) => [name, speakerBatch.voices[speakerBatch.speakers.indexOf(name)]]));
      const backupVoices = assignBackupSpeakerVoices(backup.engine, named, primaryVoices, target.voice, candidates);
      backupFor = (index, resolved) => {
        const speaker = speakerBatch.speakers[index];
        return { ...resolved, voice: (speaker && backupVoices[speaker]) || resolved.voice };
      };
    }
    const outcome = await runVoiceBatch<MediaItem>({
      texts,
      primary: settings,
      backup,
      backupSettings: target,
      primaryFor: speakerBatch ? (index) => ({ ...settings, voice: speakerBatch.voices[index] || settings.voice }) : undefined,
      backupFor,
      synth: async (value, chosen) => {
        const item = await speakLine(value, chosen as VoiceSettings);
        onMade?.(value, item, (chosen as VoiceSettings).engine);
        return item;
      },
      ask: (message, confirmLabel) => confirmAction(message, { title: 'The free Edge voices are down', confirmLabel }),
      concurrency: settings.engine === 'local' ? 1 : settings.engine === 'edge' || settings.engine === 'windows' ? 3 : 2,
      isCancelled: () => cancelRef.current,
      onProgress: (done, total, phase) => setBusy(`${phase === 'backup' ? `Backup: ${ENGINE_SHORT[backup.engine]}` : label} ${done} of ${total}…`),
    });
    setBusy(null);
    if (settings.engine === 'edge') {
      if (outcome.outage) setHealth(recordEdgeHealth(false, outcome.outage));
      else if (outcome.results.some((result) => result.ok && result.engine === 'edge')) setHealth(recordEdgeHealth(true));
    }
    return { ...outcome, backupProblem: 'unavailable' in target ? target.unavailable : undefined };
  };

  /**
   * Makes the clips. A line with a character's locked voice (`fixed[index]`) is spoken with that voice and engine on its own;
   * the others follow the page's engine, voice and backup rule, exactly as before.
   */
  const runBatch = async (texts: string[], label: string, speakerBatch?: SpeakerBatch, fixed?: Array<VoiceSettings | null>, onMade?: OnMade): Promise<BatchOutcome<MediaItem> & { backupProblem?: string }> => {
    if (!fixed || fixed.every((entry) => !entry)) return runBatchFlexible(texts, label, speakerBatch, onMade);
    cancelRef.current = false;
    const results: Array<ClipResult<MediaItem>> = texts.map(() => ({ ok: false, error: 'Not made.', engine: settings.engine }));
    const fixedIndexes = fixed.map((entry, index) => (entry ? index : -1)).filter((index) => index >= 0);
    const flexIndexes = fixed.map((entry, index) => (entry ? -1 : index)).filter((index) => index >= 0);
    let done = 0;
    let next = 0;
    setBusy(`${label} 0 of ${fixedIndexes.length} in character voices…`);
    const worker = async () => {
      while (next < fixedIndexes.length && !cancelRef.current) {
        const index = fixedIndexes[next++];
        const chosen = fixed[index]!;
        try {
          const item = await speakLine(texts[index], chosen);
          results[index] = { ok: true, item, engine: chosen.engine };
          onMade?.(texts[index], item, chosen.engine);
        } catch (error) {
          results[index] = { ok: false, error: errorText(error), engine: chosen.engine };
        }
        done += 1;
        setBusy(`${label} ${done} of ${fixedIndexes.length} in character voices…`);
      }
    };
    await Promise.all(Array.from({ length: Math.min(2, fixedIndexes.length) }, worker));
    let outcome: (BatchOutcome<MediaItem> & { backupProblem?: string }) | undefined;
    if (flexIndexes.length && !cancelRef.current) {
      outcome = await runBatchFlexible(
        flexIndexes.map((index) => texts[index]), label,
        speakerBatch ? { speakers: flexIndexes.map((index) => speakerBatch.speakers[index]), voices: flexIndexes.map((index) => speakerBatch.voices[index]) } : undefined,
        onMade,
      );
      outcome.results.forEach((result, position) => { results[flexIndexes[position]] = result; });
    }
    setBusy(null);
    return { results, fallback: outcome?.fallback ?? 'none', outage: outcome?.outage, backupEngine: outcome?.backupEngine, backupProblem: outcome?.backupProblem };
  };

  const report = (outcome: BatchOutcome<MediaItem> & { backupProblem?: string }, noun: string) => {
    const total = outcome.results.length;
    const made = outcome.results.filter((result) => result.ok).length;
    const count = (n: number) => `${n} ${noun}${n === 1 ? '' : 's'}`;
    const failure = outcome.results.find((result) => !result.ok);
    const firstError = failure && 'error' in failure ? failure.error : '';
    const backupName = outcome.backupEngine ? VOICE_ENGINE_LABELS[outcome.backupEngine as VoiceEngine] : BACKUP_ENGINE_LABELS[backup.engine];
    const reused = statsRef.current.reused;
    const reuseNote = reused ? ` (${reused} piece${reused === 1 ? '' : 's'} already spoken earlier, reused)` : '';
    const messages: Record<BatchOutcome<MediaItem>['fallback'], string> = {
      none: made === total ? `${count(made)} made${reuseNote}.` : `${made} of ${count(total)} made${reuseNote}. ${firstError}`,
      'retried-failed': `The free Edge voices are down, so the missing ones were made with ${backupName} in the same voice. ${made} of ${count(total)} ready.`,
      'redone-all': `The free Edge voices are down, so all ${count(total)} were made with ${backupName}, one voice throughout. ${made} of ${total} ready.`,
      declined: `The free Edge voices are down. ${made} of ${count(total)} made; the rest were left for later.`,
      stopped: `The free Edge voices are down and your backup rule is "Stop". ${made} of ${count(total)} made.`,
      'no-backup': `The free Edge voices are down and the backup could not run (${outcome.backupProblem || 'not set up'}). ${made} of ${count(total)} made.`,
    };
    notify(messages[outcome.fallback], { tone: outcome.fallback === 'none' && made === total ? 'success' : 'warning' });
  };

  const generate = async () => {
    if (!pieces.length) { notify('Type or paste the text to speak.', { tone: 'info' }); return; }
    const lineSpeakers = speakerMode ? scriptLines.map((line) => line.speaker) : null;
    // A line whose speaker is a character with a locked voice is spoken with that voice, whatever engine the page is set to.
    const fixed: Array<VoiceSettings | null> | undefined = lineSpeakers && useCharacterVoices
      ? lineSpeakers.map((name) => { const match = name ? speakerCharacters[name] : null; return match ? { ...profileSettings(match.profile), engine: match.profile.engine as VoiceEngine } : null; })
      : undefined;
    const problems = voiceSetupProblems(lineSpeakers, fixed);
    if (problems.length) { notify(`Nothing was spoken. ${problems.join(' ')}`, { tone: 'warning' }); return; }
    const lineSettings = (index: number): VoiceSettings => fixed?.[index] ?? settings;
    // A piece the voices already said this session is reused, so only what is not remembered costs credits.
    const paidCount = pieces.filter((piece, index) => engineIsPaid(lineSettings(index).engine) && pendingVoiceCalls(piece, lineSettings(index), { pronunciations }) > 0).length;
    const reusedCount = pieces.length - pieces.filter((piece, index) => pendingVoiceCalls(piece, lineSettings(index), { pronunciations }) > 0).length;
    // What is sent to the paid engines, in characters of the text as it is spoken (pauses, moods and shown-only words left out, sound cues counted): providers bill by it.
    const countSent = (piece: string, voice: VoiceSettings) => { const plan = planVoiceLine(piece, voice); return [...plan.spoken].length + extraSentCharacters(plan); };
    const paidCharacters = pieces.reduce((sum, piece, index) => (engineIsPaid(lineSettings(index).engine) && pendingVoiceCalls(piece, lineSettings(index), { pronunciations }) > 0 ? sum + countSent(piece, lineSettings(index)) : sum), 0);
    const sizeSentence = paidCharacters ? ` About ${paidCharacters.toLocaleString()} characters are sent.` : '';
    const reuseSentence = reusedCount ? ` ${reusedCount === 1 ? 'One was' : `${reusedCount} were`} already made earlier and ${reusedCount === 1 ? 'is' : 'are'} reused.` : '';
    // The ElevenLabs part of that, set against what the plan still has (read free from the account; nothing is added when it cannot be read).
    const elevenCharacters = pieces.reduce((sum, piece, index) => (lineSettings(index).engine === 'elevenlabs' && pendingVoiceCalls(piece, lineSettings(index), { pronunciations }) > 0 ? sum + countSent(piece, lineSettings(index)) : sum), 0);
    const accountSentence = paidCount > 1 && elevenCharacters > 0 ? await speakQuestionNote(elevenCharacters) : '';
    if (paidCount > 1 && !(await confirmAction(fixed ? `${paidCount} of the ${pieces.length} clips use paid engines. Each one uses provider credits.${sizeSentence}${reuseSentence}${accountSentence ? ` ${accountSentence}` : ''}` : `${paidCount} clips will be made with ${VOICE_ENGINE_LABELS[settings.engine]}. Each one uses provider credits.${sizeSentence}${reuseSentence}${accountSentence ? ` ${accountSentence}` : ''}`, { title: 'Make the voice clips?', confirmLabel: `Make ${pieces.length}` }))) return;
    const batchNumber = (batchCounter.current += 1);
    const batch: Clip[] = pieces.map((piece, index) => {
      const plan = planVoiceLine(piece, lineSettings(index));
      return {
        batch: batchNumber, line: index,
        id: `clip-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, text: plan.shown, raw: piece, silent: plan.speechParts === 0 && plan.pauseSeconds > 0,
        interrupts: plan.interrupts, leadingPause: plan.leadingPause, trailingPause: plan.trailingPause, status: 'making', speaker: lineSpeakers?.[index],
      };
    });
    statsRef.current = { calls: 0, reused: 0 };
    setClips((previous) => [...batch, ...previous]);
    const speakerBatch: SpeakerBatch | undefined = lineSpeakers
      ? { speakers: lineSpeakers, voices: scriptLines.map((line) => voiceForLine(line, speakerVoices, settings.voice)) }
      : undefined;
    const outcome = await runBatch(pieces, 'Making clips', speakerBatch, fixed, (value, item, engine) => setClips((previous) => {
      const waiting = previous.find((clip) => clip.batch === batchNumber && clip.status === 'making' && clip.raw === value);
      return waiting ? previous.map((clip) => (clip === waiting ? { ...clip, status: 'done', item, engine, voice: usedSettings.current.get(item.id), takes: [item], take: 0 } : clip)) : previous;
    }));
    setClips((previous) => previous.map((clip) => {
      const index = batch.findIndex((entry) => entry.id === clip.id);
      if (index < 0) return clip;
      const result = outcome.results[index];
      return 'item' in result
        ? { ...clip, status: 'done', item: result.item, engine: result.engine, error: undefined, voice: usedSettings.current.get(result.item.id), takes: [result.item], take: 0 }
        : { ...clip, status: 'error', error: result.error, engine: result.engine };
    }));
    report(outcome, 'clip');
    void checkNewLinesAgainstReferences(batch.map((clip, index) => ('item' in outcome.results[index] ? { ...clip, item: outcome.results[index].item } : clip)));
  };

  /** The speakers in one recording, so they answer each other (ElevenLabs Text to Dialogue). The lines stay as separate clips when made with Speak. */
  const conversation = settings.engine === 'elevenlabs' && speakerMode && speakers.length > 1 ? scriptLines.map((line) => {
    const plan = planVoiceLine(lineWithMood(line), { ...settings, model: DIALOGUE_MODEL });
    const match = line.speaker && useCharacterVoices ? speakerCharacters[line.speaker] : null;
    return {
      text: audioTagsText(plan.spoken, deliveryTags(parseDirectives(lineWithMood(line)).delivery)), shown: plan.shown, speaker: line.speaker,
      voiceId: match ? (match.profile.engine === 'elevenlabs' ? match.profile.voice : '') : voiceForLine(line, speakerVoices, settings.voice),
    };
  }).filter((turn) => turn.text.trim()) : [];
  const conversationProblem = conversation.length ? dialogueProblem(conversation) : null;
  const speakConversation = async () => {
    const characters = conversation.reduce((sum, turn) => sum + turn.text.length, 0);
    if (!(await confirmAction(`The whole conversation is spoken in one recording with ElevenLabs. About ${characters.toLocaleString()} characters are sent and use your credits.`, { title: 'Speak as one conversation?', confirmLabel: 'Speak it' }))) return;
    setBusy('Speaking the conversation…');
    try {
      const files = await generateDialogue(conversation, (done, total) => { if (total > 1) setBusy(`Speaking part ${done + 1} of ${total}…`); });
      const batch = (batchCounter.current += 1);
      const text = conversation.map((turn) => `${turn.speaker ? `${turn.speaker}: ` : ''}${turn.shown}`).join('\n');
      setClips((previous) => [...files.map((item, line): Clip => ({ id: item.id, batch, line, text: files.length > 1 ? `Part ${line + 1} of ${files.length}: ${item.prompt}` : text, status: 'done', item, engine: 'elevenlabs', takes: [item], take: 0 })), ...previous]);
      notify(files.length > 1 ? `The conversation is ready in ${files.length} parts.` : 'The conversation is ready.', { tone: 'success' });
    } catch (error) {
      notify(errorText(error), { tone: 'warning' });
    } finally {
      setBusy(null);
    }
  };

  const addToMedia = (clip: Clip) => {
    if (!clip.item || clip.addedToMedia) return;
    onAddGeneratedMedia(clip.item);
    setClips((previous) => previous.map((entry) => (entry.id === clip.id ? { ...entry, addedToMedia: true } : entry)));
  };
  const addToTimeline = (clip: Clip) => {
    if (!clip.item) return;
    onAddToTimeline(clip.item);
    setClips((previous) => previous.map((entry) => (entry.id === clip.id ? { ...entry, addedToMedia: true } : entry)));
  };
  const finished = clips.filter((clip) => clip.item);
  /** The finished clips as they were spoken: older batches first, and each batch in script order (the list shows the newest batch on top). */
  const inReadingOrder = (list: Clip[]) => [...list].sort((a, b) => (a.batch ?? 0) - (b.batch ?? 0) || (a.line ?? 0) - (b.line ?? 0));
  /**
   * A script with two or more named speakers lands as a dialogue: each speaker on a track of their own, with a short gap when the
   * speaker changes (a little less when the same one goes on), [interrupt] lines overlapping the line before, and a pause the script
   * wrote left as it is. The louder speakers are turned down to the quietest (never boosted). Returns the sentence to show.
   */
  const placeAsDialogue = async (ordered: Clip[], origin: number): Promise<string> => {
    if (!studioContext) return '';
    const trims = ordered.map((clip) => trimFor(clip.item, estimateNarrationSeconds(clip.text)));
    const lines: DialogueLine[] = ordered.map((clip, index) => ({
      key: clip.id, speaker: clip.speaker ?? null, duration: trims[index].length, silent: clip.silent,
      interrupts: clip.interrupts, leadingPause: clip.leadingPause, trailingPause: clip.trailingPause,
    }));
    const { placements } = layoutDialogue(lines, { origin, gaps: dialogueOptions.gaps ? 'natural' : 'none' });
    let levelling = '';
    const gainBySpeaker = new Map<string, number>();
    if (dialogueOptions.level) {
      setBusy('Measuring how loud each speaker is…');
      const levels = await measureSpeakerLevels(ordered.filter((clip) => !clip.silent).map((clip) => ({ item: clip.item!, speaker: clip.speaker ?? null })));
      const gains = matchSpeakerLevels(levels);
      gains.forEach((entry) => gainBySpeaker.set(entry.track, entry.gain));
      levelling = describeLevelling(gains);
      setBusy(null);
    }
    const spoken = ordered.map((clip, index) => ({ clip, placement: placements[index] })).filter((entry) => !entry.clip.silent);
    const result = placeDialogue(studioContext, spoken.map(({ clip, placement }) => ({
      media: clip.item!, start: placement.start, track: dialogueOptions.tracks ? placement.track : 'Voice',
      length: lines[ordered.indexOf(clip)].duration, sourceIn: trims[ordered.indexOf(clip)].sourceIn, volume: gainBySpeaker.get(trackLabel(clip.speaker)) ?? 1,
    })));
    const trimNote = describeTrims(trims.filter((_, index) => !ordered[index].silent));
    const gaps = placements.filter((placement) => placement.reason === 'overlap').length;
    const pauses = ordered.filter((clip) => clip.silent).length;
    return `${result.placed} lines placed${dialogueOptions.tracks ? ` on ${result.tracks.length} track${result.tracks.length === 1 ? '' : 's'} (${result.tracks.join(', ')})` : ''}${dialogueOptions.gaps ? ', with gaps between turns' : ', back to back'}${gaps ? `, ${gaps} overlapping the line before` : ''}${pauses ? `, ${pauses} pause${pauses === 1 ? '' : 's'} kept as silence` : ''}${trimNote ? `, ${trimNote}` : ''}.${levelling ? ` ${levelling}.` : ''}`;
  };

  const addAllToTimeline = async () => {
    // Reading order, so paragraphs land one after another as the script has them.
    const ordered = inReadingOrder(finished);
    if (!ordered.length) return;
    if (studioContext) {
      const state = studioContext.getState();
      // Start after the last sound already on an audio track, so nothing is covered.
      const end = Math.max(0, ...state.timelineClips.filter((clip) => state.timelineTracks.find((track) => track.id === clip.trackId)?.type === 'audio').map((clip) => clip.end));
      if (isDialogue(ordered.map((clip) => ({ speaker: clip.speaker ?? null })))) {
        notify(await placeAsDialogue(ordered, end), { tone: 'success' });
        setClips((previous) => previous.map((clip) => (clip.item ? { ...clip, addedToMedia: true } : clip)));
        return;
      }
      let at = end;
      const placed = ordered.map((clip) => {
        if (!state.mediaItems.some((item) => item.id === clip.item!.id)) studioContext.actions.addMediaItem(clip.item!);
        const entry = { media: clip.item!, start: at, kind: 'voice' as const };
        at += clip.item!.duration || estimateNarrationSeconds(clip.text);
        return entry;
      });
      const result = placeSounds(studioContext, placed);
      notify(`${result.placed} clip${result.placed === 1 ? '' : 's'} placed one after another on a voice track.`, { tone: 'success' });
    } else {
      ordered.forEach((clip) => onAddToTimeline(clip.item!));
      notify(`${ordered.length} clips added to the Timeline.`, { tone: 'success' });
    }
    setClips((previous) => previous.map((clip) => (clip.item ? { ...clip, addedToMedia: true } : clip)));
  };

  // Captions: the times come from the voice itself (Edge), a transcription, or an estimate; the file says which.
  const [timingBusy, setTimingBusy] = useState<string | null>(null);
  // An ASS file carries the size of the picture it is made for (a wrong shape moves and stretches the text), so the shape is chosen once and remembered.
  const [captionShape, setCaptionShape] = useState<CaptionShape>(() => {
    try { const saved = window.localStorage.getItem('voice_caption_shape_v1'); return saved && saved in CAPTION_SHAPES ? saved as CaptionShape : '16:9'; } catch { return '16:9'; }
  });
  useEffect(() => { try { window.localStorage.setItem('voice_caption_shape_v1', captionShape); } catch { /* storage blocked */ } }, [captionShape]);
  // A look from the caption style library for ASS files; none keeps the original single look, so old exports do not change.
  const [captionStyleId, setCaptionStyleId] = useState<string | null>(() => {
    try { const saved = window.localStorage.getItem('voice_caption_style_v1'); return saved && CAPTION_STYLES.some((style) => style.id === saved) ? saved : null; } catch { return null; }
  });
  const [captionOverrides, setCaptionOverrides] = useState<CaptionStyleOverrides>(() => {
    try { const saved = window.localStorage.getItem('voice_caption_overrides_v1'); const parsed = saved ? JSON.parse(saved) : {}; return parsed && typeof parsed === 'object' ? parsed : {}; } catch { return {}; }
  });
  useEffect(() => { try { if (captionStyleId) window.localStorage.setItem('voice_caption_style_v1', captionStyleId); else window.localStorage.removeItem('voice_caption_style_v1'); } catch { /* storage blocked */ } }, [captionStyleId]);
  useEffect(() => { try { window.localStorage.setItem('voice_caption_overrides_v1', JSON.stringify(captionOverrides)); } catch { /* storage blocked */ } }, [captionOverrides]);
  const captionStyle = (() => { const picked = CAPTION_STYLES.find((style) => style.id === captionStyleId); return picked ? applyCaptionOverrides(picked, captionOverrides) : undefined; })();
  const assLook = { width: CAPTION_SHAPES[captionShape].width, height: CAPTION_SHAPES[captionShape].height, ...(captionStyle ? { style: captionStyle } : {}) };
  // The file's rounded boxes are sized from lines measured in the look's font by the main process (desktop app); see measuredCaptions.ts.
  const withMeasures = <F,>(make: (look: typeof assLook & { measureLine?: StyledAssOptions['measureLine'] }) => F): Promise<F> => withLineMeasures((measureLine) => make(measureLine ? { ...assLook, measureLine } : assLook));
  const saveCaptions = async (clip: Clip, format: CaptionFormat) => {
    if (!clip.item) return;
    const file = await withMeasures((look) => captionsForClip({ text: clip.text, item: clip.item!, speaker: clip.speaker }, format, look));
    if (!file.words) { notify('This clip has no text to caption.', { tone: 'info' }); return; }
    downloadTextFile(file.filename, file.content, file.mimeType);
    notify(`${file.filename} saved, ${describeTimingSource(file.source)}.`, { tone: file.source === 'estimated' ? 'warning' : file.source === 'sound' ? 'info' : 'success' });
  };
  const saveAllCaptions = async (format: CaptionFormat) => {
    // Oldest first, one after another like "All to Timeline".
    const ordered = inReadingOrder(finished).map((clip) => ({ text: clip.text, item: clip.item!, speaker: clip.speaker }));
    if (!ordered.length) return;
    const file = await withMeasures((look) => captionsForClips(ordered, format, 'voice-clips', 0, look));
    if (!file.words) { notify('The clips have no text to caption.', { tone: 'info' }); return; }
    downloadTextFile(file.filename, file.content, file.mimeType);
    notify(`${file.filename} saved for ${ordered.length} clip${ordered.length === 1 ? '' : 's'}${file.source === 'estimated' ? ', with at least one clip estimated from its text' : file.source === 'sound' ? ', with at least one clip placed by the speech in its sound' : ''}.`, { tone: file.source === 'estimated' ? 'warning' : file.source === 'sound' ? 'info' : 'success' });
  };
  const getWordTimings = async (clip: Clip) => {
    if (!clip.item || timingBusy) return;
    const provider = transcriptionProviderLabel();
    if (!transcriptionIsFree() && !(await confirmAction(`The audio of this clip is sent to ${provider} once, to get the time of every word. This can use ${provider} credits.${transcriptionKeyTermsNote(termsForTranscription.length)}`, { title: 'Get word timings?', confirmLabel: 'Get word timings' }))) return;
    setTimingBusy(clip.id);
    try {
      const { provider: used, ...timed } = await transcribeClipWordTimings(clip.item, { keyTerms: termsForTranscription });
      // A line with [[shown|spoken]] was transcribed as spoken: the words captions show take the time of the ones they replace.
      const wordTimings = clip.raw && timed.wordTimings ? shownTimings(clip.raw, timed.wordTimings) : timed.wordTimings;
      setClips((previous) => previous.map((entry) => {
        if (entry.id !== clip.id || !entry.item) return entry;
        const updated = { ...entry.item, ...timed, wordTimings };
        return { ...entry, item: updated, takes: entry.takes?.map((take) => (take.id === updated.id ? updated : take)) };
      }));
      notify(`Word timings added from ${used === 'gemini' ? 'Gemini' : 'ElevenLabs Scribe'}. Captions for this clip now follow the voice.`, { tone: 'success' });
    } catch (error) {
      notify(errorText(error), { tone: 'warning' });
    } finally {
      setTimingBusy(null);
    }
  };

  /**
   * Hears each clip again: it is transcribed once and what was heard is compared with what was meant to be said (the line with the pronunciation
   * list applied). A clip is flagged, never changed. The transcription also gives a clip without word times its word times.
   */
  /** Does each clip still sound like the others of its speaker? Fingerprints every clip on this computer and compares them (free, nothing is sent out). */
  const checkVoices = async (list: Clip[]) => {
    const targets = list.filter((clip) => clip.item && !clip.silent);
    const groupOf = (clip: Clip) => clip.speaker || clip.voice?.voice || settings.voice;
    // A speaker named like a character that has a reference voice is compared with that reference (one clip is then enough); the others with each other.
    const references = referenceVoicesForGroups([...new Set(targets.map(groupOf))], characters);
    if (targets.length < (Object.keys(references).length ? 1 : 2) || busy || timingBusy) return;
    if (!speakerStatus?.installed) { notify('Install the speaker tools first: open "Speaker tools (offline)" under the voice settings and press Install. They are free and run on this computer.', { tone: 'info' }); return; }
    setBusy(`Checking voices 0 of ${targets.length}…`);
    try {
      // Clips of one speaker (or, with no names, of one voice) are compared with each other.
      const result = await checkClipsForDrift(
        targets.map((clip) => ({ id: clip.item!.id, name: clip.text.slice(0, 40), group: groupOf(clip), item: clip.item! })),
        { references, onProgress: (done, total) => setBusy(`Checking voices ${done} of ${total}…`) },
      );
      setDrift(Object.fromEntries(result.rows.map((row) => [row.id, row])));
      setDriftNote(result.summary);
    } catch (error) {
      notify(errorText(error), { tone: 'warning' });
    } finally {
      setBusy(null);
    }
  };

  /**
   * The new lines of characters that have a reference voice are compared with it, free and offline (when the speaker tools are installed): a line that sounds
   * like someone else is marked "different voice" and announced, before anyone uses it. The lines are made either way; this is a help. `whose` says which
   * character a line is for (the speaker of the script line unless told otherwise: a voice changed into a character is for that character).
   */
  const checkNewLinesAgainstReferences = async (made: Clip[], whose: (clip: Clip) => string | undefined = (clip) => clip.speaker) => {
    if (!speakerStatus?.installed) return;
    const names = [...new Set(made.map(whose).filter((name): name is string => Boolean(name)))];
    const references = referenceVoicesForGroups(names, characters);
    const targets = made.filter((clip) => clip.item && !clip.silent && whose(clip) && references[whose(clip) as string]);
    if (!targets.length) return;
    try {
      const result = await checkClipsForDrift(targets.map((clip) => ({ id: clip.item!.id, name: clip.text.slice(0, 40), group: whose(clip), item: clip.item! })), { references });
      setDrift((previous) => ({ ...previous, ...Object.fromEntries(result.rows.map((row) => [row.id, row])) }));
      const off = result.rows.filter((row) => row.verdict === 'different').length;
      if (off) notify(`${off} new line${off === 1 ? '' : 's'} may not sound like the reference voice of the character. Listen to ${off === 1 ? 'it' : 'them'}: marked "different voice" in the clip list.`, { tone: 'warning' });
    } catch { /* the check is a help: the lines were made either way */ }
  };

  const checkSpeech = async (list: Clip[]) => {
    const targets = list.filter((clip) => clip.item && !clip.silent && clip.raw);
    if (!targets.length || timingBusy || busy) return;
    const provider = transcriptionProviderLabel();
    const subject = targets.length === 1 ? 'The sound of this clip is' : `The sound of ${targets.length} clips is`;
    if (!transcriptionIsFree() && !(await confirmAction(`${subject} sent to ${provider}, one request for each, to hear what was said and compare it with the text. This can use ${provider} credits.${transcriptionKeyTermsNote(termsForTranscription.length)}`, { title: 'Check what was said?', confirmLabel: targets.length === 1 ? 'Check' : `Check ${targets.length}` }))) return;
    cancelRef.current = false;
    const results: SpeechCheck[] = [];
    let failure = '';
    for (let index = 0; index < targets.length; index += 1) {
      if (cancelRef.current) break;
      const clip = targets[index];
      setBusy(`Checking ${index + 1} of ${targets.length}…`);
      try {
        const { provider: _used, ...timed } = await transcribeClipWordTimings(clip.item!, { keyTerms: termsForTranscription });
        const heard = (timed.wordTimings || []).map((word) => word.text).join(' ');
        // What the clip's own voice was asked to read: entries for that voice or its language count, as they did when it spoke.
        const spokenText = planVoiceLine(clip.raw!, clip.voice ?? settings).spoken;
        const intended = applyPronunciations(spokenText, pronunciations, pronunciationContext((clip.voice ?? settings).voice, spokenText));
        const check = compareSpoken(intended, heard);
        results.push(check);
        setClips((previous) => previous.map((entry) => {
          if (entry.id !== clip.id || !entry.item) return entry;
          const hadTimes = Boolean(entry.item.wordTimings?.length);
          const updated = hadTimes ? entry.item : { ...entry.item, ...timed, wordTimings: clip.raw && timed.wordTimings ? shownTimings(clip.raw, timed.wordTimings) : timed.wordTimings };
          return { ...entry, item: updated, takes: entry.takes?.map((take) => (take.id === updated.id ? updated : take)), check: { ...check, itemId: updated.id } };
        }));
      } catch (error) {
        failure = errorText(error);
        break;
      }
    }
    setBusy(null);
    const worst = results.some((entry) => entry.verdict !== 'ok');
    notify(results.length ? `${describeChecks(results)}${failure ? ` It stopped: ${failure}` : ''}` : failure || 'Nothing was checked.', { tone: failure || worst ? 'warning' : 'success' });
    if (results.length === 1) setCheckOpen(targets[0].id);
  };
  /** A word the voice skipped goes in the pronunciation list as "write → say as" with the same word, ready to be changed. */
  const addMissingWord = (word: string) => {
    if (!word.trim()) return;
    setPronunciations((previous) => (previous.some((entry) => entry.write.trim().toLowerCase() === word.trim().toLowerCase()) ? previous : [...previous, { write: word.trim(), say: word.trim() }]));
    setShowPronunciations(true);
    notify(`"${word.trim()}" is in the pronunciation list. Change "Say as" to how it should sound, then speak the line again.`, { tone: 'info' });
  };

  // Characters whose locked voice is an ElevenLabs voice: the voices a clip can be changed into.
  const eleven = useMemo(() => characters.flatMap((character) => { const match = voiceForShot(character.id, characters); return match && match.profile.engine === 'elevenlabs' ? [match] : []; }), [characters]);
  const conversionPlan = useMemo(() => planCharacterConversions(
    clips.filter((clip) => clip.item && !clip.silent).map((clip) => ({ id: clip.id, speaker: clip.speaker ?? null, voice: clip.voice, convertedTo: clip.convertedTo && clip.convertedTo.itemId === clip.item!.id ? clip.convertedTo.voiceId : undefined })),
    characters,
  ), [clips, characters]);
  /**
   * Changes the voice of finished clips with the ElevenLabs voice changer: the words, timing and delivery stay, the voice becomes the
   * target's. The clip you had stays as an earlier take, so a change can be undone with the arrows. One request for each clip.
   */
  const changeVoices = async (jobs: Array<{ clip: Clip; target: ConvertTarget }>, removeNoise: boolean) => {
    if (!jobs.length || busy || timingBusy) return;
    let hasKey = false;
    try { hasKey = Boolean(window.localStorage.getItem(ELEVENLABS_KEY_STORAGE)); } catch { /* storage blocked */ }
    if (!hasKey) { notify('Add your ElevenLabs key in Settings first: the voice changer is an ElevenLabs service.', { tone: 'warning' }); return; }
    const targets = describeTargets({ items: jobs.map((job) => ({ clipId: job.clip.id, target: job.target })), skipped: [] });
    const subject = jobs.length === 1 ? 'The sound of this clip is' : `The sound of ${jobs.length} clips is`;
    if (!(await confirmAction(`${subject} sent to ElevenLabs' voice changer, one request each, and changed into ${targets}. The words, timing and delivery stay; the voice changes. This uses ElevenLabs credits. The clips you have now stay as earlier takes.`, { title: 'Change the voice?', confirmLabel: jobs.length === 1 ? 'Change voice' : `Change ${jobs.length}` }))) return;
    cancelRef.current = false;
    const warnings = new Set<string>();
    let made = 0;
    let failure = '';
    for (let index = 0; index < jobs.length; index += 1) {
      if (cancelRef.current) break;
      const { clip, target } = jobs[index];
      setBusy(`Changing the voice ${index + 1} of ${jobs.length}…`);
      try {
        const result = await convertClipVoice(clip.item!, target, { removeBackgroundNoise: removeNoise, language: clipLanguage(clip.voice) });
        if (result.warning) warnings.add(result.warning);
        setClips((previous) => previous.map((entry) => (entry.id === clip.id
          ? { ...entry, item: result.item, addedToMedia: false, takes: [...(entry.takes ?? (entry.item ? [entry.item] : [])), result.item], take: entry.takes?.length ?? 1, convertedTo: { itemId: result.item.id, voiceId: target.voiceId, label: target.label } }
          : entry)));
        made += 1;
        // A voice changed into a character's is compared with that character's reference voice.
        void checkNewLinesAgainstReferences([{ ...clip, item: result.item }], () => target.characterName);
      } catch (error) {
        failure = errorText(error);
        break;
      }
    }
    setBusy(null);
    const note = [...warnings].join(' ');
    notify(made
      ? `${made} clip${made === 1 ? '' : 's'} changed into ${targets}.${failure ? ' It stopped: ' + failure : ''}${note ? ' ' + note : ''} The clip you had is the earlier take: use the arrows to compare.`
      : failure || 'Nothing was changed.', { tone: failure || note ? 'warning' : 'success' });
  };
  /** The target chosen in a clip's panel: a locked character voice or a typed ElevenLabs voice id. */
  const panelTarget = (clip: Clip): ConvertTarget | null => {
    const choice = convertTarget || (clip.speaker && eleven.find((match) => voiceForSpeaker(clip.speaker!, characters)?.character.id === match.character.id) ? `char:${voiceForSpeaker(clip.speaker, characters)!.character.id}` : eleven[0] ? `char:${eleven[0].character.id}` : 'id');
    if (choice.startsWith('char:')) {
      const match = eleven.find((entry) => entry.character.id === choice.slice(5));
      return match ? { voiceId: match.profile.voice.trim(), label: match.character.name, characterId: match.character.id, characterName: match.character.name } : null;
    }
    const typed = convertVoiceId.trim();
    return typed ? { voiceId: typed, label: 'the ElevenLabs voice' } : null;
  };

  const voiceStoryboard = async (redo: boolean) => {
    const todo = narratedShots.filter((shot) => redo || !shot.voiceoverUrl);
    if (!todo.length) { notify(narratedShots.length ? 'Every narrated shot already has a recording.' : 'No storyboard shot has narration text. Send scenes from ScriptFlow with narration first.', { tone: 'info' }); return; }
    // A shot that names a character with a locked voice (voiceCharacterId) is recorded in that voice.
    const fixed: Array<VoiceSettings | null> = todo.map((shot) => {
      const match = useCharacterVoices ? voiceForShot(shot.voiceCharacterId, characters) : null;
      return match ? { ...profileSettings(match.profile), engine: match.profile.engine as VoiceEngine } : null;
    });
    const characterLines = fixed.filter(Boolean).length;
    const pageLines = todo.length - characterLines;
    const problems = voiceSetupProblems(todo.map((shot) => characters.find((entry) => entry.id === shot.voiceCharacterId)?.name ?? null), fixed);
    if (problems.length) { notify(`Nothing was recorded. ${problems.join(' ')}`, { tone: 'warning' }); return; }
    const voiceName = usesNeuralVoiceList(settings.engine) ? edgeVoiceShortLabel(settings.voice) : settings.voice || 'default voice';
    const paidCount = todo.filter((_, index) => engineIsPaid(fixed[index]?.engine ?? settings.engine)).length;
    const lines = `${todo.length} storyboard line${todo.length === 1 ? '' : 's'}`;
    const question = characterLines === 0
      ? `${lines} will be recorded with ${VOICE_ENGINE_LABELS[settings.engine]} (${voiceName}), the same voice for every shot.${engineIsPaid(settings.engine) ? ' Each recording uses provider credits.' : ''}`
      : `${lines} will be recorded: ${[pageLines ? `${pageLines} with ${VOICE_ENGINE_LABELS[settings.engine]} (${voiceName})` : '', `${characterLines} in their character's voice`].filter(Boolean).join(' and ')}.${paidCount ? ` ${paidCount === 1 ? 'One recording uses' : `${paidCount} recordings use`} provider credits.` : ''}`;
    if (!(await confirmAction(question, { title: 'Voice the storyboard?', confirmLabel: `Record ${todo.length}` }))) return;
    statsRef.current = { calls: 0, reused: 0 };
    const startedIn = projectSerial();
    const outcome = await runBatch(todo.map((shot) => String(shot.voiceoverText).trim()), 'Recording lines', undefined, fixed);
    if (projectSerial() !== startedIn) { notify('Another project is open, so the recordings were not put on any shot. They are in the voice history.', { tone: 'warning' }); return; }
    outcome.results.forEach((result, index) => {
      if (!('item' in result)) return;
      const shot = todo[index];
      const named = { ...result.item, name: `Shot ${shot.shot} narration.${result.item.name.split('.').pop() || 'mp3'}` };
      onAddGeneratedMedia(named);
      setShotPrompts((previous) => previous.map((entry) => (entry.shot === shot.shot ? { ...entry, ...withVoiceover(entry, named.url), voiceoverDurationSeconds: named.duration ?? entry.voiceoverDurationSeconds } : entry)));
    });
    report(outcome, 'storyboard line');
  };

  const placeUnderShots = () => {
    if (!studioContext) { notify('The Timeline is not available here.', { tone: 'warning' }); return; }
    const spans = shotSpans(studioContext.getState(), shotPrompts);
    const placed = shotPrompts
      .filter((shot) => shot.voiceoverUrl && spans.has(shot.shot))
      .map((shot) => {
        const media = studioContext.getState().mediaItems.find((item) => item.url === shot.voiceoverUrl);
        return media ? { media, start: spans.get(shot.shot)!.start, kind: 'voice' as const } : null;
      })
      .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));
    if (!placed.length) { notify(spans.size === 0 ? 'No shot has a clip on the Timeline yet.' : 'No recorded shot is on the Timeline.', { tone: 'info' }); return; }
    const result = placeSounds(studioContext, placed);
    notify(`${result.placed} recording${result.placed === 1 ? '' : 's'} placed at the start of their shots.`, { tone: 'success' });
  };

  const labelClass = 'text-[11px] font-semibold uppercase tracking-wide text-fg-muted';
  const azureBox = (
    <div className="flex flex-col gap-1 rounded-lg border border-fg/10 p-2" data-testid="azure-credentials">
      <span className="text-[11px] text-fg-muted">Azure Speech key and region (Azure portal → Speech resource → Keys and Endpoint). Stored on this computer only.</span>
      <input className="app-input app-input--compact text-xs" type="password" placeholder="Key" value={azure.key} onChange={(event) => saveAzure({ ...azure, key: event.target.value })} aria-label="Azure Speech key" autoComplete="off" />
      <div className="flex gap-1">
        <input className="app-input app-input--compact flex-1 text-xs" placeholder="Region, e.g. centralindia" value={azure.region} onChange={(event) => saveAzure({ ...azure, region: event.target.value })} aria-label="Azure Speech region" />
        <button type="button" className="app-button app-secondary text-[11px]" disabled={!hasAzureCredentials(azure)} onClick={() => void testAzure()}>Test</button>
      </div>
      {azureStatus && <span className="text-[11px] text-fg-subtle" role="status">{azureStatus}</span>}
    </div>
  );
  const words = wordCount(script.shown);
  // A voice for another language than the text (Devanagari text with an English voice) reads it badly: say so.
  const elevenModel = speechModelList.find((entry) => entry.id === speechModelFor(settings.model, script.shown));
  const languageNote = usesNeuralVoiceList(settings.engine) ? voiceLanguageNote(script.shown, settings.voice)
    : settings.engine === 'elevenlabs' ? modelLanguageNote(elevenModel, script.shown, speechModelList) : null;
  /** The ElevenLabs model a clip was made with: the one its voice recorded (empty means the account default), and only a clip with no record takes the page's choice. */
  const clipModel = (clip: Clip, engine: string): string => speechModelFor(clip.voice ? clip.voice.model : engine === settings.engine ? settings.model : undefined, clip.text);
  /** How a clip's line was said when it holds a mood or a speed: what changed for the engine it was made with, or that the engine ignores it. */
  const deliveryNote = (clip: Clip): string => {
    const engine = clip.voice?.engine || clip.engine || settings.engine;
    const delivery = parseDirectives(clip.raw || '').delivery;
    // A model that takes no style setting is not sent a mood's change of speed, stability and style.
    const modelId = clipModel(clip, engine);
    if (engine === 'elevenlabs' && delivery && !usesAudioTags(modelId) && speechModelList.find((entry) => entry.id === modelId)?.canUseStyle === false) return `${delivery.mood || `speed ${delivery.speed}×`}: this ElevenLabs model takes no speed, stability or style change, so the line is said as usual`;
    return describeDelivery(delivery, engine, modelId);
  };
  /** Why the speed, stability, similarity and style set on the page are not sent with a model ('' when they are): a model that takes no style setting, and Eleven v3, which is directed with tags. */
  const elevenSettingsUnavailable = (model: string | undefined): string => {
    if (usesAudioTags(model)) return 'Eleven v3 and the later models are directed with audio tags (moods and sound cues), so these settings are not sent with them.';
    if (speechModelList.find((entry) => entry.id === (model || DEFAULT_SPEECH_MODEL))?.canUseStyle === false) return 'This ElevenLabs model takes no speed, stability, similarity or style setting, so these are not sent with it.';
    return '';
  };
  /** The speed, stability and the rest that were set on the page for the ElevenLabs voice a clip was made with, and whether its model took them. */
  const tuningNote = (clip: Clip): string => {
    const engine = clip.voice?.engine || clip.engine || settings.engine;
    const words = engine === 'elevenlabs' ? describeTuning(effectiveTuning(clip.voice)) : '';
    if (!words) return '';
    return elevenSettingsUnavailable(clipModel(clip, engine) === DEFAULT_SPEECH_MODEL ? undefined : clipModel(clip, engine)) ? `Voice settings set on the page (${words}): not sent, this model takes none` : `Voice settings set on the page: ${words}`;
  };
  /** What the voice a clip was made with did with the sound cues of its line ([laughs]): sent where they stand, or left out. */
  const cueNote = (clip: Clip): string => {
    const engine = clip.voice?.engine || clip.engine || settings.engine;
    const modelId = clipModel(clip, engine);
    return describeCues(parseDirectives(clip.raw || '').cues, engine, modelId);
  };
  /** How long a script line took to say, when a clip of that line has been made (the newest one). Lines with a speaker name are matched without it. */
  const spokenSeconds = (rawLine: string): number | undefined => {
    // A line of a dub script has the length of the original line it came from: that is the room its translation has.
    const slot = dub?.slots.find((entry) => entry.source === rawLine.trim());
    if (slot) return Math.max(0.1, Math.round((slot.end - slot.start) * 10) / 10);
    const named = speakerPrefix(rawLine);
    const wanted = new Set([rawLine.trim(), named ? lineWithMood({ text: named.rest.trim(), mood: named.mood }) : ''].filter(Boolean));
    const found = clips.find((clip) => clip.item && !clip.silent && clip.raw && wanted.has(clip.raw.trim()))?.item;
    // With the quiet cut on placement, a line takes only its speech.
    return found ? (found.duration ? trimFor(found, found.duration).length : undefined) : undefined;
  };
  /**
   * How a spoken translation of a dub line fits, judged the way placing the dub will judge it: with the fit mode chosen in the dub box and the quiet
   * between its slot and the next original line. Null for a line that is not a line of the dub (the box then compares it with the original's length).
   */
  const dubFitFor = (rawLine: string, seconds: number) => {
    const slot = dub?.slots.find((entry) => entry.source === rawLine.trim());
    if (!dub || !slot) return null;
    return fitDubLine(Math.max(0, slot.end - slot.start), seconds, dubQuietAfter(slot, dub.slots.filter((other) => other !== slot)), dubFit).fit;
  };
  const translateNames = [...new Set([...speakers, ...characters.map((entry) => entry.name)].filter(Boolean))];
  /**
   * Puts the voiced lines of the dub on the Timeline: each starts where the original was said, on the track of its speaker. A line is
   * matched to its slot by its place in the text box, and to its clip by its text, so the text box must still hold the lines that were spoken.
   */
  /** A new choice for the original sound applies at once to a dub that is already placed (the lines are not placed again). */
  const chooseOriginalSound = (mode: OriginalSoundMode) => {
    setDubOriginal(mode);
    const placed = dubPlaced.current;
    if (!dub || !placed || !studioContext || !dub.onTimeline) return;
    const notes: string[] = [];
    studioContext.actions.setTimelineClips(studioContext.getState().timelineClips.map((clip) => {
      if (clip.mediaId !== dub.mediaId) return clip;
      const result = applyOriginalSound(clip, mode, placed.windows);
      if (result.note && !notes.includes(result.note)) notes.push(result.note);
      return result.clip;
    }));
    if (notes.length) { setDubSummary(notes.join(' ')); notify(notes.join(' '), { tone: 'success' }); }
  };
  /**
   * Cuts each speaker's clean lines out of the clip being dubbed and opens the Character voices dialog with them, so each voice is made
   * only after the dialog's question of whose voice it is. A character is created for a speaker who has none (named like the speaker).
   */
  const keepSpeakerVoices = async (plans: SpeakerSamplePlan[]) => {
    if (!dub || !studioContext) return;
    const media = studioContext.getState().mediaItems.find((item) => item.id === dub.mediaId);
    if (!media) { notify('The clip is no longer in the Media Bin.', { tone: 'warning' }); return; }
    const usable = plans.filter((plan) => plan.ranges.length > 0);
    if (!usable.length) { notify('No speaker has a clean line to learn from.', { tone: 'info' }); return; }
    setBusy('Cutting out the speakers\' lines…');
    try {
      const pieces = await decodeMediaRanges(media, usable.flatMap((plan) => plan.ranges.map((range) => ({ start: range.start, end: range.end, name: `${plan.speaker} ${Math.floor(range.start / 60)}:${(range.start % 60).toFixed(1).padStart(4, '0')}` }))));
      let at = 0;
      const created: ReferenceItem[] = [];
      const ids: Record<string, string> = {};
      const samples: Record<string, SampleInput[]> = {};
      for (const plan of usable) {
        const existing = characters.find((entry) => entry.name.trim().toLowerCase() === plan.speaker.trim().toLowerCase());
        const id = existing?.id ?? `char-${Date.now()}-${created.length}`;
        if (!existing) created.push({ id, type: 'character', name: plan.speaker, description: `Voice made from "${dub.mediaName}".`, prompt: '', imageUrl: null, isGenerating: false, tags: [], characterBackground: 'white', characterPerspective: 'full_body' });
        ids[plan.speaker] = id;
        samples[id] = pieces.slice(at, at + plan.ranges.length);
        at += plan.ranges.length;
      }
      if (created.length) setReferences((previous) => [...previous, ...created]);
      setDialogSeed({ characterId: ids[usable[0].speaker], samples });
      setCharacterDialog(true);
      notify(`Lines of ${usable.length} speaker${usable.length === 1 ? '' : 's'} are in the Character voices dialog${created.length ? ` (${created.length} new character${created.length === 1 ? '' : 's'} named after the speakers)` : ''}. Say whose voice each is, then make the voices.`, { tone: 'success' });
    } catch (failure) {
      notify(errorText(failure), { tone: 'warning' });
    } finally {
      setBusy(null);
    }
  };
  const matchDubLines = () => {
    const scriptLines = text.split(/\r\n?|\n/);
    const entries: DubEntry[] = [];
    const found: Clip[] = [];
    let missing = 0;
    for (const slot of dub?.slots ?? []) {
      const line = scriptLines[slot.lineIndex] ?? '';
      const prefix = speakerPrefix(line);
      const words = (prefix ? lineWithMood({ text: prefix.rest.trim(), mood: prefix.mood }) : line).trim();
      const clip = words ? clips.find((entry) => entry.item && !entry.silent && entry.raw && entry.raw.trim() === words) : undefined;
      if (!clip?.item) { missing += 1; continue; }
      const trim = trimFor(clip.item, estimateNarrationSeconds(clip.text));
      entries.push({ slot, speaker: prefix ? prefix.speaker : null, clipSeconds: trim.length, ...(trim.trimmed ? { sourceIn: trim.sourceIn } : {}) });
      found.push(clip);
    }
    return { entries, found, missing };
  };
  /** Subtitles of the dub, as SRT or WebVTT: the text of each voiced line at the time the original was said (times of the original clip). */
  const saveDubSubtitles = async (format: CaptionFormat) => {
    if (!dub) return;
    const { entries, found, missing } = matchDubLines();
    if (!entries.length) { notify('No line of the text box has a voice clip yet. Press Speak first.', { tone: 'info' }); return; }
    // Times of the original clip, so no origin; a line that is sped up to fit has its words earlier by the same factor.
    const plan = planDubPlacements(entries, 0, { mode: dubFit, allSlots: dub.slots });
    const file = await withMeasures((look) => captionsAtTimes(found.map((clip, index) => ({ text: clip.text, item: clip.item!, speaker: entries[index].speaker, start: entries[index].slot.start, speed: plan[index].speed, sourceIn: entries[index].sourceIn })), format, 'dub-subtitles', look));
    downloadTextFile(file.filename, file.content, file.mimeType);
    notify(`${file.filename} saved: ${entries.length} line${entries.length === 1 ? '' : 's'}, at the times of the original clip, ${describeTimingSource(file.source)}${missing ? `; ${missing} without a voice clip yet are left out` : ''}.`, { tone: file.source === 'estimated' || missing ? 'warning' : 'success' });
  };
  const placeDub = () => {
    if (!dub) return;
    if (!studioContext) { notify('The Timeline is not available here.', { tone: 'warning' }); return; }
    const { entries, found, missing } = matchDubLines();
    if (!entries.length) { notify('No line of the text box has a voice clip yet. Press Speak first.', { tone: 'info' }); return; }
    const placements = planDubPlacements(entries, dub.origin, { mode: dubFit, allSlots: dub.slots });
    // The original sound is set in the same write as the new lines, so nothing is lost between two updates.
    const windows = placements.map((placement) => ({ start: placement.start, end: placement.end }));
    const notes: string[] = [];
    const earlier = new Set(dubPlaced.current?.clipIds ?? []);
    const placed = placeDialogue(
      studioContext,
      placements.map((placement, index) => ({ media: found[index].item!, start: placement.start, track: placement.track, length: entries[index].clipSeconds, sourceIn: entries[index].sourceIn, speed: placement.speed })),
      {
        // Placing again replaces the lines placed before, so the Timeline never holds two dubs.
        adjust: (existing) => existing.filter((clip) => !earlier.has(clip.id)).map((clip) => {
          if (!dub.onTimeline || clip.mediaId !== dub.mediaId) return clip;
          const result = applyOriginalSound(clip, dubOriginal, windows);
          if (result.note && !notes.includes(result.note)) notes.push(result.note);
          return result.clip;
        }),
      },
    );
    dubPlaced.current = { clipIds: placed.clipIds, windows };
    const trimmedLines = entries.filter((entry) => entry.sourceIn !== undefined).length;
    const summary = `${describeDubPlacement(placements, missing)}${trimmedLines ? ` The quiet at the start of ${trimmedLines === entries.length ? 'every line' : `${trimmedLines} of ${entries.length} lines`} was cut, so each starts when its original line does.` : ''}${earlier.size ? ' The lines placed before were replaced.' : ''}${dub.onTimeline ? '' : ' The original clip is not on the Timeline, so the lines start from 0 s.'}${notes.length ? ` ${notes.join(' ')}` : ''}`;
    setDubSummary(summary);
    setClips((previous) => previous.map((clip) => (found.includes(clip) ? { ...clip, addedToMedia: true } : clip)));
    notify(summary, { tone: placements.some((placement) => placement.fit.level === 'long') || missing ? 'warning' : 'success' });
  };

  /** Puts a snippet in the text box at the cursor (after the selection), and puts the cursor after it. */
  const insertAtCursor = (snippet: string, select?: [number, number]) => {
    const box = textBox.current;
    const at = box ? box.selectionEnd : text.length;
    setText(text.slice(0, at) + snippet + text.slice(at));
    window.requestAnimationFrame(() => {
      box?.focus();
      if (select) box?.setSelectionRange(at + select[0], at + select[1]); else box?.setSelectionRange(at + snippet.length, at + snippet.length);
    });
  };
  /** [[shown|spoken]] around the selected words (they stay as the shown part), with "spoken" selected to type over. */
  const insertPair = () => {
    const box = textBox.current;
    const from = box ? box.selectionStart : text.length;
    const to = box ? box.selectionEnd : text.length;
    const chosen = text.slice(from, to).trim();
    const shown = chosen || 'shown';
    const snippet = `[[${shown}|spoken]]`;
    setText(text.slice(0, from) + snippet + text.slice(to));
    window.requestAnimationFrame(() => { box?.focus(); box?.setSelectionRange(from + shown.length + 3, from + shown.length + 9); });
  };
  /** Speaks one clip's line again with the same voice, as a new take. The earlier takes stay: step through them with the arrows. */
  const newTake = async (clip: Clip) => {
    if (!clip.raw || !clip.item || takeBusy || busy) return;
    const voice = clip.voice ?? settings;
    if (engineIsPaid(voice.engine) && !(await confirmAction('One new recording will use provider credits.', { title: 'Speak this line again?', confirmLabel: 'New take' }))) return;
    setTakeBusy(clip.id);
    statsRef.current = { calls: 0, reused: 0 };
    try {
      const take = clip.takes?.length ?? 1;
      const item = await speakLine(clip.raw, voice, take);
      setClips((previous) => previous.map((entry) => (entry.id === clip.id ? { ...entry, status: 'done', item, error: undefined, addedToMedia: false, takes: [...(entry.takes ?? (entry.item ? [entry.item] : [])), item], take } : entry)));
      // A new take of a line is compared with the reference voice of its character, like the lines of a batch.
      void checkNewLinesAgainstReferences([{ ...clip, item }]);
    } catch (error) {
      notify(errorText(error), { tone: 'warning' });
    } finally {
      setTakeBusy(null);
    }
  };
  /**
   * Cleans one clip (low rumble and mains hum out, the level brought to -16 LUFS) into a new take: it keeps the words, their timing and the clip
   * you had, which stays as an earlier take. Made for a recording; a voice made by an engine has nothing to clean.
   */
  const cleanClip = async (clip: Clip) => {
    if (!clip.item || takeBusy || busy) return;
    setTakeBusy(clip.id);
    try {
      const { cleanMediaItem } = await import('../services/voiceCleanClip');
      const { item, summary } = await cleanMediaItem(clip.item);
      setClips((previous) => previous.map((entry) => (entry.id === clip.id ? { ...entry, status: 'done', item, error: undefined, addedToMedia: false, takes: [...(entry.takes ?? (entry.item ? [entry.item] : [])), item], take: (entry.takes ?? [entry.item]).length } : entry)));
      notify(`Cleaned: ${summary} The clip you had is the earlier take.`, { tone: 'success' });
    } catch (error) {
      notify(errorText(error), { tone: 'warning' });
    } finally {
      setTakeBusy(null);
    }
  };
  const chooseTake = (clip: Clip, index: number) => {
    const item = clip.takes?.[index];
    if (!item) return;
    setClips((previous) => previous.map((entry) => (entry.id === clip.id ? { ...entry, item, take: index, addedToMedia: false } : entry)));
  };

  return (
    <div className="studio-workspace voice-studio-workspace w-full h-full bg-surface text-fg flex flex-col overflow-hidden" data-testid="voice-studio-workspace">
      <div className="gn-bar-wrap px-3 pt-3">
      <ActionBar title="Voice" hint="Text to speech: pick a voice, speak a script, put it on the Timeline or under your shots.">
        {edgeReady && (
          <button type="button" onClick={() => void recheckEdge()} title={health?.error ? `${health.error}\nClick to check again.` : 'Click to check the free Edge voices again.'}
            className={`rounded-full px-3 py-1 text-[11px] ${!health ? 'bg-fg/5 text-fg-muted' : health.ok ? 'bg-success/15 text-success' : 'bg-danger/15 text-danger'}`} data-testid="edge-health">
            {!health ? 'Edge voices: not checked' : health.ok ? 'Edge voices: working' : `Edge voices: down since ${formatDay(health.failingSince || health.checkedAt)}`}
          </button>
        )}
        <select className="app-select" aria-label="Voice engine" title="Voice source" value={settings.engine} onChange={(event) => setEngine(event.target.value as typeof settings.engine)}>
          {VOICE_ENGINES.map((engine) => <option key={engine} value={engine}>{VOICE_ENGINE_LABELS[engine]}</option>)}
        </select>
        <button type="button" className="app-button app-secondary text-xs" onClick={() => { setDialogSeed(null); setCharacterDialog(true); }} title="Give each character one voice that the Voice page and the storyboard use" data-testid="open-character-voices">
          Character voices{characters.length ? ` (${lockedCount}/${characters.length})` : ''}
        </button>
        {busy && (
          <span className="flex items-center gap-2 rounded-full bg-accent/10 px-3 py-1 text-xs text-accent" role="status">
            {busy}<button type="button" className="underline" onClick={() => { cancelRef.current = true; }}>Stop</button>
          </span>
        )}
        <button type="button" className="app-button app-primary ml-auto" disabled={Boolean(busy) || !pieces.length} onClick={() => void generate()}>
          Speak {pieces.length > 1 ? `${pieces.length} clips` : ''}
        </button>
      </ActionBar>
      </div>

      <div className="grid min-h-0 flex-1 auto-rows-max grid-cols-1 gap-3 overflow-auto p-3 xl:auto-rows-auto xl:grid-cols-[minmax(280px,1fr)_minmax(360px,1.4fr)_minmax(280px,1fr)] xl:overflow-hidden">
        {/* Voices */}
        <section className="flex min-h-[320px] flex-col gap-2 overflow-hidden rounded-xl border border-fg/10 bg-panel p-3 lg:min-h-0" aria-label="Voices">
          <span className={labelClass}>Voice</span>
          <p className="text-[11px] text-fg-subtle">{VOICE_ENGINE_NOTES[settings.engine]}</p>
          <label className="flex items-center gap-1 text-[11px] text-fg-muted">Sample
            <select className="app-select app-select--compact min-w-0 flex-1 text-[11px]" value={sampleMode} onChange={(event) => setSampleMode(event.target.value as SampleMode)} aria-label="What a voice sample reads" data-testid="sample-mode">
              {(Object.keys(SAMPLE_MODE_LABELS) as SampleMode[]).map((mode) => <option key={mode} value={mode}>{SAMPLE_MODE_LABELS[mode]}</option>)}
            </select>
          </label>
          {tray.length > 0 && (
            <div className="flex flex-col gap-1 rounded-lg border border-fg/10 bg-fg/5 p-2 text-xs" data-testid="compare-tray">
              <div className="flex items-center gap-2">
                <span className="font-semibold">Compare ({tray.length}/{MAX_COMPARE})</span>
                <button type="button" className="ml-auto text-[11px] underline" onClick={() => { stopAudio(); setTray([]); setHeard({}); }}>Clear</button>
              </div>
              <input className="app-input app-input--compact text-xs" placeholder={tray[0] ? sampleFor(tray[0]) : ''} value={hearLine} onChange={(event) => setHearLine(event.target.value)} aria-label="Line to hear the voices on" data-testid="compare-line" />
              <ul className="flex flex-col gap-1">
                {tray.map((voice) => (
                  <li key={voice} className={`flex items-center gap-1 rounded px-1 ${playingVoice === voice ? 'bg-accent/15' : ''}`} data-testid="compare-row">
                    <span className="min-w-0 flex-1 truncate">{voiceLabel(voice)}</span>
                    {heard[voice]?.item && <button type="button" className="app-button text-[11px]" title="Play this voice" onClick={() => void playUrl(voice, heard[voice]!.item!.url).catch((error) => notify(errorText(error), { tone: 'warning' }))} data-testid="compare-play"><PlayIcon className="h-3 w-3" /></button>}
                    {heard[voice]?.item && (
                      <select className="app-select app-select--compact text-[11px]" value="" onChange={(event) => useVoiceFor(voice, event.target.value)} aria-label={`Use ${voiceLabel(voice)} for`} data-testid="compare-use">
                        <option value="">Use for…</option>
                        <option value="main">The main voice</option>
                        {speakers.map((name) => <option key={name} value={name}>{name}</option>)}
                      </select>
                    )}
                    {heard[voice]?.error && <span className="truncate text-danger" title={heard[voice]!.error}>{heard[voice]!.error}</span>}
                    <button type="button" className="app-button text-[11px]" title="Remove from the tray" aria-label={`Remove ${voiceLabel(voice)} from the tray`} onClick={() => toggleTray(voice)}>✕</button>
                  </li>
                ))}
              </ul>
              <div className="flex items-center gap-2">
                <button type="button" className="app-button app-secondary text-[11px]" disabled={tray.length < 2 || hearBusy} onClick={() => void hearAll()} data-testid="compare-hear">{hearBusy ? 'Making the recordings…' : 'Hear all'}</button>
                {playingVoice && <button type="button" className="text-[11px] underline" onClick={stopAudio}>Stop</button>}
                <span className="text-fg-subtle">{tray.length < 2 ? 'Add one more voice.' : 'One line, each voice after the other.'}</span>
              </div>
            </div>
          )}

          {settings.engine === 'azure' && azureBox}
          {usesNeuralVoiceList(settings.engine) && (!edgeReady ? (
            <div className="rounded-lg bg-warn/10 p-2 text-xs text-warn">Open the desktop app to use the Microsoft neural voices.</div>
          ) : (
            <>
              <div className="relative">
                <SearchIcon className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-fg-subtle" />
                <input className="app-input app-input--compact w-full pl-7 text-xs" placeholder="Search name, language, style" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search voices" />
              </div>
              <div className="grid grid-cols-2 gap-1">
                <select className="app-select app-select--compact text-xs" value={language} onChange={(event) => setLanguage(event.target.value)} aria-label="Language">
                  <option value="all">All languages ({edgeVoices.length})</option>
                  {languages.map((entry) => <option key={entry.code} value={entry.code}>{entry.label} ({entry.count})</option>)}
                </select>
                <select className="app-select app-select--compact text-xs" value={gender} onChange={(event) => setGender(event.target.value)} aria-label="Gender">
                  <option value="all">Any voice</option><option value="Female">Female</option><option value="Male">Male</option>
                </select>
              </div>
              <label className="flex items-center gap-2 text-xs text-fg-muted"><input type="checkbox" checked={favoritesOnly} onChange={(event) => setFavoritesOnly(event.target.checked)} /> Favorites only ({favorites.length})</label>
              {edgeError && (
                <div className="rounded-lg bg-danger/10 p-2 text-xs text-danger">{edgeError} <button type="button" className="underline" onClick={() => { setEdgeError(null); fetchEdgeVoices(true).then(setEdgeVoices).catch((error) => setEdgeError(errorText(error))); }}>Try again</button></div>
              )}
              <ul className="min-h-0 flex-1 overflow-y-auto pr-1" aria-label="Edge voices">
                {!edgeVoices.length && !edgeError && <li className="p-2 text-xs text-fg-muted">Loading voices…</li>}
                {shownVoices.map((voice) => (
                  <li key={voice.name} className={`mb-1 flex items-center gap-2 rounded-lg border px-2 py-1.5 text-xs ${settings.voice === voice.name ? 'border-accent/40 bg-accent/10' : 'border-transparent hover:bg-fg/5'}`}>
                    <button type="button" className="min-w-0 flex-1 text-left" onClick={() => update({ voice: voice.name })} aria-pressed={settings.voice === voice.name}>
                      <div className="truncate font-medium">{edgeVoiceShortLabel(voice.name)} <span className="font-normal text-fg-subtle">· {voice.gender === 'Female' ? '♀' : voice.gender === 'Male' ? '♂' : '•'}</span></div>
                      <div className="truncate text-[10px] text-fg-subtle">{localeLabel(voice.locale)}{voice.styles.length ? ` · ${voice.styles.slice(0, 3).join(', ')}` : ''}</div>
                    </button>
                    {trayToggle(voice.name)}
                    <button type="button" className="app-button text-[11px]" title="Play a sample" disabled={Boolean(sampling)} onClick={() => void playSample(voice.name)}>{sampling === voice.name ? '…' : <PlayIcon className="h-3 w-3" />}</button>
                    <button type="button" className={`text-sm ${favorites.includes(voice.name) ? 'text-warn' : 'text-fg-subtle'}`} title="Favorite" aria-label={`Favorite ${voice.name}`} onClick={() => toggleFavorite(voice.name)}>★</button>
                  </li>
                ))}
                {edgeVoices.length > 0 && !shownVoices.length && <li className="p-2 text-xs text-fg-muted">No voice matches.</li>}
              </ul>
            </>
          ))}

          {settings.engine === 'windows' && (
            <ul className="min-h-0 flex-1 overflow-y-auto pr-1" aria-label="Windows voices">
              {!isDesktopEngineAvailable('windows') && <li className="p-2 text-xs text-warn">Windows voices need the desktop app.</li>}
              {windowsVoices.map((voice) => (
                <li key={voice.name} className={`mb-1 flex items-center gap-2 rounded-lg border px-2 py-1.5 text-xs ${settings.voice === voice.name ? 'border-accent/40 bg-accent/10' : 'border-transparent hover:bg-fg/5'}`}>
                  <button type="button" className="min-w-0 flex-1 text-left" onClick={() => update({ voice: voice.name })} aria-pressed={settings.voice === voice.name}>
                    <div className="truncate font-medium">{voice.name.replace(/^Microsoft\s+/, '')}</div>
                    <div className="truncate text-[10px] text-fg-subtle">{localeLabel(voice.locale)} · {voice.gender}</div>
                  </button>
                  {trayToggle(voice.name)}
                  <button type="button" className="app-button text-[11px]" title="Play a sample" disabled={Boolean(sampling)} onClick={() => void playSample(voice.name)}>{sampling === voice.name ? '…' : <PlayIcon className="h-3 w-3" />}</button>
                </li>
              ))}
              {isDesktopEngineAvailable('windows') && windowsVoices.length > 0 && (
                <li className="p-2 text-[11px] text-fg-subtle">More languages: Windows Settings → Time &amp; language → Speech → Add voices.</li>
              )}
            </ul>
          )}

          {settings.engine === 'local' && (
            <LocalVoicePanel status={localStatus} onStatus={setLocalStatus} voice={settings.voice} onPick={(voice) => update({ voice })} onSample={(voice) => void playSample(voice)} sampling={sampling}
              trayToggle={trayToggle} desktop={isDesktopEngineAvailable('local')} />
          )}

          {settings.engine === 'gemini' && (
            <div className="grid min-h-0 grid-cols-2 gap-1 overflow-y-auto">
              {GEMINI_ALL_VOICES.map((voice) => (
                <div key={voice} className={`flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs ${settings.voice === voice ? 'border-accent/40 bg-accent/10' : 'border-fg/10'}`}>
                  <button type="button" className="flex-1 text-left" onClick={() => update({ voice })} aria-pressed={settings.voice === voice}>{voice}</button>
                  {trayToggle(voice)}
                  <button type="button" className="app-button text-[11px]" title="Play a sample (uses credits)" disabled={Boolean(sampling)} onClick={() => void playSample(voice)}>{sampling === voice ? '…' : <PlayIcon className="h-3 w-3" />}</button>
                </div>
              ))}
            </div>
          )}

          {settings.engine === 'sarvam' && (
            <div className="grid min-h-0 grid-cols-2 gap-1 overflow-y-auto" data-testid="sarvam-voices">
              {SARVAM_VOICES.map((voice) => (
                <div key={voice} className={`flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs ${settings.voice === voice ? 'border-accent/40 bg-accent/10' : 'border-fg/10'}`}>
                  <button type="button" className="flex-1 text-left" onClick={() => update({ voice })} aria-pressed={settings.voice === voice}>{sarvamVoiceLabel(voice)}</button>
                  {trayToggle(voice)}
                  <button type="button" className="app-button text-[11px]" title="Play a sample (uses credits)" disabled={Boolean(sampling)} onClick={() => void playSample(voice)}>{sampling === voice ? '…' : <PlayIcon className="h-3 w-3" />}</button>
                </div>
              ))}
            </div>
          )}

          {settings.engine === 'elevenlabs' && (
            <div className="flex min-h-0 flex-col gap-1">
              <label className="flex flex-col gap-1 text-[11px] text-fg-muted">Model
                <select className="app-select app-select--compact text-xs" value={settings.model || ''} onChange={(event) => update({ model: event.target.value || undefined })} aria-label="ElevenLabs model" data-testid="eleven-model">
                  <option value="">{(() => { const standard = speechModelList.find((entry) => entry.id === DEFAULT_SPEECH_MODEL); return `Default (${standard ? modelLabel(standard) : DEFAULT_SPEECH_MODEL})`; })()}</option>
                  {speechModelList.filter((entry) => entry.id !== DEFAULT_SPEECH_MODEL).map((entry) => <option key={entry.id} value={entry.id}>{modelLabel(entry)}</option>)}
                </select>
              </label>
              <button type="button" className="app-button app-secondary text-xs" onClick={() => void loadElevenVoices()}>{elevenVoices.length ? 'Reload my voices' : 'Load my ElevenLabs voices'}</button>
              <input className="app-input app-input--compact text-xs" placeholder="Voice ID" value={settings.voice} onChange={(event) => update({ voice: event.target.value })} aria-label="ElevenLabs voice ID" />
              <ElevenVoiceSettingsBox voiceId={settings.voice} shared={settings.elevenSettings} own={settings.elevenVoiceSettings?.[settings.voice.trim()]} onShared={(next) => update({ elevenSettings: next })} onOwn={(next) => update({ elevenVoiceSettings: withVoiceTuning(settings.elevenVoiceSettings, settings.voice, next) })} unavailable={elevenSettingsUnavailable(settings.model)} />
              <ul className="min-h-0 overflow-y-auto">
                {elevenVoices.map((voice) => (
                  <li key={voice.voice_id} className={`mb-1 flex items-center gap-2 rounded-lg border px-2 py-1.5 text-xs ${settings.voice === voice.voice_id ? 'border-accent/40 bg-accent/10' : 'border-transparent hover:bg-fg/5'}`}>
                    <button type="button" className="min-w-0 flex-1 text-left" onClick={() => update({ voice: voice.voice_id })}>
                      <div className="truncate font-medium">{voice.name}</div>
                      <div className="truncate text-[10px] text-fg-subtle">{Object.values(voice.labels || {}).join(' · ')}</div>
                    </button>
                    {trayToggle(voice.voice_id)}
                    {voice.preview_url && <button type="button" className="app-button text-[11px]" title="Play the free preview" onClick={() => { sampleAudio.current?.pause(); sampleAudio.current = new Audio(voice.preview_url); void sampleAudio.current.play().catch(() => undefined); }}><PlayIcon className="h-3 w-3" /></button>}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {settings.engine === 'custom' && (
            <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pr-1" data-testid="voice-server-column">
              <VoiceServerBox settings={settings} onVoice={(voice) => update({ voice })} />
              <VoiceModelsPanel />
            </div>
          )}

          {settings.engine === 'minimax' && (
            <label className="flex flex-col gap-1 text-xs text-fg-muted">MiniMax voice ID (empty = default)
              <input className="app-input app-input--compact text-xs" placeholder="e.g. Wise_Woman" value={settings.voice} onChange={(event) => update({ voice: event.target.value })} aria-label="MiniMax voice ID" />
            </label>
          )}
          {engineIsPaid(settings.engine) && settings.engine !== 'azure' && settings.engine !== 'custom' && <button type="button" className="self-start text-[11px] text-fg-muted underline" onClick={onOpenSettings}>API keys in Settings</button>}
        </section>

        {/* Text */}
        <section className="flex min-h-[320px] flex-col gap-2 overflow-y-auto rounded-xl border border-fg/10 bg-panel p-3 lg:min-h-0" aria-label="Text">
          <div className="flex items-center justify-between">
            <span className={labelClass}>Text</span>
            <span className="text-[11px] text-fg-subtle">{text.length} characters · {words} words · ~{Math.round(estimateNarrationSeconds(script.shown) + script.pauseSeconds)} s</span>
          </div>
          <textarea ref={textBox} className="app-input min-h-[200px] flex-1 resize-none text-sm leading-relaxed" placeholder="Type or paste what the voice should say. Blank lines split it into separate clips. Write [pause 1s] for silence." value={text} onChange={(event) => setText(event.target.value)} aria-label="Text to speak" />
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-xs text-fg-muted">Make
              <select className="app-select app-select--compact" value={split} disabled={speakerMode} title={speakerMode ? 'With several speakers every line is its own clip.' : undefined} onChange={(event) => setSplit(event.target.value as ClipSplit)} aria-label="Clip split">
                <option value="single">One clip</option><option value="paragraphs">One clip per paragraph</option><option value="lines">One clip per line</option>
              </select>
            </label>
            <button type="button" className="app-button app-secondary text-xs" onClick={() => scriptFileRef.current?.click()} title="Load a .txt or .md script (Name: line), a .fountain screenplay, or a Word, PDF or EPUB file (a book asks which chapters; a scanned PDF is read with OCR on this computer)" data-testid="voice-import-script">Import script file</button>
            <input ref={scriptFileRef} type="file" accept={SCRIPT_IMPORT_ACCEPT} hidden data-testid="voice-import-script-input" onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file && isBookFileName(file.name)) {
                void readScriptFileOffering(file).then((book) => {
                  if (book.chapters.length > 1 && book.words > ASK_ABOVE_WORDS) { setPendingImport(book); return; }
                  const { text: loaded, cut } = limitScriptText(chaptersToText(book.chapters));
                  setText(loaded);
                  notify(`${describeImport(book)}${cut ? ` The last ${cut.toLocaleString('en-US')} characters were left out because the text is too long.` : ''}`, { tone: 'success' });
                }).catch((error) => notify(errorText(error), { tone: 'warning' }));
                return;
              }
              if (file) void file.text().then((content) => setText(scriptFileToText(file.name, content))).catch(() => notify('Could not read that file.', { tone: 'error' }));
            }} />
            {narratedShots.length > 0 && <button type="button" className="app-button app-secondary text-xs" onClick={() => setText(narratedShots.map((shot) => String(shot.voiceoverText).trim()).join('\n\n'))}>Load storyboard narration ({narratedShots.length})</button>}
          </div>
          {speakers.length > 0 && (
            <div className="flex flex-col gap-2 rounded-lg border border-fg/10 p-2" data-testid="voice-speakers">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs"><strong>Speakers ({speakers.length})</strong></span>
                <div className="ml-auto flex flex-wrap items-center gap-3">
                  {anyCharacterSpeaker && (
                    <label className="flex items-center gap-2 text-[11px] text-fg-muted" title="A speaker who is a character with a locked voice is spoken in that voice.">
                      <input type="checkbox" checked={useCharacterVoices} onChange={(event) => setUseCharacterVoices(event.target.checked)} aria-label="Use character voices" /> Use character voices
                    </label>
                  )}
                  <label className="flex items-center gap-2 text-[11px] text-fg-muted">
                    <input type="checkbox" checked={readNames} onChange={(event) => setReadNames(event.target.checked)} /> Read speaker names as text
                  </label>
                </div>
              </div>
              {readNames ? (
                <p className="text-[11px] text-fg-subtle">The names and colons are read as written, with the main voice.</p>
              ) : (
                <>
                  <ul className="flex flex-col gap-1" aria-label="Speaker voices">
                    {speakers.map((speaker) => {
                      const voice = speakerVoices[speaker] || settings.voice;
                      const group = speakerGroups.find((entry) => entry.speaker === speaker);
                      const characterMatch = useCharacterVoices ? speakerCharacters[speaker] : null;
                      const sameLanguage = speakerOptions.filter((option) => !mainLanguage || !option.locale || option.locale.toLowerCase().startsWith(`${mainLanguage}-`));
                      const otherLanguages = speakerOptions.filter((option) => !sameLanguage.includes(option));
                      return (
                        <li key={speaker} className="flex items-center gap-2 text-xs">
                          <span className="w-28 min-w-0 truncate font-medium" title={speaker}>{speaker}</span>
                          <span className="w-14 shrink-0 text-[10px] text-fg-subtle">{group?.lines || 0} line{group?.lines === 1 ? '' : 's'}</span>
                          {characterMatch ? (
                            <span className="min-w-0 flex-1 truncate rounded-md bg-success/10 px-2 py-1 text-[11px] text-success" title={`${characterMatch.character.name}'s locked voice`} data-testid="speaker-character-voice">Character voice · {describeProfile(characterMatch.profile)}</span>
                          ) : speakerOptions.length ? (
                            <select className="app-select app-select--compact min-w-0 flex-1 text-xs" value={voice} onChange={(event) => setSpeakerVoice(speaker, event.target.value)} aria-label={`Voice for ${speaker}`}>
                              {!speakerOptions.some((option) => option.id === voice) && <option value={voice}>{voice || 'provider default'}</option>}
                              {sameLanguage.map((option) => <option key={option.id} value={option.id}>{option.label || option.id}</option>)}
                              {otherLanguages.length > 0 && (
                                <optgroup label="Other languages">
                                  {otherLanguages.map((option) => <option key={option.id} value={option.id}>{option.label || option.id}</option>)}
                                </optgroup>
                              )}
                            </select>
                          ) : (
                            <input className="app-input app-input--compact min-w-0 flex-1 text-xs" placeholder="Voice ID (empty = main voice)" value={speakerChoices[speakerGroup]?.[speaker] || ''} onChange={(event) => setSpeakerVoice(speaker, event.target.value.trim())} aria-label={`Voice for ${speaker}`} />
                          )}
                          {settings.engine !== 'minimax' && settings.engine !== 'elevenlabs' && (
                            <button type="button" className="app-button text-[11px]" title="Play a sample" disabled={Boolean(sampling) || !voice} onClick={() => void playSample(voice)}>{sampling === voice ? '…' : <PlayIcon className="h-3 w-3" />}</button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                  {speakers.length > 1 && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-fg-muted" data-testid="voice-dialogue-options" title="How All to Timeline places this script">
                      <span className="font-medium text-fg">On the Timeline:</span>
                      <label className="flex items-center gap-1"><input type="checkbox" checked={dialogueOptions.tracks} onChange={(event) => setDialogueOptions((previous) => ({ ...previous, tracks: event.target.checked }))} aria-label="A track per speaker" /> a track per speaker</label>
                      <label className="flex items-center gap-1"><input type="checkbox" checked={dialogueOptions.gaps} onChange={(event) => setDialogueOptions((previous) => ({ ...previous, gaps: event.target.checked }))} aria-label="Natural gaps between turns" /> natural gaps between turns</label>
                      <label className="flex items-center gap-1" title="Cuts the quiet at the start and end of each line (the audio is not changed), so the gaps are measured from speech."><input type="checkbox" checked={trimQuiet} onChange={(event) => setTrimQuiet(event.target.checked)} aria-label="Cut the quiet round each line" data-testid="voice-trim-dialogue" /> cut the quiet round each line</label>
                      <label className="flex items-center gap-1" title="Turns the louder speakers down to the quietest. Nothing is made louder."><input type="checkbox" checked={dialogueOptions.level} onChange={(event) => setDialogueOptions((previous) => ({ ...previous, level: event.target.checked }))} aria-label="Level the speakers" /> level the speakers</label>
                    </div>
                  )}
                  <p className="text-[11px] text-fg-subtle">
                    One clip per line, each in its speaker&apos;s voice; the names are not read aloud. A line without a name continues the previous speaker{speakerGroups.some((entry) => entry.speaker === null) ? '; lines before the first name use the main voice' : ''}.
                  </p>
                </>
              )}
            </div>
          )}
          {conversation.length > 1 && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-fg/10 p-2 text-[11px] text-fg-muted" data-testid="voice-conversation">
              <button type="button" className="app-button app-secondary text-[11px]" disabled={Boolean(busy) || Boolean(conversationProblem)} onClick={() => void speakConversation()}>Speak as one conversation</button>
              <span className="min-w-0 flex-1">{conversationProblem || 'All speakers in one recording (Eleven v3), so they react to each other. You cannot move single lines afterwards.'}</span>
            </div>
          )}
          <VoiceSelfTestBox page={{ engine: settings.engine, voice: settings.voice }} />
          <SpeakerToolsBox status={speakerStatus} onStatus={setSpeakerStatus} desktop={isSpeakerBridgeAvailable()} />
          <LocalWhisperBox status={whisperStatus} onStatus={setWhisperStatus} desktop={isLocalWhisperBridgeAvailable()} />
          <div className="rounded-lg border border-fg/10 p-2" data-testid="voice-pronunciations">
            <button type="button" className="flex min-h-[22px] w-full items-center justify-between text-left text-xs" onClick={() => setShowPronunciations((value) => !value)} aria-expanded={showPronunciations}>
              <span><strong>Pronunciation:</strong> {pronunciations.filter((entry) => entry.write.trim()).length ? `${pronunciations.filter((entry) => entry.write.trim()).length} words` : 'none'}{pronunciations.some((entry) => entry.language || entry.voice) ? ' (some for one voice or language)' : ''}{keyTermsOn ? ', key terms on' : ''}</span>
              <span className="text-fg-subtle">{showPronunciations ? 'Hide' : 'Change'}</span>
            </button>
            {showPronunciations && (
              <div className="mt-2 flex flex-col gap-2">
                {pronunciations.length > 0 && (
                  <table className="w-full text-xs" aria-label="Pronunciation list">
                    <thead>
                      <tr className="text-left text-[10px] text-fg-subtle">
                        <th className="pb-1 font-normal">Write</th><th className="pb-1 font-normal">Say as</th><th className="pb-1 font-normal">Used for</th><th className="pb-1 font-normal">Match case</th><th className="pb-1" />
                      </tr>
                    </thead>
                    <tbody>
                      {pronunciations.map((entry, index) => (
                        <tr key={index} className={entryApplies(entry, voiceContext) ? '' : 'opacity-60'} title={entryApplies(entry, voiceContext) ? undefined : 'Not used with the voice chosen now'} data-applies={entryApplies(entry, voiceContext) ? 'yes' : 'no'}>
                          <td className="pr-1 pb-1"><input className="app-input app-input--compact w-full text-xs" placeholder="Ekadashi" value={entry.write} onChange={(event) => updatePronunciation(index, { write: event.target.value })} aria-label={`Write ${index + 1}`} /></td>
                          <td className="pr-1 pb-1"><input className="app-input app-input--compact w-full text-xs" placeholder="Eka-dashi" value={entry.say} onChange={(event) => updatePronunciation(index, { say: event.target.value })} aria-label={`Say as ${index + 1}`} /></td>
                          <td className="pr-1 pb-1">
                            <select className="app-select app-select--compact w-full max-w-[10rem] text-[11px]" value={pronunciationScope(entry)} aria-label={`Used for ${index + 1}`} data-testid="pronunciation-scope"
                              onChange={(event) => setPronunciations((previous) => previous.map((row, position) => (position === index ? withScope(row, event.target.value as PronunciationScope, voiceContext) : row)))}>
                              {scopeChoices(entry, voiceContext, voiceLabel).map((choice) => <option key={choice.scope} value={choice.scope} disabled={choice.disabled && choice.scope !== pronunciationScope(entry)}>{choice.label}</option>)}
                            </select>
                          </td>
                          <td className="pb-1 text-center"><input type="checkbox" checked={Boolean(entry.matchCase)} onChange={(event) => updatePronunciation(index, { matchCase: event.target.checked })} aria-label={`Match case ${index + 1}`} /></td>
                          <td className="pb-1 text-right"><button type="button" className="app-button text-[11px]" title="Remove" onClick={() => setPronunciations((previous) => previous.filter((_, position) => position !== index))}><TrashIcon className="h-3 w-3" /></button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                <div className="flex flex-wrap gap-1">
                  <button type="button" className="app-button app-secondary text-[11px]" onClick={() => setPronunciations((previous) => [...previous, { write: '', say: '' }])}>Add word</button>
                  <button type="button" className="app-button app-secondary text-[11px]" onClick={() => importInput.current?.click()}>Import</button>
                  <button type="button" className="app-button app-secondary text-[11px]" disabled={!pronunciations.some((entry) => entry.write.trim())} onClick={exportPronunciations}>Export</button>
                  <input ref={importInput} type="file" accept="application/json,.json" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void importPronunciations(file); }} />
                </div>
                <p className="text-[11px] text-fg-subtle">Changes only what the voice reads, with every engine; the text here and in the clip list stays as written. Whole words only, the longest match first. A row can be for every voice, for the voices of one language, for one voice, or for one voice in one language; for the same word the narrowest row wins. A language comes from the voice's name, or from the letters of the text for a voice that has none.</p>
                <label className="flex items-start gap-2 text-[11px]" data-testid="voice-key-terms">
                  <input type="checkbox" className="mt-0.5" checked={keyTermsOn} onChange={(event) => { setKeyTermsOn(event.target.checked); setKeyTermsEnabled(event.target.checked); }} aria-label="Give these words to transcription" />
                  <span>
                    <strong>Give these words to transcription</strong> so Word times, Check speech and Dub spell them as written here.{' '}
                    {keyTerms.terms.length ? `${keyTerms.terms.length} key term${keyTerms.terms.length === 1 ? '' : 's'}: the names of the characters and the written words above.` : 'Nothing to send yet: add a word above, or a character.'}
                    {keyTerms.cut ? ` ${keyTerms.cut} more left out (${KEY_TERM_LIMIT} at most).` : ''}
                    {keyTerms.skipped.length ? ` ${keyTerms.skipped.length} cannot be used (more than 5 words, over 50 characters, or a character ElevenLabs does not take): ${keyTerms.skipped.slice(0, 3).join(', ')}${keyTerms.skipped.length > 3 ? '…' : ''}.` : ''}
                    {' '}<span className="text-fg-subtle">Off by default: ElevenLabs Scribe charges 20% more for a transcription that has key terms. Gemini gets them in its instruction.</span>
                  </span>
                </label>
              </div>
            )}
          </div>
          <VoiceDirectBox text={text} setText={setText} selection={() => ({ start: textBox.current?.selectionStart ?? text.length, end: textBox.current?.selectionEnd ?? text.length })} />
          <div className="rounded-lg border border-fg/10 p-2" data-testid="voice-script-tools">
            <button type="button" className="flex min-h-[22px] w-full items-center justify-between text-left text-xs" onClick={() => setShowScriptTools((value) => !value)} aria-expanded={showScriptTools}>
              <span><strong>Script tools:</strong> {scriptSummary || 'none used'}</span>
              <span className="text-fg-subtle">{showScriptTools ? 'Hide' : 'Show'}</span>
            </button>
            {scriptWarnings.length > 0 && (
              <ul className="mt-1 flex flex-col gap-0.5 text-[11px] text-warn" role="status" aria-label="Script warnings" data-testid="voice-script-warnings">
                {scriptWarnings.slice(0, 4).map((note, index) => <li key={index}>{note.line ? `Line ${note.line}: ` : ''}{note.message}</li>)}
                {scriptWarnings.length > 4 && <li>…and {scriptWarnings.length - 4} more.</li>}
              </ul>
            )}
            {showScriptTools && (
              <div className="mt-2 flex flex-col gap-2">
                <div className="flex flex-wrap gap-1">
                  <button type="button" className="app-button app-secondary text-[11px]" onClick={() => insertAtCursor('[pause 1s]')}>Pause 1 s</button>
                  <button type="button" className="app-button app-secondary text-[11px]" onClick={() => insertAtCursor('[beat]')}>Beat</button>
                  <button type="button" className="app-button app-secondary text-[11px]" onClick={() => insertAtCursor('[long pause]')}>Long pause</button>
                  <button type="button" className="app-button app-secondary text-[11px]" onClick={() => insertAtCursor('[interrupt] ')} title="At the start of a line: it begins before the line before it has finished (another speaker), when the clips are placed as a dialogue.">Interrupt</button>
                  <button type="button" className="app-button app-secondary text-[11px]" onClick={insertPair} title="Captions show the first word, the voice says the second. Select words first to keep them as the shown part.">Shown | spoken</button>
                </div>
                <ul className="flex flex-col gap-0.5 text-[11px] text-fg-subtle">
                  <li><code>[pause 500ms]</code> <code>[pause 1.5s]</code> <code>[pause 2]</code> silence of that length (<code>[pause]</code> 0.6 s, at most 10 s; a bare number is seconds, over 10 it is read as milliseconds).</li>
                  <li><code>[short pause]</code> 0.3 s · <code>[beat]</code> 0.4 s · <code>[long pause]</code> 1.2 s.</li>
                  <li><code>// a note</code> a line that starts with // is a comment for you: it is not spoken, not shown in captions, not a clip and not translated.</li>
                  <li><code>[interrupt]</code> at the start of a line: with several speakers, All to Timeline starts it 0.3 s before the line before it ends.</li>
                  <li><code>{'[[NPX|N P X]]'}</code> captions show NPX, the voice says N P X. <code>{'[[(laughs)|]]'}</code> is shown but not spoken.</li>
                  <li>Other text in [ ] that looks like a tag is not spoken, and a warning says so. A line that is only a pause becomes a silent clip.</li>
                </ul>
                <label className="flex items-center gap-2 text-xs text-fg-muted">Longest piece
                  <select className="app-select app-select--compact text-xs" value={maxPiece} onChange={(event) => setMaxPiece(Number(event.target.value))} aria-label="Longest piece">
                    {MAX_PIECE_CHOICES.map((choice) => <option key={choice} value={choice}>{choice === 0 ? 'Automatic' : `${choice} characters`}</option>)}
                  </select>
                </label>
                <p className="text-[11px] text-fg-subtle">A line longer than this is cut at sentence ends (including the Hindi danda । ॥), spoken piece by piece and joined into one clip with short gaps. Automatic: a custom server 800 characters (or its own limit), Edge, Azure and Windows 15,000, the others never cut.</p>
                <VoiceLineMemoryRow
                  store={lineStore} answers={answerStore} remember={rememberLines}
                  onRemember={(on) => { setRememberLines(on); saveRememberLines(on); lineStore?.setEnabled(on); answerStore?.setEnabled(on); if (!on) notify('Spoken lines, transcripts and translations are no longer kept, and the ones kept were forgotten.', { tone: 'info' }); }}
                  onForget={() => { forgetSpokenLines(); void answerStore?.forget(); notify('The lines spoken earlier, and the transcripts and translations kept, are forgotten: the voice and the services are asked for everything again.', { tone: 'info' }); }}
                />
              </div>
            )}
          </div>
          {languageNote && <p className="rounded-lg bg-warn/10 p-2 text-[11px] text-warn" role="status" data-testid="voice-language-note">{languageNote}</p>}
          <VoiceDubBox
            mediaItems={studioContext ? studioContext.getState().mediaItems : []} timelineClips={studioContext ? studioContext.getState().timelineClips : []}
            names={characters.map((entry) => entry.name)} dub={dub} busy={Boolean(busy)} placeSummary={dubSummary} onPlace={placeDub} fit={dubFit} onFit={setDubFit} trim={trimQuiet} onTrim={setTrimQuiet}
            original={dubOriginal} onOriginal={chooseOriginalSound} onSubtitles={saveDubSubtitles} onKeepVoices={(plans) => void keepSpeakerVoices(plans)}
            onUse={(next, script) => { setDub(next); setDubSummary(null); dubPlaced.current = null; setText(script); setSplit('lines'); notify(`${next.slots.length} line${next.slots.length === 1 ? '' : 's'} are in the text box. Translate them, or speak them as they are.`, { tone: 'success' }); }}
          />
          <VoiceTranslateBox
            text={text} setText={setText} names={translateNames} secondsFor={spokenSeconds} fitFor={dubFitFor} engine={settings.engine} voice={settings.voice} sourceCode={dub?.language}
            voices={edgeVoices.map((entry) => ({ name: entry.name, locale: entry.locale, gender: entry.gender }))} onUseVoice={(name) => update({ voice: name })}
          />
          {usesNeuralVoiceList(settings.engine) && (
            <div className="grid grid-cols-3 gap-3 rounded-lg border border-fg/10 p-2">
              <Slider label="Speed" value={settings.rate} min={-50} max={100} unit="%" onChange={(rate) => update({ rate })} />
              <Slider label="Pitch" value={settings.pitch} min={-50} max={50} unit="Hz" onChange={(pitch) => update({ pitch })} />
              <Slider label="Volume" value={settings.volume} min={-50} max={50} unit="%" onChange={(volume) => update({ volume })} />
            </div>
          )}
          {(settings.engine === 'minimax' || settings.engine === 'custom' || settings.engine === 'sarvam') && <Slider label="Speed" value={settings.rate} min={-50} max={100} unit="%" onChange={(rate) => update({ rate })} />}
          {settings.engine === 'windows' && (
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-fg/10 p-2">
              <Slider label="Speed" value={settings.rate} min={-50} max={100} unit="%" onChange={(rate) => update({ rate })} />
              <Slider label="Volume" value={settings.volume} min={-50} max={0} unit="%" onChange={(volume) => update({ volume })} />
            </div>
          )}
          <div className="text-[11px] text-fg-subtle">
            Voice: <strong className="text-fg">{usesNeuralVoiceList(settings.engine) ? `${edgeVoiceShortLabel(settings.voice)}${selectedEdge ? ` · ${localeLabel(selectedEdge.locale)}` : ''}` : settings.voice || 'provider default'}</strong>
          </div>
          {settings.engine === 'edge' && (
            <div className="rounded-lg border border-fg/10 p-2" data-testid="voice-backup">
              <button type="button" className="flex min-h-[22px] w-full items-center justify-between text-left text-xs" onClick={() => setShowBackup((value) => !value)} aria-expanded={showBackup}>
                <span><strong>If the free Edge voices fail:</strong> {FAILURE_POLICY_LABELS[backup.policy]}{backup.policy !== 'stop' ? ` · backup ${ENGINE_SHORT[backup.engine]}` : ''}</span>
                <span className="text-fg-subtle">{showBackup ? 'Hide' : 'Change'}</span>
              </button>
              {showBackup && (
                <div className="mt-2 flex flex-col gap-2">
                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex flex-col gap-1 text-xs text-fg-muted">When they fail
                      <select className="app-select app-select--compact" value={backup.policy} onChange={(event) => updateBackup({ policy: event.target.value as FailurePolicy })} aria-label="When the free voices fail">
                        {(Object.keys(FAILURE_POLICY_LABELS) as FailurePolicy[]).map((policy) => <option key={policy} value={policy}>{FAILURE_POLICY_LABELS[policy]}</option>)}
                      </select>
                    </label>
                    <label className="flex flex-col gap-1 text-xs text-fg-muted">Backup engine
                      <select className="app-select app-select--compact" value={backup.engine} disabled={backup.policy === 'stop'} onChange={(event) => updateBackup({ engine: event.target.value as BackupEngine })} aria-label="Backup engine">
                        {BACKUP_ENGINES.map((engine) => <option key={engine} value={engine}>{BACKUP_ENGINE_LABELS[engine]}</option>)}
                      </select>
                    </label>
                  </div>
                  {backup.policy !== 'stop' && backup.engine === 'azure' && azureBox}
                  {backup.policy !== 'stop' && !backupKeepsVoice(backup.engine) && (
                    <label className="flex flex-col gap-1 text-xs text-fg-muted">Backup voice for {backupLanguage === '*' ? 'any language' : localeLabel(backupLanguage)}
                      {backup.engine === 'gemini' ? (
                        <select className="app-select app-select--compact" value={backupVoice || 'Kore'} onChange={(event) => setBackupVoice(event.target.value)} aria-label="Backup voice">
                          {GEMINI_ALL_VOICES.map((voice) => <option key={voice} value={voice}>{voice}</option>)}
                        </select>
                      ) : backup.engine === 'windows' ? (
                        <select className="app-select app-select--compact" value={backupVoice} onChange={(event) => setBackupVoice(event.target.value)} aria-label="Backup voice">
                          <option value="">Automatic (matching language)</option>
                          {windowsVoices.map((voice) => <option key={voice.name} value={voice.name}>{voice.name.replace(/^Microsoft\s+/, '')} · {voice.locale}</option>)}
                        </select>
                      ) : backup.engine === 'local' ? (
                        <select className="app-select app-select--compact" value={backupVoice} onChange={(event) => setBackupVoice(event.target.value)} aria-label="Backup voice" data-testid="backup-local-voice">
                          <option value="">Automatic (English or Hindi, matching the batch)</option>
                          {(localStatus?.voices || []).map((voice) => <option key={voice.id} value={voice.id}>{voice.label}</option>)}
                        </select>
                      ) : (
                        <input className="app-input app-input--compact text-xs" placeholder={backup.engine === 'elevenlabs' ? 'ElevenLabs voice ID' : 'MiniMax voice ID (empty = default)'} value={backupVoice} onChange={(event) => setBackupVoice(event.target.value)} aria-label="Backup voice" />
                      )}
                    </label>
                  )}
                  <p className="text-[11px] text-fg-subtle">
                    {backup.policy === 'stop'
                      ? 'Nothing else runs; the clips that failed stay marked.'
                      : backupKeepsVoice(backup.engine)
                        ? 'Azure has the same voices, so only the clips that failed are made again and they match the rest.'
                        : 'This backup sounds different, so the whole batch is made again with it; one narration never mixes two voices.'}
                    {backup.policy === 'ask' ? ' You are asked first.' : ''}
                  </p>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Clips */}
        <section className="flex min-h-[320px] flex-col gap-2 overflow-hidden rounded-xl border border-fg/10 bg-panel p-3 lg:min-h-0" aria-label="Clips">
          <div className="flex flex-wrap items-center gap-2">
            <span className={labelClass}>Clips ({finished.length})</span>
            <select className="app-select app-select--compact ml-auto text-[11px]" value={captionShape} onChange={(event) => setCaptionShape(event.target.value as CaptionShape)} aria-label="Picture shape for ASS captions" title="The picture an ASS caption file is made for: its size sets the size and place of the text" data-testid="caption-shape">
              {(Object.keys(CAPTION_SHAPES) as CaptionShape[]).map((shape) => <option key={shape} value={shape}>{CAPTION_SHAPES[shape].label}</option>)}
            </select>
            <select className="app-select app-select--compact text-[11px]" value="" disabled={!finished.length} onChange={(event) => { if (event.target.value) saveAllCaptions(event.target.value as CaptionFormat); }} aria-label="Save captions for all clips" title="Subtitles or word timings for every clip, one after another">
              <option value="">All captions…</option>
              {CAPTION_FORMATS.map((format) => <option key={format.id} value={format.id}>{format.label}</option>)}
            </select>
            <button type="button" className="app-button app-secondary text-[11px]" disabled={!conversionPlan.items.length || Boolean(busy)} onClick={() => { const byId = new Map(clips.map((clip) => [clip.id, clip])); void changeVoices(inReadingOrder(conversionPlan.items.map((item) => byId.get(item.clipId)!)).map((clip) => ({ clip, target: conversionPlan.items.find((item) => item.clipId === clip.id)!.target })), false); }} title={conversionPlan.items.length ? `Change the voice of ${conversionPlan.items.length} clip${conversionPlan.items.length === 1 ? '' : 's'} into their character's locked ElevenLabs voice (ElevenLabs voice changer, uses credits)` : 'Needs a clip whose speaker is a character with a locked ElevenLabs voice (Character voices), spoken in another voice: turn off "Use character voices" before Speak to hear a free Edge voice (or another engine) instead of the locked one'} data-testid="convert-characters">Change to character voices{conversionPlan.items.length ? ` (${conversionPlan.items.length})` : ''}</button>
            <button type="button" className="app-button app-secondary text-[11px]" disabled={!finished.length || Boolean(busy)} onClick={() => void checkSpeech(inReadingOrder(finished))} title="Hear every clip again (one transcription each) and flag the ones that are not said as written" data-testid="check-all">Check all</button>
            <button type="button" className="app-button app-secondary text-[11px]" disabled={!finished.length} onClick={() => void addAllToTimeline()} title="One after another. A script with several speakers is placed as a dialogue: a track per speaker with natural gaps (see the Speakers box)." data-testid="all-to-timeline">All to Timeline</button>
            <button type="button" className="app-button app-secondary text-[11px]" disabled={finished.length < (finished.some((clip) => clip.speaker && referenceVoicesForGroups([clip.speaker], characters)[clip.speaker]) ? 1 : 2) || Boolean(busy) || Boolean(timingBusy)} onClick={() => void checkVoices(inReadingOrder(finished))} title="Does each line still sound like the same voice as the others of its speaker? Runs on this computer: free, nothing is sent out. Needs the speaker tools." data-testid="check-voices">Check voices</button>
            <button type="button" className="app-button app-secondary text-[11px]" disabled={!clips.length || Boolean(busy)} onClick={() => { setClips([]); setDrift({}); setDriftNote(null); }}>Clear</button>
          </div>
          <details className="max-h-[55%] shrink-0 overflow-y-auto rounded-lg border border-fg/10 bg-card p-2 text-xs" data-testid="caption-look">
            <summary className="cursor-pointer text-fg">Caption look for ASS files: {CAPTION_STYLES.find((style) => style.id === captionStyleId)?.name ?? 'Original'}</summary>
            <div className="mt-2">
              <CaptionStylePicker value={captionStyleId} onChange={setCaptionStyleId} overrides={captionOverrides} onOverridesChange={setCaptionOverrides} />
            </div>
          </details>
          {driftNote && (
            <p className="text-[11px] text-fg-subtle" role="status" data-testid="drift-summary">
              {driftNote} A score is a measurement, not a judgement: listen to the ones marked.{' '}
              <button type="button" className="underline" onClick={() => { setDrift({}); setDriftNote(null); }}>Hide</button>
            </p>
          )}
          <ul className="min-h-0 flex-1 overflow-y-auto pr-1">
            {!clips.length && <li className="p-2 text-xs text-fg-muted">Clips you make appear here. Play them, then add them to Media or the Timeline.</li>}
            {clips.map((clip) => (
              <li key={clip.id} className="mb-2 rounded-lg border border-fg/10 bg-card p-2 text-xs" data-testid="voice-clip">
                <div className="mb-1 line-clamp-2 text-fg-muted" title={clip.text}>{clip.speaker && <strong className="mr-1 text-fg" data-testid="clip-speaker">{clip.speaker}:</strong>}{clip.silent ? <em data-testid="clip-pause">Pause{clip.item?.duration ? ` · ${clip.item.duration.toFixed(1)} s` : ''}</em> : clip.text}</div>
                {!clip.silent && clip.raw && deliveryNote(clip) && <div className="mb-1 text-[10px] text-fg-subtle" data-testid="clip-delivery">{deliveryNote(clip)}</div>}
                {!clip.silent && clip.raw && cueNote(clip) && <div className="mb-1 text-[10px] text-fg-subtle" data-testid="clip-cues">{cueNote(clip)}</div>}
                {!clip.silent && tuningNote(clip) && <div className="mb-1 text-[10px] text-fg-subtle" data-testid="clip-tuning">{tuningNote(clip)}</div>}
                {clip.status === 'making' && <div className="text-accent">Speaking…</div>}
                {clip.status === 'waiting' && <div className="text-fg-subtle">Waiting…</div>}
                {clip.status === 'error' && <div className="text-danger">{clip.error}</div>}
                {clip.item && (
                  <>
                    <audio controls src={clip.item.url} className="h-8 w-full" preload="metadata" />
                    <div className="mt-1 flex flex-wrap gap-1">
                      <span className="mr-auto self-center text-[10px] text-fg-subtle">{clip.engine && <span className={`mr-1 rounded px-1 ${clip.engine === settings.engine ? 'bg-fg/5' : 'bg-warn/15 text-warn'}`} data-testid="clip-engine">{ENGINE_SHORT[clip.engine] || clip.engine}</span>}{clip.item.duration ? `${clip.item.duration.toFixed(1)} s` : ''}{clip.addedToMedia ? ' · in Media' : ''}{clip.item.id in drift && (() => {
                    const row = drift[clip.item.id];
                    const tone = row.verdict === 'same' || row.verdict === 'reference' ? 'bg-success/15 text-success' : row.verdict === 'check' ? 'bg-warn/15 text-warn' : row.verdict === 'different' ? 'bg-danger/15 text-danger' : 'bg-fg/5 text-fg-subtle';
                    return <span className={`ml-1 rounded px-1 ${tone}`} data-testid="clip-drift" title={row.note || 'How much this clip sounds like the reference clip of its speaker (0 to 1; 0.9 or more is the same voice, under 0.8 a different one).'}>{VERDICT_LABELS[row.verdict]}{row.similarity !== null ? ` ${row.similarity.toFixed(2)}` : ''}</span>;
                  })()}{clip.item.wordTimings?.length ? <span className="ml-1 rounded bg-success/15 px-1 text-success" data-testid="clip-timing" title={describeTimingSource(clip.item.wordTimingSource || 'edge')}>word times</span> : null}</span>
                      {!clip.item.wordTimings?.length && !clip.silent && (
                        <button type="button" className="app-button text-[11px]" disabled={Boolean(timingBusy)} onClick={() => void getWordTimings(clip)} title={`Transcribe this clip once with ${transcriptionProviderLabel()} to time every word. Without it, captions are estimated from the text.`} data-testid="clip-get-timings">{timingBusy === clip.id ? 'Timing…' : 'Word times'}</button>
                      )}
                      {!clip.silent && (
                        <select className="app-select app-select--compact text-[11px]" value="" onChange={(event) => { if (event.target.value) saveCaptions(clip, event.target.value as CaptionFormat); }} aria-label="Save captions for this clip" data-testid="clip-captions">
                          <option value="">Captions…</option>
                          {CAPTION_FORMATS.map((format) => <option key={format.id} value={format.id}>{format.label}</option>)}
                        </select>
                      )}
                      {clip.takes && clip.takes.length > 1 && (
                        <span className="inline-flex items-center gap-1 text-[10px] text-fg-subtle" data-testid="clip-takes">
                          <button type="button" className="app-button text-[11px]" disabled={(clip.take ?? 0) <= 0} onClick={() => chooseTake(clip, (clip.take ?? 0) - 1)} aria-label="Previous take">‹</button>
                          Take {(clip.take ?? 0) + 1} of {clip.takes.length}
                          <button type="button" className="app-button text-[11px]" disabled={(clip.take ?? 0) >= clip.takes.length - 1} onClick={() => chooseTake(clip, (clip.take ?? 0) + 1)} aria-label="Next take">›</button>
                        </span>
                      )}
                      {clip.item && !clip.silent && (
                        <button type="button" className="app-button text-[11px]" disabled={Boolean(busy) || Boolean(takeBusy)} onClick={() => void cleanClip(clip)} title="Take low rumble and mains hum out of this clip and bring it to a steady level (-16 LUFS). For a recording; the clip you have stays as an earlier take. Free, nothing is sent anywhere." data-testid="clip-clean">Clean voice</button>
                      )}
                      {!clip.silent && clip.raw && takesVary(clip.voice?.engine || clip.engine || '') && (
                        <button type="button" className="app-button text-[11px]" disabled={Boolean(busy) || Boolean(takeBusy)} onClick={() => void newTake(clip)} title="Speak this line again; the voice may sound a little different. Earlier takes are kept." data-testid="clip-new-take">{takeBusy === clip.id ? 'Speaking…' : 'New take'}</button>
                      )}
                      <button type="button" className="app-button text-[11px]" disabled={clip.addedToMedia} onClick={() => addToMedia(clip)}>Add to Media</button>
                      {!clip.silent && clip.raw && (
                        <button type="button" className="app-button text-[11px]" disabled={Boolean(busy) || Boolean(timingBusy)} onClick={() => void checkSpeech([clip])} title={`Transcribe this clip once with ${transcriptionProviderLabel()} and compare what was heard with the text`} data-testid="clip-check-run">Check</button>
                      )}
                      {!clip.silent && (
                        <button type="button" className="app-button text-[11px]" disabled={Boolean(busy) || Boolean(timingBusy)} aria-expanded={convertOpen === clip.id} onClick={() => setConvertOpen(convertOpen === clip.id ? null : clip.id)} title="Change the voice of this clip into another ElevenLabs voice, keeping the words, timing and delivery (ElevenLabs voice changer, uses credits)" data-testid="clip-convert">Change voice</button>
                      )}
                      <button type="button" className="app-button text-[11px]" onClick={() => addToTimeline(clip)}>Timeline</button>
                      <a className="app-button text-[11px]" href={clip.item.url} download={clip.item.name} title="Download"><DownloadIcon className="h-3 w-3" /></a>
                      <button type="button" className="app-button text-[11px]" title="Remove" onClick={() => setClips((previous) => previous.filter((entry) => entry.id !== clip.id))}><TrashIcon className="h-3 w-3" /></button>
                    </div>
                    {clip.convertedTo && clip.convertedTo.itemId === clip.item.id && (
                      <span className="mt-1 self-start rounded bg-accent/15 px-1.5 py-0.5 text-[10px] text-accent" data-testid="clip-converted">Voice changed into {clip.convertedTo.label}</span>
                    )}
                    {convertOpen === clip.id && (
                      <div className="mt-1 flex flex-col gap-1 rounded-md bg-fg/5 p-2 text-[11px]" data-testid="clip-convert-panel">
                        <label className="flex flex-wrap items-center gap-1">Change into
                          <select className="app-select app-select--compact text-[11px]" value={convertTarget || (clip.speaker && voiceForSpeaker(clip.speaker, characters) && eleven.some((match) => match.character.id === voiceForSpeaker(clip.speaker!, characters)!.character.id) ? `char:${voiceForSpeaker(clip.speaker, characters)!.character.id}` : eleven[0] ? `char:${eleven[0].character.id}` : 'id')} onChange={(event) => setConvertTarget(event.target.value)} aria-label="Change the voice into" data-testid="convert-target">
                            {eleven.map((match) => <option key={match.character.id} value={`char:${match.character.id}`}>{match.character.name} (locked voice)</option>)}
                            <option value="id">An ElevenLabs voice id…</option>
                          </select>
                        </label>
                        {(convertTarget === 'id' || (!convertTarget && !eleven.length)) && (
                          <input className="app-input app-input--compact text-xs" placeholder="ElevenLabs voice id" value={convertVoiceId} onChange={(event) => setConvertVoiceId(event.target.value)} aria-label="ElevenLabs voice id" data-testid="convert-voice-id" />
                        )}
                        <label className="flex items-center gap-1"><input type="checkbox" checked={convertNoise} onChange={(event) => setConvertNoise(event.target.checked)} /> Remove background noise first (ElevenLabs)</label>
                        <div className="flex items-center gap-2">
                          <button type="button" className="app-button app-secondary text-[11px]" disabled={Boolean(busy) || !panelTarget(clip)} onClick={() => { const target = panelTarget(clip); if (target) { setConvertOpen(null); void changeVoices([{ clip, target }], convertNoise); } }} data-testid="convert-run">Change voice</button>
                          <span className="text-fg-subtle">One request to ElevenLabs; uses credits.</span>
                        </div>
                        <p className="text-fg-subtle">The words, timing and delivery of the clip stay and the voice becomes the one chosen; the clip you have stays as an earlier take. Use only voices you may use. A language the model does not list may come out wrong: listen before using it.</p>
                      </div>
                    )}
                    {clip.check && clip.check.itemId === clip.item.id && (
                      <div className="mt-1 flex flex-col gap-1" data-testid="clip-check-box">
                        <button type="button" className={`self-start rounded px-1.5 py-0.5 text-[10px] ${clip.check.verdict === 'ok' ? 'bg-success/15 text-success' : clip.check.verdict === 'check' ? 'bg-warn/15 text-warn' : 'bg-danger/15 text-danger'}`} onClick={() => setCheckOpen(checkOpen === clip.id ? null : clip.id)} aria-expanded={checkOpen === clip.id} data-testid="clip-check">{checkLabel(clip.check)}</button>
                        {checkOpen === clip.id && (
                          <div className="flex flex-col gap-1 rounded-md bg-fg/5 p-2 text-[11px]" data-testid="clip-check-details">
                            <div><span className="text-fg-subtle">Heard: </span>{clip.check.heard || '(nothing)'}</div>
                            <div><span className="text-fg-subtle">Meant: </span>{clip.check.marks.map((mark, index) => <span key={index} className={mark.status === 'missing' ? 'text-danger underline' : ''}>{mark.text}{' '}</span>)}</div>
                            {clip.check.missing.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1">
                                <span className="text-fg-subtle">Not heard:</span>
                                {clip.check.missing.slice(0, 6).map((word) => <button key={word} type="button" className="app-button text-[10px]" onClick={() => addMissingWord(word)} title="Add this word to the pronunciation list" data-testid="clip-check-missing">{word} +</button>)}
                              </div>
                            )}
                            <p className="text-fg-subtle">A transcription can get a word wrong that the voice said right: listen before changing anything.</p>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}
              </li>
            ))}
          </ul>
          <VoiceHistoryPanel
            refreshKey={historyKey}
            isInMedia={(id) => Boolean(studioContext?.getState().mediaItems.some((item) => item.id === id))}
            onAddToMedia={onAddGeneratedMedia}
            onAddToTimeline={onAddToTimeline}
            onSpeakAgain={(line) => { setText(line); notify('The line is back in the editor.', { tone: 'info' }); }}
          />
          <div className="flex flex-col gap-1 border-t border-fg/10 pt-2">
            <span className={labelClass}>Storyboard narration</span>
            <p className="text-[11px] text-fg-subtle">{narratedShots.length ? `${narratedShots.length} shots have narration text, ${narratedShots.filter((shot) => shot.voiceoverUrl).length} recorded.` : 'No storyboard shot has narration yet.'}</p>
            <div className="flex flex-wrap gap-1">
              <button type="button" className="app-button app-secondary text-[11px]" disabled={Boolean(busy) || !narratedShots.length} onClick={() => void voiceStoryboard(false)}>Record missing lines</button>
              <button type="button" className="app-button app-secondary text-[11px]" disabled={Boolean(busy) || !narratedShots.length} onClick={() => void voiceStoryboard(true)}>Record all again</button>
              <button type="button" className="app-button app-secondary text-[11px]" disabled={!narratedShots.some((shot) => shot.voiceoverUrl)} onClick={placeUnderShots}>Place under shots</button>
              <button type="button" className="app-button app-secondary text-[11px]" onClick={onSwitchToEdit}>Open Timeline</button>
            </div>
          </div>
        </section>
      </div>
      {pendingImport && (
        <ScriptImportDialog script={pendingImport} purpose="one batch of voice clips"
          onUse={(loaded, summary) => { setText(loaded); setPendingImport(null); notify(summary, { tone: 'success' }); }}
          onCancel={() => setPendingImport(null)} />
      )}
      {characterDialog && (
        <CharacterVoicesDialog
          references={references}
          setReferences={setReferences}
          settings={settings}
          mediaItems={studioContext ? studioContext.getState().mediaItems : []}
          onAddMedia={onAddGeneratedMedia}
          initialCharacterId={dialogSeed?.characterId}
          initialSamples={dialogSeed?.samples}
          onClose={() => { setCharacterDialog(false); setDialogSeed(null); }}
        />
      )}
    </div>
  );
};

export default VoiceStudioWorkspace;
