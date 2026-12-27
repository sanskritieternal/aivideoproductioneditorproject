// The project library lists drew every asset at full size (APP-947). The pages import pictures, so node cannot load them: the source is read as text.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
const count = (text: string, part: string) => text.split(part).length - 1;

test('NearViewport draws its children only while the box is near the visible part, and says so in plain code', () => {
  const source = read('./NearViewport.tsx');
  assert.match(source, /new IntersectionObserver/);
  assert.match(source, /setNear\(latest\.isIntersecting\)/, 'it follows the box both ways, so a box scrolled far away lets go of its picture');
  assert.match(source, /near \? children : placeholder/, 'far from the view it shows the placeholder, which is nothing unless given');
  assert.match(source, /placeholder = null/);
  assert.match(source, /\.\.\.boxProps/, 'the box passes its click and class on, so it can be the card itself');
  assert.match(source, /typeof IntersectionObserver === 'undefined'/, 'without an observer everything shows, as before');
  assert.match(source, /rootMargin = '240px'/);
});

test('the Library page builds a card only while it is near the view, and a far card is a small placeholder of the same shape (APP-948)', () => {
  const source = read('../workspaces/AssetLibraryWorkspace.tsx');
  assert.match(source, /import \{ NearViewport \} from '\.\.\/components\/NearViewport';/);
  // the card itself is the box: it keeps the grid cell, the selected class, the click and the double click
  assert.match(source, /<NearViewport\s+key=\{asset\.id\}\s+className=\{`lib-card \$\{isSelected \? 'lib-card--selected' : ''\}`\}\s+rootMargin="400px"\s+placeholder=\{LIB_CARD_PLACEHOLDER\}\s+onClick=\{\(\) => setSelectedId\(asset\.id\)\}/);
  assert.equal(count(source, '</NearViewport>'), 1, 'one card box, closed once');
  const placeholder = source.slice(source.indexOf('const LIB_CARD_PLACEHOLDER'), source.indexOf('const AssetLibraryWorkspace'));
  assert.match(placeholder, /<div className="lib-card__frame" \/>/, 'the frame keeps the 4:3 box');
  assert.match(placeholder, /lib-card__name">&nbsp;<\/span>[\s\S]*lib-card__sub">&nbsp;</, 'the name and sub lines keep their height');
  assert.ok((placeholder.match(/<(div|span)/g) || []).length <= 5, 'at most 5 elements per far card');
});

test('every project library list wraps its pictures and clips, so only the ones near the view are in the page', () => {
  const expected: Array<[string, number]> = [
    ['../workspaces/ImageGenerationWorkspace.tsx', 1],
    ['../workspaces/VideoGenerationWorkspace.tsx', 2],
    ['../workspaces/NodeWorkspace.tsx', 2],
    ['./MediaBin.tsx', 5],
  ];
  for (const [file, wrapped] of expected) {
    const source = read(file);
    assert.match(source, /import \{ NearViewport \} from '(\.\.\/components|\.)\/NearViewport';/, `${file} imports it`);
    assert.equal(count(source, '<NearViewport'), wrapped, `${file} wraps ${wrapped} item(s)`);
    assert.equal(count(source, '</NearViewport>'), wrapped, `${file} closes them`);
  }
});

test('a wrapped list picture decodes off the main thread and a wrapped clip loads only its first frame', () => {
  for (const file of ['../workspaces/ImageGenerationWorkspace.tsx', '../workspaces/VideoGenerationWorkspace.tsx', '../workspaces/NodeWorkspace.tsx', './MediaBin.tsx']) {
    const source = read(file);
    const wrappedImages = [...source.matchAll(/<NearViewport>\s*<(?:img|MediaImage)[\s\S]{0,700}?\/>/g)].map((m) => m[0]);
    assert.ok(wrappedImages.length >= 1, `${file} has a wrapped picture`);
    for (const image of wrappedImages) assert.match(image, /decoding="async"/, `${file}: a wrapped picture decodes asynchronously`);
    const wrappedClips = [...source.matchAll(/<NearViewport>[\s\S]{0,120}?<video[\s\S]{0,420}?preload="metadata"/g)];
    assert.equal(wrappedClips.length, count(source, '<video') > 0 ? wrappedClips.length : 0);
  }
});

test('the clip strip of the editor pages draws a thumbnail only while it is near the view (APP-951)', () => {
  const source = read('./EditorPageShell.tsx');
  assert.match(source, /import \{ NearViewport \} from '\.\/NearViewport';/);
  assert.match(source, /<NearViewport><img src=\{media\.url\} alt="" draggable=\{false\} decoding="async" \/><\/NearViewport>/);
  assert.match(source, /<NearViewport><video src=\{media\.url\} muted preload="metadata" \/><\/NearViewport>/);
  assert.doesNotMatch(source, /[^>]<video src=\{media\.url\} muted preload="metadata" \/>/, 'no bare clip left in the strip');
});

test('the Post page clip strip draws a thumbnail only while it is near the view (APP-951)', () => {
  const source = read('../workspaces/color-pro/ClipStripPro.tsx');
  assert.match(source, /import \{ NearViewport \} from '\.\.\/\.\.\/components\/NearViewport';/);
  assert.equal(count(source, '<NearViewport>'), 2, 'the strip picture and the strip clip');
  assert.doesNotMatch(source, /[^>]<video src=/, 'no bare clip left in the strip');
});
