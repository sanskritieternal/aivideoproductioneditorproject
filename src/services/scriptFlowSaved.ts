// ScriptFlow's work is part of the project (audit F-0338). Addresses that hold the file itself or die with the window are
// left out of the project file; the clip is found again in the Media Bin by its id.
import type { ScriptFlowScene } from './scriptFlow';

export type ScriptFlowSaved = { script: string; scenes: ScriptFlowScene[]; settings: Record<string, unknown> };

const passing = (url: unknown) => typeof url === 'string' && /^(data|blob):/i.test(url);

export const scriptFlowToSaved = (script: string, scenes: ScriptFlowScene[], settings: object): ScriptFlowSaved => ({
  script,
  settings: { ...settings },
  scenes: scenes.map((scene) => ({
    ...scene,
    videoUrl: passing(scene.videoUrl) ? undefined : scene.videoUrl,
    voiceUrl: passing(scene.voiceUrl) ? undefined : scene.voiceUrl,
  })),
});

export const readScriptFlowSaved = (value: unknown, media: Array<{ id: string; url: string }> = []): Partial<ScriptFlowSaved> | null => {
  const saved = value as Partial<ScriptFlowSaved> | null | undefined;
  if (!saved || typeof saved !== 'object' || !Array.isArray(saved.scenes)) return null;
  const urlOf = (id?: string) => (id ? media.find((item) => item.id === id)?.url : undefined);
  return {
    ...saved,
    scenes: saved.scenes.map((scene) => ({ ...scene, videoUrl: urlOf(scene.videoMediaId) ?? scene.videoUrl, voiceUrl: urlOf(scene.voiceMediaId) ?? scene.voiceUrl })),
  };
};
