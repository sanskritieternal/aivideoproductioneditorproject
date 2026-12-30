// Removing the sound from a filmed clip. The work is done by the desktop app (ffmpeg, no
// re-encode); this side turns a clip address into a path inside the project folder.

import { encodeFilePath } from '../utils/fileUrl.ts';
import { registeredBlob } from '../utils/blobRegistry.ts';
import { savedPathFor } from './embeddedAssetLedger.ts';

/**
 * Where a shot's clip is saved in the project folder. Right after filming, the shot's address is still the video
 * data itself (a data: address) and the file is written under this name, so a read-only check can use it.
 */
export type ClipVersions = { count: number; selected?: number };

/**
 * A shot with one clip is saved as shot_NN_video.mp4; once it has been filmed again the clips are saved as
 * shot_NN_video_v1.mp4, _v2.mp4 and so on, and the file without a number is left behind with the first clip. So the
 * clip in use is the numbered one (the selected version, else the latest).
 */
export const savedClipPathForShot = (shotNumber: number, versions?: ClipVersions): string => {
  const id = String(shotNumber).padStart(2, '0');
  if (!versions || versions.count <= 1) return `media/videos/storyboards/shot_${id}_video.mp4`;
  const index = Math.min(Math.max(versions.selected ?? versions.count - 1, 0), versions.count - 1);
  return `media/videos/storyboards/shot_${id}_video_v${index + 1}.mp4`;
};

/**
 * The takes of a shot that a save can write: saved files, data addresses and the temporary (blob:) addresses that can still be read, plus
 * the one in use. A clip filmed in this session is a blob: address until the project is reopened; one left over from an earlier session
 * cannot be read any more and is left out. Leaving out every blob: address lost all earlier takes at the next save (APP-594).
 */
export const savableVideoVersions = (videoUrl: string | null | undefined, videoVersions: Array<string | null | undefined> | undefined): string[] => {
  const list = (videoVersions || []).filter((url): url is string => Boolean(url) && !String(url).includes('/blob:http')
    && (!String(url).startsWith('blob:') || Boolean(registeredBlob(String(url)))));
  if (videoUrl && !list.includes(videoUrl)) list.push(videoUrl);
  return list;
};

/** The versions of a shot's clip as the project file saves them. */
export const clipVersionsOf = (shot: { videoUrl?: string | null; videoVersions?: Array<string | null | undefined>; selectedVideoIndex?: number | null }): ClipVersions => {
  const list = savableVideoVersions(shot.videoUrl, shot.videoVersions);
  return { count: list.length, selected: shot.selectedVideoIndex ?? undefined };
};

/** The saved clip as a file address, so the exporter can find a clip that is still a data address in memory. */
export const savedClipFileUrl = (projectPath: string | null | undefined, shotNumber: number, versions?: ClipVersions, url?: string | null): string | undefined => {
  if (!projectPath) return undefined;
  const root = String(projectPath).replace(/\\/g, '/').replace(/\/+$/, '').replace(/^\/+/, '');
  return `file:///${encodeFilePath(`${root}/${clipPathInProject(projectPath, shotNumber, versions, url)}`)}`;
};

/** The file the last save wrote this clip to; the numbered name is what builds before the fingerprinted names wrote. */
const clipPathInProject = (projectPath: string, shotNumber: number, versions?: ClipVersions, url?: string | null): string => (
  (url ? savedPathFor(projectPath, url, (path) => path.startsWith('media/videos/storyboards/')) : undefined) ?? savedClipPathForShot(shotNumber, versions)
);

/** "file:///F:/p/media/videos/shot_06_video.mp4?x=1" inside "F:\p" → "media/videos/shot_06_video.mp4". null when it is not inside. */
export const relativeClipPath = (projectPath: string | null | undefined, videoUrl: string | null | undefined, shotNumber?: number, versions?: ClipVersions): string | null => {
  if (!projectPath || !videoUrl) return null;
  if (/^data:video\//i.test(String(videoUrl)) && Number.isFinite(shotNumber)) return clipPathInProject(projectPath, Number(shotNumber), versions, String(videoUrl));
  // In an address ? and # end the file name (new URL drops them below); in a plain path # is a letter like any other.
  let path = String(videoUrl).split('?')[0];
  if (/^file:\/\//i.test(path)) {
    try { path = decodeURIComponent(new URL(path).pathname); } catch { return null; }
    if (/^\/[A-Za-z]:\//.test(path)) path = path.slice(1);
  } else if (/^[a-z]+:\/\//i.test(path) || /^data:/i.test(path)) {
    return null;
  }
  const normalize = (value: string) => value.replace(/\\/g, '/').replace(/\/+$/, '');
  const root = normalize(projectPath);
  const full = normalize(path);
  if (full.toLowerCase().startsWith(`${root.toLowerCase()}/`)) return full.slice(root.length + 1);
  return null;
};

export type StripResult = { ok: boolean; error?: string };

export const stripClipAudio = async (projectPath: string | null | undefined, videoUrl: string | null | undefined): Promise<StripResult> => {
  const relativePath = relativeClipPath(projectPath, videoUrl);
  if (/^data:/i.test(String(videoUrl || ''))) return { ok: false, error: 'This clip has just been filmed and is not saved in the project folder yet. Wait for the project to save, reopen it, then try again.' };
  if (!projectPath || !relativePath) return { ok: false, error: 'This clip is not a file inside the project folder.' };
  const bridge = typeof window !== 'undefined' ? window.electron?.media : undefined;
  if (!bridge) return { ok: false, error: 'Removing sound needs the desktop app.' };
  const result = await bridge.stripAudio({ folderPath: projectPath, relativePath });
  return result.ok ? { ok: true } : { ok: false, error: result.error || 'The sound could not be removed.' };
};
