/**
 * Real lights for the lighting plan. Brightness, beam and watts come from the maker's own page or data sheet, named in `source`.
 * What could not be read there is marked: `estimate` (the whole light) or `beamEstimate` (only the beam angle).
 */
export type LightHead = {
  id: string;
  label: string;
  /** Full angle at which the light falls to half, in degrees. 360 = shines to all sides. */
  beamDeg: number;
  beamEstimate?: boolean;
  /** [distance in m, lux in the middle of the beam], at the light's colour `kelvin`. */
  lux: [number, number][];
};
export type LightFixture = {
  id: string;
  label: string;
  kind: 'spot' | 'panel' | 'tube' | 'practical';
  /** Highest input power. */
  watts: number;
  kelvin: number;
  heads: LightHead[];
  source: string;
  url?: string;
  estimate?: boolean;
};

const APUTURE = 'https://help.aputure.com/en';
const AMARAN = 'https://help.amarancreators.com/en';
const head = (id: string, label: string, beamDeg: number, lux: [number, number][], beamEstimate = false): LightHead => ({ id, label, beamDeg, lux, ...(beamEstimate ? { beamEstimate } : {}) });

export const LIGHT_FIXTURES: LightFixture[] = [
  { id: 'aputure-ls-600d-pro', label: 'Aputure LS 600d Pro', kind: 'spot', watts: 720, kelvin: 5600, source: 'Aputure Help Center, LS 600d Pro photometrics', url: `${APUTURE}/ls600d-pro/photometrics-and-specifications`,
    heads: [head('reflector', 'Hyper Reflector', 55, [[1, 98500], [3, 8500], [5, 3000]], true), head('bare', 'No reflector', 110, [[1, 22150], [3, 2600], [5, 1020]], true)] },
  { id: 'aputure-ls-300d-ii', label: 'Aputure LS 300d II', kind: 'spot', watts: 350, kelvin: 5500, source: 'Aputure Help Center, LS 300d II photometrics (the page does not say which reflector)', url: `${APUTURE}/ls300d-ii/photometrics-and-specifications`,
    heads: [head('standard', 'As measured by the maker', 55, [[1, 45000], [3, 3500], [5, 1200]], true)] },
  { id: 'aputure-storm-1200x', label: 'Aputure STORM 1200x', kind: 'spot', watts: 1450, kelvin: 5600, source: 'Aputure Help Center, STORM 1200x photometrics', url: `${APUTURE}/storm-1200x-technical-specifications-and-photometrics`,
    heads: [head('reflector-45', '45 degree reflector', 45, [[2, 46000], [3, 19800], [5, 7070]]), head('reflector-30', '30 degree reflector', 30, [[2, 104000], [3, 41800], [5, 14100]]), head('reflector-15', '15 degree reflector', 15, [[2, 209000], [3, 96100], [5, 33300]]), head('bare', 'No reflector', 110, [[2, 18900], [3, 8490], [5, 3230], [7, 1640]], true)] },
  { id: 'aputure-nova-p300c', label: 'Aputure NOVA P300c', kind: 'panel', watts: 360, kelvin: 5500, source: 'Aputure Help Center, NOVA P600c and P300c photometrics', url: `${APUTURE}/nova-p600c-p300c/photometrics-technical-specifications`,
    heads: [head('panel', 'Panel', 110, [[1, 9000], [3, 1100], [5, 430]], true)] },
  { id: 'aputure-nova-p600c', label: 'Aputure NOVA P600c', kind: 'panel', watts: 720, kelvin: 5600, source: 'Aputure Help Center, NOVA P600c and P300c photometrics', url: `${APUTURE}/nova-p600c-p300c/photometrics-technical-specifications`,
    heads: [head('panel', 'Panel', 110, [[1, 17520], [3, 2167], [5, 847]], true)] },
  { id: 'aputure-mc-mini', label: 'Aputure MC Mini', kind: 'panel', watts: 5, kelvin: 5600, source: 'Aputure Help Center, MC Mini technical specifications', url: `${APUTURE}/mc-mini/technical-specifications`,
    heads: [head('panel', 'Panel', 110, [[0.3, 1100], [0.5, 400], [1, 100]], true)] },
  { id: 'amaran-200d-s', label: 'amaran 200d S', kind: 'spot', watts: 221, kelvin: 5600, source: 'amaran Help Center, 100d S and 200d S photometrics', url: `${AMARAN}/amaran-100ds-200ds/photometrics-technical-specifications`,
    heads: [head('reflector', 'Reflector', 26, [[1, 55800], [3, 5730], [5, 2021]]), head('bare', 'No reflector', 111, [[1, 7890], [3, 945], [5, 364]])] },
  { id: 'amaran-100d-s', label: 'amaran 100d S', kind: 'spot', watts: 110.9, kelvin: 5600, source: 'amaran Help Center, 100d S and 200d S photometrics', url: `${AMARAN}/amaran-100ds-200ds/photometrics-technical-specifications`,
    heads: [head('reflector', 'Reflector', 17, [[1, 34600], [3, 3750], [5, 1302]]), head('bare', 'No reflector', 111, [[1, 4060], [3, 490], [5, 189]])] },
  { id: 'amaran-60x-s', label: 'amaran 60x S', kind: 'spot', watts: 78, kelvin: 5600, source: 'amaran Help Center, 60x S photometrics', url: `${AMARAN}/amaran-60xs/photometrics-technical-specifications`,
    heads: [head('reflector', 'Reflector', 14, [[1, 33300], [3, 3510]]), head('bare', 'No reflector', 109, [[1, 2427], [3, 288]])] },
  { id: 'amaran-150c', label: 'amaran 150c', kind: 'spot', watts: 180, kelvin: 5600, source: 'amaran Help Center, 150c and 300c photometrics', url: `${AMARAN}/amaran-150c-300c/photometrics-technical-specifications`,
    heads: [head('reflector', 'Reflector', 55, [[1, 15610], [3, 1322], [5, 462]], true), head('bare', 'No reflector', 110, [[1, 5300], [3, 629], [5, 248]], true)] },
  { id: 'amaran-300c', label: 'amaran 300c', kind: 'spot', watts: 360, kelvin: 5600, source: 'amaran Help Center, 150c and 300c photometrics', url: `${AMARAN}/amaran-150c-300c/photometrics-technical-specifications`,
    heads: [head('reflector', 'Reflector', 55, [[1, 26580], [3, 2351], [5, 848]], true), head('bare', 'No reflector', 110, [[1, 9370], [3, 1140], [5, 448]], true)] },
  { id: 'amaran-p60c', label: 'amaran P60c', kind: 'panel', watts: 78, kelvin: 5600, source: 'amaran Help Center, P60c and P60x photometrics', url: `${AMARAN}/amaran-p60c-p60x/photometrics-and-technical-specifications`,
    heads: [head('panel', 'Panel', 45, [[0.5, 20000], [1, 5900], [2, 1550]])] },
  { id: 'amaran-p60x', label: 'amaran P60x', kind: 'panel', watts: 78, kelvin: 5600, source: 'amaran Help Center, P60c and P60x photometrics', url: `${AMARAN}/amaran-p60c-p60x/photometrics-and-technical-specifications`,
    heads: [head('panel', 'Panel', 45, [[0.5, 18120], [1, 5070], [2, 1328]])] },
  { id: 'amaran-f21c', label: 'amaran F21c', kind: 'panel', watts: 120, kelvin: 5600, source: 'amaran Help Center, flexible lights photometrics', url: `${AMARAN}/amaran-flexible-lights/photometrics-and-technical-specifications`,
    heads: [head('panel', 'Panel', 110, [[0.5, 11420], [1, 3360], [3, 403]], true)] },
  { id: 'amaran-f22x', label: 'amaran F22x', kind: 'panel', watts: 240, kelvin: 5600, source: 'amaran Help Center, flexible lights photometrics', url: `${AMARAN}/amaran-flexible-lights/photometrics-and-technical-specifications`,
    heads: [head('panel', 'Panel', 110, [[0.5, 23270], [1, 6960], [3, 824], [5, 317]], true)] },
  ...([
    ['arri-150', 'ARRI 150 Fresnel', 150, [14, 30, 44], [[4104, 456, 164], [1899, 211, 76], [1503, 167, 60]]],
    ['arri-300-plus', 'ARRI 300 Plus Fresnel', 300, [15, 30, 55], [[16803, 1867, 672], [9000, 1000, 360], [4500, 500, 180]]],
    ['arri-650-plus', 'ARRI 650 Plus Fresnel', 650, [13, 30, 54], [[52750, 5861, 2110], [22750, 2528, 910], [10750, 1194, 430]]],
  ] as [string, string, number, number[], number[][]][]).map(([id, label, watts, beams, lux]): LightFixture => ({
    id, label, kind: 'spot', watts, kelvin: 3200, source: 'ARRI Fresnel overview poster, August 2022', url: 'https://www.arri.com/resource/blob/188698/08dceac882ecfd6d1e21035732f21ecd/arri-fresnel-overview-poster-en-data.pdf',
    heads: [2, 1, 0].map((i) => head(['spot', 'middle', 'flood'][i], ['Spot', 'Middle', 'Flood'][i], beams[i], [[1, lux[i][0]], [3, lux[i][1]], [5, lux[i][2]]])),
  })),
  { id: 'arri-skypanel-s60-c', label: 'ARRI SkyPanel S60-C', kind: 'panel', watts: 400, kelvin: 5600, source: 'ARRI SkyPanel S60-C data sheet, September 2022', url: 'https://www.arri.com/resource/blob/31124/a3ef8cd7d9f50f5dcd314e9e1b2299de/arri-skypanel-s60-c-data-sheet-en-data.pdf',
    heads: [head('panel', 'Standard diffusion', 105, [[3, 1535], [5, 553], [7, 282], [9, 171]])] },
  { id: 'arri-skypanel-s30-c', label: 'ARRI SkyPanel S30-C', kind: 'panel', watts: 200, kelvin: 5600, source: 'ARRI SkyPanel S30-C data sheet', url: 'https://www.arri.com/resource/blob/31090/b37978dd79e08f9a93ca207b2c3e74c2/arri-skypanel-s30-c-data-sheet-es-data.pdf',
    heads: [head('panel', 'Standard diffusion', 105, [[3, 782], [5, 282], [7, 144], [9, 87]], true)] },
  { id: 'nanlite-forza-300b-ii', label: 'Nanlite Forza 300B II', kind: 'spot', watts: 350, kelvin: 5600, source: 'Nanlite US product page, Forza 300B II (the page also names a higher figure for the reflector; the table is used)', url: 'https://nanliteus.com/products/forza-300b-ii-bi-color-led-spotlight',
    heads: [head('reflector', '55 degree reflector', 55, [[1, 43480], [2, 9275], [3, 4016]]), head('bare', 'No reflector', 120, [[1, 13790], [2, 3440], [3, 1682]])] },
  { id: 'amaran-t4c', label: 'amaran T4c tube', kind: 'tube', watts: 50, kelvin: 5600, estimate: true, source: 'Estimate: the maker names 744 lux at 1 m, but the data sheet itself was not checked',
    heads: [head('tube', 'Tube', 150, [[1, 744]], true)] },
  { id: 'led-bulb-9w', label: 'Room lamp, 9 W LED bulb', kind: 'practical', watts: 9, kelvin: 2700, estimate: true, source: 'Estimate: about 800 lumen to all sides, a common value for a 9 W bulb',
    heads: [head('bulb', 'Open bulb', 360, [[1, 64]], true)] },
];
export const fixtureById = (id: string | undefined): LightFixture | undefined => LIGHT_FIXTURES.find((entry) => entry.id === id);
export const headOf = (fixture: LightFixture, id: string | undefined): LightHead => fixture.heads.find((entry) => entry.id === id) ?? fixture.heads[0];

export type ShaperId = 'softbox' | 'grid' | 'diffusion' | 'bounce' | 'flag' | 'barndoors';
export type LightShaper = { id: ShaperId; label: string; soft: boolean; note: string };
/** What a shaper takes away depends on its cloth and size, so all of these are estimates. */
export const LIGHT_SHAPERS: LightShaper[] = [
  // amaran publishes its F21c and F22x with and without the softbox: 0.60 to 0.73 of the light is left.
  { id: 'softbox', label: 'Softbox', soft: true, note: 'Soft and wide. About two thirds of the light is left.' },
  { id: 'grid', label: 'Grid', soft: false, note: 'Keeps the light narrow, up to 50 degrees.' },
  { id: 'diffusion', label: 'Diffusion', soft: true, note: 'A white cloth in front. About half of the light is left.' },
  { id: 'bounce', label: 'Bounce board', soft: true, note: 'The lamp shines at a white board. Put the light where the board is.' },
  { id: 'flag', label: 'Black flag', soft: false, note: 'Cuts the light on one side.' },
  { id: 'barndoors', label: 'Barn doors', soft: false, note: 'Cut the light left and right, 40 degrees stay open.' },
];
export const shaperById = (id: string | undefined): LightShaper | undefined => LIGHT_SHAPERS.find((entry) => entry.id === id);
