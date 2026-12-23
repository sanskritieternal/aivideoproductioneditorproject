// Character voices: give each character one voice that every page uses. Lock the voice chosen on the Voice page, make
// a voice from samples of a real person (with ElevenLabs, after saying whose voice it is), or design one from a description
// (ElevenLabs Text to Voice, an AI-made voice that needs no agreement), and compare the voices of all characters side by side.
// The voices can be saved as a file and read into another project (a series keeps its characters across episodes).
// The data is saved with the character (ReferenceItem.voiceProfile).
import { formatDay } from '../utils/formatDay';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { MediaItem, ReferenceItem } from '../types';
import { confirmAction, notify } from '../services/appDialogs';
import {
  checkConsent, describeConsent, describeProfile, keepReference, legacyVoicePatch, lockVoice, profileSettings, profileUnusableReason, withReference, withoutVoice, type CharacterVoiceProfile, type ConsentAnswer,
} from '../services/characterVoice';
import { REFERENCE_MIN_SECONDS, describeReference } from '../services/voiceReference';
import {
  SAMPLE_RATE, SAMPLE_RULES, analyzeSample, encodeWav16, prepareReference, resampleLinear, totalAdvice, type SampleAnalysis, type SampleInput,
} from '../services/voiceSample';
import { decodeAudioFile, decodeMediaItem } from '../services/voiceSampleDecode';
import { ELEVENLABS_KEY_STORAGE, cloneVoiceWithElevenLabs } from '../services/elevenLabsClone';
import { cloneQuestionNote } from '../services/elevenLabsAccount';
import { DESIGN_RULES, checkDescription, createDesignedVoice, designVoicePreviews, previewUrl, type VoicePreview } from '../services/elevenLabsDesign';
import { VOICE_ENGINE_LABELS, bytesToUrl, engineIsPaid, synthesizeVoice, type VoiceEngine, type VoiceSettings } from '../services/voiceStudio';
import { buildVoiceExport, exportFileName, parseVoiceExport, planVoiceImport, resolveVoiceImport, type ImportRow } from '../services/voiceExport';
import { downloadTextFile } from '../utils/fcpxmlExport';
import VoiceConsentCard from './VoiceConsentCard';
import { useDialogFocus } from '../hooks/useDialogFocus';

type Props = {
  references: ReferenceItem[];
  setReferences: React.Dispatch<React.SetStateAction<ReferenceItem[]>>;
  /** The voice currently chosen on the Voice page: what "Lock" pins. */
  settings: VoiceSettings;
  /** Audio and video in the Media Bin, offered as sample sources. */
  mediaItems: MediaItem[];
  /** Keeps the joined sample in the project's Media Bin. */
  onAddMedia: (item: MediaItem) => void;
  initialCharacterId?: string;
  /** Samples to start with, by character id (for example each speaker's lines cut out of a clip that is being dubbed). */
  initialSamples?: Record<string, SampleInput[]>;
  onClose: () => void;
};

type SampleEntry = SampleInput & { id: string; analysis: SampleAnalysis };
type CompareResult = { id: string; name: string; voice: string; url?: string; error?: string };
/** A voice being designed for one character: the words, the text the previews say, and the previews made from them. */
type DesignState = { description: string; text: string; previews: Array<VoicePreview & { url: string }>; spoken: string };

const MAX_SAMPLE_CLIPS = 10;
const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));
const asSettings = (profile: CharacterVoiceProfile): VoiceSettings => ({ ...profileSettings(profile), engine: profile.engine as VoiceEngine });
const hasElevenLabsKey = () => { try { return Boolean(window.localStorage.getItem(ELEVENLABS_KEY_STORAGE)?.trim()); } catch { return false; } };
const heading = 'text-[11px] font-semibold uppercase tracking-wide text-fg-muted';

const CharacterVoicesDialog: React.FC<Props> = ({ references, setReferences, settings, mediaItems, onAddMedia, initialCharacterId, initialSamples, onClose }) => {
  const dialogRef = React.useRef<HTMLDivElement>(null);
  useDialogFocus(dialogRef);
  const characters = useMemo(() => references.filter((reference) => reference.type === 'character'), [references]);
  const [selectedId, setSelectedId] = useState<string | null>(() => initialCharacterId && characters.some((entry) => entry.id === initialCharacterId) ? initialCharacterId : characters[0]?.id ?? null);
  const [samples, setSamples] = useState<Record<string, SampleEntry[]>>(() => Object.fromEntries(Object.entries(initialSamples || {}).map(([id, inputs]) => [
    id,
    inputs.slice(0, MAX_SAMPLE_CLIPS).map((input, index): SampleEntry => ({ ...input, id: `sample-start-${id}-${index}`, analysis: analyzeSample(resampleLinear(input.samples, input.rate, SAMPLE_RATE), SAMPLE_RATE) })),
  ])));
  const [answer, setAnswer] = useState<ConsentAnswer | ''>('');
  const [person, setPerson] = useState('');
  const [testText, setTestText] = useState('');
  const [testClip, setTestClip] = useState<{ id: string; url: string } | null>(null);
  const [compareText, setCompareText] = useState('Good morning. Today we begin.');
  const [compare, setCompare] = useState<CompareResult[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  // Clean voice on the samples before they are joined and sent: low rumble and mains hum out, what was done said in the question.
  const [cleanSamples, setCleanSamples] = useState(true);
  const [design, setDesign] = useState<Record<string, DesignState>>({});
  // Voices read from a file: who each one is for (the character with the same name unless changed), before anything is applied.
  // The Media Bin clip chosen to be kept as the reference voice of the selected character.
  const [referenceClip, setReferenceClip] = useState('');
  const [importRows, setImportRows] = useState<ImportRow[] | null>(null);
  const [importChoices, setImportChoices] = useState<Record<number, string | null>>({});
  const [importSkipped, setImportSkipped] = useState<string[]>([]);
  const importFile = useRef<HTMLInputElement>(null);

  const selected = characters.find((entry) => entry.id === selectedId) || null;
  const list = (selected && samples[selected.id]) || [];
  const keyReady = hasElevenLabsKey();
  const mediaChoices = useMemo(() => mediaItems.filter((item) => item.type === 'audio' || item.type === 'video').slice(0, 80), [mediaItems]);

  useEffect(() => { setAnswer(''); setPerson(''); setTestClip(null); setReferenceClip(''); }, [selectedId]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const patchCharacter = (id: string, patch: (reference: ReferenceItem) => ReferenceItem) =>
    setReferences((previous) => previous.map((reference) => (reference.id === id ? patch(reference) : reference)));

  // ---- the voice
  const lockCurrent = async (character: ReferenceItem) => {
    if ((settings.engine === 'windows' || settings.engine === 'elevenlabs') && !settings.voice.trim()) { notify('Choose a voice on the Voice page first.', { tone: 'info' }); return; }
    const profile = lockVoice(settings);
    if (character.voiceProfile && !(await confirmAction(`${character.name} speaks with ${describeProfile(character.voiceProfile)}. Replace it with ${describeProfile(profile)}?`, { title: 'Replace the locked voice?', confirmLabel: 'Replace' }))) return;
    patchCharacter(character.id, (reference) => ({
      ...reference,
      voiceProfile: keepReference(reference.voiceProfile, profile),
      // The existing ElevenLabs voiceover flows read this field.
      ...legacyVoicePatch(profile),
    }));
    notify(`${character.name} now speaks with ${describeProfile(profile)}.`, { tone: 'success' });
  };
  const clearVoice = async (character: ReferenceItem) => {
    if (!character.voiceProfile) return;
    if (!(await confirmAction(`Remove the locked voice of ${character.name}? Lines will use the voice chosen on the Voice page again. A voice made at ElevenLabs stays in your ElevenLabs account.`, { title: 'Remove the locked voice?', confirmLabel: 'Remove', danger: true }))) return;
    patchCharacter(character.id, (reference) => withoutVoice(reference));
    setTestClip(null);
  };
  /** Keeps the voice of a Media Bin clip as the character's reference: the fingerprint is made on this computer and only it is kept. */
  const keepReferenceFrom = async (character: ReferenceItem) => {
    const profile = character.voiceProfile;
    const item = mediaItems.find((entry) => entry.id === referenceClip);
    if (!profile || !item) return;
    setBusy('reference');
    try {
      const { fetchLocalSpeakerStatus, referenceFromClip } = await import('../services/localSpeaker');
      const status = await fetchLocalSpeakerStatus();
      if (!status) { notify('The reference voice needs the desktop app.', { tone: 'info' }); return; }
      if (!status.installed) { notify('Install the speaker tools first: on the Voice page open "Speaker tools (offline)" and press Install (two small files, free, they run on this computer).', { tone: 'info' }); return; }
      const made = await referenceFromClip(item, item.name);
      if (!('reference' in made)) { notify(made.message, { tone: 'warning' }); return; }
      patchCharacter(character.id, (entry) => (entry.voiceProfile ? { ...entry, voiceProfile: withReference(entry.voiceProfile, made.reference) } : entry));
      setReferenceClip('');
      notify(`The voice of "${item.name}" is kept as the reference of ${character.name}. New lines are checked against it.`, { tone: 'success' });
    } catch (error) {
      notify(errorText(error), { tone: 'warning' });
    } finally {
      setBusy(null);
    }
  };
  const removeReference = (character: ReferenceItem) => {
    if (!character.voiceProfile?.reference) return;
    patchCharacter(character.id, (entry) => (entry.voiceProfile ? { ...entry, voiceProfile: withReference(entry.voiceProfile, null) } : entry));
  };
  const playTest = async (character: ReferenceItem) => {
    const profile = character.voiceProfile;
    if (!profile) return;
    const why = profileUnusableReason(profile);
    if (why) { notify(why, { tone: 'warning' }); return; }
    setBusy('test');
    try {
      const item = await synthesizeVoice(testText.trim() || `Hello, this is ${character.name}. This is how I sound.`, asSettings(profile));
      setTestClip({ id: character.id, url: item.url });
    } catch (error) {
      notify(errorText(error), { tone: 'warning' });
    } finally {
      setBusy(null);
    }
  };

  // ---- voices as a file
  const exportVoices = () => {
    const count = characters.filter((entry) => entry.voiceProfile).length;
    if (!count) { notify('No character has a locked voice yet.', { tone: 'info' }); return; }
    downloadTextFile(exportFileName(), buildVoiceExport(characters), 'application/json');
    notify(`${count} voice${count === 1 ? '' : 's'} saved. The file holds no audio and no keys, but it does hold the name of anyone who agreed to a cloned voice.`, { tone: 'success' });
  };
  const readImport = async (file: File | undefined) => {
    if (!file) return;
    try {
      const parsed = parseVoiceExport(await file.text());
      if (!parsed.entries.length) { notify(parsed.skipped[0] || 'The file has no voices.', { tone: 'info' }); return; }
      setImportRows(planVoiceImport(parsed.entries, characters));
      setImportChoices({});
      setImportSkipped(parsed.skipped);
    } catch (error) {
      notify(errorText(error), { tone: 'warning' });
    }
  };
  const importPlan = importRows ? resolveVoiceImport(importRows, importChoices) : null;
  const applyImport = async () => {
    if (!importRows || !importPlan) return;
    if (importPlan.conflicts.length) { notify('Two voices are set for the same character. Change one of them.', { tone: 'warning' }); return; }
    if (!importPlan.assignments.length) { notify('No voice is set for a character yet. Choose who each voice is for, or cancel.', { tone: 'info' }); return; }
    const replaced = importPlan.assignments.filter((entry) => characters.find((character) => character.id === entry.characterId)?.voiceProfile).length;
    if (replaced && !(await confirmAction(`${replaced} of these characters already ${replaced === 1 ? 'has a voice' : 'have voices'}. The imported ${replaced === 1 ? 'voice replaces it' : 'voices replace them'}.`, { title: 'Replace voices?', confirmLabel: 'Import' }))) return;
    for (const entry of importPlan.assignments) {
      patchCharacter(entry.characterId, (reference) => ({
        ...reference,
        voiceProfile: entry.profile,
        // The existing ElevenLabs voiceover flows read this field.
        ...legacyVoicePatch(entry.profile),
      }));
    }
    notify(`${importPlan.assignments.length} voice${importPlan.assignments.length === 1 ? '' : 's'} imported.`, { tone: 'success' });
    setImportRows(null);
  };

  // ---- a voice designed from a description
  // The character's voice notes (from the character bible) start the description.
  const designFor = (character: ReferenceItem): DesignState => design[character.id] ?? { description: String(character.voiceNotes || '').slice(0, DESIGN_RULES.maxDescription), text: '', previews: [], spoken: '' };
  const patchDesign = (character: ReferenceItem, patch: Partial<DesignState>) => setDesign((previous) => ({ ...previous, [character.id]: { ...designFor(character), ...(previous[character.id] ?? {}), ...patch } }));
  const makePreviews = async (character: ReferenceItem) => {
    const state = designFor(character);
    try { checkDescription(state.description); } catch (error) { notify(errorText(error), { tone: 'warning' }); return; }
    if (!hasElevenLabsKey()) { notify('Add your ElevenLabs key in Settings first.', { tone: 'warning' }); return; }
    if (!(await confirmAction(`The description of the voice of ${character.name} is sent to ElevenLabs, which makes a few voices to listen to. This uses ElevenLabs credits. Nothing is kept in your ElevenLabs account until you choose one.`, { title: 'Make voice previews?', confirmLabel: 'Make previews' }))) return;
    setBusy('design');
    try {
      const result = await designVoicePreviews({ description: state.description, text: state.text });
      patchDesign(character, { previews: result.previews.map((preview) => ({ ...preview, url: previewUrl(preview) })), spoken: result.text });
    } catch (error) {
      notify(errorText(error), { tone: 'warning' });
    } finally {
      setBusy(null);
    }
  };
  const useDesigned = async (character: ReferenceItem, preview: VoicePreview) => {
    const state = designFor(character);
    const consent = checkConsent('synthetic', '');
    const sure = await confirmAction(
      `A voice named "${character.name}" is made in your ElevenLabs account from the preview you chose, and locked as the voice of ${character.name}. It is an AI-made voice, not a real person's.\n\nIt stays in your ElevenLabs account until you delete it there, and it may use your plan's voice allowance.${character.voiceProfile ? `\n\nThis replaces the voice ${character.name} has now (${describeProfile(character.voiceProfile)}).` : ''}`,
      { title: 'Use this voice?', confirmLabel: 'Make the voice' },
    );
    if (!sure) return;
    setBusy('design-create');
    try {
      const description = checkDescription(state.description);
      const voiceId = await createDesignedVoice({ name: character.name, description, generatedVoiceId: preview.generatedVoiceId });
      const profile = lockVoice({ engine: 'elevenlabs', voice: voiceId, rate: 0, pitch: 0, volume: 0 }, { design: { provider: 'elevenlabs', voiceId, description }, consent: consent.consent });
      patchCharacter(character.id, (reference) => ({ ...reference, voiceProfile: keepReference(reference.voiceProfile, profile), elevenLabsVoiceId: voiceId }));
      patchDesign(character, { previews: [] });
      notify(`${character.name} now speaks with a voice designed from the description.`, { tone: 'success' });
    } catch (error) {
      notify(errorText(error), { tone: 'warning' });
    } finally {
      setBusy(null);
    }
  };

  // ---- samples
  const addSample = async (character: ReferenceItem, read: () => Promise<SampleInput>) => {
    if ((samples[character.id] || []).length >= MAX_SAMPLE_CLIPS) { notify(`Use at most ${MAX_SAMPLE_CLIPS} clips.`, { tone: 'info' }); return; }
    try {
      const input = await read();
      const analysis = analyzeSample(resampleLinear(input.samples, input.rate, SAMPLE_RATE), SAMPLE_RATE);
      setSamples((previous) => ({ ...previous, [character.id]: [...(previous[character.id] || []), { ...input, id: `sample-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, analysis }] }));
    } catch (error) {
      notify(errorText(error), { tone: 'warning' });
    }
  };
  const addFiles = async (character: ReferenceItem, files: FileList | null) => {
    if (!files?.length) return;
    setBusy('read');
    for (const file of Array.from(files)) await addSample(character, () => decodeAudioFile(file));
    setBusy(null);
  };
  const addFromMedia = async (character: ReferenceItem, mediaId: string) => {
    const item = mediaItems.find((entry) => entry.id === mediaId);
    if (!item) return;
    setBusy('read');
    await addSample(character, () => decodeMediaItem(item));
    setBusy(null);
  };
  // A sample can be played before it is used: lines cut out of a clip may belong to the wrong speaker, and only listening tells.
  const player = useRef<HTMLAudioElement | null>(null);
  useEffect(() => () => { player.current?.pause(); }, []);
  const playSample = (entry: SampleEntry) => {
    player.current?.pause();
    const url = URL.createObjectURL(new Blob([new Uint8Array(encodeWav16(entry.samples, entry.rate))], { type: 'audio/wav' }));
    const audio = new Audio(url);
    audio.onended = () => URL.revokeObjectURL(url);
    player.current = audio;
    void audio.play().catch(() => notify('This sample could not be played here.', { tone: 'info' }));
  };
  const removeSample = (character: ReferenceItem, id: string) => setSamples((previous) => ({ ...previous, [character.id]: (previous[character.id] || []).filter((entry) => entry.id !== id) }));

  // ---- a voice made from the samples
  const makeVoice = async (character: ReferenceItem) => {
    const consent = checkConsent(answer, person);
    if (!consent.ok) { notify(consent.message || 'Say whose voice this is first.', { tone: 'warning' }); return; }
    if (!hasElevenLabsKey()) { notify('Add your ElevenLabs key in Settings first.', { tone: 'warning' }); return; }
    // A clip marked as refused is left out; the others are tidied, levelled and joined.
    const used = list.filter((entry) => !entry.analysis.refuse);
    const leftOut = list.length - used.length;
    const prepared = prepareReference(used.map(({ name, samples: data, rate }) => ({ name, samples: data, rate })), { tidy: true, clean: cleanSamples });
    if (!prepared.ok || !prepared.wav) { notify(prepared.error || 'The samples could not be prepared.', { tone: 'warning' }); return; }
    // What the ElevenLabs account says about making a voice (plan, free slots): read free, advice only, nothing is added when it cannot be read.
    const accountNote = await cloneQuestionNote();
    const sure = await confirmAction(
      `One audio file of ${Math.round(prepared.seconds)} seconds, made from ${used.length} clip${used.length === 1 ? '' : 's'}${leftOut ? ` (${leftOut} left out because ${leftOut === 1 ? 'it' : 'they'} cannot be used)` : ''}, will be sent to ElevenLabs to make a voice for ${character.name} (${describeConsent(consent.consent)}).${prepared.cleanedNotes?.length ? `\n\nCleaned first: ${prepared.cleanedNotes.join(' ')}` : ''}\n\nThe voice stays in your ElevenLabs account until you delete it there, and it may use your plan's voice allowance.${accountNote ? ` ${accountNote}` : ''}${character.voiceProfile ? `

This replaces the voice ${character.name} has now (${describeProfile(character.voiceProfile)}).` : ''}`,
      { title: 'Send the samples to ElevenLabs?', confirmLabel: 'Make the voice' },
    );
    if (!sure) return;
    setBusy('clone');
    try {
      const result = await cloneVoiceWithElevenLabs({ name: character.name, wav: prepared.wav, description: `Voice of ${character.name}, made with AI Video Production Editor` });
      const profile = lockVoice(
        { engine: 'elevenlabs', voice: result.voiceId, rate: 0, pitch: 0, volume: 0 },
        { clone: { provider: 'elevenlabs', voiceId: result.voiceId, sampleCount: used.length, sampleSeconds: prepared.seconds, requiresVerification: result.requiresVerification, libraryMatch: result.libraryMatch }, consent: consent.consent },
      );
      patchCharacter(character.id, (reference) => ({ ...reference, voiceProfile: keepReference(reference.voiceProfile, profile), elevenLabsVoiceId: result.voiceId }));
      // The joined sample stays with the project, for any engine that can use it later.
      onAddMedia({ id: `voice-sample-${Date.now().toString(36)}`, name: `${character.name} voice sample.wav`, type: 'audio', url: bytesToUrl(prepared.wav, 'audio/wav'), source: 'generated', generatedBy: 'Voice sample (tidied and joined)', duration: prepared.seconds });
      notify(
        result.requiresVerification
          ? `The voice for ${character.name} was made, but ElevenLabs wants it verified before it can speak. Verify it in your ElevenLabs account; until then it is not used.`
          : `${character.name} now speaks with a voice made from the samples.${result.libraryMatch ? ' ElevenLabs says the samples match a protected voice in its library.' : ''}`,
        { tone: result.requiresVerification || result.libraryMatch ? 'warning' : 'success' },
      );
    } catch (error) {
      notify(errorText(error), { tone: 'warning' });
    } finally {
      setBusy(null);
    }
  };

  // ---- compare
  const runCompare = async () => {
    const entries = characters.filter((entry) => entry.voiceProfile && !profileUnusableReason(entry.voiceProfile)).slice(0, 6);
    if (entries.length < 2) { notify('Lock a voice for at least two characters to compare them.', { tone: 'info' }); return; }
    const paid = entries.filter((entry) => engineIsPaid(entry.voiceProfile!.engine as VoiceEngine)).length;
    if (paid > 1 && !(await confirmAction(`${paid} of the ${entries.length} voices use paid engines. Each line uses provider credits.`, { title: 'Compare the voices?', confirmLabel: 'Compare' }))) return;
    setBusy('compare');
    setCompare([]);
    for (const entry of entries) {
      const profile = entry.voiceProfile!;
      try {
        const item = await synthesizeVoice(compareText.trim() || 'Good morning. Today we begin.', asSettings(profile));
        setCompare((previous) => [...previous, { id: entry.id, name: entry.name, voice: describeProfile(profile), url: item.url }]);
      } catch (error) {
        setCompare((previous) => [...previous, { id: entry.id, name: entry.name, voice: describeProfile(profile), error: errorText(error) }]);
      }
    }
    setBusy(null);
  };

  const usableClips = list.filter((entry) => !entry.analysis.refuse);
  const usableCount = usableClips.length;
  // Only clips that can be used count toward the total and its advice.
  const total = usableClips.reduce((sum, entry) => sum + entry.analysis.seconds, 0);
  const advice = totalAdvice(total);
  const lockedCount = characters.filter((entry) => entry.voiceProfile).length;

  return (
    <div ref={dialogRef} className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-label="Character voices"
      onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-fg/10 bg-panel text-fg shadow-xl" data-testid="character-voices-dialog">
        <div className="flex items-center gap-3 border-b border-fg/10 px-4 py-3">
          <div>
            <h2 className="text-base font-semibold leading-tight">Character voices</h2>
            <p className="text-xs text-fg-muted">One voice per character, used by the Voice page for lines that start with their name and for storyboard shots that name them. {lockedCount} of {characters.length} have one.</p>
          </div>
          <div className="ml-auto flex items-center gap-1">
            <button type="button" className="app-button app-secondary text-xs" onClick={exportVoices} disabled={!lockedCount || Boolean(busy)} title="Save the locked voices of all characters as a file, to use them in another project" data-testid="voices-export">Export voices</button>
            <button type="button" className="app-button app-secondary text-xs" onClick={() => importFile.current?.click()} disabled={!characters.length || Boolean(busy)} title="Read voices from a file made by Export voices" data-testid="voices-import">Import voices…</button>
            <input ref={importFile} type="file" accept=".json,application/json" className="sr-only" aria-label="Voices file" data-testid="voices-import-file" onChange={(event) => { void readImport(event.target.files?.[0]); event.target.value = ''; }} />
            <button type="button" className="app-button text-xs" onClick={onClose} disabled={Boolean(busy)} aria-label="Close character voices">Close</button>
          </div>
        </div>
        {importRows && importPlan && (
          <div className="flex max-h-[45vh] flex-col gap-2 overflow-y-auto border-b border-fg/10 bg-fg/5 p-3 text-xs" data-testid="import-panel">
            <div className="flex items-center gap-2"><span className={heading}>Voices in the file ({importRows.length})</span><span className="text-fg-subtle">Each goes to the character with the same name; choose another or skip it.</span></div>
            <ul className="flex flex-col gap-1" aria-label="Voices to import">
              {importRows.map((row, index) => {
                const target = Object.prototype.hasOwnProperty.call(importChoices, index) ? importChoices[index] : row.matchId;
                const current = characters.find((character) => character.id === target);
                const conflict = importPlan.conflicts.includes(index);
                return (
                  <li key={index} className={`rounded-lg border p-2 ${conflict ? 'border-danger/40' : 'border-fg/10'}`} data-testid="import-row">
                    <div className="flex flex-wrap items-center gap-2">
                      <strong className="min-w-[100px]">{row.entry.name}</strong>
                      <span className="text-fg-muted">{describeProfile(row.entry.profile)}{row.entry.profile.consent ? ` · ${describeConsent(row.entry.profile.consent)}` : ''}</span>
                      <select className="app-select app-select--compact ml-auto text-[11px]" value={target ?? ''} onChange={(event) => setImportChoices((previous) => ({ ...previous, [index]: event.target.value || null }))} aria-label={`Character for ${row.entry.name}`} data-testid="import-target">
                        <option value="">{row.ambiguous ? 'Several characters have this name: choose' : 'No character with this name: skip'}</option>
                        {characters.map((character) => <option key={character.id} value={character.id}>{character.name}</option>)}
                      </select>
                    </div>
                    {current?.voiceProfile && <div className="mt-1 text-warn">{current.name} has {describeProfile(current.voiceProfile)} now: it is replaced.</div>}
                    {conflict && <div className="mt-1 text-danger">Another voice is set for {current?.name}: change one.</div>}
                    {row.notes.map((note) => <div key={note} className="mt-1 text-fg-subtle">{note}</div>)}
                  </li>
                );
              })}
            </ul>
            {importSkipped.length > 0 && <ul className="text-[11px] text-warn" aria-label="Voices left out">{importSkipped.map((line) => <li key={line}>{line}</li>)}</ul>}
            <div className="flex items-center gap-2">
              <button type="button" className="app-button text-xs" disabled={!importPlan.assignments.length || importPlan.conflicts.length > 0} onClick={() => void applyImport()} data-testid="import-apply">Import {importPlan.assignments.length} voice{importPlan.assignments.length === 1 ? '' : 's'}</button>
              <button type="button" className="app-button text-xs" onClick={() => setImportRows(null)}>Cancel</button>
            </div>
          </div>
        )}

        {!characters.length ? (
          <p className="p-6 text-sm text-fg-muted" data-testid="no-characters">This project has no characters yet. Add characters in the Project Hub, then give each one a voice here.</p>
        ) : (
          <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden md:grid-cols-[220px_1fr]">
            <ul className="flex max-h-48 flex-col gap-1 overflow-y-auto border-b border-fg/10 p-2 md:max-h-none md:border-b-0 md:border-r" aria-label="Characters">
              {characters.map((character) => (
                <li key={character.id}>
                  <button type="button" className={`flex w-full flex-col rounded-lg border px-2 py-1.5 text-left text-xs ${character.id === selectedId ? 'border-accent/40 bg-accent/10' : 'border-transparent hover:bg-fg/5'}`} onClick={() => setSelectedId(character.id)} data-testid="character-row">
                    <span className="truncate font-medium">{character.name}</span>
                    <span className={`truncate text-[10px] ${character.voiceProfile ? (profileUnusableReason(character.voiceProfile) ? 'text-warn' : 'text-success') : 'text-fg-subtle'}`}>
                      {character.voiceProfile ? describeProfile(character.voiceProfile) : 'No voice yet'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>

            <div className="flex min-h-0 flex-col gap-4 overflow-y-auto p-4">
              {selected && (
                <>
                  <section className="flex flex-col gap-2" aria-label="Voice">
                    <span className={heading}>Voice of {selected.name}</span>
                    {selected.voiceProfile ? (
                      <div className="flex flex-col gap-2 rounded-lg border border-fg/10 p-2 text-xs" data-testid="locked-voice">
                        <div><strong>{describeProfile(selected.voiceProfile)}</strong>{selected.voiceProfile.clone && <span className="ml-2 text-fg-muted">made from {selected.voiceProfile.clone.sampleCount} clip{selected.voiceProfile.clone.sampleCount === 1 ? '' : 's'} ({Math.round(selected.voiceProfile.clone.sampleSeconds)} s)</span>}{selected.voiceProfile.design && <span className="ml-2 text-fg-muted" title={selected.voiceProfile.design.description} data-testid="designed-from">designed from “{selected.voiceProfile.design.description.slice(0, 80)}{selected.voiceProfile.design.description.length > 80 ? '…' : ''}”</span>}</div>
                        <div className="text-[11px] text-fg-subtle">Locked {formatDay(selected.voiceProfile.lockedAt)}{selected.voiceProfile.consent ? ` · ${describeConsent(selected.voiceProfile.consent)}` : ''}</div>
                        {profileUnusableReason(selected.voiceProfile) && <div className="rounded bg-warn/10 px-2 py-1 text-warn" role="status">{profileUnusableReason(selected.voiceProfile)}</div>}
                        {selected.voiceProfile.clone?.libraryMatch && <div className="rounded bg-warn/10 px-2 py-1 text-warn" role="status">ElevenLabs says the samples match a protected voice in its library.</div>}
                        <div className="flex flex-wrap gap-1">
                          <input className="app-input app-input--compact min-w-[160px] flex-1 text-xs" placeholder={`Hello, this is ${selected.name}. This is how I sound.`} value={testText} onChange={(event) => setTestText(event.target.value)} aria-label="Test line" />
                          <button type="button" className="app-button app-secondary text-[11px]" disabled={Boolean(busy)} onClick={() => void playTest(selected)} data-testid="character-test">{busy === 'test' ? 'Speaking…' : 'Play test line'}</button>
                          <button type="button" className="app-button app-secondary text-[11px]" disabled={Boolean(busy)} onClick={() => void lockCurrent(selected)} data-testid="character-relock">Replace with the Voice page voice</button>
                          <button type="button" className="app-button text-[11px]" disabled={Boolean(busy)} onClick={() => void clearVoice(selected)}>Remove</button>
                        </div>
                        {testClip?.id === selected.id && <audio controls src={testClip.url} className="h-8 w-full" preload="metadata" data-testid="character-test-audio" />}
                        <div className="flex flex-col gap-1 border-t border-fg/10 pt-2" data-testid="character-reference">
                          <div><strong>Reference voice</strong>{' '}<span className="text-fg-muted" data-testid="character-reference-state">{selected.voiceProfile.reference ? describeReference(selected.voiceProfile.reference) : 'none kept'}</span></div>
                          <p className="text-[11px] text-fg-subtle">
                            Keep a clip of {selected.name} sounding the way they should (at least {REFERENCE_MIN_SECONDS} s of speech). New lines are compared with it on this computer, free and offline, and the tools stop a line that sounds like a different voice before it goes on the Timeline.
                            Only the fingerprint of the voice is kept with the character, never the clip. It needs the speaker tools (Voice page).
                          </p>
                          <div className="flex flex-wrap gap-1">
                            <select className="app-select app-select--compact min-w-[160px] flex-1 text-[11px]" value={referenceClip} onChange={(event) => setReferenceClip(event.target.value)} aria-label="Clip to keep as the reference voice" data-testid="reference-clip">
                              <option value="">Choose a clip from the Media Bin…</option>
                              {mediaChoices.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                            </select>
                            <button type="button" className="app-button app-secondary text-[11px]" disabled={!referenceClip || Boolean(busy)} onClick={() => void keepReferenceFrom(selected)} data-testid="reference-keep">{busy === 'reference' ? 'Working…' : selected.voiceProfile.reference ? 'Replace the reference' : 'Keep as the reference'}</button>
                            {selected.voiceProfile.reference && <button type="button" className="app-button text-[11px]" disabled={Boolean(busy)} onClick={() => removeReference(selected)} data-testid="reference-remove">Remove the reference</button>}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-2 rounded-lg border border-dashed border-fg/15 p-2 text-xs">
                        <p className="text-fg-muted">No voice yet. Choose a voice on the Voice page, then lock it for {selected.name}.</p>
                        <div>
                          <button type="button" className="app-button app-secondary text-[11px]" disabled={Boolean(busy)} onClick={() => void lockCurrent(selected)} data-testid="character-lock">
                            Lock {VOICE_ENGINE_LABELS[settings.engine]}{settings.voice ? ` · ${settings.voice}` : ''} for {selected.name}
                          </button>
                        </div>
                      </div>
                    )}
                  </section>

                  <section className="flex flex-col gap-2" aria-label="Design a voice from a description">
                    <span className={heading}>Design a voice from a description</span>
                    {!keyReady ? (
                      <p className="rounded-lg bg-fg/5 p-2 text-xs text-fg-muted" data-testid="design-unavailable">Needs an ElevenLabs key: add it in Settings to design a voice from a description.</p>
                    ) : (
                      <>
                        <p className="text-[11px] text-fg-subtle">For a character with no recording to copy: describe the voice in words and ElevenLabs makes a few voices to listen to. It is an AI-made voice, not a real person's, so there is no one to ask.{selected.voiceNotes && !design[selected.id] ? ' Started from the voice notes of this character.' : ''}</p>
                        <textarea className="app-input min-h-[64px] w-full resize-y text-xs" placeholder="For example: a warm woman in her sixties with a soft Indian English accent, speaking slowly like a storyteller." value={designFor(selected).description} onChange={(event) => patchDesign(selected, { description: event.target.value })} aria-label="Describe the voice" data-testid="design-description" />
                        <div className="text-[11px] text-fg-subtle">{designFor(selected).description.trim().length} characters ({DESIGN_RULES.minDescription} to {DESIGN_RULES.maxDescription})</div>
                        <textarea className="app-input min-h-[44px] w-full resize-y text-xs" placeholder={`Optional: the words the previews say, ${DESIGN_RULES.minText} to ${DESIGN_RULES.maxText} characters, in the language you want to hear. Empty: ElevenLabs writes one.`} value={designFor(selected).text} onChange={(event) => patchDesign(selected, { text: event.target.value })} aria-label="Text the previews say" data-testid="design-text" />
                        <div className="flex flex-wrap items-center gap-2">
                          <button type="button" className="app-button text-xs" disabled={Boolean(busy)} onClick={() => void makePreviews(selected)} data-testid="design-make">{busy === 'design' ? 'Making previews…' : 'Make previews'}</button>
                          <span className="text-[11px] text-fg-subtle">Uses ElevenLabs credits. Nothing stays in your account until you choose a voice.</span>
                        </div>
                        {designFor(selected).previews.length > 0 && (
                          <ul className="flex flex-col gap-1" aria-label="Voice previews">
                            {designFor(selected).previews.map((preview, index) => (
                              <li key={preview.generatedVoiceId} className="flex flex-wrap items-center gap-2 rounded-lg border border-fg/10 p-2 text-xs" data-testid="design-preview">
                                <span className="font-medium">Voice {index + 1}</span>
                                <audio controls src={preview.url} className="h-8 min-w-[180px] flex-1" preload="metadata" />
                                <button type="button" className="app-button text-[11px]" disabled={Boolean(busy)} onClick={() => void useDesigned(selected, preview)} data-testid="design-use">{busy === 'design-create' ? 'Making the voice…' : 'Use this voice'}</button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </>
                    )}
                  </section>

                  <section className="flex flex-col gap-2" aria-label="Make a voice from samples">
                    <span className={heading}>Make a voice from samples</span>
                    {!keyReady ? (
                      <p className="rounded-lg bg-fg/5 p-2 text-xs text-fg-muted" data-testid="clone-unavailable">
                        Needs a voice model. Add your ElevenLabs key in Settings to make a voice from samples with ElevenLabs. A model that runs on your own computer can be added later (see Voice models on the Custom server tab).
                      </p>
                    ) : (
                      <>
                        <p className="text-[11px] text-fg-subtle">{SAMPLE_RULES.minSeconds}–{SAMPLE_RULES.maxSeconds} seconds per clip, {SAMPLE_RULES.maxTotalSeconds} seconds in all. Clear speech of one person, no music. The clips are tidied and levelled, then sent to ElevenLabs as one file.</p>
                        <div className="flex flex-wrap items-center gap-1">
                          <label className="app-button app-secondary cursor-pointer text-[11px]">
                            Add audio files…
                            <input type="file" accept="audio/*,video/*" multiple className="sr-only" aria-label="Add audio files" onChange={(event) => { void addFiles(selected, event.target.files); event.target.value = ''; }} />
                          </label>
                          {mediaChoices.length > 0 && (
                            <select className="app-select app-select--compact text-[11px]" value="" onChange={(event) => { if (event.target.value) void addFromMedia(selected, event.target.value); }} aria-label="Add a clip from Media">
                              <option value="">Add from Media…</option>
                              {mediaChoices.map((item) => <option key={item.id} value={item.id}>{item.name}{item.duration ? ` (${item.duration.toFixed(0)} s)` : ''}</option>)}
                            </select>
                          )}
                          {busy === 'read' && <span className="text-[11px] text-fg-muted" role="status">Reading…</span>}
                        </div>
                        <ul className="flex flex-col gap-1" aria-label="Sample clips">
                          {list.map((entry) => (
                            <li key={entry.id} className="rounded-lg border border-fg/10 p-2 text-xs" data-testid="sample-row">
                              <div className="flex items-center gap-2">
                                <span className="min-w-0 flex-1 truncate font-medium" title={entry.name}>{entry.name}</span>
                                <span className="shrink-0 tabular-nums text-fg-muted">{entry.analysis.seconds.toFixed(1)} s</span>
                                <button type="button" className="app-button text-[11px]" onClick={() => playSample(entry)} aria-label={`Play ${entry.name}`} data-testid="sample-play">Play</button>
                                <button type="button" className="app-button text-[11px]" onClick={() => removeSample(selected, entry.id)} aria-label={`Remove ${entry.name}`}>Remove</button>
                              </div>
                              {entry.analysis.tips.length > 0 && (
                                <ul className="mt-1 flex flex-col gap-0.5">
                                  {entry.analysis.problems.map((problem, index) => (
                                    <li key={problem} className={`text-[11px] ${entry.analysis.refuse === problem ? 'text-danger' : 'text-warn'}`} data-testid="sample-tip">{entry.analysis.tips[index]}</li>
                                  ))}
                                </ul>
                              )}
                            </li>
                          ))}
                          {!list.length && <li className="text-[11px] text-fg-subtle">No clips yet.</li>}
                        </ul>
                        {list.length > 0 && <p className="text-[11px] text-fg-muted" data-testid="sample-total">{usableCount} of {list.length} clip{list.length === 1 ? '' : 's'} usable, {Math.round(total)} s in all.{usableCount < list.length ? ' Clips marked in red are left out.' : ''}{advice ? ` ${advice}` : ''}</p>}
                        <VoiceConsentCard answer={answer} person={person} onAnswer={setAnswer} onPerson={setPerson} />
                        <div className="flex flex-wrap items-center gap-2">
                          <button type="button" className="app-button text-xs" disabled={Boolean(busy) || usableCount === 0 || answer === '' || answer === 'not-agreed'} onClick={() => void makeVoice(selected)} data-testid="make-voice">
                            {busy === 'clone' ? 'Making the voice…' : 'Make the voice with ElevenLabs'}
                          </button>
                          <label className="flex items-center gap-1 text-[11px] text-fg-muted" title="Takes out low rumble (a high-pass at 80 Hz) and mains hum at 50 or 60 Hz before the clips are joined. It does not remove noise or change the voice.">
                            <input type="checkbox" checked={cleanSamples} onChange={(event) => setCleanSamples(event.target.checked)} aria-label="Clean the samples first" data-testid="clean-samples" />
                            Clean the samples first (rumble, mains hum)
                          </label>
                          <span className="text-[11px] text-fg-subtle">Uses your ElevenLabs plan. To remove the voice later, delete it in your ElevenLabs account.</span>
                        </div>
                      </>
                    )}
                  </section>
                </>
              )}

              <section className="flex flex-col gap-2" aria-label="Compare voices">
                <span className={heading}>Compare the voices</span>
                <div className="flex flex-wrap gap-1">
                  <input className="app-input app-input--compact min-w-[200px] flex-1 text-xs" value={compareText} onChange={(event) => setCompareText(event.target.value)} aria-label="Line to compare" />
                  <button type="button" className="app-button app-secondary text-[11px]" disabled={Boolean(busy)} onClick={() => void runCompare()} data-testid="compare-voices">{busy === 'compare' ? 'Speaking…' : 'Speak it in every locked voice'}</button>
                </div>
                {compare.length > 0 && (
                  <ul className="grid gap-2 sm:grid-cols-2" aria-label="Compared voices">
                    {compare.map((entry) => (
                      <li key={entry.id} className="rounded-lg border border-fg/10 p-2 text-xs" data-testid="compare-result">
                        <div className="font-medium">{entry.name}</div>
                        <div className="text-[10px] text-fg-subtle">{entry.voice}</div>
                        {entry.url ? <audio controls src={entry.url} className="mt-1 h-8 w-full" preload="metadata" /> : <div className="mt-1 text-danger">{entry.error}</div>}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default CharacterVoicesDialog;
