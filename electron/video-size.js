// The picture size of a video as a player shows it, from the text `ffmpeg -i file` prints. A phone held upright saves the picture lying
// down with a turn mark; ffmpeg prints the stored size and, below the stream, "displaymatrix: rotation of -90.00 degrees" (APP-1015).

/** `{ width, height }`, or null when the text has no picture track with a size. */
const shownVideoSize = (stderr) => {
  // The first picture track with the lines that belong to it, up to the next track or file.
  const track = /Stream #[^\n]*Video:[^\n]*(?:\n(?!\s*(?:Stream #|Input #|Output #))[^\n]*)*/.exec(String(stderr || ''));
  if (!track) return null;
  const size = /,\s*(\d{2,5})x(\d{2,5})/.exec(track[0].split('\n')[0]);
  if (!size) return null;
  const turn = /displaymatrix:\s*rotation of (-?\d+(?:\.\d+)?) degrees/.exec(track[0]);
  const sideways = Boolean(turn) && Math.abs(Math.round(Number(turn[1]))) % 180 === 90;
  const [width, height] = [Number(size[1]), Number(size[2])];
  return sideways ? { width: height, height: width } : { width, height };
};

module.exports = { shownVideoSize };
