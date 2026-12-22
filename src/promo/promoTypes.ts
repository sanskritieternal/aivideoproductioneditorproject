// Promo templates (APP-156, plan 36). A template is data: typed form fields, and scenes with layers that are placed by fractions of the picture, so
// the same template draws at any size. One renderer (promoRender.ts) draws it for the live preview and for the export, so they cannot drift apart.

export type PromoAspect = '9:16' | '16:9';

export type PromoCategory = 'agency' | 'business' | 'ecommerce' | 'apps' | 'personal' | 'saas';

/** What the form asks for. Slice B1 only needs the type; the form, the validation and the other kinds of field come in B2 and B3. */
export type PromoFieldKind = 'text' | 'longtext' | 'color' | 'image' | 'price' | 'list';

export type PromoField = {
  id: string;
  kind: PromoFieldKind;
  label: string;
  /** What the preview shows before the user has typed anything. */
  example?: string;
};

/** Fade in at the start of the layer's scene and out at its end. Seconds; 0 or a missing value is a cut. More kinds (slide, scale, wipe) come later. */
export type PromoFade = { type: 'fade'; enter?: number; exit?: number };

/** How fast something moves along its way. 'back' goes a little too far and returns. */
export type PromoEase = 'linear' | 'in' | 'out' | 'inOut' | 'back' | 'bounce';
export type PromoMoveName = 'fade' | 'slide-left' | 'slide-right' | 'slide-up' | 'slide-down' | 'zoom' | 'pop' | 'spin' | 'drop';
export type PromoMove = { move: PromoMoveName; seconds: number; ease?: PromoEase };
/** A key frame. `at`: seconds from the start of the layer, or below 0 from its end. x and y move the layer, in percent of the picture. */
export type PromoKey = { at: number; x?: number; y?: number; scale?: number; rotate?: number; alpha?: number; ease?: PromoEase };
/** Shows only a part of the layer. `reveal` opens it over time from one side or from the middle. */
export type PromoMask = { shape?: 'box' | 'circle'; reveal?: { from: 'left' | 'right' | 'top' | 'bottom' | 'middle'; seconds: number; delay?: number; ease?: PromoEase } };
export type PromoPaper = { edge: 'cut' | 'torn' | 'cutout'; color?: string; /** Width of the edge, in percent of the shorter side. */ border?: number; shadow?: boolean; seed?: number };
/** Text that arrives in pieces, one every `each` seconds. */
export type PromoLetters = { by: 'letter' | 'word' | 'line'; each: number; move: 'type' | 'rise' | 'pop' | 'fade' };

type LayerBase = {
  /** Where the layer sits, in percent of the picture: x and w of its width, y and h of its height. */
  x: number;
  y: number;
  w: number;
  h: number;
  animation?: PromoFade;
  /** A name for a person and for the text model, such as "Bars". */
  id?: string;
  name?: string;
  /** When it is on screen, in seconds from the start of its scene. Left out: the whole scene. */
  start?: number;
  end?: number;
  enter?: PromoMove;
  exit?: PromoMove;
  /** Turned by this many degrees, around the middle of its box. */
  rotate?: number;
  keys?: PromoKey[];
  mask?: PromoMask;
  /** Drawn as a piece of paper: a white edge and a soft shadow. */
  paper?: PromoPaper;
};

/** Text and colours may hold {{fieldId}} to take what the user typed, or the brand colour. */
export type PromoTextLayer = LayerBase & {
  kind: 'text';
  text: string;
  /** Size of the letters, in percent of the shorter side of the picture. */
  size: number;
  color: string;
  weight?: 400 | 600 | 700 | 800;
  align?: 'left' | 'center' | 'right';
  /** Vertical placement of the text block inside the box. */
  valign?: 'top' | 'middle' | 'bottom';
  /** Line height as a multiple of the size. */
  lineHeight?: number;
  letters?: PromoLetters;
};

/** A number that counts up or down. */
export type PromoCounterLayer = LayerBase & {
  kind: 'counter';
  from?: number;
  to: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  /** 1,234,567 (western), 12,34,567 (indian) or 1234567. */
  grouping?: 'western' | 'indian' | 'none';
  /** How long it counts. */
  seconds?: number;
  ease?: PromoEase;
  size: number;
  color: string;
  weight?: 400 | 600 | 700 | 800;
  align?: 'left' | 'center' | 'right';
};

export type PromoChartLayer = LayerBase & {
  kind: 'chart';
  chart: 'bars' | 'line' | 'pie';
  values: number[];
  labels?: string[];
  color: string;
  /** One colour for each value; the last ones repeat. Left out: `color`, and for a pie lighter steps of it. */
  colors?: string[];
  labelColor?: string;
  /** Size of the labels, in percent of the shorter side. */
  size?: number;
  showValues?: boolean;
  prefix?: string;
  suffix?: string;
  grouping?: 'western' | 'indian' | 'none';
  seconds?: number;
  ease?: PromoEase;
};

export type PromoShapeLayer = LayerBase & {
  kind: 'shape';
  color: string;
  /** Corner radius, in percent of the shorter side of the picture. */
  radius?: number;
};

/** A picture the user adds: `src` is {{fieldId}} of an image field. It fills the box ('cover' crops, 'contain' shows all of it); with no picture yet the box shows a grey stand-in. */
export type PromoImageLayer = LayerBase & {
  kind: 'image';
  src: string;
  fit?: 'cover' | 'contain';
  /** Corner radius, in percent of the shorter side of the picture. */
  radius?: number;
};

export type PromoLayer = PromoTextLayer | PromoShapeLayer | PromoImageLayer | PromoCounterLayer | PromoChartLayer;

export type PromoScene = {
  /** Seconds from the start of the video. A scene is on screen from start up to end. */
  start: number;
  end: number;
  /** Drawn first, bottom to top. A background may be a colour or a {{field}}. */
  background?: string;
  layers: PromoLayer[];
};

export type PromoCaptionPosition = 'top' | 'middle' | 'bottom';

/** `offset` is in percent of the picture's height and moves a bottom or top caption towards the centre (more than 0) or the edge (less than 0). */
export type PromoCaptionPlacement = { position: PromoCaptionPosition; offset?: number };

export type PromoTemplate = {
  id: string;
  name: string;
  category: PromoCategory;
  aspect: PromoAspect;
  durationSec: number;
  /** One line for the gallery card: what the video shows. */
  summary?: string;
  /**
   * Where burned-in captions may go, when the template keeps text where the Reel Maker's captions would sit (APP-233). Left out, captions sit where the
   * Reel Maker puts them: on the bottom edge, in a vertical picture a fifth of the height up. src/promo/promoCaptions.ts checks the numbers.
   */
  captions?: PromoCaptionPlacement;
  background: string;
  /** Stop motion: the picture changes only this many times a second. */
  stepFps?: number;
  /** Fine paper grain over the background. */
  grain?: boolean;
  fields: PromoField[];
  scenes: PromoScene[];
};

/** What the user typed, by field id. Colours are strings like #1B2430. */
export type PromoValues = Record<string, string>;

export const PROMO_SIZES: Record<PromoAspect, { width: number; height: number }> = {
  '9:16': { width: 1080, height: 1920 },
  '16:9': { width: 1920, height: 1080 },
};
