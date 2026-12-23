import React from 'react';
import { CAPTION_STYLES, applyCaptionOverrides, glowTextShadow, rtlAdvisedAgainst, rtlNote, RTL_SAMPLE } from './captionStyles';
import { drawsInBundledArabicFont, isMostlyRtl } from './captionStylesAss';
import type { CaptionStyle, CaptionStyleOverrides } from './captionStyleTypes.ts';

/**
 * Picks a caption look. Each tile is a small HTML sample, not a render, so the grid costs nothing to draw.
 * `value` null means "the original single look" (no style), which keeps every old export the same.
 */

type Props = {
  value: string | null;
  onChange: (id: string | null) => void;
  overrides?: CaptionStyleOverrides | null;
  onOverridesChange?: (next: CaptionStyleOverrides) => void;
  /** Words shown in the tiles. */
  sample?: string;
  /** What the first tile (value null) is called, where it is not the original look: the Export page uses it for "no look". */
  noneTitle?: string;
  noneNote?: string;
  noneHint?: string;
  /**
   * The render will have the bundled fonts (Export page, Reel Maker): Urdu and Arabic are drawn in the bundled Arabic fonts where a look needs
   * it, and the looks with a stand-in (Impact, Georgia, Comic Sans, Segoe Print, Courier New) are drawn in it, so their tiles show it too.
   */
  bundledFonts?: boolean;
};

let standInFontsLoaded: Promise<boolean> | null = null;
/** Registers the bundled Latin stand-in fonts as web fonts, once (desktop app only: the page asks the main process for the files). True when they are ready. */
const loadStandInFonts = (): Promise<boolean> => {
  if (standInFontsLoaded) return standInFontsLoaded;
  const bridge = typeof window !== 'undefined' ? window.electron?.captionFonts : undefined;
  if (!bridge || typeof FontFace === 'undefined') return Promise.resolve(false);
  standInFontsLoaded = bridge.read().then(async (answer) => {
    if (!answer?.ok || !answer.fonts?.length) return false;
    for (const font of answer.fonts) {
      const weight = /Bold/i.test(font.file) ? '700' : /Variable/i.test(font.file) ? '400 700' : '400';
      const face = new FontFace(font.family, new Uint8Array(font.bytes).buffer, { weight });
      await face.load();
      document.fonts.add(face);
    }
    return true;
  }).catch(() => false);
  return standInFontsLoaded;
};

const useStandInFonts = (enabled: boolean): boolean => {
  const [ready, setReady] = React.useState(false);
  React.useEffect(() => {
    if (!enabled) return undefined;
    let live = true;
    void loadStandInFonts().then((ok) => { if (live) setReady(ok); });
    return () => { live = false; };
  }, [enabled]);
  return enabled && ready;
};

/** CSS that looks like the burned-in outline: a ring of text shadows. */
const outlineShadow = (style: CaptionStyle, px: number): string => {
  const width = Math.max(0, Math.round(px * (style.outlineWidth / 100)));
  const parts: string[] = [];
  if (width > 0) for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) parts.push(`${x * width}px ${y * width}px 0 ${style.outline}`);
  if (style.shadow > 0) parts.push(`${Math.round(px * style.shadow / 100)}px ${Math.round(px * style.shadow / 100)}px 0 rgba(0,0,0,.5)`);
  return parts.join(',') || 'none';
};

export const CaptionLookSample: React.FC<{ style: CaptionStyle; text: string; scale?: number; standIn?: boolean }> = ({ style, text, scale = 1, standIn = false }) => {
  const rtl = isMostlyRtl(text);
  const px = Math.round(style.size * 3.2 * scale);
  const words = text.split(/\s+/).filter(Boolean).slice(0, Math.max(1, style.wordsPerLine));
  const active = style.highlightMode === 'none' ? -1 : Math.min(1, words.length - 1);
  return (
    <span
      dir={rtl ? 'rtl' : undefined}
      style={{
        fontFamily: `'${standIn && style.bundledFont ? style.bundledFont.family : style.font}', sans-serif`,
        fontSize: px,
        fontWeight: style.bold ? 700 : 400,
        fontStyle: style.italic ? 'italic' : 'normal',
        textTransform: style.uppercase ? 'uppercase' : 'none',
        color: style.primary,
        // The glow sits behind the outline, as the burned-in glow is a copy of the line under the sharp text.
        textShadow: style.box ? 'none' : [outlineShadow(style, px) === 'none' ? '' : outlineShadow(style, px), glowTextShadow(style, px)].filter(Boolean).join(',') || 'none',
        background: style.box ? style.box.colour : 'transparent',
        padding: style.box ? `${Math.round(px * 0.18)}px ${Math.round(px * 0.3)}px` : 0,
        borderRadius: style.roundedBox ? `${Math.round(px * 1.1 * (style.roundedBox.radius / 50))}px` : undefined,
        lineHeight: 1.15,
        whiteSpace: 'nowrap',
      }}
    >
      {words.map((word, i) => {
        const isActive = i === active;
        const block = isActive && style.highlightMode === 'word-box';
        return (
          <React.Fragment key={`${word}-${i}`}>
            {i > 0 ? ' ' : null}
            <span
              style={{
                color: isActive ? (block ? '#000' : style.highlight) : undefined,
                background: block ? style.highlight : undefined,
                borderRadius: block ? 3 : undefined,
                padding: block ? '0 3px' : undefined,
                textShadow: block ? 'none' : undefined,
                display: 'inline-block',
                transform: isActive && style.highlightMode === 'word-pop' ? 'scale(1.12)' : undefined,
              }}
            >
              {word}
            </span>
          </React.Fragment>
        );
      })}
    </span>
  );
};

const POSITIONS: Array<{ id: CaptionStyle['position']; label: string }> = [
  { id: 'top', label: 'Top' },
  { id: 'middle', label: 'Middle' },
  { id: 'bottom', label: 'Bottom' },
];

export const CaptionStylePicker: React.FC<Props> = ({ value, onChange, overrides, onOverridesChange, sample = 'Hello there', noneTitle = 'Original', noneNote = 'The look before the library', noneHint = 'The single look used before the library: Arial, white, yellow word highlight', bundledFonts = false }) => {
  const standInsReady = useStandInFonts(bundledFonts);
  // Urdu, Arabic and Persian: the tiles show an Urdu sample and say what each look does with those letters.
  const [rtlMode, setRtlMode] = React.useState(() => isMostlyRtl(sample));
  const shownSample = rtlMode && !isMostlyRtl(sample) ? RTL_SAMPLE : sample;
  const selected = CAPTION_STYLES.find((style) => style.id === value) ?? null;
  const current = selected ? applyCaptionOverrides(selected, overrides) : null;
  const set = (patch: CaptionStyleOverrides) => onOverridesChange?.({ ...(overrides ?? {}), ...patch });

  return (
    <div className="flex flex-col gap-2" data-testid="caption-style-picker">
      <label className="flex items-center gap-2 text-xs text-fg-muted"><input type="checkbox" checked={rtlMode} onChange={(e) => setRtlMode(e.target.checked)} data-testid="caption-style-rtl-toggle" /> Urdu, Arabic or Persian captions: show which looks suit them</label>
      <div className="grid gap-2" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(128px, 1fr))' }} role="radiogroup" aria-label="Caption look">
        <button
          type="button"
          role="radio"
          aria-checked={value === null}
          onClick={() => onChange(null)}
          className={`flex min-h-[72px] flex-col items-center justify-center gap-1 rounded-lg border p-2 text-center text-[11px] ${value === null ? 'border-accent bg-accent/10' : 'border-fg/10 bg-card hover:bg-fg/5'}`}
          title={noneHint}
          data-testid="caption-style-original"
        >
          <span className="font-semibold text-fg">{noneTitle}</span>
          <span className="text-fg-muted">{noneNote}</span>
        </button>
        {CAPTION_STYLES.map((style) => (
          <button
            key={style.id}
            type="button"
            role="radio"
            aria-checked={value === style.id}
            onClick={() => onChange(style.id)}
            className={`flex min-h-[72px] flex-col items-center justify-between gap-1 overflow-hidden rounded-lg border p-2 text-center ${value === style.id ? 'border-accent bg-accent/10' : 'border-fg/10 bg-card hover:bg-fg/5'} ${rtlMode && rtlAdvisedAgainst(style, bundledFonts) ? 'opacity-60' : ''}`}
            title={`${style.name}: ${style.bestFor}`}
            data-testid={`caption-style-${style.id}`}
          >
            <span className="flex w-full flex-1 items-center justify-center overflow-hidden rounded bg-[#1d3557] px-1 py-2">
              <CaptionLookSample style={style} text={shownSample} scale={0.5} standIn={standInsReady} />
            </span>
            <span className="text-[11px] font-semibold text-fg">{style.name}</span>
            <span className="text-[11px] leading-tight text-fg-muted">{style.bestFor}</span>
            {rtlMode && <span className={`text-[10px] leading-tight ${style.rtl === 'good' || (bundledFonts && drawsInBundledArabicFont(style)) ? 'text-success' : style.rtl === 'fallback' ? 'text-warn' : 'text-danger'}`} data-testid={`caption-style-rtl-${style.id}`}>{rtlNote(style, bundledFonts)}</span>}
          </button>
        ))}
      </div>

      {current && onOverridesChange && (
        <details className="rounded-lg border border-fg/10 bg-card p-2 text-xs" data-testid="caption-style-customise">
          <summary className="cursor-pointer text-fg">Customise {current.name}</summary>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {([['primary', 'Text'], ['highlight', 'Word being said'], ['outline', 'Outline']] as const).map(([key, label]) => (
              <label key={key} className="flex items-center justify-between gap-2 text-fg-muted">
                {label}
                <input type="color" value={current[key]} onChange={(event) => set({ [key]: event.target.value })} aria-label={`${label} colour`} />
              </label>
            ))}
            <label className="flex items-center justify-between gap-2 text-fg-muted">
              Size
              <input type="range" min={3} max={14} step={0.2} value={current.size} onChange={(event) => set({ size: Number(event.target.value) })} aria-label="Text size" />
            </label>
            <label className="flex items-center justify-between gap-2 text-fg-muted">
              Words per line
              <input type="number" min={1} max={12} value={current.wordsPerLine} onChange={(event) => set({ wordsPerLine: Number(event.target.value) })} className="app-input w-14" aria-label="Words per line" />
            </label>
            <label className="flex items-center justify-between gap-2 text-fg-muted">
              Position
              <select className="app-select app-select--compact" value={current.position} onChange={(event) => set({ position: event.target.value as CaptionStyle['position'] })} aria-label="Caption position">
                {POSITIONS.map((position) => <option key={position.id} value={position.id}>{position.label}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-2 text-fg-muted">
              <input type="checkbox" checked={current.uppercase} onChange={(event) => set({ uppercase: event.target.checked })} />
              Capital letters
            </label>
            <button type="button" className="app-button app-secondary text-[11px]" onClick={() => onOverridesChange({})}>Reset changes</button>
          </div>
        </details>
      )}
    </div>
  );
};

export default CaptionStylePicker;
