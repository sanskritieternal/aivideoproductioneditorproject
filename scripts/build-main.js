const esbuild = require('esbuild');
const path = require('path');
const fs = require('fs');

const production = process.env.NODE_ENV === 'production' || process.argv.includes('--production');

const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '../package.json'), 'utf8'));
const external = [
    ...Object.keys(pkg.dependencies || {}),
    ...Object.keys(pkg.devDependencies || {}),
    'electron',
    'fsevents'
];

esbuild.build({
    // studio-mcp-stdio.js ships next to main.js: agent-connect copies it out for Claude Code, Codex and Claude Desktop.
    // json-worker.js is the thread that reads and writes project.json (json-worker-pool.js starts it by file name).
    // local-voice-worker.js is the process that holds the offline voice model; main.js starts it by file name; local-ocr-worker.js reads pages for the offline OCR.
    entryPoints: ['electron/main.js', 'electron/preload.js', 'electron/studio-mcp-stdio.js', 'electron/local-voice-worker.js', 'electron/local-ocr-worker.js', 'electron/json-worker.js'],
    bundle: true,
    platform: 'node',
    target: 'node18',
    external: external,
    outdir: 'dist-electron',
    minify: production,
    sourcemap: !production,
    format: 'cjs',
}).then(() => {
    console.log(`Main process build finished successfully (${production ? 'production' : 'development'}).`);
}).catch(() => {
    console.error('Main process build failed.');
    process.exit(1);
});
