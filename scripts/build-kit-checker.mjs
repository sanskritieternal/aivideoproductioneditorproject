// Bundles the app's project check into one file for the generator kit: src/scriptgen/kit/docs/tools/check.mjs.
//   node scripts/build-kit-checker.mjs          writes the bundle
//   node scripts/build-kit-checker.mjs --check  fails when the bundle on disk is not what the code makes now (a test runs this)
import { build } from 'esbuild';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const entry = join(root, 'src/scriptgen/kit/checkCli.ts');
const out = join(root, 'src/scriptgen/kit/docs/tools/check.mjs');

const HEADER = '// Production Bible project checker. Made by the AI Video Production Editor (scripts/build-kit-checker.mjs); do not edit by hand.\n// Usage: node check.mjs <project folder>   (library.json must sit beside this file)\n';

export const bundle = async () => {
  const result = await build({ entryPoints: [entry], bundle: true, write: false, platform: 'node', format: 'esm', target: 'node18', legalComments: 'none', minify: false, logLevel: 'silent' });
  return HEADER + result.outputFiles[0].text.replace(/\r\n/g, '\n');
};

const text = await bundle();
if (process.argv.includes('--check')) {
  const have = existsSync(out) ? readFileSync(out, 'utf8').replace(/\r\n/g, '\n') : '';
  if (have !== text) { console.error('The kit checker is out of date. Run: node scripts/build-kit-checker.mjs'); process.exit(1); }
  console.log('The kit checker is up to date.');
} else {
  writeFileSync(out, text);
  console.log(`Wrote ${out} (${text.length} characters).`);
}
