import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { encodeFilePath, filePathOf, fileUrlOf } from './fileUrl.ts';
import { toFileUrl, relativePathInsideProject } from '../services/projectService.ts';
import { fileUrlInProject } from '../services/stabilizeClip.ts';
import { relativeClipPath, savedClipFileUrl } from '../services/stripClipAudio.ts';
import { reelMediaItem } from '../reel/reelSession.ts';
import { pickMediaUrl } from '../mcp/mediaInput.ts';

const nameIn = (url: string) => decodeURIComponent(new URL(url).pathname);

test('a # or ? in a file or folder name stays part of the name', () => {
  assert.equal(fileUrlOf('F:\\Film #1\\a b.mp4'), 'file:///F:/Film%20%231/a%20b.mp4');
  assert.equal(nameIn(fileUrlOf('/home/me/what? #2 50%.mp4')), '/home/me/what? #2 50%.mp4');
  assert.equal(encodeFilePath('F:/plain/été & co.mp4'), encodeURI('F:/plain/été & co.mp4'), 'other names are written as before');
});

test('every place that writes a file address keeps the name whole', () => {
  const folder = 'F:\\Film #1';
  assert.equal(nameIn(toFileUrl(folder, 'media/videos/a.mp4')), '/F:/Film #1/media/videos/a.mp4');
  assert.equal(relativePathInsideProject(folder, toFileUrl(folder, 'media/videos/a #2.mp4')), 'media/videos/a #2.mp4');
  assert.equal(nameIn(fileUrlInProject(folder, 'media/videos/a.mp4')), '/F:/Film #1/media/videos/a.mp4');
  assert.match(nameIn(savedClipFileUrl(folder, 6) as string), /^\/F:\/Film #1\/media\/videos\//);
  assert.equal(nameIn(reelMediaItem('F:\\out\\ad #3.mp4', 5, 'Ad').url), '/F:/out/ad #3.mp4');
  assert.equal(nameIn(pickMediaUrl({} as never, { videoPath: 'F:\\in\\clip #4.mp4' }, 'video') as string), '/F:/in/clip #4.mp4');
});

test('a clip is found inside a project folder with a # in its name, by address and by plain path', () => {
  const folder = 'F:\\Film #1';
  assert.equal(relativeClipPath(folder, `${toFileUrl(folder, 'media/videos/a.mp4')}?v=2`), 'media/videos/a.mp4');
  assert.equal(relativeClipPath(folder, 'F:\\Film #1\\media\\videos\\a.mp4'), 'media/videos/a.mp4');
});

test('filePathOf gives back the plain path of a file address, and leaves a plain path as it is', () => {
  for (const path of ['F:\\Film #1\\a b?.mp4', 'C:\\वीडियो\\100%.mp4']) assert.equal(filePathOf(fileUrlOf(path)), path);
  assert.equal(filePathOf('F:/clips/a.mp4'), 'F:\\clips\\a.mp4');
  assert.equal(filePathOf('F:\\clips\\a.mp4'), 'F:\\clips\\a.mp4');
  assert.equal(filePathOf('file:///home/me/a%20b.mp4'), '/home/me/a b.mp4');
  assert.equal(filePathOf('/home/me/a.mp4'), '/home/me/a.mp4');
  assert.equal(filePathOf('file://server/share/a.mp4'), '\\\\server\\share\\a.mp4');
  assert.equal(filePathOf('file:///F:/bad%ZZ.mp4'), 'file:///F:/bad%ZZ.mp4');
});

test('tools that need a plain path do not use the address the agent connection gives them', () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  assert.match(fs.readFileSync(path.join(root, 'clipping/ClippingWorkspace.tsx'), 'utf8'), /openPath\(filePathOf\(args\.videoPath\)\)/);
});

test('no other code writes a file address with bare encodeURI', () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const wrong: string[] = [];
  for (const entry of fs.readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !/\.tsx?$/.test(entry.name) || /\.test\.tsx?$/.test(entry.name) || entry.name === 'fileUrl.ts') continue;
    const file = path.join(entry.parentPath, entry.name);
    fs.readFileSync(file, 'utf8').split('\n').forEach((line, index) => {
      if (/encodeURI\(/.test(line) && /file:\/\/|normalized/.test(line)) wrong.push(`${path.relative(root, file)}:${index + 1}`);
    });
  }
  assert.deepEqual(wrong, [], 'use fileUrlOf or encodeFilePath from src/utils/fileUrl.ts');
});
