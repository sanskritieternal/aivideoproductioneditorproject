/**
 * Titles and lyric lines in Indian scripts (Hindi, Gujarati, Bengali, Tamil ...). ffmpeg's drawtext puts letters down one by one: joined letters
 * come apart and the short i stands on the wrong side, and with Arial there are only boxes. These text clips are drawn by libass instead, which
 * shapes the letters, at the same place, size, colour, plate and fade as drawtext gives the others.
 */
const SCRIPTS = [
    { script: /\p{Script=Devanagari}/u, fonts: { win32: 'Nirmala UI', darwin: 'Kohinoor Devanagari', linux: 'Noto Sans Devanagari' } },
    { script: /\p{Script=Gujarati}/u, fonts: { win32: 'Nirmala UI', darwin: 'Gujarati Sangam MN', linux: 'Noto Sans Gujarati' } },
    { script: /[\p{Script=Bengali}\p{Script=Gurmukhi}\p{Script=Tamil}\p{Script=Telugu}\p{Script=Kannada}\p{Script=Malayalam}\p{Script=Oriya}\p{Script=Sinhala}]/u, fonts: { win32: 'Nirmala UI', darwin: 'Kohinoor Bangla', linux: 'Noto Sans' } },
];
const scriptOf = (text) => SCRIPTS.find((entry) => entry.script.test(String(text ?? ''))) || null;
const needsShaping = (text) => Boolean(scriptOf(text));

/** libass sets the size by the whole height of the font's line, drawtext by the em. Nirmala UI's line is about a third taller than its em. */
const LINE_TO_EM = 1.33;

const clock = (seconds) => {
    const cs = Math.max(0, Math.round(Number(seconds) * 100));
    return `${Math.floor(cs / 360000)}:${String(Math.floor(cs / 6000) % 60).padStart(2, '0')}:${String(Math.floor(cs / 100) % 60).padStart(2, '0')}.${String(cs % 100).padStart(2, '0')}`;
};
/** '#RRGGBB' and an opacity from 0 to 1 as &HAABBGGRR. */
const colour = (hex, opacity, fallback) => {
    const text = /^#[0-9a-f]{6}$/i.test(String(hex)) ? String(hex).slice(1) : /^#[0-9a-f]{3}$/i.test(String(hex)) ? String(hex).slice(1).split('').map((c) => c + c).join('') : fallback;
    const alpha = Math.round((1 - Math.min(1, Math.max(0, opacity))) * 255).toString(16).padStart(2, '0');
    return `&H${alpha}${text.slice(4, 6)}${text.slice(2, 4)}${text.slice(0, 2)}`.toUpperCase();
};
const ROW = { top: 7, center: 4, bottom: 1 };
const COLUMN = { left: 0, center: 1, right: 2 };

/** An ASS file with the given text entries ({ content, start, end, size, color, position, background }). */
const complexTextAss = (entries, { width, height, platform = process.platform }) => {
    const styles = [];
    const lines = [];
    entries.forEach((entry, i) => {
        const size = Math.max(8, Math.round((Number(entry.size) || 72) * (Number(height) || 1080) / 1080));
        const [vertical, horizontal] = !entry.position || entry.position === 'center' ? ['center', 'center'] : String(entry.position).split('-');
        const align = (ROW[vertical] ?? 4) + (COLUMN[horizontal] ?? 1);
        const fonts = scriptOf(entry.content)?.fonts || {};
        const font = fonts[platform] || fonts.linux || 'Sans';
        const plate = entry.background?.enabled;
        const opacity = Number.isFinite(Number(entry.background?.opacity)) ? Number(entry.background.opacity) : 0.7;
        const pad = plate ? Math.round(Number(entry.background.paddingX) || size * 0.3) : Math.max(1, Math.round(size * 0.03));
        const plateColour = colour(entry.background?.color, opacity, '000000');
        styles.push(`Style: T${i},${font},${Math.round(size * LINE_TO_EM)},${colour(entry.color, 1, 'FFFFFF')},${colour(entry.color, 1, 'FFFFFF')},${plate ? plateColour : colour('#000000', 0.45)},${plate ? plateColour : colour('#000000', 0.45)},0,0,0,0,100,100,0,0,${plate ? 3 : 1},${pad},${plate ? 0 : pad},${align},${Math.round(width * 0.05)},${Math.round(width * 0.05)},${Math.round(height * 0.06)},1`);
        const fade = Math.round(Math.max(0.05, Math.min(0.4, (entry.end - entry.start) / 3)) * 1000);
        const text = String(entry.content).replace(/\{/g, '(').replace(/\}/g, ')').replace(/\\/g, '/').replace(/\r?\n/g, '\\N');
        lines.push(`Dialogue: 0,${clock(entry.start)},${clock(entry.end)},T${i},,0,0,0,,{\\fad(${fade},${fade})}${text}`);
    });
    return ['[Script Info]', 'ScriptType: v4.00+', `PlayResX: ${width}`, `PlayResY: ${height}`, 'WrapStyle: 0', 'ScaledBorderAndShadow: yes', '', '[V4+ Styles]',
        'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
        ...styles, '', '[Events]', 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text', ...lines, ''].join('\n');
};

module.exports = { needsShaping, complexTextAss };
