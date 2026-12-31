import { defineConfig, loadEnv, type Plugin } from 'vite';
import { findInlinedSecrets } from './scripts/check-release-env.mjs';
import { basename, resolve } from 'path';
import { readFileSync } from 'fs';
import react from '@vitejs/plugin-react';
import { applyConnectSources, extraConnectSources } from './scripts/csp-hosts.mjs';
import { guideSyncDev } from './scripts/guide-sync-plugin.mjs';

const appVersion = JSON.parse(readFileSync(resolve(__dirname, 'package.json'), 'utf8')).version as string;

/**
 * Audit F-015: the editor page's content security policy allows calls only to itself and this computer. The collaboration hosts
 * (VITE_SUPABASE_URL, VITE_HOCUSPOCUS_URL) are fixed at build time, so exactly those are added to its connect-src, in the page Electron loads.
 */
const collaborationHosts = (env: Record<string, string>): Plugin => ({
  name: 'csp-collaboration-hosts',
  transformIndexHtml: {
    order: 'post',
    handler(html, context) {
      if (basename(context.filename) !== 'studio.html') return html;
      return applyConnectSources(html, extraConnectSources({ supabaseUrl: env.VITE_SUPABASE_URL, hocuspocusUrl: env.VITE_HOCUSPOCUS_URL }));
    },
  },
});

// Every way of building, not only the release script: a filled key would ship to everyone (audit F-0401).
const noInlinedSecrets = (mode: string): Plugin => ({
  name: 'no-inlined-secrets',
  apply: 'build',
  buildStart() {
    const found = findInlinedSecrets(loadEnv(mode, __dirname, 'VITE_'));
    if (found.length) this.error(`These variables would be written into the app and shipped to everyone: ${found.join(', ')}. Remove them (keys belong in Settings), then build again.`);
  },
});

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react(), noInlinedSecrets(mode), collaborationHosts(loadEnv(mode, __dirname, 'VITE_')), guideSyncDev(__dirname)],
  base: './', // Crucial for Electron to load assets from the file system
  define: {
    'process.env': {}, // Polyfill process.env to prevent crashes in renderer
    __APP_VERSION__: JSON.stringify(appVersion),
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false, // Disable source maps for production
    rollupOptions: {
      output: {
        // Audit A-023: heavy libraries that only some pages use get their own chunks, so the pages that never open them do not download or parse them.
        // Each group is only loaded by the pages that import it. (ffmpeg and onnx run in the Electron main process, not in this bundle.)
        codeSplitting: {
          groups: [
            { name: 'vendor-three', test: /node_modules[\\/]three[\\/]/, priority: 20 },
            { name: 'vendor-reactflow', test: /node_modules[\\/](reactflow|@reactflow)[\\/]/, priority: 20 },
            { name: 'vendor-pdfjs', test: /node_modules[\\/]pdfjs-dist[\\/]/, priority: 20 },
          ],
        },
      },
      input: {
        main: resolve(__dirname, 'index.html'),
        landing: resolve(__dirname, 'landing.html'),
        'landing-en': resolve(__dirname, 'landing-en.html'),
        'landing-fr': resolve(__dirname, 'landing-fr.html'),
        docs: resolve(__dirname, 'docs.html'),
        portfolio: resolve(__dirname, 'portfolio.html'),
        services: resolve(__dirname, 'services.html'),
        software: resolve(__dirname, 'software.html'),
        pricing: resolve(__dirname, 'pricing.html'),
        faq: resolve(__dirname, 'faq.html'),
        contact: resolve(__dirname, 'contact.html'),
        datenschutz: resolve(__dirname, 'datenschutz.html'),
        agb: resolve(__dirname, 'agb.html'),
        widerruf: resolve(__dirname, 'widerruf.html'),
        studio: resolve(__dirname, 'studio.html'),
        embed: resolve(__dirname, 'embed.html'),
        'embed-host-demo': resolve(__dirname, 'embed-host-demo.html'),
        portal: resolve(__dirname, 'portal.html'),
      },
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
  },
}));
