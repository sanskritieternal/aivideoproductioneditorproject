/** APP-1310: numbers on filled sliders and the yellow light icons must be readable in both themes. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (name: string) => readFileSync(new URL(name, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const css = read('./setPro.css');
const ui = read('./ui.tsx');

type Rgb = number[];
const hex = (value: string): Rgb => [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16));
const mix = (top: Rgb, under: Rgb, share: number): Rgb => top.map((v, i) => v * share + under[i] * (1 - share));
const light = (rgb: Rgb) => rgb.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a: Rgb, b: Rgb) => { const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };

const block = (start: string) => css.slice(css.indexOf(start), css.indexOf('\n}', css.indexOf(start)));
const themes = { dark: block('.sdx-root {'), light: block('body[data-theme="light"] .sdx-root {') };
const token = (theme: keyof typeof themes, name: string) => {
  const found = new RegExp(`${name}: (#[0-9a-f]{6});`).exec(themes[theme]);
  assert.ok(found, `${name} is missing in the ${theme} theme`);
  return hex(found[1]);
};
const action = hex('#4f46e5'); // --app-action-bg in index.css

test('the slider fill lies under the number', () => {
  assert.match(css, /\.sdx-num \{[^}]*isolation: isolate/);
  assert.match(css, /\.sdx-num__fill \{[^}]*z-index: -1/);
});

test('the number on a filled slider is readable in both themes', () => {
  assert.ok(contrast(token('dark', '--sdx-text'), mix(action, token('dark', '--sdx-field'), 0.75)) >= 4.5);
  assert.match(css, /body\[data-theme="light"\] \.sdx-num__fill \{ background: var\(--sdx-accent-soft\); opacity: 1; \}/);
  assert.ok(contrast(token('light', '--sdx-text'), mix(action, token('light', '--sdx-field'), 0.35)) >= 4.5);
});

test('light icons stand out from the panel in both themes', () => {
  assert.ok(!ui.includes('#ffd27a'), 'the light icons take their colour from the theme');
  for (const theme of ['dark', 'light'] as const) {
    for (const surface of ['--sdx-panel', '--sdx-field-dim']) {
      assert.ok(contrast(token(theme, '--sdx-icon-light'), token(theme, surface)) >= 3, `${theme} ${surface}`);
    }
  }
});

test('camera and object icons, and the active-camera mark, stand out in both themes (APP-1311)', () => {
  assert.ok(!ui.includes('#9fc2ff') && !ui.includes('#f0a66a'), 'the icons take their colour from the theme');
  for (const theme of ['dark', 'light'] as const) {
    for (const name of ['--sdx-icon-camera', '--sdx-icon-object', '--sdx-active']) {
      for (const surface of ['--sdx-panel', '--sdx-field-dim']) {
        assert.ok(contrast(token(theme, name), token(theme, surface)) >= 3, `${theme} ${name} on ${surface}`);
      }
    }
  }
});
