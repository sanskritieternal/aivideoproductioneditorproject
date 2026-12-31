import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createBrowserRuntime } from '../workspaces/sound-pro/engine/runtime.ts';

// Temporary addresses that Media, a copy or Undo still use must not be released, and a file address
// must be a real one (audit F-0002, F-0007, F-0008, F-0095).

const source = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('the Moodboard and Set Design never release a picture, model or recording address', () => {
  assert.doesNotMatch(source('../workspaces/MoodboardWorkspace.tsx'), /revokeObjectURL/);
  // Set Design releases only the address of a script or list it has just made for a download.
  for (const file of ['../workspaces/SetDesignWorkspace.tsx', '../workspaces/set-pro/SetProWorkspace.tsx', '../workspaces/set-pro/SkyAndRender.tsx', '../workspaces/set-pro/AiToolsPanel.tsx', '../workspaces/set-pro/CameraMovePanel.tsx', '../setdesign/cameraPlayer.ts', '../setdesign/director.ts']) {
    assert.doesNotMatch(source(file), /revokeObjectURL\((removed\.url|target\.url|asset\.url|item\.url)\)|objectUrlsRef/, file);
  }
});

test('a mixdown written into a Windows project folder has an address the save can read', async () => {
  const before = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { electron: { project: { writeProjectFile: async () => ({ ok: true }) } } } });
  try {
    const written = await createBrowserRuntime().writeProjectFile('C:\\Users\\Me\\My Films\\Test', 'exports/audio/Mixdown.wav', new Uint8Array([1]));
    assert.equal(written.url, 'file:///C:/Users/Me/My%20Films/Test/exports/audio/Mixdown.wav');
    assert.equal(new URL(written.url).pathname, '/C:/Users/Me/My%20Films/Test/exports/audio/Mixdown.wav');
  } finally {
    if (before) Object.defineProperty(globalThis, 'window', before);
    else delete (globalThis as { window?: unknown }).window;
  }
});

test('every Replicate picture is downloaded, never kept as a link that expires', () => {
  const service = source('./replicateService.ts');
  assert.match(service, /ensureDisplayableImageUrl = async \(url: string\): Promise<string> => \{\s*return ensureDisplayableFileUrl\(url, \{ forceDownload: true \}\);/);
  assert.doesNotMatch(service, /url: output, \/\/ Replicate URL/);
});
