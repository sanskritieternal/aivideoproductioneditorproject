/**
 * A still picture on the timeline is fed to FFmpeg with `-loop 1`. When the file cannot be decoded, FFmpeg reads it again and again and the
 * render never ends (APP-1090). Each looped picture is therefore decoded once before the render starts.
 *
 * "Readable" means FFmpeg gives at least one frame. A picture with small faults that still decodes is let through, as before.
 */
const { execFile } = require('child_process');
const path = require('path');
const { localOnlyInputs } = require('./ffmpeg-protocols');

const CHECK_TIMEOUT_MS = 60_000;

/** The looped-picture files of a fluent-ffmpeg command, each once. */
const loopedStills = (command) => [...new Set((command?._inputs || [])
  .filter((input) => typeof input?.source === 'string' && (input.options?.get?.() || []).includes('-loop'))
  .map((input) => input.source))];

const decodesOnce = (ffmpegPath, file) => new Promise((resolve) => {
  const args = localOnlyInputs(['-v', 'error', '-i', file, '-frames:v', '1', '-vf', 'scale=2:2', '-f', 'rawvideo', '-pix_fmt', 'gray', 'pipe:1']);
  execFile(ffmpegPath, args, { encoding: 'buffer', timeout: CHECK_TIMEOUT_MS, windowsHide: true }, (_error, stdout) => resolve(Boolean(stdout?.length)));
});

/** Rejects, naming the file, when a looped picture cannot be read. The error carries `stillUnreadable`, so no second encoder is tried. */
const assertStillsReadable = async (command, ffmpegPath) => {
  for (const file of loopedStills(command)) {
    if (await decodesOnce(ffmpegPath, file)) continue;
    const error = new Error(`The picture "${path.basename(file)}" could not be read: the file is damaged, or it is not really a picture. Replace it and export again.`);
    error.stillUnreadable = true;
    throw error;
  }
};

module.exports = { assertStillsReadable, loopedStills };
