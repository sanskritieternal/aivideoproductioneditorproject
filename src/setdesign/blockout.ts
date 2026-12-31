/**
 * AI blockout: a 3D mesh from one reference picture. Used by the panel in the Assets tab and by the
 * agent tool setdesign_generate_blockout. Costs provider credits.
 */
export const BLOCKOUT_ENGINES = [
  { id: 'hunyuan3d-v3', label: 'Hunyuan3D v3', hint: 'Fast, clean geometry. Best default for blockouts.' },
  { id: 'trellis-2', label: 'Trellis 2', hint: 'Microsoft research model, strong on hard-surface props.' },
  { id: 'rodin-v2.5', label: 'Rodin 2.5', hint: 'Highest fidelity, PBR textures, slower.' },
  { id: 'rodin-replicate', label: 'Rodin (Replicate)', hint: 'Legacy route via your Replicate key.' },
] as const;

export type BlockoutRequest = { image: string; engine: string; name?: string; prompt?: string; lowPoly?: boolean };
type Base = { base64: string; mimeType: string };
type FalMesh = { id: string; name: string; meshUrl: string; [key: string]: unknown };
type Media = { id: string; name: string; url: string; [key: string]: unknown };

export type BlockoutEngines = {
  hunyuan: (image: Base, options: { name: string; lowPoly: boolean }) => Promise<FalMesh>;
  trellis: (image: Base, options: { name: string }) => Promise<FalMesh>;
  rodinFal: (images: Base[], options: { name: string; prompt?: string }) => Promise<FalMesh>;
  rodinReplicate: (prompt: string, image: Base) => Promise<Media>;
};

export const imageBase64 = async (url: string): Promise<Base> => {
  if (url.startsWith('data:')) return { base64: url.split(',')[1] || '', mimeType: url.slice(5, url.indexOf(';')) || 'image/png' };
  const { getBase64FromUrl } = await import('../utils/helpers');
  return getBase64FromUrl(url);
};

const providers: BlockoutEngines = {
  hunyuan: async (image, options) => (await import('../services/falAiService')).generate3dWithFalHunyuan3dV3(image, options) as unknown as Promise<FalMesh>,
  trellis: async (image, options) => (await import('../services/falAiService')).generate3dWithFalTrellis2(image, options) as unknown as Promise<FalMesh>,
  rodinFal: async (images, options) => (await import('../services/falAiService')).generate3dWithFalRodinV25(images, options) as unknown as Promise<FalMesh>,
  rodinReplicate: async (prompt, image) => (await import('../services/replicateService')).generateModelWithRodin(prompt, image) as unknown as Promise<Media>,
};

/** The media item of the new mesh and the address to put in the set. */
export const buildBlockout = async (request: BlockoutRequest, engines: BlockoutEngines = providers): Promise<{ media: Media; meshUrl: string }> => {
  const { engine } = request;
  if (!BLOCKOUT_ENGINES.some((entry) => entry.id === engine)) throw new Error('engine must be hunyuan3d-v3, trellis-2, rodin-v2.5 or rodin-replicate.');
  const image = await imageBase64(request.image);
  const name = request.name || 'Blockout';
  if (engine === 'rodin-replicate') {
    const item = await engines.rodinReplicate(request.prompt || '3D prop asset for set design', image);
    return { media: item, meshUrl: item.url };
  }
  const result = engine === 'hunyuan3d-v3' ? await engines.hunyuan(image, { name, lowPoly: request.lowPoly !== false })
    : engine === 'trellis-2' ? await engines.trellis(image, { name })
      : await engines.rodinFal([image], { name, prompt: request.prompt });
  return { media: result as unknown as Media, meshUrl: result.meshUrl };
};
