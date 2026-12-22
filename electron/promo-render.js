/**
 * Promo export (APP-156): a template, what the user typed and the pictures they added to an MP4 file, with an optional voice-over, captions and music.
 *
 *   renderPromo({ template, values, images?, audio?, outPath, fps?, onProgress?, signal?, ffmpegPath? }) -> Promise<{ path, frames, seconds, captions, sound }>
 *
 * `images` maps an image field's id to the bytes of the picture. `audio` is { track, music?, captionStyleId? }: `track` is a voice track
 * (src/reel/reelVoice.ts) whose clips are absolute file paths, `music` is { url, level }, `captionStyleId` turns the burned-in captions on.
 * The frames come from src/promo/promoRender.ts, the same drawing code the preview uses; the sound, the mix and the captions are the Reel Maker's
 * (src/reel/reelMix.ts, src/reel/reelExport.ts), so a promo sounds and reads like a reel. When the voice runs longer than the template, the last
 * frame is held until the voice ends.
 */

const path = require('path');
const { renderStudioVideo, CAPTION_FONTS_NAME } = require('./studio-render');
const { steppedTime } = require('../src/promo/promoMotion.ts');
const { drawPromoFrame, holdTime } = require('../src/promo/promoRender.ts');
const { validatePromoTemplate, MOTION_MAX_SECONDS } = require('../src/promo/promoSchema.ts');
const { checkContrast, describeContrast } = require('../src/promo/promoContrast.ts');
const { PROMO_SIZES } = require('../src/promo/promoTypes.ts');
const { decodeImage } = require('./picture-decode');
const { planReelMix } = require('../src/reel/reelMix.ts');
const { buildExportArgs, buildReelCaptions } = require('../src/reel/reelExport.ts');
const { captionFontsDir } = require('./caption-fonts');
const { registerPromoFonts } = require('./promo-fonts');
const { captionLineMeasurer } = require('./caption-measure');

const PROMO_FPS = 30;

const loadCanvas = () => {
  try {
    return require('@napi-rs/canvas');
  } catch (error) {
    throw new Error(`The canvas module could not be loaded: ${error instanceof Error ? error.message : String(error)}`);
  }
};

/**
 * A picture the user added, decoded at once. The canvas module's loadImage never finishes for a file that is not a picture (seen 2026-12-02: a 4-byte
 * file left the export waiting for ever), so the decoder that answers immediately is used and an empty result is an error with the field's name.
 * The same decoder crashes the whole process for a PNG, JPEG or WebP that is cut short or has a damaged header (APP-231), so the bytes are checked first
 * (electron/picture-check.js).
 */
const decodePicture = (id, bytes) => decodeImage(bytes, {
  structure: (reason) => new Error(`The picture for "${id}" could not be read (${reason}). Use a complete PNG, JPEG or WebP file.`),
  unreadable: () => new Error(`The picture for "${id}" could not be read. Use a PNG, JPEG or WebP file.`),
});

/** The checks a render needs before it starts: a valid template, text that can be read, and an absolute output path. Returns the template. */
const checkPromoRequest = ({ template, values, outPath }) => {
  const checked = validatePromoTemplate(template, MOTION_MAX_SECONDS);
  if (!checked.ok) throw new Error(`The template is not valid: ${checked.problems.slice(0, 3).map((p) => `${p.path ? `${p.path}: ` : ''}${p.message}`).join(' | ')}`);
  if (!outPath || !path.isAbsolute(outPath)) throw new Error('The promo needs an absolute output path.');
  const problems = checkContrast(checked.template, values || {});
  if (problems.length) throw new Error(`Some text cannot be read on its background. ${describeContrast(problems).join(' ')}`);
  return checked.template;
};

/** The voice track as it is when nothing is spoken: no clips, no words, the template's own length. */
const silentTrack = (seconds) => ({ clips: [], words: [], lines: [], totalSeconds: seconds });

const renderPromo = async ({ template, values = {}, images = {}, audio, outPath, fps = PROMO_FPS, onProgress, signal, ffmpegPath }) => {
  const checked = checkPromoRequest({ template, values, outPath });
  const { width, height } = PROMO_SIZES[checked.aspect];
  // The bundled Devanagari font goes to the canvas module before the first frame is drawn: the font stack of promoRender.ts names it for Hindi text.
  registerPromoFonts({ canvasApi: loadCanvas() });
  const pictures = {};
  for (const [id, bytes] of Object.entries(images)) {
    if (!bytes || !bytes.length) continue;
    pictures[id] = await decodePicture(id, bytes);
  }

  // The video is as long as the template, or as long as the voice when the voice runs on; the last frame is held for the difference.
  const voice = audio && audio.track && Array.isArray(audio.track.clips) && audio.track.clips.length ? audio.track : null;
  const totalSeconds = Math.max(checked.durationSec, voice ? Math.ceil(voice.totalSeconds * 1000) / 1000 : 0);
  const track = voice ? { ...voice, totalSeconds } : silentTrack(totalSeconds);
  const mix = planReelMix(track, audio && audio.music ? audio.music : null);
  const captionStyleId = audio && audio.captionStyleId && voice ? audio.captionStyleId : null;

  // The bundled fonts sit next to the subtitle file in the render's work folder, so a caption look's own font is found on any computer.
  const installedFonts = captionStyleId ? captionFontsDir() : null;
  const captionsText = captionStyleId ? buildReelCaptions(track, captionStyleId, width, height, Boolean(installedFonts), captionLineMeasurer(), checked.captions) : null;
  const captionsFile = captionsText ? 'captions.ass' : undefined;
  const ffmpegArgs = buildExportArgs({ outPath, width, height, fps, totalSeconds, captionsFile, mix, fontsDir: captionsText && installedFonts ? CAPTION_FONTS_NAME : null });

  // A video that runs on past the template is frozen on the template's settled last scene from the point where its fade-outs would start.
  const holdAt = totalSeconds > checked.durationSec + 0.001 ? holdTime(checked) : Infinity;
  // A stop-motion look holds a picture for some frames, and a long voice holds the last one: the canvas keeps it, so it is drawn once.
  let drawn = -1;
  const result = await renderStudioVideo({
    width, height, fps, totalSeconds, ffmpegArgs, onProgress, signal, ffmpegPath,
    captions: captionsText ? { name: captionsFile, text: captionsText, fontsFrom: installedFonts || undefined } : undefined,
    drawFrame: (ctx, _index, time) => {
      const t = steppedTime(Math.min(time, holdAt, checked.durationSec - 0.001), checked.stepFps);
      if (t === drawn) return;
      drawn = t;
      drawPromoFrame(ctx, { template: checked, values, t, width, height, images: pictures, makeCanvas: loadCanvas().createCanvas });
    },
  });
  return { ...result, seconds: totalSeconds, captions: Boolean(captionsText), sound: Boolean(mix.voice.length || mix.music) };
};

module.exports = { renderPromo, checkPromoRequest, decodePicture, PROMO_FPS };
