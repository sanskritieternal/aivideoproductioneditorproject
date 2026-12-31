/**
 * Plan 96 stage 6 (agent C): the project-group pages use the calm parts and keep every control they had.
 * Each list names labels, handlers and ids that must stay in the page source.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildBeatSegments, reversalPositionPercent, MICRODRAMA_LENGTH_SECONDS } from './microdramaBeats.ts';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (path: string) => readFileSync(join(root, path), 'utf8').replace(/\r\n/g, '\n');

const PAGES: Record<string, { file: string; parts: string[]; controls: string[] }> = {
  Dashboard: {
    file: 'src/workspaces/DashboardWorkspace.tsx',
    parts: ['ActionBar', 'ToolGroup', 'EmptyState'],
    controls: ['Open project folder', 'New project', 'Resume', 'Remove from list', 'Delete files too', 'Provider health', 'Recent activity', 'Recent projects', 'Shots filmed', 'Active jobs', 'Providers connected', '<VividHome', "layout === 'rail'", 'onOpenSettings'],
  },
  Projects: {
    file: 'src/workspaces/ProjectsTableView.tsx',
    parts: ['ActionBar', 'EmptyState'],
    controls: ['New Project', 'Open Project Folder', 'Search projects', 'Select all shown projects', 'Run autonomous', 'Retry', 'Change script folder', 'Remove from list', 'Delete files too', 'Choose folder & create', 'Narrator voice', 'Start in', 'Rename ${', "'pending', 'active', 'paused', 'completed'"],
  },
  Distribution: {
    file: 'src/workspaces/DistributionWorkspace.tsx',
    parts: ['ActionBar', 'EmptyState'],
    controls: ['Queue summary', 'Distribution queue', 'Open project', 'Not ready', 'Ready to export', 'Overdue', 'same time as another item', 'Reading the other projects'],
  },
  Team: {
    file: 'src/workspaces/TeamWorkspace.tsx',
    parts: ['ActionBar', 'EmptyState'],
    controls: ['<PresenceBar', 'Shared spaces', 'onOpenRecentProject', '{projectHub}', 'Open now', 'synced via'],
  },
  Library: {
    file: 'src/workspaces/AssetLibraryWorkspace.tsx',
    parts: ['ActionBar', 'EmptyState'],
    controls: ['Upload files', 'Recent first', 'Thumbnail size', 'Unsplash stock', 'Asset packs', 'Quick look', 'Edit in Photo', 'Open in Composite', 'Download', 'Clear search', 'Sources', 'Save a project to grow the library'],
  },
  'Brand Kit': {
    file: 'src/workspaces/BrandKitWorkspace.tsx',
    parts: ['ActionBar', 'EmptyState'],
    controls: ['New kit', 'Kit name', 'Use in ', 'Stop using in ', 'Delete kit', 'Frame shape', 'Choose image', 'Choose video', 'Opening and closing clips', 'Opacity', 'Margin', 'Size'],
  },
  Research: {
    file: 'src/workspaces/NotebookLMWorkspace.tsx',
    parts: ['ActionBar'],
    controls: ['Internal Research', 'Knowledge Graph', 'NotebookLM MCP', '<ProjectResearchPanel', '<KnowledgeGraphPanel', '<NotebookLMPanel', 'onOpenMoodboard', 'onOpenSettings'],
  },
  Plugins: {
    file: 'src/workspaces/PluginsWorkspace.tsx',
    parts: ['ActionBar'],
    controls: ['Inspect', 'Check for updates', 'Uninstall', 'README', 'Featured', 'Make your own plugin', 'Open Color', 'Reinstall', 'Enabled', 'setPluginEnabled', 'Get'],
  },
  Microdrama: {
    file: 'src/workspaces/MicrodramaWorkspace.tsx',
    parts: ['ActionBar', 'BeatBar', 'PhonePreview'],
    controls: ['Screenplay (Hook Formula)', 'Video Prompt Formula', 'Mobile EQ & Audio', 'Billionaire Drama Presets', 'Intense Enemies Presets', 'Use as the Project Script', 'Inject into Storyboard / Shot List', 'Peak-Moment Pacing Checklist', 'Generated Model-Calibrated Prompt', 'handleSaveAudioSpec', 'iPhone Pro Portrait Lens Crop'],
  },
};

for (const [name, page] of Object.entries(PAGES)) {
  test(`${name}: uses the calm parts`, () => {
    const source = read(page.file);
    for (const part of page.parts) assert.ok(source.includes(`<${part}`), `${name} should use <${part}>`);
    assert.ok(source.includes('calmPages.css'), `${name} should import calmPages.css`);
  });
  test(`${name}: keeps every control`, () => {
    const source = read(page.file);
    const missing = page.controls.filter((control) => !source.includes(control));
    assert.deepEqual(missing, [], `${name} lost: ${missing.join(' | ')}`);
  });
}

test('Local AI has no page of its own: it opens Settings', () => {
  const app = read('src/App.tsx');
  assert.ok(app.includes("if (next === 'LOCAL_AI') { openSettingsAt('local'); return; }"));
});

test('the Dashboard keeps its Vivid and Classic layouts', () => {
  const source = read('src/workspaces/DashboardWorkspace.tsx');
  assert.ok(source.includes("layout === 'rail'") && source.includes('<VividHome'), 'Vivid layout stays');
  assert.ok(source.includes('data-dashboard'), 'the list layout stays');
});

test('the calm page css uses only ws- classes, no hex colours and no !important', () => {
  const css = read('src/workspaces/calmPages.css');
  assert.equal(css.match(/#[0-9a-fA-F]{3,8}\b/g), null);
  assert.ok(!css.includes('!important'));
  const own = css.replace(/\/\*[\s\S]*?\*\//g, '').match(/\.[a-z][a-z0-9_-]*/g) ?? [];
  const foreign = [...new Set(own.filter((c) => !c.startsWith('.ws-') && !['.lib-main', '.lib-content', '.ck-bar', '.ck-empty'].includes(c)))];
  assert.deepEqual(foreign, []);
});

test('the beat bar covers the whole 90 seconds and carries the 40 second reversal', () => {
  const segments = buildBeatSegments({ hook: true, escalation: false, freeze: false });
  assert.deepEqual(segments.map((s) => s.id), ['hook', 'escalation', 'freeze']);
  assert.equal(segments[0].from, 0);
  assert.equal(segments[2].to, MICRODRAMA_LENGTH_SECONDS);
  assert.ok(Math.abs(segments.reduce((sum, s) => sum + s.widthPercent, 0) - 100) < 1e-9);
  assert.deepEqual(segments.map((s) => s.done), [true, false, false]);
  assert.ok(Math.abs(reversalPositionPercent() - (40 / 90) * 100) < 1e-9);
});
