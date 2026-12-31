// Extracted from ProjectHubWorkspace.tsx (audit A-007, L-19): the state and handlers of the Director step (treatment, snapshots, voice and audio, run and apply). Moved as written, no behaviour change.
import { moodboardPictures } from '../../services/moodboardBoard';
import { formatDayTime } from '../../utils/formatDay';
import React, { useState, useEffect, useRef } from 'react';
import { type RuleFinding, planFindings, ruleShotOf } from '../../services/cameraRuleChecks';
import { transcribeVideo, transcribeAudio, generateViMaxStoryboardSceneByScene } from '../../services/geminiService';
import { DirectorTreatment, ShotPrompt, DirectorSceneSelectionScope, DirectorStoryboardSnapshot, ReferenceItem, StoryBible } from '../../types';
import { directorMovementFields } from '../../utils/directorAgent';
import { directorBiasFor, directorBiasRule } from '../../data/directorBias';
import { validateDirectorTreatment, preserveShotProductionData, planReplacesSettings } from '../../utils/directorPlanValidation';
import { shotsReplacedByMerge, mergeShotsIntoScenes } from '../../utils/directorScenes';
import { fileToBase64 } from '../../utils/helpers';
import { type AspectRatioOption } from './aspectRatio';
import { alignShotToConcept, buildContextReferencesFromConcept } from './conceptMatching';
import { formatSceneNumberRanges, type DirectorSceneTargetMode, type DirectorPersona } from './directorPersonas';
import { DIRECTOR_SNAPSHOT_LIMIT } from './hubPrefs';
import { type ProductionPhase } from './phases';
import { resolveShotTypePresetId, resolveLightingPresetId } from './shotPresetAliases';

export type UseDirectorPhaseInputs = {
    directorSceneRangeStart: string;
    directorSceneRangeEnd: string;
    directorSceneSelectionEnabled: boolean;
    directorSceneTargetMode: DirectorSceneTargetMode;
    directorSceneListInput: string;
    directorSceneScope: { isScoped: boolean; scopedScript: string; selectedSceneNumbers: number[]; localToGlobalSceneMap: Map<number, number>; summary: string; parseError: string | null; };
    directorPersona: string;
    visualStyle: string;
    stylePrompt: string;
    storyBible: StoryBible;
    setStoryBible: React.Dispatch<React.SetStateAction<StoryBible>>;
    pushUiStatus: (message: string) => void;
    directorPersonas: DirectorPersona[];
    setDirectorPersona: React.Dispatch<React.SetStateAction<string>>;
    updateBible: (updates: Partial<StoryBible>) => void;
    setDirectorSceneTargetMode: React.Dispatch<React.SetStateAction<DirectorSceneTargetMode>>;
    setDirectorSceneRangeStart: React.Dispatch<React.SetStateAction<string>>;
    setDirectorSceneRangeEnd: React.Dispatch<React.SetStateAction<string>>;
    setDirectorSceneListInput: React.Dispatch<React.SetStateAction<string>>;
    missingStoryboardSceneNumbers: number[];
    setScriptInputMode: React.Dispatch<React.SetStateAction<'paste' | 'generate'>>;
    setActivePhase: React.Dispatch<React.SetStateAction<ProductionPhase>>;
    fetchStyleSuggestions: (scriptText: string) => Promise<void>;
    focusScriptEditorSoon: () => void;
    apiKeyReady: boolean;
    setError: (value: string | null) => void;
    setIsLoading: React.Dispatch<React.SetStateAction<string | boolean>>;
    resolveAudioMimeType: (file: File) => string;
    handleError: (e: unknown) => void;
    styleForWriters: (style: string) => string;
    references: ReferenceItem[];
    referenceAspectRatio: AspectRatioOption;
    mapDirectorScopedSceneNumber: (sceneNumber?: number) => number;
    cameraPresetId: string;
    lensPresetId: string;
    shotPrompts: ShotPrompt[];
};

export function useDirectorPhase({ directorSceneRangeStart, directorSceneRangeEnd, directorSceneSelectionEnabled, directorSceneTargetMode, directorSceneListInput, directorSceneScope, directorPersona, visualStyle, stylePrompt, storyBible, setStoryBible, pushUiStatus, directorPersonas, setDirectorPersona, updateBible, setDirectorSceneTargetMode, setDirectorSceneRangeStart, setDirectorSceneRangeEnd, setDirectorSceneListInput, missingStoryboardSceneNumbers, setScriptInputMode, setActivePhase, fetchStyleSuggestions, focusScriptEditorSoon, apiKeyReady, setError, setIsLoading, resolveAudioMimeType, handleError, styleForWriters, references, referenceAspectRatio, mapDirectorScopedSceneNumber, cameraPresetId, lensPresetId, shotPrompts }: UseDirectorPhaseInputs) {
    const [directorTreatment, setDirectorTreatment] = useState<DirectorTreatment | null>(null);
    const [pendingDirectorApply, setPendingDirectorApply] = useState<{
        shots: ShotPrompt[];
        merged: ShotPrompt[];
        mergedFromPlan?: ShotPrompt[];
        treatmentScenes: number[];
        replacedCount: number;
        replacedWithMedia: number;
        preservedCount: number;
        scoped: boolean;
        /** Camera-rule notes on the proposed shots (data/cameraRules.ts); warnings only, they never stop the apply. */
        ruleFindings: RuleFinding[];
    } | null>(null);
    const [activeDirectorSnapshotId, setActiveDirectorSnapshotId] = useState<string | null>(null);
    const [directorSnapshotName, setDirectorSnapshotName] = useState('');
    const [isDirecting, setIsDirecting] = useState(false);
    const [isDirectorVoiceOpen, setIsDirectorVoiceOpen] = useState(false);
    const [isDirectorAudioTranscribing, setIsDirectorAudioTranscribing] = useState(false);
    const [directorAudioTranscript, setDirectorAudioTranscript] = useState('');
    const [directorAudioSourceName, setDirectorAudioSourceName] = useState('');
    const [directorAudioStatus, setDirectorAudioStatus] = useState<string | null>(null);
    const directorStoryboardSnapshots = storyBible.directorStoryboardSnapshots || [];

    useEffect(() => {
        if (!activeDirectorSnapshotId) return;
        const exists = directorStoryboardSnapshots.some((entry) => entry.id === activeDirectorSnapshotId);
        if (!exists) setActiveDirectorSnapshotId(null);
    }, [activeDirectorSnapshotId, directorStoryboardSnapshots]);

    const directorAudioInputRef = useRef<HTMLInputElement>(null);
    const directorPlanInputRef = useRef<HTMLInputElement>(null);

    const buildDirectorSceneSelectionScope = (): DirectorSceneSelectionScope => {
        const rangeStart = Number.parseInt(directorSceneRangeStart, 10);
        const rangeEnd = Number.parseInt(directorSceneRangeEnd, 10);
        return {
            mode: directorSceneSelectionEnabled ? directorSceneTargetMode : 'all',
            rangeStart: Number.isFinite(rangeStart) ? rangeStart : undefined,
            rangeEnd: Number.isFinite(rangeEnd) ? rangeEnd : undefined,
            listInput: directorSceneListInput.trim() || undefined,
            summary: directorSceneScope.summary,
            selectedSceneNumbers: directorSceneScope.selectedSceneNumbers,
        };
    };
    const persistDirectorStoryboardSnapshot = ({
        treatment,
        source,
        nameOverride,
    }: {
        treatment: DirectorTreatment;
        source: 'auto' | 'manual' | 'import';
        nameOverride?: string;
    }) => {
        const timestamp = new Date().toISOString();
        const sceneScope = buildDirectorSceneSelectionScope();
        const defaultName = source === 'auto'
            ? `Director ${sceneScope.summary || 'All scenes'} · ${formatDayTime(timestamp)}`
            : source === 'import'
                ? `Imported plan ${sceneScope.summary || 'All scenes'} · ${formatDayTime(timestamp)}`
                : `Storyboard ${sceneScope.summary || 'All scenes'}`;
        const snapshot: DirectorStoryboardSnapshot = {
            id: `dir-snap-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
            name: (nameOverride || '').trim() || defaultName,
            createdAt: timestamp,
            source,
            directorPersonaId: directorPersona,
            visualStyle: stylePrompt || visualStyle || storyBible.selectedStyle || '',
            sceneSelection: sceneScope,
            treatment: {
                analysis: {
                    mood: treatment.analysis?.mood || '',
                    visualTheme: treatment.analysis?.visualTheme || '',
                    pacing: treatment.analysis?.pacing || '',
                    keySymbols: [...(treatment.analysis?.keySymbols || [])],
                },
                shots: (treatment.shots || []).map((shot) => ({
                    ...shot,
                    visualTriggers: [...(shot.visualTriggers || [])],
                    characters: [...(shot.characters || [])],
                })),
            },
        };

        setStoryBible((prev) => {
            const existing = prev.directorStoryboardSnapshots || [];
            return {
                ...prev,
                directorStoryboardSnapshots: [snapshot, ...existing].slice(0, DIRECTOR_SNAPSHOT_LIMIT),
            };
        });
        setActiveDirectorSnapshotId(snapshot.id);
        return snapshot;
    };
    const handleSaveCurrentDirectorSnapshot = () => {
        if (!directorTreatment) return;
        const saved = persistDirectorStoryboardSnapshot({
            treatment: directorTreatment,
            source: 'manual',
            nameOverride: directorSnapshotName,
        });
        setDirectorSnapshotName('');
        pushUiStatus(`Saved storyboard "${saved.name}".`);
    };
    const handleLoadDirectorSnapshot = (snapshotId: string) => {
        const snapshot = directorStoryboardSnapshots.find((entry) => entry.id === snapshotId);
        if (!snapshot) return;
        setDirectorTreatment(snapshot.treatment);
        setActiveDirectorSnapshotId(snapshot.id);
        if (snapshot.directorPersonaId && directorPersonas.some((persona) => persona.id === snapshot.directorPersonaId)) {
            setDirectorPersona(snapshot.directorPersonaId);
            updateBible({ directorPersona: snapshot.directorPersonaId });
        }
        const scope = snapshot.sceneSelection;
        if (scope?.mode) {
            setDirectorSceneTargetMode(scope.mode);
            if (Number.isFinite(scope.rangeStart)) setDirectorSceneRangeStart(String(scope.rangeStart));
            if (Number.isFinite(scope.rangeEnd)) setDirectorSceneRangeEnd(String(scope.rangeEnd));
            if (scope.mode === 'list') {
                if (scope.listInput && scope.listInput.trim()) {
                    setDirectorSceneListInput(scope.listInput.trim());
                } else if (Array.isArray(scope.selectedSceneNumbers) && scope.selectedSceneNumbers.length > 0) {
                    setDirectorSceneListInput(formatSceneNumberRanges(scope.selectedSceneNumbers));
                }
            }
        }
        pushUiStatus(`Loaded storyboard "${snapshot.name}".`);
    };
    const handleDeleteDirectorSnapshot = (snapshotId: string) => {
        setStoryBible((prev) => ({
            ...prev,
            directorStoryboardSnapshots: (prev.directorStoryboardSnapshots || []).filter((entry) => entry.id !== snapshotId),
        }));
        if (activeDirectorSnapshotId === snapshotId) {
            setActiveDirectorSnapshotId(null);
        }
    };
    const handleUseMissingShotSceneScope = () => {
        if (missingStoryboardSceneNumbers.length === 0) {
            setDirectorSceneTargetMode('all');
            setDirectorSceneListInput('');
            pushUiStatus('All detected scenes already have storyboard shots.');
            return;
        }
        setDirectorSceneTargetMode('list');
        setDirectorSceneListInput(formatSceneNumberRanges(missingStoryboardSceneNumbers));
        pushUiStatus(`Scene scope set to missing shots (${missingStoryboardSceneNumbers.length} scenes).`);
    };

    const applyDirectorTranscriptToScript = (mode: 'replace' | 'append') => {
        const transcript = directorAudioTranscript.trim();
        if (!transcript) {
            setDirectorAudioStatus('No transcript available yet.');
            return;
        }

        const existingScript = (storyBible.script || '').trim();
        const nextScript = mode === 'append' && existingScript
            ? `${existingScript}\n\n${transcript}`
            : transcript;
        const fallbackTitle = directorAudioSourceName
            ? directorAudioSourceName.replace(/\.[^/.]+$/, '')
            : storyBible.title;

        updateBible({
            script: nextScript,
            title: storyBible.title || fallbackTitle,
        });
        setDirectorTreatment(null);
        setActiveDirectorSnapshotId(null);
        setScriptInputMode('paste');
        setActivePhase('script');
        setDirectorAudioStatus(mode === 'append'
            ? 'Transcript appended to Script.'
            : 'Transcript imported into Script.');
        fetchStyleSuggestions(nextScript);
        focusScriptEditorSoon();
    };

    const isVideoTranscriptFile = (file: File) => {
        if (file.type.startsWith('video/')) return true;
        const lower = file.name.toLowerCase();
        return ['.mp4', '.mov', '.m4v', '.webm', '.avi', '.mkv'].some((ext) => lower.endsWith(ext));
    };

    const handleDirectorAudioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;

        if (!apiKeyReady) {
            setError('Add your API key first to transcribe audio in Director Mode.');
            return;
        }

        setError(null);
        const isVideoFile = isVideoTranscriptFile(file);
        setDirectorAudioStatus(`${isVideoFile ? 'Transcribing video' : 'Transcribing audio'} ${file.name}...`);
        setIsDirectorAudioTranscribing(true);
        setIsLoading(`${isVideoFile ? 'Transcribing video' : 'Transcribing audio'} ${file.name}...`);

        try {
            const transcript = (isVideoFile
                ? await transcribeVideo(file)
                : await transcribeAudio({
                    base64: await fileToBase64(file),
                    mimeType: resolveAudioMimeType(file),
                })).trim();

            if (!transcript) {
                throw new Error(`No transcript was returned for this ${isVideoFile ? 'video' : 'audio'} file.`);
            }

            setDirectorAudioTranscript(transcript);
            setDirectorAudioSourceName(file.name);
            setDirectorAudioStatus(`Transcript ready from ${file.name}.`);
        } catch (e) {
            const msg = e instanceof Error ? e.message : 'Failed to transcribe audio.';
            setDirectorAudioStatus(`Transcription failed: ${msg}`);
            handleError(e);
        } finally {
            setIsDirectorAudioTranscribing(false);
            setIsLoading(false);
        }
    };

    const handleRunDirector = async (runOptions?: { background?: boolean; onProgress?: (message: string) => void }) => {
        const background = Boolean(runOptions && typeof runOptions === 'object' && 'background' in runOptions && runOptions.background);
        const report = (message: string | false) => {
            if (background) { if (message && runOptions?.onProgress) runOptions.onProgress(message); return; }
            setIsLoading(message);
        };
        if (!storyBible.script) {
            const message = "Please write or generate a script first.";
            setError(message);
            return null;
        }
        if (directorSceneSelectionEnabled && directorSceneScope.parseError) {
            setError(directorSceneScope.parseError);
            return null;
        }

        const scopedForFeature = directorSceneSelectionEnabled && directorSceneScope.isScoped;
        const scriptForDirector = scopedForFeature
            ? directorSceneScope.scopedScript
            : storyBible.script;
        if (!scriptForDirector || !scriptForDirector.trim()) {
            const message = "Please write or generate a script first.";
            setError(message);
            return null;
        }

        report(scopedForFeature
            ? `Director Agent is analyzing ${directorSceneScope.summary}... (This may take a moment)`
            : "Director Agent is analyzing script... (This may take a moment)");
        setIsDirecting(true);
        try {
            const style = styleForWriters(stylePrompt.trim() || (visualStyle || storyBible.selectedStyle || '').trim());
            const moodboardRefs = Array.from(new Set(moodboardPictures(storyBible).map((m) => (m.label || '').trim()).filter(Boolean))).slice(0, 12);
            const namedRefs = (types: ReferenceItem['type'][]) => references
                .filter((ref) => types.includes(ref.type) && ref.name?.trim())
                .map((ref) => ({ name: ref.name.trim(), description: (ref.description || ref.prompt || '').trim() || undefined }));
            const conceptCharacters = namedRefs(['character']);
            const knownCharacters = new Set(conceptCharacters.map((item) => item.name.toLowerCase()));
            const bibleCharacters = (storyBible.characters || [])
                .filter((c) => c.name?.trim() && !knownCharacters.has(c.name.trim().toLowerCase()))
                .map((c) => ({ name: c.name.trim(), description: c.description?.trim() || undefined }));

            const context = {
                style: style || undefined,
                characters: [...conceptCharacters, ...bibleCharacters],
                environments: namedRefs(['environment']),
                props: namedRefs(['prop', 'product']),
                references: moodboardRefs.length ? moodboardRefs : undefined,
                aspectRatio: referenceAspectRatio,
                productionFormat: storyBible.productionFormat,
                commercialSubject: storyBible.commercialSubject,
                // Persona first, else the Creative DNA mode the project saved; nothing when it chose neither (audit B-016).
                directorStyleRule: (() => {
                    const bias = directorBiasFor({ personaId: directorPersona, dnaMode: storyBible.creativeDNA?.directorMode });
                    return bias ? directorBiasRule(bias) : undefined;
                })(),
            };
            const treatment = await generateViMaxStoryboardSceneByScene(
                scriptForDirector,
                context,
                (msg) => report(msg),
            );
            const remappedTreatment = scopedForFeature
                ? {
                    ...treatment,
                    shots: (() => {
                        // The single-pass director returns no scene numbers; scoped shots still belong to the scoped scene(s).
                        const fallbackScene = directorSceneScope.selectedSceneNumbers[0];
                        const perScene = new Map<number, number>();
                        return (treatment.shots || []).map((shot, index) => {
                        const mapped = mapDirectorScopedSceneNumber(
                            Number.isFinite(shot.sceneNumber) ? Number(shot.sceneNumber) : undefined,
                        );
                        const mappedSceneNumber = Number.isFinite(mapped) ? mapped : fallbackScene;
                        const nextInScene = (perScene.get(Number(mappedSceneNumber)) || 0) + 1;
                        perScene.set(Number(mappedSceneNumber), nextInScene);
                        const sceneShotNumber = Number.isFinite(shot.sceneShotNumber)
                            ? Number(shot.sceneShotNumber)
                            : nextInScene;
                        return {
                            ...shot,
                            shotNumber: Number.isFinite(shot.shotNumber) ? Number(shot.shotNumber) : index + 1,
                            sceneNumber: mappedSceneNumber,
                            sceneShotNumber,
                            shotLabel: Number.isFinite(mappedSceneNumber) && Number.isFinite(sceneShotNumber)
                                ? `${Number(mappedSceneNumber)}.${Number(sceneShotNumber)}`
                                : shot.shotLabel,
                        };
                        });
                    })(),
                }
                : treatment;
            const coveredScenes = Array.from(new Set((remappedTreatment.shots || [])
                .map((shot) => Number(shot.sceneNumber))
                .filter((value) => Number.isFinite(value))));
            remappedTreatment.coverage = { scope: scopedForFeature ? 'scenes' : 'all', sceneNumbers: coveredScenes };
            const validation = validateDirectorTreatment(remappedTreatment);
            if (!validation.ok || !validation.treatment) {
                throw new Error(`The Director returned an invalid plan. Nothing was changed. ${validation.errors.join(' ')}`);
            }
            const validatedTreatment = validation.treatment;
            if (validatedTreatment.warnings?.length) {
                setError(validatedTreatment.warnings.join(' '));
            }
            setDirectorTreatment(validatedTreatment);
            persistDirectorStoryboardSnapshot({
                treatment: validatedTreatment,
                source: 'auto',
            });
            return validatedTreatment;
        } catch (e) {
            handleError(e);
            return null;
        } finally {
            report(false);
            setIsDirecting(false);
        }
    };

    const handleApplyDirectorToStoryboard = (explicitTreatment?: DirectorTreatment | unknown) => {
        const explicit = explicitTreatment && typeof explicitTreatment === 'object' && Array.isArray((explicitTreatment as DirectorTreatment).shots)
            ? (explicitTreatment as DirectorTreatment)
            : null;
        const fallbackSnapshot = activeDirectorSnapshotId
            ? directorStoryboardSnapshots.find((entry) => entry.id === activeDirectorSnapshotId) || directorStoryboardSnapshots[0]
            : directorStoryboardSnapshots[0];
        const treatmentToApply = explicit || directorTreatment || fallbackSnapshot?.treatment || null;

        if (!treatmentToApply) {
            setError('Run the Director Pass first to create a treatment.');
            return { shotCount: 0 };
        }

        const validation = validateDirectorTreatment(treatmentToApply);
        if (!validation.ok || !validation.treatment) {
            setError(`This shot plan is invalid and was not applied. ${validation.errors.join(' ')}`);
            return { shotCount: 0 };
        }
        const validatedTreatment = validation.treatment;

        if (!directorTreatment && fallbackSnapshot) {
            setDirectorTreatment(fallbackSnapshot.treatment);
            setActiveDirectorSnapshotId(fallbackSnapshot.id);
        }

        // Map director shots to project ShotPrompt structure
        const mappedShots: ShotPrompt[] = validatedTreatment.shots.map((shot) => ({
            shot: shot.shotNumber,
            sceneNumber: shot.sceneNumber,
            sceneShotNumber: shot.sceneShotNumber,
            shotLabel: shot.shotLabel || (Number.isFinite(shot.sceneNumber) && Number.isFinite(shot.sceneShotNumber)
                ? `${shot.sceneNumber}.${shot.sceneShotNumber}`
                : undefined),
            sceneSlugline: shot.sceneSlugline,
            prompt: shot.prompt,
            description: shot.description,
            characters: shot.characters || [],
            environment: shot.environment?.trim() || null,
            // The same words-to-fields rule the agent tools use (APP-193): "dolly in" sets the movement dropdown, not only text.
            ...directorMovementFields(shot.cameraMovement),
            shotTypePresetId: resolveShotTypePresetId(shot.shotTypePresetId) || shot.shotTypePresetId,
            lightingPresetId: resolveLightingPresetId(shot.lightingPresetId) || shot.lightingPresetId,
            cameraAngle: shot.cameraAngle,
            visualTriggers: shot.visualTriggers || [],
            imageUrl: undefined,
            videoUrl: undefined,
            isGenerating: false,
            isFilming: false,
            cameraPresetId: undefined,
            lensPresetId: undefined,
        }));

        const alignedShots = mappedShots.map((shot) => {
            const aligned = alignShotToConcept(shot, references);
            return {
                ...aligned,
                contextReferences: buildContextReferencesFromConcept(aligned, references),
            };
        });

        // Replace exactly the scenes this treatment covers (not the current selection); a whole-script run also replaces unnumbered shots.
        const treatmentScenes = Array.from(new Set(alignedShots.map((shot) => shot.sceneNumber).filter((value): value is number => Number.isFinite(value)))).sort((a, b) => a - b);
        const replaceOptions = { replaceUnnumbered: validatedTreatment.coverage?.scope === 'all' };
        const replacedShots = treatmentScenes.length > 0 ? shotsReplacedByMerge(shotPrompts, treatmentScenes, replaceOptions) : shotPrompts;
        const replacedWithMedia = replacedShots.filter((shot) => shot.imageUrl || shot.videoUrl).length;
        const preserved = preserveShotProductionData(replacedShots, alignedShots);
        const merged = mergeShotsIntoScenes(shotPrompts, preserved.shots, treatmentScenes, replaceOptions);
        // The second way to apply: camera, light, movement and line from the new plan; pictures, clips and recordings stay.
        const taken = preserveShotProductionData(replacedShots, alignedShots, { takePlan: true });
        setPendingDirectorApply({
            shots: preserved.shots,
            merged,
            mergedFromPlan: planReplacesSettings(replacedShots, alignedShots) ? mergeShotsIntoScenes(shotPrompts, taken.shots, treatmentScenes, replaceOptions) : undefined,
            treatmentScenes,
            replacedCount: replacedShots.length,
            replacedWithMedia,
            preservedCount: preserved.preserved,
            scoped: validatedTreatment.coverage?.scope === 'scenes',
            ruleFindings: planFindings(preserved.shots.map(ruleShotOf)),
        });
        return { shotCount: alignedShots.length, pending: true };
    };

    const handleDirectorPlanImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;
        try {
            const parsed = JSON.parse(await file.text());
            const validation = validateDirectorTreatment(parsed);
            if (!validation.ok || !validation.treatment) throw new Error(validation.errors.join(' '));
            setDirectorTreatment(validation.treatment);
            persistDirectorStoryboardSnapshot({ treatment: validation.treatment, source: 'import' });
            setError(validation.warnings.length ? `Imported with warnings: ${validation.warnings.join(' ')}` : null);
        } catch (error) {
            setError(`Shot-plan import failed. The current plan was not changed. ${error instanceof Error ? error.message : String(error)}`);
        }
    };

    return { directorTreatment, setDirectorTreatment, pendingDirectorApply, setPendingDirectorApply, activeDirectorSnapshotId, setActiveDirectorSnapshotId, directorSnapshotName, setDirectorSnapshotName, isDirecting, isDirectorVoiceOpen, setIsDirectorVoiceOpen, isDirectorAudioTranscribing, directorAudioTranscript, setDirectorAudioTranscript, directorAudioSourceName, setDirectorAudioSourceName, directorAudioStatus, setDirectorAudioStatus, directorStoryboardSnapshots, directorAudioInputRef, directorPlanInputRef, handleSaveCurrentDirectorSnapshot, handleLoadDirectorSnapshot, handleDeleteDirectorSnapshot, handleUseMissingShotSceneScope, applyDirectorTranscriptToScript, handleDirectorAudioUpload, handleRunDirector, handleApplyDirectorToStoryboard, handleDirectorPlanImport };
}
