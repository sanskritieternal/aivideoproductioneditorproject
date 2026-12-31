// Extracted from ProjectHubWorkspace.tsx (audit A-007, L-19): drawing the marketing pictures (poster, thumbnail and so on) of the Marketing step. Moved as written, no behaviour change.
import { buildExtraAssetPrompt } from '../../data/extraAssetTypes';
import { takeSpend } from '../../services/spendGuard';
import { referenceModelName } from './modelCatalogs';
import { CUSTOM_ENDPOINT_PREFIX } from '../../services/customEndpoints';
import { generateWithEndpoint } from '../../services/endpointGenerate';
import { endpointImageInput } from '../../services/endpointPages';
import { generateImageWithFalGrokImagine, editImageWithFalWanV27Pro, generateImageWithFalWanV27Pro, editImageWithFalNanoBanana2, generateImageWithFalNanoBanana2, generateImageWithFalQwenImageMax, generateImageWithFalSeedreamV5Lite, editImageWithFalGptImage2, generateImageWithFalGptImage2, editImageWithFalSeedreamV5Pro, generateImageWithFalSeedreamV5Pro, generateImageWithFalKrea2, generateImageWithFalIdeogramV4, editImageWithFalKrea3, generateImageWithFalKrea3, editImageWithFalFlux3, toFlux3Options, generateImageWithFalFlux3 } from '../../services/falAiService';
import { generateImageWithNanoBanana3, generateImageWithReferences, generateImageWithGemini3Pro, GEMINI_NANO_BANANA_21_IMAGE_MODEL, generateImageWithNano } from '../../services/geminiService';
import { isReplicateGoogleProvider } from '../../services/googleModelProvider';
import { marketingShape, isOffShape, COMMON_MODEL_RATIOS } from '../../services/marketingShape';
import { generateImageWithNanoBananaPro, generateImageWithGemini3ProReplicateOnly, generateImageWithWan27ImagePro, editImageWithFireRed, generateImageWithZImage, generateImageWithQwenImage, editImageWithQwen, generateImageWithZTurbo, generateImageWithFlux, generateImageWithFluxKlein, generateImageWithFlux2Turbo, generateImageWithGptImage15, generateImageWithSeedreamReferences, generateImageWithSeedream } from '../../services/replicateService';
import { generateVeoStudioImage } from '../../services/veoStudioImage';
import { veoStudioAspectRatios } from '../../services/veoStudioOnline';
import { generateImageWithGrok } from '../../services/xaiService';
import { ExtraAsset, MediaItem, ReferenceItem, ShotPrompt, StoryBible, type StyleReference } from '../../types';
import { getBase64FromUrl } from '../../utils/helpers';
import { cropImageToAspectRatio, type AspectRatioOption, type ModelAspectRatio, applyCinemascopeCrop } from './aspectRatio';
import { isLocalImageModel, ADDED_IMAGE_MODELS, type MarketingImageModel } from './modelCatalogs';

export type UseMarketingImagesInputs = {
    references: ReferenceItem[];
    shotPrompts: ShotPrompt[];
    storyBible: StoryBible;
    marketingImageModel: MarketingImageModel;
    imageSize: '1K' | '2K' | '4K';
    renderQwenImage21: (prompt: string, refs: Array<{ base64: string; mimeType: string; }>, modelAspectRatio: ModelAspectRatio) => Promise<MediaItem>;
    renderMachgenImage: (model: 'machgen-flux2-dev' | 'machgen-hidream-o1', prompt: string, refs: Array<{ base64: string; mimeType: string; }>, modelAspectRatio: ModelAspectRatio) => Promise<MediaItem>;
    generateWithLocalImageModel: (model: string, prompt: string, modelAspectRatio: ModelAspectRatio, refs: Array<{ base64: string; mimeType: string; }>, opts?: { asReference?: boolean; }) => Promise<MediaItem>;
    editMultiAngleImages: (prompt: string, baseImage: { base64: string; mimeType: string; } | Array<{ base64: string; mimeType: string; }>, opts?: { numOutputs?: number; }) => Promise<MediaItem[]>;
    seedreamSize: '2K' | '4K';
    styleReferences: StyleReference[];
    renderAddedImageModel: (model: string, prompt: string, refs: Array<{ base64: string; mimeType: string; }>, modelAspectRatio: ModelAspectRatio, loraOptions?: { loraUrl?: string; loraScale?: number; }) => Promise<MediaItem>;
};

export function useMarketingImages({ references, shotPrompts, storyBible, marketingImageModel, imageSize, renderQwenImage21, renderMachgenImage, generateWithLocalImageModel, editMultiAngleImages, seedreamSize, styleReferences, renderAddedImageModel }: UseMarketingImagesInputs) {
    const gatherMarketingReferences = async (asset: ExtraAsset) => {
        const maxCharacterRefs = 3;
        const maxEnvironmentRefs = 1;
        const maxStoryboardRefs = 1;
        const refs: { base64: string; mimeType: string }[] = [];

        const linkedRefs = asset.linkedConceptIds?.length
            ? references.filter(ref => asset.linkedConceptIds?.includes(ref.id))
            : references;

        const characterRefs = linkedRefs.filter(ref => ref.type === 'character' && ref.imageUrl).slice(0, maxCharacterRefs);
        const environmentRefs = linkedRefs.filter(ref => ref.type === 'environment' && ref.imageUrl).slice(0, maxEnvironmentRefs);

        const linkedShots = asset.linkedShotNumbers?.length
            ? shotPrompts.filter(shot => asset.linkedShotNumbers?.includes(shot.shot))
            : shotPrompts;
        const storyboardRefs = linkedShots
            .filter(shot => shot.imageUrl)
            .slice(0, maxStoryboardRefs);

        for (const ref of [...characterRefs, ...environmentRefs]) {
            if (!ref.imageUrl) continue;
            refs.push(await getBase64FromUrl(ref.imageUrl));
        }
        for (const shot of storyboardRefs) {
            if (!shot.imageUrl) continue;
            refs.push(await getBase64FromUrl(shot.imageUrl));
        }

        const characterNames = characterRefs.map(ref => ref.name);
        const environmentNames = environmentRefs.map(ref => ref.name);
        const storyboardNotes = storyboardRefs.map(shot => `Shot ${shot.shot}${shot.description ? `: ${shot.description}` : ''}`);

        return {
            refs,
            characterNames,
            environmentNames,
            storyboardNotes,
        };
    };

    /** Makes the picture, then trims it to the exact shape picked when the model could only give a near one (APP-734). */
    const generateMarketingImage = async (asset: ExtraAsset): Promise<MediaItem> => {
        // Held to the spending limits and counted, like every other picture (audit F-0088).
        await takeSpend(referenceModelName(marketingImageModel));
        const image = await generateMarketingImageRaw(asset);
        const target = marketingShape(asset.aspectRatio).number;
        try {
            const bitmap = await createImageBitmap(await (await fetch(image.url)).blob());
            const off = isOffShape(bitmap.width, bitmap.height, target);
            bitmap.close();
            return off ? { ...image, url: await cropImageToAspectRatio(image.url, target) } : image;
        } catch {
            return image;
        }
    };

    const generateMarketingImageRaw = async (asset: ExtraAsset): Promise<MediaItem> => {
        const { refs, characterNames, environmentNames, storyboardNotes } = await gatherMarketingReferences(asset);
        const contextLines: string[] = [];
        if (characterNames.length > 0) {
            contextLines.push(`Primary characters: ${characterNames.join(', ')}`);
        }
        if (environmentNames.length > 0) {
            contextLines.push(`Primary environment: ${environmentNames.join(', ')}`);
        }
        if (storyboardNotes.length > 0) {
            contextLines.push(`Storyboard reference: ${storyboardNotes.join(' | ')}`);
        }

        const prompt = buildExtraAssetPrompt(asset, {
            projectTitle: storyBible.title,
            logline: storyBible.logline,
            style: storyBible.selectedStyle,
            linkedCharacterNames: references
                .filter(r => asset.linkedConceptIds?.includes(r.id))
                .map(r => r.name),
        });
        const enrichedPrompt = contextLines.length > 0
            ? `${prompt}\n\nContext:\n${contextLines.map(line => `- ${line}`).join('\n')}\n\nUse the reference images to match characters, wardrobe, environment, and mood.`
            : prompt;
        // APP-734: the asset keeps its shape as a preset id ("square-1x1") or a ratio; ask the model for a ratio it offers.
        const shape = marketingShape(asset.aspectRatio, marketingImageModel === 'veo-studio-image' ? veoStudioAspectRatios('image') : COMMON_MODEL_RATIOS);
        const aspectRatio = shape.ratio as AspectRatioOption;
        const modelAspectRatio = shape.model as ModelAspectRatio;
        const baseImageUrl = asset.imageUrl || undefined;

        if (marketingImageModel.startsWith(CUSTOM_ENDPOINT_PREFIX)) {
            return applyCinemascopeCrop(await generateWithEndpoint(marketingImageModel, 'image', endpointImageInput(marketingImageModel, { prompt: enrichedPrompt, aspectRatio: modelAspectRatio, references: refs })), aspectRatio);
        }
        if (marketingImageModel === 'veo-studio-image') {
            const portraitPoster = String(aspectRatio) === '2:3';
            const image = await generateVeoStudioImage({ prompt: enrichedPrompt, aspectRatio: portraitPoster ? '3:4' : modelAspectRatio, images: refs });
            if (portraitPoster) return { ...image, url: await cropImageToAspectRatio(image.url, 2 / 3) };
            return applyCinemascopeCrop(image, aspectRatio);
        }
        if (marketingImageModel === 'nano-banana-pro') {
            return generateImageWithNanoBananaPro(enrichedPrompt, modelAspectRatio, imageSize, refs);
        }

        if (marketingImageModel === 'imagen') {
            return generateImageWithNanoBanana3(enrichedPrompt, modelAspectRatio);
        }

        if (marketingImageModel === 'gemini-pro') {
            if (isReplicateGoogleProvider()) {
                return generateImageWithGemini3ProReplicateOnly(enrichedPrompt, modelAspectRatio, imageSize, refs);
            }
            if (refs.length > 0) {
                return generateImageWithReferences(
                    enrichedPrompt,
                    refs,
                    undefined,
                    'gemini-3-pro-image',
                    { aspectRatio: modelAspectRatio, imageSize }
                );
            }
            return generateImageWithGemini3Pro(enrichedPrompt, modelAspectRatio, imageSize);
        }

        if (marketingImageModel === 'grok-image') {
            return generateImageWithGrok(enrichedPrompt);
        }

        if (marketingImageModel === 'grok-image-fal') {
            return generateImageWithFalGrokImagine(enrichedPrompt, { aspectRatio: modelAspectRatio });
        }

        if (marketingImageModel === 'wan-v27-image-pro-replicate') {
            return generateImageWithWan27ImagePro(
                enrichedPrompt,
                modelAspectRatio,
                imageSize,
                refs.length > 0 ? refs : undefined
            );
        }

        if (marketingImageModel === 'wan-v27-pro-fal') {
            if (refs.length > 0) {
                const edited = await editImageWithFalWanV27Pro(enrichedPrompt, refs.slice(0, 4), {
                    aspectRatio: modelAspectRatio,
                    numOutputs: 1,
                });
                if (!edited.length) {
                    throw new Error('FAL WAN 2.7 Pro Edit returned no images.');
                }
                return edited[0];
            }
            return generateImageWithFalWanV27Pro(enrichedPrompt, { aspectRatio: modelAspectRatio });
        }

        if (marketingImageModel === 'nano-banana-2-fal' || marketingImageModel === 'nano-banana-21-fal') {
            const version = marketingImageModel === 'nano-banana-21-fal' ? '2.1' : '2';
            if (refs.length > 0) {
                const edited = await editImageWithFalNanoBanana2(enrichedPrompt, refs, {
                    aspectRatio: modelAspectRatio,
                    resolution: imageSize,
                    numOutputs: 1,
                    version,
                });
                if (!edited.length) {
                    throw new Error(`FAL Nano Banana ${version} Edit returned no images.`);
                }
                return edited[0];
            }
            return generateImageWithFalNanoBanana2(enrichedPrompt, {
                aspectRatio: modelAspectRatio,
                resolution: imageSize,
                version,
            });
        }

        if (marketingImageModel === 'firered') {
            const fireRedInputs = baseImageUrl
                ? [await getBase64FromUrl(baseImageUrl), ...refs]
                : refs;
            if (fireRedInputs.length === 0) {
                throw new Error('FireRed Edit requires a base image or at least one linked reference image.');
            }
            return editImageWithFireRed(enrichedPrompt, fireRedInputs, { aspectRatio: modelAspectRatio });
        }

        if (marketingImageModel === 'z-image') {
            return generateImageWithZImage(enrichedPrompt, modelAspectRatio);
        }

        if (marketingImageModel === 'qwen-21-fal') {
            return renderQwenImage21(enrichedPrompt, refs, modelAspectRatio);
        }

        if (marketingImageModel === 'machgen-flux2-dev' || marketingImageModel === 'machgen-hidream-o1') {
            return renderMachgenImage(marketingImageModel, enrichedPrompt, refs, modelAspectRatio);
        }

        if (isLocalImageModel(marketingImageModel)) {
            const baseRef = baseImageUrl ? [await getBase64FromUrl(baseImageUrl)] : [];
            return generateWithLocalImageModel(marketingImageModel, enrichedPrompt, modelAspectRatio, baseRef);
        }

        if (marketingImageModel === 'gemini-flash' || marketingImageModel === 'nano-21') {
            const nanoModel = marketingImageModel === 'nano-21' ? GEMINI_NANO_BANANA_21_IMAGE_MODEL : 'gemini-3.1-flash-image';
            if (refs.length > 0) {
                return generateImageWithReferences(
                    enrichedPrompt,
                    refs,
                    undefined,
                    nanoModel,
                    { aspectRatio: modelAspectRatio, imageSize }
                );
            }
            return generateImageWithNano(enrichedPrompt, { aspectRatio: modelAspectRatio, imageSize, model: nanoModel });
        }

        if (marketingImageModel === 'qwen-2512') {
            const baseImage = baseImageUrl ? await getBase64FromUrl(baseImageUrl) : undefined;
            return generateImageWithQwenImage(enrichedPrompt, modelAspectRatio, baseImage);
        }

        if (marketingImageModel === 'qwen-max-fal-t2i') {
            return generateImageWithFalQwenImageMax(enrichedPrompt, { aspectRatio: modelAspectRatio });
        }

        if (marketingImageModel === 'qwen-multiangle') {
            if (!baseImageUrl) {
                throw new Error('Qwen Multi-Angle requires a base image. Upload an image first.');
            }
            const baseImage = await getBase64FromUrl(baseImageUrl);
            const images = await editMultiAngleImages(prompt, baseImage);
            return images[0];
        }

        if (marketingImageModel === 'qwen-max-fal-edit') {
            if (!baseImageUrl) {
                throw new Error('Qwen Image Max Edit (FAL) requires a base image. Upload an image first.');
            }
            const baseImage = await getBase64FromUrl(baseImageUrl);
            const images = await editMultiAngleImages(prompt, baseImage);
            return images[0];
        }

        if (marketingImageModel === 'qwen-2511') {
            if (!baseImageUrl) {
                throw new Error('Qwen 2511 requires a base image. Upload an image first.');
            }
            const baseImage = await getBase64FromUrl(baseImageUrl);
            return editImageWithQwen(enrichedPrompt, baseImage, { aspectRatio: modelAspectRatio });
        }

        if (marketingImageModel === 'z-turbo') {
            return generateImageWithZTurbo(enrichedPrompt, modelAspectRatio);
        }

        if (marketingImageModel === 'flux-pro') {
            return generateImageWithFlux(enrichedPrompt, modelAspectRatio);
        }

        if (marketingImageModel === 'flux-2-klein') {
            const baseImage = baseImageUrl ? await getBase64FromUrl(baseImageUrl) : undefined;
            return generateImageWithFluxKlein(enrichedPrompt, modelAspectRatio, baseImage);
        }

        if (marketingImageModel === 'flux-2-turbo') {
            const baseImage = baseImageUrl ? await getBase64FromUrl(baseImageUrl) : undefined;
            return generateImageWithFlux2Turbo(enrichedPrompt, modelAspectRatio, baseImage);
        }

        if (marketingImageModel === 'gpt-image-1-5') {
            return generateImageWithGptImage15(enrichedPrompt, modelAspectRatio);
        }

        if (marketingImageModel === 'seedream-v5-lite-fal') {
            return generateImageWithFalSeedreamV5Lite(enrichedPrompt, { aspectRatio: modelAspectRatio });
        }

        if (marketingImageModel === 'seedream') {
            if (refs.length > 0) {
                return generateImageWithSeedreamReferences(enrichedPrompt, refs, modelAspectRatio, seedreamSize);
            }
            return generateImageWithSeedream(enrichedPrompt, modelAspectRatio, seedreamSize);
        }

        if (marketingImageModel === 'gpt-image-2-fal-edit' || marketingImageModel === 'gpt-image-2-fal') {
            if (marketingImageModel === 'gpt-image-2-fal-edit' && refs.length > 0) {
                const edited = await editImageWithFalGptImage2(enrichedPrompt, refs.slice(0, 4), {
                    aspectRatio: modelAspectRatio,
                    numOutputs: 1,
                    quality: 'high',
                    outputFormat: 'png',
                });
                if (!edited.length) {
                    throw new Error('FAL GPT Image 2 Edit returned no images.');
                }
                return edited[0];
            }
            return generateImageWithFalGptImage2(enrichedPrompt, {
                aspectRatio: modelAspectRatio,
                numOutputs: 1,
                quality: 'high',
                outputFormat: 'png',
            });
        }

        if (marketingImageModel === 'seedream-v5-pro-fal' || marketingImageModel === 'seedream-v5-pro-fal-edit') {
            if (marketingImageModel === 'seedream-v5-pro-fal-edit' && refs.length > 0) {
                const edited = await editImageWithFalSeedreamV5Pro(enrichedPrompt, refs.slice(0, 10), { aspectRatio: modelAspectRatio, numOutputs: 1, outputFormat: 'png' });
                if (!edited.length) {
                    throw new Error('FAL Seedream 5.0 Pro Edit returned no images.');
                }
                return edited[0];
            }
            return generateImageWithFalSeedreamV5Pro(enrichedPrompt, { aspectRatio: modelAspectRatio, resolution: imageSize === '1K' ? '1K' : '2K', outputFormat: 'png' });
        }

        if (marketingImageModel === 'krea-2-large-fal' || marketingImageModel === 'krea-2-turbo-fal') {
            return generateImageWithFalKrea2(enrichedPrompt, {
                variant: marketingImageModel === 'krea-2-large-fal' ? 'large' : 'turbo',
                aspectRatio: modelAspectRatio === '3:4' ? '4:5' : modelAspectRatio,
                styleReferences: marketingImageModel === 'krea-2-large-fal' && refs.length > 0 ? refs.slice(0, 3) : undefined,
            });
        }

        if (marketingImageModel === 'ideogram-v4-fal') {
            return generateImageWithFalIdeogramV4(enrichedPrompt, { aspectRatio: modelAspectRatio, renderingSpeed: imageSize === '1K' ? 'TURBO' : 'QUALITY' });
        }

        if (marketingImageModel === 'krea-3-fal' || marketingImageModel === 'krea-3-fal-edit') {
            const krea3Options = { aspectRatio: modelAspectRatio, variant: imageSize === '1K' ? 'jam' as const : 'berry' as const };
            if (marketingImageModel === 'krea-3-fal-edit' && refs.length > 0) {
                const edited = await editImageWithFalKrea3(enrichedPrompt, refs.slice(0, 8), krea3Options);
                if (!edited.length) {
                    throw new Error('FAL Krea 3 Edit returned no images.');
                }
                return edited[0];
            }
            return generateImageWithFalKrea3(enrichedPrompt, krea3Options);
        }

        if (marketingImageModel === 'flux-3-fal' || marketingImageModel === 'flux-3-fal-edit') {
            if (marketingImageModel === 'flux-3-fal-edit' && refs.length > 0) {
                const edited = await editImageWithFalFlux3(enrichedPrompt, refs.slice(0, 10), toFlux3Options(aspectRatio, imageSize));
                if (!edited.length) {
                    throw new Error('FAL FLUX.3 Edit returned no images.');
                }
                return edited[0];
            }
            return generateImageWithFalFlux3(enrichedPrompt, toFlux3Options(aspectRatio, imageSize));
        }

        if (ADDED_IMAGE_MODELS.has(marketingImageModel)) {
            const addedRefs = baseImageUrl && marketingImageModel === 'z-turbo-img2img' ? [await getBase64FromUrl(baseImageUrl), ...refs] : refs;
            return renderAddedImageModel(marketingImageModel, enrichedPrompt, addedRefs, modelAspectRatio);
        }

        return generateImageWithNano(enrichedPrompt, { aspectRatio: modelAspectRatio, imageSize });
    };

    return { generateMarketingImage };
}
