// Narration for other pages (ScriptFlow's Assemble): makes voice clips with the voice chosen on the Voice
// page and follows the same backup rule when the free Edge voices are down.
import { takeSpend } from './spendGuard';
import type { MediaItem } from '../types';
import { confirmAction } from './appDialogs';
import { BACKUP_ENGINE_LABELS, localBackupProblem, resolveBackupSettings, runVoiceBatch, type BatchOutcome, type ClipResult, type PrimarySettings } from './voiceFallback';
import {
  GEMINI_ALL_VOICES, VOICE_ENGINE_LABELS, edgeVoiceShortLabel, fetchEdgeVoices, fetchWindowsVoices, hasAzureCredentials, isDesktopEngineAvailable, loadAzureCredentials,
  loadBackupSettings, loadSpeakerVoices, loadVoiceSettings, recordEdgeHealth, speakerVoiceGroup, usesNeuralVoiceList, type VoiceEngine, type VoiceSettings, engineIsPaid } from './voiceStudio';
import type { CharacterLike } from './characterVoice';
import { planCast, type CastPlan } from './voiceCast';
import { assignBackupSpeakerVoices, type VoiceOption } from './voiceSpeakers';
import { loadPronunciations } from './voicePronunciation';
import { fetchLocalVoiceStatus } from './localVoice';
import { speakScripted } from './voiceScripted';

/** "Edge neural voices (free) · Swara" for the current Voice page choice. */
export const describeCurrentVoice = () => {
  const settings = loadVoiceSettings();
  const name = settings.engine === 'edge' || settings.engine === 'azure' ? edgeVoiceShortLabel(settings.voice) : settings.voice || 'default voice';
  return { settings, label: `${VOICE_ENGINE_LABELS[settings.engine]} · ${name}` };
};

/** Why the Voice page's engine cannot run here, or null. */
export const currentVoiceProblem = (settings: VoiceSettings = loadVoiceSettings()): string | null => {
  if (!isDesktopEngineAvailable(settings.engine)) return `${VOICE_ENGINE_LABELS[settings.engine]} need the desktop app.`;
  if (settings.engine === 'azure' && !hasAzureCredentials(loadAzureCredentials())) return 'Add your Azure Speech key on the Voice page first.';
  return null;
};

/** The voices of the Voice page's engine that a speaker can be given, as the Voice page lists them (none for engines without a list). */
export const loadCastOptions = async (engine: VoiceEngine): Promise<VoiceOption[]> => {
  try {
    if (usesNeuralVoiceList(engine)) return (await fetchEdgeVoices()).map((voice) => ({ id: voice.name, locale: voice.locale, gender: voice.gender }));
    if (engine === 'windows') return (await fetchWindowsVoices()).map((voice) => ({ id: voice.name, locale: voice.locale, gender: voice.gender }));
    if (engine === 'local') return ((await fetchLocalVoiceStatus())?.voices || []).map((voice) => ({ id: voice.id, locale: voice.locale, gender: voice.gender }));
    if (engine === 'gemini') return GEMINI_ALL_VOICES.map((voice) => ({ id: voice }));
  } catch { /* no list: names share the page's voice, except the ones the Voice page saved a voice for */ }
  return [];
};

/** Who speaks each line and with which voice, decided as the Voice page decides it (characters' locked voices, saved choices, next free voice). */
export const planNarrationCast = async (speakers: Array<string | null>, characters: CharacterLike[]): Promise<CastPlan> => {
  const settings = loadVoiceSettings();
  const options = speakers.some(Boolean) ? await loadCastOptions(settings.engine) : [];
  return planCast(speakers, { engine: settings.engine, mainVoice: settings.voice, characters, options, saved: loadSpeakerVoices()[speakerVoiceGroup(settings.engine)] });
};

/**
 * Makes one voice clip per text, in order, with the Voice page's voice and backup rule. With a cast, a line of a character with a locked
 * voice is spoken with that voice and engine on its own, and the other lines use their speaker's voice of the page's engine (in the
 * backup: Azure keeps each voice; Gemini and Windows pick distinct ones).
 */
export const makeNarration = async (
  texts: string[],
  onProgress?: (done: number, total: number, phase: 'primary' | 'backup') => void,
  isCancelled?: () => boolean,
  cast?: Pick<CastPlan, 'speakers' | 'fixed' | 'voices'>,
): Promise<BatchOutcome<MediaItem> & { backupProblem?: string }> => {
  const settings = loadVoiceSettings();
  const backup = loadBackupSettings();
  const engine = backup.engine as VoiceEngine;
  let target: VoiceSettings | { unavailable: string };
  if (!isDesktopEngineAvailable(engine)) target = { unavailable: `${BACKUP_ENGINE_LABELS[backup.engine]} need the desktop app` };
  else if (engine === 'azure' && !hasAzureCredentials(loadAzureCredentials())) target = { unavailable: 'no Azure Speech key and region are set' };
  else if (engine === 'local') {
    const status = await fetchLocalVoiceStatus().catch(() => null);
    const resolved = resolveBackupSettings(settings, backup) as VoiceSettings;
    target = status && !status.installed ? { unavailable: 'the offline voice is not installed yet (Voice page, Local voices tab)' } : !resolved.voice ? { unavailable: localBackupProblem(settings.voice) } : resolved;
  } else {
    const installed = engine === 'windows' ? await fetchWindowsVoices().catch(() => []) : [];
    const resolved = resolveBackupSettings(settings, backup, installed) as VoiceSettings;
    target = engine === 'windows' && !resolved.voice ? { unavailable: 'no Windows voice is installed' } : resolved;
  }
  // Pauses and [[shown|spoken]] in the scene text work here too, and so does the Voice page's pronunciation list.
  const synth = async (text: string, chosen: PrimarySettings) => {
    if (engineIsPaid(chosen.engine as VoiceEngine)) await takeSpend('voice');
    return speakScripted(text, chosen as VoiceSettings, { pronunciations: loadPronunciations() });
  };
  const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));
  const results: Array<ClipResult<MediaItem>> = texts.map(() => ({ ok: false, error: 'Not made.', engine: settings.engine }));
  const fixedIndexes = texts.map((_, index) => (cast?.fixed[index] ? index : -1)).filter((index) => index >= 0);
  const flexIndexes = texts.map((_, index) => index).filter((index) => !cast?.fixed[index]);
  let made = 0;
  if (fixedIndexes.length) {
    let next = 0;
    const worker = async () => {
      while (next < fixedIndexes.length && !isCancelled?.()) {
        const index = fixedIndexes[next++];
        const chosen = { ...cast!.fixed[index]! } as VoiceSettings;
        try { results[index] = { ok: true, item: await synth(texts[index], chosen), engine: chosen.engine }; }
        catch (error) { results[index] = { ok: false, error: errorText(error), engine: chosen.engine }; }
        made += 1;
        onProgress?.(made, texts.length, 'primary');
      }
    };
    await Promise.all(Array.from({ length: Math.min(2, fixedIndexes.length) }, worker));
  }
  let outcome: BatchOutcome<MediaItem> | undefined;
  if (flexIndexes.length && !isCancelled?.()) {
    const speakers = flexIndexes.map((index) => cast?.speakers[index] ?? null);
    const voices = flexIndexes.map((index) => cast?.voices[index] || settings.voice);
    let backupFor: ((index: number, resolved: PrimarySettings) => PrimarySettings) | undefined;
    if (cast && !('unavailable' in target)) {
      const named = [...new Set(speakers.filter((name): name is string => Boolean(name)))];
      const installed = backup.engine === 'windows' ? await fetchWindowsVoices().catch(() => []) : [];
      const localVoices = backup.engine === 'local' ? ((await fetchLocalVoiceStatus().catch(() => null))?.voices || []) : [];
      const candidates: VoiceOption[] = backup.engine === 'gemini'
        ? GEMINI_ALL_VOICES.map((voice) => ({ id: voice }))
        : backup.engine === 'windows' ? installed.map((voice) => ({ id: voice.name, locale: voice.locale, gender: voice.gender }))
          : backup.engine === 'local' ? localVoices.map((voice) => ({ id: voice.id, locale: voice.locale, gender: voice.gender })) : [];
      const primaryVoices = Object.fromEntries(named.map((name) => [name, voices[speakers.indexOf(name)]]));
      const backupVoices = assignBackupSpeakerVoices(backup.engine, named, primaryVoices, target.voice, candidates);
      backupFor = (index, resolved) => ({ ...resolved, voice: (speakers[index] && backupVoices[speakers[index]!]) || resolved.voice });
    }
    outcome = await runVoiceBatch<MediaItem>({
      texts: flexIndexes.map((index) => texts[index]),
      primary: settings,
      backup,
      backupSettings: target,
      primaryFor: cast ? (index) => ({ ...settings, voice: voices[index] }) : undefined,
      backupFor,
      synth,
      ask: (message, confirmLabel) => confirmAction(message, { title: 'The free Edge voices are down', confirmLabel }),
      concurrency: settings.engine === 'local' ? 1 : settings.engine === 'edge' || settings.engine === 'windows' ? 3 : 2,
      isCancelled,
      onProgress: (done, _total, phase) => onProgress?.(made + done, texts.length, phase),
    });
    outcome.results.forEach((result, position) => { results[flexIndexes[position]] = result; });
  }
  if (settings.engine === 'edge' && outcome) {
    if (outcome.outage) recordEdgeHealth(false, outcome.outage);
    else if (outcome.results.some((result) => result.ok && result.engine === 'edge')) recordEdgeHealth(true);
  }
  return { results, fallback: outcome?.fallback ?? 'none', outage: outcome?.outage, backupEngine: outcome?.backupEngine, backupProblem: 'unavailable' in target ? target.unavailable : undefined };
};
