// Extracted from ProjectHubWorkspace.tsx (audit A-007, L-19): drawing the storyboard picture of a shot (generate, new angle, all shots, lens for all, motion prompt). Moved as written, no behaviour change.
import { sameShot } from '../../services/shotLinks';
import React from 'react';
import { type PresetOption } from '../../data/shotPresetIds';
import { SHOT_TYPE_PRESETS } from '../../data/shotTypeData';
import { shotKnowledgePrompt } from '../../knowledge/registry';
import { applyCameraFeelToPrompt } from '../../services/cameraFeelPrompt';
import { movementHintForWriter, applyCameraMovementsToPrompt } from '../../services/cameraMovementPrompt';
import { characterRuleLinesForShot } from '../../services/characterPromptNotes';
import { CUSTOM_ENDPOINT_PREFIX } from '../../services/customEndpoints';
import { type MovementPreset } from '../../services/customMovements';
import { shotFailureMessage } from '../../services/providerErrorText';
import { recordError } from '../../services/errorLog';
import { forgetApproval, gatePrompt, wasChangedByWordRules } from '../../services/wordRulesGate';
import { probeDrawThings, isDrawThingsEditModel } from '../../services/drawThingsService';
import { generateWithEndpoint } from '../../services/endpointGenerate';
import { endpointReferenceLimit, endpointImageInput } from '../../services/endpointPages';
import { generateImageWithFalQwenImageMax, generateImageWithFalSeedreamV5Lite, generateImageWithFalSeedreamV5Pro, editImageWithFalSeedreamV5Pro, generateImageWithFalKrea2, generateImageWithFalIdeogramV4, generateImageWithFalKrea3, editImageWithFalKrea3, generateImageWithFalFlux3, toFlux3Options, editImageWithFalFlux3, generateImageWithFalGptImage2, editImageWithFalGptImage2, generateImageWithFalGrokImagine, editImageWithFalWanV27Pro, generateImageWithFalWanV27Pro, editImageWithFalNanoBanana2, generateImageWithFalNanoBanana2, editImageWithFalQwenMultiAngle } from '../../services/falAiService';
import { isGeminiEmbedding2Configured, type ReviewRenderedContinuityResult } from '../../services/geminiEmbeddingService';
import { shouldUsePreviousShotContext, generateImageWithReferences, GEMINI_NANO_BANANA_21_IMAGE_MODEL, refineStoryboardPromptForContinuity, reviewCinematography, generateMotionPromptForShot } from '../../services/geminiService';
import { isHiggsfieldImageModel, generateImageWithHiggsfield } from '../../services/higgsfieldService';
import { type MidjourneyReference, generateImagesWithMidjourney, getMidjourneyConcurrency } from '../../services/midjourneyAgentService';
import { getGenerationLanesFor } from '../../services/generationLanes';
import { generationSlotsFor } from '../../services/generationSlots';
import { findModelCapability, isModelTaskSupported } from '../../services/modelCapabilityRegistry';
import { usageProviderForEngine, withUsageTag, type UsageTag } from '../../utils/usageTracker';
import { adaptPromptForModel, promptStyleGuide } from '../../services/promptStyle';
import { withSeriesLocks, withoutSeriesLocks } from '../../series/continuityLocks';
import { mergeShotContext } from '../../services/referenceTextMatch';
import { generateImageWithQwenImage, editImageWithQwen, generateImageWithGptImage15, generateImageWithWan27ImagePro, editImageWithFireRed, generateImageWithZImage, generateImageWithFluxKlein, generateImageWithFlux2Turbo, generateImageWithSeedreamReferences, generateImageWithSeedream } from '../../services/replicateService';
import { buildShotFilmLookPrompt } from '../../services/shotFilmLook';
import { leaveOutLine } from '../../services/shotLeaveOut';
import { checkSpend, recordSpend, takeHandSpend, takeSpend } from '../../services/spendGuard';
import { storyboardFrameInstruction } from '../../services/storyboardFrameInstruction';
import { type StyleLock, type WorldLook } from '../../services/styleLock';
import { notify } from '../../services/appDialogs';
import { startTask } from '../../services/taskCenter';
import { framePromptForShot, usesAppTextCard, CARD_PLATE_CLEAN_PROMPT } from '../../services/textCard';
import { generateVeoStudioImage } from '../../services/veoStudioImage';
import { generateImageWithGrok } from '../../services/xaiService';
import { ShotPrompt, ReferenceItem, MediaItem, ShotContinuityReview, StoryBible, type ShotContextReference, type StyleReference } from '../../types';
import { yawDistance, describeLocationView, pickReferenceAngleForYaw, pickReferenceImageForYaw } from '../../utils/environmentWorldModel';
import { getBase64FromUrl, fileToBase64 } from '../../utils/helpers';
import { pickImageModel } from '../../utils/modelAutoSelect';
import { pickWithKeys } from '../../services/autoModelKeys';
import { previousInScreenOrder, establishingShotOf } from '../../utils/shotOrder';
import { formatCameraAngleHintFromAngles } from './anglePresets';
import { resolveModelAspectRatio, buildAspectRatioPromptHint, applyCinemascopeCrop, type AspectRatioOption, type ModelAspectRatio } from './aspectRatio';
import { type LensPreset, type CameraPreset } from './cameraPresets';
import { lookKey, usableRefinement } from '../../services/refinedPrompt';
import { alignShotToConcept, buildContextReferencesFromConcept, matchesRefName, refForName } from './conceptMatching';
import { STORYBOARD_CONTINUITY_AUTO_REFINE_MAX_ATTEMPTS } from './hubPrefs';
import { createGeminiCreditsLatch, createStoryboardTimings, formatStoryboardTiming, GEMINI_CREDITS_DEPLETED_NOTICE, isGeminiCreditsDepletedError, storyboardBatchCreditsLatch, timeStep } from './storyboardBatchGuards';
import { isLocalImageModel, STORYBOARD_FIRST_IMAGE_IS_BASE, REFERENCE_MODEL_OPTIONS, STORYBOARD_TEXT_ONLY_MODELS, ADDED_IMAGE_MODELS, ADDED_IMAGE_MODELS_WITH_REFERENCES, type ReferenceImageModel, type FilmingVideoModel } from './modelCatalogs';
import { type ProductionPhase } from './phases';
import { beginShotRun, isShotStoppedError, shotRunKey, type ShotRun } from '../../services/shotRunControl';
import { resolveLightingPresetId, resolveShotTypePresetId } from './shotPresetAliases';

export type UseShotImageGenerationInputs = {
    shotPrompts: ShotPrompt[];
    setShotPrompts: React.Dispatch<React.SetStateAction<ShotPrompt[]>>;
    storyBible: StoryBible;
    useGeminiContextMemory: boolean;
    handleSuggestGeminiContextForShot: (shotNumber: number) => Promise<{ addedCount: number; summary: string; model: string; suggestions: ShotContextReference[]; }>;
    mergeShotContextReferences: (existing: ShotPrompt['contextReferences'], additions: ShotPrompt['contextReferences']) => ShotContextReference[];
    references: ReferenceItem[];
    resolveOutfitSelectionsForShot: (shot: ShotPrompt, alignedShot: ShotPrompt) => { selections: Record<string, string>; changed: boolean; };
    resolveShotReferenceImages: (shot: ShotPrompt, alignedShot: ShotPrompt, outfitSelections?: Record<string, string>) => { url: string; label: string; kind: 'character' | 'outfit' | 'environment' | 'prop'; }[];
    shotLookWords: (shot: ShotPrompt, options?: { omitCameraBody?: boolean; }) => { cameraPreset: CameraPreset; lensPreset: LensPreset; shotTypePrompt: string; lightingPrompt: string; cameraLensPrompt: string; };
    styleLock: StyleLock;
    referenceAspectRatio: AspectRatioOption;
    referenceImageModel: ReferenceImageModel;
    styleFrameUrl: string;
    loadStyleFrame: () => Promise<{ base64: string; mimeType: string; } | null>;
    referenceLoraUrl: string;
    referenceLoraScale: number;
    getOutfitLabelsForShot: (shot: ShotPrompt) => string[];
    useStoryboardContinuityAutoRefine: boolean;
    stylePromptForShot: (shot: ShotPrompt) => string;
    worldLook: WorldLook;
    midjourneyStyleRefs: () => MidjourneyReference[];
    projectPath: string;
    imageSize: '1K' | '2K' | '4K';
    styleReferences: StyleReference[];
    isMultiAngleModel: boolean;
    editMultiAngleImages: (prompt: string, baseImage: { base64: string; mimeType: string; } | Array<{ base64: string; mimeType: string; }>, opts?: { numOutputs?: number; }) => Promise<MediaItem[]>;
    useFalMultiAngle: boolean;
    renderQwenImage21: (prompt: string, refs: Array<{ base64: string; mimeType: string; }>, modelAspectRatio: ModelAspectRatio) => Promise<MediaItem>;
    renderMachgenImage: (model: 'machgen-flux2-dev' | 'machgen-hidream-o1', prompt: string, refs: Array<{ base64: string; mimeType: string; }>, modelAspectRatio: ModelAspectRatio) => Promise<MediaItem>;
    generateWithLocalImageModel: (model: string, prompt: string, modelAspectRatio: ModelAspectRatio, refs: Array<{ base64: string; mimeType: string; }>, opts?: { asReference?: boolean; }) => Promise<MediaItem>;
    seedreamSize: '2K' | '4K';
    renderAddedImageModel: (model: string, prompt: string, refs: Array<{ base64: string; mimeType: string; }>, modelAspectRatio: ModelAspectRatio, loraOptions?: { loraUrl?: string; loraScale?: number; }) => Promise<MediaItem>;
    handleRunGeminiContinuityReview: (targetShots?: number[], options?: { silent?: boolean; nextShots?: ShotPrompt[]; mode?: 'rendered' | 'storyboard'; }) => Promise<ReviewRenderedContinuityResult | { reviewedCount: number; summary: string; shotReviews: any[]; model: string; }>;
    generateReferenceAngleForYaw: (reference: ReferenceItem, yaw: number, note?: string) => Promise<string>;
    pendingReverseRendersRef: React.MutableRefObject<Set<number>>;
    projectStyle: string;
    pushUiStatus: (message: string) => void;
    formatShotLabel: (shot: { shot: number; sceneNumber?: number; sceneShotNumber?: number; shotLabel?: string; }) => string;
    generateReferenceImage: (prompt: string, aspectRatio: AspectRatioOption, baseImageUrl?: string, modelOverride?: ReferenceImageModel, opts?: { keepBaseAsIdentity?: boolean; objectPicture?: boolean; }) => Promise<MediaItem>;
    buildVersionList: (versions: string[] | undefined, currentUrl?: string | null) => string[];
    upsertGeminiContinuityReviewNote: (notes: string[] | undefined, note: string) => string[];
    referenceModelLabel: string;
    upsertContinuityAutoRefineNote: (notes: string[] | undefined, note: string) => string[];
    handleError: (e: unknown) => void;
    setError: (value: string | null) => void;
    applyShotVersion: (shot: ShotPrompt, nextUrl: string, modelLabel?: string | null) => Pick<ShotPrompt, 'imageUrl' | 'imageVersions' | 'selectedVersionIndex' | 'generatedBy'>;
    setActivePhase: React.Dispatch<React.SetStateAction<ProductionPhase>>;
    cameraPresetId: string;
    lensPresetId: string;
    setIsLoading: React.Dispatch<React.SetStateAction<string | boolean>>;
    getCameraMovementPreset: (presetId?: string) => MovementPreset | (PresetOption & { prompt: string; group?: string; note?: string; caveat?: string; });
    buildShotMotionPromptContext: (shot: ShotPrompt) => string;
    videoModel: FilmingVideoModel;
    buildShotStylePrompt: (shot: ShotPrompt) => string;
    buildFilmingAspectRatioGuidance: (shot: ShotPrompt) => string;
    applyFilmingAspectRatioToPrompt: (prompt: string, shot: ShotPrompt) => string;
};

export function useShotImageGeneration({ shotPrompts, setShotPrompts, storyBible, useGeminiContextMemory, handleSuggestGeminiContextForShot, mergeShotContextReferences, references, resolveOutfitSelectionsForShot, resolveShotReferenceImages, shotLookWords, styleLock, referenceAspectRatio, referenceImageModel, styleFrameUrl, loadStyleFrame, referenceLoraUrl, referenceLoraScale, getOutfitLabelsForShot, useStoryboardContinuityAutoRefine, stylePromptForShot, worldLook, midjourneyStyleRefs, projectPath, imageSize, styleReferences, isMultiAngleModel, editMultiAngleImages, useFalMultiAngle, renderQwenImage21, renderMachgenImage, generateWithLocalImageModel, seedreamSize, renderAddedImageModel, handleRunGeminiContinuityReview, generateReferenceAngleForYaw, pendingReverseRendersRef, projectStyle, pushUiStatus, formatShotLabel, generateReferenceImage, buildVersionList, upsertGeminiContinuityReviewNote, referenceModelLabel, upsertContinuityAutoRefineNote, handleError, setError, applyShotVersion, setActivePhase, cameraPresetId, lensPresetId, setIsLoading, getCameraMovementPreset, buildShotMotionPromptContext, videoModel, buildShotStylePrompt, buildFilmingAspectRatioGuidance, applyFilmingAspectRatioToPrompt }: UseShotImageGenerationInputs) {
    const projectLook = [cameraPresetId, lensPresetId, referenceAspectRatio, storyBible.directorPersona, storyBible.selectedStyle];
    // A batch (the Storyboard batch bar, Generate all) passes `{ batch: true }` and shares one credits latch between its lanes; a single
    // click gets a latch of its own, so a refill of the credits is picked up on the next click (APP-930).
    // Everything the storyboard picture's words are built from, without loading a picture: the send and the inspector preview both
    // use it, so what you read is what is sent (audit F-0451).
    const prepareStoryboard = (shot: ShotPrompt, effectiveShot: ShotPrompt, previousShot: ShotPrompt | undefined, usePreviousShotContext: boolean | undefined) => {
        const shotNumber = shot.shot;
            const alignedShot = alignShotToConcept(effectiveShot, references);
            const outfitSelectionResult = resolveOutfitSelectionsForShot(shot, alignedShot);
            const outfitSelections = outfitSelectionResult.selections;
            const autoContextReferences = buildContextReferencesFromConcept(alignedShot, references);

            // What was added by hand, then what the app works out now. Entries the app saved on the shot earlier
            // (a wrong match from before a fix) are not carried over.
            const contextReferences = mergeShotContext(effectiveShot.contextReferences, autoContextReferences);

            // We do NOT update setShotPrompts here to avoid populating the manual list automatically
            const activeRefs: ReferenceItem[] = [];
            const findRefByName = (type: ReferenceItem['type'], name: string) =>
                refForName(references.filter((r) => r.type === type), name);
            const wardrobeLabels: string[] = [];

            // Match Characters
            alignedShot.characters.forEach(charName => {
                const ref = findRefByName('character', charName);
                if (ref && !activeRefs.some(r => r.id === ref.id)) activeRefs.push(ref);
                if (ref?.outfits?.length) {
                    const selectedOutfitId = outfitSelections?.[ref.id];
                    const selectedOutfit = selectedOutfitId ? ref.outfits.find(outfit => outfit.id === selectedOutfitId) : null;
                    if (selectedOutfit) {
                        const description = selectedOutfit.description ? ` - ${selectedOutfit.description}` : '';
                        wardrobeLabels.push(`${ref.name}: ${selectedOutfit.name}${description}`);
                    }
                }
            });

            // Match Environment
            if (alignedShot.environment) {
                const envRef = findRefByName('environment', alignedShot.environment);
                if (envRef && !activeRefs.some(r => r.id === envRef.id)) activeRefs.push(envRef);
            }

            // Match Products and Props
            if (alignedShot.products) {
                alignedShot.products.forEach(prodName => {
                    const prodRef = findRefByName('product', prodName) || findRefByName('prop', prodName);
                    if (prodRef && !activeRefs.some(r => r.id === prodRef.id)) activeRefs.push(prodRef);
                });
            }

            // Identity references go first so models that take only a few images keep the cast and the location.
            const orderedReferenceUrls = resolveShotReferenceImages(shot, alignedShot, outfitSelections).map((item) => item.url);
            const pushReferenceUrl = (url?: string | null) => {
                if (url && !orderedReferenceUrls.includes(url)) orderedReferenceUrls.push(url);
            };
            const contextPromptBits: string[] = [];

            // A reverse angle (camera turned ≥90° from the previous shot) must not copy the previous
            // frame's camera placement or background — that is what flipped reverse shots across the line.
            const isReverseOfPrevious = Boolean(previousShot && alignedShot.environment
                && previousShot.environment === alignedShot.environment
                && yawDistance(shot.cameraYaw ?? 0, previousShot.cameraYaw ?? 0) >= 90);
            if (isReverseOfPrevious) {
                contextPromptBits.push('Reverse angle: the camera faces the opposite way from the previous shot. Use the location image for this camera direction as the background, keep wardrobe, lighting and where everyone stands in the room, and follow this prompt for who is on the left and right of frame');
            } else if (usePreviousShotContext && previousShot?.imageUrl) {
                pushReferenceUrl(previousShot.imageUrl);
                contextPromptBits.push('Maintain continuity with the previous shot: match lighting, time of day, and camera placement.');
            }
            // Close shots need the scene's geography: who kneels where, where the crowd stands.
            const establishingForRender = establishingShotOf(shotPrompts, shotNumber, (entry) => Boolean(entry.imageUrl));
            if (establishingForRender?.imageUrl && establishingForRender.shot !== previousShot?.shot) {
                pushReferenceUrl(establishingForRender.imageUrl);
                contextPromptBits.push('One reference image is the establishing wide shot of this scene: keep where everyone stands, sits or kneels, their postures, the crowd and the light consistent with it, but frame this shot as described');
            }
            const shotEnvironmentRef = alignedShot.environment
                ? refForName(references.filter((r) => r.type === 'environment'), alignedShot.environment)
                : undefined;
            // Image models follow the text over the image: say what the turned view shows.
            const locationViewText = shotEnvironmentRef ? describeLocationView(shotEnvironmentRef.name, pickReferenceAngleForYaw(shotEnvironmentRef, shot.cameraYaw)) : '';
            if (locationViewText) contextPromptBits.push(locationViewText);

            const tagBuckets: Record<string, string[]> = {
                lighting: [],
                wardrobe: [],
                props: [],
                other: [],
            };
            if (wardrobeLabels.length > 0) {
                tagBuckets.wardrobe.push(...wardrobeLabels);
            }

            const formatContextLabel = (ref: { name: string; purpose: string }) => {
                const name = ref.name?.trim() || 'Reference';
                const purpose = ref.purpose?.trim();
                return purpose ? `${name} - ${purpose}` : name;
            };

            for (const ref of contextReferences) {
                const tag = ref.tag || 'other';
                if (!tagBuckets[tag]) tagBuckets.other = tagBuckets.other || [];
                tagBuckets[tag]?.push(formatContextLabel(ref));
                // The shot's own location always comes in as the view for its camera yaw, never its default view again.
                const isShotEnvironment = shotEnvironmentRef && (matchesRefName(shotEnvironmentRef.name, ref.name || '') || ref.imageUrl === shotEnvironmentRef.imageUrl);
                if (isShotEnvironment) {
                    pushReferenceUrl(pickReferenceImageForYaw(shotEnvironmentRef, shot.cameraYaw));
                } else if (ref.imageUrl) {
                    pushReferenceUrl(ref.imageUrl);
                } else if (ref.name) {
                    pushReferenceUrl(references.find(r => r.imageUrl && matchesRefName(r.name, ref.name))?.imageUrl);
                }
            }
            const tagOrder: Array<'lighting' | 'wardrobe' | 'props' | 'other'> = ['lighting', 'wardrobe', 'props', 'other'];
            const tagLabels: Record<'lighting' | 'wardrobe' | 'props' | 'other', string> = {
                lighting: 'Lighting references',
                wardrobe: 'Wardrobe references',
                props: 'Props references',
                other: 'Additional references',
            };
            for (const tag of tagOrder) {
                const items = tagBuckets[tag];
                if (items && items.length > 0) {
                    contextPromptBits.push(`${tagLabels[tag]}: ${items.join('; ')}.`);
                }
            }

            // What each character in frame must never do or look like, for the characters whose notes are switched on (APP-205).
            contextPromptBits.push(...characterRuleLinesForShot(alignedShot.characters || [], references));

            // What this shot's picture must not show, from the shot's own Leave out (APP-248).
            const shotLeaveOut = leaveOutLine(shot.leaveOut);
            if (shotLeaveOut) contextPromptBits.push(shotLeaveOut);

        if (shot.openPoseReferenceUrl) contextPromptBits.push('Match the pose from the provided OpenPose map for body position and limb angles.');

            // A painted or illustrated project has no camera body; the lens preset keeps only its framing words (see stripPhotoWording).
            const { cameraPreset, lensPreset, shotTypePrompt, lightingPrompt, cameraLensPrompt } = shotLookWords(shot, { omitCameraBody: Boolean(styleLock) });
            const effectiveAspectRatio = lensPreset?.aspectRatioOverride || referenceAspectRatio;
            const modelAspectRatio = resolveModelAspectRatio(effectiveAspectRatio);
            const aspectRatioHint = buildAspectRatioPromptHint(effectiveAspectRatio, lensPreset?.aspectRatioHint);
            const shotYaw = shot.cameraYaw ?? 0;
            const shotPitch = shot.cameraPitch ?? 0;
            const angleHint = (shotYaw !== 0 || shotPitch !== 0)
                ? formatCameraAngleHintFromAngles(shotYaw, shotPitch)
                : '';
            const resolvedLighting = resolveLightingPresetId(shot.lightingPresetId) || shot.lightingPresetId;
            const directorAngleHint = shot.cameraAngle ? `camera angle: ${shot.cameraAngle}` : '';
            const visualTriggerHint = shot.visualTriggers && shot.visualTriggers.length > 0
                ? `visual triggers: ${shot.visualTriggers.join(', ')}`
                : '';
            // Composition, weather and a typed focal length or f-stop (Release 2): the words the cinematic library adds for this shot.
            const knowledgePromptBits = shotKnowledgePrompt(shot);
            const buildStoryboardPrompt = (promptCore: string) => [
                stylePromptForShot(shot),
                promptCore,
                shotTypePrompt,
                lightingPrompt,
                ...knowledgePromptBits,
                directorAngleHint,
                cameraLensPrompt,
                aspectRatioHint,
                angleHint,
                visualTriggerHint,
                ...contextPromptBits,
            ].filter(Boolean).join('. ');
        return { activeRefs, alignedShot, outfitSelectionResult, outfitSelections, contextReferences, orderedReferenceUrls, contextPromptBits, shotEnvironmentRef, wardrobeLabels, cameraPreset, lensPreset, shotTypePrompt, lightingPrompt, cameraLensPrompt, effectiveAspectRatio, modelAspectRatio, aspectRatioHint, shotYaw, shotPitch, angleHint, resolvedLighting, directorAngleHint, visualTriggerHint, knowledgePromptBits, buildStoryboardPrompt };
    };

    /** The words Generate would send for this shot now. `later` lists what is only known while generating. */
    const previewStoryboardText = (shot: ShotPrompt): { prompt: string; later: string[] } => {
        const core = usableRefinement(shot, projectLook) || shot.prompt || shot.description || '';
        const previousShot = previousInScreenOrder(shotPrompts, shot.shot) || undefined;
        const prepared = prepareStoryboard(shot, shot, previousShot, shot.usePreviousShotContext);
        const raw = prepared.buildStoryboardPrompt(framePromptForShot(shot, core));
        const model = referenceImageModel;
        const sendsStyleFrame = Boolean(styleFrameUrl) && !STORYBOARD_TEXT_ONLY_MODELS.has(model) && !isHiggsfieldImageModel(model) && !isLocalImageModel(model) && !STORYBOARD_FIRST_IMAGE_IS_BASE.has(model);
        const prompt = withSeriesLocks(adaptPromptForModel(model, withoutSeriesLocks(raw), { kind: 'image', aspectRatio: prepared.effectiveAspectRatio, hasReferences: prepared.orderedReferenceUrls.length > 0 || Boolean(shot.sketchUrl || shot.openPoseReferenceUrl), styleLock, negatives: worldLook.never, styleAnchor: sendsStyleFrame }), shot, storyBible);
        const later = [
            useGeminiContextMemory ? 'a line about matching references, when any are found' : '',
            previousShot?.imageUrl && shot.usePreviousShotContext === undefined ? 'a continuity line, if the previous picture is used' : '',
            model === 'auto' ? 'changes for the model that Auto picks' : '',
        ].filter(Boolean);
        return { prompt: core ? prompt : '', later };
    };

    const generateShotImageOnce = async (shotNumber: number, runOptions: { batch?: boolean; unattended?: boolean } | undefined, run: ShotRun) => {
        // The shot this job was started for, whatever number it has by the time the result arrives.
        const isShot = sameShot(shotPrompts.find((entry) => entry.shot === shotNumber), shotNumber);
        const shot = shotPrompts.find(s => s.shot === shotNumber);
        if (!shot) return false;

        const creditsLatch = runOptions?.batch ? storyboardBatchCreditsLatch : createGeminiCreditsLatch();
        // One notice per batch: only the call that trips the latch shows it.
        const noteGeminiCreditsDepleted = (error: unknown): boolean => {
            if (!isGeminiCreditsDepletedError(error)) return false;
            if (creditsLatch.trip()) notify(GEMINI_CREDITS_DEPLETED_NOTICE, { tone: 'warning', key: 'storyboard-gemini-credits-depleted' });
            return true;
        };
        // Where the time of this frame goes, written to the log when the frame is done (APP-926).
        const timings = createStoryboardTimings();
        const frameStartedAt = Date.now();
        let timingNote = '';

        setShotPrompts(prev => prev.map(s => isShot(s) ? { ...s, isGenerating: true, isEditing: false } : s));

        try {
            // The shot before this one on screen (not the next-lower shot number).
            const previousShot = previousInScreenOrder(shotPrompts, shotNumber) || undefined;
            let usePreviousShotContext = shot.usePreviousShotContext;
            let previousShotReason = shot.previousShotContextReason;

            // The previous-shot check and Gemini Context Memory do not depend on each other, so they run side by side (APP-926).
            // Once the credits are known to be depleted neither is called (APP-930); the frame is then drawn without them.
            const wantsPreviousShotCheck = Boolean(previousShot?.imageUrl) && usePreviousShotContext === undefined;
            const wantsContextMemory = useGeminiContextMemory && isGeminiEmbedding2Configured();
            if (creditsLatch.tripped && (wantsPreviousShotCheck || wantsContextMemory)) timingNote = 'Gemini credits depleted, checks skipped';
            const previousShotCheck = wantsPreviousShotCheck && !creditsLatch.tripped && previousShot
                ? shouldUsePreviousShotContext({
                    script: storyBible.script,
                    previousShot: {
                        description: previousShot.description,
                        prompt: previousShot.prompt,
                        environment: previousShot.environment
                    },
                    currentShot: {
                        description: shot.description,
                        prompt: shot.prompt,
                        environment: shot.environment
                    }
                }).catch((error) => {
                    if (!noteGeminiCreditsDepleted(error)) console.warn('Continuity check failed, skipping previous shot context.', error);
                    return null;
                })
                : Promise.resolve(null);
            const contextMemoryCheck = wantsContextMemory && !creditsLatch.tripped
                ? handleSuggestGeminiContextForShot(shotNumber).catch((contextError) => {
                    if (!noteGeminiCreditsDepleted(contextError)) console.warn(`Gemini Context Memory failed for shot ${shotNumber}.`, contextError);
                    return null;
                })
                : Promise.resolve(null);
            const [decision, contextResult] = await timeStep(timings, 'check', () => Promise.all([previousShotCheck, contextMemoryCheck]));
            if (decision) {
                usePreviousShotContext = decision.usePreviousShot;
                previousShotReason = decision.reason;
                setShotPrompts(prev => prev.map(s => isShot(s) ? {
                    ...s,
                    usePreviousShotContext,
                    previousShotContextReason: previousShotReason
                } : s));
            }

            // A shot is drawn anchored on the picture of the shot before it, and that picture carries the film look it was made with. When this
            // shot's film look differs (its own setting, or the scene sentence), the previous picture would pull the old look into it, so it is
            // not used as a reference for this render, unless the person forced it on (APP-150).
            if (previousShot && shot.usePreviousShotContext !== true && usePreviousShotContext !== false) {
                const filmLookOf = (candidate: ShotPrompt) => buildShotFilmLookPrompt(storyBible.filmLook, candidate.filmLookOverride, candidate);
                if (filmLookOf(previousShot) !== filmLookOf(shot)) {
                    usePreviousShotContext = false;
                    previousShotReason = 'The film look of this shot differs from the shot before it, so the previous picture is not used as a reference (it carries the old look).';
                }
            }

            const geminiContextReferences: NonNullable<ShotPrompt['contextReferences']> = contextResult?.suggestions || [];

            const effectiveShot = {
                ...shot,
                usePreviousShotContext,
                previousShotContextReason: previousShotReason,
                contextReferences: mergeShotContextReferences(shot.contextReferences, geminiContextReferences),
            };

            const prepared = prepareStoryboard(shot, effectiveShot, previousShot, usePreviousShotContext);
            const { activeRefs, alignedShot, outfitSelections, contextReferences, orderedReferenceUrls, cameraPreset, lensPreset, shotTypePrompt, lightingPrompt, cameraLensPrompt, effectiveAspectRatio, modelAspectRatio, aspectRatioHint, shotYaw, shotPitch, angleHint, resolvedLighting, buildStoryboardPrompt } = prepared;
            if (prepared.outfitSelectionResult.changed) {
                setShotPrompts(prev => prev.map(s => isShot(s) ? {
                    ...s,
                    outfitSelections
                } : s));
            }
            const contextImages = (await timeStep(timings, 'refs', () => Promise.all(orderedReferenceUrls.map(async (url) => {
                try {
                    return await getBase64FromUrl(url);
                } catch {
                    return null;
                }
            })))).filter(Boolean) as { base64: string; mimeType: string }[];

            let poseData: { base64: string; mimeType: string } | undefined;
            if (shot.openPoseReferenceUrl) {
                poseData = await getBase64FromUrl(shot.openPoseReferenceUrl);
            }

            let sketchData: { base64: string; mimeType: string } | undefined;
            if (shot.sketchUrl) {
                const res = await fetch(shot.sketchUrl);
                const blob = await res.blob();
                const base64 = await fileToBase64(new File([blob], 'sketch.png', { type: 'image/png' }));
                sketchData = { base64, mimeType: 'image/png' };
            }

            // A title or chapter card is painted as an empty background; the app draws its words afterwards.
            const basePrompt = framePromptForShot(shot, usableRefinement(shot, projectLook) || shot.prompt || shot.description || '');
            const modelToUse = referenceImageModel === 'gemini-pro' ? 'gemini-3-pro-image' : 'gemini-3.1-flash-image';
            // The style frame takes the second slot: the first identity image stays first (several models
            // rework or weight it most), and models with only a few slots still receive the frame.
            const styleFrame = styleFrameUrl
                && !orderedReferenceUrls.includes(styleFrameUrl)
                && !isLocalImageModel(referenceImageModel)
                && !STORYBOARD_FIRST_IMAGE_IS_BASE.has(referenceImageModel)
                ? await loadStyleFrame()
                : null;
            const referenceImages = styleFrame ? [...contextImages.slice(0, 1), styleFrame, ...contextImages.slice(1)] : contextImages;
            const compositionData = poseData || sketchData;
            const supplementalReferences = poseData && sketchData
                ? [sketchData, ...referenceImages]
                : referenceImages;
            const qwenInputs = compositionData ? [compositionData, ...supplementalReferences] : supplementalReferences;
            const gptInputs = compositionData ? [compositionData, ...supplementalReferences] : supplementalReferences;
            const loraOptions = referenceLoraUrl.trim()
                ? { loraUrl: referenceLoraUrl.trim(), loraScale: Number.isFinite(referenceLoraScale) ? referenceLoraScale : 0.75 }
                : undefined;
            const currentWardrobeLabels = getOutfitLabelsForShot({ ...alignedShot, outfitSelections });
            const previousWardrobeLabels = previousShot ? getOutfitLabelsForShot(previousShot) : [];
            const shouldAutoRefineStoryboardContinuity = useStoryboardContinuityAutoRefine
                && useGeminiContextMemory
                && isGeminiEmbedding2Configured();

            const originalStoryboardPrompt = buildStoryboardPrompt(shot.prompt || shot.description || '');

            // The engine the current pass really runs, set as soon as it is chosen (on Auto the choice is made inside the pass), so a failed
            // pass can be recorded against it.
            let pickedImageModel: string | undefined;
            const renderStoryboardAttempt = async (rawPrompt: string, usage?: UsageTag) => {
                pickedImageModel = undefined;
                const activeReferenceModel = referenceImageModel === 'auto'
                    ? pickWithKeys(REFERENCE_MODEL_OPTIONS.filter((option) => option.id !== 'auto'), (available) => pickImageModel({ prompt: rawPrompt, hasReferences: gptInputs.length > 0 }, available, 'seedream-v5-pro-fal', (id, task) => isModelTaskSupported(id, task, 'auto-routing')), 'picture').model
                    : referenceImageModel;
                pickedImageModel = activeReferenceModel;
                if (referenceImageModel === 'auto') console.info(`Auto model: ${activeReferenceModel}`);
                const ownEndpoint = activeReferenceModel.startsWith(CUSTOM_ENDPOINT_PREFIX);
                const sendsStyleFrame = Boolean(styleFrame) && !STORYBOARD_TEXT_ONLY_MODELS.has(activeReferenceModel) && !isHiggsfieldImageModel(activeReferenceModel)
                    && (!ownEndpoint || gptInputs.slice(0, endpointReferenceLimit(activeReferenceModel)).includes(styleFrame!));
                const fullPrompt = await gatePrompt(withSeriesLocks(adaptPromptForModel(activeReferenceModel, withoutSeriesLocks(rawPrompt), { kind: 'image', aspectRatio: effectiveAspectRatio, hasReferences: supplementalReferences.length > 0, styleLock, negatives: worldLook.never, styleAnchor: sendsStyleFrame }), shot, storyBible), { modelId: activeReferenceModel, key: `image:${shotNumber}`, label: `Shot ${shotNumber}`, unattended: runOptions?.unattended });
                const seedreamInputs = compositionData ? [compositionData, ...supplementalReferences] : supplementalReferences;
                const seedreamPrompt = compositionData
                    ? `${fullPrompt}\n\nUse the first input image as a strict composition reference${poseData ? ' (OpenPose pose map)' : ''}. Use remaining images as style/character/environment references.`
                    : supplementalReferences.length
                        ? `${fullPrompt}\n\nUse the input images as style/character/environment references.`
                        : fullPrompt;
                const qwenCompositionHint = compositionData
                    ? `Use the first input image as a strict composition reference${poseData ? ' (OpenPose pose map)' : ''}. `
                    : '';
                const wanInputs = qwenInputs.slice(0, 4);
                const wanPrompt = wanInputs.length
                    ? `${fullPrompt}\n\n${qwenCompositionHint}Use the input images as references for composition, identity, wardrobe, and environment continuity.`
                    : fullPrompt;
                const qwenPrompt = qwenInputs.length
                    ? `${fullPrompt}\n\n${qwenCompositionHint}Use the input images as context references.`
                    : fullPrompt;
                const fireRedPrompt = qwenInputs.length
                    ? `${fullPrompt}\n\n${qwenCompositionHint}Use the input images as references and preserve character identity, wardrobe, environment, and scene continuity.`
                    : fullPrompt;
                const qwen2512Prompt = qwenInputs.length
                    ? `${fullPrompt}\n\n${qwenCompositionHint}Use the input image as a reference.`
                    : fullPrompt;
                const gptImage2Prompt = qwenInputs.length
                    ? `${fullPrompt}\n\n${qwenCompositionHint}Use the input images as references for composition, identity, wardrobe, environment, and scene continuity.`
                    : fullPrompt;

                let imageMedia: MediaItem;
                if (ownEndpoint) {
                    const sendsPictures = endpointReferenceLimit(activeReferenceModel) > 0 && gptInputs.length > 0;
                    imageMedia = await generateWithEndpoint(activeReferenceModel, 'image', endpointImageInput(activeReferenceModel, { prompt: sendsPictures ? gptImage2Prompt : fullPrompt, aspectRatio: modelAspectRatio, references: gptInputs }), { usage });
                } else if (activeReferenceModel === 'veo-studio-image') {
                    imageMedia = await generateVeoStudioImage({ prompt: [gptImage2Prompt, storyboardFrameInstruction(shot.description || '')].filter(Boolean).join('\n\n'), aspectRatio: modelAspectRatio, images: gptInputs });
                } else if (activeReferenceModel === 'midjourney') {
                    // Characters become the omni reference, environments/products image prompts, the moodboard a style ref.
                    const mjRefs: MidjourneyReference[] = [];
                    activeRefs.forEach((ref) => {
                        if (!ref.imageUrl) return;
                        mjRefs.push({ url: ref.imageUrl, name: `${ref.name}.png`, role: ref.type === 'character' ? 'character' : 'image' });
                    });
                    mjRefs.push(...midjourneyStyleRefs());
                    if (compositionData) mjRefs.unshift({ url: `data:${compositionData.mimeType};base64,${compositionData.base64}`, name: 'composition.png', role: 'image' });
                    const images = await generateImagesWithMidjourney(fullPrompt, { aspectRatio: effectiveAspectRatio, references: mjRefs, folderPath: projectPath, styleWeight: storyBible.styleWeight, defaultParams: storyBible.midjourneyParams, unattended: runOptions?.unattended });
                    if (!images.length) throw new Error('Midjourney returned no images.');
                    imageMedia = images[0];
                } else if (activeReferenceModel === 'qwen-2512') {
                    const baseImage = qwenInputs[0];
                    imageMedia = await generateImageWithQwenImage(qwen2512Prompt, modelAspectRatio, baseImage, { usage });
                } else if (activeReferenceModel === 'qwen-max-fal-t2i') {
                    imageMedia = await generateImageWithFalQwenImageMax(fullPrompt, { aspectRatio: modelAspectRatio, usage });
                } else if (activeReferenceModel === 'seedream-v5-lite-fal') {
                    imageMedia = await generateImageWithFalSeedreamV5Lite(fullPrompt, { aspectRatio: modelAspectRatio, usage });
                } else if (activeReferenceModel === 'seedream-v5-pro-fal') {
                    imageMedia = await generateImageWithFalSeedreamV5Pro(fullPrompt, { aspectRatio: modelAspectRatio, resolution: imageSize === '1K' ? '1K' : '2K', outputFormat: 'png', usage });
                } else if (activeReferenceModel === 'seedream-v5-pro-fal-edit') {
                    if (gptInputs.length === 0) {
                        imageMedia = await generateImageWithFalSeedreamV5Pro(fullPrompt, { aspectRatio: modelAspectRatio, resolution: imageSize === '1K' ? '1K' : '2K', outputFormat: 'png', usage });
                    } else {
                        const edited = await editImageWithFalSeedreamV5Pro(gptImage2Prompt, gptInputs.slice(0, 10), { usage, aspectRatio: modelAspectRatio, numOutputs: 1, outputFormat: 'png' });
                        if (!edited.length) {
                            throw new Error('FAL Seedream 5.0 Pro Edit returned no images.');
                        }
                        imageMedia = edited[0];
                    }
                } else if (isHiggsfieldImageModel(activeReferenceModel)) {
                    imageMedia = await generateImageWithHiggsfield(activeReferenceModel, fullPrompt, { aspectRatio: effectiveAspectRatio, usage });
                } else if (activeReferenceModel === 'krea-2-large-fal' || activeReferenceModel === 'krea-2-turbo-fal') {
                    const kreaAspect = modelAspectRatio === '3:4' ? '4:5' : modelAspectRatio;
                    imageMedia = await generateImageWithFalKrea2(fullPrompt, {
                        usage,
                        variant: activeReferenceModel === 'krea-2-large-fal' ? 'large' : 'turbo',
                        aspectRatio: kreaAspect,
                        styleReferences: activeReferenceModel === 'krea-2-large-fal' && gptInputs.length > 0 ? gptInputs.slice(0, 3) : undefined,
                    });
                } else if (activeReferenceModel === 'ideogram-v4-fal') {
                    imageMedia = await generateImageWithFalIdeogramV4(fullPrompt, { aspectRatio: modelAspectRatio, renderingSpeed: imageSize === '1K' ? 'TURBO' : 'QUALITY', usage });
                } else if (activeReferenceModel === 'krea-3-fal' || (activeReferenceModel === 'krea-3-fal-edit' && gptInputs.length === 0)) {
                    imageMedia = await generateImageWithFalKrea3(fullPrompt, { aspectRatio: modelAspectRatio, variant: imageSize === '1K' ? 'jam' : 'berry', usage });
                } else if (activeReferenceModel === 'krea-3-fal-edit') {
                    imageMedia = (await editImageWithFalKrea3(gptImage2Prompt, gptInputs.slice(0, 8), { usage, aspectRatio: modelAspectRatio, variant: imageSize === '1K' ? 'jam' : 'berry' }))[0];
                } else if (activeReferenceModel === 'flux-3-fal' || (activeReferenceModel === 'flux-3-fal-edit' && gptInputs.length === 0)) {
                    imageMedia = await generateImageWithFalFlux3(fullPrompt, { ...toFlux3Options(effectiveAspectRatio, imageSize), usage });
                } else if (activeReferenceModel === 'flux-3-fal-edit') {
                    imageMedia = (await editImageWithFalFlux3(gptImage2Prompt, gptInputs.slice(0, 10), { ...toFlux3Options(effectiveAspectRatio, imageSize), usage }))[0];
                } else if (isMultiAngleModel) {
                    if (qwenInputs.length === 0) {
                        throw new Error('Qwen Multi-Angle requires at least one reference or sketch image for storyboards.');
                    }
                    const falInputs = qwenInputs.slice(0, 4);
                    const images = await editMultiAngleImages(
                        qwenPrompt,
                        useFalMultiAngle ? falInputs : falInputs[0],
                        { numOutputs: 1 }
                    );
                    imageMedia = images[0];
                } else if (activeReferenceModel === 'qwen-2511') {
                    if (qwenInputs.length === 0) {
                        throw new Error('Qwen 2511 requires at least one reference or sketch image for storyboards.');
                    }
                    const [baseImage, ...extraImages] = qwenInputs;
                    imageMedia = await editImageWithQwen(qwenPrompt, baseImage, { usage,
                        aspectRatio: modelAspectRatio,
                        extraImages,
                    });
                } else if (activeReferenceModel === 'gpt-image-2-fal') {
                    imageMedia = await generateImageWithFalGptImage2(fullPrompt, {
                        usage,
                        aspectRatio: modelAspectRatio,
                        numOutputs: 1,
                        quality: 'high',
                        outputFormat: 'png',
                    });
                } else if (activeReferenceModel === 'gpt-image-2-fal-edit') {
                    if (gptInputs.length === 0) {
                        throw new Error('GPT Image 2 needs at least one reference, sketch, pose, or previous-shot image for storyboard generation.');
                    }
                    const edited = await editImageWithFalGptImage2(gptImage2Prompt, gptInputs.slice(0, 4), { usage,
                        aspectRatio: modelAspectRatio,
                        numOutputs: 1,
                        quality: 'high',
                        outputFormat: 'png',
                    });
                    if (!edited.length) {
                        throw new Error('FAL GPT Image 2 returned no storyboard images.');
                    }
                    imageMedia = edited[0];
                } else if (activeReferenceModel === 'gpt-image-1-5') {
                    imageMedia = await generateImageWithGptImage15(fullPrompt, modelAspectRatio, gptInputs, { usage });
                } else if (activeReferenceModel === 'grok-image') {
                    imageMedia = await generateImageWithGrok(fullPrompt, { usage });
                } else if (activeReferenceModel === 'grok-image-fal') {
                    imageMedia = await generateImageWithFalGrokImagine(fullPrompt, { aspectRatio: modelAspectRatio, usage });
                } else if (activeReferenceModel === 'wan-v27-image-pro-replicate') {
                    imageMedia = await generateImageWithWan27ImagePro(
                        fullPrompt,
                        modelAspectRatio,
                        imageSize,
                        qwenInputs.length > 0 ? qwenInputs.slice(0, 9) : undefined,
                        { usage }
                    );
                } else if (activeReferenceModel === 'wan-v27-pro-fal') {
                    if (wanInputs.length > 0) {
                        const edited = await editImageWithFalWanV27Pro(wanPrompt, wanInputs, { usage,
                            aspectRatio: modelAspectRatio,
                            numOutputs: 1,
                        });
                        if (!edited.length) {
                            throw new Error('FAL WAN 2.7 Pro Edit returned no images.');
                        }
                        imageMedia = edited[0];
                    } else {
                        imageMedia = await generateImageWithFalWanV27Pro(fullPrompt, { aspectRatio: modelAspectRatio, usage });
                    }
                } else if (activeReferenceModel === 'nano-banana-2-fal' || activeReferenceModel === 'nano-banana-21-fal') {
                    const version = activeReferenceModel === 'nano-banana-21-fal' ? '2.1' : '2';
                    const falInputs = compositionData ? [compositionData, ...supplementalReferences] : supplementalReferences;
                    if (falInputs.length > 0) {
                        const edited = await editImageWithFalNanoBanana2(fullPrompt, falInputs, { usage,
                            aspectRatio: modelAspectRatio,
                            resolution: imageSize,
                            numOutputs: 1,
                            version,
                        });
                        if (!edited.length) {
                            throw new Error(`FAL Nano Banana ${version} Edit returned no images.`);
                        }
                        imageMedia = edited[0];
                    } else {
                        imageMedia = await generateImageWithFalNanoBanana2(fullPrompt, {
                            usage,
                            aspectRatio: modelAspectRatio,
                            resolution: imageSize,
                            version,
                        });
                    }
                } else if (activeReferenceModel === 'qwen-21-fal') {
                    // Sketch/pose first, then the shot's concept refs.
                    imageMedia = await renderQwenImage21(gptImage2Prompt, gptInputs, modelAspectRatio);
                } else if (activeReferenceModel === 'machgen-flux2-dev' || activeReferenceModel === 'machgen-hidream-o1') {
                    imageMedia = await renderMachgenImage(activeReferenceModel, activeReferenceModel === 'machgen-flux2-dev' ? gptImage2Prompt : fullPrompt, gptInputs, modelAspectRatio);
                } else if (isLocalImageModel(activeReferenceModel)) {
                    // Draw Things' HTTP API takes one start image: the sketch/pose, or — when an edit model
                    // (Kontext, Klein, Qwen Edit) is loaded and the shot has no sketch — its first concept ref.
                    // ComfyUI edit models get the sketch plus every concept ref.
                    let localInputs = compositionData ? [compositionData, ...supplementalReferences] : supplementalReferences;
                    let asReference = false;
                    if (activeReferenceModel === 'draw-things') {
                        const loaded = compositionData ? undefined : (await probeDrawThings()).model;
                        asReference = !compositionData && supplementalReferences.length > 0 && isDrawThingsEditModel(loaded);
                        localInputs = compositionData ? [compositionData] : asReference ? supplementalReferences.slice(0, 1) : [];
                    }
                    imageMedia = await generateWithLocalImageModel(activeReferenceModel, asReference ? gptImage2Prompt : fullPrompt, modelAspectRatio, localInputs, { asReference });
                } else if (activeReferenceModel === 'firered') {
                    if (qwenInputs.length === 0) {
                        throw new Error('FireRed Edit requires at least one reference, sketch, pose, or previous-shot image for storyboards.');
                    }
                    imageMedia = await editImageWithFireRed(fireRedPrompt, qwenInputs, { usage, aspectRatio: modelAspectRatio });
                } else if (activeReferenceModel === 'z-image') {
                    imageMedia = await generateImageWithZImage(fullPrompt, modelAspectRatio, { ...loraOptions, usage });
                } else if (activeReferenceModel === 'flux-2-klein') {
                    const baseImage = supplementalReferences[0];
                    imageMedia = await generateImageWithFluxKlein(fullPrompt, modelAspectRatio, baseImage, { ...loraOptions, usage });
                } else if (activeReferenceModel === 'flux-2-turbo') {
                    const baseImage = supplementalReferences[0];
                    imageMedia = await generateImageWithFlux2Turbo(fullPrompt, modelAspectRatio, baseImage, { ...loraOptions, usage });
                } else if (activeReferenceModel === 'seedream') {
                    if (seedreamInputs.length > 0) {
                        imageMedia = await generateImageWithSeedreamReferences(
                            seedreamPrompt,
                            seedreamInputs,
                            modelAspectRatio,
                            seedreamSize,
                            { usage }
                        );
                    } else {
                        imageMedia = await generateImageWithSeedream(
                            fullPrompt,
                            modelAspectRatio,
                            seedreamSize,
                            { usage }
                        );
                    }
                } else if (ADDED_IMAGE_MODELS.has(activeReferenceModel)) {
                    imageMedia = await renderAddedImageModel(activeReferenceModel, ADDED_IMAGE_MODELS_WITH_REFERENCES.has(activeReferenceModel) ? gptImage2Prompt : fullPrompt, gptInputs, modelAspectRatio, loraOptions);
                } else {
                    imageMedia = await generateImageWithReferences(
                        fullPrompt,
                        supplementalReferences,
                        compositionData,
                        activeReferenceModel === 'nano-21' ? GEMINI_NANO_BANANA_21_IMAGE_MODEL : modelToUse,
                        { aspectRatio: modelAspectRatio, imageSize: imageSize, usage }
                    );
                }

                return {
                    promptText: fullPrompt,
                    image: await applyCinemascopeCrop(imageMedia, effectiveAspectRatio),
                };
            };

            const reviewStoryboardAttempt = async (candidateUrl: string, candidatePrompt: string) => {
                // After a "credits depleted" answer the review would only fail again, and so would the refine passes that hang on it (APP-930).
                if (!shouldAutoRefineStoryboardContinuity || creditsLatch.tripped) return null;
                try {
                    const nextShots = shotPrompts.map((entry) => (
                        isShot(entry)
                            ? {
                                ...entry,
                                ...alignedShot,
                                outfitSelections,
                                contextReferences,
                                usePreviousShotContext,
                                previousShotContextReason: previousShotReason,
                                prompt: candidatePrompt,
                                continuityRefinedPrompt: candidatePrompt !== (shot.prompt || shot.description || '') ? candidatePrompt : undefined,
                                continuityRefinedFor: lookKey({ ...shot, prompt: candidatePrompt }, projectLook),
                                imageUrl: candidateUrl,
                            }
                            : entry
                    ));
                    // A review is a paid call of its own: it is another job of this shot (nothing is recorded as a failed review; a review that fails is not retried).
                    const result = await withUsageTag(
                        { sceneNumber: shot.sceneNumber, shot: shot.shot, jobId: `${usageJobId}:review`, attempt: reviewCount += 1 },
                        () => handleRunGeminiContinuityReview([shotNumber], {
                            silent: true,
                            nextShots,
                            mode: 'storyboard',
                        }),
                    );
                    return result.shotReviews?.[0]?.review || null;
                } catch (reviewError) {
                    if (!noteGeminiCreditsDepleted(reviewError)) console.warn(`Storyboard continuity review failed for shot ${shotNumber}.`, reviewError);
                    return null;
                }
            };

            const attemptResults: Array<{
                promptText: string;
                image: MediaItem;
                review: ShotContinuityReview | null;
                refinementSummary?: string;
            }> = [];

            let promptText = usableRefinement(shot, projectLook) || buildStoryboardPrompt(basePrompt);
            let bestAttemptIndex = -1;
            // One id for this rendering run of the shot; each pass of the refine loop is an attempt of it (plan 98).
            const usageJobId = `shot-image:${shotNumber}:${Date.now().toString(36)}`;
            let reviewCount = 0;
            const totalAttempts = shouldAutoRefineStoryboardContinuity ? STORYBOARD_CONTINUITY_AUTO_REFINE_MAX_ATTEMPTS : 1;

            for (let attempt = 1; attempt <= totalAttempts; attempt += 1) {
                // Stop pressed during the review or the refinement of the last pass: no new paid picture (plan 99).
                run.throwIfStopped();
                // A refine pass is another paid render: it is held to the same spending limits as the first one (the batch counted that one).
                // A single render (not one a batch already counted) is checked and counted here (audit F-0087).
                if (attempt === 1 && !runOptions?.batch) await takeSpend(referenceImageModel, { unattended: runOptions?.unattended });
                if (attempt > 1) {
                    const gate = checkSpend({ provider: referenceImageModel });
                    if (!gate.ok) {
                        setShotPrompts(prev => prev.map(s => isShot(s) ? { ...s, analysisNotes: [...(s.analysisNotes || []).filter((note) => !note.startsWith('Refinement stopped')), `Refinement stopped after ${attempt - 1} render${attempt === 2 ? '' : 's'}: ${gate.reason || 'the spending limit was reached.'} The best render so far is kept.`] } : s));
                        break;
                    }
                    recordSpend({ provider: referenceImageModel });
                }
                // The tag is handed to the pass: engines that take it (Nano Banana and the reference-guided Gemini path) record their entry
                // with this shot's scene, shot and job id themselves, which holds with several shots running at once. For the others the entries
                // are claimed for the shot afterwards, only while it is the one open call. A failed pass is recorded as an attempt with no known
                // charge against the engine that ran (on Auto, the one it picked; "unknown" when that could not be told; none for a local engine).
                const isAutoImageModel = referenceImageModel === 'auto';
                const rendered = await timeStep(timings, attempt > 1 ? 'rerender' : 'render', () => withUsageTag(
                    { sceneNumber: shot.sceneNumber, shot: shot.shot, jobId: usageJobId, attempt, signal: run.signal },
                    (usage) => renderStoryboardAttempt(promptText, usage),
                    () => {
                        const engine = isAutoImageModel ? pickedImageModel : referenceImageModel;
                        const provider = usageProviderForEngine(engine, engine ? findModelCapability(engine)?.provider : undefined, isAutoImageModel);
                        return { provider, model: provider === 'unknown' ? undefined : engine, kind: 'image', unitLabel: 'image', note: provider === 'unknown' ? 'Failed attempt on the Auto engine: which engine ran is not known, so the cost is not known' : undefined };
                    },
                ));
                // Stop was pressed while the picture was being made: it is dropped, not saved or reviewed.
                run.throwIfStopped();
                const review = await timeStep(timings, 'review', () => reviewStoryboardAttempt(rendered.image.url, rendered.promptText));
                attemptResults.push({ ...rendered, review });

                const currentIndex = attemptResults.length - 1;
                const currentScore = review?.score ?? -1;
                const bestScore = bestAttemptIndex >= 0 ? (attemptResults[bestAttemptIndex].review?.score ?? -1) : -1;
                if (bestAttemptIndex === -1 || currentScore >= bestScore) {
                    bestAttemptIndex = currentIndex;
                }

                if (!shouldAutoRefineStoryboardContinuity || !review || review.status === 'aligned' || attempt >= totalAttempts) {
                    break;
                }

                // The review wants the reverse side of the location (180° rule): make sure that view
                // exists, point the shot at it and re-render once this render has finished.
                if (review.reverseAngle && alignedShot.environment && shot.cameraYaw !== review.reverseAngle.yaw) {
                    const environmentRef = refForName(references.filter((ref) => ref.type === 'environment'), alignedShot.environment);
                    if (environmentRef?.imageUrl) {
                        const yaw = review.reverseAngle.yaw;
                        try {
                            const hasView = (environmentRef.multiAngleMeta || []).some((angle) => angle.url && typeof angle.yaw === 'number' && yawDistance(angle.yaw, yaw) <= 45);
                            run.throwIfStopped();
                            if (!hasView) await generateReferenceAngleForYaw(environmentRef, yaw, review.reverseAngle.reason);
                            setShotPrompts((prev) => prev.map((entry) => (isShot(entry) ? { ...entry, cameraYaw: yaw } : entry)));
                            pendingReverseRendersRef.current.add(shotNumber);
                            attemptResults[currentIndex].refinementSummary = `Reverse angle (${yaw}°) of ${environmentRef.name}${hasView ? '' : ' generated'}; re-rendering.`;
                            break;
                        } catch (angleError) {
                            console.warn(`Reverse angle for shot ${shotNumber} failed.`, angleError);
                        }
                    }
                }

                try {
                    const refinement = await timeStep(timings, 'refine', () => refineStoryboardPromptForContinuity({
                        script: storyBible.script,
                        projectTitle: storyBible.title,
                        projectStyle: storyBible.selectedStyle,
                        currentPrompt: rendered.promptText,
                        shot: {
                            shot: alignedShot.shot,
                            description: alignedShot.description,
                            prompt: shot.prompt,
                            environment: alignedShot.environment,
                            characters: alignedShot.characters,
                            products: alignedShot.products,
                            wardrobe: currentWardrobeLabels,
                            contextReferences: contextReferences.map((ref) => ({
                                name: ref.name,
                                purpose: ref.purpose,
                                tag: ref.tag,
                            })),
                            usePreviousShotContext,
                        },
                        previousShot: previousShot
                            ? {
                                shot: previousShot.shot,
                                description: previousShot.description,
                                prompt: previousShot.prompt,
                                environment: previousShot.environment,
                                characters: previousShot.characters,
                                wardrobe: previousWardrobeLabels,
                            }
                            : null,
                        review,
                    }));

                    attemptResults[currentIndex].refinementSummary = refinement.summary;
                    const nextPrompt = refinement.refinedPrompt?.trim();
                    if (!refinement.shouldRetry || !nextPrompt || nextPrompt === rendered.promptText.trim()) {
                        break;
                    }
                    promptText = nextPrompt;
                } catch (refinementError) {
                    if (!noteGeminiCreditsDepleted(refinementError)) console.warn(`Continuity auto-refine failed for shot ${shotNumber}.`, refinementError);
                    break;
                }
            }

            run.throwIfStopped();
            const bestAttempt = attemptResults[Math.max(0, bestAttemptIndex)];
            const attemptedUrls = attemptResults.map((entry) => entry.image.url);
            // A card plate often comes back with a title the model made up: a second pass takes the writing out.
            let plateImage = bestAttempt.image;
            if (usesAppTextCard(shot)) {
                try {
                    pushUiStatus(`Shot ${formatShotLabel(shot)}: taking any writing out of the card background…`);
                    plateImage = await timeStep(timings, 'plate', () => generateReferenceImage(CARD_PLATE_CLEAN_PROMPT, effectiveAspectRatio, bestAttempt.image.url, referenceImageModel));
                    attemptedUrls.push(plateImage.url);
                } catch (cleanError) {
                    console.warn(`Taking the writing out of the card plate of shot ${shotNumber} failed; the first picture is kept.`, cleanError);
                    plateImage = bestAttempt.image;
                }
            }
            const refinementSummary = bestAttempt.review
                ? `Continuity Auto-Refine: ${bestAttempt.review.status} ${bestAttempt.review.score}% after ${attemptResults.length} pass${attemptResults.length === 1 ? '' : 'es'}. ${bestAttempt.refinementSummary || bestAttempt.review.summary}`
                : attemptResults.length > 1
                    ? `Continuity Auto-Refine: completed ${attemptResults.length} passes without a review score.`
                    : '';

            setShotPrompts(prev => prev.map(s => {
                if (s.shot !== shotNumber) return s;
                const nextVersions = buildVersionList(s.imageVersions, s.imageUrl);
                attemptedUrls.forEach((url) => {
                    if (!nextVersions.includes(url)) {
                        nextVersions.push(url);
                    }
                });
                // Only a prompt the refine step really changed is worth keeping (audit F-0058).
                const nextPrompt = bestAttempt.promptText !== attemptResults[0]?.promptText
                    ? bestAttempt.promptText
                    : undefined;
                const nextNotes = bestAttempt.review
                    ? upsertGeminiContinuityReviewNote(
                        s.analysisNotes,
                        `Gemini Continuity Review (${bestAttempt.review.model || 'gemini'}): ${bestAttempt.review.summary}`,
                    )
                    : (s.analysisNotes || []).filter((entry) => !entry.startsWith('Gemini Continuity Review'));
                return {
                    ...s,
                    imageUrl: plateImage.url,
                    imageVersions: nextVersions,
                    selectedVersionIndex: nextVersions.indexOf(plateImage.url),
                    generatedBy: referenceModelLabel,
                    isGenerating: false,
                    contextReferences,
                    cardPlate: usesAppTextCard(shot),
                    continuityRefinedPrompt: nextPrompt,
                    continuityRefinedFor: nextPrompt ? lookKey(s, projectLook) : undefined,
                    continuityRefinementSummary: refinementSummary || undefined,
                    continuityRefinementPasses: attemptResults.length,
                    continuityReview: bestAttempt.review || undefined,
                    analysisNotes: refinementSummary
                        ? upsertContinuityAutoRefineNote(nextNotes, refinementSummary)
                        : nextNotes,
                };
            }));

            if (attemptResults.length > 1) {
                if (bestAttempt.review) {
                    pushUiStatus(`Shot ${formatShotLabel(shot)} auto-refined to ${bestAttempt.review.score}% continuity after ${attemptResults.length} passes.`);
                } else {
                    pushUiStatus(`Shot ${formatShotLabel(shot)} ran ${attemptResults.length} continuity refinement passes.`);
                }
            }
            return true;
        } catch (e) {
            // A stop is not an error: the wrapper below has already cleared the shot and says it was stopped.
            if (run.isStopped()) return false;
            if (isShotStoppedError(e)) { setShotPrompts(prev => prev.map(s => isShot(s) ? { ...s, isGenerating: false } : s)); return false; }
            console.error(e);
            setShotPrompts(prev => prev.map(s => isShot(s) ? { ...s, isGenerating: false } : s));
            const msg = e instanceof Error ? e.message : String(e);
            recordError({ source: wasChangedByWordRules(`image:${shotNumber}`) ? 'Storyboard picture (words changed)' : 'Storyboard picture', reason: msg, project: storyBible.title, shot: String(shotNumber), model: referenceImageModel });
            if (msg.includes('403') || msg.includes('PERMISSION_DENIED')) {
                handleError(e);
            } else if (msg.includes('Qwen 2511') || msg.includes('Qwen Multi-Angle') || msg.includes('Qwen Image Max') || msg.includes('FireRed')) {
                setError(msg);
            } else {
                setError(shotFailureMessage(msg));
            }
            return false;
        } finally {
            console.warn(formatStoryboardTiming(formatShotLabel(shot), timings, Date.now() - frameStartedAt, timingNote || undefined));
        }
    };

    // Every start of a shot's picture goes through here, so Stop on the shot (card or batch) can end it (plan 99).
    const handleGenerateShotImage = async (shotNumber: number, runOptions?: { batch?: boolean; unattended?: boolean }): Promise<boolean> => {
        // The shot this job was started for, whatever number it has by the time the result arrives.
        const isShot = sameShot(shotPrompts.find((entry) => entry.shot === shotNumber), shotNumber);
        if (!runOptions?.batch) forgetApproval(`image:${shotNumber}`);
        const run = beginShotRun(shotRunKey('image', shotNumber));
        try {
            const outcome = await Promise.race([generateShotImageOnce(shotNumber, runOptions, run), run.whenStopped.then(() => 'stopped' as const)]);
            if (outcome === 'stopped') {
                setShotPrompts(prev => prev.map(s => isShot(s) ? { ...s, isGenerating: false } : s));
                pushUiStatus(`Shot ${shotNumber} stopped. Pictures already made are kept.`);
                return false;
            }
            return outcome;
        } finally {
            run.end();
        }
    };

    const handleRegenerateShotAngle = async (shotNumber: number) => {
        // The shot this job was started for, whatever number it has by the time the result arrives.
        const isShot = sameShot(shotPrompts.find((entry) => entry.shot === shotNumber), shotNumber);
        const shot = shotPrompts.find(s => s.shot === shotNumber);
        if (!shot?.imageUrl) {
            setError('Generate or upload a storyboard frame before adjusting the angle.');
            return;
        }
        setShotPrompts(prev => prev.map(s => isShot(s) ? { ...s, isAngleGenerating: true } : s));
        try {
            await takeHandSpend(referenceImageModel);
            const baseImage = await getBase64FromUrl(shot.imageUrl);
            const { cameraPreset, lensPreset, cameraLensPrompt } = shotLookWords(shot);
            const effectiveAspectRatio = lensPreset?.aspectRatioOverride || referenceAspectRatio;
            const aspectRatioHint = buildAspectRatioPromptHint(effectiveAspectRatio, lensPreset?.aspectRatioHint);
            const yaw = shot.cameraYaw ?? 0;
            const pitch = shot.cameraPitch ?? 0;
            const angleHint = formatCameraAngleHintFromAngles(yaw, pitch);
            const keepEverything = shot.angleKeepEverything ?? true;
            const preservationHint = keepEverything
                ? 'Use the input image as the base. Preserve subject identity, wardrobe, lighting, background, and props. Only change the camera angle and framing.'
                : 'Use the input image as the base. Match the new camera angle while keeping the main subject recognizable. You may adapt background and framing as needed.';
            const anglePrompt = [
                stylePromptForShot(shot),
                shot.prompt,
                cameraLensPrompt,
                aspectRatioHint,
                angleHint,
                preservationHint
            ].filter(Boolean).join('. ');

            const images = await withUsageTag(
                { sceneNumber: shot.sceneNumber, shot: shot.shot, jobId: `shot-angle:${shotNumber}:${Date.now().toString(36)}`, attempt: 1 },
                () => editImageWithFalQwenMultiAngle(anglePrompt, baseImage, { numOutputs: 1 }),
                { provider: 'fal', kind: 'edit', unitLabel: 'request' },
            );
            const updated = await applyCinemascopeCrop(images[0], effectiveAspectRatio);
            setShotPrompts(prev => prev.map(s => isShot(s) ? {
                ...s,
                ...applyShotVersion(s, updated.url, referenceModelLabel),
                isAngleGenerating: false
            } : s));
        } catch (e) {
            setShotPrompts(prev => prev.map(s => isShot(s) ? { ...s, isAngleGenerating: false } : s));
            handleError(e);
        }
    };

    const handleGenerateAllShotImages = async (shots?: ShotPrompt[]) => {
        const sourceShots = shots ?? shotPrompts;
        if (sourceShots.length === 0) {
            const message = 'No shots match the selected director persona.';
            setError(message);
            return { generatedCount: 0, error: message };
        }
        const shotsToGenerate = sourceShots.filter(s => !s.imageUrl && !s.isGenerating);
        if (shotsToGenerate.length === 0) {
            const message = "No pending shots to generate.";
            setError(message);
            return { generatedCount: 0, error: message };
        }

        // Cards show their own spinners; no hub-wide overlay, so the rest of the app stays usable.
        // Midjourney renders several jobs at once (Settings → Midjourney → parallel jobs); API models get the shared "generations at the same time" lanes.
        const parallel = referenceImageModel === 'midjourney' ? getMidjourneyConcurrency() : getGenerationLanesFor('image');
        storyboardBatchCreditsLatch.reset();
        let generatedCount = 0;
        let failedCount = 0;
        const pending = [...shotsToGenerate];
        const batchKey = `project:${projectPath || storyBible.title || 'unsaved'}:storyboard-images`;
        let cancelled = false;
        /** Names this run to the shared pool of places, so a stop can drop the places it is still waiting for. */
        const slotOwner = {};
        const pictureSlots = generationSlotsFor('image');
        const batchTask = startTask({
            key: batchKey,
            label: `Storyboard · ${shotsToGenerate.length} frames`,
            kind: 'image',
            provider: referenceImageModel,
            projectId: projectPath || storyBible.title || 'unsaved',
            workspaceId: 'project.storyboard',
            originLabel: 'Project · Storyboard',
            progress: 0,
            message: `0 of ${shotsToGenerate.length} frames ready`,
            cancel: () => { cancelled = true; pictureSlots.cancel(slotOwner); },
            cancelLabel: 'Stop batch',
            cancelMessage: 'Storyboard batch stopped. Provider jobs already submitted may still finish.',
            retry: () => handleGenerateAllShotImages(shotsToGenerate),
            open: () => setActivePhase('storyboard'),
        });
        const reportBatch = () => batchTask.update({
            progress: (generatedCount + failedCount) / shotsToGenerate.length,
            message: `${generatedCount} ready · ${failedCount} failed · ${Math.max(0, shotsToGenerate.length - generatedCount - failedCount)} remaining`,
        });
        const worker = async () => {
            while (!cancelled && pending.length > 0) {
                // The places are shared with the other batches (Concept, Filming): together they stay within the "At the same time" number. Midjourney has its own.
                const release = referenceImageModel === 'midjourney' ? () => {} : await pictureSlots.acquire(slotOwner);
                if (!release) return;
                const shot = cancelled ? undefined : pending.shift();
                if (!shot) { release(); return; }
                try {
                    const generated = await handleGenerateShotImage(shot.shot, { batch: true });
                    if (generated) generatedCount += 1;
                    else failedCount += 1;
                } catch (e) {
                    failedCount += 1;
                    console.error(`Failed to generate shot ${shot.shot}`, e);
                } finally {
                    release();
                    reportBatch();
                }
            }
        };
        await Promise.all(Array.from({ length: Math.min(parallel, pending.length) }, () => worker()));
        if (cancelled) batchTask.cancel();
        else if (failedCount > 0) batchTask.fail(`${failedCount} storyboard frame${failedCount === 1 ? '' : 's'} failed; ${generatedCount} completed.`);
        else batchTask.complete(`${generatedCount} storyboard frame${generatedCount === 1 ? '' : 's'} ready`);
        return { generatedCount, failedCount, cancelled };
    };

    const applyCameraLensToAllShots = () => {
        setShotPrompts(prev => prev.map(shot => ({
            ...shot,
            cameraPresetId,
            lensPresetId
        })));
    };

    const handleReviewShotCinematography = async (shotNumber: number) => {
        const shot = shotPrompts.find(s => s.shot === shotNumber);
        if (!shot || !shot.imageUrl) return;

        setIsLoading(`Analyzing Shot ${shotNumber} cinematography...`);
        try {
            const res = await fetch(shot.imageUrl);
            const blob = await res.blob();
            const base64 = await fileToBase64(new File([blob], 'shot.png', { type: blob.type }));

            const critique = await reviewCinematography({ base64, mimeType: blob.type }, storyBible.script, shot.description, {
                shotPrompt: shot.prompt,
                shotTypeId: shot.shotTypePresetId,
                shotTypeLabel: SHOT_TYPE_PRESETS.find((preset) => preset.id === (resolveShotTypePresetId(shot.shotTypePresetId) || shot.shotTypePresetId))?.label,
            });
            setShotPrompts(prev => prev.map(s => s.shot === shotNumber ? { ...s, cinematographyCritique: critique } : s));
        } catch (e) {
            handleError(e);
        } finally {
            setIsLoading(false);
        }
    };

    // --- Filming Phase Logic ---

    const handleGenerateMotionPrompt = async (shotNumber: number) => {
        // The shot this job was started for, whatever number it has by the time the result arrives.
        const isShot = sameShot(shotPrompts.find((entry) => entry.shot === shotNumber), shotNumber);
        const shot = shotPrompts.find(s => s.shot === shotNumber);
        if (!shot) return false;
        setShotPrompts(prev => prev.map(s => isShot(s) ? { ...s, motionPromptIsGenerating: true } : s));
        try {
            const movementPreset = getCameraMovementPreset(shot.cameraMovementPreset);
            // The writer is told the movement already chosen, so its text agrees with the preset line added below (APP-184).
            const motionPrompt = await generateMotionPromptForShot(
                storyBible.script,
                shot.shot,
                [buildShotMotionPromptContext(shot), movementHintForWriter(movementPreset, getCameraMovementPreset(shot.cameraMovementPreset2)), promptStyleGuide(videoModel, 'video', styleLock)].filter(Boolean).join('\n\n'),
                buildShotStylePrompt(shot),
                buildFilmingAspectRatioGuidance(shot)
            );
            let finalPrompt = applyCameraMovementsToPrompt(motionPrompt.trim(), movementPreset?.prompt || '', getCameraMovementPreset(shot.cameraMovementPreset2)?.prompt || '');
            finalPrompt = applyCameraFeelToPrompt(finalPrompt, shot);
            finalPrompt = applyFilmingAspectRatioToPrompt(finalPrompt, shot);
            setShotPrompts(prev => prev.map(s => isShot(s) ? {
                ...s,
                motionPrompt: finalPrompt,
                motionPromptIsGenerating: false,
                filmingContinuityRefinedPrompt: undefined,
                filmingContinuityRefinementSummary: undefined,
                filmingContinuityRefinementPasses: undefined,
                continuityReview: undefined,
            } : s));
        } catch (e) {
            setShotPrompts(prev => prev.map(s => isShot(s) ? { ...s, motionPromptIsGenerating: false } : s));
            handleError(e);
        }
    };

    return { previewStoryboardText, handleGenerateShotImage, handleRegenerateShotAngle, handleGenerateAllShotImages, applyCameraLensToAllShots, handleGenerateMotionPrompt };
}
