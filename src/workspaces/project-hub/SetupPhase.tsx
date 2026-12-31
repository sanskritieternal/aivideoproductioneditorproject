import React, { useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { needsNoLimitConfirm } from '../../services/runStatus';
import type { ReferenceItem, ShotPrompt, StoryBible } from '../../types';
import CharacterVoicePicker from '../../components/CharacterVoicePicker';
import { isNarratorVoice, narratorFromProfile, narratorOwnProfile } from '../../services/narratorVoice';
import { WORD_RULE_MODES } from '../../services/wordRules';
import { SCRIPT_LANGUAGES } from '../../services/narratorSuggestion';
import { listedBatchCost } from '../../services/batchEstimate';
import { describePlan, planLongShot } from '../../services/longShotChain';
import { SearchSelect } from '../../components/SearchSelect';
import type { SearchOption } from '../../components/searchSelectModel';
import { MusicSourceSelect, confirmMusicSource } from '../../components/MusicSourcePanel';
import { useGenerationLanes } from '../../hooks/useGenerationLanes';
import { GENERATION_LANES_MAX, GENERATION_LANES_MIN, getProjectLanes, hasOwnGenerationLanes, hasProjectLanes, setGenerationLanes, setProjectLane, subscribeGenerationLanes } from '../../services/generationLanes';
import { getSpendSettings, projectSpent, setSpendSettings } from '../../services/spendGuard';
import { fitResolution, resolutionChoices } from '../../config/videoResolutions';
import { videoResolutionSpecForEngine } from '../../services/videoResolutionForEngine';
import { isModelOptionVisible } from '../../services/modelPrefs';
import { MUSIC_SOURCES, changePlaceClips, changeProjectMusicSource, getProjectMusicSources, subscribeMusicSources } from '../../services/musicSource';
import { VOICE_SOURCES, VOICE_SOURCE_HINTS, VOICE_SOURCE_LABELS } from '../../services/videoNarrationPrompt';
import { DIALOGUE_VOICES, DIALOGUE_VOICE_HINTS, DIALOGUE_VOICE_LABELS } from '../../services/dialogueRoute';
import { VISION_REVIEW_MODELS, describeVisionReviewSelection, optionValueToSelection, selectionToOptionValue, writeVisionReviewDefault, type VisionReviewSelection } from '../../services/visionReviewChoice';
import { RANKING_MODELS, describeRankingSelection, rankingOptionValueToSelection, rankingSelectionToOptionValue, writeRankingDefault, type RankingSelection } from '../../services/rankingChoice';
import { describeFilmLook } from '../../services/filmLook';
import { parseProjectPackage, type PackageFile } from '../../services/projectPackage';
import { confirmAction, notify } from '../../services/appDialogs';
import { projectPictures, type FinalPictureSize } from '../../services/pictureSizing';
import {
    AUTONOMOUS_STEPS, EXPORT_TARGETS, IMAGE_SIZES, PAUSE_LABELS, PRESET_LABELS, SETUP_FIELD_LABELS,
    describeLength, extractSetupFromPackage, getExportTarget, isImageSize, matchPreset, pickCopyableValues, planImport, readMyDefaults, readPresets, resetPreset,
    rowValue, saveMyDefaults, savePreset, summarizeImport, updateImportRow,
    type EditablePresetId, type ExportTargetId, type ImportMode, type LimitHitMode, type PauseMode, type PresetValues, type ProjectSetupPrefs, type QualityPresetId, type RunMode, type SetupField, type SetupFlags, type SetupValues,
} from '../../services/projectSetup';
import { isFilmingVideoModel, isMarketingImageModel, isReferenceImageModel, listProjectHubUiPrefScopes } from './hubPrefs';
import { ASPECT_RATIO_VALUES, formatCinemascopeLabel, type AspectRatioOption } from './aspectRatio';
import { filmingModelOptions, referenceModelOptions } from './modelCatalogs';
import type { ProductionPhase } from './phases';
import { applySetupValues } from './setupApply';
import { FilmTextChoice } from './FilmTextChoice';

type Setter<T> = React.Dispatch<React.SetStateAction<T>>;

export type SetupPhaseProps = {
    projectPath: string | null | undefined;
    storyBible: StoryBible;
    updateBible: (patch: Partial<StoryBible>) => void;
    references: ReferenceItem[];
    shotPrompts: ShotPrompt[];
    hasScript: boolean;
    uiPrefsScope: string;
    setActivePhase: (phase: ProductionPhase) => void;
    referenceImageModel: string; setReferenceImageModel: (id: any) => void;
    marketingImageModel: string; setMarketingImageModel: (id: any) => void;
    videoModel: string; setVideoModel: (id: any) => void;
    imageSize: '1K' | '2K' | '4K'; setImageSize: Setter<'1K' | '2K' | '4K'>;
    referenceAspectRatio: AspectRatioOption; setReferenceAspectRatio: Setter<AspectRatioOption>;
    videoDurationSeconds: number; setVideoDurationSeconds: Setter<number>;
    /** Called when an import (package, my defaults, another project) sets the seconds, so a format change with it does not put the format's length back. */
    onSecondsImported?: () => void;
    getVideoDurationConfig: (model: any) => { supported: boolean; options: number[]; fallback: number };
    visualStyle: string; setVisualStyle: Setter<string>;
    useGeminiContextMemory: boolean; setUseGeminiContextMemory: Setter<boolean>;
    useStoryboardContinuityAutoRefine: boolean; setUseStoryboardContinuityAutoRefine: Setter<boolean>;
    useFilmingContinuityAutoRefine: boolean; setUseFilmingContinuityAutoRefine: Setter<boolean>;
    visionReviewSelection: VisionReviewSelection; setVisionReviewSelection: Setter<VisionReviewSelection>; visionReviewDefault: VisionReviewSelection; setVisionReviewDefault: Setter<VisionReviewSelection>;
    rankingSelection: RankingSelection; setRankingSelection: Setter<RankingSelection>; rankingDefault: RankingSelection; setRankingDefault: Setter<RankingSelection>;
    /** The values a brand-new project starts with, so "fill empty fields only" can tell an untouched field from a chosen one. */
    builtInValues: SetupValues;
    setupPrefs: ProjectSetupPrefs;
    updateSetupPrefs: (patch: ProjectSetupPrefs) => void;
    /** Starts the Autonomous run for this project. Absent where the hub cannot start one. */
    onRunAutonomous?: (paths: string[]) => void;
    /** Shrinks every picture of the project to SD or HD; resolves with how many pictures changed. */
    onShrinkPictures?: (target: 'SD' | 'HD') => Promise<number>;
    onSendPicturesToUpscale?: (pictures: Array<{ name: string; url: string }>) => void;
    autonomousLocked?: boolean;
    /** Opens the Projects page, where an Autonomous run shows its progress and its Pause, Resume and Stop. */
    onOpenProjects?: () => void;
};

const READABLE = /\.(md|markdown|txt|fountain)$/i;
const MAX_FILE_BYTES = 5 * 1024 * 1024;

const Seg: React.FC<{ value: string; options: Array<{ id: string; label: string; disabled?: boolean; title?: string }>; onChange: (id: string) => void; ariaLabel: string }> = ({ value, options, onChange, ariaLabel }) => (
    <div className="toolbar-segmented flex-wrap" role="group" aria-label={ariaLabel}>
        {options.map((option) => (
            <button
                key={option.id}
                type="button"
                disabled={option.disabled}
                title={option.title}
                aria-pressed={option.id === value}
                className={`toolbar-segmented__item whitespace-nowrap ${option.id === value ? 'toolbar-segmented__item--active' : ''} ${option.disabled ? 'opacity-40 cursor-not-allowed line-through' : ''}`}
                onClick={() => { if (!option.disabled) onChange(option.id); }}
            >
                {option.label}
            </button>
        ))}
    </div>
);

const Toggle: React.FC<{ on: boolean; onChange: (next: boolean) => void; label: string }> = ({ on, onChange, label }) => (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className="app-toggle" />
);

const Linked: React.FC<{ where: string }> = ({ where }) => <span className="text-[10px] px-2 py-0.5 rounded-full border border-accent/40 text-accent whitespace-nowrap" title="The same value is on this page. Change it in either place.">linked: {where}</span>;

const Row: React.FC<{ label: string; sub?: string; first?: boolean; children: React.ReactNode; id?: string }> = ({ label, sub, first, children, id }) => (
    <div className={`grid grid-cols-1 md:grid-cols-[210px_1fr] gap-2 md:gap-3 py-2.5 items-center ${first ? '' : 'border-t border-line/70'}`} data-automation-id={id}>
        <div className="text-xs font-bold text-fg md:self-start md:pt-1.5">{label}{sub && <span className="block text-[10px] font-normal text-fg-muted">{sub}</span>}</div>
        <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
);

const Card: React.FC<{ title: string; hint?: string; children: React.ReactNode; id: string }> = ({ title, hint, children, id }) => (
    <section className="bg-card border border-line rounded-xl p-4" data-automation-id={id}>
        <h3 className="text-sm font-bold text-fg">{title}</h3>
        {hint && <p className="text-[11px] text-fg-muted mb-2">{hint}</p>}
        {children}
    </section>
);

const NumberLane: React.FC<{ kind: 'image' | 'video'; label: string; sub: string; linked: string }> = ({ kind, label, sub, linked }) => {
    const [value, setValue] = useGenerationLanes(kind);
    // The project's own numbers can change without the number changing (the box is ticked at the same value), so watch them too.
    useSyncExternalStore(subscribeGenerationLanes, () => JSON.stringify(getProjectLanes()), () => JSON.stringify(getProjectLanes()));
    return (
        <Row label={label} sub={sub} id={`setup.lanes.${kind}`}>
            <input type="range" min={GENERATION_LANES_MIN} max={GENERATION_LANES_MAX} value={value} aria-label={`${label} (slider)`} onChange={(event) => setValue(Number(event.target.value))} className="w-44" />
            <input type="number" className="app-input text-xs" style={{ width: '5rem' }} min={GENERATION_LANES_MIN} max={GENERATION_LANES_MAX} value={value} aria-label={label} onChange={(event) => { if (event.target.value !== '') setValue(Number(event.target.value)); }} />
            <Linked where={linked} />
            <label className="flex items-center gap-1 text-[10px] text-fg-muted" title="Use this number only while this project is open. Other projects keep the number of your account.">
                <input type="checkbox" checked={hasProjectLanes(kind)} onChange={(event) => setProjectLane(kind, event.target.checked ? value : null)} aria-label={`${label}: only for this project`} />
                only for this project
            </label>
            {!hasProjectLanes(kind) && !hasOwnGenerationLanes(kind) && <span className="text-[10px] text-fg-muted">follows the shared number</span>}
        </Row>
    );
};

const asOptions = (list: Array<{ id: string; label: string; provider: string; goodFor?: string; badge?: string }>, keep: (id: string) => boolean): SearchOption[] =>
    list.filter((option) => keep(option.id)).map((option) => ({ id: option.id, label: option.label, group: option.provider, hint: option.goodFor, badge: option.badge }));

export const SetupPhase: React.FC<SetupPhaseProps> = (props) => {
    const {
        projectPath, storyBible, updateBible, references, shotPrompts, hasScript, uiPrefsScope, setActivePhase, onShrinkPictures, onSendPicturesToUpscale,
        referenceImageModel, setReferenceImageModel, marketingImageModel, setMarketingImageModel, videoModel, setVideoModel,
        imageSize, setImageSize, referenceAspectRatio, setReferenceAspectRatio, videoDurationSeconds, setVideoDurationSeconds, onSecondsImported, getVideoDurationConfig,
        visualStyle, setVisualStyle, useGeminiContextMemory, setUseGeminiContextMemory, useStoryboardContinuityAutoRefine, setUseStoryboardContinuityAutoRefine,
        useFilmingContinuityAutoRefine, setUseFilmingContinuityAutoRefine, visionReviewSelection, setVisionReviewSelection, visionReviewDefault, setVisionReviewDefault,
        rankingSelection, setRankingSelection, rankingDefault, setRankingDefault, builtInValues, setupPrefs, updateSetupPrefs, onRunAutonomous, autonomousLocked, onOpenProjects,
    } = props;

    const folderInput = useRef<HTMLInputElement | null>(null);
    const filesInput = useRef<HTMLInputElement | null>(null);
    const [importMode, setImportMode] = useState<ImportMode>('fill-empty');
    const [finalBusy, setFinalBusy] = useState(false);
    const [finalNote, setFinalNote] = useState('');
    const allPictures = useMemo(() => projectPictures(references, shotPrompts), [references, shotPrompts]);
    const [dragging, setDragging] = useState(false);
    const [importBusy, setImportBusy] = useState(false);
    const [presets, setPresets] = useState(() => readPresets());
    const [spend, setSpend] = useState(() => getSpendSettings());
    const [customSeconds, setCustomSeconds] = useState<string>('');
    const [copyFrom, setCopyFrom] = useState('');
    const [pictureLanes] = useGenerationLanes('image');
    const music = JSON.parse(useSyncExternalStore((cb) => subscribeMusicSources(() => cb()), () => JSON.stringify(getProjectMusicSources()), () => JSON.stringify(getProjectMusicSources()))) as ReturnType<typeof getProjectMusicSources>;

    const runMode: RunMode = setupPrefs.runMode || 'manual';
    const pauseMode: PauseMode = setupPrefs.pauseMode || 'step';
    const durationConfig = getVideoDurationConfig(videoModel);
    const length = describeLength(durationConfig, videoDurationSeconds);
    const resolutionSpec = videoResolutionSpecForEngine(videoModel);

    const pictureOptions = useMemo(() => asOptions(referenceModelOptions(), (id) => isModelOptionVisible(id, 'project-hub', referenceImageModel)), [referenceImageModel]);
    const marketingOptions = useMemo(() => asOptions(referenceModelOptions(), (id) => isModelOptionVisible(id, 'project-hub', marketingImageModel)), [marketingImageModel]);
    const videoOptions = useMemo(() => asOptions(filmingModelOptions(), (id) => isModelOptionVisible(id, 'project-hub', videoModel)), [videoModel]);

    // The same values the pipeline pages hold, gathered for import, defaults and presets.
    const current = (): SetupValues => ({
        referenceImageModel, marketingImageModel, videoModel, imageSize, videoResolution: storyBible.videoResolution, videoSeconds: videoDurationSeconds,
        aspectRatio: referenceAspectRatio, visualStyle: visualStyle || undefined,
    });
    const flags = (): SetupFlags => ({ contextMemory: useGeminiContextMemory, storyboardAutoRefine: useStoryboardContinuityAutoRefine, filmingAutoRefine: useFilmingContinuityAutoRefine });

    const applyValues = (values: SetupValues) => { if (typeof values.videoSeconds === 'number') onSecondsImported?.(); return applySetupValues(values, { setReferenceImageModel, setMarketingImageModel, setVideoModel, setImageSize, updateBible, setVideoDurationSeconds, setReferenceAspectRatio, setVisualStyle }); };
    const applyFlags = (next: SetupFlags) => {
        if (typeof next.contextMemory === 'boolean') setUseGeminiContextMemory(next.contextMemory);
        if (typeof next.storyboardAutoRefine === 'boolean') setUseStoryboardContinuityAutoRefine(next.storyboardAutoRefine);
        if (typeof next.filmingAutoRefine === 'boolean') setUseFilmingContinuityAutoRefine(next.filmingAutoRefine);
    };
    /** Clearing a value (a revert to "nothing") sets the field back to the app's own start value. */
    const applyOrClear = (field: SetupField, value: string | number | undefined) => {
        if (value === undefined) {
            if (field === 'videoResolution') updateBible({ videoResolution: undefined });
            else applyValues({ [field]: builtInValues[field] } as SetupValues);
            return;
        }
        applyValues({ [field]: value } as SetupValues);
    };

    // ---- presets and export targets ----
    const presetNow = (): PresetValues => ({ imageSize, videoResolution: storyBible.videoResolution || '1080p', contextMemory: useGeminiContextMemory, storyboardAutoRefine: useStoryboardContinuityAutoRefine, filmingAutoRefine: useFilmingContinuityAutoRefine });
    const activePreset: QualityPresetId = matchPreset(presetNow(), presets);
    const choosePreset = (id: QualityPresetId) => {
        updateSetupPrefs({ qualityPreset: id });
        if (id === 'custom') return;
        const preset = presets[id];
        applyValues({ imageSize: preset.imageSize, videoResolution: preset.videoResolution });
        applyFlags({ contextMemory: preset.contextMemory, storyboardAutoRefine: preset.storyboardAutoRefine, filmingAutoRefine: preset.filmingAutoRefine });
    };
    const chooseTarget = (id: ExportTargetId) => {
        updateSetupPrefs({ exportTarget: id });
        const target = getExportTarget(id);
        applyValues({ aspectRatio: target.aspectRatio, videoResolution: target.videoResolution });
    };

    // ---- my defaults and copy ----
    const saveDefaults = () => {
        const ok = saveMyDefaults({ values: { ...current(), videoResolution: storyBible.videoResolution }, flags: flags(), prefs: { qualityPreset: setupPrefs.qualityPreset, exportTarget: setupPrefs.exportTarget, pauseMode: setupPrefs.pauseMode } });
        notify(ok ? 'Saved as your defaults. New projects start from these settings.' : 'Could not save your defaults (the browser store is blocked).', { tone: ok ? 'info' : 'warning' });
    };
    const useDefaults = () => {
        const mine = readMyDefaults();
        if (!mine) { notify('You have not saved any defaults yet. Set the page the way you like it, then press "Save as my defaults".', { tone: 'info' }); return; }
        applyValues(mine.values);
        applyFlags(mine.flags);
        updateSetupPrefs({ ...mine.prefs });
        notify('Your defaults are applied to this project.', { tone: 'info' });
    };
    const otherProjects = useMemo(() => listProjectHubUiPrefScopes().filter((entry) => entry.scope !== uiPrefsScope), [uiPrefsScope]);
    const copyProject = (scope: string) => {
        setCopyFrom('');
        const found = otherProjects.find((entry) => entry.scope === scope);
        if (!found) return;
        const picked = pickCopyableValues(found.prefs);
        applyValues(picked.values);
        applyFlags(picked.flags);
        notify('Copied the models and switches. Voices, keys and the script were not copied.', { tone: 'info' });
    };

    // ---- upload and auto-fill ----
    const runImport = async (list: File[]) => {
        setImportBusy(true);
        try {
            const files: PackageFile[] = [];
            let skipped = 0;
            for (const file of list) {
                const base = file.name.split(/[\\/]/).pop() || file.name;
                if (!READABLE.test(base)) { skipped += 1; continue; }
                if (file.size > MAX_FILE_BYTES) { skipped += 1; continue; }
                files.push({ name: base, text: await file.text() });
            }
            if (files.length === 0) { notify('No readable files. A script package is .md, .markdown, .txt or .fountain files.', { tone: 'warning' }); return; }
            const pkg = parseProjectPackage(files);
            const facts = extractSetupFromPackage(pkg);
            if (Object.keys(facts).length === 0) {
                notify(`Read ${files.length} file${files.length === 1 ? '' : 's'}, but found no settings in them (video resolution, production format, style, picture size, clip seconds). Use Script, then Import package to load the story itself.`, { tone: 'info' });
                return;
            }
            const stored = readMyDefaults();
            const { apply, rows } = planImport(current(), facts, importMode, { ...builtInValues, ...(stored?.values || {}) });
            applyValues(apply);
            updateSetupPrefs({ lastImport: { at: new Date().toISOString(), source: `${files.length} file${files.length === 1 ? '' : 's'}${skipped ? `, ${skipped} skipped` : ''}`, mode: importMode, rows } });
        } catch (error) {
            notify(`The files could not be read: ${error instanceof Error ? error.message : String(error)}`, { tone: 'warning' });
        } finally {
            setImportBusy(false);
        }
    };
    const record = setupPrefs.lastImport;
    const rowAction = (field: SetupField, which: 'package' | 'previous', result: 'overwritten' | 'filled' | 'kept') => {
        if (!record) return;
        const row = record.rows.find((entry) => entry.field === field);
        if (!row) return;
        applyOrClear(field, rowValue(row, which));
        updateSetupPrefs({ lastImport: updateImportRow(record, field, result) });
    };
    const overwriteAll = () => { if (record) record.rows.filter((row) => row.result === 'kept' || row.result === 'pending').forEach((row) => rowAction(row.field, 'package', 'overwritten')); };
    const undoImport = () => { if (record) { record.rows.filter((row) => row.result === 'filled' || row.result === 'overwritten').forEach((row) => applyOrClear(row.field, rowValue(row, 'previous'))); updateSetupPrefs({ lastImport: undefined }); } };

    // ---- run ----
    const saveAndGo = async () => {
        // Nothing would stop this run: no pause for an OK and no spending limit (plan 106, U1).
        if (needsNoLimitConfirm(runMode, pauseMode, spend.maxCost)
            && !await confirmAction('This run will not pause for your OK and has no spending limit, so it can spend until it finishes. Start it anyway?', { title: 'No spending limit', confirmLabel: 'Start without a limit', danger: true })) return;
        updateSetupPrefs({ confirmed: true, runMode });
        if (runMode === 'autonomous' && onRunAutonomous && projectPath) { onRunAutonomous([projectPath]); onOpenProjects?.(); return; }
        setActivePhase('script');
    };
    const autonomousBlock = runMode === 'autonomous' ? (!onRunAutonomous ? 'This page cannot start an Autonomous run here.' : !projectPath ? 'Save the project in a folder first: an Autonomous run works on the project folder.' : autonomousLocked ? 'An Autonomous run is already working on this project.' : '') : '';

    const voiceSource = storyBible.voiceSource || 'auto';
    const dialogueVoice = storyBible.dialogueVoice || 'auto';
    const characters = references.filter((ref) => ref.type === 'character');
    const narratorValue = isNarratorVoice(storyBible.narratorVoice) ? storyBible.narratorVoice : { provider: 'gemini' as const, voice: 'Kore' };
    const narratorIsCharacter = Boolean(narratorValue.characterId);
    const mix = storyBible.musicMix || {};
    const setMix = (patch: NonNullable<StoryBible['musicMix']>) => updateBible({ musicMix: { ...mix, ...patch } });
    const musicLevel = Math.round((mix.volume ?? (mix.duck === false ? 0.25 : 0.5)) * 100);
    const estimate = useMemo(() => {
        const pictureLabel = pictureOptions.find((option) => option.id === referenceImageModel)?.label || '';
        const videoLabel = videoOptions.find((option) => option.id === videoModel)?.label || '';
        const clipSeconds = length.kind === 'above-max' ? length.max : length.seconds;
        const pictures = references.filter((ref) => !ref.imageUrl).length + shotPrompts.filter((shot) => !shot.imageUrl && !shot.startFrameUrl).length;
        const clips = shotPrompts.filter((shot) => !shot.videoUrl).length;
        const rows = [...Array.from({ length: pictures }, () => ({ label: pictureLabel, kind: 'image' as const })), ...Array.from({ length: clips }, () => ({ label: videoLabel, kind: 'video' as const, seconds: clipSeconds }))];
        return { pictures, clips, ...listedBatchCost(rows) };
    }, [pictureOptions, videoOptions, referenceImageModel, videoModel, references, shotPrompts, length]);
    const longModels = length.kind === 'above-max' ? filmingModelOptions().filter((option) => { const config = getVideoDurationConfig(option.id); return config.supported && Math.max(...config.options, 0) >= length.seconds; }).slice(0, 4) : [];
    const spendOn = spend.maxCost > 0;
    const chainPlan = length.kind === 'above-max' ? planLongShot(durationConfig, length.seconds) : null;

    return (
        <div className="space-y-4 p-4 max-w-6xl mx-auto" data-automation-id="setup.page">
            <header className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <p className="text-xs text-fg-muted max-w-2xl">The rules for this project, in one place. Every field marked <Linked where="page" /> is the same value you see on that pipeline page: change it in either place and both follow.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <select className="rounded-md border border-line bg-panel px-2 py-1 text-xs text-fg" aria-label="Copy from another project" value={copyFrom} onChange={(event) => { setCopyFrom(event.target.value); if (event.target.value) copyProject(event.target.value); }} disabled={otherProjects.length === 0}>
                        <option value="">{otherProjects.length === 0 ? 'No other project yet' : 'Copy from another project...'}</option>
                        {otherProjects.map((entry) => <option key={entry.scope} value={entry.scope}>{entry.scope.split(/[\\/]/).filter(Boolean).pop() || entry.scope}</option>)}
                    </select>
                    <button type="button" className="app-button app-secondary text-xs" onClick={useDefaults}>Use my defaults</button>
                    <button type="button" className="app-button app-primary text-xs" onClick={saveDefaults}>Save as my defaults</button>
                </div>
            </header>

            <div
                className={`rounded-xl border-2 border-dashed p-4 flex flex-wrap items-center gap-3 ${dragging ? 'border-accent bg-accent/10' : 'border-accent/40'}`}
                data-automation-id="setup.upload"
                onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={(event) => { event.preventDefault(); setDragging(false); void runImport(Array.from(event.dataTransfer.files)); }}
            >
                <div className="flex-1 min-w-[220px]">
                    <div className="text-sm font-bold text-fg">Drop a script package folder or files here</div>
                    <div className="text-[11px] text-fg-muted">Reads the settings it carries (video resolution, production format, style, picture size, clip seconds). {importMode === 'fill-empty' ? 'Only empty fields are filled; what you already chose is kept.' : importMode === 'overwrite' ? 'Every field it carries is overwritten.' : 'You decide each field in the table below.'} To load the story and shots, use Script, then Import package.</div>
                </div>
                <Seg value={importMode} ariaLabel="What to do with fields you already set" onChange={(id) => setImportMode(id as ImportMode)} options={[{ id: 'fill-empty', label: 'Fill empty only' }, { id: 'overwrite', label: 'Overwrite all' }, { id: 'ask', label: 'Ask per field' }]} />
                <button type="button" className="app-button app-secondary text-xs" disabled={importBusy} onClick={() => folderInput.current?.click()}>Choose folder...</button>
                <button type="button" className="app-button app-secondary text-xs" disabled={importBusy} onClick={() => filesInput.current?.click()}>Choose files...</button>
                <input ref={folderInput} type="file" className="hidden" multiple {...({ webkitdirectory: '' } as Record<string, string>)} onChange={(event) => { void runImport(Array.from(event.target.files || [])); event.target.value = ''; }} />
                <input ref={filesInput} type="file" className="hidden" multiple accept=".md,.markdown,.txt,.fountain" onChange={(event) => { void runImport(Array.from(event.target.files || [])); event.target.value = ''; }} />
            </div>

            {record && (
                <section className="bg-card border border-line rounded-xl p-3" data-automation-id="setup.import-record">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-fg-muted mb-2">
                        <b className="text-fg">Last import</b> from {record.source}: {summarizeImport(record)}. You can change any field by hand at any time.
                        <button type="button" className="app-button app-secondary text-xs" onClick={overwriteAll} disabled={!record.rows.some((row) => row.result === 'kept' || row.result === 'pending')}>Overwrite all with package values</button>
                        <button type="button" className="app-button app-secondary text-xs" onClick={undoImport}>Undo import</button>
                    </div>
                    <table className="w-full text-xs">
                        <thead><tr className="text-left text-fg-muted"><th className="py-1 pr-2 font-medium">Field</th><th className="py-1 pr-2 font-medium">Package value</th><th className="py-1 pr-2 font-medium">Before</th><th className="py-1 font-medium">Result</th></tr></thead>
                        <tbody>
                            {record.rows.map((row) => (
                                <tr key={row.field} className="border-t border-line/70">
                                    <td className="py-1 pr-2 text-fg">{SETUP_FIELD_LABELS[row.field]}</td>
                                    <td className="py-1 pr-2 text-fg">{row.packageValue}</td>
                                    <td className="py-1 pr-2 text-fg-muted">{row.previousValue || '(empty)'}</td>
                                    <td className="py-1 flex flex-wrap items-center gap-2">
                                        <span className="text-[10px] px-2 py-0.5 rounded-full border border-line text-fg-muted">{row.result === 'same' ? 'already the same' : row.result === 'pending' ? 'waiting for you' : row.result === 'kept' ? 'kept yours' : row.result}</span>
                                        {(row.result === 'kept' || row.result === 'pending') && <button type="button" className="app-button app-secondary text-xs" onClick={() => rowAction(row.field, 'package', 'overwritten')}>Use package value</button>}
                                        {row.result === 'pending' && <button type="button" className="app-button app-secondary text-xs" onClick={() => updateSetupPrefs({ lastImport: updateImportRow(record, row.field, 'kept') })}>Keep mine</button>}
                                        {(row.result === 'filled' || row.result === 'overwritten') && <button type="button" className="app-button app-secondary text-xs" onClick={() => rowAction(row.field, 'previous', 'kept')}>Revert</button>}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </section>
            )}

            <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_300px] gap-4 items-start">
                <div className="space-y-4 min-w-0">
                    <Card id="setup.quality" title="Quality and target" hint="A preset sets several fields together. You can still change each one after. A preset is what you saved for it, so you decide what Draft, Standard and Final mean.">
                        <Row first label="Quality preset" id="setup.preset">
                            <Seg value={activePreset} ariaLabel="Quality preset" onChange={(id) => choosePreset(id as QualityPresetId)} options={(['draft', 'standard', 'final', 'custom'] as QualityPresetId[]).map((id) => ({ id, label: PRESET_LABELS[id] }))} />
                            {activePreset !== 'custom' && (
                                <>
                                    <span className="text-[10px] text-fg-muted">sets {presets[activePreset as EditablePresetId].imageSize} pictures, {presets[activePreset as EditablePresetId].videoResolution}, memory {presets[activePreset as EditablePresetId].contextMemory ? 'on' : 'off'}</span>
                                    <button type="button" className="app-button app-secondary text-xs" onClick={() => setPresets(resetPreset(activePreset as EditablePresetId))} title="Put this preset back to the values the editor ships with">Reset preset</button>
                                </>
                            )}
                            {(['draft', 'standard', 'final'] as EditablePresetId[]).map((id) => (
                                <button key={id} type="button" className="app-button app-secondary text-xs" onClick={() => { setPresets(savePreset(id, presetNow())); updateSetupPrefs({ qualityPreset: id }); }} title={`Make ${PRESET_LABELS[id]} mean the settings on this page right now`}>Save as {id}</button>
                            ))}
                        </Row>
                        <Row label="Export target" sub="sets the frame and the video size" id="setup.target">
                            <SearchSelect value={setupPrefs.exportTarget || 'custom'} onChange={(id) => chooseTarget(id as ExportTargetId)} ariaLabel="Export target" options={EXPORT_TARGETS.map((target) => ({ id: target.id, label: target.label, hint: target.aspectRatio ? `${target.aspectRatio}, ${target.videoResolution}` : undefined }))} />
                        </Row>
                    </Card>

                    <Card id="setup.speed" title="Generation speed" hint="How many pictures, and how many clips, are made at the same time (1 to 32). Set it to what your provider plan allows. A batch lowers it by itself when the provider says too many.">
                        <NumberLane kind="image" label="Pictures at once" sub="Concept, Storyboard" linked="Concept, Storyboard" />
                        <NumberLane kind="video" label="Clips at once" sub="Filming" linked="Filming" />
                        <Row label="Same number for both" sub="sets pictures and clips together">
                            <button type="button" className="app-button app-secondary text-xs" onClick={() => setGenerationLanes(pictureLanes)}>Use the pictures number for clips too</button>
                        </Row>
                        <Row label="When a limit is hit" sub="the provider says too many at once" id="setup.limit-hit">
                            <Seg value={setupPrefs.limitHitMode || 'slow'} ariaLabel="When a limit is hit" onChange={(id) => updateSetupPrefs({ limitHitMode: id as LimitHitMode })} options={[{ id: 'slow', label: 'Slow down by itself', title: 'The batch uses fewer places and waits for a free one.' }, { id: 'stop', label: 'Stop and tell me', title: 'The batch pauses with the provider message.' }]} />
                        </Row>
                        <Row label="Limit spending" sub="off = unlimited" id="setup.spend">
                            <Toggle on={spendOn} label="Limit spending" onChange={(next) => setSpend(setSpendSettings({ maxCost: next ? (spend.maxCost || 25) : 0 }))} />
                            {spendOn ? (
                                <>
                                    <input type="number" min={1} className="app-input text-xs" style={{ width: '6rem' }} aria-label="Spending limit" value={spend.maxCost} onChange={(event) => setSpend(setSpendSettings({ maxCost: Number(event.target.value) || 0 }))} />
                                    <span className="text-[10px] text-fg-muted">in the price unit you typed in Settings; paid batches stop when it is reached. It counts since the editor was opened.</span>
                                </>
                            ) : <span className="text-[10px] text-fg-muted">no limit</span>}
                        </Row>
                        <Row label="Limit for this project" sub="0 = none" id="setup.spend-project">
                            <input type="number" min={0} className="app-input text-xs" style={{ width: '6rem' }} aria-label="Limit for this project" value={setupPrefs.spendLimit || 0} onChange={(event) => updateSetupPrefs({ spendLimit: Math.max(0, Number(event.target.value) || 0) })} />
                            <span className="text-[10px] text-fg-muted">all paid work on this project stops at this amount; {projectSpent(uiPrefsScope).toFixed(2)} counted so far.</span>
                        </Row>
                    </Card>

                    <Card id="setup.pictures" title="Pictures" hint="Picture models make 1K, 2K and 4K. SD, HD and 8K are set under Final picture size.">
                        <Row first label="Picture model" sub="Concept and Storyboard" id="setup.model.picture">
                            <SearchSelect value={referenceImageModel} onChange={(id) => { if (id === 'seedream' && imageSize === '1K') setImageSize('2K'); setReferenceImageModel(id); }} ariaLabel="Picture model" options={pictureOptions} recentKey="picture-model" automationId="setup.picture-model" className="min-w-[260px]" />
                            <Linked where="Concept, Storyboard" />
                        </Row>
                        <Row label="Marketing picture model" id="setup.model.marketing">
                            <SearchSelect value={marketingImageModel} onChange={(id) => setMarketingImageModel(id)} ariaLabel="Marketing picture model" options={marketingOptions} recentKey="marketing-model" className="min-w-[260px]" />
                            <Linked where="Marketing" />
                        </Row>
                        <Row label="Picture size" id="setup.size">
                            <Seg value={imageSize} ariaLabel="Picture size" onChange={(id) => setImageSize(id as '1K' | '2K' | '4K')} options={[
                                ...IMAGE_SIZES.map((size) => ({ id: size, label: size })),
                            ]} />
                            <Linked where="Concept, Storyboard" />
                        </Row>
                        <Row label="Final picture size" sub="After the pictures are made" id="setup.final-size">
                            <Seg value={setupPrefs.finalPictureSize || 'asMade'} ariaLabel="Final picture size" onChange={(id) => { updateSetupPrefs({ finalPictureSize: id as FinalPictureSize }); setFinalNote(''); }} options={[
                                { id: 'SD', label: 'SD', title: 'Shrinks the pictures here: the longest side becomes 854 pixels.' },
                                { id: 'HD', label: 'HD', title: 'Shrinks the pictures here: the longest side becomes 1280 pixels.' },
                                { id: 'asMade', label: 'As made' },
                                { id: '8K', label: '8K', title: 'No picture model makes 8K. The pictures are sent to the Upscale page, which shows the cost before anything runs.' },
                            ]} />
                            {(setupPrefs.finalPictureSize === 'SD' || setupPrefs.finalPictureSize === 'HD') && onShrinkPictures && (
                                <button type="button" className="app-button app-secondary text-xs" disabled={finalBusy} data-automation-id="setup.final-size.apply" onClick={() => {
                                    const target = setupPrefs.finalPictureSize as 'SD' | 'HD';
                                    setFinalBusy(true);
                                    void onShrinkPictures(target).then((count) => setFinalNote(count > 0 ? `${count} picture${count === 1 ? '' : 's'} shrunk to ${target}.` : `Every picture is already ${target} or smaller.`)).catch((error) => setFinalNote(String(error?.message || error))).finally(() => setFinalBusy(false));
                                }}>{finalBusy ? 'Shrinking…' : `Shrink all pictures to ${setupPrefs.finalPictureSize} now`}</button>
                            )}
                            {setupPrefs.finalPictureSize === '8K' && onSendPicturesToUpscale && (
                                <button type="button" className="app-button app-secondary text-xs" disabled={allPictures.length === 0} data-automation-id="setup.final-size.upscale" title="Opens the Upscale page with every picture queued at 8K. The Upscale page shows the cost before anything runs." onClick={() => onSendPicturesToUpscale(allPictures)}>
                                    {allPictures.length === 0 ? 'No pictures yet' : `Send ${allPictures.length} picture${allPictures.length === 1 ? '' : 's'} to Upscale (8K)`}
                                </button>
                            )}
                            {finalNote && <span className="text-[10px] text-fg-muted">{finalNote}</span>}
                            <Linked where="Setup only" />
                        </Row>
                        <Row label="Aspect ratio" id="setup.aspect">
                            {/* Older projects hold 239:100, which is the same frame as 2.39:1: one button for both. */}
                            <Seg value={referenceAspectRatio === '239:100' ? '2.39:1' : referenceAspectRatio} ariaLabel="Aspect ratio" onChange={(id) => setReferenceAspectRatio(id as AspectRatioOption)} options={ASPECT_RATIO_VALUES.filter((ratio) => ratio !== '239:100').map((ratio) => ({ id: ratio, label: formatCinemascopeLabel(ratio) || ratio }))} />
                            <Linked where="Concept, Storyboard, Filming" />
                        </Row>
                    </Card>

                    <Card id="setup.clips" title="Clips" hint="Sizes and lengths come from the video model you choose.">
                        <Row first label="Video model" id="setup.model.video">
                            <SearchSelect value={videoModel} onChange={(id) => setVideoModel(id)} ariaLabel="Video model" options={videoOptions} recentKey="video-model" automationId="setup.video-model" className="min-w-[260px]" />
                            <Linked where="Filming" />
                        </Row>
                        <Row label="Video resolution" id="setup.resolution">
                            {resolutionSpec ? (
                                <Seg
                                    value={storyBible.videoResolution || ''}
                                    ariaLabel="Video resolution"
                                    onChange={(id) => updateBible({ videoResolution: (id || undefined) as StoryBible['videoResolution'] })}
                                    options={[
                                        { id: '', label: `Engine default (${resolutionSpec.default})` },
                                        ...resolutionChoices(resolutionSpec).map((choice) => ({ id: choice.rung, label: choice.label, disabled: !choice.supported, title: choice.supported ? undefined : `${videoModel} does not make ${choice.rung}.` })),
                                        { id: '8K', label: '8K', disabled: true, title: 'No video model makes 8K.' },
                                    ]}
                                />
                            ) : <span className="text-[11px] text-fg-muted">Fixed by this engine</span>}
                            {resolutionSpec && storyBible.videoResolution && resolutionSpec.options.indexOf(storyBible.videoResolution as never) > resolutionSpec.options.indexOf(resolutionSpec.default) && <span className="text-[10px] text-warn">A larger size usually costs more; its price is not known here.</span>}
                            {storyBible.videoResolution && resolutionSpec && fitResolution(resolutionSpec, storyBible.videoResolution as never).changed && <span className="text-[10px] text-warn">This engine will make {fitResolution(resolutionSpec, storyBible.videoResolution as never).resolution} instead.</span>}
                            <Linked where="Filming" />
                        </Row>
                        <Row label="Seconds per clip" sub={durationConfig.supported ? `${videoModel} makes ${Math.min(...durationConfig.options)} to ${Math.max(...durationConfig.options)} s` : 'fixed by this model'} id="setup.seconds">
                            {durationConfig.supported ? (
                                <>
                                    <Seg value={String(videoDurationSeconds)} ariaLabel="Seconds per clip" onChange={(id) => setVideoDurationSeconds(Number(id))} options={durationConfig.options.map((seconds) => ({ id: String(seconds), label: String(seconds) }))} />
                                    <input type="number" min={1} className="app-input text-xs" style={{ width: '5rem' }} placeholder="Custom" aria-label="Custom seconds per clip" value={customSeconds} onChange={(event) => { setCustomSeconds(event.target.value); const next = Number(event.target.value); if (Number.isFinite(next) && next > 0) setVideoDurationSeconds(Math.round(next)); }} />
                                </>
                            ) : <span className="text-[11px] text-fg-muted">{durationConfig.fallback} s (this model has no length choice)</span>}
                            <Linked where="Filming" />
                        </Row>
                        {length.kind === 'above-max' && (
                            <Row label="" id="setup.seconds.above">
                                <div className="text-[11px] text-warn space-y-1">
                                    <div>This model makes at most {length.max} s in one go. {chainPlan && storyBible.chainLongShots
                                        ? <>Filming will use {describePlan(chainPlan)}: each clip starts from the last picture of the one before. That costs {chainPlan.segments.length} clips for this shot.</>
                                        : <>Filming will use {length.max} s.</>}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1">
                                        {chainPlan && (
                                            <button type="button" className="app-button app-secondary text-xs" onClick={() => updateBible({ chainLongShots: !storyBible.chainLongShots })} data-automation-id="setup.chain-long">
                                                {storyBible.chainLongShots ? 'Turn chaining off' : `Longer: chain ${chainPlan.segments.length} clips (${chainPlan.segments.join(' + ')} s)`}
                                            </button>
                                        )}
                                        {longModels.length > 0 && <span>Or a model that makes {length.seconds} s in one take: {longModels.map((option) => <button key={option.id} type="button" className="app-button app-secondary text-xs ml-1" onClick={() => setVideoModel(option.id)}>{option.label}</button>)}</span>}
                                    </div>
                                </div>
                            </Row>
                        )}
                        {length.kind === 'below-min' && <Row label="" id="setup.seconds.below"><div className="text-[11px] text-warn">This model makes at least {length.min} s, so Filming will use {length.min} s.</div></Row>}
                        <Row label="Frame chaining" sub="end frame feeds the next clip" id="setup.chain">
                            <Toggle on={storyBible.frameMode === 'auto-chain'} label="Frame chaining" onChange={(next) => updateBible({ frameMode: next ? 'auto-chain' : 'manual' })} />
                            <Linked where="Filming" />
                        </Row>
                    </Card>

                    <Card id="setup.voice" title="Voice and narrator" hint="Who speaks, and how. The voice of each character is set in the character sheet.">
                        <Row first label="Voice" sub="where the spoken words come from" id="setup.voice.source">
                            <Seg value={voiceSource} ariaLabel="Voice" onChange={(id) => updateBible({ voiceSource: id as StoryBible['voiceSource'] })} options={VOICE_SOURCES.map((id) => ({ id, label: VOICE_SOURCE_LABELS[id], title: VOICE_SOURCE_HINTS[id] }))} />
                            <Linked where="Filming, Voice" />
                        </Row>
                        <Row label="On-screen speakers" sub="how a speaking character gets a voice" id="setup.voice.dialogue">
                            <Seg value={dialogueVoice} ariaLabel="On-screen speakers" onChange={(id) => updateBible({ dialogueVoice: id as StoryBible['dialogueVoice'] })} options={DIALOGUE_VOICES.map((id) => ({ id, label: DIALOGUE_VOICE_LABELS[id], title: DIALOGUE_VOICE_HINTS[id] }))} />
                            <Linked where="Filming" />
                        </Row>
                        <Row label="Language of the film" sub="narrator voice suggestions start here" id="setup.language">
                            <Seg value={storyBible.projectLanguage || ''} ariaLabel="Language of the film" onChange={(id) => updateBible({ projectLanguage: id || undefined })} options={[{ id: '', label: 'Detect from the script' }, ...SCRIPT_LANGUAGES.map((language) => ({ id: language.code, label: language.label }))]} />
                            <Linked where="Filming (narrator)" />
                        </Row>
                        <Row label="Narrator voice" sub="provider and voice" id="setup.voice.narrator">
                            {narratorIsCharacter ? (
                                <>
                                    <span className="text-xs text-fg">The voice of a character ({(characters.find((ref) => ref.id === narratorValue.characterId)?.name) || 'not found'}).</span>
                                    <button type="button" className="app-button app-secondary text-xs" onClick={() => setActivePhase('filming')}>Change on Filming</button>
                                </>
                            ) : (
                                <div className="w-full"><CharacterVoicePicker characterName="the narrator" profile={narratorOwnProfile(narratorValue)} showOutputFormat={false} onChange={(profile) => updateBible({ narratorVoice: profile ? narratorFromProfile(profile) : undefined })} onOutputFormat={() => undefined} /></div>
                            )}
                            <Linked where="Filming (narrator)" />
                        </Row>
                        <Row label="Character voices" sub="read-only" id="setup.voice.characters">
                            {characters.length === 0 ? <span className="text-[11px] text-fg-muted">No characters yet.</span> : (
                                <table className="w-full text-xs"><tbody>
                                    {characters.map((ref) => (
                                        <tr key={ref.id} className="border-t border-line/70 first:border-0">
                                            <td className="py-1 pr-2 text-fg">{ref.name}</td>
                                            <td className="py-1 pr-2">{ref.elevenLabsVoiceId ? <span className="text-fg-muted">{ref.elevenLabsVoiceId}</span> : <span className="text-[10px] px-2 py-0.5 rounded-full border border-line text-fg-muted">not set</span>}</td>
                                            <td className="py-1"><button type="button" className="text-accent underline" onClick={() => setActivePhase('concept')}>Edit in character sheet</button></td>
                                        </tr>
                                    ))}
                                </tbody></table>
                            )}
                        </Row>
                    </Card>

                    <Card id="setup.music" title="Music" hint="The same setting as Music on the Filming page.">
                        <Row first label="Music source" sub="for the whole film" id="setup.music.source">
                            <MusicSourceSelect value={music.global} label="Music source for the whole film" automationId="setup.music.source.select" onChange={(value) => { if (value !== 'auto') void confirmMusicSource(value, []).then((ok) => { if (ok) changeProjectMusicSource(value); }); }} />
                            <Linked where="Filming" />
                            <span className="text-[10px] text-fg-muted">{MUSIC_SOURCES.find((entry) => entry.id === music.global)?.hint}</span>
                        </Row>
                        <Row label="Put clips on the Timeline" sub="when filming finishes" id="setup.music.place">
                            <Toggle on={music.placeClips} label="Put the clips on the Timeline when filming finishes" onChange={(next) => changePlaceClips(next)} />
                            <Linked where="Filming" />
                        </Row>
                        <Row label="Music level" sub="under the narration in the rough cut" id="setup.music.volume">
                            <input type="range" min={0} max={100} value={musicLevel} aria-label="Music level" onChange={(event) => setMix({ volume: Number(event.target.value) / 100 })} className="w-44" />
                            <span className="text-[11px] text-fg-muted">{musicLevel}%</span>
                            <Linked where="Filming (rough cut)" />
                        </Row>
                        <Row label="Lower under speech" sub="music dips on each narration line" id="setup.music.duck">
                            <Toggle on={mix.duck ?? true} label="Lower the music under speech" onChange={(next) => setMix({ duck: next })} />
                        </Row>
                        <Row label="Fade in and out" sub="seconds, at the start and end of the cut" id="setup.music.fades">
                            <label className="inline-flex items-center gap-1 text-xs text-fg">In (s) <input type="number" min={0} max={30} className="app-input text-xs" style={{ width: '5rem' }} aria-label="Fade in seconds" value={mix.fadeInSeconds ?? 0} onChange={(event) => setMix({ fadeInSeconds: Math.max(0, Number(event.target.value) || 0) })} /></label>
                            <label className="inline-flex items-center gap-1 text-xs text-fg">Out (s) <input type="number" min={0} max={30} className="app-input text-xs" style={{ width: '5rem' }} aria-label="Fade out seconds" value={mix.fadeOutSeconds ?? 0} onChange={(event) => setMix({ fadeOutSeconds: Math.max(0, Number(event.target.value) || 0) })} /></label>
                        </Row>
                        <Row label="More sound options" sub="effects, sound policy">
                            <button type="button" className="app-button app-secondary text-xs" onClick={() => setActivePhase('filming')}>Open sound tools on Filming</button>
                        </Row>
                    </Card>

                    <Card id="setup.words" title="Word rules" hint="The word lists of this film's image and video model. Edit them in Script Generator, Library, Word rules.">
                        <Row first label="When to apply" sub="nothing is sent changed without your yes" id="setup.words.mode">
                            <Seg value={storyBible.wordRulesMode || 'off'} ariaLabel="Word rules" onChange={(id) => updateBible({ wordRulesMode: id === 'off' ? undefined : id as StoryBible['wordRulesMode'] })} options={WORD_RULE_MODES.map((mode) => ({ id: mode.id, label: mode.label, title: mode.hint }))} />
                            <Linked where="Storyboard, Filming" />
                        </Row>
                    </Card>

                    <Card id="setup.memory" title="Memory, look and checks" hint="How the editor keeps the story consistent.">
                        <Row first label="Context memory" sub="Gemini keeps earlier shots in mind" id="setup.memory.context">
                            <Toggle on={useGeminiContextMemory} label="Context memory" onChange={setUseGeminiContextMemory} />
                            <Linked where="Storyboard, Filming" />
                        </Row>
                        <Row label="Auto-fix in Storyboard" sub="fix continuity problems" id="setup.memory.refine">
                            <Toggle on={useStoryboardContinuityAutoRefine} label="Auto-fix continuity in Storyboard" onChange={setUseStoryboardContinuityAutoRefine} /><span className="text-xs text-fg whitespace-nowrap">Storyboard (2 tries)</span>
                        </Row>
                        <Row label="Auto-fix in Filming" sub="fix continuity problems" id="setup.memory.refine-filming">
                            <Toggle on={useFilmingContinuityAutoRefine} label="Auto-fix continuity in Filming" onChange={setUseFilmingContinuityAutoRefine} /><span className="text-xs text-fg whitespace-nowrap">Filming (3 tries)</span>
                        </Row>
                        <Row label="Film look" id="setup.look">
                            <span className="text-xs text-fg">{describeFilmLook(storyBible.filmLook) || 'No film look set'}{visualStyle ? ` · style: ${visualStyle}` : ''}</span>
                            <button type="button" className="app-button app-secondary text-xs" onClick={() => setActivePhase('concept')}>Edit on Concept</button>
                        </Row>
                        <Row label="Vision review model" id="setup.review">
                            <select className="rounded-md border border-line bg-panel px-2 py-1 text-xs text-fg" aria-label="Vision review model" value={selectionToOptionValue(visionReviewSelection)} onChange={(event) => setVisionReviewSelection(optionValueToSelection(event.target.value))}>
                                <option value="inherit">Follow default: {describeVisionReviewSelection(visionReviewDefault)}</option>
                                <option value="embeddings">Gemini embeddings only</option>
                                {VISION_REVIEW_MODELS.map((option) => <option key={`${option.provider}:${option.model}`} value={`${option.provider}:${option.model}`}>{option.label}</option>)}
                            </select>
                            <button type="button" className="app-button app-secondary text-xs" disabled={visionReviewSelection === 'inherit'} onClick={() => { writeVisionReviewDefault(visionReviewSelection); setVisionReviewDefault(visionReviewSelection); }}>Use as default for all projects</button>
                            <Linked where="Filming" />
                        </Row>
                        <Row label="Pipeline text for this film" id="setup.text">
                            <FilmTextChoice storyBible={storyBible} updateBible={updateBible} />
                        </Row>
                        <Row label="Reference ranking model" id="setup.ranking">
                            <select className="rounded-md border border-line bg-panel px-2 py-1 text-xs text-fg" aria-label="Reference ranking model" value={rankingSelectionToOptionValue(rankingSelection)} onChange={(event) => setRankingSelection(rankingOptionValueToSelection(event.target.value))}>
                                <option value="inherit">Follow default: {describeRankingSelection(rankingDefault)}</option>
                                <option value="embeddings">Gemini embeddings only</option>
                                {RANKING_MODELS.map((option) => <option key={`${option.provider}:${option.model}`} value={`${option.provider}:${option.model}`}>{option.label}</option>)}
                            </select>
                            <button type="button" className="app-button app-secondary text-xs" disabled={rankingSelection === 'inherit'} onClick={() => { writeRankingDefault(rankingSelection); setRankingDefault(rankingSelection); }}>Use as default for all projects</button>
                            <Linked where="Filming" />
                        </Row>
                    </Card>
                </div>

                <aside className="space-y-4 xl:sticky xl:top-2" data-automation-id="setup.side">
                    <Card id="setup.glance" title="At a glance">
                        <div className="text-xs space-y-1">
                            <div className="flex justify-between gap-2"><span className="text-fg-muted">Pictures</span><b className="text-fg text-right">{pictureOptions.find((o) => o.id === referenceImageModel)?.label || referenceImageModel}, {imageSize}</b></div>
                            <div className="flex justify-between gap-2"><span className="text-fg-muted">Clips</span><b className="text-fg text-right">{videoOptions.find((o) => o.id === videoModel)?.label || videoModel}, {storyBible.videoResolution || 'engine default'}, {length.kind === 'above-max' ? length.max : length.seconds} s</b></div>
                            <div className="flex justify-between gap-2"><span className="text-fg-muted">Frame</span><b className="text-fg">{formatCinemascopeLabel(referenceAspectRatio) || referenceAspectRatio}</b></div>
                            <div className="flex justify-between gap-2"><span className="text-fg-muted">Voice</span><b className="text-fg">{VOICE_SOURCE_LABELS[voiceSource]}</b></div>
                            <div className="flex justify-between gap-2"><span className="text-fg-muted">Music</span><b className="text-fg">{MUSIC_SOURCES.find((entry) => entry.id === music.global)?.label.split(' (')[0]}</b></div>
                            <div className="flex justify-between gap-2"><span className="text-fg-muted">Spending</span><b className="text-fg">{spendOn ? `limit ${spend.maxCost}` : 'unlimited'}</b></div>
                        </div>
                        <h4 className="text-xs font-bold text-fg mt-3 mb-1">Cost still to come</h4>
                        <div className="text-[11px] text-fg-muted" data-automation-id="setup.estimate">
                            {estimate.pictures + estimate.clips === 0 ? 'Nothing is waiting to be made.' : (
                                <>About <b className="text-fg">{estimate.priced > 0 ? `$${estimate.total.toFixed(2)}${estimate.unpriced > 0 ? ` plus ${estimate.unpriced} item${estimate.unpriced === 1 ? '' : 's'} with unknown price` : ''}` : 'no price known'}</b> for {estimate.pictures} picture{estimate.pictures === 1 ? '' : 's'} and {estimate.clips} clip{estimate.clips === 1 ? '' : 's'} not made yet, from the editor's own price list. Your provider's bill decides.</>
                            )}
                        </div>
                        <h4 className="text-xs font-bold text-fg mt-3 mb-1">Ready check</h4>
                        <ul className="text-[11px] space-y-0.5">
                            <li className={projectPath ? 'text-success' : 'text-warn'}>{projectPath ? '✓ Saved in a folder' : '! Not saved in a folder yet'}</li>
                            <li className={hasScript ? 'text-success' : 'text-warn'}>{hasScript ? '✓ A script is loaded' : '! No script yet (the next step)'}</li>
                            <li className={characters.every((ref) => ref.elevenLabsVoiceId) || characters.length === 0 ? 'text-success' : 'text-warn'}>{characters.every((ref) => ref.elevenLabsVoiceId) || characters.length === 0 ? '✓ Character voices set' : <>! {characters.filter((ref) => !ref.elevenLabsVoiceId).length} {characters.filter((ref) => !ref.elevenLabsVoiceId).length === 1 ? 'character has' : 'characters have'} no voice <button type="button" className="app-button app-secondary text-xs" onClick={() => setActivePhase('concept')}>Assign voices</button></>}</li>
                        </ul>
                    </Card>
                    <Card id="setup.run" title="After saving" hint="Manual: you go to Script and run each step yourself. Autonomous: the editor runs the next steps by itself with these settings.">
                        <div className="space-y-2">
                            <Seg value={runMode} ariaLabel="After saving" onChange={(id) => updateSetupPrefs({ runMode: id as RunMode })} options={[{ id: 'manual', label: 'Manual' }, { id: 'autonomous', label: 'Autonomous' }]} />
                            {runMode === 'autonomous' && (
                                <div className="text-[11px] text-fg-muted space-y-1.5">
                                    <div>Steps it runs: {[...new Set(AUTONOMOUS_STEPS.map((step) => step.label.split(':')[0]))].join(', ')}. It reads the script folder linked to this project. Any problem holds the run until you fix it and press Resume on the Projects page.</div>
                                    <div className="flex items-center gap-2"><span className="text-fg">Pause for my OK</span></div>
                                    <Seg value={pauseMode} ariaLabel="Pause for my OK" onChange={(id) => updateSetupPrefs({ pauseMode: id as PauseMode })} options={(['never', 'step', 'spend'] as PauseMode[]).map((id) => ({ id, label: PAUSE_LABELS[id] }))} />
                                    <div>{spend.maxCost > 0 ? 'It stays inside the spending limit above.' : 'There is no spending limit.'} You can pause or stop it any time on the Projects page.</div>
                                </div>
                            )}
                            {autonomousBlock && <div className="text-[11px] text-warn">{autonomousBlock}</div>}
                            <button type="button" className="app-button app-primary w-full text-xs" disabled={Boolean(autonomousBlock)} onClick={saveAndGo} data-automation-id="setup.save-and-go">{runMode === 'autonomous' ? 'Save and run Script to Output' : 'Save and go to Script'}</button>
                        </div>
                    </Card>
                </aside>
            </div>
        </div>
    );
};
