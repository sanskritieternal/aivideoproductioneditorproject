/**
 * The address of a file on this computer, the one way every part of the app writes it.
 *
 * encodeURI leaves # and ? as they are, but in an address they end the file name: "Film #1/clip.mp4" was looked for as "Film " (APP-1014).
 * The rest stays exactly as encodeURI writes it, because the saver compares addresses letter by letter to see whether a file has moved.
 */
export const encodeFilePath = (path: string): string => encodeURI(path).replace(/#/g, '%23').replace(/\?/g, '%3F');

/** "F:\Film #1\a b.mp4" → "file:///F:/Film%20%231/a%20b.mp4"; "/home/a.mp4" → "file:///home/a.mp4". */
export const fileUrlOf = (path: string): string => {
  const normalized = path.replace(/\\/g, '/').replace(/\/{2,}/g, '/');
  return `${/^[a-zA-Z]:/.test(normalized) ? 'file:///' : 'file://'}${encodeFilePath(normalized)}`;
};

/**
 * The plain path of a file, for the parts that hand it to the desktop side. The agent connection turns every videoPath into a file address
 * (electron/studio-mcp-server.js), and ffmpeg or the upload cannot open that. A Windows path is written with backslashes, as the file window gives it,
 * so saved work on the same file is found again.
 */
export const filePathOf = (pathOrUrl: string): string => {
  const given = pathOrUrl.trim();
  let path = given;
  if (/^file:/i.test(given)) {
    try {
      const url = new URL(given);
      path = (url.host ? `//${url.host}` : '') + decodeURIComponent(url.pathname).replace(/^\/(?=[a-zA-Z]:)/, '');
    } catch { return given; }
  }
  return /^[a-zA-Z]:[\\/]/.test(path) || (path !== given && path.startsWith('//')) ? path.replace(/\//g, '\\') : path;
};
