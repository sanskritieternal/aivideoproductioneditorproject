// The master documents of the generator kit, bundled with the app (Vite reads the Markdown files as text). The kit builder itself takes them as
// an argument so that tests can read the same files from disk.
import type { KitDocs } from './kit.ts';

const files = import.meta.glob(['./docs/**/*.md', './docs/**/*.txt', './docs/**/*.mjs'], { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;

export const kitDocs = (): KitDocs => Object.fromEntries(Object.entries(files).map(([path, text]) => [path.replace('./docs/', ''), text]));
