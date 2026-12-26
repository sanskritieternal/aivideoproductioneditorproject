import { isImageSize, type SetupValues } from '../../services/projectSetup.ts';
import { ASPECT_RATIO_VALUES } from './aspectRatio.ts';

type StoredSetup = { imageSize?: string; videoSeconds?: number; aspectRatio?: string };

/**
 * What a package may write into a project's saved Setup choices while its Project page is not open (the Script Generator's import step):
 * only the choices the project has never saved. A choice the person made is kept. Nothing to write returns an empty object.
 */
export const setupPrefsPatchFromPackage = (stored: StoredSetup, facts: SetupValues): { imageSize?: '1K' | '2K' | '4K'; videoSeconds?: number; aspectRatio?: string } => {
  const patch: { imageSize?: '1K' | '2K' | '4K'; videoSeconds?: number; aspectRatio?: string } = {};
  if (stored.imageSize === undefined && facts.imageSize && isImageSize(facts.imageSize)) patch.imageSize = facts.imageSize;
  if (stored.videoSeconds === undefined && typeof facts.videoSeconds === 'number') patch.videoSeconds = facts.videoSeconds;
  if (stored.aspectRatio === undefined && facts.aspectRatio && (ASPECT_RATIO_VALUES as string[]).includes(facts.aspectRatio)) patch.aspectRatio = facts.aspectRatio;
  return patch;
};
