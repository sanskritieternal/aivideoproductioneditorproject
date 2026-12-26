import type { StoryBible } from '../../types';
import { isImageSize, type SetupValues } from '../../services/projectSetup';
import { ASPECT_RATIO_VALUES, type AspectRatioOption } from './aspectRatio';
import { isFilmingVideoModel, isMarketingImageModel, isReferenceImageModel } from './hubPrefs';

/** The places a Setup value lives. The Setup page and the Script page's package import both write through the same list, so they cannot drift apart. */
export type SetupSetters = {
  setReferenceImageModel: (value: never) => void;
  setMarketingImageModel: (value: never) => void;
  setVideoModel: (value: never) => void;
  setImageSize: (value: '1K' | '2K' | '4K') => void;
  updateBible: (patch: Partial<StoryBible>) => void;
  setVideoDurationSeconds: (value: number) => void;
  setReferenceAspectRatio: (value: AspectRatioOption) => void;
  setVisualStyle: (value: string) => void;
};

/** Writes the given Setup values; a value the page cannot hold (an unknown model, a ratio it does not offer) is skipped. */
export const applySetupValues = (values: SetupValues, set: SetupSetters): void => {
  if (values.referenceImageModel && isReferenceImageModel(values.referenceImageModel)) set.setReferenceImageModel(values.referenceImageModel as never);
  if (values.marketingImageModel && isMarketingImageModel(values.marketingImageModel)) set.setMarketingImageModel(values.marketingImageModel as never);
  if (values.videoModel && isFilmingVideoModel(values.videoModel)) set.setVideoModel(values.videoModel as never);
  if (values.imageSize && isImageSize(values.imageSize)) set.setImageSize(values.imageSize);
  if (values.videoResolution !== undefined) set.updateBible({ videoResolution: values.videoResolution as StoryBible['videoResolution'] });
  if (typeof values.videoSeconds === 'number') set.setVideoDurationSeconds(values.videoSeconds);
  if (values.aspectRatio && (ASPECT_RATIO_VALUES as string[]).includes(values.aspectRatio)) set.setReferenceAspectRatio(values.aspectRatio as AspectRatioOption);
  if (values.visualStyle) set.setVisualStyle(values.visualStyle);
};
export { setupPrefsPatchFromPackage } from './setupPatch';
