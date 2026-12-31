/**
 * The title layer of an export: transparent pictures the page drew with the monitor's own title code (src/fx/titleBake.ts), laid
 * over the finished picture for the frames they belong to.
 */
const fs = require('fs');
const path = require('path');

const MAX_FRAMES = 30 * 60 * 60 * 6;

/** The layer of a project handed to the export, checked. Only pictures in the project's own bake folder are read. */
const readTitleLayer = (folderPath, raw) => {
    if (!raw) return null;
    const fail = () => { throw new Error('The drawn titles of this export cannot be read. Export again.'); };
    const { startFrame, fps, images, runs, clipIds } = raw;
    if (!folderPath || !Number.isInteger(startFrame) || startFrame < 0 || !(Number(fps) > 0)) fail();
    if (!Array.isArray(images) || !Array.isArray(runs) || !Array.isArray(clipIds) || runs.length === 0) fail();
    const bakeDir = path.resolve(folderPath, 'renders', 'fx');
    const files = images.map((image) => {
        const file = path.resolve(String(image));
        if (path.dirname(file) !== bakeDir || path.extname(file) !== '.png' || !fs.existsSync(file)) fail();
        return file;
    });
    let frames = 0;
    for (const run of runs) {
        if (!Array.isArray(run) || !files[run[0]] || !Number.isInteger(run[1]) || run[1] < 1) fail();
        frames += run[1];
        if (frames > MAX_FRAMES) fail();
    }
    return { startFrame, fps: Number(fps), images: files, runs, clipIds: new Set(clipIds), frames };
};

/**
 * Writes one numbered file per frame into `dir` and returns the name pattern. Frames that show the same picture are hard links to one
 * copy in `dir`; where the drive cannot link (or a file has its 1023 links) a new copy is made and linked from then on.
 */
const writeTitleSequence = (layer, dir) => {
    let frame = 0;
    const copies = [];
    for (const [image, count] of layer.runs) {
        for (let i = 0; i < count; i += 1) {
            const target = path.join(dir, `title_${String(frame).padStart(7, '0')}.png`);
            try {
                if (!copies[image]) throw new Error('first use');
                fs.linkSync(copies[image], target);
            } catch {
                fs.copyFileSync(layer.images[image], target);
                copies[image] = target;
            }
            frame += 1;
        }
    }
    return 'title_%07d.png';
};

/** The filters that put input `inputIndex` over `canvasLabel`. Times are counted in frames, so no rounding can shift a title. */
const buildTitleOverlay = (layer, { inputIndex, canvasLabel, outLabel, width, height, conversion }) => [
    `[${inputIndex}:v]format=rgba,scale=${width}:${height}${conversion ? `,${conversion}` : ''},settb=1/${layer.fps},setpts=N+${layer.startFrame}[titlelayer]`,
    `[${canvasLabel}][titlelayer]overlay=x=0:y=0:format=auto:eof_action=pass[${outLabel}]`,
];

module.exports = { readTitleLayer, writeTitleSequence, buildTitleOverlay };
