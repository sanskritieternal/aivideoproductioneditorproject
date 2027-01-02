// Extracted from ProjectHubWorkspace.tsx (audit A-007, L-19): the state and handlers of the Concept step (references, age variants, environments and worlds, outfits, character sheets, angles, image models). Moved as written, no behaviour change.
import { forgetApproval } from '../../services/wordRulesGate';
import { keepReplacedCopy } from '../../services/keepWork';
import { chooseAction } from '../../services/appDialogs';
import React, { useRef, useState, useCallback, useEffect } from 'react';
import { type CreatureStep } from '../../components/CharacterSheetTabs';
import { notify } from '../../services/appDialogs';
import { generateWithEndpoint } from '../../services/endpointGenerate';
import { endpointImageInput, endpointReferenceLimit } from '../../services/endpointPages';
import { buildSwatchPrompt, buildTurnaroundPrompt, buildExpressionPrompt, buildPosePrompt, buildScaleReferencePrompt } from '../../services/characterSheetPrompts';
import { generateImageWithDrawThings } from '../../services/drawThingsService';
import { generate3dWithFalHunyuan3dV3, generate3dWithFalRodinV25, generate3dWithFalTrellis2, editImageWithFalNanoBanana2, editImageWithFalQwenMultiAngle, editImageWithFalSeedreamV5Pro, editImageWithFalGptImage2, editImageWithFalFlux3, toFlux3Options, editImageWithFalKrea3, editImageWithFalWanV27Pro, generateImageWithFalQwenImage21, editImageWithFalQwenImage21, generateImageWithFalFlux3Klein, editImageWithFalFlux3Klein, generateImageWithFalGptImage25, editImageWithFalGptImage25, generateImageWithFalSeedreamV5Pro, generateImageWithFalSeedreamV5Lite } from '../../services/falAiService';
import { generateReferenceDetails, generateEnvironmentCoveragePlan, generateImageWithReferences, GEMINI_NANO_BANANA_21_IMAGE_MODEL, generateCharacterProfile, generateCharacterOutfitPlan } from '../../services/geminiService';
import { hasHiggsfieldApiKey } from '../../services/higgsfieldService';
import { sizeForAspect, runLocalModel, getLocalModel } from '../../services/localModelService';
import { generateImageWithMachgen } from '../../services/machgenService';
import { buildObjectPicturePrompt } from '../../services/objectPicturePrompt';
import { dropContextOfReference } from '../../services/projectAgentTools';
import { isProtected } from '../../services/referenceApproval';
import { baseImageForRegeneration } from '../../services/referencePromptRules';
import { findNameCollision, renameReferenceInShots } from '../../services/referenceRename';
import { editImageWithQwenMultiAngle, generateImageWithSeedreamReferences, editImageWithFireRed, generateImageWithWan27ImagePro, generateImageWithRunwayGen4Turbo, generateImageWithZTurboImg2Img } from '../../services/replicateService';
import { takeSpend } from '../../services/spendGuard';
import { generateVeoStudioImage } from '../../services/veoStudioImage';
import { getWorldAssetUrls, generateWorldFromText, MarbleModel, hasWorldLabsApiKey, generateWorldFromImageViews, generateWorldFromImageUrl } from '../../services/worldLabsService';
import { getWorldModelGeneratedBy, normalizeWorldModelId, getWorldModelLabel, type AnyWorldModelId } from '../../services/worldModelProviderRegistry';
import { CharacterOutfit, ReferenceItem, type CharacterAgeVariant, MediaItem, AngleMetadata, AnglePresetSelection, GarmentCategory, OutfitGarmentPiece, StoryBible, ShotPrompt, type StyleReference } from '../../types';
import { buildCharacterSheetPrompt, buildClaySculptPrompt, buildClaySheetPrompt, buildCreatureFacePrompt, buildMaterialSwatchPrompt, buildCreatureCombinePrompt } from '../../utils/characterSheet';
import { applyGeneratedWorldToEnvironmentReference, pickEnvironmentViews, type EnvironmentViewSlot, MARBLE_VIEW_AZIMUTH, buildEnvironmentWorldPrompt } from '../../utils/environmentWorldModel';
import { getBase64FromUrl, fileToBase64 } from '../../utils/helpers';
import { ENVIRONMENT_COVERAGE_PRESETS, formatCameraAngleHintFromAngles, PROP_VIEW_PRESETS, buildAngleMetaFromPresets, buildAngleMetaFromUrls, type AnglePreset, CHARACTER_ANGLE_PRESETS, DEFAULT_CHARACTER_ANGLE_IDS, getReferenceAngleMeta } from './anglePresets';
import { describeAngleFailures, type AngleRunReport } from './angleFailureNotice';
import { type ModelAspectRatio, type AspectRatioOption, resolveModelAspectRatio, applyCinemascopeCrop } from './aspectRatio';
import { DEFAULT_SHEET_MODEL, DEFAULT_CLAY_MODEL, type SheetPictureSpec } from './CharacterSheetModal';
import { type Environment3dEngine, ENVIRONMENT_3D_ENGINES, ENVIRONMENT_3D_STORAGE_KEY, referenceModelName, ADDED_IMAGE_MODELS_WITH_REFERENCES, type ReferenceImageModel, type MarketingImageModel } from './modelCatalogs';
import { isQwenAngleModel, angleModelLabel, type OutfitImageModel, OUTFIT_MODEL_STORAGE_KEY, OUTFIT_MODEL_OPTIONS, outfitModelForImageModel, endpointFallbackModel, type AngleImageModel, ANGLE_MODEL_STORAGE_KEY, ANGLE_MODEL_OPTIONS, angleModelForImageModel, outfitModelLabel } from './outfitAngleModels';
import { getGarmentCategoryLabel } from './referenceOptions';
import { lockedMessage } from '../../services/referenceApproval';
import { isCartoonProject, resolveBaseReferenceMode, composeReferencePrompt, stabilizeReferenceImageUrl, isLikelyChildReference, composeCharacterBaseReferencePrompt } from './referencePrompts';
import { useMarketingImages } from './useMarketingImages';
import { beginShotRun, isShotStoppedError, shotRunKey, type ShotRun } from '../../services/shotRunControl';

export type UseConceptPhaseInputs = {
    projectPath?: string | null;
    setReferences: React.Dispatch<React.SetStateAction<ReferenceItem[]>>;
    references: ReferenceItem[];
    setError: (value: string | null) => void;
    referenceStylePrompt: (type: ReferenceItem['type']) => string;
    generateReferenceImage: (prompt: string, aspectRatio: AspectRatioOption, baseImageUrl?: string, modelOverride?: ReferenceImageModel, opts?: { keepBaseAsIdentity?: boolean; objectPicture?: boolean; }) => Promise<MediaItem>;
    referenceAspectRatio: AspectRatioOption;
    referenceModelLabel: string;
    handleError: (e: unknown) => void;
    apiKeyReady: boolean;
    storyBible: StoryBible;
    imagePromptBrief: (model: string) => string;
    referenceImageModel: ReferenceImageModel;
    setShotPrompts: React.Dispatch<React.SetStateAction<ShotPrompt[]>>;
    isMultiAngleModel: boolean;
    generateReferenceImageWithAngles: (reference: ReferenceItem, prompt: string, aspectRatio: AspectRatioOption, baseImageUrl?: string, modelOverride?: ReferenceImageModel, words?: { unattended?: boolean }) => Promise<{ image: MediaItem; angleUrls?: string[]; }>;
    finalizeReferenceImage: (reference: ReferenceItem, image: MediaItem, angleUrls?: string[]) => Promise<Pick<ReferenceItem, 'imageUrl' | 'multiAngleUrls'> & { extraVersions?: string[]; }>;
    applyReferenceVersion: (reference: ReferenceItem, nextUrl: string | null, nextAngles?: string[], modelLabel?: string | null, nextAngleMeta?: AngleMetadata[], extraVersions?: string[]) => Pick<ReferenceItem, 'imageUrl' | 'imageVersions' | 'selectedVersionIndex' | 'multiAngleUrls' | 'multiAngleMeta' | 'generatedBy' | 'imageVersionNotes'>;
    setMediaItems: React.Dispatch<React.SetStateAction<MediaItem[]>>;
    environmentWorldModel: AnyWorldModelId;
    stylePrompt: string;
    pushUiStatus: (message: string) => void;
    onAskAssistant: (prompt: string) => void;
    onOpenSettings: () => void;
    customCoverageZoneDrafts: Record<string, string>;
    setCustomCoverageZoneDrafts: React.Dispatch<React.SetStateAction<Record<string, string>>>;
    applyCinemascopeCropToImages: (images: MediaItem[], aspectRatio: AspectRatioOption) => Promise<MediaItem[]>;
    setIsLoading: React.Dispatch<React.SetStateAction<string | boolean>>;
    seedreamSize: '2K' | '4K';
    imageSize: '1K' | '2K' | '4K';
    shotPrompts: ShotPrompt[];
    marketingImageModel: MarketingImageModel;
    editMultiAngleImages: (prompt: string, baseImage: { base64: string; mimeType: string; } | Array<{ base64: string; mimeType: string; }>, opts?: { numOutputs?: number; }) => Promise<MediaItem[]>;
    styleReferences: StyleReference[];
    extractCharacterWardrobeMomentsFromScript: (character: ReferenceItem) => string[];
    onBuildSceneWallFromContext: (sourceName?: string) => void;
    generateAllConceptsInternal: (sourceReferences?: ReferenceItem[], options?: { allowModelFallback?: boolean; }) => Promise<{ generatedCount: number; error: string; reusedCount?: undefined; alreadyComplete?: undefined; fallbackCount?: undefined; } | { generatedCount: number; reusedCount: number; alreadyComplete: boolean; error?: undefined; fallbackCount?: undefined; } | { generatedCount: number; fallbackCount: number; error: string; reusedCount?: undefined; alreadyComplete?: undefined; }>;
};

export function useConceptPhase({ projectPath, setReferences, references, setError, referenceStylePrompt, generateReferenceImage, referenceAspectRatio, referenceModelLabel, handleError, apiKeyReady, storyBible, imagePromptBrief, referenceImageModel, setShotPrompts, isMultiAngleModel, generateReferenceImageWithAngles, finalizeReferenceImage, applyReferenceVersion, setMediaItems, environmentWorldModel, stylePrompt, pushUiStatus, onAskAssistant, onOpenSettings, customCoverageZoneDrafts, setCustomCoverageZoneDrafts, applyCinemascopeCropToImages, setIsLoading, seedreamSize, imageSize, shotPrompts, marketingImageModel, editMultiAngleImages, styleReferences, extractCharacterWardrobeMomentsFromScript, onBuildSceneWallFromContext, generateAllConceptsInternal }: UseConceptPhaseInputs) {
    const cartoon = isCartoonProject(storyBible.projectGroup);
    const updateCharacterOutfit = (characterId: string, outfitId: string, updates: Partial<CharacterOutfit>) => {
        setReferences(prev => prev.map(ref => {
            if (ref.id !== characterId) return ref;
            const outfits = (ref.outfits || []).map(outfit => (
                outfit.id === outfitId ? { ...outfit, ...updates } : outfit
            ));
            return { ...ref, outfits };
        }));
    };

    const updateCharacterReference = (characterId: string, updates: Partial<ReferenceItem>) => {
        setReferences(prev => prev.map(ref => (
            ref.id === characterId ? { ...ref, ...updates } : ref
        )));
    };

    const updateReferenceItem = (referenceId: string, updates: Partial<ReferenceItem>) => {
        setReferences(prev => prev.map(ref => (
            ref.id === referenceId ? { ...ref, ...updates } : ref
        )));
    };

    const AGE_PRESETS: Array<{ label: string; age: number }> = [
        { label: 'Child', age: 8 }, { label: 'Teen', age: 15 }, { label: 'Young adult', age: 24 }, { label: 'Adult', age: 40 }, { label: 'Middle-aged', age: 55 }, { label: 'Senior', age: 72 },
    ];
    const addAgeVariant = (referenceId: string, age: number, label?: string) => {
        const safeAge = Math.max(1, Math.min(110, Math.round(age)));
        const preset = AGE_PRESETS.find((entry) => entry.age === safeAge);
        const variant: CharacterAgeVariant = { id: `age-${Date.now()}-${safeAge}`, label: label || preset?.label || `Age ${safeAge}`, age: safeAge, imageUrl: null };
        setReferences(prev => prev.map(ref => ref.id === referenceId ? { ...ref, ageVariants: [...(ref.ageVariants || []), variant].sort((a, b) => a.age - b.age) } : ref));
        return variant.id;
    };
    const removeAgeVariant = (referenceId: string, variantId: string) => {
        setReferences(prev => prev.map(ref => ref.id === referenceId ? { ...ref, ageVariants: (ref.ageVariants || []).filter((v) => v.id !== variantId) } : ref));
    };
    const setAgeVariantState = (referenceId: string, variantId: string, updates: Partial<CharacterAgeVariant>) => {
        setReferences(prev => prev.map(ref => ref.id === referenceId ? { ...ref, ageVariants: (ref.ageVariants || []).map((v) => v.id === variantId ? { ...v, ...updates } : v) } : ref));
    };
    /** Renders the character at another age from the base reference: same identity, same studio setup, age-appropriate everything else. */
    const generateAgeVariant = async (referenceId: string, variantId: string) => {
        const reference = references.find(ref => ref.id === referenceId);
        const variant = reference?.ageVariants?.find((v) => v.id === variantId);
        if (!reference || !variant) return;
        if (!reference.imageUrl) { setError(`Generate a base reference for ${reference.name} first — ages are derived from it.`); return; }
        setAgeVariantState(referenceId, variantId, { isGenerating: true });
        try {
            const baseAge = reference.baseAge ? ` (the reference shows them at about ${reference.baseAge})` : '';
            const minor = !cartoon && variant.age < 18;
            const wardrobe = minor
                ? 'fully dressed in simple age-appropriate everyday clothing'
                : resolveBaseReferenceMode(reference, cartoon) === 'outfit' ? 'wearing the same outfit as the reference, adjusted to fit' : 'wearing the same plain neutral base layer as the reference';
            const agePrompt = [
                referenceStylePrompt('character'),
                composeReferencePrompt(reference),
                `The exact same person as in the reference image${baseAge}, now ${variant.age} years old`,
                'Identical identity: same eye colour, bone structure, skin tone, distinctive marks and hair colour, aged naturally — face, hair, skin texture, build and posture appropriate for that age',
                wardrobe,
                'same neutral studio setup, same seamless backdrop, same framing and full-body T-pose as the reference',
            ].filter(Boolean).join('. ');
            const image = await generateReferenceImage(agePrompt, referenceAspectRatio, reference.imageUrl, undefined, { keepBaseAsIdentity: true });
            const stableUrl = await stabilizeReferenceImageUrl(reference, image.url);
            const extra = (image.imageVersions || []).filter((url) => url && url !== image.url);
            setAgeVariantState(referenceId, variantId, { imageUrl: stableUrl, imageVersions: [stableUrl, ...extra], isGenerating: false, generatedBy: referenceModelLabel });
        } catch (error) {
            setAgeVariantState(referenceId, variantId, { isGenerating: false });
            handleError(error);
        }
    };
    const generateAllAgeVariants = async (referenceId: string) => {
        const reference = references.find(ref => ref.id === referenceId);
        for (const variant of reference?.ageVariants || []) {
            if (!variant.imageUrl) await generateAgeVariant(referenceId, variant.id);
        }
    };

    /**
     * "Generate" writes the prompt with AI first when the card has none — the step
     * behind ⋯ → "Write prompt with AI", done automatically and in the voice of the
     * selected image model. A written prompt on the card is respected as is.
     */
    const ensureReferencePrompt = async (referenceId: string): Promise<ReferenceItem | undefined> => {
        const reference = references.find((ref) => ref.id === referenceId);
        if (!reference) return undefined;
        if (reference.prompt?.trim() || !apiKeyReady) return reference;
        setReferences((prev) => prev.map((ref) => ref.id === referenceId ? { ...ref, isGenerating: true } : ref));
        try {
            const { prompt, tags } = await generateReferenceDetails(
                reference.type,
                reference.name,
                reference.description,
                storyBible.script,
                imagePromptBrief(referenceImageModel),
            );
            const nextTags = tags && tags.length ? tags : reference.tags;
            setReferences((prev) => prev.map((ref) => ref.id === referenceId ? { ...ref, prompt, tags: nextTags } : ref));
            return { ...reference, prompt, tags: nextTags };
        } catch (error) {
            console.warn('AI prompt pre-step failed; generating from the description instead.', error);
            return reference;
        }
    };

    // Shots find their references by name. A name typed into a card is applied to the shots once typing pauses,
    // so every keystroke does not rewrite them (APP-297).
    const latestReferencesRef = useRef(references);
    latestReferencesRef.current = references;
    const pendingRenamesRef = useRef(new Map<string, { type: ReferenceItem['type']; original: string; timer: number }>());
    const scheduleShotRename = (id: string) => {
        const pending = pendingRenamesRef.current.get(id);
        const current = latestReferencesRef.current.find(ref => ref.id === id);
        if (!pending && !current) return;
        const original = pending?.original ?? current!.name;
        const type = pending?.type ?? current!.type;
        if (pending) window.clearTimeout(pending.timer);
        const timer = window.setTimeout(() => {
            pendingRenamesRef.current.delete(id);
            const latest = latestReferencesRef.current;
            const target = latest.find(ref => ref.id === id);
            if (!target) return;
            const clash = findNameCollision(latest, id, type, target.name);
            if (clash) {
                notify(`"${target.name.trim()}" is already the name of another ${clash.type}. Shots that use "${original.trim()}" were left as they are; give the two different names.`, { tone: 'warning' });
                return;
            }
            setShotPrompts(prev => renameReferenceInShots(prev, { type, oldName: original, newName: target.name }).shots);
        }, 700);
        pendingRenamesRef.current.set(id, { type, original, timer });
    };

    /** Edits from a reference card. Ticking "Voice only" also takes the character out of the context saved on shots. */
    const updateReferenceFields = (id: string, updates: Partial<ReferenceItem>) => {
        if (typeof updates.name === 'string') scheduleShotRename(id);
        setReferences(prev => prev.map(ref => ref.id === id ? { ...ref, ...updates } : ref));
        if (updates.voiceOnly === true) {
            const target = references.find(ref => ref.id === id);
            if (target?.type === 'character') setShotPrompts(prev => dropContextOfReference(prev, target));
        }
    };

    const regenerateReferenceImageOnce = async (
        referenceId: string,
        options: { promptSuffix?: string; includeCamera?: boolean; fromText?: boolean; batch?: boolean; unattended?: boolean; characterBase?: boolean } | undefined,
        run: ShotRun,
    ) => {
        const target = references.find((ref) => ref.id === referenceId);
        if (target?.type === 'character' && target.voiceOnly) {
            throw new Error(`"${target.name || 'This character'}" is marked voice only - turn that off first if you want a base reference image for them.`);
        }
        // A locked reference is the one the person signed off: it is not regenerated until it is unlocked.
        if (target && isProtected(target)) throw new Error(lockedMessage(target));
        const reference = await ensureReferencePrompt(referenceId);
        if (!reference) return;
        setReferences(prev => prev.map(ref => ref.id === referenceId ? { ...ref, isGenerating: true } : ref));
        try {
            // A character is drawn from one prompt however it is started: pose, framing, plain background and clothes (audit F-0407).
            // Only the card's own Generate may ask for the base layer; the other starts keep the character dressed while an age typed
            // only in the Age field is not yet read (owner row L-43).
            const basePrompt = reference.type === 'character'
                ? composeCharacterBaseReferencePrompt(reference, { cartoon, includeCamera: options?.includeCamera ?? isMultiAngleModel, baseLayer: options?.characterBase ? undefined : false })
                : composeReferencePrompt(reference, { includeCamera: options?.includeCamera ?? isMultiAngleModel });
            // Subject first: Midjourney and most image models weight the opening words most.
            // A prop or product picture is built like the character picture: the object, the look, a plain background, the framing.
            const imagePrompt = reference.type === 'prop' || reference.type === 'product'
                ? buildObjectPicturePrompt(reference, { look: referenceStylePrompt(reference.type), suffix: options?.promptSuffix })
                : [basePrompt, options?.promptSuffix, referenceStylePrompt(reference.type)].filter(Boolean).join('. ');
            const { image, angleUrls } = await generateReferenceImageWithAngles(
                reference,
                imagePrompt,
                referenceAspectRatio,
                // "Start over from the text" leaves the old picture out, so what is wrong in it cannot come back.
                baseImageForRegeneration(reference.imageUrl, options?.fromText),
                undefined,
                { unattended: options?.unattended }
            );
            // Stop was pressed while the picture was being made: it is dropped, not saved.
            run.throwIfStopped();
            const finalImage = await finalizeReferenceImage(reference, image, angleUrls);
            run.throwIfStopped();
            setReferences(prev => prev.map(ref => ref.id === referenceId ? {
                ...ref,
                ...applyReferenceVersion(ref, finalImage.imageUrl, finalImage.multiAngleUrls, referenceModelLabel, undefined, finalImage.extraVersions),
                isGenerating: false
            } : ref));
            // A picture that came back ends the earlier failure shown in the banner (APP-869).
            setError(null);
        } catch (error) {
            // A stop is not an error: the wrapper below has already cleared the card.
            if (run.isStopped()) return;
            setReferences(prev => prev.map(ref => ref.id === referenceId ? { ...ref, isGenerating: false } : ref));
            // Stopped, or the word rules window was closed: not an error.
            if (isShotStoppedError(error)) return;
            handleError(error);
        }
    };

    // Every start of a reference picture goes through here, so Stop on its card (or in a batch) can end it (plan 99).
    const regenerateReferenceImage = async (
        referenceId: string,
        options?: { promptSuffix?: string; includeCamera?: boolean; fromText?: boolean; batch?: boolean; unattended?: boolean; characterBase?: boolean }
    ) => {
        if (!options?.batch) forgetApproval(`reference:${referenceId}`);
        const run = beginShotRun(shotRunKey('image', referenceId));
        try {
            const outcome = await Promise.race([regenerateReferenceImageOnce(referenceId, options, run).then(() => 'done' as const), run.whenStopped.then(() => 'stopped' as const)]);
            if (outcome === 'stopped') {
                setReferences(prev => prev.map(ref => ref.id === referenceId ? { ...ref, isGenerating: false } : ref));
                pushUiStatus('Picture stopped. Pictures already made are kept.');
            }
        } finally {
            run.end();
        }
    };

    const addWorldAssetsToLibrary = (reference: ReferenceItem, assets: ReturnType<typeof getWorldAssetUrls>, model: string) => {
        const generatedBy = getWorldModelGeneratedBy(model);
        const stamp = Date.now();
        const nextItems: MediaItem[] = [
            assets.thumbnail ? {
                id: `world-thumb-${reference.id}-${stamp}`,
                name: `${reference.name || 'environment'}_world_thumbnail.jpg`,
                type: 'image',
                url: assets.thumbnail,
                source: 'generated',
                generatedBy,
            } : null,
            assets.panorama ? {
                id: `world-pano-${reference.id}-${stamp}`,
                name: `${reference.name || 'environment'}_world_panorama.jpg`,
                type: 'image',
                url: assets.panorama,
                source: 'generated',
                generatedBy,
            } : null,
            assets.colliderMesh ? {
                id: `world-mesh-${reference.id}-${stamp}`,
                name: `${reference.name || 'environment'}_world_mesh.glb`,
                type: 'image',
                url: assets.colliderMesh,
                source: 'generated',
                generatedBy,
            } : null,
        ].filter(Boolean) as MediaItem[];
        if (nextItems.length > 0) {
            setMediaItems(prev => [...prev, ...nextItems]);
        }
    };

    const storeWorldOnEnvironment = (
        reference: ReferenceItem,
        world: Awaited<ReturnType<typeof generateWorldFromText>>,
        modelId: MarbleModel,
    ) => {
        const assets = getWorldAssetUrls(world);
        const resolvedModel = normalizeWorldModelId(world.model || modelId);
        setReferences(prev => prev.map(ref => (
            ref.id === reference.id
                ? applyGeneratedWorldToEnvironmentReference(ref, {
                    worldId: world.id,
                    modelId: resolvedModel,
                    assets: {
                        viewUrl: assets.viewUrl,
                        thumbnailUrl: assets.thumbnail,
                        panoramaUrl: assets.panorama,
                        meshUrl: assets.colliderMesh,
                        splat100kUrl: assets.splat100k,
                        splat500kUrl: assets.splat500k,
                        splatFullResUrl: assets.splatFullRes,
                    },
                })
                : ref
        )));
        addWorldAssetsToLibrary(reference, assets, resolvedModel);
    };

    /** Builds a blockout mesh or a Marble world from the base image and the nearest front/right/back/left angles. */
    const buildEnvironment3d = async (reference: ReferenceItem, engine: Environment3dEngine): Promise<string> => {
        if (reference.type !== 'environment') throw new Error('Only environments can be built in 3D.');
        const name = reference.name?.trim() || 'Environment';
        const views = pickEnvironmentViews(reference);
        if (!views.front) throw new Error(`Add a base image for ${name} before building it in 3D.`);
        const slots = (['front', 'right', 'back', 'left'] as EnvironmentViewSlot[]).filter((slot) => views[slot]);
        const loaded = await Promise.all(slots.map(async (slot) => [slot, await getBase64FromUrl(views[slot]!)] as const));
        const images = Object.fromEntries(loaded) as Partial<Record<EnvironmentViewSlot, { base64: string; mimeType: string }>>;
        const viewNote = `${slots.length} view${slots.length === 1 ? '' : 's'} (${slots.join(', ')})`;
        // A 3D build is a paid job like a picture (audit F-0088).
        await takeSpend(ENVIRONMENT_3D_ENGINES.find((option) => option.id === engine)?.short || engine);

        if (engine === 'marble-views') {
            if (!hasWorldLabsApiKey()) throw new Error('Add your World Labs API key in Settings to build explorable worlds.');
            const modelId = normalizeWorldModelId(environmentWorldModel);
            const world = await generateWorldFromImageViews(
                name,
                slots.map((slot) => ({ azimuth: MARBLE_VIEW_AZIMUTH[slot], image: images[slot]! })),
                buildEnvironmentWorldPrompt(reference, stylePrompt),
                modelId,
                (message) => setError(message),
            );
            storeWorldOnEnvironment(reference, world, modelId);
            setError(null);
            return `${name}: ${getWorldModelLabel(modelId)} world built from ${viewNote}.`;
        }

        const engineInfo = ENVIRONMENT_3D_ENGINES.find((item) => item.id === engine) || ENVIRONMENT_3D_ENGINES[0];
        const front = images.front!;
        const result = engine === 'hunyuan3d-v3'
            ? await generate3dWithFalHunyuan3dV3(front, { name, backImage: images.back, leftImage: images.left, rightImage: images.right })
            : engine === 'rodin-v2.5'
                ? await generate3dWithFalRodinV25(slots.map((slot) => images[slot]!).slice(0, 5), {
                    name,
                    prompt: composeReferencePrompt(reference, { includeCamera: false }),
                })
                : await generate3dWithFalTrellis2(front, { name });
        setReferences(prev => prev.map(ref => ref.id === reference.id ? {
            ...ref,
            blockoutMeshUrl: result.meshUrl,
            blockoutEngine: engineInfo.short,
            blockoutGeneratedAt: new Date().toISOString(),
        } : ref));
        setMediaItems(prev => [...prev, { ...result, name: `${name}_blockout_${engine}.glb` }]);
        const usedViews = engine === 'trellis-2' ? 'the base image' : viewNote;
        return `${name}: ${engineInfo.short} blockout built from ${usedViews}.`;
    };

    const handleBuildEnvironment3d = async (referenceId: string) => {
        const reference = references.find(ref => ref.id === referenceId);
        if (!reference) return;
        const flag = environment3dEngine === 'marble-views' ? 'isGeneratingWorld' : 'isGeneratingBlockout';
        setReferences(prev => prev.map(ref => ref.id === referenceId ? { ...ref, [flag]: true } : ref));
        try {
            pushUiStatus(await buildEnvironment3d(reference, environment3dEngine));
        } catch (error) {
            handleError(error);
        } finally {
            setReferences(prev => prev.map(ref => ref.id === referenceId ? { ...ref, [flag]: false } : ref));
        }
    };

    const askAgentToBuildEnvironment = (reference: ReferenceItem) => {
        if (!onAskAssistant) return;
        const engine = ENVIRONMENT_3D_ENGINES.find((item) => item.id === environment3dEngine) || ENVIRONMENT_3D_ENGINES[0];
        const angleCount = reference.multiAngleMeta?.length || 0;
        onAskAssistant([
            `Use the Studio Agent to build the environment "${reference.name || 'Environment'}" in 3D.`,
            angleCount > 0
                ? `It already has ${angleCount} coverage angles; regenerate them only if left, right or reverse views are missing (studioAgentGenerateEnvironmentAngles).`
                : 'First generate its coverage angles (studioAgentGenerateEnvironmentAngles).',
            `Then build it with studioAgentBuildEnvironment3d using engine "${engine.id}" (${engine.short}), and tell me which views were used.`,
        ].join(' '));
    };

    const handleGenerateEnvironmentWorld = async (referenceId: string) => {
        const reference = references.find(ref => ref.id === referenceId);
        if (!reference || reference.type !== 'environment') return;
        if (!hasWorldLabsApiKey()) {
            setError('Add your World Labs API key in Settings to generate explorable environment worlds.');
            onOpenSettings?.();
            return;
        }

        const modelId = normalizeWorldModelId(environmentWorldModel);
        const worldPrompt = buildEnvironmentWorldPrompt(reference, stylePrompt);
        const name = reference.name?.trim() || 'Environment World';
        const publicImageUrl = reference.imageUrl && /^https?:\/\//i.test(reference.imageUrl)
            ? reference.imageUrl
            : null;

        setReferences(prev => prev.map(ref => ref.id === referenceId ? { ...ref, isGeneratingWorld: true } : ref));
        setError(`Generating ${name} with ${getWorldModelLabel(modelId)}...`);

        try {
            await takeSpend(getWorldModelLabel(modelId));
            const world = publicImageUrl
                ? await generateWorldFromImageUrl(
                    name,
                    publicImageUrl,
                    worldPrompt,
                    false,
                    modelId,
                    (message) => setError(message),
                )
                : reference.imageUrl
                    ? await generateWorldFromImageViews(
                        name,
                        [{ azimuth: 0, image: await getBase64FromUrl(reference.imageUrl) }],
                        worldPrompt,
                        modelId,
                        (message) => setError(message),
                    )
                    : await generateWorldFromText(
                        name,
                        worldPrompt,
                        modelId,
                        (message) => setError(message),
                    );

            storeWorldOnEnvironment(reference, world, modelId);
            setError(null);
            pushUiStatus(`World generated for ${name}.`);
        } catch (error) {
            setReferences(prev => prev.map(ref => ref.id === referenceId ? { ...ref, isGeneratingWorld: false } : ref));
            handleError(error);
        }
    };

    const normalizeCoverageZoneLabel = (value: string) => value.trim().replace(/\s+/g, ' ');

    const toggleEnvironmentCoverageZone = (referenceId: string, zone: string) => {
        const normalized = normalizeCoverageZoneLabel(zone);
        if (!normalized) return;
        setReferences(prev => prev.map(ref => {
            if (ref.id !== referenceId) return ref;
            const current = (ref.environmentCoverageZones || []).map(normalizeCoverageZoneLabel).filter(Boolean);
            const exists = current.some((item) => item.toLowerCase() === normalized.toLowerCase());
            const nextZones = exists
                ? current.filter((item) => item.toLowerCase() !== normalized.toLowerCase())
                : [...current, normalized];
            return { ...ref, environmentCoverageZones: nextZones };
        }));
    };

    const addCustomEnvironmentCoverageZone = (referenceId: string) => {
        const raw = customCoverageZoneDrafts[referenceId] || '';
        const normalized = normalizeCoverageZoneLabel(raw);
        if (!normalized) return;
        setReferences(prev => prev.map(ref => {
            if (ref.id !== referenceId) return ref;
            const current = (ref.environmentCoverageZones || []).map(normalizeCoverageZoneLabel).filter(Boolean);
            if (current.some((item) => item.toLowerCase() === normalized.toLowerCase())) return ref;
            return { ...ref, environmentCoverageZones: [...current, normalized] };
        }));
        setCustomCoverageZoneDrafts(prev => ({ ...prev, [referenceId]: '' }));
    };

    const inferEnvironmentFocusZonesFallback = (reference: ReferenceItem) => {
        const manualZones = (reference.environmentCoverageZones || [])
            .map(normalizeCoverageZoneLabel)
            .filter(Boolean);
        if (manualZones.length > 0) {
            return Array.from(new Set(manualZones));
        }
        const text = `${reference.name || ''} ${reference.description || ''} ${reference.prompt || ''}`.toLowerCase();
        if (/(bar|pub|cocktail|tavern|lounge)/.test(text)) {
            return ['bar counter and bottle wall', 'main seating and stool area', 'window and entrance zone'];
        }
        if (/(restaurant|cafe|bistro|dining)/.test(text)) {
            return ['service counter or pass', 'main dining seating area', 'window side tables'];
        }
        if (/(office|workspace|studio office|coworking)/.test(text)) {
            return ['workstation desk zone', 'meeting or collaboration zone', 'window and circulation zone'];
        }
        if (/(bedroom|living room|apartment|house|home|interior)/.test(text)) {
            return ['main seating or bed zone', 'secondary functional zone', 'window or balcony side'];
        }
        return ['primary functional zone', 'secondary seating or work zone', 'window and lighting zone'];
    };

    const buildFallbackEnvironmentCoveragePrompts = (reference: ReferenceItem): Array<{
        id: string;
        label: string;
        prompt: string;
        yaw?: number;
        pitch?: number;
    }> => {
        const zoneFocus = inferEnvironmentFocusZonesFallback(reference).slice(0, 5);
        const zonePrompts: Array<{ id: string; label: string; prompt: string; yaw?: number; pitch?: number }> = zoneFocus.map((zone, index) => {
            const safeId = zone.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 40) || `zone-${index + 1}`;
            return {
                id: `env-zone-${safeId}-${index + 1}`,
                label: `Detail: ${zone}`,
                prompt: `detailed coverage of ${zone}, keep spatial continuity with the base reference`,
            }
        });
        return [...ENVIRONMENT_COVERAGE_PRESETS, ...zonePrompts];
    };

    const normalizeCoverageAngle = (value: unknown, min: number, max: number) => {
        if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
        return Math.max(min, Math.min(max, value));
    };

    const buildEnvironmentCoveragePrompts = async (reference: ReferenceItem): Promise<Array<{
        id: string;
        label: string;
        prompt: string;
        yaw?: number;
        pitch?: number;
    }>> => {
        const fallback = buildFallbackEnvironmentCoveragePrompts(reference);
        const manualZones = (reference.environmentCoverageZones || [])
            .map(normalizeCoverageZoneLabel)
            .filter(Boolean);
        try {
            const plan = await generateEnvironmentCoveragePlan({
                name: reference.name || 'Environment',
                description: reference.description || '',
                prompt: reference.prompt || '',
                script: storyBible.script || '',
                requiredZones: manualZones,
                maxShots: 8,
            });
            const rawShots = Array.isArray(plan?.shots) ? plan.shots : [];
            const normalized: Array<{ id: string; label: string; prompt: string; yaw?: number; pitch?: number }> = [];
            rawShots.forEach((shot, index) => {
                const prompt = (shot.prompt || '').trim();
                if (!prompt) return;
                const label = (shot.label || '').trim() || `Angle ${index + 1}`;
                const rawId = (shot.id || '').trim().toLowerCase();
                const safeId = (rawId || `env-ai-shot-${index + 1}`)
                    .replace(/[^a-z0-9-]+/g, '-')
                    .replace(/-{2,}/g, '-')
                    .replace(/(^-|-$)/g, '')
                    .slice(0, 48) || `env-ai-shot-${index + 1}`;
                const yaw = normalizeCoverageAngle(shot.yaw, -180, 180);
                const pitch = normalizeCoverageAngle(shot.pitch, -60, 60);
                const entry: { id: string; label: string; prompt: string; yaw?: number; pitch?: number } = {
                    id: `env-ai-${safeId}`,
                    label,
                    prompt,
                };
                if (typeof yaw === 'number') entry.yaw = yaw;
                if (typeof pitch === 'number') entry.pitch = pitch;
                normalized.push(entry);
            });

            const withManualCoverage = [...normalized];
            for (const zone of manualZones) {
                const zoneLower = zone.toLowerCase();
                const exists = withManualCoverage.some((item) =>
                    `${item.label} ${item.prompt}`.toLowerCase().includes(zoneLower)
                );
                if (!exists) {
                    const safeId = zoneLower.replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 36) || 'custom-zone';
                    withManualCoverage.push({
                        id: `env-zone-${safeId}-${withManualCoverage.length + 1}`,
                        label: `Detail: ${zone}`,
                        prompt: `detailed coverage of ${zone}, keep spatial continuity with the base reference`,
                    });
                }
            }

            const deduped: Array<{ id: string; label: string; prompt: string; yaw?: number; pitch?: number }> = [];
            const seen = new Set<string>();
            for (const item of withManualCoverage) {
                const key = `${item.id}|${item.label}|${item.prompt}`.toLowerCase();
                if (seen.has(key)) continue;
                seen.add(key);
                deduped.push(item);
            }
            if (deduped.length >= 3) {
                return deduped.slice(0, 10);
            }
        } catch (error) {
            console.warn(`Environment coverage plan fallback for ${reference.name}`, error);
        }
        return fallback;
    };

    const generateEnvironmentCoverageAngles = async (reference: ReferenceItem) => {
        if (!reference.imageUrl) {
            throw new Error(`Add a base image before generating coverage angles for ${reference.name}.`);
        }
        const baseImage = await getBase64FromUrl(reference.imageUrl);
        const coveragePrompts = await buildEnvironmentCoveragePrompts(reference);
        const generated: Array<{
            preset: { id: string; label: string; prompt: string; yaw?: number; pitch?: number };
            image: MediaItem;
        }> = [];

        for (const preset of coveragePrompts) {
            const prompt = [
                stylePrompt,
                composeReferencePrompt(reference, { includeCamera: false }),
                typeof preset.yaw === 'number' && typeof preset.pitch === 'number'
                    ? formatCameraAngleHintFromAngles(preset.yaw, preset.pitch)
                    : '',
                preset.prompt,
                'same exact environment identity and layout as base reference',
                'preserve architecture, furniture placement, materials, and lighting logic',
                'cinematic still, only change camera position or focus zone'
            ].filter(Boolean).join('. ');
            try {
                const images = await editAngleImages(prompt, baseImage, { numOutputs: 1 });
                if (images[0]) {
                    generated.push({ preset, image: images[0] });
                }
            } catch (error) {
                console.error(`Environment angle generation failed for ${reference.name} (${preset.label})`, error);
            }
        }

        if (generated.length === 0) {
            throw new Error('No environment coverage angles were generated. Try again or adjust the base reference.');
        }

        const cropped = await applyCinemascopeCropToImages(generated.map((item) => item.image), referenceAspectRatio);
        const rawMeta: AngleMetadata[] = generated.flatMap((item, index) => {
            const url = cropped[index]?.url;
            if (!url) return [];
            return [{
                id: item.preset.id,
                angleId: item.preset.id,
                label: item.preset.label,
                yaw: item.preset.yaw,
                pitch: item.preset.pitch,
                url,
            }];
        });
        const finalImage = await finalizeReferenceImage(reference, cropped[0], rawMeta.map((item) => item.url));
        const resolvedUrls = finalImage.multiAngleUrls || rawMeta.map((item) => item.url);
        const angleMeta = rawMeta.map((item, index) => ({ ...item, url: resolvedUrls[index] || item.url }));
        return { finalImage, angleMeta };
    };

    const generateAnglesForReference = async (reference: ReferenceItem) => {
        if (reference.type === 'environment') {
            return generateEnvironmentCoverageAngles(reference);
        }
        if (!reference.imageUrl) {
            throw new Error(`Add a base image before generating angles for ${reference.name}.`);
        }
        const baseImage = await getBase64FromUrl(reference.imageUrl);
        if (!isQwenAngleModel(resolveAngleModel())) {
            const generatedViews: Array<{ preset: AnglePresetSelection; image: MediaItem }> = [];
            for (const preset of PROP_VIEW_PRESETS) {
                const viewPrompt = [
                    stylePrompt,
                    composeReferencePrompt(reference, { includeCamera: false }),
                    formatCameraAngleHintFromAngles(preset.yaw, preset.pitch),
                    `${preset.label.toLowerCase()} view of the same object`,
                    'keep the exact same subject identity, proportions, materials, and lighting as the reference',
                    'clean product-style framing, only the camera position changes'
                ].filter(Boolean).join('. ');
                try {
                    const [image] = await editAngleImages(viewPrompt, baseImage, { numOutputs: 1 });
                    if (image) generatedViews.push({ preset, image });
                } catch (error) {
                    console.error(`Prop angle generation failed for ${reference.name} (${preset.label})`, error);
                }
            }
            if (generatedViews.length === 0) {
                throw new Error('No prop angles were generated. Try another angle model.');
            }
            const croppedViews = await applyCinemascopeCropToImages(generatedViews.map((item) => item.image), referenceAspectRatio);
            const finalViewImage = await finalizeReferenceImage(reference, croppedViews[0], croppedViews.map(img => img.url));
            const viewUrls = finalViewImage.multiAngleUrls || croppedViews.map(img => img.url);
            return { finalImage: finalViewImage, angleMeta: buildAngleMetaFromPresets(generatedViews.map((item) => item.preset), viewUrls) };
        }
        const prompt = [
            stylePrompt,
            composeReferencePrompt(reference, { includeCamera: true }),
            'multi-angle turntable, keep same subject identity, materials, and lighting'
        ].filter(Boolean).join('. ');
        const images = await editAngleImages(prompt, baseImage);
        const cropped = await applyCinemascopeCropToImages(images, referenceAspectRatio);
        const finalImage = await finalizeReferenceImage(reference, cropped[0], cropped.map(img => img.url));
        const angleUrls = finalImage.multiAngleUrls || cropped.map(img => img.url);
        const angleMeta = buildAngleMetaFromUrls(angleUrls);
        return { finalImage, angleMeta };
    };

    /** Generates and stores angles for one reference; returns how many angles it now has. */
    const generateAndStoreReferenceAngles = async (reference: ReferenceItem) => {
        if (isProtected(reference)) throw new Error(lockedMessage(reference));
        setReferences(prev => prev.map(ref => ref.id === reference.id ? { ...ref, isGeneratingAngles: true } : ref));
        try {
            const { finalImage, angleMeta } = await generateAnglesForReference(reference);
            setReferences(prev => prev.map(ref => ref.id === reference.id ? {
                ...ref,
                ...applyReferenceVersion(ref, ref.imageUrl || finalImage.imageUrl, finalImage.multiAngleUrls, angleModelLabel(resolveAngleModel()), angleMeta),
                isGeneratingAngles: false
            } : ref));
            return angleMeta.length;
        } catch (error) {
            setReferences(prev => prev.map(ref => ref.id === reference.id ? { ...ref, isGeneratingAngles: false } : ref));
            throw error;
        }
    };

    const handleGenerateReferenceAngles = async (referenceId: string) => {
        const reference = references.find(ref => ref.id === referenceId);
        if (!reference) return;
        try {
            await generateAndStoreReferenceAngles(reference);
        } catch (error) {
            handleError(error);
        }
    };

    const handleGenerateAllReferenceAngles = async (referenceType: ReferenceItem['type']) => {
        const refsOfType = references.filter(ref => ref.type === referenceType);
        if (refsOfType.length === 0) {
            setError(`No ${referenceType} references available to generate angles.`);
            return;
        }
        setIsLoading(`Generating angles for all ${referenceType} references with ${angleModelLabel(resolveAngleModel())}...`);
        for (const reference of refsOfType) {
            if (!reference.imageUrl) continue;
            try {
                await generateAndStoreReferenceAngles(reference);
            } catch (error) {
                console.error(`Angle generation failed for ${reference.name}`, error);
            }
        }
        setIsLoading(false);
    };

    const fileToDataUrl = async (file: File) => {
        const base64 = await fileToBase64(file);
        const mime = file.type || 'image/png';
        return `data:${mime};base64,${base64}`;
    };

    const appendOutfitReferenceFiles = async (characterId: string, outfit: CharacterOutfit, files: FileList | null) => {
        if (!files || files.length === 0) return;
        const uploaded = await Promise.all(Array.from(files).map((file) => fileToDataUrl(file)));
        const nextUrls = Array.from(new Set([...(outfit.clothingReferenceUrls || []), ...uploaded]));
        updateCharacterOutfit(characterId, outfit.id, { clothingReferenceUrls: nextUrls });
    };

    const removeOutfitReference = (characterId: string, outfit: CharacterOutfit, url: string) => {
        const nextUrls = (outfit.clothingReferenceUrls || []).filter((item) => item !== url);
        updateCharacterOutfit(characterId, outfit.id, { clothingReferenceUrls: nextUrls });
    };

    const upsertOutfitGarmentPiece = (
        characterId: string,
        outfitId: string,
        category: GarmentCategory,
        updates: Partial<OutfitGarmentPiece>
    ) => {
        setReferences(prev => prev.map(ref => {
            if (ref.id !== characterId) return ref;
            const outfits = (ref.outfits || []).map(outfit => {
                if (outfit.id !== outfitId) return outfit;
                const pieces = [...(outfit.garmentPieces || [])];
                const existingIndex = pieces.findIndex(piece => piece.category === category);
                if (existingIndex >= 0) {
                    const merged = { ...pieces[existingIndex], ...updates, category };
                    const refs = (merged.referenceUrls || []).filter(Boolean);
                    if (refs.length === 0) {
                        merged.selectedReferenceIndex = undefined;
                    } else {
                        const currentIndex = merged.selectedReferenceIndex ?? 0;
                        merged.selectedReferenceIndex = Math.max(0, Math.min(currentIndex, refs.length - 1));
                    }
                    pieces[existingIndex] = merged;
                } else {
                    pieces.push({
                        id: `garment-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
                        category,
                        referenceUrls: [],
                        selectedReferenceIndex: 0,
                        ...updates,
                    });
                }
                return { ...outfit, garmentPieces: pieces };
            });
            return { ...ref, outfits };
        }));
    };

    const appendGarmentPieceReferenceFiles = async (
        characterId: string,
        outfit: CharacterOutfit,
        category: GarmentCategory,
        files: FileList | null
    ) => {
        if (!files || files.length === 0) return;
        const piece = (outfit.garmentPieces || []).find(item => item.category === category);
        const uploaded = await Promise.all(Array.from(files).map((file) => fileToDataUrl(file)));
        const nextUrls = Array.from(new Set([...(piece?.referenceUrls || []), ...uploaded]));
        const selectedReferenceIndex = typeof piece?.selectedReferenceIndex === 'number'
            ? Math.max(0, Math.min(piece.selectedReferenceIndex, nextUrls.length - 1))
            : 0;
        upsertOutfitGarmentPiece(characterId, outfit.id, category, {
            referenceUrls: nextUrls,
            selectedReferenceIndex,
        });
    };

    const removeGarmentPieceReference = (
        characterId: string,
        outfit: CharacterOutfit,
        category: GarmentCategory,
        url: string
    ) => {
        const piece = (outfit.garmentPieces || []).find(item => item.category === category);
        const currentRefs = piece?.referenceUrls || [];
        const nextUrls = currentRefs.filter((item) => item !== url);
        const prevIndex = piece?.selectedReferenceIndex ?? 0;
        const selectedReferenceIndex = nextUrls.length > 0
            ? Math.max(0, Math.min(prevIndex, nextUrls.length - 1))
            : undefined;
        upsertOutfitGarmentPiece(characterId, outfit.id, category, {
            referenceUrls: nextUrls,
            selectedReferenceIndex,
        });
    };

    const setGarmentPieceSelectedReference = (
        characterId: string,
        outfit: CharacterOutfit,
        category: GarmentCategory,
        index: number
    ) => {
        const piece = (outfit.garmentPieces || []).find(item => item.category === category);
        const refs = (piece?.referenceUrls || []).filter(Boolean);
        if (refs.length === 0) return;
        upsertOutfitGarmentPiece(characterId, outfit.id, category, {
            selectedReferenceIndex: Math.max(0, Math.min(index, refs.length - 1)),
        });
    };

    const getGarmentPieceSelectedReference = (piece?: OutfitGarmentPiece) => {
        if (!piece) return undefined;
        const refs = (piece.referenceUrls || []).filter(Boolean);
        if (refs.length === 0) return undefined;
        const index = typeof piece.selectedReferenceIndex === 'number'
            ? Math.max(0, Math.min(piece.selectedReferenceIndex, refs.length - 1))
            : 0;
        return refs[index];
    };

    const collectOutfitReferenceUrls = (character: ReferenceItem, outfit: CharacterOutfit) => {
        const clothingRefs = (outfit.clothingReferenceUrls || [])
            .map((url) => (typeof url === 'string' ? url.trim() : ''))
            .filter(Boolean);
        const garmentPieces = (outfit.garmentPieces || []).filter(Boolean);
        const garmentPieceRefs = garmentPieces
            .map((piece) => getGarmentPieceSelectedReference(piece))
            .filter((url): url is string => Boolean(url));
        const shouldUseSwimsuitBase = clothingRefs.length > 0 || garmentPieceRefs.length > 0;
        const urls = [
            character.imageUrl || '',
            ...(shouldUseSwimsuitBase ? [character.swimsuitBaseUrl || ''] : []),
            ...garmentPieceRefs,
            ...clothingRefs,
        ]
            .map((url) => (typeof url === 'string' ? url.trim() : ''))
            .filter(Boolean);
        return Array.from(new Set(urls)).slice(0, 8);
    };

    const resolveImageReferencePayloads = async (urls: string[]) => {
        const payloads: Array<{ base64: string; mimeType: string }> = [];
        for (const url of urls) {
            try {
                payloads.push(await getBase64FromUrl(url));
            } catch (error) {
                console.warn('Skipping invalid outfit reference image:', url, error);
            }
        }
        return payloads;
    };

    const buildOutfitRenderPrompt = (
        character: ReferenceItem,
        outfit: CharacterOutfit,
        basePrompt: string,
        contextNotes: string
    ) => {
        const clothingRefCount = (outfit.clothingReferenceUrls || []).filter(Boolean).length;
        const garmentPieces = (outfit.garmentPieces || []).filter(piece =>
            Boolean(piece?.prompt?.trim()) || Boolean((piece?.referenceUrls || []).some(Boolean))
        );
        const garmentRefCount = garmentPieces.reduce((sum, piece) => sum + (piece.referenceUrls || []).filter(Boolean).length, 0);
        const totalOutfitRefCount = clothingRefCount + garmentRefCount;
        const garmentPromptSummary = garmentPieces
            .map((piece) => {
                const label = getGarmentCategoryLabel(piece.category);
                const prompt = (piece.prompt || piece.name || '').trim();
                return prompt ? `${label}: ${prompt}` : `${label}: reference-driven`;
            })
            .filter(Boolean)
            .join('; ');
        const garmentSlotCount = garmentPieces.length;
        const hasSwimsuitBase = Boolean(character.swimsuitBaseUrl);
        return [
            outfit.prompt,
            garmentPromptSummary ? `garment slots: ${garmentPromptSummary}` : '',
            'single character only, no other people',
            'reference sheet style, plain seamless white or neutral studio background, no scene environment',
            `identity from the base reference: ${basePrompt}`,
            'replace the clothing shown in the base reference image with the target outfit',
            contextNotes,
            'full body shot to show outfit',
            'same character identity and face, consistent hair, proportions, skin tone, and body type',
            hasSwimsuitBase
                ? 'use swimsuit base reference as base body guide, then dress the same character with the target outfit'
                : 'keep body silhouette consistent and dress the same character with the target outfit',
            garmentSlotCount > 0
                ? `apply all selected garment slots and accessory props consistently (${garmentSlotCount} slot${garmentSlotCount === 1 ? '' : 's'})`
                : '',
            totalOutfitRefCount > 0
                ? `strictly use the outfit reference images for garments, fabrics, and accessories (${totalOutfitRefCount} reference image${totalOutfitRefCount === 1 ? '' : 's'})`
                : 'generate the requested outfit from text while preserving character identity',
            totalOutfitRefCount > 0
                ? 'outfit references must be garment-only product references; do not transfer any human identity from these refs'
                : '',
            totalOutfitRefCount > 0
                ? 'if any outfit reference contains a person or mannequin, ignore body, face, pose, and skin; extract only garment shape, fabric, color, print, and details'
                : '',
            'never replace the base character identity with any person from outfit references',
            'straight standing full-body t-pose, arms extended horizontally, neutral expression',
            'no camera tilt or dramatic perspective, centered subject framing',
            'final image must show the character wearing the complete outfit, not only swimwear',
            stylePrompt ? `rendering look (lighting and colour only): ${stylePrompt}` : '',
        ].filter(Boolean).join('. ');
    };

    const [outfitImageModel, setOutfitImageModelState] = useState<OutfitImageModel>(() => {
        try {
            const stored = localStorage.getItem(OUTFIT_MODEL_STORAGE_KEY);
            return OUTFIT_MODEL_OPTIONS.some((option) => option.id === stored) ? stored as OutfitImageModel : 'same';
        } catch {
            return 'same';
        }
    });
    const setOutfitImageModel = (model: OutfitImageModel) => {
        setOutfitImageModelState(model);
        try {
            localStorage.setItem(OUTFIT_MODEL_STORAGE_KEY, model);
        } catch {
            /* storage unavailable */
        }
    };

    /** A project endpoint model that takes no reference pictures cannot dress a character: it falls back (VEO Studio to VEO Studio, else Seedream). */
    const usableEditModel = <T extends string>(model: T): T | Exclude<OutfitImageModel, 'same'> =>
        model.startsWith('ep-') && endpointReferenceLimit(model) === 0 ? endpointFallbackModel(model) : model;

    const resolveOutfitModel = (): Exclude<OutfitImageModel, 'same'> =>
        usableEditModel(outfitImageModel === 'same' ? outfitModelForImageModel(referenceImageModel) : outfitImageModel) as Exclude<OutfitImageModel, 'same'>;

    const [angleImageModel, setAngleImageModelState] = useState<AngleImageModel>(() => {
        try {
            const stored = localStorage.getItem(ANGLE_MODEL_STORAGE_KEY);
            return ANGLE_MODEL_OPTIONS.some((option) => option.id === stored) || stored === 'same' ? (stored as AngleImageModel) : 'same';
        } catch {
            return 'same';
        }
    });
    const setAngleImageModel = (model: AngleImageModel) => {
        setAngleImageModelState(model);
        try {
            localStorage.setItem(ANGLE_MODEL_STORAGE_KEY, model);
        } catch {
            /* storage unavailable */
        }
    };
    const resolveAngleModel = (): Exclude<AngleImageModel, 'same'> =>
        usableEditModel(angleImageModel === 'same' ? angleModelForImageModel(referenceImageModel) : angleImageModel) as Exclude<AngleImageModel, 'same'>;
    const editModelName = (model: string) => model.startsWith('ep-') ? referenceModelName(model) : angleModelLabel(model as AngleImageModel);
    const angleSameLabel = `Same as image model (${editModelName(usableEditModel(angleModelForImageModel(referenceImageModel)))})`;

    const [environment3dEngine, setEnvironment3dEngineState] = useState<Environment3dEngine>(() => {
        try {
            const stored = localStorage.getItem(ENVIRONMENT_3D_STORAGE_KEY);
            return ENVIRONMENT_3D_ENGINES.some((engine) => engine.id === stored) ? (stored as Environment3dEngine) : 'hunyuan3d-v3';
        } catch {
            return 'hunyuan3d-v3';
        }
    });
    const setEnvironment3dEngine = (engine: Environment3dEngine) => {
        setEnvironment3dEngineState(engine);
        try {
            localStorage.setItem(ENVIRONMENT_3D_STORAGE_KEY, engine);
        } catch {
            /* storage unavailable */
        }
    };
    const sameAsImageModelLabel = `Same as image model (${editModelName(usableEditModel(outfitModelForImageModel(referenceImageModel)))})`;

    /** One image from reference images with a given edit model (outfits, garments, angles). */
    const renderWithEditModel = async (
        model: Exclude<AngleImageModel, 'same'>,
        prompt: string,
        refs: Array<{ base64: string; mimeType: string }>,
        modelAspectRatio: ModelAspectRatio,
    ): Promise<MediaItem> => {
        const firstEdit = (items: MediaItem[], label: string) => {
            if (!items.length) throw new Error(`${label} returned no images.`);
            return items[0];
        };
        // Every edit render (outfit, angle, age, garment) passes here: held to the spending limits and counted (audit F-0088).
        await takeSpend(editModelName(model));
        if (model.startsWith('ep-')) {
            return generateWithEndpoint(model, 'image', endpointImageInput(model, { prompt, aspectRatio: modelAspectRatio, references: refs }));
        }
        switch (model) {
            case 'qwen-multiangle':
                return firstEdit(await editImageWithQwenMultiAngle(prompt, refs[0], { numOutputs: 1 }), 'Qwen Multi-Angle');
            case 'seedream':
                return generateImageWithSeedreamReferences(prompt, refs, modelAspectRatio, seedreamSize);
            case 'nano-banana-2-fal':
                return firstEdit(await editImageWithFalNanoBanana2(prompt, refs, { aspectRatio: modelAspectRatio, resolution: imageSize, numOutputs: 1 }), 'FAL Nano Banana 2 Edit');
            case 'nano-banana-21-fal':
                return firstEdit(await editImageWithFalNanoBanana2(prompt, refs, { aspectRatio: modelAspectRatio, resolution: imageSize, numOutputs: 1, version: '2.1' }), 'FAL Nano Banana 2.1 Edit');
            case 'firered':
                return editImageWithFireRed(prompt, refs, { aspectRatio: modelAspectRatio });
            case 'qwen-max-fal-edit':
                return firstEdit(await editImageWithFalQwenMultiAngle(prompt, refs, { numOutputs: 1 }), 'FAL Qwen Image Max Edit');
            case 'qwen-21-fal':
                return renderQwenImage21(prompt, refs, modelAspectRatio);
            case 'machgen-flux2-dev':
                return renderMachgenImage(model, prompt, refs, modelAspectRatio);
            case 'seedream-v5-pro-fal-edit':
                return firstEdit(await editImageWithFalSeedreamV5Pro(prompt, refs.slice(0, 10), { aspectRatio: modelAspectRatio, numOutputs: 1, outputFormat: 'png' }), 'FAL Seedream 5.0 Pro Edit');
            case 'gpt-image-2-fal-edit':
                return firstEdit(await editImageWithFalGptImage2(prompt, refs.slice(0, 8), { aspectRatio: modelAspectRatio, numOutputs: 1 }), 'FAL GPT Image 2 Edit');
            case 'gpt-image-25-flare-fal-edit':
            case 'gpt-image-25-sunburst-fal-edit':
            case 'seedream-v55-fal-edit':
            case 'gpt-image-26-flare-fal-edit':
            case 'gpt-image-26-sunburst-fal-edit':
            case 'flux-3-klein-fal-edit':
            case 'wan-v27-pro-edit-fal':
            case 'nano-banana-2-fal-edit':
            case 'qwen-21-fal-edit':
                return renderAddedImageModel(model, prompt, refs, modelAspectRatio);
            case 'flux-3-fal-edit':
                return firstEdit(await editImageWithFalFlux3(prompt, refs.slice(0, 10), toFlux3Options(modelAspectRatio, imageSize)), 'FAL FLUX.3 Edit');
            case 'krea-3-fal-edit':
                return firstEdit(await editImageWithFalKrea3(prompt, refs.slice(0, 8), { aspectRatio: modelAspectRatio, variant: imageSize === '1K' ? 'jam' : 'berry' }), 'FAL Krea 3 Edit');
            case 'wan-v27-image-pro-replicate':
                return generateImageWithWan27ImagePro(prompt, modelAspectRatio, imageSize, refs);
            case 'wan-v27-pro-fal':
                return firstEdit(await editImageWithFalWanV27Pro(prompt, refs.slice(0, 4), { aspectRatio: modelAspectRatio, numOutputs: 1 }), 'FAL WAN 2.7 Pro Edit');
            case 'draw-things': {
                const [width, height] = sizeForAspect(modelAspectRatio, imageSize);
                return generateImageWithDrawThings({ prompt, width, height, image: refs[0], strength: 0.55 });
            }
            case 'flux-3-klein-local':
            case 'qwen-image-21-local':
            case 'qwen-image-21-turbo-local':
            case 'flux-2-klein-4b-local': {
                const [width, height] = sizeForAspect(modelAspectRatio, imageSize);
                return runLocalModel(model, 'edit', { prompt, width, height, images: refs, enhance: true });
            }
            case 'veo-studio-image':
                return generateVeoStudioImage({ prompt, aspectRatio: modelAspectRatio, images: refs });
            case 'gemini-flash':
            case 'nano-21':
            case 'gemini-pro':
            default:
                return generateImageWithReferences(
                    prompt,
                    refs,
                    undefined,
                    model === 'gemini-pro' ? 'gemini-3-pro-image' : model === 'nano-21' ? GEMINI_NANO_BANANA_21_IMAGE_MODEL : 'gemini-3.1-flash-image',
                    { aspectRatio: modelAspectRatio, imageSize }
                );
        }
    };

    const renderWithOutfitModel = (
        prompt: string,
        refs: Array<{ base64: string; mimeType: string }>,
        modelAspectRatio: ModelAspectRatio,
    ) => renderWithEditModel(resolveOutfitModel(), prompt, refs, modelAspectRatio);

    /** Qwen Image 2.1 on FAL: edits from up to 10 refs, text-to-image without any. */
    const renderQwenImage21 = async (
        prompt: string,
        refs: Array<{ base64: string; mimeType: string }>,
        modelAspectRatio: ModelAspectRatio,
    ): Promise<MediaItem> => {
        const opts = { aspectRatio: modelAspectRatio, imageSize, numOutputs: 1 };
        if (refs.length === 0) return generateImageWithFalQwenImage21(prompt, opts);
        const edited = await editImageWithFalQwenImage21(prompt, refs.slice(0, 10), opts);
        if (!edited.length) throw new Error('FAL Qwen Image 2.1 Edit returned no images.');
        return edited[0];
    };

    /**
     * The image models added from the Make Image page (APP-458), with the calls the page makes. One place for the concept, marketing,
     * storyboard and outfit renders. The edit models and Z-Image Turbo Img2Img need at least one picture.
     */
    const renderAddedImageModel = async (
        model: string,
        prompt: string,
        refs: Array<{ base64: string; mimeType: string }>,
        modelAspectRatio: ModelAspectRatio,
        loraOptions?: { loraUrl?: string; loraScale?: number },
    ): Promise<MediaItem> => {
        const label = referenceModelName(model);
        if (ADDED_IMAGE_MODELS_WITH_REFERENCES.has(model) && refs.length === 0) {
            throw new Error(`${label} needs a base image or at least one reference image.`);
        }
        const firstOf = (items: MediaItem[]) => {
            if (!items.length) throw new Error(`${label} returned no images.`);
            return items[0];
        };
        const gptVariant = model.includes('sunburst') ? 'sunburst' as const : 'flare' as const;
        const gptVersion = model.startsWith('gpt-image-26-') ? '2.6' as const : '2.5' as const;
        switch (model) {
            case 'gen4-turbo':
                return generateImageWithRunwayGen4Turbo(prompt, modelAspectRatio);
            case 'flux-3-klein-fal':
                return generateImageWithFalFlux3Klein(prompt, { aspectRatio: modelAspectRatio });
            case 'flux-3-klein-fal-edit':
                return firstOf(await editImageWithFalFlux3Klein(prompt, refs.slice(0, 10), { aspectRatio: modelAspectRatio }));
            case 'wan-v27-pro-edit-fal':
                return firstOf(await editImageWithFalWanV27Pro(prompt, refs.slice(0, 4), { aspectRatio: modelAspectRatio, numOutputs: 1 }));
            case 'nano-banana-2-fal-edit':
                return firstOf(await editImageWithFalNanoBanana2(prompt, refs, { aspectRatio: modelAspectRatio, resolution: imageSize, numOutputs: 1 }));
            case 'qwen-21-fal-edit':
                return firstOf(await editImageWithFalQwenImage21(prompt, refs.slice(0, 10), { aspectRatio: modelAspectRatio, imageSize: imageSize === '1K' ? '1K' : '2K', numOutputs: 1 }));
            case 'gpt-image-25-flare-fal':
            case 'gpt-image-25-sunburst-fal':
            case 'gpt-image-26-flare-fal':
            case 'gpt-image-26-sunburst-fal':
                return generateImageWithFalGptImage25(prompt, { version: gptVersion, variant: gptVariant, aspectRatio: modelAspectRatio, numOutputs: 1, quality: 'high', outputFormat: 'png' });
            case 'gpt-image-25-flare-fal-edit':
            case 'gpt-image-25-sunburst-fal-edit':
            case 'gpt-image-26-flare-fal-edit':
            case 'gpt-image-26-sunburst-fal-edit':
                return firstOf(await editImageWithFalGptImage25(prompt, refs.slice(0, 16), { version: gptVersion, variant: gptVariant, aspectRatio: modelAspectRatio, numOutputs: 1, quality: 'high', outputFormat: 'png' }));
            case 'seedream-v55-fal':
                return generateImageWithFalSeedreamV5Pro(prompt, { version: '5.5', aspectRatio: modelAspectRatio, resolution: imageSize === '1K' ? '1K' : '2K', outputFormat: 'png' });
            case 'seedream-v55-fal-edit':
                return firstOf(await editImageWithFalSeedreamV5Pro(prompt, refs.slice(0, 10), { version: '5.5', aspectRatio: modelAspectRatio, numOutputs: 1, outputFormat: 'png' }));
            case 'z-turbo-img2img':
                return generateImageWithZTurboImg2Img(prompt, modelAspectRatio, refs[0], loraOptions);
            default:
                throw new Error(`${label} is not one of the models added from the Make Image page.`);
        }
    };

    /** MachGen on the user's key: FLUX.2 dev edits from up to 4 refs, HiDream O1 is text-to-image only. */
    const renderMachgenImage = (
        model: 'machgen-flux2-dev' | 'machgen-hidream-o1',
        prompt: string,
        refs: Array<{ base64: string; mimeType: string }>,
        modelAspectRatio: ModelAspectRatio,
    ): Promise<MediaItem> => generateImageWithMachgen(model === 'machgen-flux2-dev' ? 'FLUX.2-dev' : 'HiDream-O1-Image', prompt, {
        aspectRatio: modelAspectRatio,
        imageSize,
        references: model === 'machgen-flux2-dev' && refs.length > 0 ? refs.slice(0, 4) : undefined,
    });

    /** Draw Things (img2img from the first ref) or a ComfyUI catalog model (edit when refs exist and it can edit). */
    const generateWithLocalImageModel = async (
        model: string,
        prompt: string,
        modelAspectRatio: ModelAspectRatio,
        refs: Array<{ base64: string; mimeType: string }>,
        opts?: { asReference?: boolean },
    ): Promise<MediaItem> => {
        const [width, height] = sizeForAspect(modelAspectRatio, imageSize);
        if (model === 'draw-things') {
            return generateImageWithDrawThings({ prompt, width, height, image: refs[0], strength: refs[0] ? (opts?.asReference ? 1 : 0.55) : undefined });
        }
        const canEdit = Boolean(getLocalModel(model)?.workflows.edit);
        return runLocalModel(model, refs.length > 0 && canEdit ? 'edit' : 't2i', { prompt, width, height, images: canEdit ? refs : undefined, enhance: true });
    };

    /** Angles with the chosen angle model; models without a camera parameter run once per output. */
    const editAngleImages = async (
        prompt: string,
        images: { base64: string; mimeType: string } | Array<{ base64: string; mimeType: string }>,
        opts?: { numOutputs?: number; aspectRatio?: AspectRatioOption }
    ): Promise<MediaItem[]> => {
        const refs = (Array.isArray(images) ? images : [images]).filter((item) => !!item?.base64);
        if (refs.length === 0) throw new Error('Angle generation needs at least one reference image.');
        const model = resolveAngleModel();
        if (model === 'qwen-multiangle' || model === 'qwen-max-fal-edit') await takeSpend(angleModelLabel(model as AngleImageModel));
        if (model === 'qwen-multiangle') return editImageWithQwenMultiAngle(prompt, refs[0], opts);
        if (model === 'qwen-max-fal-edit') return editImageWithFalQwenMultiAngle(prompt, refs, opts);
        const modelAspectRatio = resolveModelAspectRatio(opts?.aspectRatio || referenceAspectRatio);
        const results: MediaItem[] = [];
        for (let index = 0; index < Math.max(1, opts?.numOutputs ?? 1); index++) {
            results.push(await renderWithEditModel(model, prompt, refs, modelAspectRatio));
        }
        return results;
    };

    const { generateMarketingImage } = useMarketingImages({ references, shotPrompts, storyBible, marketingImageModel, imageSize, renderQwenImage21, renderMachgenImage, generateWithLocalImageModel, editMultiAngleImages, seedreamSize, styleReferences, renderAddedImageModel });
    const handleGenerateOutfitGarmentPiece = async (
        characterId: string,
        outfitId: string,
        category: GarmentCategory
    ) => {
        const character = references.find(ref => ref.id === characterId);
        const outfit = character?.outfits?.find(item => item.id === outfitId);
        if (!character || !outfit) return;
        const piece = (outfit.garmentPieces || []).find(item => item.category === category);
        const categoryLabel = getGarmentCategoryLabel(category);
        upsertOutfitGarmentPiece(characterId, outfitId, category, { isGenerating: true });
        try {
            const textPrompt = (piece?.prompt || '').trim();
            const imagePrompt = [
                stylePrompt,
                `Garment category: ${categoryLabel}`,
                textPrompt || `${categoryLabel} for ${character.name}, matching outfit style`,
                outfit.prompt,
                'single garment product shot, full item visible, clear textile details',
                'no human, no model, no mannequin, no body parts, no face, and not worn by a person',
                'isolated garment only, plain white or neutral studio background'
            ].filter(Boolean).join('. ');
            const refs = await resolveImageReferencePayloads(((piece?.referenceUrls || []).filter(Boolean)).slice(0, 4));
            const modelAspectRatio = resolveModelAspectRatio(referenceAspectRatio);
            let pieceImage: MediaItem;
            if (refs.length > 0) {
                pieceImage = await renderWithOutfitModel(imagePrompt, refs, modelAspectRatio);
            } else {
                pieceImage = await generateReferenceImage(imagePrompt, referenceAspectRatio);
            }
            const finalPieceImage = refs.length > 0
                ? await applyCinemascopeCrop(pieceImage, referenceAspectRatio)
                : pieceImage;
            const nextUrls = Array.from(new Set([...(piece?.referenceUrls || []), finalPieceImage.url]));
            upsertOutfitGarmentPiece(characterId, outfitId, category, {
                imageUrl: finalPieceImage.url,
                referenceUrls: nextUrls,
                selectedReferenceIndex: Math.max(0, nextUrls.length - 1),
                isGenerating: false,
            });
        } catch (error) {
            upsertOutfitGarmentPiece(characterId, outfitId, category, { isGenerating: false });
            handleError(error);
        }
    };

    const generateOutfitImage = async (character: ReferenceItem, outfit: CharacterOutfit, outfitPrompt: string) => {
        const referenceUrls = collectOutfitReferenceUrls(character, outfit);
        if (referenceUrls.length === 0) throw new Error('At least one character reference image is required.');
        const referencePayloads = await resolveImageReferencePayloads(referenceUrls);
        if (referencePayloads.length === 0) throw new Error('Could not load character/outfit reference images.');
        const modelAspectRatio = resolveModelAspectRatio(referenceAspectRatio);
        const imageMedia = await renderWithOutfitModel(outfitPrompt, referencePayloads, modelAspectRatio);
        return applyCinemascopeCrop(imageMedia, referenceAspectRatio);
    };

    const handleGenerateCharacterProfile = async (characterId: string) => {
        const character = references.find(ref => ref.id === characterId);
        if (!character) return;
        setIsLoading(`Building profile for ${character.name}...`);
        try {
            const profile = await generateCharacterProfile({
                name: character.name,
                description: character.description || character.prompt,
                script: storyBible.script
            });
            setReferences(prev => prev.map(ref => ref.id === characterId ? { ...ref, ...profile } : ref));
        } catch (e) {
            handleError(e);
        } finally {
            setIsLoading(false);
        }
    };

    const handleGenerateCharacterSwimsuitBase = async (characterId: string) => {
        const character = references.find(ref => ref.id === characterId);
        if (!character) return;
        if (!character.imageUrl) {
            setError('Upload or generate a character image before generating a swimsuit base.');
            return;
        }

        updateCharacterReference(characterId, { isGeneratingSwimsuitBase: true });
        try {
            const modelAspectRatio = resolveModelAspectRatio(referenceAspectRatio);
            const childReference = isLikelyChildReference(character);
            const basePrompt = composeCharacterBaseReferencePrompt(character, { cartoon, includeCamera: false });
            const safetyPrompt = !cartoon && childReference
                ? 'age-appropriate child-safe swimwear only (simple one-piece or rash guard with swim shorts), fully non-sexualized, modest coverage'
                : 'plain studio swimsuit reference outfit, neutral and non-sexualized';
            const finalPrompt = [
                referenceStylePrompt('character'),
                basePrompt,
                safetyPrompt,
                'single character only, no additional people, no props, no scene background elements'
            ].filter(Boolean).join('. ');

            let imageMedia: MediaItem;
            if (childReference) {
                imageMedia = await generateImageWithFalSeedreamV5Lite(finalPrompt, { aspectRatio: modelAspectRatio });
            } else {
                const baseImage = await getBase64FromUrl(character.imageUrl);
                const edited = await editImageWithFalNanoBanana2(finalPrompt, baseImage, {
                    aspectRatio: modelAspectRatio,
                    resolution: imageSize,
                    numOutputs: 1,
                });
                if (!edited.length) {
                    throw new Error('FAL Nano Banana 2 edit returned no images.');
                }
                imageMedia = edited[0];
            }

            const finalImage = await applyCinemascopeCrop(imageMedia, referenceAspectRatio);
            updateCharacterReference(characterId, {
                swimsuitBaseUrl: finalImage.url,
                isGeneratingSwimsuitBase: false,
            });
        } catch (error) {
            updateCharacterReference(characterId, { isGeneratingSwimsuitBase: false });
            handleError(error);
        }
    };

    const inferCharacterOutfitCountFromScript = useCallback((character: ReferenceItem) => {
        const looks = extractCharacterWardrobeMomentsFromScript(character);
        return looks.length > 0 ? looks.length : 1;
    }, [extractCharacterWardrobeMomentsFromScript]);

    const handleGenerateCharacterOutfits = async (characterId: string, options?: { count?: number }) => {
        const character = references.find(ref => ref.id === characterId);
        if (!character) return;
        if (!character.imageUrl) {
            setError('Generate a base character image before creating outfits.');
            return;
        }
        const requestedCount = Math.max(1, Math.min(options?.count ?? 4, 8));
        const wardrobeMoments = extractCharacterWardrobeMomentsFromScript(character);
        const inferredCount = inferCharacterOutfitCountFromScript(character);
        const desiredCount = inferredCount
            ? Math.max(1, Math.min(Math.min(requestedCount, inferredCount), 8))
            : requestedCount;
        // Outfits that are there hold paid pictures and uploaded photos: never swap them without a word (F-0089).
        const oldOutfits = character.outfits ?? [];
        let addToExisting = false;
        if (oldOutfits.length > 0) {
            const answer = await chooseAction(
                `${character.name || 'This character'} already has ${oldOutfits.length} outfit${oldOutfits.length === 1 ? '' : 's'}. Add the new ones, or replace the old ones? A replaced list is copied into the project folder.`,
                { confirmLabel: 'Replace', extraLabel: 'Add', danger: true },
            );
            if (answer === 'cancel') return 'cancelled' as const;
            addToExisting = answer === 'extra';
            if (!addToExisting) await keepReplacedCopy(projectPath, 'outfits', { character: character.name, outfits: oldOutfits });
        }
        setReferences(prev => prev.map(ref => ref.id === characterId ? { ...ref, isGeneratingOutfits: true } : ref));
        try {
            const basePrompt = composeReferencePrompt({ ...character, characterPerspective: 'full_body' }, { includeCamera: false });
            const outfitPlan = await generateCharacterOutfitPlan({
                name: character.name,
                description: character.description || character.prompt,
                basePrompt,
                script: storyBible.script,
                count: desiredCount,
                wardrobeMoments,
            });

            const outfits = outfitPlan.slice(0, desiredCount).map((outfit) => ({
                id: `outfit-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
                name: outfit.name,
                description: outfit.description,
                prompt: outfit.prompt,
                imageUrl: undefined,
                clothingReferenceUrls: [],
                isGenerating: true,
                multiAngleUrls: undefined,
                cameraYaw: 0,
                cameraPitch: 0,
                isGeneratingAngles: false
            }));

            setReferences(prev => prev.map(ref => ref.id === characterId ? { ...ref, outfits: addToExisting ? [...(ref.outfits ?? []), ...outfits] : outfits } : ref));

            for (const outfit of outfits) {
                try {
                    const contextNotes = [
                        character.designNotes ? `Design notes: ${character.designNotes}` : '',
                    ].filter(Boolean).join('. ');
                    const outfitPrompt = buildOutfitRenderPrompt(character, outfit, basePrompt, contextNotes);
                    const imageMedia = await generateOutfitImage(character, outfit, outfitPrompt);
                    updateCharacterOutfit(characterId, outfit.id, { imageUrl: imageMedia.url, isGenerating: false, multiAngleUrls: undefined, multiAngleMeta: undefined });
                } catch (error) {
                    updateCharacterOutfit(characterId, outfit.id, { isGenerating: false });
                    console.error('Outfit generation failed:', error);
                    handleError(error);
                }
            }
        } catch (e) {
            handleError(e);
        } finally {
            setReferences(prev => prev.map(ref => ref.id === characterId ? { ...ref, isGeneratingOutfits: false } : ref));
        }
    };

    const handleRegenerateOutfitImage = async (characterId: string, outfitId: string) => {
        const character = references.find(ref => ref.id === characterId);
        const outfit = character?.outfits?.find(item => item.id === outfitId);
        if (!character || !outfit) return;
        updateCharacterOutfit(characterId, outfitId, { isGenerating: true });
        try {
            const basePrompt = composeReferencePrompt({ ...character, characterPerspective: 'full_body' }, { includeCamera: false });
            const contextNotes = [
                character.designNotes ? `Design notes: ${character.designNotes}` : '',
            ].filter(Boolean).join('. ');
            const outfitPrompt = buildOutfitRenderPrompt(character, outfit, basePrompt, contextNotes);
            const imageMedia = await generateOutfitImage(character, outfit, outfitPrompt);
            updateCharacterOutfit(characterId, outfitId, { imageUrl: imageMedia.url, isGenerating: false, multiAngleUrls: undefined, multiAngleMeta: undefined });
        } catch (error) {
            updateCharacterOutfit(characterId, outfitId, { isGenerating: false });
            console.error('Outfit regeneration failed:', error);
            handleError(error);
        }
    };

    const buildCharacterAnglePrompt = (character: ReferenceItem, angle?: AnglePreset) => {
        if (angle) {
            // Narrative reference prompts may contain co-stars and story events.
            // Turnarounds need the requested subject's appearance, not that scene.
            const appearance = (character.description || '').split(/[.;\n]/)[0].trim();
            const basePrompt = `Subject: ${character.name}. Appearance: ${appearance}. Neutral studio reference on a plain background; no story action or other subjects.`;
            const angleHint = formatCameraAngleHintFromAngles(angle.yaw, angle.pitch);
            const isFaceCloseup = angle.id === 'face-closeup';
            return [
                stylePrompt,
                basePrompt,
                'use the base reference image as strict identity anchor',
                angleHint,
                isFaceCloseup
                    ? 'tight close-up portrait of the face (head and shoulders only), neutral expression, keep facial structure exact'
                    : 'full-body framing, keep full silhouette visible',
                'single still image, keep identity and wardrobe from the input image, same lighting and materials',
                `Isolate only this subject: ${character.name}. Preserve this subject's species and anatomy. Other people or animals in the reference are context only and must not replace the requested subject.`
            ].filter(Boolean).join('. ');
        }
        const basePrompt = composeReferencePrompt(character, { includeCamera: true });
        return [
            stylePrompt,
            basePrompt,
            'multi-angle turntable, consistent character identity, same lighting and materials'
        ].filter(Boolean).join('. ');
    };

    const buildOutfitAnglePrompt = (character: ReferenceItem, outfit: CharacterOutfit) => {
        const basePrompt = composeReferencePrompt(character, { includeCamera: false });
        const yaw = outfit.cameraYaw ?? 0;
        const pitch = outfit.cameraPitch ?? 0;
        const cameraHint = formatCameraAngleHintFromAngles(yaw, pitch);
        return [
            stylePrompt,
            outfit.prompt,
            basePrompt,
            cameraHint,
            'multi-angle turntable, same outfit and character identity, consistent lighting'
        ].filter(Boolean).join('. ');
    };

    const generateAnglesForCharacter = async (character: ReferenceItem, angles?: AnglePreset[]) => {
        if (!character.imageUrl) {
            throw new Error(`Add a base image before generating angles for ${character.name}.`);
        }
        const baseImage = await getBase64FromUrl(character.imageUrl);
        const selectedAngles = (angles && angles.length > 0)
            ? angles
            : CHARACTER_ANGLE_PRESETS.filter((preset) => DEFAULT_CHARACTER_ANGLE_IDS.has(preset.id));
        if (selectedAngles.length > 0) {
            const results: MediaItem[] = [];
            const successfulAngles: AnglePreset[] = [];
            const failedAngles: Array<{ label: string; message: string }> = [];
            for (const angle of selectedAngles) {
                try {
                    const prompt = buildCharacterAnglePrompt(character, angle);
                    const images = await editAngleImages(prompt, baseImage, { numOutputs: 1, aspectRatio: '3:4' });
                    if (images[0]) {
                        results.push(images[0]);
                        successfulAngles.push(angle);
                    }
                } catch (error) {
                    console.error(`Angle generation failed for ${character.name} (${angle.label})`, error);
                    failedAngles.push({ label: angle.label, message: error instanceof Error ? error.message : String(error) });
                }
            }
            if (results.length === 0) {
                const reason = failedAngles[0]?.message;
                throw new Error(reason ? `No angles were generated: ${reason}` : 'No angles were generated. Try a different selection.');
            }
            const cropped = results;
            const finalImage = await finalizeReferenceImage(character, cropped[0], cropped.map(img => img.url));
            const angleUrls = finalImage.multiAngleUrls || cropped.map(img => img.url);
            const angleMeta = buildAngleMetaFromPresets(successfulAngles, angleUrls);
            return { finalImage, angleUrls, angleMeta, askedAngles: selectedAngles.length, failedAngles };
        }
        const prompt = buildCharacterAnglePrompt(character);
        const images = await editAngleImages(prompt, baseImage);
        const cropped = await applyCinemascopeCropToImages(images, referenceAspectRatio);
        const finalImage = await finalizeReferenceImage(character, cropped[0], cropped.map(img => img.url));
        const angleUrls = finalImage.multiAngleUrls || cropped.map(img => img.url);
        const angleMeta = buildAngleMetaFromUrls(angleUrls);
        return { finalImage, angleUrls, angleMeta, askedAngles: 0, failedAngles: [] as Array<{ label: string; message: string }> };
    };

    const [sheetImageModel, setSheetImageModel] = useState<string>(() => localStorage.getItem('character_sheet_model_v1') || DEFAULT_SHEET_MODEL);
    const [clayImageModel, setClayImageModel] = useState<string>(() => localStorage.getItem('creature_clay_model_v1') || DEFAULT_CLAY_MODEL);
    useEffect(() => { try { localStorage.setItem('character_sheet_model_v1', sheetImageModel); } catch { /* ignore */ } }, [sheetImageModel]);
    useEffect(() => { try { localStorage.setItem('creature_clay_model_v1', clayImageModel); } catch { /* ignore */ } }, [clayImageModel]);

    const patchReference = (id: string, updates: Partial<ReferenceItem> | ((ref: ReferenceItem) => Partial<ReferenceItem>)) =>
        setReferences((prev) => prev.map((ref) => (ref.id === id ? { ...ref, ...(typeof updates === 'function' ? updates(ref) : updates) } : ref)));

    /** Three-view sheet: full-body front (face hidden), full-body back, front close-up. Returns the stored URL. */
    const renderCharacterSheet = async (reference: ReferenceItem, modelChoice: string = sheetImageModel): Promise<string> => {
        const firstOutfit = reference.outfits?.[0];
        const prompt = buildCharacterSheetPrompt({
            name: reference.name,
            identity: [reference.prompt || reference.description, reference.consistencyNotes].filter(Boolean).join('. '),
            outfit: resolveBaseReferenceMode(reference, cartoon) === 'outfit' ? (firstOutfit?.description || firstOutfit?.prompt || '') : '',
            locks: reference.consistencyLocks,
            hasBaseImage: Boolean(reference.imageUrl),
        });
        const chosen = modelChoice === 'project' ? referenceImageModel : modelChoice;
        // An edit model needs a picture to edit; without a base image the sheet is drawn from the description.
        const model = (!reference.imageUrl && chosen === DEFAULT_SHEET_MODEL ? DEFAULT_CLAY_MODEL : chosen) as ReferenceImageModel;
        const image = await generateReferenceImage(prompt, '16:9', reference.imageUrl || undefined, model, { keepBaseAsIdentity: true });
        return stabilizeReferenceImageUrl(reference, image.url);
    };

    const handleGenerateCharacterSheet = async (characterId: string) => {
        const reference = references.find((ref) => ref.id === characterId);
        if (!reference) return;
        patchReference(characterId, { isGeneratingSheet: true });
        try {
            const url = await renderCharacterSheet(reference);
            patchReference(characterId, (ref) => ({ isGeneratingSheet: false, characterSheetUrl: url, characterSheetVersions: [...(ref.characterSheetVersions || []), url] }));
        } catch (error) {
            patchReference(characterId, { isGeneratingSheet: false });
            handleError(error);
        }
    };

    /**
     * One creature-workshop step on an explicit creature state (so an agent can chain
     * steps without waiting for React state). Returns the fields that changed.
     */
    const runCreatureStep = async (
        reference: ReferenceItem,
        creature: NonNullable<ReferenceItem['creature']>,
        step: CreatureStep,
        opts?: { materialId?: string },
    ): Promise<Partial<NonNullable<ReferenceItem['creature']>>> => {
        const concept = (creature.concept || reference.prompt || reference.description || reference.name).trim();
        // Soul 2 is the real-photo model; without a Higgsfield key Seedream 5.0 Pro stands in.
        const photoModel = (hasHiggsfieldApiKey() ? 'soul-2-hf' : DEFAULT_CLAY_MODEL) as ReferenceImageModel;
        const clayModel = (clayImageModel === 'project'
            ? referenceImageModel
            : clayImageModel === 'soul-2-hf' && !hasHiggsfieldApiKey() ? DEFAULT_CLAY_MODEL : clayImageModel) as ReferenceImageModel;
        if (step === 'clay' || step === 'claySheet') {
            const prompt = step === 'clay' ? buildClaySculptPrompt(concept, creature.shapeDetails) : buildClaySheetPrompt(concept, creature.shapeDetails);
            const image = await generateReferenceImage(prompt, step === 'clay' ? '3:4' : '16:9', undefined, clayModel);
            const url = await stabilizeReferenceImageUrl(reference, image.url);
            return step === 'clay' ? { clayUrl: url } : { claySheetUrl: url };
        }
        if (step === 'face') {
            const prompt = buildCreatureFacePrompt(creature.faceSource || `a real animal whose face suits ${concept}`, concept);
            const image = await generateReferenceImage(prompt, '1:1', undefined, photoModel);
            return { faceUrl: await stabilizeReferenceImageUrl(reference, image.url) };
        }
        if (step === 'material') {
            const material = (creature.materials || []).find((item) => item.id === opts?.materialId);
            if (!material) throw new Error('No such material on this creature.');
            const image = await generateReferenceImage(buildMaterialSwatchPrompt(material.material || material.part), '1:1', undefined, photoModel);
            const url = await stabilizeReferenceImageUrl(reference, image.url);
            return { materials: (creature.materials || []).map((item) => (item.id === material.id ? { ...item, url } : item)) };
        }
        const shapeUrl = creature.claySheetUrl || creature.clayUrl;
        if (!shapeUrl) throw new Error(`Sculpt or upload the clay for ${reference.name} first.`);
        const hasFace = Boolean(creature.faceUrl);
        // Seedream takes at most 10 images: clay, face, then as many swatches as fit.
        const materials = (creature.materials || []).filter((item) => item.url).slice(0, hasFace ? 8 : 9);
        const urls = [shapeUrl, ...(hasFace ? [creature.faceUrl!] : []), ...materials.map((item) => item.url!)];
        const refs = await Promise.all(urls.map((url) => getBase64FromUrl(url)));
        const prompt = buildCreatureCombinePrompt({
            concept,
            shapeDetails: creature.shapeDetails,
            claySheet: Boolean(creature.claySheetUrl),
            hasFace,
            faceSource: creature.faceSource,
            bodyCovering: creature.bodyCovering,
            materials,
            extraParts: creature.extraParts,
            photoStyle: creature.photoStyle,
        });
        await takeSpend(referenceModelName('seedream-v5-pro-fal-edit'));
        const [image] = await editImageWithFalSeedreamV5Pro(prompt, refs, { aspectRatio: creature.claySheetUrl ? '16:9' : '3:4', numOutputs: 1, outputFormat: 'png' });
        if (!image) throw new Error('Seedream 5.0 Pro returned no image.');
        return { finalUrl: await stabilizeReferenceImageUrl(reference, image.url) };
    };

    const handleCreatureStep = async (characterId: string, step: CreatureStep, opts?: { materialId?: string }) => {
        const reference = references.find((ref) => ref.id === characterId);
        if (!reference) return;
        patchReference(characterId, { creatureBusyStep: step === 'material' ? `material:${opts?.materialId}` : step });
        try {
            const updates = await runCreatureStep(reference, reference.creature || {}, step, opts);
            patchReference(characterId, (ref) => ({
                creature: {
                    ...(ref.creature || {}),
                    ...updates,
                    // Keep text edits made while the step ran; take only the new swatch URL.
                    ...(updates.materials ? { materials: (ref.creature?.materials || []).map((item) => ({ ...item, url: updates.materials!.find((m) => m.id === item.id)?.url ?? item.url })) } : {}),
                },
            }));
        } catch (error) {
            handleError(error);
        } finally {
            patchReference(characterId, { creatureBusyStep: null });
        }
    };

    const handleGenerateCharacterAngles = async (
        characterId: string,
        options?: { angles?: AnglePreset[]; replaceAngleIds?: string[] }
    ) => {
        const character = references.find(ref => ref.id === characterId);
        if (!character) return;
        setReferences(prev => prev.map(ref => ref.id === characterId ? { ...ref, isGeneratingAngles: true } : ref));
        if (isProtected(character)) { setError(lockedMessage(character)); return; }
        try {
            const replaceIds = options?.replaceAngleIds?.filter(Boolean) || [];
            if (replaceIds.length > 0) {
                const existingMeta = getReferenceAngleMeta(character);
                if (existingMeta.length === 0) {
                    const { finalImage, angleMeta } = await generateAnglesForCharacter(character, options?.angles);
                    setReferences(prev => prev.map(ref => ref.id === characterId ? {
                        ...ref,
                        ...applyReferenceVersion(ref, ref.imageUrl || finalImage.imageUrl, finalImage.multiAngleUrls, referenceModelLabel, angleMeta),
                        isGeneratingAngles: false
                    } : ref));
                    return;
                }
                const fallbackAngles = existingMeta
                    .filter((meta) => replaceIds.includes(meta.id))
                    .map((meta) => ({
                        id: meta.angleId || meta.id,
                        label: meta.label || 'Angle',
                        yaw: typeof meta.yaw === 'number' ? meta.yaw : 0,
                        pitch: typeof meta.pitch === 'number' ? meta.pitch : 0,
                    }));
                const { angleMeta } = await generateAnglesForCharacter(character, options?.angles || fallbackAngles);
                const existingById = new Map(existingMeta.map((meta) => [meta.id, meta]));
                const replacementMap = new Map<string, AngleMetadata>();
                angleMeta.forEach((replacement) => {
                    const id = replacement.id;
                    if (!replaceIds.includes(id)) return;
                    const existing = existingById.get(id);
                    replacementMap.set(id, {
                        ...replacement,
                        id,
                        label: existing?.label ?? replacement.label,
                    });
                });
                const mergedMeta = existingMeta.map((meta) => replacementMap.get(meta.id) || meta);
                const mergedUrls = mergedMeta.map((meta) => meta.url);
                let nextImageUrl = character.imageUrl || null;
                if (character.imageUrl) {
                    const replacedId = replaceIds.find((id) => existingById.get(id)?.url === character.imageUrl);
                    const replacement = replacedId ? replacementMap.get(replacedId) : undefined;
                    if (replacement?.url) {
                        nextImageUrl = replacement.url;
                    }
                }
                setReferences(prev => prev.map(ref => ref.id === characterId ? {
                    ...ref,
                    ...applyReferenceVersion(ref, nextImageUrl, mergedUrls, referenceModelLabel, mergedMeta),
                    isGeneratingAngles: false
                } : ref));
                return;
            }
            const { finalImage, angleMeta } = await generateAnglesForCharacter(character, options?.angles);
            setReferences(prev => prev.map(ref => ref.id === characterId ? {
                ...ref,
                ...applyReferenceVersion(ref, ref.imageUrl || finalImage.imageUrl, finalImage.multiAngleUrls, referenceModelLabel, angleMeta),
                isGeneratingAngles: false
            } : ref));
        } catch (error) {
            setReferences(prev => prev.map(ref => ref.id === characterId ? { ...ref, isGeneratingAngles: false } : ref));
            handleError(error);
        }
    };

    /** One picture for a character sheet's Look tab. Returns its url; the sheet stores it. Throws a plain message when it cannot. */
    const handleMakeSheetPicture = async (characterId: string, spec: SheetPictureSpec): Promise<string> => {
        const character = references.find(ref => ref.id === characterId);
        if (!character) throw new Error('This character is no longer in the project.');
        if (spec.kind === 'swatch') {
            const prompt = buildSwatchPrompt({ material: spec.label, style: stylePrompt });
            const image = await generateReferenceImage(prompt, '1:1', undefined, undefined, { objectPicture: true });
            return image.url;
        }
        if (!character.imageUrl) throw new Error('Make the base picture first: this sheet works from it.');
        const base = { name: character.name, description: character.description, style: stylePrompt };
        const prompt = spec.kind === 'turnaround' ? buildTurnaroundPrompt({ ...base, view: spec.view })
            : spec.kind === 'expression' ? buildExpressionPrompt({ ...base, expression: spec.label })
                : spec.kind === 'pose' ? buildPosePrompt({ ...base, pose: spec.label })
                : buildScaleReferencePrompt({ ...base, note: character.scaleReferenceNote });
        const baseImage = await getBase64FromUrl(character.imageUrl);
        const images = await editAngleImages(prompt, baseImage, { numOutputs: 1, aspectRatio: spec.kind === 'expression' ? '1:1' : '3:4' });
        if (!images[0]?.url) throw new Error('The model returned no picture. Try again.');
        return images[0].url;
    };

    const handleGenerateOutfitAngles = async (characterId: string, outfitId: string) => {
        const character = references.find(ref => ref.id === characterId);
        const outfit = character?.outfits?.find(item => item.id === outfitId);
        if (!character || !outfit) return;
        if (!outfit.imageUrl) {
            setError('Generate an outfit image before creating angles.');
            return;
        }
        updateCharacterOutfit(characterId, outfitId, { isGeneratingAngles: true });
        try {
            const baseImage = await getBase64FromUrl(outfit.imageUrl);
            const prompt = buildOutfitAnglePrompt(character, outfit);
            const images = await editAngleImages(prompt, baseImage);
            const cropped = await applyCinemascopeCropToImages(images, referenceAspectRatio);
            updateCharacterOutfit(characterId, outfitId, {
                imageUrl: cropped[0].url,
                multiAngleUrls: cropped.map(img => img.url),
                multiAngleMeta: buildAngleMetaFromUrls(cropped.map(img => img.url)),
                isGeneratingAngles: false
            });
        } catch (error) {
            updateCharacterOutfit(characterId, outfitId, { isGeneratingAngles: false });
            handleError(error);
        }
    };

    const handleGenerateSceneWallOutfits = async () => {
        const characters = references.filter((ref) => ref.type === 'character');
        // Like Generate All Outfits: a character that has outfits is left as it is.
        const ready = characters.filter((ref) => Boolean(ref.imageUrl));
        const withBaseImages = ready.filter((ref) => !ref.outfits?.length);
        if (ready.length === 0) {
            setError('Generate at least one character base image before running outfit generation.');
            return;
        }
        if (withBaseImages.length === 0) {
            notify('Every character with a base picture already has outfits. Use Generate Outfits on a character to add or replace them.');
            onBuildSceneWallFromContext?.();
            return;
        }
        setIsLoading(`Generating outfits for ${withBaseImages.length} character(s)...`);
        try {
            for (const character of withBaseImages) {
                await handleGenerateCharacterOutfits(character.id);
            }
            onBuildSceneWallFromContext?.();
        } catch (e) {
            handleError(e);
        } finally {
            setIsLoading(false);
        }
    };

    const handleGenerateAllCharacterAngles = async () => {
        const characters = references.filter(ref => ref.type === 'character');
        if (characters.length === 0) {
            setError('No characters available to generate angles.');
            return;
        }
        const requiredAngles = CHARACTER_ANGLE_PRESETS.filter((preset) => DEFAULT_CHARACTER_ANGLE_IDS.has(preset.id));
        setIsLoading('Generating required character angles (left/right/back/face close-up)...');
        // A failure used to go only to the console, so a character without angles looked skipped (APP-934).
        const reports: AngleRunReport[] = [];
        for (const character of characters) {
            if (!character.imageUrl) continue;
            try {
                setReferences(prev => prev.map(ref => ref.id === character.id ? { ...ref, isGeneratingAngles: true } : ref));
                const { finalImage, angleMeta, askedAngles, failedAngles } = await generateAnglesForCharacter(character, requiredAngles);
                reports.push({ name: character.name, asked: askedAngles, failed: failedAngles });
                setReferences(prev => prev.map(ref => ref.id === character.id ? {
                    ...ref,
                    ...applyReferenceVersion(ref, ref.imageUrl || finalImage.imageUrl, finalImage.multiAngleUrls, referenceModelLabel, angleMeta),
                    isGeneratingAngles: false
                } : ref));
            } catch (error) {
                setReferences(prev => prev.map(ref => ref.id === character.id ? { ...ref, isGeneratingAngles: false } : ref));
                console.error(`Angle generation failed for ${character.name}`, error);
                reports.push({ name: character.name, asked: requiredAngles.length, failed: [], error: error instanceof Error ? error.message : String(error) });
            }
        }
        setIsLoading(false);
        const notice = describeAngleFailures(reports);
        if (notice) setError(notice);
    };

    // "Generate All" for the other character tabs. Each one only fills what is missing, so a second
    // click never replaces work that is already there.
    const characterReferences = references.filter((ref) => ref.type === 'character' && !ref.voiceOnly);
    const charactersMissingBase = characterReferences.filter((ref) => !ref.imageUrl);
    const charactersMissingOutfits = characterReferences.filter((ref) => ref.imageUrl && !(ref.outfits && ref.outfits.length > 0));
    const charactersMissingAges = characterReferences.filter((ref) => ref.imageUrl && (ref.ageVariants || []).some((variant) => !variant.imageUrl && !variant.isGenerating));
    const missingAgeCount = charactersMissingAges.reduce((sum, ref) => sum + (ref.ageVariants || []).filter((variant) => !variant.imageUrl && !variant.isGenerating).length, 0);

    const handleGenerateAllCharacterBases = async () => {
        if (charactersMissingBase.length === 0) return;
        const result = await generateAllConceptsInternal(characterReferences);
        if (result?.error) setError(result.error);
    };

    const handleGenerateAllCharacterOutfits = async () => {
        if (charactersMissingOutfits.length === 0) return;
        setIsLoading(`Generating outfits for ${charactersMissingOutfits.length} character(s)...`);
        try {
            for (const character of charactersMissingOutfits) {
                await handleGenerateCharacterOutfits(character.id);
            }
        } catch (e) {
            handleError(e);
        } finally {
            setIsLoading(false);
        }
    };

    const handleGenerateAllCharacterAges = async () => {
        if (charactersMissingAges.length === 0) return;
        setIsLoading(`Generating ${missingAgeCount} age variant(s)...`);
        try {
            for (const character of charactersMissingAges) {
                await generateAllAgeVariants(character.id);
            }
        } catch (e) {
            handleError(e);
        } finally {
            setIsLoading(false);
        }
    };

    return { updateCharacterOutfit, updateCharacterReference, updateReferenceItem, AGE_PRESETS, addAgeVariant, removeAgeVariant, generateAgeVariant, generateAllAgeVariants, ensureReferencePrompt, updateReferenceFields, regenerateReferenceImage, buildEnvironment3d, handleBuildEnvironment3d, askAgentToBuildEnvironment, handleGenerateEnvironmentWorld, normalizeCoverageZoneLabel, toggleEnvironmentCoverageZone, addCustomEnvironmentCoverageZone, generateAndStoreReferenceAngles, handleGenerateReferenceAngles, handleGenerateAllReferenceAngles, fileToDataUrl, appendOutfitReferenceFiles, removeOutfitReference, upsertOutfitGarmentPiece, appendGarmentPieceReferenceFiles, removeGarmentPieceReference, setGarmentPieceSelectedReference, buildOutfitRenderPrompt, outfitImageModel, setOutfitImageModel, resolveOutfitModel, angleImageModel, setAngleImageModel, resolveAngleModel, angleSameLabel, environment3dEngine, setEnvironment3dEngine, sameAsImageModelLabel, renderQwenImage21, renderAddedImageModel, renderMachgenImage, generateWithLocalImageModel, editAngleImages, generateMarketingImage, handleGenerateOutfitGarmentPiece, generateOutfitImage, handleGenerateCharacterProfile, handleGenerateCharacterSwimsuitBase, handleGenerateCharacterOutfits, handleRegenerateOutfitImage, sheetImageModel, setSheetImageModel, clayImageModel, setClayImageModel, renderCharacterSheet, handleGenerateCharacterSheet, runCreatureStep, handleCreatureStep, handleGenerateCharacterAngles, handleMakeSheetPicture, handleGenerateOutfitAngles, handleGenerateSceneWallOutfits, handleGenerateAllCharacterAngles, charactersMissingBase, charactersMissingOutfits, missingAgeCount, handleGenerateAllCharacterBases, handleGenerateAllCharacterOutfits, handleGenerateAllCharacterAges };
}
