// Extracted from ProjectHubWorkspace.tsx (audit A-007, L-19): filming one shot into a video clip (Kling multi-frame panel, model settings, prompt shaping, the generate call). Moved as written, no behaviour change.
import { sameShot } from '../../services/shotLinks';
import React, { useCallback, useRef } from 'react';
import { type BurstSave } from '../../components/BurstFrameShotModal';
import { fitResolution, resolveWantedResolution } from '../../config/videoResolutions';
import { type PresetOption } from '../../data/shotPresetIds';
import { appendShotKnowledge, shotVideoLensWords } from '../../knowledge/registry';
import { notify } from '../../services/appDialogs';
import { recordError } from '../../services/errorLog';
import { forgetApproval, gatePrompt, wasChangedByWordRules } from '../../services/wordRulesGate';
import { audioPolicyEffects, applyAudioPolicyToPrompt, resolveAudioPolicy, getProjectAudioPolicies } from '../../services/audioPolicy';
import { BURST_REFERENCE_VIDEO_MODELS } from '../../services/burstFrame';
import { applyCameraFeelToPrompt } from '../../services/cameraFeelPrompt';
import { applyCameraMovementsToPrompt, movementHintForWriter } from '../../services/cameraMovementPrompt';
import { pickChainFrame } from '../../services/chainFrameRead';
import { describePlan, planLongShot, wantedSeconds, type LongShotPlan } from '../../services/longShotChain';
import { CUSTOM_ENDPOINT_PREFIX } from '../../services/customEndpoints';
import { castReferencesForShot } from '../../services/castReferences';
import { type MovementPreset } from '../../services/customMovements';
import { getCustomVideoDurationConfig, getCustomVideoAdapterConfig, generateWithCustomVideoAdapter } from '../../services/customVideoAdapter';
import { isOnScreenSpeaker, dialogueCapability } from '../../services/dialogueRoute';
import { generateWithEndpoint } from '../../services/endpointGenerate';
import { endpointDurations, endpointSpeakingModel, endpointVideoInput } from '../../services/endpointPages';
import { OMNI_DURATIONS } from '../../services/geminiInteractions';
import { generateVideoWithFalWanV27Text, generateVideoWithFalKlingV3Text, generateVideoWithFalSeedanceImage, generateVideoWithFalSeedanceReference, generateVideoWithFalSeedance25Image, generateVideoWithFalMinimaxH3Reference, type FalMinimaxH3AspectRatio, type FalMinimaxH3Resolution, generateVideoWithFalSeedance25Reference, generateVideoWithFalSeedance25Text, generateVideoWithFalPixverseC1Reference, generateVideoWithFalWanV27Image, generateVideoWithFalKlingO3, generateVideoWithFalKlingV3Image, generateVideoWithFalFlux3Text, type FalFlux3VideoResolution, generateVideoWithFalFlux3Image, generateVideoWithFalHappyHorseText, generateVideoWithFalHappyHorseImage, generateVideoWithFalGrokImagineI2V, generateVideoWithFalCreatifyAurora, generateVideoWithFalH3LipSync } from '../../services/falAiService';
import { getFalVideoCatalogEntry, isFalCatalogVideoModel, pickCatalogAspect } from '../../services/falVideoCatalog';
import { stripContinuityAnchors, continuityAnchorSentence } from '../../services/filmingAnchors';
import { filmingLooksLine } from '../../services/filmingLooks';
import { geminiQuotaActive, localRankReferences, geminiStepAnnouncer, geminiNoticeTone, isGeminiLimitError, markGeminiQuotaHit } from '../../services/filmingRefine';
import { missingStartFrameMessage, unreadableStartFrameMessage } from '../../services/filmingStartFrame';
import { ownStartFramePatch, type ChainPatch, planStartFrame, unchainedPatch, CHAIN_NOTE_PREFIX, chainedPatch, chainSourceOf } from '../../services/frameChain';
import { isGeminiEmbedding2Configured, type FilmingContextVideoSuggestion, type ReviewRenderedContinuityResult } from '../../services/geminiEmbeddingService';
import { analyzeImages, generateMotionPromptForShot, generateVideoWithVeo, refineFilmingPromptForContinuity } from '../../services/geminiService';
import { DOP_ENTRY, higgsfieldHostsVideoModel } from '../../services/higgsfieldService';
import { runLocalModel } from '../../services/localModelService';
import { lockedVoiceFacts } from '../../services/lockedVoiceFacts';
import { MACHGEN_VIDEO_MODELS, generateVideoWithMachgen } from '../../services/machgenService';
import { findModelCapability, isModelTaskSupported } from '../../services/modelCapabilityRegistry';
import { usageProviderForEngine, withUsageTag, type UsageTag } from '../../utils/usageTracker';
import { applyMusicSourceToEffects, resolveMusicSource, getProjectMusicSources } from '../../services/musicSource';
import { effectiveAudioPolicy } from '../../services/narrationClipSound';
import { adaptPromptForModel, lockVideoPrompt, promptStyleGuide } from '../../services/promptStyle';
import { withSeriesLocks, withoutSeriesLocks } from '../../series/continuityLocks';
import { resolveRanking, type RankingSelection } from '../../services/rankingChoice';
import { beginShotRun, isShotStoppedError, shotRunKey, type ShotRun } from '../../services/shotRunControl';
import { writeMotionPromptOrFallback } from '../../utils/motionPromptFallback';
import { type TextProviderId } from '../../services/referenceRankingProviders';
import { FACT_COVERED_DURATION_OPTIONS } from '../../data/videoDurationOptions';
import { generateVideoWithLtxAudioToVideo, generateVideoWithSeedance, generateVideoWithWanI2V, generateVideoWithLtx23Fast, generateVideoWithLtx23Pro, generateVideoWithPVideo, generateVideoWithKlingMotionControl, generateVideoWithKling, generateVideoWithKling26, generateVideoWithLtx } from '../../services/replicateService';
import { silenceClip, silenceNote, SOUND_NOTE_PREFIX } from '../../services/silentClip';
import { checkSpend, recordSpend, takeSpend } from '../../services/spendGuard';
import { type StyleLock } from '../../services/styleLock';
import { isVeoModel, isVeoPageModel, VEO_API_MODEL } from '../../services/veoModelNames';
import { generateCatalogVideo } from '../../services/videoCatalogRouter';
import { chainKey, LATER_PART_NOTE, shapeFor, GROK_SHAPES, PIXVERSE_SHAPES, SEEDANCE_SHAPES, WAN_SHAPES } from '../../data/videoShape';
import { modelSpeaksFromPrompt, planVoice, resolveVoiceSource, applyVoicePlan } from '../../services/videoNarrationPrompt';
import { videoResolutionSpecForEngine } from '../../services/videoResolutionForEngine';
import { completeSpeakerFromVoice } from '../../services/voiceTraits';
import { generateVideoWithGrok } from '../../services/xaiService';
import { ShotPrompt, MediaItem, ShotContinuityReview, StoryBible, ReferenceItem, type ShotContextReference } from '../../types';
import { getBase64FromUrl, fileToBase64 } from '../../utils/helpers';
import { pickVideoModel } from '../../utils/modelAutoSelect';
import { pickWithKeys } from '../../services/autoModelKeys';
import { isStructuredShotPrompt } from '../../utils/shotVideoPrompt';
import { type AspectRatioOption } from './aspectRatio';
import { type LensPreset } from './cameraPresets';
import { FILMING_CONTINUITY_AUTO_REFINE_MAX_ATTEMPTS } from './hubPrefs';
import { MACHGEN_HUB_VIDEO_IDS, FILMING_VIDEO_MODEL_OPTIONS, pickAddedVideoAspect, type FilmingVideoModel } from './modelCatalogs';

export type UseShotVideoGenerationInputs = {
    KLING_MULTI_FRAME_SLOT_COUNT: 4;
    klingMultiFrameSourceShots: ShotPrompt[];
    setShotPrompts: React.Dispatch<React.SetStateAction<ShotPrompt[]>>;
    setActiveKlingPanelShotId: React.Dispatch<React.SetStateAction<number>>;
    klingAspectRatio: '16:9' | '9:16' | '1:1';
    shotPrompts: ShotPrompt[];
    setError: (value: string | null) => void;
    setBuildingKlingPanelShotIds: React.Dispatch<React.SetStateAction<number[]>>;
    klingMultiFrameSourceMap: Map<number, ShotPrompt>;
    getShotFrameGuideSourceUrl: (shot?: Pick<ShotPrompt, 'imageUrl' | 'startFrameUrl' | 'sketchUrl'> | null) => string;
    formatShotLabel: (shot: { shot: number; sceneNumber?: number; sceneShotNumber?: number; shotLabel?: string; }) => string;
    storyBible: StoryBible;
    pushUiStatus: (message: string) => void;
    handleError: (e: unknown) => void;
    videoModel: FilmingVideoModel;
    klingBindConceptElements: boolean;
    references: ReferenceItem[];
    veoElementsText: string;
    veoBindConceptElements: boolean;
    getCameraMovementPreset: (presetId?: string) => MovementPreset | (PresetOption & { prompt: string; group?: string; note?: string; caveat?: string; });
    appendPromptClause: (prompt: string, clause?: string) => string;
    applyPersonaToPrompt: (prompt: string, shot: ShotPrompt) => string;
    applyFilmingAspectRatioToPrompt: (prompt: string, shot: ShotPrompt) => string;
    resolveFilmingDeliveryAspectRatio: () => '16:9' | '9:16' | '4:3' | '3:4' | '3:2' | '2:3' | '1:1';
    resolveShotEffectiveAspectRatio: (shot: ShotPrompt) => AspectRatioOption;
    videoDurationSeconds: number;
    styleLock: StyleLock;
    klingGenerateAudio: boolean;
    ltxGenerateAudio: boolean;
    resolveShotVoiceCharacter: (shot: ShotPrompt) => ReferenceItem;
    lensPresetId: string;
    LENS_PRESETS: LensPreset[];
    useGeminiContextMemory: boolean;
    isTextOnlyVideoModel: boolean;
    useFilmingContinuityAutoRefine: boolean;
    previousShotMap: Map<number, ShotPrompt>;
    buildShotMotionPromptContext: (shot: ShotPrompt) => string;
    buildShotStylePrompt: (shot: ShotPrompt) => string;
    buildFilmingAspectRatioGuidance: (shot: ShotPrompt) => string;
    klingMultiPromptText: string;
    klingVoiceIdsText: string;
    isKlingFalVideoModel: boolean;
    klingNegativePrompt: string;
    klingCfgScale: number;
    handleSuggestGeminiFilmingContextForShot: (shotNumber: number) => Promise<{ addedCount: number; ok: boolean; model: string; imageSuggestions: ShotContextReference[]; videoSuggestions: FilmingContextVideoSuggestion[]; summary: string; error?: string; }>;
    rankingSelection: RankingSelection;
    rankingDefault: RankingSelection;
    rankFilmingReferencesWithModel: (shot: ShotPrompt, previousShot: ShotPrompt | null, choice: { provider: TextProviderId; model: string; }) => Promise<NonNullable<ShotPrompt['contextReferences']>>;
    referenceAspectRatio: AspectRatioOption;
    klingShotType: 'static' | 'dynamic' | 'customize' | 'intelligent';
    ltxAspectRatio: '16:9' | '9:16';
    ltxFps: 24 | 25 | 48 | 50;
    ltxCameraMotion: 'none' | 'low' | 'medium' | 'high';
    pVideoAspectRatio: '16:9' | '9:16' | '4:3' | '3:4' | '3:2' | '2:3' | '1:1';
    pVideoFps: 24 | 48;
    pVideoDraftMode: boolean;
    pVideoPromptUpsampling: boolean;
    klingUseReferenceVideoForO3: boolean;
    handleRunGeminiContinuityReview: (targetShots?: number[], options?: { silent?: boolean; nextShots?: ShotPrompt[]; mode?: 'rendered' | 'storyboard'; }) => Promise<ReviewRenderedContinuityResult | { reviewedCount: number; summary: string; shotReviews: any[]; model: string; }>;
    projectStyle: string;
    getOutfitLabelsForShot: (shot: ShotPrompt) => string[];
    upsertFilmingContinuityAutoRefineNote: (notes: string[] | undefined, note: string) => string[];
    mediaItems: MediaItem[];
    setMediaItems: (update: (previous: MediaItem[]) => MediaItem[]) => void;
    applyGeminiContinuityReviewToShots: (shots: ShotPrompt[], reviews: Array<{ shot: number; review: ShotContinuityReview; }>, targetShots?: number[]) => ShotPrompt[];
};

/** A Filming batch gives each clip its own place for the failure message: several clips run at the same time, so one shared "last error" would mix them up. */
/** `segment`: one clip of a long shot filmed as chained clips (longShotChain.ts): its own length, and the picture it starts from. */
export type FilmShotOptions = { unattended?: boolean; errorSink?: { message?: string }; segment?: { seconds: number; startFrameUrl?: string; index: number; count: number } };

export function useShotVideoGeneration({ KLING_MULTI_FRAME_SLOT_COUNT, klingMultiFrameSourceShots, setShotPrompts, setActiveKlingPanelShotId, klingAspectRatio, shotPrompts, setError, setBuildingKlingPanelShotIds, klingMultiFrameSourceMap, getShotFrameGuideSourceUrl, formatShotLabel, storyBible, pushUiStatus, handleError, videoModel, klingBindConceptElements, references, veoElementsText, veoBindConceptElements, getCameraMovementPreset, appendPromptClause, applyPersonaToPrompt, applyFilmingAspectRatioToPrompt, resolveFilmingDeliveryAspectRatio, resolveShotEffectiveAspectRatio, videoDurationSeconds, styleLock, klingGenerateAudio, ltxGenerateAudio, resolveShotVoiceCharacter, lensPresetId, LENS_PRESETS, useGeminiContextMemory, isTextOnlyVideoModel, useFilmingContinuityAutoRefine, previousShotMap, buildShotMotionPromptContext, buildShotStylePrompt, buildFilmingAspectRatioGuidance, klingMultiPromptText, klingVoiceIdsText, isKlingFalVideoModel, klingNegativePrompt, klingCfgScale, handleSuggestGeminiFilmingContextForShot, rankingSelection, rankingDefault, rankFilmingReferencesWithModel, referenceAspectRatio, klingShotType, ltxAspectRatio, ltxFps, ltxCameraMotion, pVideoAspectRatio, pVideoFps, pVideoDraftMode, pVideoPromptUpsampling, klingUseReferenceVideoForO3, handleRunGeminiContinuityReview, projectStyle, getOutfitLabelsForShot, upsertFilmingContinuityAutoRefineNote, applyGeminiContinuityReviewToShots, mediaItems, setMediaItems }: UseShotVideoGenerationInputs) {
    // The shot whose "Failed to film" notice is on the page: it goes away when that shot's clip arrives later (APP-1145).
    const failedNoticeShotRef = React.useRef<number | null>(null);
    const normalizeKlingMultiFrameShotNumbers = useCallback((values?: Array<number | null>) => {
        return Array.from({ length: KLING_MULTI_FRAME_SLOT_COUNT }, (_, index) => {
            const value = values?.[index];
            return typeof value === 'number' && Number.isFinite(value) ? value : null;
        });
    }, [KLING_MULTI_FRAME_SLOT_COUNT]);

    const buildDefaultKlingMultiFrameShotNumbers = useCallback((shotNumber: number) => {
        const available = klingMultiFrameSourceShots.map((shot) => shot.shot);
        const picks: number[] = [];
        const append = (value?: number | null) => {
            if (typeof value !== 'number' || !Number.isFinite(value)) return;
            if (!picks.includes(value)) picks.push(value);
        };

        if (available.length === 0) {
            return normalizeKlingMultiFrameShotNumbers();
        }

        const currentIndex = available.indexOf(shotNumber);
        if (currentIndex >= 0) {
            append(available[currentIndex]);
            for (let offset = 1; picks.length < KLING_MULTI_FRAME_SLOT_COUNT; offset += 1) {
                const forward = available[currentIndex + offset];
                const backward = available[currentIndex - offset];
                if (typeof forward === 'undefined' && typeof backward === 'undefined') break;
                append(forward);
                if (picks.length >= KLING_MULTI_FRAME_SLOT_COUNT) break;
                append(backward);
            }
        }

        available.forEach((value) => append(value));
        return Array.from({ length: KLING_MULTI_FRAME_SLOT_COUNT }, (_, index) => picks[index] ?? null);
    }, [KLING_MULTI_FRAME_SLOT_COUNT, klingMultiFrameSourceShots, normalizeKlingMultiFrameShotNumbers]);

    const updateShotKlingMultiFrameSlot = (shotNumber: number, slotIndex: number, selectedShotNumber: number | null) => {
        setShotPrompts((prev) => prev.map((shot) => {
            if (shot.shot !== shotNumber) return shot;
            const nextSlots = normalizeKlingMultiFrameShotNumbers(shot.multiFrameShotNumbers);
            nextSlots[slotIndex] = selectedShotNumber;
            return {
                ...shot,
                multiFrameShotNumbers: nextSlots,
            };
        }));
    };

    const handleOpenKlingMultiFramePanel = (shotNumber: number) => {
        setShotPrompts((prev) => prev.map((shot) => {
            if (shot.shot !== shotNumber) return shot;
            const current = normalizeKlingMultiFrameShotNumbers(shot.multiFrameShotNumbers);
            const hasAny = current.some((value) => typeof value === 'number' && Number.isFinite(value));
            return hasAny
                ? shot
                : {
                    ...shot,
                    multiFrameShotNumbers: buildDefaultKlingMultiFrameShotNumbers(shotNumber),
                };
        }));
        setActiveKlingPanelShotId((prev) => prev === shotNumber ? null : shotNumber);
    };

    const handleAutofillKlingMultiFramePanel = (shotNumber: number) => {
        setShotPrompts((prev) => prev.map((shot) => (
            shot.shot === shotNumber
                ? {
                    ...shot,
                    multiFrameShotNumbers: buildDefaultKlingMultiFrameShotNumbers(shotNumber),
                }
                : shot
        )));
    };

    const loadImageElementFromUrl = async (url: string): Promise<HTMLImageElement> => {
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`Could not load panel source image (${response.status}).`);
        }
        const blob = await response.blob();
        const objectUrl = URL.createObjectURL(blob);

        return new Promise<HTMLImageElement>((resolve, reject) => {
            const image = new Image();
            image.onload = () => {
                URL.revokeObjectURL(objectUrl);
                resolve(image);
            };
            image.onerror = () => {
                URL.revokeObjectURL(objectUrl);
                reject(new Error('Could not decode panel source image.'));
            };
            image.src = objectUrl;
        });
    };

    const drawCoverImage = (
        ctx: CanvasRenderingContext2D,
        image: HTMLImageElement,
        x: number,
        y: number,
        width: number,
        height: number
    ) => {
        const scale = Math.max(width / image.width, height / image.height);
        const drawWidth = image.width * scale;
        const drawHeight = image.height * scale;
        const drawX = x + (width - drawWidth) / 2;
        const drawY = y + (height - drawHeight) / 2;
        ctx.drawImage(image, drawX, drawY, drawWidth, drawHeight);
    };

    const getKlingMultiFramePanelDimensions = () => {
        switch (klingAspectRatio) {
            case '9:16':
                return { width: 1152, height: 2048 };
            case '1:1':
                return { width: 1600, height: 1600 };
            case '16:9':
            default:
                return { width: 2048, height: 1152 };
        }
    };

    const handleBuildKlingMultiFramePanel = async (shotNumber: number) => {
        const shot = shotPrompts.find((entry) => entry.shot === shotNumber);
        if (!shot) return;

        const selectedShotNumbers = normalizeKlingMultiFrameShotNumbers(shot.multiFrameShotNumbers);
        const filledShotNumbers = selectedShotNumbers.filter((value): value is number => typeof value === 'number' && Number.isFinite(value));
        if (filledShotNumbers.length < KLING_MULTI_FRAME_SLOT_COUNT) {
            setError('Select 4 source shots for the 2x2 Kling panel.');
            return;
        }

        setBuildingKlingPanelShotIds((prev) => prev.includes(shotNumber) ? prev : [...prev, shotNumber]);

        try {
            const slotSources = await Promise.all(selectedShotNumbers.map(async (sourceShotNumber, index) => {
                if (typeof sourceShotNumber !== 'number' || !Number.isFinite(sourceShotNumber)) {
                    throw new Error(`Slot ${index + 1} is empty.`);
                }
                const sourceShot = klingMultiFrameSourceMap.get(sourceShotNumber);
                if (!sourceShot) {
                    throw new Error(`Shot ${sourceShotNumber} is no longer available for the panel.`);
                }
                const sourceUrl = getShotFrameGuideSourceUrl(sourceShot);
                if (!sourceUrl) {
                    throw new Error(`Shot ${formatShotLabel(sourceShot)} has no storyboard/start/sketch frame.`);
                }
                const image = await loadImageElementFromUrl(sourceUrl);
                return { sourceShot, image };
            }));

            const { width, height } = getKlingMultiFramePanelDimensions();
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
                throw new Error('Canvas 2D context is not available for the Kling panel.');
            }

            const outerPadding = Math.round(Math.min(width, height) * 0.035);
            const gap = Math.round(Math.min(width, height) * 0.02);
            const cellWidth = Math.floor((width - (outerPadding * 2) - gap) / 2);
            const cellHeight = Math.floor((height - (outerPadding * 2) - gap) / 2);

            ctx.fillStyle = '#020617';
            ctx.fillRect(0, 0, width, height);

            ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
            ctx.fillRect(outerPadding - gap / 2, outerPadding - gap / 2, width - (outerPadding * 2) + gap, height - (outerPadding * 2) + gap);

            slotSources.forEach(({ sourceShot, image }, index) => {
                const col = index % 2;
                const row = Math.floor(index / 2);
                const x = outerPadding + (col * (cellWidth + gap));
                const y = outerPadding + (row * (cellHeight + gap));

                ctx.save();
                ctx.beginPath();
                ctx.rect(x, y, cellWidth, cellHeight);
                ctx.clip();
                drawCoverImage(ctx, image, x, y, cellWidth, cellHeight);
                ctx.restore();

                ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
                ctx.lineWidth = Math.max(2, Math.round(Math.min(width, height) * 0.003));
                ctx.strokeRect(x, y, cellWidth, cellHeight);

                const label = `Shot ${formatShotLabel(sourceShot)}`;
                ctx.font = `700 ${Math.max(18, Math.round(Math.min(width, height) * 0.022))}px Arial`;
                const textWidth = ctx.measureText(label).width;
                const badgeHeight = Math.max(34, Math.round(Math.min(width, height) * 0.05));
                const badgeWidth = textWidth + 28;
                ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
                ctx.fillRect(x + 14, y + 14, badgeWidth, badgeHeight);
                ctx.fillStyle = '#f8fafc';
                ctx.fillText(label, x + 28, y + 14 + Math.round(badgeHeight * 0.68));
            });

            const panelUrl = canvas.toDataURL('image/jpeg', 0.92);
            setShotPrompts((prev) => prev.map((entry) => (
                entry.shot === shotNumber
                    ? {
                        ...entry,
                        ...ownStartFramePatch(entry, panelUrl, storyBible.frameMode),
                        multiFrameShotNumbers: selectedShotNumbers,
                    }
                    : entry
            )));
            pushUiStatus(`Kling 2x2 panel created for Shot ${formatShotLabel(shot)}.`);
        } catch (e) {
            handleError(e);
        } finally {
            setBuildingKlingPanelShotIds((prev) => prev.filter((value) => value !== shotNumber));
        }
    };

    const parseKlingMultiPrompt = (value: string): Array<{ prompt: string; duration?: number }> => {
        const lines = (value || '')
            .split('\n')
            .map((line) => line.trim())
            .filter(Boolean);
        return lines
            .map((line) => {
                const durationMatch = line.match(/^(\d+(?:\.\d+)?)\s*[\|:]\s*(.+)$/);
                if (durationMatch) {
                    const duration = Number(durationMatch[1]);
                    const prompt = durationMatch[2].trim();
                    return {
                        prompt,
                        duration: Number.isFinite(duration) && duration > 0 ? duration : undefined,
                    };
                }
                return { prompt: line };
            })
            .filter((entry) => !!entry.prompt);
    };

    const parseCsvList = (value: string): string[] => {
        return (value || '')
            .split(',')
            .map((item) => item.trim())
            .filter(Boolean);
    };

    const parseElementList = (value: string): string[] => {
        return (value || '')
            .split(/\n|,/g)
            .map((item) => item.trim())
            .filter(Boolean);
    };

    const getVideoDurationConfig = (model: typeof videoModel) => {
        const catalogEntry = getFalVideoCatalogEntry(model) || (model === 'higgsfield-dop-lite' ? DOP_ENTRY : null);
        if (catalogEntry) return { supported: !catalogEntry.noDuration, options: catalogEntry.durations, fallback: catalogEntry.defaultDuration };
        const ownEndpoint = endpointDurations(model);
        if (ownEndpoint) return ownEndpoint;
        switch (model) {
            // The engine is chosen from the wanted length, so Auto keeps the length (audit F-0435).
            case 'auto':
                return { supported: true, options: [4, 5, 6, 8, 10, 12, 15], fallback: 5 };
            case 'custom-video':
                return getCustomVideoDurationConfig();
            case 'grok-video':
                return { supported: true, options: [3, 5, 8, 10, 12, 15], fallback: 5 };
            case 'wan-i2v':
                return { supported: true, options: [3, 5, 8, 10, 12], fallback: 5 };
            case 'wan-v27-t2v-fal':
            case 'wan-v27-i2v-fal':
                return { supported: true, options: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], fallback: 5 };
            case 'kling-25':
                return { ...FACT_COVERED_DURATION_OPTIONS['kling-25'], options: [...FACT_COVERED_DURATION_OPTIONS['kling-25'].options] };
            case 'flux-3-t2v-fal':
            case 'flux-3-i2v-fal':
                return { supported: true, options: [5, 6, 8, 10, 12, 15, 20], fallback: 8 };
            case 'happy-horse-t2v-fal':
            case 'happy-horse-i2v-fal':
                return { supported: true, options: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], fallback: 5 };
            case 'kling-26':
                return { supported: true, options: [5, 10], fallback: 5 };
            case 'machgen-minimax-h3-turbo':
            case 'machgen-minimax-h3':
            case 'machgen-ltx-23-pro':
            case 'machgen-vidu-q3-turbo':
            case 'machgen-wan22-a14b': {
                const durations = MACHGEN_VIDEO_MODELS[MACHGEN_HUB_VIDEO_IDS[model]!].durations;
                return { supported: model !== 'machgen-wan22-a14b', options: durations, fallback: durations[0] };
            }
            case 'kling-motion':
                return { supported: false, options: [5], fallback: 5 };
            case 'kling-o3-pro-fal':
            case 'kling-v3-pro-i2v-fal':
            case 'kling-v3-pro-t2v-fal':
                return { supported: true, options: [3, 5, 8, 10, 12, 15], fallback: 5 };
            case 'grok-imagine-i2v-fal':
                return { supported: true, options: [3, 5, 6, 8, 10, 12, 15], fallback: 6 };
            case 'ltx':
                return { supported: true, options: [6, 8, 10, 12, 14, 16, 18, 20], fallback: 6 };
            case 'ltx-23-fast':
                return { supported: true, options: [6, 8, 10, 12, 14, 16, 18, 20], fallback: 6 };
            case 'ltx-23-pro':
            case 'ltx-audio':
                return { supported: true, options: [6, 8, 10], fallback: 6 };
            case 'p-video':
                return { ...FACT_COVERED_DURATION_OPTIONS['p-video'], options: [...FACT_COVERED_DURATION_OPTIONS['p-video'].options] };
            case 'aurora-fal':
            case 'h3-lipsync-fal':
                return { supported: false, options: [8], fallback: 8 };
            case 'ltx-23-local':
                return { supported: true, options: [4, 5, 6, 8, 10, 12, 15, 20], fallback: 6 };
            case 'veo-fast':
            case 'veo':
                return { ...FACT_COVERED_DURATION_OPTIONS.veo, options: [...FACT_COVERED_DURATION_OPTIONS.veo.options] };
            case 'gemini-omni':
                return { supported: true, options: [...OMNI_DURATIONS], fallback: 5 };
            case 'seedance':
                return { supported: false, options: [5], fallback: 5 };
            case 'seedance-2-fal':
            case 'seedance-2-omni-fal':
                return { supported: true, options: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], fallback: 10 };
            case 'seedance-25-t2v-fal':
            case 'seedance-25-i2v-fal':
            case 'seedance-25-ref-fal':
                return { supported: true, options: Array.from({ length: 27 }, (_, index) => index + 4), fallback: 10 };
            case 'pixverse-c1-ref-fal':
                return { supported: true, options: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], fallback: 5 };
            case 'minimax-h3-reference-fal':
                return { supported: true, options: [5, 6, 8, 10], fallback: 5 };
            default:
                return { supported: false, options: [5], fallback: 5 };
        }
    };

    /** Seconds for one shot: its own clipSeconds when it has one, else the seconds its script header plans, else the Filming Seconds setting, snapped to what the model offers (APP-933). */
    const resolveShotSeconds = (model: typeof videoModel, shot?: Pick<ShotPrompt, 'clipSeconds' | 'description'> | null) =>
        resolveVideoDurationSeconds(model, wantedSeconds(shot, Number(videoDurationSeconds) || 5));

    const resolveVideoDurationSeconds = (model: typeof videoModel, requested: number) => {
        const config = getVideoDurationConfig(model);
        if (!config.supported) return config.fallback;
        return config.options.reduce((closest, value) => (
            Math.abs(value - requested) < Math.abs(closest - requested) ? value : closest
        ), config.options[0]);
    };

    /** What Auto would film this shot with: by content, length and cast pictures, among engines with a key (audit F-0435, F-0211). */
    const pickAutoVideoEngine = (shot: ShotPrompt): typeof videoModel => {
        const options = FILMING_VIDEO_MODEL_OPTIONS.filter((option) => option.id !== 'auto' && option.id !== 'custom-video'
            && (option.id !== 'kling-motion' || Boolean(shot.motionReferenceUrl)));
        return pickWithKeys(options, (available) => pickVideoModel({
            prompt: shot.motionPrompt,
            description: shot.description,
            characters: shot.characters,
            environment: shot.environment,
            products: (shot.products || []) as string[],
            hasStartFrame: true,
            referenceCount: castReferencesForShot(references, shot).length,
            durationSeconds: wantedSeconds(shot, Number(videoDurationSeconds) || 5),
        }, available, 'seedance-25-i2v-fal', (id, task) => isModelTaskSupported(id, task, 'auto-routing')), 'video').model;
    };

    /** The same choice, for showing it and its price before the click; null when no engine with a key can do the shot. */
    const previewAutoVideoEngine = (shot: ShotPrompt): typeof videoModel | null => {
        try { return pickAutoVideoEngine(shot); } catch { return null; }
    };

    const buildKlingBindingsForShot = async (shot: ShotPrompt) => {
        if (!klingBindConceptElements) {
            return { referenceImages: undefined, elements: undefined };
        }
        const targetNames = new Set(
            [
                ...(shot.characters || []),
                ...((shot.products || []) as string[]),
                shot.environment || '',
            ]
                .map((name) => (name || '').trim().toLowerCase())
                .filter(Boolean)
        );
        const matched = references
            .filter((ref) => ref.imageUrl && targetNames.has(ref.name.trim().toLowerCase()))
            .slice(0, 4);
        if (matched.length === 0) {
            return { referenceImages: undefined, elements: undefined };
        }
        const payloads = await Promise.all(matched.map((ref) => getBase64FromUrl(ref.imageUrl!)));
        return {
            referenceImages: payloads,
            elements: payloads.map((payload, index) => ({
                type: 'image' as const,
                prompt: `Bind ${matched[index]?.name || `Reference ${index + 1}`}`,
                image: payload,
            })),
        };
    };

    const buildVeoElementsHintForShot = (shot: ShotPrompt) => {
        const manual = parseElementList(veoElementsText);
        const conceptBound = veoBindConceptElements
            ? references
                .filter((ref) => ref.imageUrl)
                .filter((ref) => {
                    const refName = ref.name.trim().toLowerCase();
                    return [
                        ...(shot.characters || []).map((name) => name.toLowerCase()),
                        ...((shot.products || []) as string[]).map((name) => name.toLowerCase()),
                        (shot.environment || '').toLowerCase(),
                    ].some((name) => name && (name.includes(refName) || refName.includes(name)));
                })
                .slice(0, 3)
                .map((ref) => ref.name.trim())
            : [];
        const all = Array.from(new Set([...manual, ...conceptBound].filter(Boolean))).slice(0, 6);
        if (all.length === 0) return '';
        return `Element guidance: integrate these visual anchors consistently: ${all.join(', ')}.`;
    };

    /** Store (or clear) the Burst Frame prompt of a shot; Filming uses it verbatim. */
    const saveShotBurstFrame = useCallback((shotNumber: number, burst: BurstSave | null) => {
        setShotPrompts((prev) => prev.map((entry) => (entry.shot === shotNumber
            ? { ...entry, burstFrame: burst ? { prompt: burst.prompt, aspectRatio: burst.aspectRatio, source: burst.source, references: burst.references, updatedAt: new Date().toISOString() } : undefined }
            : entry)));
    }, [setShotPrompts]);

    // The three steps below build the text a video model is sent. Filming and the "final prompt" preview both call them, so the two cannot differ.
    const shapeFilmingPrompt = (shot: ShotPrompt, prompt: string, options: { burstPrompt: string; anchorText: string; hasReferences: boolean }) => {
        // A Burst Frame prompt gets no persona, aspect, continuity or per-model reshaping.
        if (options.burstPrompt) return options.burstPrompt;
        let text = withoutSeriesLocks(prompt);
        // A movement line left by an earlier preset choice (older projects) is replaced by the one chosen now; No Movement removes it (APP-183).
        const movementPreset = getCameraMovementPreset(shot.cameraMovementPreset);
        if (movementPreset) {
            text = applyCameraMovementsToPrompt(text, movementPreset.prompt || '', getCameraMovementPreset(shot.cameraMovementPreset2)?.prompt || '');
        }
        text = applyCameraFeelToPrompt(text, shot);
        if (shot.endFrameUrl) text = appendPromptClause(text, 'End frame reference provided; match the final frame composition.');
        text = applyPersonaToPrompt(text, shot);
        text = applyFilmingAspectRatioToPrompt(text, shot);
        if (options.anchorText) text = `${text}. ${options.anchorText}`;
        // Without a word about sound the video model invents speech or music (seen on clips with no narration).
        if (!/\b(?:audio|sound|music|ambience|ambient)\b/i.test(text)) {
            text = shot.voiceoverText?.trim()
                ? `${text}. No background music`
                : `${text}. Audio: quiet natural ambience only. No speech, no music`;
        }
        // Kling wants short action + separate camera sentences, Veo cinematography-first with audio, Seedance numbered shots…
        // A painted or drawn project (style lock): the medium at both ends, the looks after it, no photo words (plan 52).
        return adaptPromptForModel(videoModel, text, {
            kind: 'video',
            aspectRatio: resolveFilmingDeliveryAspectRatio() || resolveShotEffectiveAspectRatio(shot),
            hasReferences: options.hasReferences,
            durationSeconds: resolveShotSeconds(videoModel, shot),
            styleLock,
            looks: styleLock ? filmingLooksLine(shot, references) : undefined,
        });
    };
    /** The last step of every filmed prompt: with a style lock, the medium is put back at both ends after lens, sound and element words were added. */
    const lockFilmingPrompt = (shot: ShotPrompt, prompt: string, burstPrompt: string) => (
        burstPrompt ? prompt : withSeriesLocks(styleLock ? lockVideoPrompt(withoutSeriesLocks(prompt), styleLock, { looks: filmingLooksLine(shot, references) }) : prompt, shot, storyBible)
    );
    const filmingVoiceFor = (shot: ShotPrompt, model: typeof videoModel, options: { burstPrompt: string; audioFx: ReturnType<typeof audioPolicyEffects>; recordedOnScreenSpeaker: boolean; hasRecording: boolean }) => {
        const modelSpeaks = options.audioFx.allowModelAudio && modelSpeaksFromPrompt(endpointSpeakingModel(model), {
            customProtocol: model === 'custom-video' ? getCustomVideoAdapterConfig().protocol : undefined,
            klingAudio: klingGenerateAudio,
            ltxAudio: ltxGenerateAudio,
            catalogAudio: Boolean(getFalVideoCatalogEntry(model)?.audioField),
        });
        const voicePlan = options.burstPrompt
            ? { mode: 'unchanged' as const }
            : planVoice({
                // "Recorded voiceover" would tell the model nobody speaks; a recorded on-screen speaker is the opposite (plan 57), so it is filmed as Automatic.
                source: options.recordedOnScreenSpeaker && resolveVoiceSource(shot.voiceSource, storyBible.voiceSource) !== 'none' ? 'auto' : resolveVoiceSource(shot.voiceSource, storyBible.voiceSource),
                modelSpeaks,
                hasLine: Boolean(shot.voiceoverText?.trim()),
                hasRecording: options.hasRecording,
            });
        const narrationSpeaker = voicePlan.mode === 'line' ? resolveShotVoiceCharacter(shot) : undefined;
        const speakerWords = {
            type: shot.speakerType || (narrationSpeaker?.voiceOnly ? 'narrator' : shot.characters?.length ? 'character' : 'narrator'),
            name: narrationSpeaker?.name,
            voiceNotes: narrationSpeaker?.voiceNotes || narrationSpeaker?.speechStyle,
            voiceType: narrationSpeaker?.voiceType,
            about: narrationSpeaker?.description,
            voiceOnly: narrationSpeaker?.voiceOnly,
        } as const;
        return { voicePlan, narrationSpeaker, speakerWords };
    };
    const finishFilmingPrompt = (shot: ShotPrompt, prompt: string, options: { burstPrompt: string; voicePlan: Parameters<typeof applyVoicePlan>[1]; speaker: Parameters<typeof applyVoicePlan>[3]; audioFx: ReturnType<typeof audioPolicyEffects> }) => {
        const { burstPrompt, voicePlan, speaker, audioFx } = options;
        // A Burst Frame prompt and a structured shot prompt carry their own lens and framing.
        // A style-locked project gets no lens words: a lens asks for a photograph (plan 52).
        const framed = burstPrompt || isStructuredShotPrompt(prompt)
            ? prompt
            : appendShotKnowledge(prompt, shot, styleLock ? '' : shotVideoLensWords(shot, lensPresetId, (id) => LENS_PRESETS.find((preset) => preset.id === id)?.prompt));
        const paced = (shot as ShotPrompt & { chainTail?: boolean }).chainTail ? `${framed}\n${LATER_PART_NOTE}` : framed;
        return lockFilmingPrompt(shot, applyAudioPolicyToPrompt(
            applyVoicePlan(paced, voicePlan, shot.voiceoverText, speaker, { music: audioFx.music }),
            burstPrompt ? { allowModelAudio: true, music: true, promptSuffix: '' } : audioFx,
        ), burstPrompt);
    };

    // A narrator recorded once and laid over the clip: with no Sound policy set anywhere, the film's "Clip sound under the narration" decides what the model may still make (plan 56).
    // A character who speaks on screen to a model that takes the recording moves their mouth to it, so the clip is not told to be voiceless (plan 57).
    const filmingAudioFor = (shot: ShotPrompt, hasRecording: boolean, model: typeof videoModel = videoModel) => {
        const recordedOnScreenSpeaker = hasRecording && isOnScreenSpeaker(shot) && ['recording-required', 'recording-optional'].includes(dialogueCapability(endpointSpeakingModel(model)));
        // Music from my cues or none: the model is asked for no music (plan 70).
        const audioFx = applyMusicSourceToEffects(audioPolicyEffects(effectiveAudioPolicy(resolveAudioPolicy(shot, getProjectAudioPolicies()), { voiceSource: resolveVoiceSource(shot.voiceSource, storyBible.voiceSource), hasRecording, choice: storyBible.narrationClipSound, onScreenSpeaker: recordedOnScreenSpeaker }).policy), resolveMusicSource(shot, getProjectMusicSources()).source);
        return { recordedOnScreenSpeaker, audioFx };
    };

    // Auto-chain (plan 58): a batch films the next shot before the page has drawn the last clip, so the chain reads the shots from here.
    const chainShotsRef = useRef(shotPrompts);
    const mediaItemsRef = useRef(mediaItems);
    mediaItemsRef.current = mediaItems;
    const chainShotsSeenRef = useRef(shotPrompts);
    if (chainShotsSeenRef.current !== shotPrompts) {
        chainShotsSeenRef.current = shotPrompts;
        chainShotsRef.current = shotPrompts;
    }

    /** Which picture this filming starts from: a frame of the clip before (Auto-chain), or the shot's own. */
    const resolveFilmingStart = async (shot: ShotPrompt, takesStartFrame: boolean): Promise<{ patch: ChainPatch; note: string }> => {
        const shots = chainShotsRef.current;
        const current = shots.find((entry) => entry.shot === shot.shot) || shot;
        const plan = planStartFrame(shots, shot.shot, storyBible.frameMode);
        if (plan.kind === 'own') {
            const patch = plan.restore ? unchainedPatch(current) : {};
            const note = plan.reason === 'no-clip' && plan.from && takesStartFrame
                ? `${CHAIN_NOTE_PREFIX} shot ${formatShotLabel(plan.from)} has no clip, so this shot started from its own frame.` : '';
            return { patch, note };
        }
        if (!takesStartFrame) {
            return { patch: unchainedPatch(current), note: `${CHAIN_NOTE_PREFIX} this model takes no start frame, so the shot was filmed from its prompt.` };
        }
        const choose = useGeminiContextMemory && isGeminiEmbedding2Configured() && !geminiQuotaActive() ? analyzeImages : undefined;
        let problem = 'it had no clean frame';
        try {
            const picked = await pickChainFrame(plan.from.videoUrl!, choose);
            if (picked.frame) {
                let kept = current;
                if (current.chainedFromShotId === undefined && current.startFrameUrl && !/^data:/i.test(current.startFrameUrl)) {
                    // The next save writes the chained frame under the same file name, so the user's frame is held as bytes, not as that address.
                    const original = await getBase64FromUrl(current.startFrameUrl);
                    kept = { ...current, startFrameUrl: `data:${original.mimeType};base64,${original.base64}` };
                }
                return { patch: chainedPatch(kept, picked.frame, plan.from), note: `${CHAIN_NOTE_PREFIX} started from the end of shot ${formatShotLabel(plan.from)}.` };
            }
        } catch (chainError) {
            console.warn(`Could not read a frame from shot ${plan.from.shot}.`, chainError);
            problem = chainError instanceof Error ? chainError.message : String(chainError);
        }
        const note = `${CHAIN_NOTE_PREFIX} the end of shot ${formatShotLabel(plan.from)} could not be used (${problem.replace(/\.$/, '')}), so this shot started from its own frame.`;
        notify(`Shot ${formatShotLabel(shot)}: ${note.slice(CHAIN_NOTE_PREFIX.length).trim()}`, { tone: 'warning' });
        return { patch: unchainedPatch(current), note };
    };

    const videoModelSetting = videoModel;
    const isAutoModel = videoModelSetting === 'auto';
    const generateShotVideoOnce = async (shotNumber: number, run: ShotRun, options?: FilmShotOptions) => {
        // With Auto the engine is chosen first, so length, pictures, voice and price are worked out for it (audit F-0435).
        const autoShot = isAutoModel ? shotPrompts.find((s) => s.shot === shotNumber) : undefined;
        let autoEngine = videoModelSetting;
        if (autoShot) {
            try {
                autoEngine = pickAutoVideoEngine(autoShot);
            } catch (error) {
                const message = error instanceof Error ? error.message : String(error);
                if (options?.errorSink) options.errorSink.message = message;
                else setError(message);
                return false;
            }
        }
        const videoModel = autoEngine;
        const isKlingFalVideoModel = videoModel === 'kling-o3-pro-fal' || videoModel === 'kling-v3-pro-i2v-fal' || videoModel === 'kling-v3-pro-t2v-fal';
        // The shot this job was started for, whatever number it has by the time the result arrives.
        const isShot = sameShot(shotPrompts.find((entry) => entry.shot === shotNumber), shotNumber);
        const baseShot = shotPrompts.find(s => s.shot === shotNumber);
        // A clip of a chained long shot films at its own length and, after the first, starts from the last picture of the clip before it.
        const shot = baseShot && options?.segment
            ? { ...baseShot, clipSeconds: options.segment.seconds, ...(options.segment.startFrameUrl ? { startFrameUrl: options.segment.startFrameUrl } : {}),
                // The line and the recording belong to the first part, the end frame to the last (audit F-0059).
                ...(options.segment.index > 0 ? { voiceoverText: '', voiceoverUrl: undefined, chainTail: true } : {}),
                ...(options.segment.index < options.segment.count - 1 ? { endFrameUrl: undefined } : {}) }
            : baseShot;
        const burstReferences = shot?.burstFrame?.prompt?.trim() ? (shot.burstFrame.references || []).filter((ref) => ref.imageUrl) : [];
        // A references-only burst has no start frame: the reference images carry the scene.
        let referenceImageUrl = shot?.burstFrame?.source === 'references' && burstReferences.length ? undefined : (shot?.startFrameUrl || shot?.imageUrl);
        const burstFromReferences = !referenceImageUrl && burstReferences.length > 0;
        const needsStoryboardFrame = !(isTextOnlyVideoModel || videoModel === 'ltx-audio');
        if (!shot) return false;
        if (shot.burstFrame?.prompt?.trim() && resolveVideoDurationSeconds(videoModel, 5) !== 5) {
            setError('Burst Frame requires exactly 5 seconds. Choose a video model that supports 5 seconds, or remove Burst Frame to film a normal shot.');
            return false;
        }
        if (burstFromReferences && !BURST_REFERENCE_VIDEO_MODELS.includes(videoModel)) {
            const message = `Burst Frame for shot ${shot.shot} has no start frame: pick a model that films from references (Seedance 2.5 Omni, MiniMax H3 Reference, PixVerse C1 Reference).`;
            setShotPrompts(prev => prev.map(s => isShot(s) ? { ...s, analysisNotes: [...(s.analysisNotes || []).filter((note) => !note.startsWith('Burst Frame')), message] } : s));
            setError(message);
            return false;
        }
        const chainsByDefault = !shot.burstFrame?.prompt?.trim() && Boolean(chainSourceOf(chainShotsRef.current, shotNumber, storyBible.frameMode)?.videoUrl);
        // No frame and no clip to chain from: say so and send nothing (plan 52, P0-4). A batch shows this message for the shot.
        const noFrame = missingStartFrameMessage(formatShotLabel(shot), { needsStartFrame: needsStoryboardFrame, hasStartFrame: Boolean(referenceImageUrl) || chainsByDefault, filmsFromReferences: burstFromReferences });
        if (noFrame) {
            setError(noFrame);
            return false;
        }

        setShotPrompts(prev => prev.map(s => isShot(s) ? { ...s, isFilming: true } : s));
        const chainStartShot = chainShotsRef.current.find((entry) => entry.shot === shotNumber) || shot;
        const chain = shot.burstFrame?.prompt?.trim()
            ? { patch: unchainedPatch(chainStartShot), note: '' }
            : options?.segment?.startFrameUrl ? { patch: {} as ChainPatch, note: '' } : await resolveFilmingStart(shot, needsStoryboardFrame);
        if ('startFrameUrl' in chain.patch && !burstFromReferences) referenceImageUrl = chain.patch.startFrameUrl || shot.imageUrl;
        const noStartFrame = missingStartFrameMessage(formatShotLabel(shot), { needsStartFrame: needsStoryboardFrame, hasStartFrame: Boolean(referenceImageUrl), filmsFromReferences: burstFromReferences });
        if (noStartFrame) {
            setShotPrompts(prev => prev.map(s => isShot(s) ? { ...s, isFilming: false } : s));
            setError(noStartFrame);
            return false;
        }
        // Burst Frame (Storyboard button): the prompt carries its own 20-shot list and is used verbatim, 5 s, no audio.
        const burstPrompt = shot.burstFrame?.prompt?.trim() || '';
        // Audio policy (project, scene, shot): may the model make sound, and what does the prompt say about music.
        let audioFx = applyMusicSourceToEffects(audioPolicyEffects(resolveAudioPolicy(shot, getProjectAudioPolicies()).policy), resolveMusicSource(shot, getProjectMusicSources()).source);
        try {
            // After a Gemini limit (429) Gemini is skipped for an hour: no ranking call, no review, no self-refine; references are matched by name instead.
            const geminiOnForShot = !burstPrompt && useGeminiContextMemory && isGeminiEmbedding2Configured();
            const shouldReviewFilmingContinuity = geminiOnForShot && !geminiQuotaActive();
            const localFallbackReferences = () => localRankReferences(references, shot).map((ref) => ({
                id: ref.id, name: ref.name, purpose: 'Matched by name (Gemini over its limit)', imageUrl: ref.imageUrl,
            })) as NonNullable<ShotPrompt['contextReferences']>;
            const shouldAutoRefineFilmingContinuity = shouldReviewFilmingContinuity && useFilmingContinuityAutoRefine;
            const previousShot = previousShotMap.get(shotNumber) || null;

            let motionPrompt = stripContinuityAnchors(burstPrompt || shot.filmingContinuityRefinedPrompt?.trim() || shot.motionPrompt?.trim());
            const movementPreset = getCameraMovementPreset(shot.cameraMovementPreset);
            if (!motionPrompt) {
                // The writer is a text model (Gemini by default). If it fails, the clip is filmed from the shot's own prompt: the video model is another service (APP-1145).
                const written = await writeMotionPromptOrFallback(
                    () => generateMotionPromptForShot(
                        storyBible.script,
                        shot.shot,
                        [buildShotMotionPromptContext(shot), movementHintForWriter(movementPreset, getCameraMovementPreset(shot.cameraMovementPreset2)), promptStyleGuide(videoModel, 'video', styleLock)].filter(Boolean).join('\n\n'),
                        buildShotStylePrompt(shot),
                        buildFilmingAspectRatioGuidance(shot)
                    ),
                    shot.prompt,
                    (error) => run.isStopped() || isShotStoppedError(error),
                );
                motionPrompt = written.text;
                if (written.fromFallback) {
                    recordError({ source: 'Filming (motion prompt)', reason: written.reason || 'The motion prompt writer failed', project: storyBible.title, shot: String(shotNumber), model: videoModel });
                    pushUiStatus(`Shot ${formatShotLabel(shot)}: the motion prompt could not be written (${(written.reason || '').slice(0, 140)}), so the clip is filmed from the shot prompt.`);
                } else {
                    const autoMotionPrompt = motionPrompt;
                    setShotPrompts((prev) => prev.map((s) => isShot(s) ? { ...s, motionPrompt: autoMotionPrompt } : s));
                }
            }
            const klingMultiPrompt = parseKlingMultiPrompt(klingMultiPromptText);
            const klingVoiceIds = parseCsvList(klingVoiceIdsText);
            const klingBindings = isKlingFalVideoModel
                ? await buildKlingBindingsForShot(shot)
                : { referenceImages: undefined, elements: undefined };
            const normalizedDurationSeconds = burstPrompt ? resolveVideoDurationSeconds(videoModel, 5) : resolveShotSeconds(videoModel, shot);
            const klingNegative = klingNegativePrompt.trim();
            const normalizedKlingCfg = Number.isFinite(klingCfgScale) ? klingCfgScale : 0.5;
            const veoElementsHint = isVeoModel(videoModel) ? buildVeoElementsHintForShot(shot) : '';
            let filmingContextImageSuggestions: NonNullable<ShotPrompt['contextReferences']> = [];
            let filmingContextVideoSuggestions: Array<{ videoUrl: string; name: string; similarityScore?: number }> = [];
            if (shouldReviewFilmingContinuity) {
                try {
                    const contextResult = await handleSuggestGeminiFilmingContextForShot(shotNumber);
                    filmingContextImageSuggestions = contextResult.imageSuggestions || [];
                    filmingContextVideoSuggestions = (contextResult.videoSuggestions || []).map((entry) => ({
                        videoUrl: entry.videoUrl,
                        name: entry.name,
                        similarityScore: entry.similarityScore,
                    }));
                } catch (contextError) {
                    console.warn(`Gemini Filming Context failed for shot ${shotNumber}.`, contextError);
                    const contextNotice = geminiStepAnnouncer('context', contextError);
                    if (contextNotice) notify(contextNotice, { tone: geminiNoticeTone(contextError) });
                    if (isGeminiLimitError(contextError)) {
                        markGeminiQuotaHit();
                        filmingContextImageSuggestions = localFallbackReferences();
                    }
                }
            } else if (geminiOnForShot) {
                filmingContextImageSuggestions = localFallbackReferences();
            }
            // A chosen ranking model picks the references; moodboard, research and earlier-shot suggestions from Gemini are kept (APP-502).
            const rankingEffective = resolveRanking(rankingSelection, rankingDefault);
            if (rankingEffective.mode === 'model' && useGeminiContextMemory && !burstPrompt) {
                try {
                    const modelRanked = await rankFilmingReferencesWithModel(shot, previousShot, rankingEffective);
                    if (modelRanked.length > 0) {
                        filmingContextImageSuggestions = [...modelRanked, ...filmingContextImageSuggestions.filter((entry) => entry.sourceKind !== 'reference')];
                    }
                } catch (rankingError) {
                    console.warn(`Reference ranking model failed for shot ${shotNumber}; the earlier ranking is used.`, rankingError);
                }
            }
            const filmingContinuityAnchors = Array.from(new Set([
                ...filmingContextImageSuggestions.map((ref) => ref.name).filter(Boolean),
                ...filmingContextVideoSuggestions.map((ref) => ref.name).filter(Boolean),
            ])).slice(0, 4);
            // The sentence points at the pictures sent with the request; a text-only model gets none, so it gets no such sentence (plan 52, P0-3).
            const picturesSent = (needsStoryboardFrame && Boolean(referenceImageUrl)) || burstReferences.length > 0;
            const continuityAnchorText = continuityAnchorSentence(filmingContinuityAnchors.length, shot, { picturesSent });
            motionPrompt = shapeFilmingPrompt(shot, motionPrompt, { burstPrompt, anchorText: continuityAnchorText, hasReferences: Boolean(referenceImageUrl) });
            const originalMotionPrompt = motionPrompt;
            if (!burstPrompt) setShotPrompts(prev => prev.map(s => isShot(s) ? { ...s, motionPrompt } : s));

            const burstContextReferences: NonNullable<ShotPrompt["contextReferences"]> = burstReferences.map((ref) => ({ id: ref.id, name: ref.kind ? `${ref.name} (${ref.kind})` : ref.name, purpose: 'Burst Frame reference', imageUrl: ref.imageUrl }));
            // Models that take a start frame and reference pictures together always get the pictures of the people, the place and the props the shot names, so a clip does not draw a stranger (APP-1099). Others (Veo) take one or the other; their prompt already carries each cast member's looks.
            const takesCastPictures = isKlingFalVideoModel || videoModel === 'seedance-2-omni-fal' || videoModel === 'seedance-25-ref-fal' || videoModel === 'pixverse-c1-ref-fal' || videoModel === 'minimax-h3-reference-fal';
            const castContextReferences: NonNullable<ShotPrompt['contextReferences']> = takesCastPictures && !burstPrompt
                ? castReferencesForShot(references, shot).map((ref) => ({ id: ref.id, name: ref.name, purpose: 'Cast of the shot', imageUrl: ref.imageUrl! }))
                : [];
            const runtimeContextReferences = Array.from(
                new Map(
                    [...castContextReferences, ...burstContextReferences, ...(shot.contextReferences || []), ...filmingContextImageSuggestions]
                        .filter((ref) => Boolean(ref.imageUrl))
                        .map((ref) => [`${ref.imageUrl}|${ref.name}`, ref])
                ).values()
            );
            let resolvedKlingBindings = klingBindings;
            if (isKlingFalVideoModel && runtimeContextReferences.length > 0) {
                const runtimeKlingRefs = runtimeContextReferences.slice(0, 2);
                const runtimeKlingPayloads = await Promise.all(
                    runtimeKlingRefs.map((ref) => getBase64FromUrl(ref.imageUrl!))
                );
                resolvedKlingBindings = {
                    referenceImages: [...(klingBindings.referenceImages || []), ...runtimeKlingPayloads].slice(0, 4),
                    elements: [
                        ...(klingBindings.elements || []),
                        ...runtimeKlingRefs.slice(0, runtimeKlingPayloads.length).map((ref) => ({
                            type: 'image' as const,
                            prompt: `Maintain continuity with ${ref.name || 'reference'}`,
                            image: runtimeKlingPayloads[runtimeKlingRefs.indexOf(ref)],
                        })),
                    ].slice(0, 4),
                };
            }
            const resolvedMotionReferenceUrl = shot.motionReferenceUrl || filmingContextVideoSuggestions[0]?.videoUrl;
            const resolvedMotionReferenceCandidates = Array.from(
                new Map(
                    [
                        ...(resolvedMotionReferenceUrl ? [{
                            videoUrl: resolvedMotionReferenceUrl,
                            name: shot.motionReferenceUrl ? 'Manual motion reference' : 'Gemini-ranked motion reference',
                        }] : []),
                        ...filmingContextVideoSuggestions,
                    ].map((entry) => [entry.videoUrl, entry])
                ).values()
            );
            const referencePayload = referenceImageUrl ? await getBase64FromUrl(referenceImageUrl) : undefined;
            const projectAspect = () => resolveFilmingDeliveryAspectRatio() || resolveShotEffectiveAspectRatio(shot);
            // A frame file that could not be read must not turn into a text-only clip (plan 52, P0-4): stop before any video request.
            const unreadableFrame = unreadableStartFrameMessage(formatShotLabel(shot), { needsStartFrame: needsStoryboardFrame, filmsFromReferences: burstFromReferences, payload: referencePayload });
            if (unreadableFrame) throw new Error(unreadableFrame);
            const endFramePayload = shot.endFrameUrl ? await getBase64FromUrl(shot.endFrameUrl) : undefined;
            const voiceoverPayload = !burstPrompt && shot.voiceoverUrl ? await getBase64FromUrl(shot.voiceoverUrl) : undefined;
            const filmingAudio = filmingAudioFor(shot, Boolean(voiceoverPayload), videoModel);
            const { recordedOnScreenSpeaker } = filmingAudio;
            audioFx = filmingAudio.audioFx;
            const contextReferenceImages = (videoModel === 'seedance-2-omni-fal' || videoModel === 'seedance-25-ref-fal') || videoModel === 'pixverse-c1-ref-fal' || videoModel === 'minimax-h3-reference-fal'
                ? Array.from(
                    new Map(
                        runtimeContextReferences
                            .filter((ref) => !!ref.imageUrl)
                            .map((ref) => [ref.imageUrl!, ref])
                    ).values()
                )
                : [];
            const seedanceOmniImagePayloads = (videoModel === 'seedance-2-omni-fal' || videoModel === 'seedance-25-ref-fal' || videoModel === 'minimax-h3-reference-fal')
                ? await Promise.all(
                    [
                        ...(referenceImageUrl ? [{ url: referenceImageUrl, name: 'Start frame' }] : []),
                        ...contextReferenceImages.map((ref, index) => ({
                            url: ref.imageUrl!,
                            name: ref.name || `Reference ${index + 1}`,
                        })),
                    ]
                        .slice(0, 9)
                        .map(async (entry) => (
                            referencePayload && entry.url === referenceImageUrl
                                ? referencePayload
                                : getBase64FromUrl(entry.url)
                        ))
                )
                : [];
            const seedanceOmniVideoPayloads = (videoModel === 'seedance-2-omni-fal' || videoModel === 'seedance-25-ref-fal')
                ? await Promise.all(
                    resolvedMotionReferenceCandidates
                        .slice(0, 3)
                        .map(async (entry) => getBase64FromUrl(entry.videoUrl))
                )
                : [];
            const pixverseReferencePayloads = videoModel === 'pixverse-c1-ref-fal'
                ? await Promise.all(
                    [
                        ...(referenceImageUrl ? [{ url: referenceImageUrl, name: 'subject' }] : []),
                        ...contextReferenceImages.map((ref, index) => ({
                            url: ref.imageUrl!,
                            name: ref.name || `Reference ${index + 1}`,
                        })),
                    ]
                        .slice(0, 4)
                        .map(async (entry, index) => ({
                            refName: index === 0 ? 'subject' : `background_${index}`,
                            type: index === 0 ? 'subject' as const : 'background' as const,
                            image: referencePayload && entry.url === referenceImageUrl
                                ? referencePayload
                                : await getBase64FromUrl(entry.url),
                        }))
                )
                : [];

            // The engine the current pass really runs, set as soon as it is chosen. With the model on Auto the choice is made inside the pass,
            // so a failed pass can still be recorded against the engine it picked (APP-821).
            let pickedVideoModel: string | undefined;
            const renderVideoAttempt = async (baseMotionPrompt: string, usage?: UsageTag) => {
                pickedVideoModel = undefined;
                const activeVideoModel = videoModel;
                pickedVideoModel = activeVideoModel;
                if (isAutoModel) console.info(`Auto video model for shot ${shot.shot}: ${activeVideoModel}`);
                // The size for the engine that will really run: the shot's own choice, else the project's, else the engine's default.
                const shotResolutionSpec = videoResolutionSpecForEngine(activeVideoModel);
                const shotFit = shotResolutionSpec ? fitResolution(shotResolutionSpec, resolveWantedResolution(shot, storyBible)) : null;
                const resolutionApi = shotFit?.api;
                if (shotFit?.changed && shotFit.note) console.info(`Filming Shot ${shot.shot}: ${shotFit.note}`);
                // Models that make their own sound voice only what the prompt says. The shot's line
                // lives in voiceoverText, so the voice source decides what is added to the prompt
                // that is sent (the saved motion prompt is never changed): the line, an instruction
                // not to speak, or nothing. A Burst Frame prompt is always sent as written.
                const { voicePlan, narrationSpeaker, speakerWords } = filmingVoiceFor(shot, activeVideoModel, {
                    burstPrompt, audioFx, recordedOnScreenSpeaker, hasRecording: Boolean(voiceoverPayload),
                });
                // A character the model voices from the prompt: what their own notes leave out (man or woman, accent) is read from the voice locked for them (plan 57).
                const promptSpeaker = narrationSpeaker && !narrationSpeaker.voiceOnly && speakerWords.type === 'character'
                    ? completeSpeakerFromVoice({ ...speakerWords }, await lockedVoiceFacts(narrationSpeaker))
                    : speakerWords;
                // Listed words are changed here, after the person says yes (plan 105). Every engine below sends this text.
                const wordGate = { modelId: activeVideoModel, key: `video:${shotNumber}`, label: `Shot ${formatShotLabel(shot)}`, unattended: options?.unattended };
                const candidateMotionPrompt = await gatePrompt(finishFilmingPrompt(shot, baseMotionPrompt, { burstPrompt, voicePlan, speaker: promptSpeaker, audioFx }), wordGate);
                // Kling's own list of timed prompts is sent too.
                const klingParts: typeof klingMultiPrompt = [];
                if (isKlingFalVideoModel) for (const [index, part] of klingMultiPrompt.entries()) klingParts.push({ ...part, prompt: await gatePrompt(part.prompt, { ...wordGate, key: `${wordGate.key}:part${index}`, label: `${wordGate.label}, part ${index + 1}` }) });
                if (voicePlan.note) {
                    const voiceNote = `Voice: ${voicePlan.note}`;
                    setShotPrompts(prev => prev.map(s => isShot(s) ? { ...s, analysisNotes: [...(s.analysisNotes || []).filter((note) => !note.startsWith('Voice: ')), voiceNote] } : s));
                }
                if (activeVideoModel.startsWith(CUSTOM_ENDPOINT_PREFIX)) {
                    return generateWithEndpoint(activeVideoModel, 'video', { ...endpointVideoInput(activeVideoModel, {
                        prompt: candidateMotionPrompt,
                        aspectRatio: referenceAspectRatio,
                        durationSeconds: normalizedDurationSeconds,
                        startFrame: referencePayload,
                        endFrame: endFramePayload,
                    }), ...(shotFit && resolutionApi ? { quality: resolutionApi as '720p' | '1080p' } : {}) }, { onProgress: (message) => console.log(`Filming Shot ${shot.shot}: ${message}`), usage });
                }
                if (activeVideoModel === 'custom-video') {
                    return generateWithCustomVideoAdapter(getCustomVideoAdapterConfig(), {
                        prompt: candidateMotionPrompt,
                        durationSeconds: normalizedDurationSeconds,
                        aspectRatio: referenceAspectRatio,
                        imageBase64: referencePayload?.base64,
                        imageMimeType: referencePayload?.mimeType,
                        ...(shotFit && resolutionApi ? { quality: resolutionApi === '720p' ? '720' as const : '1080' as const } : {}),
                    }, { onProgress: (message) => console.log(`Filming Shot ${shot.shot}: ${message}`) });
                }
                if (activeVideoModel === 'grok-video') {
                    const publicImageUrl = referenceImageUrl && /^https?:\/\//.test(referenceImageUrl) ? referenceImageUrl : undefined;
                    return generateVideoWithGrok({
                        prompt: await gatePrompt(lockFilmingPrompt(shot, [candidateMotionPrompt, veoElementsHint].filter(Boolean).join(' '), burstPrompt), wordGate),
                        duration: normalizedDurationSeconds,
                        aspectRatio: shapeFor(projectAspect(), ['16:9', '9:16', '1:1'] as const),
                        resolution: resolutionApi as '480p' | '720p',
                        imageUrl: publicImageUrl,
                        onProgress: (msg) => console.log(`Filming Shot ${shot.shot}: ${msg}`),
                        usage,
                    });
                }
                if (activeVideoModel === 'ltx-audio') {
                    if (!voiceoverPayload) {
                        throw new Error('LTX Audio-to-Video requires a voiceover audio track.');
                    }
                    return generateVideoWithLtxAudioToVideo(voiceoverPayload, {
                        prompt: candidateMotionPrompt,
                        image: referencePayload,
                        usage,
                    });
                }
                if (activeVideoModel === 'wan-v27-t2v-fal') {
                    return generateVideoWithFalWanV27Text(candidateMotionPrompt, { usage,
                        duration: normalizedDurationSeconds,
                        aspectRatio: shapeFor(projectAspect(), WAN_SHAPES),
                        resolution: resolutionApi as '720p' | '1080p',
                        audio: voiceoverPayload,
                    });
                }
                if (activeVideoModel === 'kling-v3-pro-t2v-fal') {
                    return generateVideoWithFalKlingV3Text(candidateMotionPrompt, { usage,
                        duration: normalizedDurationSeconds,
                        aspectRatio: klingAspectRatio,
                        generateAudio: !burstPrompt && audioFx.allowModelAudio && (klingGenerateAudio),
                        negativePrompt: klingNegative || undefined,
                        cfgScale: normalizedKlingCfg,
                        voiceIds: klingVoiceIds.length > 0 ? klingVoiceIds : undefined,
                        multiPrompt: klingParts.length > 0 ? klingParts : undefined,
                        shotType: klingShotType,
                        elements: resolvedKlingBindings.elements,
                        referenceImages: resolvedKlingBindings.referenceImages,
                    });
                }
                if (activeVideoModel === 'ltx-23-local') {
                    return runLocalModel('ltx-23-local', referencePayload ? 'i2v' : 't2v', {
                        prompt: candidateMotionPrompt,
                        width: 1280,
                        height: 720,
                        durationSeconds: normalizedDurationSeconds,
                        fps: 24,
                        images: referencePayload ? [referencePayload] : undefined,
                    }, (message) => console.log(`Filming Shot ${shot.shot}: ${message}`));
                }
                if (isVeoPageModel(activeVideoModel)) {
                    return generateVideoWithVeo(
                        await gatePrompt(lockFilmingPrompt(shot, [candidateMotionPrompt, veoElementsHint].filter(Boolean).join(' '), burstPrompt), wordGate),
                        (msg) => console.log(`Filming Shot ${shot.shot}: ${msg}`),
                        // Veo makes 16:9 or 9:16 only: a tall project or shot gets 9:16, anything else 16:9.
                        (resolveFilmingDeliveryAspectRatio() || resolveShotEffectiveAspectRatio(shot)) === '9:16' ? '9:16' : '16:9',
                        referencePayload,
                        VEO_API_MODEL[activeVideoModel],
                        resolutionApi as '720p' | '1080p' | undefined,
                        // Veo on Replicate has an off switch for its sound; a Sound policy that allows none turns it off (plan 56).
                        audioFx.allowModelAudio ? undefined : false,
                        usage,
                        normalizedDurationSeconds
                    );
                }
                if (activeVideoModel === 'seedance') {
                    return generateVideoWithSeedance(candidateMotionPrompt, referencePayload, { usage });
                }
                if (activeVideoModel === 'seedance-2-fal') {
                    if (!referencePayload) {
                        throw new Error('Seedance 2.0 requires a storyboard or start frame.');
                    }
                    return generateVideoWithFalSeedanceImage(candidateMotionPrompt, referencePayload, {
                        usage,
                        endImage: endFramePayload,
                        duration: normalizedDurationSeconds,
                        aspectRatio: shapeFor(projectAspect(), SEEDANCE_SHAPES),
                        resolution: resolutionApi as '480p' | '720p',
                        generateAudio: !burstPrompt && audioFx.allowModelAudio && (true),
                    });
                }
                if (activeVideoModel === 'seedance-2-omni-fal') {
                    if (seedanceOmniImagePayloads.length === 0 && seedanceOmniVideoPayloads.length === 0) {
                        throw new Error('Seedance 2.0 Omni requires a storyboard/start frame or context references.');
                    }
                    return generateVideoWithFalSeedanceReference(candidateMotionPrompt, {
                        usage,
                        images: seedanceOmniImagePayloads.length > 0 ? seedanceOmniImagePayloads : undefined,
                        videos: seedanceOmniVideoPayloads.length > 0 ? seedanceOmniVideoPayloads : undefined,
                        audios: voiceoverPayload ? [voiceoverPayload] : undefined,
                        duration: normalizedDurationSeconds,
                        aspectRatio: shapeFor(projectAspect(), SEEDANCE_SHAPES),
                        resolution: resolutionApi as '480p' | '720p',
                        generateAudio: !burstPrompt && audioFx.allowModelAudio && (Boolean(voiceoverPayload)),
                    });
                }
                if (activeVideoModel === 'seedance-25-i2v-fal') {
                    if (!referencePayload) {
                        throw new Error('Seedance 2.5 requires a storyboard or start frame.');
                    }
                    return generateVideoWithFalSeedance25Image(candidateMotionPrompt, referencePayload, { usage,
                        endImage: endFramePayload,
                        duration: normalizedDurationSeconds,
                        resolution: resolutionApi as '480p' | '720p' | '1080p',
                        generateAudio: !burstPrompt && audioFx.allowModelAudio && (true),
                    });
                }
                if (activeVideoModel === 'minimax-h3-reference-fal') {
                    // H3 names references "Image 1", "Image 2" … in the order they are sent.
                    const imageNames = [
                        ...(referenceImageUrl ? ['start frame (pose, framing, moment)'] : []),
                        ...contextReferenceImages.map((ref, index) => ref.name || `Reference ${index + 1}`),
                    ].slice(0, 9);
                    const imageMap = imageNames.map((name, index) => `Image ${index + 1} = ${name}`).join('; ');
                    return generateVideoWithFalMinimaxH3Reference(`${candidateMotionPrompt}\n\nREFERENCE IMAGES: ${imageMap}.`, { usage,
                        images: seedanceOmniImagePayloads.slice(0, 9),
                        duration: normalizedDurationSeconds,
                        aspectRatio: (shot.burstFrame?.aspectRatio as FalMinimaxH3AspectRatio | undefined) || 'adaptive',
                        resolution: resolutionApi as FalMinimaxH3Resolution,
                        promptExpansion: burstPrompt ? 'disabled' : 'balanced',
                    });
                }
                if (activeVideoModel === 'seedance-25-ref-fal') {
                    if (seedanceOmniImagePayloads.length === 0 && seedanceOmniVideoPayloads.length === 0) {
                        throw new Error('Seedance 2.5 Omni requires a storyboard/start frame or context references.');
                    }
                    return generateVideoWithFalSeedance25Reference(candidateMotionPrompt, { usage,
                        images: seedanceOmniImagePayloads.length > 0 ? seedanceOmniImagePayloads : undefined,
                        videos: seedanceOmniVideoPayloads.length > 0 ? seedanceOmniVideoPayloads : undefined,
                        audios: voiceoverPayload ? [voiceoverPayload] : undefined,
                        duration: normalizedDurationSeconds,
                        aspectRatio: shapeFor(projectAspect(), SEEDANCE_SHAPES),
                        resolution: resolutionApi as '480p' | '720p' | '1080p',
                        generateAudio: !burstPrompt && audioFx.allowModelAudio && (Boolean(voiceoverPayload)),
                    });
                }
                if (activeVideoModel === 'seedance-25-t2v-fal') {
                    return generateVideoWithFalSeedance25Text(candidateMotionPrompt, { usage,
                        duration: normalizedDurationSeconds,
                        aspectRatio: shapeFor(projectAspect(), SEEDANCE_SHAPES),
                        resolution: resolutionApi as '480p' | '720p' | '1080p',
                        generateAudio: !burstPrompt && audioFx.allowModelAudio && (true),
                    });
                }
                if (activeVideoModel === 'pixverse-c1-ref-fal') {
                    if (pixverseReferencePayloads.length === 0) {
                        throw new Error('PixVerse C1 Reference requires a storyboard/start frame or context references.');
                    }
                    return generateVideoWithFalPixverseC1Reference(candidateMotionPrompt, pixverseReferencePayloads, { usage,
                        duration: normalizedDurationSeconds,
                        aspectRatio: shapeFor(projectAspect(), PIXVERSE_SHAPES),
                        resolution: resolutionApi as '720p' | '1080p',
                        generateAudio: !burstPrompt && audioFx.allowModelAudio && (false),
                    });
                }
                if (activeVideoModel === 'wan-i2v') {
                    if (!referencePayload) {
                        throw new Error('Wan 2.2 I2V Fast requires a storyboard or start frame.');
                    }
                    return generateVideoWithWanI2V(candidateMotionPrompt, referencePayload, { usage,
                        fps: 16,
                        numFrames: Math.max(33, Math.round(normalizedDurationSeconds * 16) + 1),
                    });
                }
                if (activeVideoModel === 'wan-v27-i2v-fal') {
                    if (!referencePayload) {
                        throw new Error('WAN 2.7 I2V requires a storyboard or start frame.');
                    }
                    return generateVideoWithFalWanV27Image(candidateMotionPrompt, referencePayload, { usage,
                        endImage: endFramePayload,
                        duration: normalizedDurationSeconds,
                        aspectRatio: shapeFor(projectAspect(), WAN_SHAPES),
                        resolution: resolutionApi as '720p' | '1080p',
                        audio: voiceoverPayload,
                    });
                }
                if (activeVideoModel === 'ltx-23-fast') {
                    return generateVideoWithLtx23Fast(candidateMotionPrompt, { usage,
                        image: referencePayload,
                        lastFrameImage: endFramePayload,
                        aspectRatio: ltxAspectRatio,
                        duration: normalizedDurationSeconds as 6 | 8 | 10 | 12 | 14 | 16 | 18 | 20,
                        resolution: resolutionApi as '1080p' | '2k' | '4k',
                        fps: ltxFps,
                    });
                }
                if (activeVideoModel === 'ltx-23-pro') {
                    return generateVideoWithLtx23Pro(candidateMotionPrompt, { usage,
                        image: referencePayload,
                        lastFrameImage: endFramePayload,
                        audio: voiceoverPayload,
                        task: voiceoverPayload ? 'audio_to_video' : referencePayload ? 'image_to_video' : 'text_to_video',
                        aspectRatio: ltxAspectRatio,
                        duration: normalizedDurationSeconds as 6 | 8 | 10,
                        resolution: resolutionApi as '1080p' | '2k' | '4k',
                        fps: ltxFps,
                        cameraMotion: ltxCameraMotion,
                        generateAudio: !burstPrompt && audioFx.allowModelAudio && (ltxGenerateAudio),
                    });
                }
                if (activeVideoModel === 'p-video') {
                    return generateVideoWithPVideo(candidateMotionPrompt, {
                        image: referencePayload,
                        audio: voiceoverPayload,
                        duration: normalizedDurationSeconds,
                        aspectRatio: pVideoAspectRatio,
                        resolution: resolutionApi as '720p' | '1080p',
                        fps: pVideoFps,
                        draftMode: pVideoDraftMode,
                        promptUpsampling: pVideoPromptUpsampling,
                        usage,
                    });
                }
                if (activeVideoModel === 'kling-motion') {
                    if (!referencePayload) {
                        throw new Error('Kling Motion Control requires a storyboard or start frame.');
                    }
                    if (!resolvedMotionReferenceUrl) {
                        throw new Error('Kling Motion Control requires a reference video.');
                    }
                    const refResponse = await fetch(resolvedMotionReferenceUrl);
                    const refBlob = await refResponse.blob();
                    const refMimeType = refBlob.type || 'video/mp4';
                    const refBase64 = await fileToBase64(new File([refBlob], 'motion_ref.mp4', { type: refMimeType }));
                    return generateVideoWithKlingMotionControl(
                        candidateMotionPrompt,
                        referencePayload,
                        { base64: refBase64, mimeType: refMimeType },
                        {
                            mode: shot.motionControlMode || 'std',
                            characterOrientation: shot.motionControlOrientation || 'image',
                            keepOriginalSound: shot.motionControlKeepSound ?? false,
                            usage,
                        }
                    );
                }
                if (activeVideoModel === 'kling-25') {
                    if (!referencePayload) {
                        throw new Error('Kling 2.5 Turbo requires a storyboard or start frame.');
                    }
                    return generateVideoWithKling(candidateMotionPrompt, referencePayload, { usage, durationSeconds: normalizedDurationSeconds });
                }
                if (activeVideoModel === 'kling-o3-pro-fal') {
                    const referenceVideo = resolvedMotionReferenceUrl
                        ? await getBase64FromUrl(resolvedMotionReferenceUrl)
                        : undefined;
                    if (klingUseReferenceVideoForO3 && !referenceVideo) {
                        throw new Error('Kling O3 Pro reference mode requires a reference video.');
                    }
                    if (!referencePayload) {
                        throw new Error('Kling O3 Pro requires a storyboard or start frame.');
                    }
                    return generateVideoWithFalKlingO3(candidateMotionPrompt, referencePayload, { usage,
                        endImage: endFramePayload,
                        duration: normalizedDurationSeconds,
                        generateAudio: !burstPrompt && audioFx.allowModelAudio && (klingGenerateAudio),
                        aspectRatio: klingAspectRatio,
                        multiPrompt: klingParts.length > 0 ? klingParts : undefined,
                        shotType: klingShotType === 'static' ? 'static' : 'dynamic',
                        referenceImages: resolvedKlingBindings.referenceImages,
                        elements: resolvedKlingBindings.elements,
                        referenceVideo: klingUseReferenceVideoForO3 ? referenceVideo : undefined,
                    });
                }
                if (activeVideoModel === 'kling-v3-pro-i2v-fal') {
                    if (!referencePayload) {
                        throw new Error('Kling v3 Pro I2V requires a storyboard or start frame.');
                    }
                    return generateVideoWithFalKlingV3Image(candidateMotionPrompt, referencePayload, { usage,
                        endImage: endFramePayload,
                        duration: normalizedDurationSeconds,
                        aspectRatio: klingAspectRatio,
                        generateAudio: !burstPrompt && audioFx.allowModelAudio && (klingGenerateAudio),
                        negativePrompt: klingNegative || undefined,
                        cfgScale: normalizedKlingCfg,
                        voiceIds: klingVoiceIds.length > 0 ? klingVoiceIds : undefined,
                        multiPrompt: klingParts.length > 0 ? klingParts : undefined,
                        shotType: klingShotType,
                        elements: resolvedKlingBindings.elements,
                        referenceImages: resolvedKlingBindings.referenceImages,
                    });
                }
                // Models added from the Make Video page (APP-458), called the way that page calls them.
                const addedVideoAspect = pickAddedVideoAspect(activeVideoModel, resolveFilmingDeliveryAspectRatio() || resolveShotEffectiveAspectRatio(shot));
                const addedVideoAudio = !burstPrompt && audioFx.allowModelAudio;
                const fiveAspects = addedVideoAspect as '16:9' | '9:16' | '1:1' | '4:3' | '3:4';
                if (activeVideoModel === 'flux-3-t2v-fal') {
                    return generateVideoWithFalFlux3Text(candidateMotionPrompt, { usage, duration: normalizedDurationSeconds, aspectRatio: fiveAspects, resolution: resolutionApi as FalFlux3VideoResolution, audio: addedVideoAudio });
                }
                if (activeVideoModel === 'flux-3-i2v-fal') {
                    if (!referencePayload) {
                        throw new Error('FLUX.3 Video (Image-to-Video) requires a storyboard or start frame.');
                    }
                    return generateVideoWithFalFlux3Image(candidateMotionPrompt, referencePayload, { usage, duration: normalizedDurationSeconds, aspectRatio: fiveAspects, resolution: resolutionApi as FalFlux3VideoResolution, audio: addedVideoAudio });
                }
                if (activeVideoModel === 'happy-horse-t2v-fal') {
                    return generateVideoWithFalHappyHorseText(candidateMotionPrompt, { duration: normalizedDurationSeconds, aspectRatio: fiveAspects, resolution: resolutionApi as '720p' | '1080p', usage });
                }
                if (activeVideoModel === 'happy-horse-i2v-fal') {
                    if (!referencePayload) {
                        throw new Error('Happy Horse 1.0 (Image-to-Video) requires a storyboard or start frame.');
                    }
                    return generateVideoWithFalHappyHorseImage(candidateMotionPrompt, referencePayload, { duration: normalizedDurationSeconds, resolution: resolutionApi as '720p' | '1080p', usage });
                }
                if (activeVideoModel === 'kling-26') {
                    return generateVideoWithKling26(candidateMotionPrompt, { usage,
                        startImage: referencePayload,
                        aspectRatio: addedVideoAspect as '16:9' | '9:16' | '1:1',
                        duration: normalizedDurationSeconds >= 8 ? 10 : 5,
                        generateAudio: addedVideoAudio,
                    });
                }
                const addedMachgenModel = MACHGEN_HUB_VIDEO_IDS[activeVideoModel];
                if (addedMachgenModel) {
                    return generateVideoWithMachgen(addedMachgenModel, candidateMotionPrompt, {
                        duration: normalizedDurationSeconds,
                        aspectRatio: addedVideoAspect,
                        startImage: referencePayload,
                        endImage: referencePayload && MACHGEN_VIDEO_MODELS[addedMachgenModel].endFrame ? endFramePayload : undefined,
                        usage,
                    });
                }
                if (isFalCatalogVideoModel(activeVideoModel) || higgsfieldHostsVideoModel(activeVideoModel)) {
                    const catalogEntry = getFalVideoCatalogEntry(activeVideoModel) || DOP_ENTRY;
                    if (!referencePayload && !catalogEntry.paths.text && activeVideoModel !== 'higgsfield-dop-lite') {
                        throw new Error(`${catalogEntry.label} requires a storyboard or start frame.`);
                    }
                    if (!referencePayload && activeVideoModel === 'higgsfield-dop-lite') {
                        throw new Error('Higgsfield DoP needs a storyboard or start frame.');
                    }
                    return generateCatalogVideo(activeVideoModel, candidateMotionPrompt, {
                        image: referencePayload,
                        endImage: endFramePayload,
                        duration: normalizedDurationSeconds,
                        aspectRatio: pickCatalogAspect(catalogEntry, resolveFilmingDeliveryAspectRatio() || resolveShotEffectiveAspectRatio(shot)),
                        resolution: resolutionApi,
                        audio: !burstPrompt,
                        negativePrompt: klingNegative || undefined,
                        usage,
                    });
                }
                if (activeVideoModel === 'grok-imagine-i2v-fal') {
                    if (!referencePayload) {
                        throw new Error('Grok Imagine I2V requires a storyboard or start frame.');
                    }
                    return generateVideoWithFalGrokImagineI2V(candidateMotionPrompt, referencePayload, { usage,
                        duration: normalizedDurationSeconds,
                        aspectRatio: shapeFor(projectAspect(), GROK_SHAPES),
                        resolution: resolutionApi as '480p' | '720p',
                    });
                }
                if (activeVideoModel === 'h3-lipsync-fal') {
                    if (!voiceoverPayload) throw new Error('MiniMax H3 Max Lip Sync requires a voiceover audio track.');
                    if (!referencePayload) throw new Error('MiniMax H3 Max Lip Sync requires a storyboard or start frame.');
                    return generateVideoWithFalH3LipSync(referencePayload, voiceoverPayload, { usage, resolution: resolutionApi });
                }
                if (activeVideoModel === 'aurora-fal') {
                    if (!voiceoverPayload) {
                        throw new Error('Creatify Aurora requires a voiceover audio track.');
                    }
                    if (!referencePayload) {
                        throw new Error('Creatify Aurora requires a storyboard or start frame.');
                    }
                    return generateVideoWithFalCreatifyAurora(
                        referencePayload,
                        voiceoverPayload,
                        { usage, prompt: candidateMotionPrompt, resolution: resolutionApi as '480p' | '720p' }
                    );
                }
                return generateVideoWithLtx(candidateMotionPrompt, { usage,
                    image: referencePayload,
                    duration: normalizedDurationSeconds as 6 | 8 | 10 | 12 | 14 | 16 | 18 | 20,
                    resolution: resolutionApi as '1080p' | '2k' | '4k' | undefined,
                });
            };

            const reviewVideoAttempt = async (candidateUrl: string, candidatePrompt: string) => {
                if (!shouldReviewFilmingContinuity) return null;
                try {
                    const nextShots = shotPrompts.map((entry) => (
                        isShot(entry)
                            ? {
                                ...entry,
                                motionPrompt: candidatePrompt,
                                filmingContinuityRefinedPrompt: candidatePrompt !== originalMotionPrompt ? candidatePrompt : undefined,
                                videoUrl: candidateUrl,
                                isFilming: false,
                            }
                            : entry
                    ));
                    // A review is a paid call of its own: it is another job of this shot (nothing is recorded as a failed review; a review that fails is not retried).
                    const result = await withUsageTag(
                        { sceneNumber: shot.sceneNumber, shot: shot.shot, jobId: `${usageJobId}:review`, attempt: reviewCount += 1 },
                        () => handleRunGeminiContinuityReview([shotNumber], {
                            silent: true,
                            nextShots,
                            mode: 'rendered',
                        }),
                    );
                    return result.shotReviews?.[0]?.review || null;
                } catch (reviewError) {
                    console.warn(`Gemini Continuity Review failed for shot ${shotNumber}.`, reviewError);
                    const reviewNotice = geminiStepAnnouncer('review', reviewError);
                    if (reviewNotice) notify(reviewNotice, { tone: geminiNoticeTone(reviewError) });
                    if (isGeminiLimitError(reviewError)) markGeminiQuotaHit();
                    return null;
                }
            };

            const attemptResults: Array<{
                promptText: string;
                video: MediaItem;
                review: ShotContinuityReview | null;
                refinementSummary?: string;
            }> = [];

            let promptText = shot.filmingContinuityRefinedPrompt?.trim() || originalMotionPrompt;
            let bestAttemptIndex = -1;
            // One id for this filming run of the shot; each pass of the refine loop is an attempt of it (plan 98 stage 3).
            const usageJobId = `shot-video:${shotNumber}:${Date.now().toString(36)}`;
            let reviewCount = 0;
            const totalAttempts = shouldAutoRefineFilmingContinuity ? FILMING_CONTINUITY_AUTO_REFINE_MAX_ATTEMPTS : 1;

            for (let attempt = 1; attempt <= totalAttempts; attempt += 1) {
                // Stop pressed during the review or the prompt refinement of the last pass: no new paid clip (plan 99).
                run.throwIfStopped();
                // A refine pass is another paid clip: it is held to the same spending limits as the first one (the batch counted that one).
                // A single render (not one a batch already counted) is checked and counted here (audit F-0087).
                if (attempt === 1 && (!options?.errorSink || (options.segment?.index ?? 0) > 0)) await takeSpend(videoModel, { unattended: options?.unattended });
                if (attempt > 1) {
                    const gate = checkSpend({ provider: videoModel });
                    if (!gate.ok) {
                        setShotPrompts(prev => prev.map(s => isShot(s) ? { ...s, analysisNotes: [...(s.analysisNotes || []).filter((note) => !note.startsWith('Refinement stopped')), `Refinement stopped after ${attempt - 1} clip${attempt === 2 ? '' : 's'}: ${gate.reason || 'the spending limit was reached.'} The best clip so far is kept.`] } : s));
                        break;
                    }
                    recordSpend({ provider: videoModel });
                }
                const ratioAwarePrompt = applyFilmingAspectRatioToPrompt(promptText, shot);
                // The tag is handed to the pass: engines that take it (the catalog video models) record their entry with this shot's scene, shot
                // and job id themselves, which holds with several shots running at once. For the others the entries this pass records are claimed
                // for the shot afterwards, only while it is the one open call. A failed pass is recorded as an attempt with no known charge, against
                // the engine that ran; on Auto that is the engine the pass picked, and when it could not be told the attempt is recorded with the
                // provider "unknown" (never priced, never dropped). An engine that runs on this computer has no bill, so no row.
                const renderedVideo = await withUsageTag(
                    { sceneNumber: shot.sceneNumber, shot: shot.shot, jobId: usageJobId, attempt, signal: run.signal },
                    (usage) => renderVideoAttempt(ratioAwarePrompt, usage),
                    () => {
                        const engine = isAutoModel ? pickedVideoModel : videoModel;
                        const provider = usageProviderForEngine(engine, engine ? findModelCapability(engine)?.provider : undefined, isAutoModel);
                        return { provider, model: provider === 'unknown' ? undefined : engine, kind: 'video', unitLabel: 'clip', note: provider === 'unknown' ? 'Failed attempt on the Auto engine: which engine ran is not known, so the cost is not known' : undefined };
                    },
                );
                // Stop was pressed while the clip was being made: the clip is dropped, not saved or reviewed.
                run.throwIfStopped();
                const review = await reviewVideoAttempt(renderedVideo.url, ratioAwarePrompt);
                attemptResults.push({
                    promptText: ratioAwarePrompt,
                    video: renderedVideo,
                    review,
                });

                const currentIndex = attemptResults.length - 1;
                const currentScore = review?.score ?? -1;
                const bestScore = bestAttemptIndex >= 0 ? (attemptResults[bestAttemptIndex].review?.score ?? -1) : -1;
                if (bestAttemptIndex === -1 || currentScore >= bestScore) {
                    bestAttemptIndex = currentIndex;
                }

                if (!shouldAutoRefineFilmingContinuity || !review || review.status === 'aligned' || attempt >= totalAttempts) {
                    break;
                }

                try {
                    const refinement = await refineFilmingPromptForContinuity({
                        script: storyBible.script,
                        projectTitle: storyBible.title,
                        projectStyle: storyBible.selectedStyle,
                        currentPrompt: promptText,
                        shot: {
                            shot: shot.shot,
                            description: shot.description,
                            prompt: shot.prompt,
                            environment: shot.environment,
                            characters: shot.characters,
                            products: shot.products,
                            wardrobe: getOutfitLabelsForShot(shot),
                            contextReferences: runtimeContextReferences.map((ref) => ({
                                name: ref.name,
                                purpose: ref.purpose,
                                tag: ref.tag,
                            })),
                            usePreviousShotContext: shot.usePreviousShotContext,
                            hasStartFrame: Boolean(referenceImageUrl),
                            hasEndFrame: Boolean(shot.endFrameUrl),
                            hasMotionReference: Boolean(resolvedMotionReferenceCandidates[0]?.videoUrl),
                        },
                        previousShot: previousShot
                            ? {
                                shot: previousShot.shot,
                                description: previousShot.description,
                                prompt: previousShot.prompt,
                                environment: previousShot.environment,
                                characters: previousShot.characters,
                                wardrobe: getOutfitLabelsForShot(previousShot),
                            }
                            : null,
                        review,
                    });

                    attemptResults[currentIndex].refinementSummary = refinement.summary;
                    const nextPrompt = refinement.refinedPrompt?.trim();
                    if (!refinement.shouldRetry || !nextPrompt || nextPrompt === promptText.trim()) {
                        break;
                    }
                    promptText = nextPrompt;
                } catch (refinementError) {
                    console.warn(`Filming continuity auto-refine failed for shot ${shotNumber}.`, refinementError);
                    break;
                }
            }

            run.throwIfStopped();
            const bestAttempt = attemptResults[Math.max(0, bestAttemptIndex)];
            const attemptedUrls = attemptResults.map((entry) => entry.video.url);
            // The sound policy allows no model sound, and not every model has a switch for it: a clip that still has some is cleared (APP-558).
            const silenced = audioFx.allowModelAudio ? null : await silenceClip(bestAttempt.video.url, getBase64FromUrl, window.electron?.media?.stripAudioData);
            const chosenUrl = silenced ? silenced.url : bestAttempt.video.url;
            if (silenced?.removed) {
                attemptedUrls[attemptedUrls.indexOf(bestAttempt.video.url)] = silenced.kept ?? bestAttempt.video.url;
                attemptedUrls.push(silenced.url);
            }
            const soundNote = silenced ? silenceNote(silenced) : '';
            const refinementSummary = bestAttempt.review
                ? `Filming Continuity Auto-Refine: ${bestAttempt.review.status} ${bestAttempt.review.score}% after ${attemptResults.length} pass${attemptResults.length === 1 ? '' : 'es'}. ${bestAttempt.refinementSummary || bestAttempt.review.summary}`
                : attemptResults.length > 1
                    ? `Filming Continuity Auto-Refine: completed ${attemptResults.length} passes without a review score.`
                    : '';

            const withNewClip = (entry: ShotPrompt): ShotPrompt => {
                    if (entry.shot !== shotNumber) return entry;
                    const nextVersions = [...(entry.videoVersions || [])];
                    attemptedUrls.forEach((url) => {
                        if (!nextVersions.includes(url)) {
                            nextVersions.push(url);
                        }
                    });
                    const cleanedNotes = (entry.analysisNotes || []).filter((item) => !item.startsWith('Filming Continuity Auto-Refine') && !item.startsWith(CHAIN_NOTE_PREFIX));
                    // A start frame or choice the user changed while the clip was filming stays as they left it.
                    const untouched = entry.startFrameUrl === chainStartShot.startFrameUrl && entry.frameChain === chainStartShot.frameChain;
                    return {
                        ...entry,
                        ...(untouched ? chain.patch : {}),
                        videoUrl: chosenUrl,
                        videoVersions: nextVersions,
                        selectedVideoIndex: nextVersions.indexOf(chosenUrl),
                        // A new clip: what was removed from an earlier one says nothing about this one.
                        audioRemoved: silenced?.removed || undefined,
                        // The prompt asked the model for no music (Music: Build from my cues or No music, or a Sound policy without music).
                        filmedNoMusic: audioFx.allowModelAudio && !audioFx.music ? true : undefined,
                        motionPrompt: bestAttempt.promptText,
                        isFilming: false,
                        filmingContinuityRefinedPrompt: bestAttempt.promptText !== originalMotionPrompt ? bestAttempt.promptText : undefined,
                        filmingContinuityRefinementSummary: refinementSummary || undefined,
                        filmingContinuityRefinementPasses: attemptResults.length,
                        analysisNotes: [
                            ...(refinementSummary ? upsertFilmingContinuityAutoRefineNote(cleanedNotes, refinementSummary) : cleanedNotes).filter((item) => !item.startsWith(SOUND_NOTE_PREFIX)),
                            ...(soundNote ? [soundNote] : []),
                            ...(chain.note ? [chain.note] : []),
                        ],
                    };
            };
            chainShotsRef.current = chainShotsRef.current.map(withNewClip);
            setShotPrompts((prev) => {
                return applyGeminiContinuityReviewToShots(
                    prev.map(withNewClip),
                    bestAttempt.review ? [{ shot: shotNumber, review: bestAttempt.review }] : [],
                    [shotNumber],
                );
            });

            if (failedNoticeShotRef.current === shotNumber) { failedNoticeShotRef.current = null; setError(null); }
            if (attemptResults.length > 1) {
                if (bestAttempt.review) {
                    pushUiStatus(`Shot ${formatShotLabel(shot)} auto-refined to ${bestAttempt.review.score}% filmed continuity after ${attemptResults.length} passes.`);
                } else {
                    pushUiStatus(`Shot ${formatShotLabel(shot)} ran ${attemptResults.length} filmed continuity passes.`);
                }
            }
            return true;
        } catch (e) {
            // A stop is not an error: the wrapper below has already cleared the shot and says it was stopped.
            if (run.isStopped()) return false;
            if (isShotStoppedError(e)) { setShotPrompts(prev => prev.map(s => isShot(s) ? { ...s, isFilming: false } : s)); return false; }
            console.error(e);
            setShotPrompts(prev => prev.map(s => isShot(s) ? { ...s, isFilming: false } : s));
            const msg = e instanceof Error ? e.message : String(e);
            recordError({ source: wasChangedByWordRules(`video:${shotNumber}`) ? 'Filming (words changed)' : 'Filming', reason: msg, project: storyBible.title, shot: String(shotNumber), model: videoModel });
            if (!options?.errorSink) failedNoticeShotRef.current = shotNumber;
            // A batch passes a sink and keeps the message with the clip: it may try the clip again (a rate limit, a timeout), and the page shows no error for a try that is retried.
            if (options?.errorSink) options.errorSink.message = `Failed to film Shot ${shotNumber}: ${msg}`;
            if (msg.includes('403') || msg.includes('PERMISSION_DENIED')) {
                handleError(e);
            } else if (!options?.errorSink) {
                setError(`Failed to film Shot ${shotNumber}: ${msg}`);
            }
            return false;
        }
    };

    /** The joined clip of a chained long shot, as a data address. Needs the desktop app (ffmpeg). */
    const joinChainedClips = async (urls: string[], total: number): Promise<string> => {
        const join = window.electron?.media?.joinClips;
        if (!join) throw new Error('Joining the clips of a long shot needs the desktop app.');
        const clips = await Promise.all(urls.map(async (url) => { const { base64, mimeType } = await getBase64FromUrl(url); return { data: base64, mimeType }; }));
        const joined = await join({ clips, seconds: total });
        if (!joined?.ok || !joined.data) throw new Error(joined?.error || 'The clips could not be joined.');
        return `data:${joined.mimeType || 'video/mp4'};base64,${joined.data}`;
    };

    /**
     * A shot longer than the model's longest clip, filmed as chained clips and joined into one (plan 100, APP-960). Clip 1 films as usual;
     * each next clip starts from the last picture of the one before; the clips are joined and cut to the length asked for. A failure puts the
     * shot's earlier clip back, so nothing half-made is left in its versions.
     */
    const filmChainedShot = async (shotNumber: number, run: ShotRun, plan: LongShotPlan, options?: FilmShotOptions): Promise<boolean> => {
        // The shot this job was started for, whatever number it has by the time the result arrives.
        const isShot = sameShot(shotPrompts.find((entry) => entry.shot === shotNumber), shotNumber);
        const earlier = chainShotsRef.current.find((entry) => entry.shot === shotNumber);
        const keep = { videoUrl: earlier?.videoUrl, videoVersions: [...(earlier?.videoVersions || [])], selectedVideoIndex: earlier?.selectedVideoIndex };
        const restore = () => {
            const put = (entry: ShotPrompt): ShotPrompt => (isShot(entry) ? { ...entry, ...keep, isFilming: false } : entry);
            chainShotsRef.current = chainShotsRef.current.map(put);
            setShotPrompts((prev) => prev.map(put));
        };
        const pieces: string[] = [];
        // Parts an earlier try already paid for are kept in Media and used again (audit F-0060).
        const source = earlier || shotPrompts.find((entry) => entry.shot === shotNumber);
        const key = chainKey(videoModel, plan.segments, source?.motionPrompt || '', source?.startFrameUrl || source?.imageUrl || '');
        const partIds = source?.chainParts?.key === key ? [...source.chainParts.mediaIds] : [];
        const keptParts = partIds.map((id) => mediaItemsRef.current.find((item) => item.id === id)?.url);
        const noteParts = () => {
            const put = (entry: ShotPrompt): ShotPrompt => (isShot(entry) ? { ...entry, chainParts: partIds.length ? { key, mediaIds: [...partIds] } : undefined } : entry);
            chainShotsRef.current = chainShotsRef.current.map(put);
            setShotPrompts((prev) => prev.map(put));
        };
        let startFrameUrl: string | undefined;
        try {
            for (let index = 0; index < plan.segments.length; index += 1) {
                run.throwIfStopped();
                const already = keptParts[index];
                if (already && keptParts.slice(0, index).every(Boolean)) {
                    pushUiStatus(`Shot ${shotNumber}: clip ${index + 1} of ${plan.segments.length} was already made, so it is used again.`);
                    pieces.push(already);
                    if (index < plan.segments.length - 1) {
                        const picked = await pickChainFrame(already);
                        if (!picked.frame) { restore(); throw new Error(`The last picture of clip ${index + 1} could not be read, so the next clip could not start from it.`); }
                        startFrameUrl = picked.frame;
                    }
                    continue;
                }
                pushUiStatus(`Shot ${shotNumber}: clip ${index + 1} of ${plan.segments.length} (${plan.segments[index]} s)`);
                const ok = await generateShotVideoOnce(shotNumber, run, { ...options, segment: { seconds: plan.segments[index], startFrameUrl, index, count: plan.segments.length } });
                if (!ok) { restore(); return false; }
                const made = chainShotsRef.current.find((entry) => entry.shot === shotNumber)?.videoUrl;
                if (!made) { restore(); throw new Error(`Clip ${index + 1} of the long shot came back empty.`); }
                pieces.push(made);
                const part: MediaItem = { id: `chain-${shotNumber}-${index + 1}-${Date.now().toString(36)}`, type: 'video', url: made, name: `Shot ${shotNumber}, part ${index + 1} of ${plan.segments.length}`, source: 'generated' };
                setMediaItems((prev) => [...prev, part]);
                mediaItemsRef.current = [...mediaItemsRef.current, part];
                partIds[index] = part.id;
                noteParts();
                // A piece is not a take of the shot: it lives in memory until the join, so a save made in the meantime writes no piece file to the project.
                const hide = (entry: ShotPrompt): ShotPrompt => (isShot(entry) ? { ...entry, ...keep, isFilming: true } : entry);
                chainShotsRef.current = chainShotsRef.current.map(hide);
                setShotPrompts((prev) => prev.map(hide));
                if (index < plan.segments.length - 1) {
                    const picked = await pickChainFrame(made);
                    if (!picked.frame) { restore(); throw new Error(`The last picture of clip ${index + 1} could not be read, so the next clip could not start from it.`); }
                    startFrameUrl = picked.frame;
                }
            }
            run.throwIfStopped();
            const joined = await joinChainedClips(pieces, plan.total);
            const note = `Long shot: ${describePlan(plan)}.`;
            const finish = (entry: ShotPrompt): ShotPrompt => {
                if (entry.shot !== shotNumber) return entry;
                const versions = [...keep.videoVersions.filter((url) => !pieces.includes(url)), joined];
                return {
                    ...entry,
                    videoUrl: joined,
                    videoVersions: versions,
                    selectedVideoIndex: versions.length - 1,
                    audioRemoved: undefined,
                    chainParts: undefined,
                    isFilming: false,
                    analysisNotes: [...(entry.analysisNotes || []).filter((item) => !item.startsWith('Long shot:')), note],
                };
            };
            chainShotsRef.current = chainShotsRef.current.map(finish);
            setShotPrompts((prev) => prev.map(finish));
            // The joined clip replaces its parts.
            setMediaItems((prev) => prev.filter((item) => !partIds.includes(item.id)));
            pushUiStatus(`Shot ${shotNumber}: ${note}`);
            return true;
        } catch (error) {
            restore();
            if (run.isStopped()) return false;
            if (isShotStoppedError(error)) { setShotPrompts(prev => prev.map(s => isShot(s) ? { ...s, isFilming: false } : s)); return false; }
            const message = error instanceof Error ? error.message : String(error);
            recordError({ source: 'Filming', reason: message, project: storyBible.title, shot: String(shotNumber), model: videoModel });
            if (options?.errorSink) options.errorSink.message = `Failed to film Shot ${shotNumber}: ${message}`;
            else { failedNoticeShotRef.current = shotNumber; setError(`Failed to film Shot ${shotNumber}: ${message}`); }
            return false;
        }
    };

    /** The plan for a shot that is wanted longer than the model's longest clip, when the project chains such shots (Project Setup). */
    const longShotPlanFor = (shotNumber: number): LongShotPlan | null => {
        if (!storyBible.chainLongShots) return null;
        const shot = chainShotsRef.current.find((entry) => entry.shot === shotNumber) || shotPrompts.find((entry) => entry.shot === shotNumber);
        if (!shot || shot.burstFrame?.prompt?.trim()) return null;
        // With Auto the plan is for the engine it would use; with none, the shot itself says why when it is filmed.
        const videoModel = (isAutoModel && previewAutoVideoEngine(shot)) || videoModelSetting;
        return planLongShot(getVideoDurationConfig(videoModel), wantedSeconds(shot, Number(videoDurationSeconds) || 5));
    };

    // Every start of a shot's clip goes through here, so Stop on the shot (card or batch) can end it (plan 99).
    const handleGenerateShotVideo = async (shotNumber: number, options?: FilmShotOptions): Promise<boolean> => {
        // The shot this job was started for, whatever number it has by the time the result arrives.
        const isShot = sameShot(shotPrompts.find((entry) => entry.shot === shotNumber), shotNumber);
        // A press of Generate asks again; a batch keeps what was ticked in its own window.
        if (!options?.errorSink) forgetApproval(`video:${shotNumber}`);
        const run = beginShotRun(shotRunKey('video', shotNumber));
        try {
            const plan = options?.segment ? null : longShotPlanFor(shotNumber);
            const outcome = await Promise.race([plan ? filmChainedShot(shotNumber, run, plan, options) : generateShotVideoOnce(shotNumber, run, options), run.whenStopped.then(() => 'stopped' as const)]);
            if (outcome === 'stopped') {
                setShotPrompts(prev => prev.map(s => isShot(s) ? { ...s, isFilming: false } : s));
                pushUiStatus(`Shot ${shotNumber} stopped. Clips already made are kept.`);
                return false;
            }
            return outcome;
        } finally {
            run.end();
        }
    };

    return { previewAutoVideoEngine, normalizeKlingMultiFrameShotNumbers, updateShotKlingMultiFrameSlot, handleOpenKlingMultiFramePanel, handleAutofillKlingMultiFramePanel, handleBuildKlingMultiFramePanel, getVideoDurationConfig, resolveVideoDurationSeconds, resolveShotSeconds, buildVeoElementsHintForShot, saveShotBurstFrame, shapeFilmingPrompt, lockFilmingPrompt, filmingVoiceFor, finishFilmingPrompt, filmingAudioFor, handleGenerateShotVideo };
}
