/**
 * Sync rules for the design system (plan 50). The counts below may only go down: when you remove
 * some, lower the number in the same change. Do not raise a number to make a change pass; use a
 * token or a shared class.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const LIMITS = { hexColoursInComponents: 303, importantInIndexCss: 86 };

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (path: string) => readFileSync(join(root, path), 'utf8').replace(/\r\n/g, '\n');
const walk = (folder: string): string[] => readdirSync(join(root, folder)).flatMap((name) => {
  const path = `${folder}/${name}`;
  return statSync(join(root, path)).isDirectory() ? walk(path) : [path];
});

test('components gain no new hard-coded colours', () => {
  const count = walk('src')
    .filter((path) => path.endsWith('.tsx') && !path.endsWith('.test.tsx'))
    .reduce((sum, path) => sum + (read(path).match(/#[0-9a-fA-F]{6}\b/g)?.length ?? 0), 0);
  assert.ok(count <= LIMITS.hexColoursInComponents, `${count} hex colours in .tsx files, the limit is ${LIMITS.hexColoursInComponents}`);
});

test('no text is set smaller than the smallest size', () => {
  const small = walk('src').filter((path) => path.endsWith('.tsx') && /text-\[[1-9](\.\d+)?px\]/.test(read(path)));
  assert.deepEqual(small, [], 'use text-[10px], which index.css raises to the smallest token');
});

test('no stylesheet sets text under 13px', () => {
  const files = ['index.css', ...walk('src').filter((path) => path.endsWith('.css'))];
  const small = files.flatMap((path) => [...read(path).matchAll(/font-size:\s*([0-9]*\.?[0-9]+)(px|rem)\b/g)]
    // The root size is 14px in a narrow window, so that is what one rem is worth at the least (audit F-0170).
    .filter(([, value, unit]) => Number(value) > 0 && Number(value) * (unit === 'rem' ? 14 : 1) < 13)
    .map(([rule]) => `${path}: ${rule}`));
  assert.deepEqual(small, [], 'use var(--fs-2xs) or larger');
});

test('no component writes text under 13px into a style', () => {
  const files = walk('src').filter((path) => path.endsWith('.tsx') && !path.includes('.test.'));
  const small = files.flatMap((path) => [...read(path).matchAll(/fontSize: ['"]?([0-9.]+)(px|rem)?['"]?(?=[,\s}])/g)]
    .map(([rule, value, unit]) => [rule, Number(value) * (unit === 'rem' ? 16 : 1)] as const)
    .filter(([, size]) => size > 2 && size < 13)
    .map(([rule]) => `${path}: ${rule}`));
  assert.deepEqual(small, [], "use 'var(--fs-2xs)' or larger");
});

test('index.css gains no new !important', () => {
  const count = read('index.css').match(/!important/g)?.length ?? 0;
  assert.ok(count <= LIMITS.importantInIndexCss, `${count} uses of !important, the limit is ${LIMITS.importantInIndexCss}`);
});

test('the shared button classes are each defined once', () => {
  const lines = read('index.css').split('\n');
  for (const name of ['app-button', 'app-primary', 'app-secondary', 'app-quiet']) {
    const definitions = lines.filter((line) => new RegExp(String.raw`^\.${name}(\s*\{|, \.${name}:hover \{)`).test(line));
    assert.equal(definitions.length, 1, `.${name} is defined ${definitions.length} times; add a variant class in place of a second definition`);
  }
});

test('DESIGN.md names the same colours as index.css', () => {
  const css = read('index.css');
  const block = (start: string) => css.slice(css.indexOf(start), css.indexOf('\n}', css.indexOf(start)));
  const dark = block(':root {\n  /* Type scale');
  const light = block('body[data-theme="light"] {\n  --app-bg');
  const rows = [...read('DESIGN.md').matchAll(/^\| `(--app-[a-z-]+)` \| `(#[0-9a-f]{6})` \| `(#[0-9a-f]{6})` \|/gim)];
  assert.ok(rows.length >= 12, 'the colour table of DESIGN.md is missing');
  for (const [, token, inDark, inLight] of rows) {
    assert.ok(dark.includes(`${token}: ${inDark};`), `${token} dark is not ${inDark} in index.css`);
    assert.ok(light.includes(`${token}: ${inLight};`), `${token} light is not ${inLight} in index.css`);
  }
});

test('DESIGN.md names the same colours as the default style', async () => {
  const { DEFAULT_DESIGN_STYLE, findDesignStyle } = await import('./designStyles.ts');
  const style = findDesignStyle(DEFAULT_DESIGN_STYLE);
  assert.ok(style);
  const rows = [...read('DESIGN.md').matchAll(/^\| `([a-z]+)` \| `(#[0-9a-f]{6})` \| `(#[0-9a-f]{6})` \|$/gm)];
  assert.ok(rows.length >= 10, 'the default style table of DESIGN.md is missing');
  for (const [, token, dark, light] of rows) {
    assert.equal(style.dark[token as keyof typeof style.dark], dark, `${token} dark`);
    assert.equal(style.light[token as keyof typeof style.light], light, `${token} light`);
  }
});

test('a page whose content can be taller than the window scrolls: no page root hides its vertical overflow', () => {
  // The first element a *Workspace.tsx page returns is the page root. If its rule hides vertical
  // overflow, anything below the window edge is cut off (the Topics table was, until it scrolled).
  // Give the root overflow-y: auto, or wrap the page in app-page-scroll, instead.
  const css = [read('index.css'), ...walk('src').filter((path) => path.endsWith('.css')).map(read)].join(String.fromCharCode(10));
  // A tool page may hide overflow on its root when every panel inside it scrolls on its own (DESIGN.md, Scrolling).
  const panelsScroll = new Set(['brand-kit']);
  const hidden: string[] = [];
  for (const file of walk('src/workspaces').filter((path) => /Workspace\.tsx$/.test(path))) {
    const root = read(file).match(/return \(?\s*<div className="([a-z0-9_-]+)"/i)?.[1];
    if (!root || panelsScroll.has(root)) continue;
    for (const rule of css.matchAll(new RegExp(`^[.]${root}[ ]*[{]([^}]*)[}]`, 'gm'))) {
      const body = rule[1];
      if (/overflow(-y)?:\s*hidden/.test(body) && !/overflow-y:\s*(auto|scroll)/.test(body)) hidden.push(`${file} (.${root})`);
    }
  }
  assert.deepEqual(hidden, [], `these pages hide vertical overflow on their root, so a long page is cut off: ${hidden.join(', ')}`);
});
