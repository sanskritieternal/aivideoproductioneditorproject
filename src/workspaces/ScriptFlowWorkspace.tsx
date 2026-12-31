import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { readScriptFlowSaved, scriptFlowToSaved } from '../services/scriptFlowSaved';
import { takeSpend } from '../services/spendGuard';
import { useKept, useKeptRef } from '../services/pageDrafts';
import type { MediaItem, ReferenceItem, ShotPrompt } from '../types';
import type { StudioToolContext } from '../mcp/toolModules';
import { appendClipsInOrder } from '../services/cueTimeline';
import { confirmAction, notify } from '../services/appDialogs';
import ScriptImportDialog from '../components/ScriptImportDialog';
import { SCRIPT_IMPORT_ACCEPT, isBookFileName } from '../services/scriptFileImport';
import { readScriptFileOffering } from '../services/scriptOcrFlow';
import { looksLikeFountain, scenesFromCsv, scenesFromFountain, scenesFromJson, type ImportedScene } from '../services/sceneTableImport';
import { ASK_ABOVE_WORDS, chaptersToText, describeImport, limitScriptText, type ImportedScript } from '../services/scriptImport';
import { upsertShots } from '../services/projectAgentTools';
import { addBulkPrompts } from '../services/bulkQueue';
import { applyRoughCut, describeResult, makeTransparentTextMedia, planRoughCut, timelineEnd, withMeasuredDurations } from '../services/roughCut';
import { getVideoDuration } from '../utils/helpers';
import { currentVoiceProblem, describeCurrentVoice, makeNarration, planNarrationCast } from '../services/voiceBatch';
import { findCharacterForSpeaker } from '../services/characterVoice';
import { lineWithMood } from '../services/voiceSpeakers';
import type { CastEntry, CastPlan } from '../services/voiceCast';
import { edgeVoiceShortLabel, usesNeuralVoiceList, type VoiceEngine, type VoiceSettings } from '../services/voiceStudio';
import { describePipelineTextSelection, getPipelineTextAvailability } from '../services/pipelineTextService';
import {
  BUILT_IN_TEMPLATES, DEFAULT_REWRITE_INSTRUCTIONS, SPLIT_MODE_LABELS, buildRewriteRequest, buildScenePromptRequest,
  cleanModelPrompt, estimateNarrationSeconds, scenesNeedingNarration, scenesToRoughCut, exportScenes, makeScenes, parseTemplateFile, runLimited,
  sceneLine, scenesToShotInputs, scenesToVoiceText, splitScript, templatesToFile, wordCount,
  type ExportFormat, type PromptTemplate, type ScriptFlowScene, type ScriptFlowSplitMode,
} from '../services/scriptFlow';
import './generatorsCalm.css';
import { ActionBar, CreditsMark } from '../components/calm/CalmParts';
import { SparklesIcon, VideoIcon, UploadIcon, ExportIcon, ClapperboardIcon, MusicNoteIcon } from '../components/icons';

type Props = {
  shotPrompts: ShotPrompt[];
  setShotPrompts: React.Dispatch<React.SetStateAction<ShotPrompt[]>>;
  onAddGeneratedMedia: (item: MediaItem) => void;
  studioContext?: StudioToolContext;
  onOpenProject: () => void;
  onOpenVoice: (text: string) => void;
  /** The project's references: a character with a locked voice speaks the dialogue scenes that name them. */
  references?: ReferenceItem[];
  onOpenBulkQueue?: () => void;
  onOpenSettings: () => void;
  /** The project's saved ScriptFlow work, and where to keep it. */
  saved: unknown;
  onSave: (value: unknown) => void;
  projectOpen: boolean;
};

type Settings = {
  splitMode: ScriptFlowSplitMode;
  clipSeconds: number;
  templateId: string;
  styleNotes: string;
  aspectRatio: '16:9' | '9:16' | '1:1';
  parallel: number;
  rewriteInstructions: string;
  filmParallel: number;
};

const DEFAULT_SETTINGS: Settings = {
  splitMode: 'auto', clipSeconds: 8, templateId: BUILT_IN_TEMPLATES[0].id, styleNotes: '', aspectRatio: '16:9',
  parallel: 3, rewriteInstructions: DEFAULT_REWRITE_INSTRUCTIONS, filmParallel: 2,
};
const DRAFT_KEY = 'scriptflow_draft_v1';
const ASSEMBLE_KEY = 'scriptflow_assemble_v1';

type AssembleSettings = { clips: boolean; voice: boolean; makeMissingVoice: boolean; subtitles: boolean; musicId: string; crossFade: number };
const DEFAULT_ASSEMBLE: AssembleSettings = { clips: true, voice: true, makeMissingVoice: true, subtitles: true, musicId: '', crossFade: 0.5 };
const TEMPLATES_KEY = 'scriptflow_templates_v1';

const loadJson = <T,>(key: string, fallback: T): T => {
  try { const raw = window.localStorage.getItem(key); return raw ? JSON.parse(raw) as T : fallback; } catch { return fallback; }
};
const saveJson = (key: string, value: unknown) => { try { window.localStorage.setItem(key, JSON.stringify(value)); } catch { /* full */ } };

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

const downloadText = (name: string, text: string, type = 'text/plain') => {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
  const link = document.createElement('a');
  link.href = url; link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const generateText = async (prompt: string) => (await import('../services/geminiService')).generateTextWithGemini3Pro(prompt);

const statusChip: Record<string, string> = {
  idle: 'bg-fg/5 text-fg-muted', writing: 'bg-accent/15 text-accent', done: 'bg-success/15 text-success', error: 'bg-danger/15 text-danger',
  filming: 'bg-accent/15 text-accent',
};

const ScriptFlowWorkspace: React.FC<Props> = ({ shotPrompts, setShotPrompts, onAddGeneratedMedia, studioContext, onOpenProject, onOpenVoice, references, onOpenBulkQueue, onOpenSettings, saved, onSave, projectOpen }) => {
  // The project's own work first. The draft kept on this computer is that of work with no project yet, and moves into
  // the first project that opens this page without any (audit F-0338).
  const [own] = useState(() => readScriptFlowSaved(saved, studioContext?.getState().mediaItems));
  const draft = useMemo(() => (own as { script?: string; scenes?: ScriptFlowScene[]; settings?: Partial<Settings> } | null) ?? loadJson<{ script?: string; scenes?: ScriptFlowScene[]; settings?: Partial<Settings> }>(DRAFT_KEY, {}), [own]);
  const [script, setScript] = useKept('scriptflow', 'script', draft.script || '');
  // A book or script file (DOCX, PDF, EPUB) with several chapters asks which to load.
  const [pendingImport, setPendingImport] = useKept<ImportedScript | null>('scriptflow', 'pendingImport', null);
  // After a restart nothing is running, so "writing" and "filming" go back to idle. While the app is open they stay as they are.
  const [scenes, setScenes] = useKept<ScriptFlowScene[]>('scriptflow', 'scenes', () => (draft.scenes || []).map((scene) => ({
    ...scene, status: scene.status === 'writing' ? 'idle' : scene.status, videoStatus: scene.videoStatus === 'filming' ? 'idle' : scene.videoStatus,
  })));
  const [settings, setSettings] = useKept<Settings>('scriptflow', 'settings', { ...DEFAULT_SETTINGS, ...(draft.settings || {}) });
  const [customTemplates, setCustomTemplates] = useState<PromptTemplate[]>(() => loadJson<PromptTemplate[]>(TEMPLATES_KEY, []));
  const [editingTemplate, setEditingTemplate] = useState<PromptTemplate | null>(null);
  const [busy, setBusy] = useKept<string | null>('scriptflow', 'busy', null);
  const [assemble, setAssemble] = useState<AssembleSettings>(() => ({ ...DEFAULT_ASSEMBLE, ...loadJson<Partial<AssembleSettings>>(ASSEMBLE_KEY, {}) }));
  const [showAssemble, setShowAssemble] = useState(false);
  const [showRewrite, setShowRewrite] = useState(false);
  const cancelRef = useKeptRef('scriptflow', 'cancel', false);
  const fileRef = useRef<HTMLInputElement>(null);
  const templateFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (!projectOpen) { saveJson(DRAFT_KEY, { script, scenes, settings }); return; }
      if (!own && !script.trim() && scenes.length === 0) return;
      onSave(scriptFlowToSaved(script, scenes, settings));
      if (!own) window.localStorage.removeItem(DRAFT_KEY);
    }, 400);
    return () => clearTimeout(timer);
  }, [script, scenes, settings, projectOpen]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => saveJson(TEMPLATES_KEY, customTemplates), [customTemplates]);
  useEffect(() => saveJson(ASSEMBLE_KEY, assemble), [assemble]);

  const templates = useMemo(() => [...BUILT_IN_TEMPLATES, ...customTemplates], [customTemplates]);
  const template = templates.find((entry) => entry.id === settings.templateId) || BUILT_IN_TEMPLATES[0];
  const categories = useMemo(() => [...new Set(templates.map((entry) => entry.category))], [templates]);
  const update = (patch: Partial<Settings>) => setSettings((previous) => ({ ...previous, ...patch }));
  const patchScene = useCallback((sceneId: string, patch: Partial<ScriptFlowScene>) =>
    setScenes((previous) => previous.map((scene) => (scene.id === sceneId ? { ...scene, ...patch } : scene))), []);

  const targetWords = Math.round(settings.clipSeconds * 2.5);
  const preview = useMemo(() => splitScript(script, { mode: settings.splitMode, targetWords }), [script, settings.splitMode, targetWords]);
  const textReady = getPipelineTextAvailability();
  const withPrompt = scenes.filter((scene) => scene.prompt.trim()).length;
  // Dialogue: who speaks each scene and with which voice, decided as the Voice page decides it (locked character voices first).
  const characters = useMemo(() => (references || []).filter((reference) => reference.type === 'character'), [references]);
  const [cast, setCast] = useState<CastPlan | null>(null);
  const speakerKey = scenes.map((scene) => scene.speaker || '').join('\u0001');
  useEffect(() => {
    if (!speakerKey.replace(/\u0001/g, '')) { setCast(null); return undefined; }
    let alive = true;
    planNarrationCast(speakerKey.split('\u0001').map((name) => name || null), characters)
      .then((plan) => { if (alive) setCast(plan); })
      .catch(() => { if (alive) setCast(null); });
    return () => { alive = false; };
  }, [speakerKey, characters]);
  const castVoiceName = (entry: CastEntry) => (entry.source === 'character' ? entry.detail
    : `${usesNeuralVoiceList(entry.engine as VoiceEngine) ? edgeVoiceShortLabel(entry.voice) : entry.voice || 'default voice'}${entry.source === 'saved' ? ', chosen on the Voice page' : entry.source === 'main' ? ', the Voice page voice' : ''}`);

  const doSplit = async () => {
    if (!preview.length) { notify('Paste or import a script first.', { tone: 'info' }); return; }
    if (scenes.some((scene) => scene.prompt.trim()) && !(await confirmAction(`Replace the ${scenes.length} current scenes and their prompts with ${preview.length} new scenes?`, { title: 'Split the script again?', confirmLabel: 'Replace scenes', danger: true }))) return;
    setScenes(makeScenes(preview));
    notify(`${preview.length} scene${preview.length === 1 ? '' : 's'} ready. Next: write the prompts.`, { tone: 'success' });
  };

  /** Scenes that came ready-made from a spreadsheet, a JSON list or a Fountain file (audit C-018): they replace the scene list, with their prompts when the file has them. */
  const takeImportedScenes = async (imported: ImportedScene[], what: string) => {
    if (scenes.some((scene) => scene.prompt.trim()) && !(await confirmAction(`Replace the ${scenes.length} current scenes and their prompts with the ${imported.length} scenes of this file?`, { title: 'Import the scenes?', confirmLabel: 'Replace scenes', danger: true }))) return;
    setScenes(makeScenes(imported).map((scene, index) => (imported[index].prompt ? { ...scene, prompt: imported[index].prompt!, status: 'done' as const } : scene)));
    notify(`${imported.length} scene${imported.length === 1 ? '' : 's'} read from ${what}.`, { tone: 'success' });
  };

  const importScript = async (file: File | undefined) => {
    if (!file) return;
    const lowerName = file.name.toLowerCase();
    if (lowerName.endsWith('.csv') || lowerName.endsWith('.json')) {
      if (file.size > 5_000_000) { notify('That file is larger than 5 MB.', { tone: 'warning' }); return; }
      try {
        const result = lowerName.endsWith('.csv') ? scenesFromCsv(await file.text()) : scenesFromJson(await file.text());
        const columns = Object.entries(result.read).map(([name, field]) => `${name} = ${field}`).join(', ');
        await takeImportedScenes(result.scenes, `${file.name} (${columns}${result.unused.length ? `; not used: ${result.unused.join(', ')}` : ''})`);
      } catch (error) {
        notify(errorText(error), { tone: 'warning' });
      }
      return;
    }
    if (lowerName.endsWith('.fountain') && file.size <= 2_000_000) {
      const text = await file.text();
      if (looksLikeFountain(text)) {
        const imported = scenesFromFountain(text);
        if (imported.length) { await takeImportedScenes(imported, `${file.name} (Fountain)`); return; }
      }
      setScript(text);
      return;
    }
    if (isBookFileName(file.name)) {
      try {
        const book = await readScriptFileOffering(file);
        if (book.chapters.length > 1 && book.words > ASK_ABOVE_WORDS) { setPendingImport(book); return; }
        const { text, cut } = limitScriptText(chaptersToText(book.chapters));
        setScript(text);
        notify(`${describeImport(book)}${cut ? ` The last ${cut.toLocaleString('en-US')} characters were left out because the text is too long.` : ''}`, { tone: 'success' });
      } catch (error) {
        notify(errorText(error), { tone: 'warning' });
      }
      return;
    }
    if (file.size > 2_000_000) { notify('That file is larger than 2 MB. Import a plain text script.', { tone: 'warning' }); return; }
    setScript(await file.text());
  };

  const writePrompt = async (scene: ScriptFlowScene, index: number, list: ScriptFlowScene[]) => {
    patchScene(scene.id, { status: 'writing', error: undefined });
    try {
      const raw = await generateText(buildScenePromptRequest({
        template, scene, index, total: list.length, previousText: list[index - 1] ? sceneLine(list[index - 1]) : undefined, nextText: list[index + 1] ? sceneLine(list[index + 1]) : undefined,
        styleNotes: settings.styleNotes, aspectRatio: settings.aspectRatio, clipSeconds: settings.clipSeconds,
      }));
      const prompt = cleanModelPrompt(raw);
      if (!prompt) throw new Error('The text model returned nothing.');
      patchScene(scene.id, { prompt, status: 'done' });
    } catch (error) {
      patchScene(scene.id, { status: 'error', error: errorText(error) });
      throw error;
    }
  };

  const writeAll = async (onlyEmpty: boolean) => {
    if (!textReady.available) { notify(textReady.reason || 'Choose a text model in Settings.', { tone: 'warning' }); return; }
    const list = scenes;
    const todo = list.map((scene, index) => ({ scene, index })).filter(({ scene }) => !onlyEmpty || !scene.prompt.trim());
    if (!todo.length) { notify('Every scene already has a prompt.', { tone: 'info' }); return; }
    cancelRef.current = false;
    let done = 0;
    setBusy(`Writing ${todo.length} prompt${todo.length === 1 ? '' : 's'}…`);
    const results = await runLimited(todo, settings.parallel, async ({ scene, index }) => {
      await writePrompt(scene, index, list);
      done += 1;
      setBusy(`Writing prompts… ${done} of ${todo.length}`);
    }, () => cancelRef.current);
    setBusy(null);
    const failed = results.filter((result) => result?.status === 'rejected');
    const firstError = failed[0]?.status === 'rejected' ? errorText(failed[0].reason) : '';
    notify(failed.length ? `${done} written, ${failed.length} failed: ${firstError}` : `${done} prompt${done === 1 ? '' : 's'} written${cancelRef.current ? ' (stopped)' : ''}.`, { tone: failed.length ? 'warning' : 'success' });
  };

  const rewrite = async (targets: ScriptFlowScene[]) => {
    if (!textReady.available) { notify(textReady.reason || 'Choose a text model in Settings.', { tone: 'warning' }); return; }
    const todo = targets.filter((scene) => scene.prompt.trim());
    if (!todo.length) { notify('Write the prompts first; the rewriter varies existing prompts.', { tone: 'info' }); return; }
    cancelRef.current = false;
    let done = 0;
    setBusy(`Rewriting ${todo.length} prompt${todo.length === 1 ? '' : 's'}…`);
    const results = await runLimited(todo, settings.parallel, async (scene) => {
      patchScene(scene.id, { status: 'writing', error: undefined });
      try {
        const prompt = cleanModelPrompt(await generateText(buildRewriteRequest(scene.prompt, settings.rewriteInstructions)));
        if (!prompt) throw new Error('The text model returned nothing.');
        patchScene(scene.id, { prompt, status: 'done' });
        done += 1;
      } catch (error) {
        patchScene(scene.id, { status: 'error', error: errorText(error) });
        throw error;
      }
    }, () => cancelRef.current);
    setBusy(null);
    const failed = results.filter((result) => result?.status === 'rejected').length;
    notify(failed ? `${done} rewritten, ${failed} failed.` : `${done} prompt${done === 1 ? '' : 's'} rewritten.`, { tone: failed ? 'warning' : 'success' });
  };

  const film = async (targets: ScriptFlowScene[]) => {
    const adapter = await import('../services/customVideoAdapter');
    const config = adapter.getCustomVideoAdapterConfig();
    if (!adapter.isCustomVideoAdapterReady(config)) {
      notify('Connect VEO Studio (or another video endpoint) in Settings → Custom video first. You can also send the scenes to the Storyboard and film them there with any video model.', { tone: 'warning' });
      onOpenSettings();
      return;
    }
    const todo = targets.filter((scene) => scene.prompt.trim());
    if (!todo.length) { notify('Write the prompts first.', { tone: 'info' }); return; }
    const durations = adapter.getCustomVideoDurationConfig(config);
    const duration = durations.options.includes(settings.clipSeconds) ? settings.clipSeconds : durations.fallback;
    const aspectRatio = config.protocol === 'veo-studio' && settings.aspectRatio === '1:1' ? '16:9' : settings.aspectRatio;
    const engine = config.protocol === 'veo-studio' ? 'VEO Studio' : 'your custom video endpoint';
    if (!(await confirmAction(`${todo.length} clip${todo.length === 1 ? '' : 's'} of ${duration} s at ${aspectRatio} will be filmed with ${engine}, ${settings.filmParallel} at a time. This can use account credits.`, { title: 'Film the scenes?', confirmLabel: `Film ${todo.length}` }))) return;
    cancelRef.current = false;
    let done = 0;
    let started = 0;
    setBusy(`Filming ${todo.length} clip${todo.length === 1 ? '' : 's'}…`);
    const results = await runLimited(todo, settings.filmParallel, async (scene) => {
      const number = scenes.findIndex((entry) => entry.id === scene.id) + 1;
      patchScene(scene.id, { videoStatus: 'filming', videoError: undefined });
      try {
        await takeSpend(config.protocol === 'veo-studio' ? 'veo-studio' : 'custom', { runItems: started++ });
        const item = await adapter.generateWithCustomVideoAdapter(config, { prompt: scene.prompt, durationSeconds: duration, aspectRatio });
        const named = { ...item, name: `ScriptFlow scene ${number}.${item.name.split('.').pop() || 'mp4'}` };
        onAddGeneratedMedia(named);
        patchScene(scene.id, { videoStatus: 'done', videoUrl: named.url, videoMediaId: named.id });
        done += 1;
        setBusy(`Filming… ${done} of ${todo.length} done`);
        return named;
      } catch (error) {
        patchScene(scene.id, { videoStatus: 'error', videoError: errorText(error) });
        throw error;
      }
    }, () => cancelRef.current);
    setBusy(null);
    const failed = results.filter((result) => result?.status === 'rejected').length;
    notify(failed ? `${done} filmed, ${failed} failed. Open the scene card to see why.` : `${done} clip${done === 1 ? '' : 's'} filmed and added to Media.`, { tone: failed ? 'warning' : 'success' });
  };

  const addFilmedToTimeline = async () => {
    const filmed = scenes.filter((scene) => scene.videoUrl);
    if (!filmed.length) { notify('No scene has a filmed clip yet.', { tone: 'info' }); return; }
    if (!studioContext) { notify('The Timeline is not available here.', { tone: 'warning' }); return; }
    const known = studioContext.getState().mediaItems;
    const items: MediaItem[] = filmed.map((scene) => known.find((item) => item.id === scene.videoMediaId || item.url === scene.videoUrl) || {
      id: scene.videoMediaId || `scriptflow-${scene.id}`, name: `ScriptFlow scene ${scenes.indexOf(scene) + 1}.mp4`, type: 'video', url: scene.videoUrl!, source: 'generated', prompt: scene.prompt, duration: settings.clipSeconds,
    });
    const result = appendClipsInOrder(studioContext, items, settings.clipSeconds);
    notify(`${result.placed} clip${result.placed === 1 ? '' : 's'} placed on the Timeline in scene order, from ${Math.round(result.start)} s.`, { tone: 'success' });
  };

  const audioMedia = (studioContext?.getState().mediaItems || []).filter((item) => item.type === 'audio' && !/narration|_tts|tts-|voice/i.test(`${item.name} ${item.id} ${item.generatedBy || ''}`));
  const missingNarration = scenesNeedingNarration(scenes);

  /** Makes narration for the scenes that need it, with the Voice page's voice and backup rule. */
  const voiceScenes = async (targets: ScriptFlowScene[]) => {
    const problem = currentVoiceProblem();
    if (problem) { notify(`${problem} Or untick "Make missing narration".`, { tone: 'warning' }); return false; }
    // Dialogue scenes are spoken in their speaker's voice: a character's locked voice, else the Voice page's choice for the name.
    const plan = await planNarrationCast(targets.map((scene) => scene.speaker ?? null), characters);
    for (const fixed of plan.fixed) {
      const other = fixed ? currentVoiceProblem(fixed as VoiceSettings) : null;
      if (other) { notify(`${other} Or untick "Make missing narration".`, { tone: 'warning' }); return false; }
    }
    const outcome = await makeNarration(targets.map((scene) => lineWithMood({ text: scene.text.trim(), mood: scene.mood })), (done, total, phase) => setBusy(`${phase === 'backup' ? 'Backup voice' : 'Narration'} ${done} of ${total}…`), () => cancelRef.current, plan);
    const updates = new Map<string, Partial<ScriptFlowScene>>();
    outcome.results.forEach((result, index) => {
      if (!('item' in result)) return;
      const scene = targets[index];
      const number = scenes.findIndex((entry) => entry.id === scene.id) + 1;
      const named = { ...result.item, name: `ScriptFlow scene ${number} narration.${result.item.name.split('.').pop() || 'mp3'}` };
      onAddGeneratedMedia(named);
      studioContext?.actions.addMediaItem(named);
      updates.set(scene.id, { voiceUrl: named.url, voiceMediaId: named.id, voiceDuration: named.duration, voiceText: scene.text });
    });
    setScenes((previous) => previous.map((scene) => (updates.has(scene.id) ? { ...scene, ...updates.get(scene.id) } : scene)));
    const failed = outcome.results.length - updates.size;
    if (failed) {
      const reason = outcome.fallback === 'no-backup' ? ` The free Edge voices are down and the backup could not run (${outcome.backupProblem}).`
        : outcome.fallback === 'declined' || outcome.fallback === 'stopped' ? ' The free Edge voices are down.' : '';
      notify(`${failed} of ${targets.length} narration line${targets.length === 1 ? '' : 's'} could not be made.${reason} Assemble continues without them.`, { tone: 'warning' });
    }
    return updates;
  };

  const assembleRoughCut = async () => {
    if (!studioContext) { notify('The Timeline is not available here.', { tone: 'warning' }); return; }
    if (!scenes.length) { notify('Split a script into scenes first.', { tone: 'info' }); return; }
    if (!assemble.clips && !assemble.voice && !assemble.subtitles) { notify('Tick at least one of clips, narration or subtitles.', { tone: 'info' }); return; }
    cancelRef.current = false;
    let current = scenes;
    if (assemble.voice && assemble.makeMissingVoice && missingNarration.length) {
      const voice = describeCurrentVoice();
      const plan = missingNarration.some((scene) => scene.speaker) ? await planNarrationCast(missingNarration.map((scene) => scene.speaker ?? null), characters) : null;
      const free = ['edge', 'windows', 'local'];
      const paid = !free.includes(voice.settings.engine) || Boolean(plan?.fixed.some((fixed) => fixed && !free.includes(fixed.engine)));
      const who = plan?.entries.length ? `, each speaker in their own voice (${plan.entries.filter((entry) => entry.source === 'character').length} in a character's locked voice)` : '';
      if (paid && !(await confirmAction(`${missingNarration.length} narration line${missingNarration.length === 1 ? '' : 's'} will be made with ${voice.label}${who}. This uses provider credits.`, { title: 'Make the narration?', confirmLabel: `Make ${missingNarration.length}` }))) return;
      setBusy(`Narration 0 of ${missingNarration.length}…`);
      const updates = await voiceScenes(missingNarration);
      setBusy(null);
      if (updates === false) return;
      current = scenes.map((scene) => (updates.has(scene.id) ? { ...scene, ...updates.get(scene.id) } : scene));
    }
    if (cancelRef.current) return;
    const state = studioContext.getState();
    const options = {
      clips: assemble.clips, voice: assemble.voice, subtitles: assemble.subtitles, crossFade: assemble.crossFade,
      music: assemble.musicId ? state.mediaItems.find((item) => item.id === assemble.musicId) || null : null,
      fallbackSeconds: settings.clipSeconds,
    };
    setBusy('Measuring clips…');
    const pieces = await withMeasuredDurations(scenesToRoughCut(current, state.mediaItems, settings.clipSeconds), (url) => getVideoDuration(url));
    setBusy(null);
    const plan = planRoughCut(pieces, options, timelineEnd(studioContext.getState().timelineClips));
    if (!plan.scenes.length) { notify(`Nothing to assemble yet. ${plan.warnings[0] || ''}`, { tone: 'info' }); return; }
    const result = applyRoughCut(studioContext, plan, options, makeTransparentTextMedia);
    const notes = result.warnings.length ? `\n\n${result.warnings.slice(0, 4).join('\n')}${result.warnings.length > 4 ? `\n…and ${result.warnings.length - 4} more.` : ''}` : '';
    notify(`${describeResult(result)}${notes}`, { tone: result.warnings.length ? 'warning' : 'success' });
  };

  const sendToStoryboard = async (narration: boolean) => {
    if (!scenes.length) { notify('Split a script into scenes first.', { tone: 'info' }); return; }
    const replace = shotPrompts.length > 0 && await confirmAction(
      `The storyboard already has ${shotPrompts.length} shot${shotPrompts.length === 1 ? '' : 's'}. Replace them, or add the ${scenes.length} scenes after them?`,
      { title: 'Send to Storyboard', confirmLabel: 'Replace shots', cancelLabel: 'Add after' },
    );
    const first = replace ? 1 : Math.max(0, ...shotPrompts.map((shot) => shot.shot)) + 1;
    const inputs = scenesToShotInputs(scenes, { firstShotNumber: first, narration, characterIdFor: (name) => findCharacterForSpeaker(name, characters)?.id });
    setShotPrompts((previous) => upsertShots(previous, inputs, replace).shots);
    notify(`${inputs.length} shot${inputs.length === 1 ? '' : 's'} ${replace ? 'replaced the storyboard' : 'added to the storyboard'}${narration ? ', with the script text as narration' : ''}.`, { tone: 'success' });
    onOpenProject();
  };

  const sendToBulkQueue = () => {
    const ready = scenes.filter((scene) => scene.prompt.trim());
    if (!ready.length) { notify('Write the prompts first.', { tone: 'info' }); return; }
    const added = addBulkPrompts(ready.map((scene) => ({ prompt: scene.prompt.replace(/\s*\n\s*/g, ' ').trim(), kind: 'video' as const, aspectRatio: settings.aspectRatio, seconds: settings.clipSeconds })));
    notify(`${added.length} prompt${added.length === 1 ? '' : 's'} sent to the Bulk queue as ${settings.clipSeconds} s ${settings.aspectRatio} video rows.`, { tone: 'success' });
    onOpenBulkQueue?.();
  };

  const copyPrompts = async () => {
    const text = exportScenes(scenes, 'txt');
    if (!text) { notify('No prompts yet.', { tone: 'info' }); return; }
    try { await navigator.clipboard.writeText(text); notify(`${withPrompt} prompt${withPrompt === 1 ? '' : 's'} copied, one per line.`, { tone: 'success' }); }
    catch { notify('Copy was blocked; use Export instead.', { tone: 'warning' }); }
  };

  const exportAs = (format: ExportFormat) => {
    if (!scenes.length) { notify('No scenes yet.', { tone: 'info' }); return; }
    const ext = format === 'numbered' ? 'txt' : format;
    downloadText(`scriptflow-prompts.${ext}`, exportScenes(scenes, format), format === 'json' ? 'application/json' : format === 'csv' ? 'text/csv' : 'text/plain');
  };

  const moveScene = (index: number, delta: number) => setScenes((previous) => {
    const next = [...previous];
    const target = index + delta;
    if (target < 0 || target >= next.length) return previous;
    [next[index], next[target]] = [next[target], next[index]];
    return next;
  });
  const mergeWithNext = (index: number) => setScenes((previous) => {
    if (index >= previous.length - 1) return previous;
    const merged = { ...previous[index], text: `${previous[index].text} ${previous[index + 1].text}`.trim(), prompt: '', status: 'idle' as const, videoUrl: undefined, videoStatus: undefined };
    return [...previous.slice(0, index), merged, ...previous.slice(index + 2)];
  });

  const saveTemplate = (entry: PromptTemplate) => {
    if (!entry.name.trim() || !entry.content.trim()) { notify('A template needs a name and instructions.', { tone: 'warning' }); return; }
    setCustomTemplates((previous) => (previous.some((item) => item.id === entry.id) ? previous.map((item) => (item.id === entry.id ? entry : item)) : [...previous, entry]));
    update({ templateId: entry.id });
    setEditingTemplate(null);
  };
  const importTemplates = async (file: File | undefined) => {
    if (!file) return;
    try {
      const imported = parseTemplateFile(await file.text());
      setCustomTemplates((previous) => [...previous, ...imported]);
      notify(`${imported.length} template${imported.length === 1 ? '' : 's'} imported.`, { tone: 'success' });
    } catch (error) { notify(errorText(error), { tone: 'warning' }); }
  };

  const totalWords = wordCount(script);
  const labelClass = 'text-[11px] font-semibold uppercase tracking-wide text-fg-muted';

  return (
    <div className="studio-workspace scriptflow-workspace w-full h-full bg-surface text-fg flex flex-col overflow-hidden" data-testid="scriptflow-workspace">
      <div className="gn-bar-wrap px-3 pt-3">
      <ActionBar title="ScriptFlow Gen" hint="Script → scenes → one video prompt per scene → film, voice or storyboard.">
        <span className="text-[11px] text-fg-subtle" title="Change it in Settings → Text model">Text model: {describePipelineTextSelection()}</span>
        {busy && (
          <span className="flex items-center gap-2 rounded-full bg-accent/10 px-3 py-1 text-xs text-accent" role="status">
            {busy}
            <button type="button" className="underline" onClick={() => { cancelRef.current = true; }}>Stop</button>
          </span>
        )}
        <button type="button" className="app-button app-primary" disabled={Boolean(busy) || !withPrompt} onClick={() => void film(scenes)}><VideoIcon className="h-4 w-4" /> Film all scenes <CreditsMark /></button>
      </ActionBar>
      </div>

      <div className="grid min-h-0 flex-1 auto-rows-max grid-cols-1 gap-3 overflow-auto p-3 xl:auto-rows-auto xl:grid-cols-[minmax(260px,1fr)_minmax(380px,1.6fr)_minmax(260px,1fr)] xl:overflow-hidden">
        {/* Script */}
        <section className="app-panel flex min-h-[320px] flex-col gap-2 rounded-xl border border-fg/10 bg-panel p-3 xl:min-h-0" aria-label="Script">
          <div className="flex items-center justify-between">
            <span className={labelClass}>1 · Script</span>
            <button type="button" className="app-button app-secondary text-xs" onClick={() => fileRef.current?.click()}><UploadIcon className="h-3.5 w-3.5" /> Import file</button>
            <input ref={fileRef} type="file" accept={`${SCRIPT_IMPORT_ACCEPT},.csv,.json`} hidden data-testid="scriptflow-import-input" onChange={(event) => { void importScript(event.target.files?.[0]); event.target.value = ''; }} />
          </div>
          <textarea
            className="app-input min-h-[200px] flex-1 resize-none font-mono text-xs leading-relaxed"
            placeholder={'Paste your script or narration here.\n\nUse blank lines between paragraphs, or scene headings like "INT. TEMPLE - NIGHT" or "Scene 2".'}
            value={script}
            onChange={(event) => setScript(event.target.value)}
            aria-label="Script text"
          />
          <div className="text-[11px] text-fg-subtle">{totalWords} words · about {Math.round(estimateNarrationSeconds(script))} s of narration</div>
          <label className="flex flex-col gap-1 text-xs text-fg-muted">Split into scenes by
            <select className="app-select" value={settings.splitMode} onChange={(event) => update({ splitMode: event.target.value as ScriptFlowSplitMode })} aria-label="Split mode">
              {(Object.keys(SPLIT_MODE_LABELS) as ScriptFlowSplitMode[]).map((mode) => <option key={mode} value={mode}>{SPLIT_MODE_LABELS[mode]}</option>)}
            </select>
          </label>
          {settings.splitMode === 'words' && <div className="text-[11px] text-fg-subtle">Pieces of about {targetWords} words, to match {settings.clipSeconds} s clips.</div>}
          <button type="button" className="app-button app-secondary justify-center" onClick={() => void doSplit()} disabled={Boolean(busy)}>
            Split into {preview.length || ''} scene{preview.length === 1 ? '' : 's'}
          </button>
        </section>

        {/* Scenes */}
        <section className="flex min-h-[320px] flex-col gap-2 overflow-hidden rounded-xl border border-fg/10 bg-panel p-3 xl:min-h-0" aria-label="Scenes">
          <div className="flex flex-wrap items-center gap-2">
            <span className={labelClass}>2 · Scenes ({scenes.length}) · {withPrompt} with prompts</span>
            <div className="ml-auto flex flex-wrap gap-1">
              <button type="button" className="app-button app-secondary text-xs" disabled={Boolean(busy) || !scenes.length} onClick={() => void writeAll(true)}><SparklesIcon className="h-3.5 w-3.5" /> Write prompts</button>
              <button type="button" className="app-button app-secondary text-xs" disabled={Boolean(busy) || !scenes.length} onClick={() => void writeAll(false)} title="Write every prompt again">Rewrite all from script</button>
              <button type="button" className="app-button app-secondary text-xs" disabled={Boolean(busy) || !withPrompt} onClick={() => void rewrite(scenes)} title="Vary the wording of every prompt, keeping its meaning">Vary wording</button>
            </div>
          </div>
          {!textReady.available && <div className="rounded-lg bg-warn/10 px-3 py-2 text-xs text-warn">{textReady.reason}</div>}
          {cast && cast.entries.length > 0 && (
            <div className="rounded-lg border border-fg/10 bg-fg/5 p-2 text-[11px]" data-testid="scriptflow-cast">
              <div className="mb-1 font-semibold text-fg-muted">Voices for the dialogue</div>
              <ul className="flex flex-col gap-0.5">
                {cast.entries.map((entry) => (
                  <li key={entry.speaker} data-testid="scriptflow-cast-entry"><strong>{entry.speaker}</strong> <span className="text-fg-subtle">({entry.lines} line{entry.lines === 1 ? '' : 's'})</span> → {castVoiceName(entry)}</li>
                ))}
              </ul>
              <p className="mt-1 text-fg-subtle">As on the Voice page: a project character with a locked voice speaks its own lines, other names use the voice chosen for them there, else the next free voice. Change them on the Voice page.</p>
            </div>
          )}
          <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pr-1">
            {scenes.length === 0 && (
              <div className="m-auto max-w-sm text-center text-sm text-fg-muted">
                Paste a script on the left and press <strong>Split</strong>. Each scene gets its own video prompt, written in the style of the template on the right.
              </div>
            )}
            {scenes.map((scene, index) => (
              <article key={scene.id} className="app-card rounded-lg border border-fg/10 bg-card p-2" data-testid="scriptflow-scene">
                <div className="mb-1 flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold">Scene {index + 1}</span>
                  {scene.slugline && <span className="truncate text-fg-subtle">{scene.slugline}</span>}
                  {scene.speaker && <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[10px] text-accent" data-testid="scene-speaker" title={scene.mood ? `Mood: ${scene.mood}` : undefined}>{scene.speaker}{scene.mood ? ` · ${scene.mood}` : ''}</span>}
                  <span className={`rounded-full px-2 py-0.5 text-[10px] ${statusChip[scene.status]}`}>{scene.status === 'idle' ? (scene.prompt ? 'edited' : 'no prompt') : scene.status}</span>
                  {scene.videoStatus && scene.videoStatus !== 'idle' && <span className={`rounded-full px-2 py-0.5 text-[10px] ${statusChip[scene.videoStatus]}`}>video {scene.videoStatus}</span>}
                  <span className="text-fg-subtle">~{estimateNarrationSeconds(scene.text)} s</span>
                  <div className="ml-auto flex gap-1">
                    <button type="button" className="app-button text-[11px]" title="Move up" onClick={() => moveScene(index, -1)} disabled={index === 0}>↑</button>
                    <button type="button" className="app-button text-[11px]" title="Move down" onClick={() => moveScene(index, 1)} disabled={index === scenes.length - 1}>↓</button>
                    <button type="button" className="app-button text-[11px]" title={scenes[index + 1] && scenes[index + 1].speaker !== scene.speaker ? 'The next scene has another speaker' : 'Merge with the next scene'} onClick={() => mergeWithNext(index)} disabled={index === scenes.length - 1 || scenes[index + 1]?.speaker !== scene.speaker}>Merge ↓</button>
                    <button type="button" className="app-button text-[11px] text-danger" title="Delete scene" onClick={() => setScenes((previous) => previous.filter((entry) => entry.id !== scene.id))}>✕</button>
                  </div>
                </div>
                <textarea className="app-input app-input--compact mb-1 min-h-[44px] w-full resize-y text-xs text-fg-muted" value={scene.text} aria-label={`Scene ${index + 1} script`}
                  onChange={(event) => patchScene(scene.id, { text: event.target.value })} />
                <textarea className="app-input app-input--compact min-h-[64px] w-full resize-y text-xs" value={scene.prompt} placeholder="Video prompt (written by AI, or type your own)" aria-label={`Scene ${index + 1} prompt`}
                  onChange={(event) => patchScene(scene.id, { prompt: event.target.value, status: 'idle' })} />
                {(scene.error || scene.videoError) && <div className="mt-1 text-[11px] text-danger">{scene.error || scene.videoError}</div>}
                <div className="mt-1 flex flex-wrap items-center gap-1">
                  <button type="button" className="app-button app-secondary text-[11px]" disabled={Boolean(busy) || !textReady.available}
                    onClick={() => void writePrompt(scene, index, scenes).catch((error) => notify(errorText(error), { tone: 'warning' }))}>{scene.prompt ? 'Write again' : 'Write prompt'}</button>
                  <button type="button" className="app-button app-secondary text-[11px]" disabled={Boolean(busy) || !scene.prompt.trim()} onClick={() => void rewrite([scene])}>Vary</button>
                  <button type="button" className="app-button app-secondary text-[11px]" disabled={Boolean(busy) || !scene.prompt.trim()} onClick={() => void film([scene])}><VideoIcon className="h-3 w-3" /> Film <CreditsMark /></button>
                  <button type="button" className="app-button app-secondary text-[11px]" onClick={() => onOpenVoice(scenesToVoiceText([scene]))} title="Open the Voice page with this scene's text"><MusicNoteIcon className="h-3 w-3" /> Voice</button>
                  {scene.videoUrl && <video src={scene.videoUrl} className="ml-auto h-12 rounded border border-fg/10" muted loop onMouseEnter={(event) => void event.currentTarget.play().catch(() => undefined)} onMouseLeave={(event) => event.currentTarget.pause()} />}
                </div>
              </article>
            ))}
            {scenes.length > 0 && (
              <button type="button" className="app-button app-secondary self-start text-xs" onClick={() => setScenes((previous) => [...previous, ...makeScenes([{ text: '' }])])}>+ Add scene</button>
            )}
          </div>
        </section>

        {/* Style and output */}
        <section className="flex min-h-[320px] flex-col gap-3 overflow-y-auto rounded-xl border border-fg/10 bg-panel p-3 xl:min-h-0" aria-label="Style and output">
          <span className={labelClass}>3 · Style</span>
          <label className="flex flex-col gap-1 text-xs text-fg-muted">Prompt template
            <select className="app-select" value={template.id} onChange={(event) => update({ templateId: event.target.value })} aria-label="Prompt template">
              {categories.map((category) => (
                <optgroup key={category} label={category}>
                  {templates.filter((entry) => entry.category === category).map((entry) => <option key={entry.id} value={entry.id}>{entry.name}{entry.builtIn ? '' : ' (mine)'}</option>)}
                </optgroup>
              ))}
            </select>
          </label>
          <p className="text-[11px] text-fg-subtle">{template.description}</p>
          <div className="flex flex-wrap gap-1">
            <button type="button" className="app-button app-secondary text-[11px]" onClick={() => setEditingTemplate({ ...template, id: template.builtIn ? `tpl-${Date.now().toString(36)}` : template.id, name: template.builtIn ? `${template.name} (copy)` : template.name, builtIn: false })}>{template.builtIn ? 'Copy & edit' : 'Edit'}</button>
            <button type="button" className="app-button app-secondary text-[11px]" onClick={() => setEditingTemplate({ id: `tpl-${Date.now().toString(36)}`, name: '', description: '', category: 'My templates', content: '' })}>New</button>
            {!template.builtIn && <button type="button" className="app-button app-secondary text-[11px] text-danger" onClick={() => { setCustomTemplates((previous) => previous.filter((entry) => entry.id !== template.id)); update({ templateId: BUILT_IN_TEMPLATES[0].id }); }}>Delete</button>}
            <button type="button" className="app-button app-secondary text-[11px]" onClick={() => templateFileRef.current?.click()} title="Import a template file, including VEO Studio's prompt_templates.json">Import</button>
            <button type="button" className="app-button app-secondary text-[11px]" disabled={!customTemplates.length} onClick={() => downloadText('scriptflow-templates.json', templatesToFile(customTemplates), 'application/json')}>Export mine</button>
            <input ref={templateFileRef} type="file" accept=".json,application/json" hidden onChange={(event) => { void importTemplates(event.target.files?.[0]); event.target.value = ''; }} />
          </div>
          {editingTemplate && (
            <div className="flex flex-col gap-2 rounded-lg border border-accent/30 bg-accent/5 p-2">
              <input className="app-input app-input--compact text-xs" placeholder="Template name" value={editingTemplate.name} onChange={(event) => setEditingTemplate({ ...editingTemplate, name: event.target.value })} aria-label="Template name" />
              <div className="flex gap-1">
                <input className="app-input app-input--compact flex-1 text-xs" placeholder="Category" value={editingTemplate.category} onChange={(event) => setEditingTemplate({ ...editingTemplate, category: event.target.value })} aria-label="Template category" />
                <input className="app-input app-input--compact flex-[2] text-xs" placeholder="Short description" value={editingTemplate.description} onChange={(event) => setEditingTemplate({ ...editingTemplate, description: event.target.value })} aria-label="Template description" />
              </div>
              <textarea className="app-input min-h-[140px] text-xs" placeholder="Instructions to the AI: who it is, the look, the rules, the length." value={editingTemplate.content} onChange={(event) => setEditingTemplate({ ...editingTemplate, content: event.target.value })} aria-label="Template instructions" />
              <div className="flex gap-1">
                <button type="button" className="app-button app-primary text-xs" onClick={() => saveTemplate(editingTemplate)}>Save template</button>
                <button type="button" className="app-button app-secondary text-xs" onClick={() => setEditingTemplate(null)}>Cancel</button>
              </div>
            </div>
          )}
          <label className="flex flex-col gap-1 text-xs text-fg-muted">Keep the same in every scene
            <textarea className="app-input min-h-[70px] text-xs" placeholder="Look, era, palette, main character (e.g. 'a young monk in saffron robes, shaven head'), location…" value={settings.styleNotes} onChange={(event) => update({ styleNotes: event.target.value })} aria-label="Consistency notes" />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-xs text-fg-muted">Frame
              <select className="app-select app-select--compact" value={settings.aspectRatio} onChange={(event) => update({ aspectRatio: event.target.value as Settings['aspectRatio'] })} aria-label="Aspect ratio">
                <option value="16:9">16:9 landscape</option><option value="9:16">9:16 vertical</option><option value="1:1">1:1 square</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-fg-muted">Clip length
              <select className="app-select app-select--compact" value={settings.clipSeconds} onChange={(event) => update({ clipSeconds: Number(event.target.value) })} aria-label="Clip length">
                {[4, 5, 6, 8, 10].map((seconds) => <option key={seconds} value={seconds}>{seconds} s</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-fg-muted">Prompts at once
              <select className="app-select app-select--compact" value={settings.parallel} onChange={(event) => update({ parallel: Number(event.target.value) })} aria-label="Prompts written at once">
                {[1, 2, 3, 4, 5].map((count) => <option key={count} value={count}>{count}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-fg-muted">Clips at once
              <select className="app-select app-select--compact" value={settings.filmParallel} onChange={(event) => update({ filmParallel: Number(event.target.value) })} aria-label="Clips filmed at once">
                {[1, 2, 3, 4].map((count) => <option key={count} value={count}>{count}</option>)}
              </select>
            </label>
          </div>
          <button type="button" className="self-start text-[11px] text-fg-muted underline" onClick={() => setShowRewrite((value) => !value)}>{showRewrite ? 'Hide' : 'Edit'} the “Vary wording” instructions</button>
          {showRewrite && (
            <div className="flex flex-col gap-1">
              <textarea className="app-input min-h-[120px] text-xs" value={settings.rewriteInstructions} onChange={(event) => update({ rewriteInstructions: event.target.value })} aria-label="Rewrite instructions" />
              <button type="button" className="self-start text-[11px] text-fg-muted underline" onClick={() => update({ rewriteInstructions: DEFAULT_REWRITE_INSTRUCTIONS })}>Reset</button>
            </div>
          )}

          <span className={`${labelClass} mt-2`}>4 · Use the scenes</span>
          <button type="button" className="app-button app-secondary justify-center text-xs" disabled={!scenes.some((scene) => scene.videoUrl)} onClick={() => void addFilmedToTimeline()}>Put filmed clips on the Timeline</button>
          <div className="rounded-lg border border-accent/30 bg-accent/5 p-2" data-testid="assemble-panel">
            <div className="flex items-center gap-2">
              <button type="button" className="app-button app-secondary flex-1 justify-center text-xs" disabled={Boolean(busy) || !scenes.length} onClick={() => void assembleRoughCut()}>
                <ClapperboardIcon className="h-3.5 w-3.5" /> Assemble rough cut
              </button>
              <button type="button" className="text-[11px] text-fg-muted underline" onClick={() => setShowAssemble((value) => !value)} aria-expanded={showAssemble}>{showAssemble ? 'Hide options' : 'Options'}</button>
            </div>
            <p className="mt-1 text-[11px] text-fg-subtle">
              {[assemble.clips && 'clips', assemble.voice && 'narration', assemble.subtitles && 'subtitles', assemble.musicId && 'music', assemble.crossFade > 0 && 'cross-fades'].filter(Boolean).join(' + ') || 'nothing ticked'}
              {' '}placed after what is on the Timeline.{assemble.voice && assemble.makeMissingVoice && missingNarration.length ? ` ${missingNarration.length} narration line${missingNarration.length === 1 ? '' : 's'} will be made first.` : ''}
            </p>
            {showAssemble && (
              <div className="mt-2 flex flex-col gap-1 text-xs text-fg-muted">
                <label className="flex items-center gap-2"><input type="checkbox" checked={assemble.clips} onChange={(event) => setAssemble({ ...assemble, clips: event.target.checked })} /> Filmed clips, trimmed or slowed to each scene</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={assemble.voice} onChange={(event) => setAssemble({ ...assemble, voice: event.target.checked })} /> Narration under each scene</label>
                <label className={`ml-5 flex items-center gap-2 ${assemble.voice ? '' : 'opacity-50'}`}><input type="checkbox" disabled={!assemble.voice} checked={assemble.makeMissingVoice} onChange={(event) => setAssemble({ ...assemble, makeMissingVoice: event.target.checked })} /> Make missing narration with {describeCurrentVoice().label}</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={assemble.subtitles} onChange={(event) => setAssemble({ ...assemble, subtitles: event.target.checked })} /> Subtitles from the script text</label>
                <label className="flex flex-col gap-1">Music bed (quiet, under the whole cut)
                  <select className="app-select app-select--compact" value={assemble.musicId} onChange={(event) => setAssemble({ ...assemble, musicId: event.target.value })} aria-label="Music bed">
                    <option value="">None</option>
                    {audioMedia.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </select>
                </label>
                {!audioMedia.length && <span className="text-[11px] text-fg-subtle">Make or import music on the Music page to use it here.</span>}
                <label className="flex flex-col gap-1">Between scenes
                  <select className="app-select app-select--compact" value={assemble.crossFade} onChange={(event) => setAssemble({ ...assemble, crossFade: Number(event.target.value) })} aria-label="Between scenes">
                    <option value={0}>Straight cut</option><option value={0.5}>Cross-fade 0.5 s</option><option value={1}>Cross-fade 1 s</option>
                  </select>
                </label>
              </div>
            )}
          </div>
          <button type="button" className="app-button app-secondary justify-center text-xs" disabled={!withPrompt} onClick={sendToBulkQueue} title="Add every prompt as a row of the Bulk queue (pick models, retry, run many at once)">Send to Bulk queue</button>
          <button type="button" className="app-button app-secondary justify-center text-xs" disabled={!scenes.length} onClick={() => void sendToStoryboard(true)}><ClapperboardIcon className="h-3.5 w-3.5" /> Send to Storyboard (with narration)</button>
          <button type="button" className="app-button app-secondary justify-center text-xs" disabled={!scenes.length} onClick={() => void sendToStoryboard(false)}>Send to Storyboard (pictures only)</button>
          <button type="button" className="app-button app-secondary justify-center text-xs" disabled={!scenes.length} onClick={() => onOpenVoice(scenesToVoiceText(scenes))}><MusicNoteIcon className="h-3.5 w-3.5" /> Voice the narration</button>
          <div className="grid grid-cols-2 gap-1">
            <button type="button" className="app-button app-secondary text-xs" disabled={!withPrompt} onClick={() => void copyPrompts()}>Copy prompts</button>
            <button type="button" className="app-button app-secondary text-xs" disabled={!scenes.length} onClick={() => exportAs('txt')}><ExportIcon className="h-3 w-3" /> .txt</button>
            <button type="button" className="app-button app-secondary text-xs" disabled={!scenes.length} onClick={() => exportAs('numbered')}>Numbered .txt</button>
            <button type="button" className="app-button app-secondary text-xs" disabled={!scenes.length} onClick={() => exportAs('csv')}>.csv</button>
            <button type="button" className="app-button app-secondary text-xs" disabled={!scenes.length} onClick={() => exportAs('json')}>.json</button>
            <button type="button" className="app-button app-secondary text-xs text-danger" disabled={!scenes.length || Boolean(busy)} onClick={() => void confirmAction('Remove every scene and prompt? The script stays.', { title: 'Clear scenes?', confirmLabel: 'Clear', danger: true }).then((ok) => ok && setScenes([]))}>Clear scenes</button>
          </div>
        </section>
      </div>
      {pendingImport && (
        <ScriptImportDialog script={pendingImport} purpose="splitting into scenes"
          onUse={(loaded, summary) => { setScript(loaded); setPendingImport(null); notify(summary, { tone: 'success' }); }}
          onCancel={() => setPendingImport(null)} />
      )}
    </div>
  );
};

export default ScriptFlowWorkspace;
