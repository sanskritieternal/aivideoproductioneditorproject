import { formatDayTime } from '../../utils/formatDay';
import { CreatureWorkshopTab, ReferenceSheetTab, type CreatureStep } from '../../components/CharacterSheetTabs';
import { isCreatureReference } from '../../utils/characterSheet';
import { hasHiggsfieldApiKey } from '../../services/higgsfieldService';
import React, { useState, useEffect } from 'react';
import type { ReferenceItem, CharacterOutfit } from '../../types';
import { EXPRESSION_CHOICES, EXPRESSION_CHOICES_MORE, materialsFromText, POSE_CHOICES, TURNAROUND_VIEWS, type TurnaroundView } from '../../services/characterSheetPrompts';
import { fileToBase64 } from '../../utils/helpers';
import { appendChanges, CHANGE_SCOPES, describeChange, lockChangeEntries, makeChange, pictureVersionEntry, type ChangeScope } from '../../services/characterHistory';
import { LOCK_GROUPS, LOCK_STATES, lockStateOf, withLockState, cleanLockStates, type LockState } from '../../services/characterLocks';
import { normalizeRelationshipKind, RELATIONSHIP_KINDS, unknownRelationshipNames } from '../../services/characterRelationships';
import type { OutfitImageModel, AngleImageModel } from './outfitAngleModels';
import { OutfitModelSelect, AngleModelSelect } from './ModelSelects';
import { type AnglePreset, CHARACTER_ANGLE_PRESETS, DEFAULT_CHARACTER_ANGLE_IDS, getReferenceAngleMeta, getCameraViewLabel, formatCameraAngleHintFromAngles } from './anglePresets';
import { CHARACTER_BACKGROUND_OPTIONS, CHARACTER_PERSPECTIVE_OPTIONS } from './referenceOptions';
import { CameraAngleControl } from './CameraAngleControl';

export const DEFAULT_SHEET_MODEL = 'seedream-v5-pro-fal-edit';
export const DEFAULT_CLAY_MODEL = 'seedream-v5-pro-fal';

const SHEET_MODEL_OPTIONS = [
    { id: DEFAULT_SHEET_MODEL, label: 'Seedream 5.0 Pro Edit (keeps the base image)' },
    { id: 'nano-banana-2-fal-edit', label: 'Nano Banana 2 Edit (keeps the base image)' },
    { id: 'gpt-image-2-fal-edit', label: 'GPT Image 2 Edit (keeps the base image)' },
    { id: 'project', label: 'Project reference model' },
];
const CLAY_MODEL_OPTIONS = [
    { id: DEFAULT_CLAY_MODEL, label: 'Seedream 5.0 Pro (anatomy, giants)' },
    { id: 'soul-2-hf', label: 'Soul 2 (when the face matters)' },
    { id: 'project', label: 'Project reference model' },
];

export type SheetPictureSpec =
    | { kind: 'turnaround'; view: TurnaroundView }
    | { kind: 'expression'; label: string }
    | { kind: 'pose'; label: string }
    | { kind: 'swatch'; label: string }
    | { kind: 'scale' };

export const CharacterSheetModal: React.FC<{
    character: ReferenceItem;
    onMakeSheetPicture: (characterId: string, spec: SheetPictureSpec) => Promise<string>;
    onClose: () => void;
    onUpdate: (id: string, updates: Partial<ReferenceItem>) => void;
    onUpdateOutfit: (characterId: string, outfitId: string, updates: Partial<CharacterOutfit>) => void;
    onGenerateOutfits: (characterId: string, options?: { count?: number }) => void;
    onGenerateSwimsuitBase: (characterId: string) => void;
    onRegenerateOutfit: (characterId: string, outfitId: string) => void;
    onGenerateCharacterAngles: (characterId: string, options?: { angles?: AnglePreset[]; replaceAngleIds?: string[] }) => void;
    onGenerateOutfitAngles: (characterId: string, outfitId: string) => void;
    onViewFull: (url: string, title?: string) => void;
    showCameraControls: boolean;
    outfitModel: OutfitImageModel;
    onOutfitModelChange: (model: OutfitImageModel) => void;
    outfitSameLabel: string;
    angleModel: AngleImageModel;
    onAngleModelChange: (model: AngleImageModel) => void;
    angleSameLabel: string;
    sheetModel: string;
    onSheetModelChange: (model: string) => void;
    onGenerateSheet: (characterId: string) => void;
    clayModel: string;
    onClayModelChange: (model: string) => void;
    onCreatureStep: (characterId: string, step: CreatureStep, opts?: { materialId?: string }) => void;
    /** Names of the other characters of the project, offered when writing a relationship. */
    otherCharacterNames: string[];
}> = ({
    character,
    onMakeSheetPicture,
    onClose,
    onUpdate,
    onUpdateOutfit,
    onGenerateOutfits,
    onGenerateSwimsuitBase,
    onRegenerateOutfit,
    onGenerateCharacterAngles,
    onGenerateOutfitAngles,
    onViewFull,
    showCameraControls,
    outfitModel,
    onOutfitModelChange,
    outfitSameLabel,
    angleModel,
    onAngleModelChange,
    angleSameLabel,
    sheetModel,
    onSheetModelChange,
    onGenerateSheet,
    clayModel,
    onClayModelChange,
    onCreatureStep,
    otherCharacterNames,
}) => {
        const [activeTab, setActiveTab] = useState<'bio' | 'look' | 'sheet' | 'creature' | 'wardrobe' | 'angles' | 'versions'>('bio');
        // The creature workshop is offered to cast entries that read as creatures, or already have one.
        const showCreatureTab = isCreatureReference(character) || Boolean(character.creature);
        const [outfitCount, setOutfitCount] = useState(4);
        const [lockInput, setLockInput] = useState('');
        const history = character.changeHistory || [];
        const [changeDraft, setChangeDraft] = useState<{ what: string; reason: string; scope: ChangeScope; scene: string }>({ what: '', reason: '', scope: 'permanent', scene: '' });
        const newChange = (input: Parameters<typeof makeChange>[0]) => makeChange(input, () => Date.now(), buildSheetId);
        const [selectedAngles, setSelectedAngles] = useState<AnglePreset[]>(
            CHARACTER_ANGLE_PRESETS.filter((preset) => DEFAULT_CHARACTER_ANGLE_IDS.has(preset.id))
        );
        const [customAngle, setCustomAngle] = useState<{ yaw: number; pitch: number }>({ yaw: 0, pitch: 0 });
        const [regenAngleIds, setRegenAngleIds] = useState<string[]>([]);
        const angleMeta = getReferenceAngleMeta(character);
        const angleUrls = angleMeta.map((meta) => meta.url).filter(Boolean);
        const hasAngles = angleUrls.length > 0;
        const outfits = character.outfits || [];
        const turnaroundUrls: Partial<Record<TurnaroundView, string>> = { ...character.turnaroundUrls };
        const expressionSet = character.expressionSet || [];
        const relationships = character.relationships || [];
        const poseSet = character.poseSet || [];
        const materialSwatches = character.materialSwatches || [];
        const imageVersions = (character.imageVersions || []).filter(Boolean);
        if (character.imageUrl && !imageVersions.includes(character.imageUrl)) {
            imageVersions.push(character.imageUrl);
        }
        const versionNotes = imageVersions.map((_, index) => character.imageVersionNotes?.[index] ?? '');

        useEffect(() => {
            setActiveTab('bio');
            setLockInput('');
            setOutfitCount(4);
            setSelectedAngles(resolveSavedAngles());
            setCustomAngle({ yaw: 0, pitch: 0 });
            setRegenAngleIds([]);
        }, [character.id]);

        const update = (updates: Partial<ReferenceItem>) => onUpdate(character.id, updates);
        const updateOutfit = (outfitId: string, updates: Partial<CharacterOutfit>) => onUpdateOutfit(character.id, outfitId, updates);
        useEffect(() => {
            const presetIds = selectedAngles
                .filter((angle) => CHARACTER_ANGLE_PRESETS.some((preset) => preset.id === angle.id))
                .map((angle) => angle.id);
            const customAngles = selectedAngles.filter(
                (angle) => !CHARACTER_ANGLE_PRESETS.some((preset) => preset.id === angle.id)
            );
            const samePresetIds =
                presetIds.length === (character.anglePresetIds || []).length &&
                presetIds.every((id, index) => id === character.anglePresetIds?.[index]);
            const existingCustom = character.customAnglePresets || [];
            const sameCustom =
                customAngles.length === existingCustom.length &&
                customAngles.every((angle, index) => {
                    const current = existingCustom[index];
                    return (
                        current?.id === angle.id &&
                        current?.label === angle.label &&
                        current?.yaw === angle.yaw &&
                        current?.pitch === angle.pitch
                    );
                });
            if (!samePresetIds || !sameCustom) {
                update({ anglePresetIds: presetIds, customAnglePresets: customAngles });
            }
        }, [character.anglePresetIds, character.customAnglePresets, selectedAngles]);
        useEffect(() => {
            setRegenAngleIds((prev) => {
                const filtered = prev.filter((id) => angleMeta.some((angle) => angle.id === id));
                if (filtered.length === prev.length && filtered.every((id, index) => id === prev[index])) {
                    return prev;
                }
                return filtered;
            });
        }, [angleMeta]);
        const buildSheetId = () => {
            if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
                return crypto.randomUUID();
            }
            return `sheet_${Date.now()}_${Math.random().toString(16).slice(2)}`;
        };
        const fileToDataUrl = async (file: File) => {
            const base64 = await fileToBase64(file);
            const mime = file.type || 'image/png';
            return `data:${mime};base64,${base64}`;
        };
        const appendOutfitReferenceFiles = async (outfit: CharacterOutfit, files: FileList | null) => {
            if (!files || files.length === 0) return;
            const uploaded = await Promise.all(Array.from(files).map((file) => fileToDataUrl(file)));
            const nextUrls = Array.from(new Set([...(outfit.clothingReferenceUrls || []), ...uploaded]));
            updateOutfit(outfit.id, { clothingReferenceUrls: nextUrls });
        };
        const removeOutfitReference = (outfit: CharacterOutfit, url: string) => {
            const nextUrls = (outfit.clothingReferenceUrls || []).filter((item) => item !== url);
            updateOutfit(outfit.id, { clothingReferenceUrls: nextUrls });
        };
        const updateConsistencyLocks = (nextLocks: string[]) => {
            // A lock that was removed leaves no state behind; adding or removing a lock is written to the change history.
            const nextStates = cleanLockStates(nextLocks, character.consistencyLockStates);
            update({
                consistencyLocks: nextLocks,
                consistencyLockStates: nextStates,
                changeHistory: appendChanges(history, lockChangeEntries({ locks: character.consistencyLocks, states: character.consistencyLockStates }, { locks: nextLocks, states: nextStates }, newChange)),
            });
        };
        const handleAddLock = () => {
            const value = lockInput.trim();
            if (!value) return;
            const nextLocks = Array.from(new Set([...(character.consistencyLocks || []), value]));
            updateConsistencyLocks(nextLocks);
            setLockInput('');
        };
        const updateTurnaround = (key: TurnaroundView, url?: string | null) => {
            const next = { ...turnaroundUrls };
            if (url) {
                next[key] = url;
            } else {
                delete next[key];
            }
            update({ turnaroundUrls: next });
        };
        const updateExpressionSet = (id: string, updates: Partial<{ label: string; url: string }>) => {
            const next = expressionSet.map((item) => (item.id === id ? { ...item, ...updates } : item));
            update({ expressionSet: next });
        };
        const updateRelationship = (id: string, updates: Partial<{ withName: string; kind: string; note: string }>) => {
            update({ relationships: relationships.map((item) => (item.id === id ? { ...item, ...updates } : item)) });
        };
        const updatePoseSet = (id: string, updates: Partial<{ label: string; url: string }>) => {
            const next = poseSet.map((item) => (item.id === id ? { ...item, ...updates } : item));
            update({ poseSet: next });
        };
        const updateMaterialSwatches = (id: string, updates: Partial<{ label: string; url: string }>) => {
            const next = materialSwatches.map((item) => (item.id === id ? { ...item, ...updates } : item));
            update({ materialSwatches: next });
        };
        // Generate buttons of the Look tab. One kind runs at a time; each picture is saved as soon as it is made.
        const [sheetBusy, setSheetBusy] = useState<string | null>(null);
        const [sheetError, setSheetError] = useState('');
        // Which button failed, so its message shows beside that button and not only at the top of the tab (APP-103).
        const [sheetErrorKey, setSheetErrorKey] = useState<string | null>(null);
        const [pickedExpressions, setPickedExpressions] = useState<string[]>(['Neutral', 'Happy', 'Sad', 'Angry']);
        const [pickedPoses, setPickedPoses] = useState<string[]>(['Neutral Standing', 'Sitting', 'Walking']);
        const [swatchInput, setSwatchInput] = useState('');
        const hasBasePicture = Boolean(character.imageUrl);
        const suggestedMaterials = materialsFromText(character.description, ...(character.outfits || []).map((outfit) => outfit.prompt));
        const runSheetJob = async (busyKey: string, job: () => Promise<void>) => {
            if (sheetBusy) return;
            setSheetBusy(busyKey);
            setSheetError('');
            setSheetErrorKey(null);
            try { await job(); } catch (error) { setSheetError(error instanceof Error ? error.message : String(error)); setSheetErrorKey(busyKey); } finally { setSheetBusy(null); }
        };
        const makeTurnarounds = (views: TurnaroundView[]) => runSheetJob('turnaround', async () => {
            const next = { ...turnaroundUrls };
            for (const view of views) {
                next[view] = await onMakeSheetPicture(character.id, { kind: 'turnaround', view });
                update({ turnaroundUrls: { ...next } });
            }
        });
        const makeExpressions = () => runSheetJob('expression', async () => {
            const next = [...expressionSet];
            for (const label of pickedExpressions) {
                const url = await onMakeSheetPicture(character.id, { kind: 'expression', label });
                const existing = next.findIndex((item) => item.label.trim().toLowerCase() === label.toLowerCase());
                if (existing >= 0) next[existing] = { ...next[existing], url };
                else next.push({ id: buildSheetId(), label, url });
                update({ expressionSet: [...next] });
            }
        });
        const makePoses = () => runSheetJob('pose', async () => {
            const next = [...poseSet];
            for (const label of pickedPoses) {
                const url = await onMakeSheetPicture(character.id, { kind: 'pose', label });
                const existing = next.findIndex((item) => item.label.trim().toLowerCase() === label.toLowerCase());
                if (existing >= 0) next[existing] = { ...next[existing], url };
                else next.push({ id: buildSheetId(), label, url });
                update({ poseSet: [...next] });
            }
        });
        const makeSwatches = () => runSheetJob('swatch', async () => {
            const wanted = (swatchInput.trim() ? swatchInput.split(',') : suggestedMaterials).map((item) => item.trim()).filter(Boolean).slice(0, 8);
            if (wanted.length === 0) throw new Error('Type the materials first, for example: leather, linen, brass.');
            const next = [...materialSwatches];
            for (const label of wanted) {
                const url = await onMakeSheetPicture(character.id, { kind: 'swatch', label });
                const existing = next.findIndex((item) => item.label.trim().toLowerCase() === label.toLowerCase());
                if (existing >= 0) next[existing] = { ...next[existing], url };
                else next.push({ id: buildSheetId(), label, url });
                update({ materialSwatches: [...next] });
            }
        });
        const makeScaleReference = () => runSheetJob('scale', async () => {
            update({ scaleReferenceUrl: await onMakeSheetPicture(character.id, { kind: 'scale' }) });
        });
        const resolveSavedAngles = () => {
            const savedPresetIds = character.anglePresetIds || [];
            const savedPresets = savedPresetIds
                .map((id) => CHARACTER_ANGLE_PRESETS.find((preset) => preset.id === id))
                .filter(Boolean) as AnglePreset[];
            const savedCustom = (character.customAnglePresets || []).filter(Boolean) as AnglePreset[];
            const combined = [...savedPresets, ...savedCustom];
            const unique: AnglePreset[] = [];
            const seen = new Set<string>();
            for (const angle of combined) {
                if (seen.has(angle.id)) continue;
                seen.add(angle.id);
                unique.push(angle);
            }
            if (unique.length > 0) return unique;
            return CHARACTER_ANGLE_PRESETS.filter((preset) => DEFAULT_CHARACTER_ANGLE_IDS.has(preset.id));
        };
        const toggleAnglePreset = (preset: AnglePreset) => {
            setSelectedAngles((prev) => {
                if (prev.some((item) => item.id === preset.id)) {
                    return prev.filter((item) => item.id !== preset.id);
                }
                return [...prev, preset];
            });
        };
        const handleAddCustomAngle = () => {
            const yaw = customAngle.yaw;
            const pitch = customAngle.pitch;
            const label = `${getCameraViewLabel(yaw)} (${Math.round(yaw)}°/${Math.round(pitch)}°)`;
            const id = `custom-angle-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`;
            setSelectedAngles((prev) => [...prev, { id, label, yaw, pitch }]);
        };
        const handleRemoveAngle = (id: string) => {
            setSelectedAngles((prev) => prev.filter((item) => item.id !== id));
        };
        const handleRenameAngle = (id: string, label: string) => {
            const nextMeta = angleMeta.map((item) => (item.id === id ? { ...item, label } : item));
            update({ multiAngleMeta: nextMeta, multiAngleUrls: nextMeta.map((item) => item.url) });
        };
        const toggleRegenAngle = (id: string) => {
            setRegenAngleIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
        };
        const handleGenerateSelectedAngles = () => {
            if (selectedAngles.length === 0) return;
            onGenerateCharacterAngles(character.id, { angles: selectedAngles });
        };
        const handleRegenerateSelectedAngles = () => {
            if (regenAngleIds.length === 0) return;
            const selectedMeta = angleMeta.filter((angle) => regenAngleIds.includes(angle.id));
            const angles = selectedMeta.map((angle) => {
                if (typeof angle.yaw === 'number' && typeof angle.pitch === 'number') {
                    return {
                        id: angle.angleId || angle.id,
                        label: angle.label || 'Angle',
                        yaw: angle.yaw,
                        pitch: angle.pitch,
                    };
                }
                const byId = angle.angleId
                    ? CHARACTER_ANGLE_PRESETS.find((preset) => preset.id === angle.angleId)
                    : undefined;
                if (byId) return byId;
                const byLabel = angle.label
                    ? CHARACTER_ANGLE_PRESETS.find(
                        (preset) => preset.label.toLowerCase() === angle.label.toLowerCase()
                    )
                    : undefined;
                return (
                    byLabel || {
                        id: angle.angleId || angle.id,
                        label: angle.label || 'Angle',
                        yaw: 0,
                        pitch: 0,
                    }
                );
            });
            onGenerateCharacterAngles(character.id, {
                angles,
                replaceAngleIds: selectedMeta.map((angle) => angle.id),
            });
            setRegenAngleIds([]);
        };

        return (
            <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-6">
                <div className="character-sheet-workspace bg-panel border border-line rounded-2xl shadow-2xl w-full max-w-6xl max-h-[90vh] overflow-hidden flex flex-col">
                    <div className="p-4 border-b border-line flex items-center justify-between">
                        <div>
                            <div className="text-lg font-bold text-fg">{character.name || 'Character Sheet'}</div>
                            <div className="text-xs text-fg-muted">Detailed character reference</div>
                        </div>
                        <div className="flex items-center gap-2">
                            <button
                                onClick={() => onGenerateCharacterAngles(character.id, selectedAngles.length > 0 ? { angles: selectedAngles } : undefined)}
                                className="px-3 py-1.5 rounded text-xs font-semibold bg-accent-fill/80 text-white hover:brightness-110"
                            >
                                {character.isGeneratingAngles ? 'Generating Angles...' : 'Generate Angles'}
                            </button>
                            <button onClick={onClose} className="text-fg-muted hover:text-fg text-xl font-bold">&times;</button>
                        </div>
                    </div>
                    <div className="flex flex-1 overflow-hidden">
                        <div className="w-72 border-r border-line p-4 space-y-3 overflow-y-auto">
                            <div className="aspect-[3/4] bg-surface rounded-xl border border-line overflow-hidden">
                                {character.imageUrl ? (
                                    <img src={character.imageUrl} alt={character.name} className="w-full h-full object-cover" />
                                ) : (
                                    <div className="w-full h-full flex items-center justify-center text-xs text-fg-subtle">
                                        No image yet
                                    </div>
                                )}
                            </div>
                            {character.imageUrl && (
                                <button
                                    onClick={() => onViewFull(character.imageUrl!, character.name)}
                                    className="w-full text-xs font-semibold bg-card hover:bg-raised text-fg py-2 rounded-lg"
                                >
                                    Full View
                                </button>
                            )}
                            {hasAngles && (
                                <div className="space-y-2">
                                    <div className="text-[10px] uppercase tracking-wide text-fg-subtle">Angle Library</div>
                                    <div className="grid grid-cols-3 gap-2">
                                        {angleMeta.map((angle, index) => {
                                            const isSelected = angle.url === character.imageUrl;
                                            const label = angle.label || `Angle ${index + 1}`;
                                            return (
                                                <button
                                                    key={`${character.id}-angle-modal-${angle.id}`}
                                                    type="button"
                                                    onClick={() => update({ imageUrl: angle.url })}
                                                    className={`aspect-square rounded-md overflow-hidden border ${isSelected ? 'border-accent' : 'border-line'}`}
                                                    title={`Set as primary angle (${label})`}
                                                >
                                                    <img src={angle.url} alt={`${character.name} ${label}`} className="w-full h-full object-cover" />
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}
                        </div>
                        <div className="flex-1 flex flex-col overflow-hidden">
                            <div className="flex border-b border-line bg-panel/60">
                                {(['bio', 'look', 'sheet', 'creature', 'wardrobe', 'angles', 'versions'] as const).filter((tab) => tab !== 'creature' || showCreatureTab).map(tab => (
                                    <button
                                        key={tab}
                                        onClick={() => setActiveTab(tab)}
                                        className={`px-4 py-3 text-xs font-semibold uppercase tracking-wide ${activeTab === tab ? 'text-accent border-b-2 border-accent' : 'text-fg-muted hover:text-fg'}`}
                                    >
                                        {tab === 'bio' && 'Bio'}
                                        {tab === 'look' && 'Look'}
                                        {tab === 'sheet' && 'Sheet'}
                                        {tab === 'creature' && 'Creature'}
                                        {tab === 'wardrobe' && 'Wardrobe'}
                                        {tab === 'angles' && 'Angles'}
                                        {tab === 'versions' && 'Versions'}
                                    </button>
                                ))}
                            </div>
                            <div className="flex-1 overflow-y-auto p-5 space-y-4">
                                {activeTab === 'bio' && (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <label className="md:col-span-2 flex flex-wrap items-center gap-2 text-xs font-semibold text-fg">
                                            <input type="checkbox" checked={Boolean(character.useNotesInPrompts)} onChange={(e) => update({ useNotesInPrompts: e.target.checked })} />
                                            Use these notes when drawing and filming
                                            <span className="font-normal text-fg-muted">Rules, gestures, personality and design notes go into the prompts. Backstory, goals and arc stay on the sheet. Off until you switch it on.</span>
                                        </label>
                                        <textarea
                                            value={character.personalityNotes || ''}
                                            onChange={(e) => update({ personalityNotes: e.target.value })}
                                            placeholder="Personality & emotional tone"
                                            rows={3}
                                            className="w-full bg-panel text-fg text-xs p-3 rounded border border-line focus:border-accent"
                                        />
                                        <textarea
                                            value={character.voiceNotes || ''}
                                            onChange={(e) => update({ voiceNotes: e.target.value })}
                                            placeholder="Voice, accent, cadence"
                                            rows={3}
                                            className="w-full bg-panel text-fg text-xs p-3 rounded border border-line focus:border-accent"
                                        />
                                        <textarea
                                            value={character.speechStyle || ''}
                                            onChange={(e) => update({ speechStyle: e.target.value })}
                                            placeholder="Speech style (formal, casual, pace, tone)"
                                            rows={3}
                                            className="w-full bg-panel text-fg text-xs p-3 rounded border border-line focus:border-accent"
                                        />
                                        <textarea
                                            value={character.gestureNotes || ''}
                                            onChange={(e) => update({ gestureNotes: e.target.value })}
                                            placeholder="Gesture / motion notes"
                                            rows={3}
                                            className="w-full bg-panel text-fg text-xs p-3 rounded border border-line focus:border-accent"
                                        />
                                        <textarea
                                            value={character.doDontRules || ''}
                                            onChange={(e) => update({ doDontRules: e.target.value })}
                                            placeholder="Do / Don't rules"
                                            rows={3}
                                            className="w-full bg-panel text-fg text-xs p-3 rounded border border-line focus:border-accent"
                                        />
                                        <textarea
                                            value={character.backstory || ''}
                                            onChange={(e) => update({ backstory: e.target.value })}
                                            placeholder="Backstory & history"
                                            rows={3}
                                            className="w-full bg-panel text-fg text-xs p-3 rounded border border-line focus:border-accent"
                                        />
                                        <textarea
                                            value={character.characterGoals || ''}
                                            onChange={(e) => update({ characterGoals: e.target.value })}
                                            placeholder="Needs, goals, or motivations"
                                            rows={3}
                                            className="w-full bg-panel text-fg text-xs p-3 rounded border border-line focus:border-accent"
                                        />
                                        <textarea
                                            value={character.characterArc || ''}
                                            onChange={(e) => update({ characterArc: e.target.value })}
                                            placeholder="Arc / change over story"
                                            rows={3}
                                            className="w-full bg-panel text-fg text-xs p-3 rounded border border-line focus:border-accent"
                                        />
                                        <div className="space-y-2 col-span-full">
                                            <div className="flex items-center justify-between">
                                                <div className="text-[10px] uppercase tracking-wide text-fg-subtle">Relationships</div>
                                                <button
                                                    type="button"
                                                    onClick={() => update({ relationships: [...relationships, { id: buildSheetId(), withName: '', kind: '' }] })}
                                                    className="text-[10px] px-2 py-1 rounded bg-card text-fg hover:bg-raised"
                                                >
                                                    Add relationship
                                                </button>
                                            </div>
                                            <datalist id={`relationship-names-${character.id}`}>
                                                {otherCharacterNames.map((name) => <option key={name} value={name} />)}
                                            </datalist>
                                            <datalist id="relationship-kinds">
                                                {RELATIONSHIP_KINDS.map((kind) => <option key={kind} value={kind} />)}
                                            </datalist>
                                            {relationships.length === 0 ? (
                                                <div className="text-xs text-fg-subtle">None yet. Say who {character.name || 'this character'} is to the others (a mentor, a rival, a best friend). It is read when two related characters share a shot.</div>
                                            ) : (
                                                <div className="space-y-2">
                                                    {relationships.map((item) => (
                                                        <div key={item.id} className="flex flex-wrap items-center gap-2 bg-panel/70 border border-line rounded-lg p-2">
                                                            <input
                                                                value={item.withName}
                                                                list={`relationship-names-${character.id}`}
                                                                onChange={(e) => updateRelationship(item.id, { withName: e.target.value })}
                                                                placeholder="Who"
                                                                aria-label="Related character"
                                                                className="w-36 bg-panel text-fg text-xs p-2 rounded border border-line focus:border-accent"
                                                            />
                                                            <input
                                                                value={item.kind}
                                                                list="relationship-kinds"
                                                                onChange={(e) => updateRelationship(item.id, { kind: e.target.value })}
                                                                onBlur={(e) => updateRelationship(item.id, { kind: normalizeRelationshipKind(e.target.value) })}
                                                                placeholder="Kind (mentor, rival, ...)"
                                                                aria-label="Kind of relationship"
                                                                className="w-40 bg-panel text-fg text-xs p-2 rounded border border-line focus:border-accent"
                                                            />
                                                            <input
                                                                value={item.note || ''}
                                                                onChange={(e) => updateRelationship(item.id, { note: e.target.value })}
                                                                placeholder="Short note (optional)"
                                                                aria-label="Relationship note"
                                                                className="flex-1 min-w-[140px] bg-panel text-fg text-xs p-2 rounded border border-line focus:border-accent"
                                                            />
                                                            <button type="button" onClick={() => update({ relationships: relationships.filter((entry) => entry.id !== item.id) })} className="text-[10px] text-danger hover:text-danger">Remove</button>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                            {unknownRelationshipNames(relationships, [...otherCharacterNames.map((name) => ({ type: 'character', name })), { type: 'character', name: character.name }]).map((name) => (
                                                <div key={name} className="text-[11px] text-warn">There is no character named "{name}" in this project yet.</div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                                {activeTab === 'look' && (
                                    <div className="space-y-4">
                                        <textarea
                                            value={character.description || ''}
                                            onChange={(e) => update({ description: e.target.value })}
                                            placeholder="Physical description"
                                            rows={3}
                                            className="w-full bg-panel text-fg text-xs p-3 rounded border border-line focus:border-accent"
                                        />
                                        <textarea
                                            value={character.designNotes || ''}
                                            onChange={(e) => update({ designNotes: e.target.value })}
                                            placeholder="Design notes (wardrobe, silhouette, materials)"
                                            rows={3}
                                            className="w-full bg-panel text-fg text-xs p-3 rounded border border-line focus:border-accent"
                                        />
                                        <div className="grid grid-cols-2 gap-3">
                                            <div>
                                                <label className="text-[10px] uppercase tracking-wide text-fg-subtle">Background</label>
                                                <select
                                                    value={character.characterBackground || 'auto'}
                                                    onChange={(e) => update({ characterBackground: e.target.value as any })}
                                                    className="w-full bg-panel text-fg text-xs p-2 rounded border border-line-strong focus:border-accent"
                                                >
                                                    {CHARACTER_BACKGROUND_OPTIONS.map(option => (
                                                        <option key={option.value} value={option.value}>{option.label}</option>
                                                    ))}
                                                </select>
                                            </div>
                                            <div>
                                                <label className="text-[10px] uppercase tracking-wide text-fg-subtle">Perspective</label>
                                                <select
                                                    value={character.characterPerspective || 'auto'}
                                                    onChange={(e) => update({ characterPerspective: e.target.value as any })}
                                                    className="w-full bg-panel text-fg text-xs p-2 rounded border border-line-strong focus:border-accent"
                                                >
                                                    {CHARACTER_PERSPECTIVE_OPTIONS.map(option => (
                                                        <option key={option.value} value={option.value}>{option.label}</option>
                                                    ))}
                                                </select>
                                            </div>
                                        </div>
                                        <div className="space-y-1">
                                            <label className="text-[10px] uppercase tracking-wide text-fg-subtle" htmlFor={`signature-${character.id}`}>Recognition signature</label>
                                            <input
                                                id={`signature-${character.id}`}
                                                value={character.recognitionSignature || ''}
                                                onChange={(e) => update({ recognitionSignature: e.target.value })}
                                                placeholder="What makes them recognisable at a glance (a red scarf, a silver bun, a limp)"
                                                className="w-full bg-panel text-fg text-xs p-2 rounded border border-line focus:border-accent"
                                            />
                                            <p className="text-[10px] text-fg-subtle">One short line. It goes first among the identity details of every picture prompt of this character.</p>
                                        </div>
                                        <div className="space-y-2">
                                            <label className="text-[10px] uppercase tracking-wide text-fg-subtle">Consistency Locks</label>
                                            <div className="flex gap-2">
                                                <input
                                                    value={lockInput}
                                                    onChange={(e) => setLockInput(e.target.value)}
                                                    onKeyDown={(e) => {
                                                        if (e.key === 'Enter') {
                                                            e.preventDefault();
                                                            handleAddLock();
                                                        }
                                                    }}
                                                    placeholder="e.g., face, hair, outfit"
                                                    className="flex-1 bg-panel text-fg text-xs p-2 rounded border border-line focus:border-accent"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={handleAddLock}
                                                    className="px-3 py-2 text-xs font-semibold bg-raised text-fg rounded hover:bg-raised-2"
                                                >
                                                    Add
                                                </button>
                                            </div>
                                            {(character.consistencyLocks || []).length > 0 && (
                                                <div className="flex flex-wrap gap-2">
                                                    {(character.consistencyLocks || []).map((lock) => (
                                                        <span
                                                            key={lock}
                                                            className={`inline-flex items-center gap-1 pl-2 pr-1 py-0.5 text-[10px] rounded-full border ${lockStateOf(character.consistencyLockStates, lock) === 'locked' ? 'bg-accent/20 text-accent border-accent/40' : 'bg-card text-fg-muted border-line'}`}
                                                        >
                                                            {lock}
                                                            <select
                                                                aria-label={`State of ${lock}`}
                                                                value={lockStateOf(character.consistencyLockStates, lock)}
                                                                onChange={(e) => {
                                                                    const nextStates = withLockState(character.consistencyLockStates, lock, e.target.value as LockState);
                                                                    update({
                                                                        consistencyLockStates: nextStates,
                                                                        changeHistory: appendChanges(history, lockChangeEntries({ locks: character.consistencyLocks, states: character.consistencyLockStates }, { locks: character.consistencyLocks, states: nextStates }, newChange)),
                                                                    });
                                                                }}
                                                                className="bg-transparent text-[10px] border-0 focus:ring-0 py-0"
                                                            >
                                                                {LOCK_STATES.map((state) => <option key={state.id} value={state.id}>{state.label}</option>)}
                                                            </select>
                                                            <button
                                                                type="button"
                                                                aria-label={`Remove ${lock}`}
                                                                onClick={() => updateConsistencyLocks((character.consistencyLocks || []).filter((item) => item !== lock))}
                                                                className="px-1 hover:text-fg"
                                                            >
                                                                ×
                                                            </button>
                                                        </span>
                                                    ))}
                                                </div>
                                            )}
                                            <div className="flex flex-wrap gap-1" aria-label="Quick-add lock groups">
                                                {LOCK_GROUPS.filter((group) => !(character.consistencyLocks || []).some((lock) => lock.trim().toLowerCase() === group.toLowerCase())).map((group) => (
                                                    <button
                                                        key={group}
                                                        type="button"
                                                        onClick={() => updateConsistencyLocks([...(character.consistencyLocks || []), group])}
                                                        className="px-2 py-0.5 text-[10px] rounded-full border border-dashed border-line text-fg-subtle hover:text-fg hover:border-accent"
                                                    >
                                                        + {group}
                                                    </button>
                                                ))}
                                            </div>
                                            <textarea
                                                value={character.consistencyNotes || ''}
                                                onChange={(e) => update({ consistencyNotes: e.target.value })}
                                                placeholder="Notes that must stay consistent across versions"
                                                rows={2}
                                                className="w-full bg-panel text-fg text-xs p-3 rounded border border-line focus:border-accent"
                                            />
                                        </div>
                                        <div className="space-y-3">
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <div className="text-[10px] uppercase tracking-wide text-fg-subtle">Turnarounds</div>
                                                <button
                                                    type="button"
                                                    onClick={() => { void makeTurnarounds(TURNAROUND_VIEWS.map((view) => view.key)); }}
                                                    disabled={!hasBasePicture || Boolean(sheetBusy)}
                                                    title={hasBasePicture ? `Makes the ${TURNAROUND_VIEWS.map((view) => view.label.toLowerCase()).join(', ')} pictures from the base picture (${TURNAROUND_VIEWS.length} pictures)` : 'Make the base picture first'}
                                                    className="text-[10px] px-2 py-1 rounded bg-action text-white hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed"
                                                >
                                                    {sheetBusy === 'turnaround' ? 'Generating...' : `Generate turnaround (${TURNAROUND_VIEWS.length} pictures)`}
                                                </button>
                                            </div>
                                            {!hasBasePicture && (
                                                <div className="text-xs text-fg-subtle">These pictures are made from the character&apos;s base picture. Make the base picture first (close this sheet and generate the character), or upload your own below.</div>
                                            )}
                                            {sheetError && sheetErrorKey === 'turnaround' && <div role="alert" className="text-xs text-danger">{sheetError}</div>}
                                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                                {TURNAROUND_VIEWS.map(({ key, label }) => {
                                                    const url = turnaroundUrls[key];
                                                    return (
                                                        <div key={key} className="bg-panel/70 border border-line rounded-lg p-2 space-y-2">
                                                            <div className="text-[10px] text-fg-muted">{label}</div>
                                                            <div className="aspect-[3/4] bg-surface border border-line rounded-md overflow-hidden flex items-center justify-center text-[10px] text-fg-subtle">
                                                                {url ? (
                                                                    <img
                                                                        src={url}
                                                                        alt={`${character.name || 'Character'} ${label}`}
                                                                        className="w-full h-full object-cover"
                                                                        onDoubleClick={() => onViewFull(url, `${character.name || 'Character'} ${label}`)}
                                                                    />
                                                                ) : (
                                                                    <span>No image</span>
                                                                )}
                                                            </div>
                                                            <div className="flex items-center gap-2">
                                                                <label className="text-[10px] bg-card text-fg px-2 py-1 rounded cursor-pointer">
                                                                    Upload
                                                                    <input
                                                                        type="file"
                                                                        accept="image/*"
                                                                        className="hidden"
                                                                        onChange={async (event) => {
                                                                            const inputEl = event.currentTarget;
                                                                            const file = event.target.files?.[0];
                                                                            if (!file) return;
                                                                            const dataUrl = await fileToDataUrl(file);
                                                                            updateTurnaround(key, dataUrl);
                                                                            inputEl.value = '';
                                                                        }}
                                                                    />
                                                                </label>
                                                                {hasBasePicture && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => { void makeTurnarounds([key]); }}
                                                                        disabled={Boolean(sheetBusy)}
                                                                        className="text-[10px] text-accent hover:text-accent disabled:opacity-50"
                                                                    >
                                                                        {url ? 'Again' : 'Generate'}
                                                                    </button>
                                                                )}
                                                                {url && (
                                                                    <>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => updateTurnaround(key, null)}
                                                                            className="text-[10px] text-fg-muted hover:text-fg"
                                                                        >
                                                                            Clear
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => onViewFull(url, `${character.name || 'Character'} ${label}`)}
                                                                            className="text-[10px] text-accent hover:text-accent"
                                                                        >
                                                                            Full
                                                                        </button>
                                                                    </>
                                                                )}
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                        <div className="space-y-3">
                                            <div className="flex items-center justify-between">
                                                <div className="text-[10px] uppercase tracking-wide text-fg-subtle">Expression Set</div>
                                                <button
                                                    type="button"
                                                    onClick={() => update({
                                                        expressionSet: [...expressionSet, { id: buildSheetId(), label: '', url: '' }],
                                                    })}
                                                    className="text-[10px] px-2 py-1 rounded bg-card text-fg hover:bg-raised"
                                                >
                                                    Add Expression
                                                </button>
                                            </div>
                                            <div className="flex flex-wrap items-center gap-2">
                                                {[{ title: 'Core', labels: EXPRESSION_CHOICES as readonly string[] }, { title: 'More', labels: EXPRESSION_CHOICES_MORE as readonly string[] }].map((rowOfChips) => (
                                                    <div key={rowOfChips.title} className="flex w-full flex-wrap items-center gap-2">
                                                        <span className="w-12 text-[10px] uppercase tracking-wide text-fg-subtle">{rowOfChips.title}</span>
                                                        {rowOfChips.labels.map((label) => {
                                                            const picked = pickedExpressions.includes(label);
                                                            return (
                                                                <button
                                                                    key={label}
                                                                    type="button"
                                                                    aria-pressed={picked}
                                                                    onClick={() => setPickedExpressions((prev) => (prev.includes(label) ? prev.filter((item) => item !== label) : [...prev, label]))}
                                                                    className={`px-2 py-1 rounded text-[10px] font-semibold border ${picked ? 'bg-action text-white border-accent' : 'bg-card text-fg-muted border-line hover:border-accent'}`}
                                                                >
                                                                    {label}
                                                                </button>
                                                            );
                                                        })}
                                                    </div>
                                                ))}
                                                <button
                                                    type="button"
                                                    onClick={() => { void makeExpressions(); }}
                                                    disabled={!hasBasePicture || pickedExpressions.length === 0 || Boolean(sheetBusy)}
                                                    title={hasBasePicture ? `Makes ${pickedExpressions.length} face pictures from the base picture` : 'Make the base picture first'}
                                                    className="text-[10px] px-2 py-1 rounded bg-action text-white hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed"
                                                >
                                                    {sheetBusy === 'expression' ? 'Generating...' : `Generate ${pickedExpressions.length} expression${pickedExpressions.length === 1 ? '' : 's'}`}
                                                </button>
                                            </div>
                                            {sheetError && sheetErrorKey === 'expression' && <div role="alert" className="text-xs text-danger">{sheetError}</div>}
                                            {expressionSet.length === 0 ? (
                                                <div className="text-xs text-fg-subtle">No expressions yet.{hasBasePicture ? '' : ' Make the base picture first to generate them.'}</div>
                                            ) : (
                                                <div className="space-y-2">
                                                    {expressionSet.map((item) => (
                                                        <div key={item.id} className="flex flex-wrap items-center gap-3 bg-panel/70 border border-line rounded-lg p-3">
                                                            <div className="w-16 h-16 bg-surface border border-line rounded-md overflow-hidden flex items-center justify-center text-[10px] text-fg-subtle">
                                                                {item.url ? (
                                                                    <img
                                                                        src={item.url}
                                                                        alt={item.label || 'Expression'}
                                                                        className="w-full h-full object-cover"
                                                                        onDoubleClick={() => onViewFull(item.url, item.label || 'Expression')}
                                                                    />
                                                                ) : (
                                                                    <span>None</span>
                                                                )}
                                                            </div>
                                                            <input
                                                                value={item.label}
                                                                onChange={(e) => updateExpressionSet(item.id, { label: e.target.value })}
                                                                placeholder="Expression label"
                                                                className="flex-1 min-w-[160px] bg-panel text-fg text-xs p-2 rounded border border-line focus:border-accent"
                                                            />
                                                            <label className="text-[10px] bg-card text-fg px-2 py-1 rounded cursor-pointer">
                                                                Upload
                                                                <input
                                                                    type="file"
                                                                    accept="image/*"
                                                                    className="hidden"
                                                                    onChange={async (event) => {
                                                                        const inputEl = event.currentTarget;
                                                                        const file = event.target.files?.[0];
                                                                        if (!file) return;
                                                                        const dataUrl = await fileToDataUrl(file);
                                                                        updateExpressionSet(item.id, { url: dataUrl });
                                                                        inputEl.value = '';
                                                                    }}
                                                                />
                                                            </label>
                                                            {item.url && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => updateExpressionSet(item.id, { url: '' })}
                                                                    className="text-[10px] text-fg-muted hover:text-fg"
                                                                >
                                                                    Clear
                                                                </button>
                                                            )}
                                                            <button
                                                                type="button"
                                                                onClick={() => update({ expressionSet: expressionSet.filter((entry) => entry.id !== item.id) })}
                                                                className="text-[10px] text-danger hover:text-danger"
                                                            >
                                                                Remove
                                                            </button>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                        <div className="space-y-3">
                                            <div className="flex items-center justify-between">
                                                <div className="text-[10px] uppercase tracking-wide text-fg-subtle">Pose Set</div>
                                                <button
                                                    type="button"
                                                    onClick={() => update({ poseSet: [...poseSet, { id: buildSheetId(), label: '', url: '' }] })}
                                                    className="text-[10px] px-2 py-1 rounded bg-card text-fg hover:bg-raised"
                                                >
                                                    Add Pose
                                                </button>
                                            </div>
                                            <div className="flex flex-wrap items-center gap-2">
                                                {POSE_CHOICES.map((label) => {
                                                    const picked = pickedPoses.includes(label);
                                                    return (
                                                        <button
                                                            key={label}
                                                            type="button"
                                                            aria-pressed={picked}
                                                            onClick={() => setPickedPoses((prev) => (prev.includes(label) ? prev.filter((item) => item !== label) : [...prev, label]))}
                                                            className={`px-2 py-1 rounded text-[10px] font-semibold border ${picked ? 'bg-action text-white border-accent' : 'bg-card text-fg-muted border-line hover:border-accent'}`}
                                                        >
                                                            {label}
                                                        </button>
                                                    );
                                                })}
                                                <button
                                                    type="button"
                                                    onClick={() => { void makePoses(); }}
                                                    disabled={!hasBasePicture || pickedPoses.length === 0 || Boolean(sheetBusy)}
                                                    title={hasBasePicture ? `Makes ${pickedPoses.length} whole-body pictures from the base picture` : 'Make the base picture first'}
                                                    className="text-[10px] px-2 py-1 rounded bg-action text-white hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed"
                                                >
                                                    {sheetBusy === 'pose' ? 'Generating...' : `Generate ${pickedPoses.length} pose${pickedPoses.length === 1 ? '' : 's'}`}
                                                </button>
                                            </div>
                                            {sheetError && sheetErrorKey === 'pose' && <div role="alert" className="text-xs text-danger">{sheetError}</div>}
                                            {poseSet.length === 0 ? (
                                                <div className="text-xs text-fg-subtle">No poses yet.{hasBasePicture ? '' : ' Make the base picture first to generate them.'}</div>
                                            ) : (
                                                <div className="space-y-2">
                                                    {poseSet.map((item) => (
                                                        <div key={item.id} className="flex flex-wrap items-center gap-3 bg-panel/70 border border-line rounded-lg p-3">
                                                            <div className="w-16 h-20 bg-surface border border-line rounded-md overflow-hidden flex items-center justify-center text-[10px] text-fg-subtle">
                                                                {item.url ? (
                                                                    <img
                                                                        src={item.url}
                                                                        alt={item.label || 'Pose'}
                                                                        className="w-full h-full object-cover"
                                                                        onDoubleClick={() => onViewFull(item.url, item.label || 'Pose')}
                                                                    />
                                                                ) : (
                                                                    <span>None</span>
                                                                )}
                                                            </div>
                                                            <input
                                                                value={item.label}
                                                                onChange={(e) => updatePoseSet(item.id, { label: e.target.value })}
                                                                placeholder="Pose label"
                                                                className="flex-1 min-w-[160px] bg-panel text-fg text-xs p-2 rounded border border-line focus:border-accent"
                                                            />
                                                            <label className="text-[10px] bg-card text-fg px-2 py-1 rounded cursor-pointer">
                                                                Upload
                                                                <input
                                                                    type="file"
                                                                    accept="image/*"
                                                                    className="hidden"
                                                                    onChange={async (event) => {
                                                                        const inputEl = event.currentTarget;
                                                                        const file = event.target.files?.[0];
                                                                        if (!file) return;
                                                                        const dataUrl = await fileToDataUrl(file);
                                                                        updatePoseSet(item.id, { url: dataUrl });
                                                                        inputEl.value = '';
                                                                    }}
                                                                />
                                                            </label>
                                                            {item.url && (
                                                                <button type="button" onClick={() => updatePoseSet(item.id, { url: '' })} className="text-[10px] text-fg-muted hover:text-fg">Clear</button>
                                                            )}
                                                            <button type="button" onClick={() => update({ poseSet: poseSet.filter((entry) => entry.id !== item.id) })} className="text-[10px] text-danger hover:text-danger">Remove</button>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                        <div className="space-y-3">
                                            <div className="flex items-center justify-between">
                                                <div className="text-[10px] uppercase tracking-wide text-fg-subtle">Materials & Texture Swatches</div>
                                                <button
                                                    type="button"
                                                    onClick={() => update({
                                                        materialSwatches: [...materialSwatches, { id: buildSheetId(), label: '', url: '' }],
                                                    })}
                                                    className="text-[10px] px-2 py-1 rounded bg-card text-fg hover:bg-raised"
                                                >
                                                    Add Swatch
                                                </button>
                                            </div>
                                            <div className="flex flex-wrap items-center gap-2">
                                                <input
                                                    value={swatchInput}
                                                    onChange={(e) => setSwatchInput(e.target.value)}
                                                    placeholder={suggestedMaterials.length ? `Materials, e.g. ${suggestedMaterials.join(', ')}` : 'Materials, e.g. leather, linen, brass'}
                                                    className="flex-1 min-w-[200px] bg-panel text-fg text-xs p-2 rounded border border-line focus:border-accent"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => { void makeSwatches(); }}
                                                    disabled={Boolean(sheetBusy)}
                                                    title="Makes one flat close-up picture per material (no base picture needed)"
                                                    className="text-[10px] px-2 py-1 rounded bg-action text-white hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed"
                                                >
                                                    {sheetBusy === 'swatch' ? 'Generating...' : 'Generate swatches'}
                                                </button>
                                            </div>
                                            {sheetError && sheetErrorKey === 'swatch' && <div role="alert" className="text-xs text-danger">{sheetError}</div>}
                                            {materialSwatches.length === 0 ? (
                                                <div className="text-xs text-fg-subtle">No swatches yet. Leave the box empty to use the materials found in the description{suggestedMaterials.length ? ` (${suggestedMaterials.join(', ')})` : ''}.</div>
                                            ) : (
                                                <div className="space-y-2">
                                                    {materialSwatches.map((item) => (
                                                        <div key={item.id} className="flex flex-wrap items-center gap-3 bg-panel/70 border border-line rounded-lg p-3">
                                                            <div className="w-16 h-16 bg-surface border border-line rounded-md overflow-hidden flex items-center justify-center text-[10px] text-fg-subtle">
                                                                {item.url ? (
                                                                    <img
                                                                        src={item.url}
                                                                        alt={item.label || 'Swatch'}
                                                                        className="w-full h-full object-cover"
                                                                        onDoubleClick={() => onViewFull(item.url, item.label || 'Swatch')}
                                                                    />
                                                                ) : (
                                                                    <span>None</span>
                                                                )}
                                                            </div>
                                                            <input
                                                                value={item.label}
                                                                onChange={(e) => updateMaterialSwatches(item.id, { label: e.target.value })}
                                                                placeholder="Material label"
                                                                className="flex-1 min-w-[160px] bg-panel text-fg text-xs p-2 rounded border border-line focus:border-accent"
                                                            />
                                                            <label className="text-[10px] bg-card text-fg px-2 py-1 rounded cursor-pointer">
                                                                Upload
                                                                <input
                                                                    type="file"
                                                                    accept="image/*"
                                                                    className="hidden"
                                                                    onChange={async (event) => {
                                                                        const inputEl = event.currentTarget;
                                                                        const file = event.target.files?.[0];
                                                                        if (!file) return;
                                                                        const dataUrl = await fileToDataUrl(file);
                                                                        updateMaterialSwatches(item.id, { url: dataUrl });
                                                                        inputEl.value = '';
                                                                    }}
                                                                />
                                                            </label>
                                                            {item.url && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => updateMaterialSwatches(item.id, { url: '' })}
                                                                    className="text-[10px] text-fg-muted hover:text-fg"
                                                                >
                                                                    Clear
                                                                </button>
                                                            )}
                                                            <button
                                                                type="button"
                                                                onClick={() => update({ materialSwatches: materialSwatches.filter((entry) => entry.id !== item.id) })}
                                                                className="text-[10px] text-danger hover:text-danger"
                                                            >
                                                                Remove
                                                            </button>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                        <div className="space-y-3">
                                            <div className="text-[10px] uppercase tracking-wide text-fg-subtle">Scale Reference</div>
                                            <div className="flex flex-wrap items-start gap-3 bg-panel/70 border border-line rounded-lg p-3">
                                                <div className="w-24 h-24 bg-surface border border-line rounded-md overflow-hidden flex items-center justify-center text-[10px] text-fg-subtle">
                                                    {character.scaleReferenceUrl ? (
                                                        <img
                                                            src={character.scaleReferenceUrl}
                                                            alt="Scale reference"
                                                            className="w-full h-full object-cover"
                                                            onDoubleClick={() => onViewFull(character.scaleReferenceUrl!, 'Scale reference')}
                                                        />
                                                    ) : (
                                                        <span>None</span>
                                                    )}
                                                </div>
                                                <div className="flex-1 min-w-[200px] space-y-2">
                                                    <div className="flex items-center gap-2">
                                                        <label className="text-[10px] bg-card text-fg px-2 py-1 rounded cursor-pointer">
                                                            Upload
                                                            <input
                                                                type="file"
                                                                accept="image/*"
                                                                className="hidden"
                                                                onChange={async (event) => {
                                                                    const inputEl = event.currentTarget;
                                                                    const file = event.target.files?.[0];
                                                                    if (!file) return;
                                                                    const dataUrl = await fileToDataUrl(file);
                                                                    update({ scaleReferenceUrl: dataUrl });
                                                                    inputEl.value = '';
                                                                }}
                                                            />
                                                        </label>
                                                        {hasBasePicture && (
                                                            <button
                                                                type="button"
                                                                onClick={() => { void makeScaleReference(); }}
                                                                disabled={Boolean(sheetBusy)}
                                                                title="Makes one full-body picture next to a measuring marker, using the scale notes"
                                                                className="text-[10px] bg-action text-white px-2 py-1 rounded hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed"
                                                            >
                                                                {sheetBusy === 'scale' ? 'Generating...' : character.scaleReferenceUrl ? 'Generate again' : 'Generate'}
                                                            </button>
                                                        )}
                                                        {sheetError && sheetErrorKey === 'scale' && <span role="alert" className="text-[10px] text-danger">{sheetError}</span>}
                                                        {character.scaleReferenceUrl && (
                                                            <button
                                                                type="button"
                                                                onClick={() => update({ scaleReferenceUrl: '' })}
                                                                className="text-[10px] text-fg-muted hover:text-fg"
                                                            >
                                                                Clear
                                                            </button>
                                                        )}
                                                    </div>
                                                    <textarea
                                                        value={character.scaleReferenceNote || ''}
                                                        onChange={(e) => update({ scaleReferenceNote: e.target.value })}
                                                        placeholder="Scale notes (height, proportions, comparison object)"
                                                        rows={2}
                                                        className="w-full bg-panel text-fg text-xs p-2 rounded border border-line focus:border-accent"
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                )}
                                {activeTab === 'sheet' && (
                                    <ReferenceSheetTab
                                        character={character}
                                        model={sheetModel}
                                        modelOptions={SHEET_MODEL_OPTIONS}
                                        onModelChange={onSheetModelChange}
                                        onGenerate={() => onGenerateSheet(character.id)}
                                        onUpdate={(updates) => onUpdate(character.id, updates)}
                                        onViewFull={onViewFull}
                                    />
                                )}
                                {activeTab === 'creature' && (
                                    <CreatureWorkshopTab
                                        character={character}
                                        clayModel={clayModel}
                                        clayModelOptions={CLAY_MODEL_OPTIONS}
                                        onClayModelChange={onClayModelChange}
                                        hasHiggsfield={hasHiggsfieldApiKey()}
                                        onRunStep={(step, opts) => onCreatureStep(character.id, step, opts)}
                                        onUpdateCreature={(updates) => onUpdate(character.id, { creature: { ...(character.creature || {}), ...updates } })}
                                        onUseResult={(url, asSheet) => onUpdate(character.id, asSheet
                                            ? { characterSheetUrl: url, characterSheetVersions: [...(character.characterSheetVersions || []), url] }
                                            : { imageUrl: url, imageVersions: [...(character.imageVersions || []).filter((v) => v !== url), url], selectedVersionIndex: undefined })}
                                        onViewFull={onViewFull}
                                    />
                                )}
                                {activeTab === 'wardrobe' && (
                                    <div className="space-y-4">
                                        <div className="flex items-center justify-between">
                                            <div className="text-sm font-semibold text-fg">Outfit Variations</div>
                                            <div className="flex items-center gap-2">
                                                <OutfitModelSelect value={outfitModel} onChange={onOutfitModelChange} sameLabel={outfitSameLabel} />
                                                <select
                                                    value={outfitCount}
                                                    onChange={(e) => setOutfitCount(Number(e.target.value) || 4)}
                                                    className="bg-card text-fg text-xs px-2 py-1.5 rounded border border-line"
                                                >
                                                    <option value={1}>1 outfit</option>
                                                    <option value={2}>2 outfits</option>
                                                    <option value={3}>3 outfits</option>
                                                    <option value={4}>4 outfits</option>
                                                    <option value={5}>5 outfits</option>
                                                    <option value={6}>6 outfits</option>
                                                    <option value={7}>7 outfits</option>
                                                </select>
                                                <button
                                                    onClick={() => onGenerateOutfits(character.id, { count: outfitCount })}
                                                    className="text-xs px-3 py-1.5 rounded bg-accent-fill/80 text-white hover:brightness-110"
                                                >
                                                    {character.isGeneratingOutfits ? 'Generating...' : 'Generate Outfits'}
                                                </button>
                                            </div>
                                        </div>
                                        <div className="bg-panel/70 border border-line rounded-xl p-3 space-y-3">
                                            <div className="flex items-center justify-between">
                                                <div className="text-[10px] uppercase tracking-wide text-fg-subtle">Swimsuit Base (Character)</div>
                                                <div className="text-[10px] text-fg-subtle">
                                                    {character.swimsuitBaseUrl ? 'Configured' : 'Optional, recommended'}
                                                </div>
                                            </div>
                                            <div className="flex items-start gap-3">
                                                <div className="w-20 h-20 bg-surface border border-line rounded-md overflow-hidden flex items-center justify-center text-[10px] text-fg-subtle">
                                                    {character.swimsuitBaseUrl ? (
                                                        <img
                                                            src={character.swimsuitBaseUrl}
                                                            alt={`${character.name} swimsuit base`}
                                                            className="w-full h-full object-cover"
                                                            onDoubleClick={() => onViewFull(character.swimsuitBaseUrl!, `${character.name} swimsuit base`)}
                                                        />
                                                    ) : (
                                                        <span>No base</span>
                                                    )}
                                                </div>
                                                <div className="flex-1 min-w-[200px] space-y-2">
                                                    <div className="text-[10px] text-fg-muted">
                                                        This base is combined with outfit references to generate a clean outfit reference in white studio background and T-pose.
                                                    </div>
                                                    <div className="text-[10px] text-fg-subtle">
                                                        Auto model routing: Nano Banana 2 (default) -&gt; Seedream v5 Lite for child profiles.
                                                    </div>
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <label className="text-[10px] bg-card text-fg px-2 py-1 rounded cursor-pointer">
                                                            Upload Base
                                                            <input
                                                                type="file"
                                                                accept="image/*"
                                                                className="hidden"
                                                                onChange={async (event) => {
                                                                    const inputEl = event.currentTarget;
                                                                    const file = event.target.files?.[0];
                                                                    if (!file) return;
                                                                    const dataUrl = await fileToDataUrl(file);
                                                                    update({ swimsuitBaseUrl: dataUrl });
                                                                    inputEl.value = '';
                                                                }}
                                                            />
                                                        </label>
                                                        {character.imageUrl && (
                                                            <button
                                                                type="button"
                                                                onClick={() => update({ swimsuitBaseUrl: character.imageUrl || undefined })}
                                                                className="text-[10px] bg-card text-fg px-2 py-1 rounded hover:bg-raised"
                                                            >
                                                                Use Current Character
                                                            </button>
                                                        )}
                                                        {character.imageUrl && (
                                                            <button
                                                                type="button"
                                                                onClick={() => onGenerateSwimsuitBase(character.id)}
                                                                disabled={!!character.isGeneratingSwimsuitBase}
                                                                className="text-[10px] bg-action text-white px-2 py-1 rounded hover:brightness-110 disabled:opacity-60 disabled:cursor-not-allowed"
                                                            >
                                                                {character.isGeneratingSwimsuitBase ? 'Generating Base...' : 'AI Swimsuit Base'}
                                                            </button>
                                                        )}
                                                        {character.swimsuitBaseUrl && (
                                                            <button
                                                                type="button"
                                                                onClick={() => update({ swimsuitBaseUrl: '' })}
                                                                className="text-[10px] text-fg-muted hover:text-fg"
                                                            >
                                                                Clear
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                        {outfits.length === 0 && (
                                            <div className="text-xs text-fg-subtle">No outfits generated yet.{hasBasePicture ? '' : ' Outfits are made from the base picture: make the base picture first.'}</div>
                                        )}
                                        <div className="space-y-3">
                                            {outfits.map(outfit => {
                                                const outfitRefs = (outfit.clothingReferenceUrls || []).filter(Boolean);
                                                const outfitRefCount = outfitRefs.length;
                                                return (
                                                    <div key={outfit.id} className="bg-panel/70 border border-line rounded-xl p-4 space-y-3">
                                                        <div className="flex gap-4">
                                                            <div className="w-28 h-28 bg-card rounded-lg overflow-hidden flex items-center justify-center text-[10px] text-fg-subtle">
                                                                {outfit.imageUrl ? (
                                                                    <img src={outfit.imageUrl} className="w-full h-full object-cover" alt={outfit.name} />
                                                                ) : (
                                                                    <span>No image</span>
                                                                )}
                                                            </div>
                                                            <div className="flex-1 space-y-2">
                                                                <input
                                                                    value={outfit.name}
                                                                    onChange={(e) => updateOutfit(outfit.id, { name: e.target.value })}
                                                                    className="w-full bg-card text-fg text-xs p-2 rounded border border-line focus:border-accent"
                                                                />
                                                                <textarea
                                                                    value={outfit.prompt}
                                                                    onChange={(e) => updateOutfit(outfit.id, { prompt: e.target.value })}
                                                                    rows={2}
                                                                    className="w-full bg-card text-fg text-[10px] p-2 rounded border border-line focus:border-accent"
                                                                />
                                                                <div className="text-[10px] text-fg-subtle">
                                                                    {(character.swimsuitBaseUrl ? 'Swimsuit base active' : 'No swimsuit base') + ` · ${outfitRefCount} outfit ref${outfitRefCount === 1 ? '' : 's'}`}
                                                                </div>
                                                                <div className="space-y-2">
                                                                    <div className="flex items-center justify-between">
                                                                        <div className="text-[10px] uppercase tracking-wide text-fg-subtle">Outfit References</div>
                                                                        <label className="text-[10px] bg-raised text-fg px-2 py-1 rounded cursor-pointer hover:bg-raised-2">
                                                                            Add Refs
                                                                            <input
                                                                                type="file"
                                                                                accept="image/*"
                                                                                multiple
                                                                                className="hidden"
                                                                                onChange={async (event) => {
                                                                                    const inputEl = event.currentTarget;
                                                                                    await appendOutfitReferenceFiles(outfit, event.target.files);
                                                                                    inputEl.value = '';
                                                                                }}
                                                                            />
                                                                        </label>
                                                                    </div>
                                                                    <div className="text-[10px] text-warn">
                                                                        Use garment-only refs (no person/model/mannequin visible).
                                                                    </div>
                                                                    {outfitRefs.length === 0 ? (
                                                                        <div className="text-[10px] text-fg-subtle">
                                                                            Add garment references (e.g. jacket, pants, shoes) without any human in frame.
                                                                        </div>
                                                                    ) : (
                                                                        <div className="flex gap-2 overflow-x-auto custom-scrollbar pb-1">
                                                                            {outfitRefs.map((url, index) => (
                                                                                <div key={`${outfit.id}-cloth-ref-${index}`} className="relative w-16 h-16 rounded-md overflow-hidden border border-line flex-shrink-0 bg-panel">
                                                                                    <button
                                                                                        type="button"
                                                                                        onClick={() => onViewFull(url, `${outfit.name} reference ${index + 1}`)}
                                                                                        className="absolute inset-0"
                                                                                    >
                                                                                        <img src={url} alt={`${outfit.name} reference ${index + 1}`} className="w-full h-full object-cover" />
                                                                                    </button>
                                                                                    <button
                                                                                        type="button"
                                                                                        onClick={(event) => {
                                                                                            event.stopPropagation();
                                                                                            removeOutfitReference(outfit, url);
                                                                                        }}
                                                                                        className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/70 text-white text-[10px] leading-none flex items-center justify-center"
                                                                                        title="Remove reference"
                                                                                    >
                                                                                        ×
                                                                                    </button>
                                                                                </div>
                                                                            ))}
                                                                        </div>
                                                                    )}
                                                                </div>
                                                                <div className="flex flex-wrap gap-2">
                                                                    <button
                                                                        onClick={() => onRegenerateOutfit(character.id, outfit.id)}
                                                                        className="text-[10px] px-2 py-1 rounded bg-raised text-fg hover:bg-raised-2"
                                                                    >
                                                                        {outfit.isGenerating ? 'Generating...' : 'Regenerate'}
                                                                    </button>
                                                                    <button
                                                                        onClick={() => onGenerateOutfitAngles(character.id, outfit.id)}
                                                                        className="text-[10px] px-2 py-1 rounded bg-action text-white hover:brightness-110"
                                                                    >
                                                                        {outfit.isGeneratingAngles ? 'Angles...' : 'Generate Angles'}
                                                                    </button>
                                                                </div>
                                                            </div>
                                                        </div>
                                                        {showCameraControls && (
                                                            <CameraAngleControl
                                                                yaw={outfit.cameraYaw}
                                                                pitch={outfit.cameraPitch}
                                                                onChange={(next) => updateOutfit(outfit.id, next)}
                                                            />
                                                        )}
                                                        {(outfit.multiAngleUrls || []).length > 0 && (
                                                            <div className="space-y-1">
                                                                <div className="text-[10px] uppercase tracking-wide text-fg-subtle">Outfit Angles</div>
                                                                <div className="flex gap-2 overflow-x-auto custom-scrollbar pb-1">
                                                                    {(outfit.multiAngleUrls || []).map((url, index) => (
                                                                        <button
                                                                            key={`${outfit.id}-angle-${index}`}
                                                                            type="button"
                                                                            onClick={() => updateOutfit(outfit.id, { imageUrl: url })}
                                                                            className={`w-16 h-16 rounded-md overflow-hidden border ${url === outfit.imageUrl ? 'border-accent' : 'border-line'} flex-shrink-0`}
                                                                            title="Set as primary angle"
                                                                        >
                                                                            <img src={url} alt={`${outfit.name} angle ${index + 1}`} className="w-full h-full object-cover" />
                                                                        </button>
                                                                    ))}
                                                                </div>
                                                            </div>
                                                        )}
                                                    </div>
                                                )
                                            })}
                                        </div>
                                    </div>
                                )}
                                {activeTab === 'angles' && (
                                    <div className="space-y-4">
                                        <div className="flex items-center justify-between gap-2">
                                            <div className="text-[10px] text-fg-subtle">Angle model</div>
                                            <AngleModelSelect value={angleModel} onChange={onAngleModelChange} sameLabel={angleSameLabel} />
                                        </div>
                                        <div className="bg-panel/60 border border-line rounded-xl p-4 space-y-4">
                                            <div className="text-[10px] text-fg-muted">
                                                Default set: Left Side, Right Side, Back, Face Close-Up.
                                            </div>
                                            <div>
                                                <div className="text-[10px] uppercase tracking-wide text-fg-subtle mb-2">Preset Angles</div>
                                                <div className="flex flex-wrap gap-2">
                                                    {CHARACTER_ANGLE_PRESETS.map((preset) => {
                                                        const selected = selectedAngles.some((item) => item.id === preset.id);
                                                        return (
                                                            <button
                                                                key={preset.id}
                                                                type="button"
                                                                onClick={() => toggleAnglePreset(preset)}
                                                                className={`px-2 py-1 rounded text-[10px] font-semibold border ${selected
                                                                    ? 'bg-action text-white border-accent'
                                                                    : 'bg-card text-fg-muted border-line hover:border-accent'
                                                                    }`}
                                                            >
                                                                {preset.label}
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                            <div>
                                                <div className="text-[10px] uppercase tracking-wide text-fg-subtle mb-2">Custom Angle</div>
                                                <CameraAngleControl
                                                    yaw={customAngle.yaw}
                                                    pitch={customAngle.pitch}
                                                    onChange={(next) => setCustomAngle({ yaw: next.cameraYaw, pitch: next.cameraPitch })}
                                                />
                                                <div className="mt-2 flex items-center justify-between gap-2">
                                                    <span className="text-[10px] text-fg-muted">
                                                        {formatCameraAngleHintFromAngles(customAngle.yaw, customAngle.pitch)}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={handleAddCustomAngle}
                                                        className="text-[10px] text-accent hover:text-accent font-semibold"
                                                    >
                                                        Add Angle
                                                    </button>
                                                </div>
                                            </div>
                                            <div>
                                                <div className="text-[10px] uppercase tracking-wide text-fg-subtle mb-2">Selected Angles</div>
                                                {selectedAngles.length === 0 ? (
                                                    <div className="text-[10px] text-fg-subtle">Pick at least one angle to generate.</div>
                                                ) : (
                                                    <div className="flex flex-wrap gap-2">
                                                        {selectedAngles.map((angle) => (
                                                            <div
                                                                key={angle.id}
                                                                className="flex items-center gap-1 bg-card border border-line rounded-full px-2 py-1 text-[10px] text-fg"
                                                            >
                                                                <span>{angle.label}</span>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleRemoveAngle(angle.id)}
                                                                    className="text-fg-muted hover:text-fg"
                                                                >
                                                                    &times;
                                                                </button>
                                                            </div>
                                                        ))}
                                                    </div>
                                                )}
                                                <div className="mt-3 flex items-center gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={handleGenerateSelectedAngles}
                                                        disabled={selectedAngles.length === 0 || character.isGeneratingAngles}
                                                        className="px-3 py-1.5 rounded text-xs font-semibold bg-accent-fill/80 text-white hover:brightness-110 disabled:opacity-50"
                                                    >
                                                        {character.isGeneratingAngles ? 'Generating...' : 'Generate Selected Angles'}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setSelectedAngles([])}
                                                        className="text-[10px] text-fg-muted hover:text-fg"
                                                    >
                                                        Clear
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                        {hasAngles ? (
                                            <div className="space-y-3">
                                                <div className="flex flex-wrap items-center justify-between gap-3">
                                                    <div className="text-sm text-fg-muted">Click an angle to set it as the primary image.</div>
                                                    <div className="flex items-center gap-2">
                                                        <button
                                                            type="button"
                                                            onClick={() => setRegenAngleIds(angleMeta.map((item) => item.id))}
                                                            className="text-[10px] text-fg-muted hover:text-fg"
                                                        >
                                                            Select all
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => setRegenAngleIds([])}
                                                            className="text-[10px] text-fg-muted hover:text-fg"
                                                        >
                                                            Clear
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={handleRegenerateSelectedAngles}
                                                            disabled={regenAngleIds.length === 0 || character.isGeneratingAngles}
                                                            className="px-3 py-1.5 rounded text-[10px] font-semibold bg-accent-fill/80 text-white hover:brightness-110 disabled:opacity-50"
                                                        >
                                                            {character.isGeneratingAngles ? 'Regenerating...' : 'Regenerate Selected'}
                                                        </button>
                                                    </div>
                                                </div>
                                                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                                                    {angleMeta.map((angle, index) => (
                                                        <div
                                                            key={`${character.id}-angles-tab-${angle.id}`}
                                                            className="bg-panel/60 border border-line rounded-lg p-2 space-y-2"
                                                        >
                                                            <button
                                                                type="button"
                                                                onClick={() => update({ imageUrl: angle.url })}
                                                                className={`w-full aspect-square rounded-md overflow-hidden border ${angle.url === character.imageUrl ? 'border-accent' : 'border-line'}`}
                                                            >
                                                                <img src={angle.url} alt={`${character.name} angle ${index + 1}`} className="w-full h-full object-cover" />
                                                            </button>
                                                            <input
                                                                value={angle.label || ''}
                                                                onChange={(e) => handleRenameAngle(angle.id, e.target.value)}
                                                                placeholder={`Angle ${index + 1}`}
                                                                className="w-full bg-panel text-fg text-[10px] p-2 rounded border border-line focus:border-accent"
                                                            />
                                                            <label className="flex items-center gap-2 text-[10px] text-fg-muted">
                                                                <input
                                                                    type="checkbox"
                                                                    checked={regenAngleIds.includes(angle.id)}
                                                                    onChange={() => toggleRegenAngle(angle.id)}
                                                                    className="rounded border-line-strong bg-card"
                                                                />
                                                                Re-generate
                                                            </label>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="text-sm text-fg-subtle">No angles generated yet.{hasBasePicture ? '' : ' Angles are made from the base picture: make the base picture first.'}</div>
                                        )}
                                    </div>
                                )}
                                {activeTab === 'versions' && (
                                    <div className="space-y-4">
                                        {imageVersions.length === 0 ? (
                                            <div className="text-sm text-fg-subtle">No versions saved yet. Each picture made for this character is kept here once the base picture exists.</div>
                                        ) : (
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                {imageVersions.map((url, index) => {
                                                    const isSelected = index === (character.selectedVersionIndex ?? (imageVersions.length - 1));
                                                    return (
                                                        <div key={`version-${index}`} className="bg-panel/70 border border-line rounded-xl p-3 space-y-2">
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    const entry = pictureVersionEntry(character.selectedVersionIndex ?? (imageVersions.length - 1), index, newChange);
                                                                    update({ selectedVersionIndex: index, imageUrl: url, ...(entry ? { changeHistory: appendChanges(history, [entry]) } : {}) });
                                                                }}
                                                                className={`w-full aspect-[3/4] rounded-lg overflow-hidden border ${isSelected ? 'border-accent' : 'border-line'}`}
                                                                title="Set as primary"
                                                            >
                                                                <img src={url} alt={`Version ${index + 1}`} className="w-full h-full object-cover" />
                                                            </button>
                                                            <div className="text-[10px] uppercase tracking-wide text-fg-subtle">Version {index + 1}</div>
                                                            <textarea
                                                                value={versionNotes[index] || ''}
                                                                onChange={(e) => {
                                                                    const nextNotes = [...versionNotes];
                                                                    nextNotes[index] = e.target.value;
                                                                    update({ imageVersionNotes: nextNotes });
                                                                }}
                                                                placeholder="Notes / differences"
                                                                rows={2}
                                                                className="w-full bg-panel text-fg text-xs p-2 rounded border border-line focus:border-accent"
                                                            />
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        )}
                                        <div className="space-y-3 border-t border-line pt-4">
                                            <div className="text-[10px] uppercase tracking-wide text-fg-subtle">Change history</div>
                                            <p className="text-[11px] text-fg-subtle">What changed on this sheet, why, and from which scene. Lock changes and a new primary picture are written here automatically; add your own entries too.</p>
                                            <div className="flex flex-wrap items-center gap-2">
                                                <input
                                                    value={changeDraft.what}
                                                    onChange={(e) => setChangeDraft((prev) => ({ ...prev, what: e.target.value }))}
                                                    placeholder="What changed (cut her hair)"
                                                    aria-label="What changed"
                                                    className="flex-1 min-w-[180px] bg-panel text-fg text-xs p-2 rounded border border-line focus:border-accent"
                                                />
                                                <input
                                                    value={changeDraft.reason}
                                                    onChange={(e) => setChangeDraft((prev) => ({ ...prev, reason: e.target.value }))}
                                                    placeholder="Why (after the fire)"
                                                    aria-label="Why it changed"
                                                    className="flex-1 min-w-[160px] bg-panel text-fg text-xs p-2 rounded border border-line focus:border-accent"
                                                />
                                                <select
                                                    value={changeDraft.scope}
                                                    onChange={(e) => setChangeDraft((prev) => ({ ...prev, scope: e.target.value as ChangeScope }))}
                                                    aria-label="How long it holds"
                                                    className="bg-panel text-fg text-xs p-2 rounded border border-line"
                                                >
                                                    {CHANGE_SCOPES.map((scope) => <option key={scope.id} value={scope.id}>{scope.label}</option>)}
                                                </select>
                                                <input
                                                    value={changeDraft.scene}
                                                    onChange={(e) => setChangeDraft((prev) => ({ ...prev, scene: e.target.value }))}
                                                    placeholder="Scene (optional)"
                                                    aria-label="From which scene"
                                                    className="w-32 bg-panel text-fg text-xs p-2 rounded border border-line focus:border-accent"
                                                />
                                                <button
                                                    type="button"
                                                    disabled={!changeDraft.what.trim()}
                                                    onClick={() => {
                                                        update({ changeHistory: appendChanges(history, [newChange({ what: changeDraft.what, reason: changeDraft.reason, scope: changeDraft.scope, scene: changeDraft.scene })]) });
                                                        setChangeDraft({ what: '', reason: '', scope: 'permanent', scene: '' });
                                                    }}
                                                    className="text-[10px] px-2 py-1 rounded bg-action text-white hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed"
                                                >
                                                    Add to history
                                                </button>
                                            </div>
                                            {history.length === 0 ? (
                                                <div className="text-xs text-fg-subtle">Nothing recorded yet.</div>
                                            ) : (
                                                <ul className="space-y-1" aria-label="Change history">
                                                    {[...history].reverse().map((item) => (
                                                        <li key={item.id} className="flex flex-wrap items-baseline gap-2 text-xs bg-panel/70 border border-line rounded-lg px-3 py-2">
                                                            <span className="text-[10px] text-fg-subtle whitespace-nowrap">{formatDayTime(item.at)}</span>
                                                            <span className="flex-1 min-w-[200px] text-fg">{describeChange(item)}</span>
                                                            {item.auto && <span className="text-[10px] text-fg-subtle">automatic</span>}
                                                            <button
                                                                type="button"
                                                                aria-label={`Remove history entry ${item.what}`}
                                                                onClick={() => update({ changeHistory: history.filter((entry) => entry.id !== item.id) })}
                                                                className="text-[10px] text-danger hover:text-danger"
                                                            >
                                                                Remove
                                                            </button>
                                                        </li>
                                                    ))}
                                                </ul>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        );
    };
