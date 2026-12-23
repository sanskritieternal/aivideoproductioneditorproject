// Steadying a filmed clip. The work is done by the desktop app (ffmpeg deshake); this side turns a clip address into a path inside the
// project folder and the result back into a file address the shot can use as a new version (audit E-034, L-17).
import { encodeFilePath } from '../utils/fileUrl.ts';
import { relativeClipPath } from './stripClipAudio.ts';

export type StabilizeResult = { ok: boolean; fileUrl?: string; relativePath?: string; error?: string };

/** "media/videos/a b.mp4" inside "F:\p" → "file:///F:/p/media/videos/a%20b.mp4". */
export const fileUrlInProject = (projectPath: string, relativePath: string): string => {
  const root = projectPath.replace(/\\/g, '/').replace(/\/+$/, '').replace(/^\/+/, '');
  const inside = relativePath.replace(/^\/+/, '');
  return `file:///${encodeFilePath(`${root}/${inside}`)}`;
};

export const stabilizeClip = async (projectPath: string | null | undefined, videoUrl: string | null | undefined, strength = 5): Promise<StabilizeResult> => {
  if (/^data:/i.test(String(videoUrl || ''))) return { ok: false, error: 'This clip has just been filmed and is not saved in the project folder yet. Wait for the project to save, then try again.' };
  const relativePath = relativeClipPath(projectPath, videoUrl);
  if (!projectPath || !relativePath) return { ok: false, error: 'This clip is not a file inside the project folder.' };
  const bridge = typeof window !== 'undefined' ? window.electron?.media : undefined;
  if (!bridge?.stabilize) return { ok: false, error: 'Stabilising needs the desktop app.' };
  const result = await bridge.stabilize({ folderPath: projectPath, relativePath, strength });
  if (!result.ok || !result.relativePath) return { ok: false, error: result.error || 'The clip could not be stabilised.' };
  return { ok: true, fileUrl: fileUrlInProject(projectPath, result.relativePath), relativePath: result.relativePath };
};
