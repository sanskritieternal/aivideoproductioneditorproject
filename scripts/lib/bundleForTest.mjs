/** Bundles one app component with esbuild, with React swapped for scripts/lib/miniReact.mjs, so a node test can run it. */
import { build } from 'esbuild';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(fileURLToPath(new URL('../..', import.meta.url)));

export const loadComponent = async (entry) => {
  const folder = await mkdtemp(join(tmpdir(), 'mini-react-'));
  const out = join(folder, 'bundle.mjs');
  const mini = join(root, 'scripts/lib/miniReact.mjs');
  await build({
    stdin: { contents: `export * from './${entry}'; export * as module from './${entry}'; export { mount, createElement } from './scripts/lib/miniReact.mjs';`, resolveDir: root, loader: 'ts' },
    bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'silent', jsx: 'automatic',
    alias: { 'react/jsx-runtime': mini, 'react/jsx-dev-runtime': mini, 'react-dom': mini, react: mini },
    loader: { '.css': 'empty', '.svg': 'text', '.png': 'empty', '.jpg': 'empty', '.webp': 'empty' },
    define: { 'import.meta.glob': '__viteGlob', 'import.meta.env.DEV': 'false', 'import.meta.env.PROD': 'true' },
    banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url); const __viteGlob = () => ({});" },
  });
  try { return await import(pathToFileURL(out).href); } finally { await rm(folder, { recursive: true, force: true }); }
};
