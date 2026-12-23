#!/usr/bin/env node
import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = process.cwd();
const testFiles = [];

const walk = (dir, predicate) => {
  for (const entry of readdirSync(dir)) {
    const fullPath = join(dir, entry);
    const stats = statSync(fullPath);
    if (stats.isDirectory()) {
      walk(fullPath, predicate);
      continue;
    }
    if (stats.isFile() && predicate(entry, fullPath)) {
      testFiles.push(relative(root, fullPath));
    }
  }
};

walk(join(root, 'src'), (entry) => entry.endsWith('.test.ts') || entry.endsWith('.test.tsx'));
walk(join(root, 'electron'), (entry) => entry.endsWith('.test.js'));
walk(join(root, 'scripts'), (entry) => entry.endsWith('.test.mjs'));

testFiles.sort();

if (testFiles.length === 0) {
  console.error('No test files found.');
  process.exit(1);
}

// --experimental-transform-types lets a test load a module that uses an enum or a constructor parameter property (src/types.ts has enums).
// Several integration suites create local HTTP servers and FFmpeg processes.
// Running every file concurrently can starve the proxy worker on Windows and
// produce an 8-second file-level timeout even though the suite passes alone.
//
// Windows takes at most 32767 characters in one command line, and the list of files is longer than that: it runs in parts.
const MAX_LIST = 24000;
const parts = [[]];
let length = 0;
for (const file of testFiles) {
  if (length + file.length + 3 > MAX_LIST) { parts.push([]); length = 0; }
  parts[parts.length - 1].push(file);
  length += file.length + 3;
}

let status = 0;
parts.forEach((files, i) => {
  if (parts.length > 1) console.log(`Test files, part ${i + 1} of ${parts.length}: ${files.length} files`);
  const result = spawnSync(process.execPath, ['--experimental-transform-types', '--test', '--test-concurrency=1', ...files], {
    cwd: root,
    stdio: 'inherit',
  });
  if (result.error) console.error(`The tests could not start: ${result.error.message}`);
  if (result.status !== 0) status = result.status ?? 1;
});

process.exit(status);
