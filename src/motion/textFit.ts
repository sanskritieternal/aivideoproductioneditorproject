/** A letter size at which a text fits its box, without a canvas: letter widths are taken a little wide, so a real font fits too. */
const widthOf = (text: string): number => {
  let sum = 0;
  for (const c of text) sum += /\p{M}/u.test(c) ? 0.12 : /[iljtfrI.,:;'!| ]/.test(c) ? 0.34 : /[MWmw@%]/.test(c) ? 0.92 : /[A-Z0-9₹$]/.test(c) ? 0.68 : /[\u0900-\u0DFF]/.test(c) ? 0.72 : /[\u3000-\u9FFF\uAC00-\uD7AF]/.test(c) ? 1.02 : 0.58;
  return sum;
};
/** `box` in percent of the picture; the answer in percent of its shorter side. */
export const fitTextSize = (text: string, box: { w: number; h: number }, aspect: '16:9' | '9:16', most: number, least = 2.6): number => {
  const [boxW, boxH] = aspect === '16:9' ? [box.w * (16 / 9), box.h] : [box.w, box.h * (16 / 9)];
  for (let size = most; size > least; size -= 0.2) {
    const room = boxW / size;
    let lines = 0;
    let fits = true;
    for (const part of text.trim().split('\n')) {
      let line = 0;
      lines += 1;
      for (const word of part.split(/\s+/)) {
        const wide = widthOf(word);
        if (wide > room) { fits = false; break; }
        if (line && line + 0.34 + wide > room) { lines += 1; line = wide; } else line += (line ? 0.34 : 0) + wide;
      }
    }
    if (fits && lines * size * 1.32 <= boxH) return Math.round(size * 10) / 10;
  }
  return least;
};
