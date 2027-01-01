import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getAllowedWorkspacesForMode, type UIMode } from './uiModes.ts';
import { STUDIO_TOOLS } from '../workspaces/studioToolsRegistry.ts';
import { CALM_MODES, CALM_SYSTEM_IDS, buildSingleSidebar, calmModeForWorkspace, readStringList, toggleFolded, togglePinned } from './singleSidebarModel.ts';
import { buildPaletteEntries, filterPalette, fuzzyScore, shouldOpenPalette } from './commandPalette.ts';

// The nav file imports icons (tsx), so, as in uiModesNavDrift.test.ts, group and page ids are read from its source.
const source = readFileSync(new URL('./workspaceNav.ts', import.meta.url), 'utf8');
const base = [...source.matchAll(/{ id: '([A-Z0-9_]+)', name: '([^']*)', description: '([^']*)'/g)].map((m) => ({ id: m[1], name: m[2], description: m[3] }));
const tools = STUDIO_TOOLS.map((tool) => ({ id: String(tool.id), name: tool.name, description: tool.description }));
const all = [...base, ...tools];
// A nav the way resolveWorkspaceNav hands it over for one mode: one group, only the pages the mode allows.
const navFor = (mode: UIMode) => {
  const allowed = new Set<string>(getAllowedWorkspacesForMode(mode));
  const items = all.filter((page) => allowed.has(page.id));
  return { groups: [{ id: 'A', name: 'A', description: '', items: items.slice(0, Math.ceil(items.length / 2)) }, { id: 'B', name: 'B', description: '', items: items.slice(Math.ceil(items.length / 2)) }], items };
};

test('every page of the nav is in the single sidebar in every mode', () => {
  for (const mode of ['beginner', 'advanced', 'pro'] as const) {
    const nav = navFor(mode);
    const ids = buildSingleSidebar(nav, 'DASHBOARD', [], []).flatMap((group) => group.items.map((item) => item.id));
    assert.deepEqual([...ids].sort(), nav.items.map((item) => item.id).sort(), mode);
  }
});

test('Simple hides Library, Moodboard and Research; Pro shows them', () => {
  const simple = buildSingleSidebar(navFor('beginner'), 'DASHBOARD', [], []).flatMap((group) => group.items.map((item) => item.id));
  for (const hidden of ['ASSET_LIBRARY', 'MOODBOARD', 'NOTEBOOKLM']) assert.ok(!simple.includes(hidden), `${hidden} in Simple`);
  const pro = buildSingleSidebar(navFor('pro'), 'DASHBOARD', [], []).flatMap((group) => group.items.map((item) => item.id));
  for (const shown of ['ASSET_LIBRARY', 'MOODBOARD', 'NOTEBOOKLM']) assert.ok(pro.includes(shown), `${shown} missing in Pro`);
});

test('pinned group comes first, skips pages a mode hides, and folded groups stay open when they hold the active page', () => {
  const nav = navFor('beginner');
  const first = nav.items[0].id;
  const groups = buildSingleSidebar(nav, first, [nav.items[1].id, 'ASSET_LIBRARY'], ['A', 'B', 'PINNED']);
  assert.equal(groups[0].id, 'PINNED');
  assert.deepEqual(groups[0].items.map((item) => item.id), [nav.items[1].id]);
  assert.equal(groups[0].open, false);
  assert.equal(groups.find((g) => g.id === 'A')!.open, true, 'group with the active page stays open');
  assert.equal(groups.find((g) => g.id === 'B')!.open, false);
});

test('pin, fold and storage helpers', () => {
  assert.deepEqual(togglePinned(['a'], 'b'), ['a', 'b']);
  assert.deepEqual(togglePinned(['a', 'b'], 'a'), ['b']);
  assert.deepEqual(toggleFolded([], 'x'), ['x']);
  assert.deepEqual(readStringList('["a",3,"b"]'), ['a', 'b']);
  assert.deepEqual(readStringList('not json'), []);
  assert.deepEqual(readStringList(null), []);
});

test('palette lists every page plus the actions, and filters fuzzily', () => {
  const nav = navFor('pro');
  const entries = buildPaletteEntries(nav);
  assert.equal(entries.length, nav.items.length + 3);
  assert.ok(filterPalette(entries, 'cost').some((e) => e.id === 'action:pricing'), 'cost finds Pricing & Usage');
  assert.ok(filterPalette(entries, 'usage').some((e) => e.id === 'action:pricing'), 'usage finds Pricing & Usage');
  const rows = [
    { id: 'A', label: 'Filming', group: 'Project', description: 'Make the clips', kind: 'page' as const },
    { id: 'B', label: 'Timeline', group: 'Edit', description: 'Cut the film', kind: 'page' as const },
    { id: 'C', label: 'Bulk queue', group: 'Create', description: 'Run many', kind: 'page' as const },
  ];
  assert.deepEqual(filterPalette(rows, '').map((r) => r.id), ['A', 'B', 'C']);
  assert.equal(filterPalette(rows, 'film')[0].id, 'A');
  assert.equal(filterPalette(rows, 'tmln')[0].id, 'B', 'subsequence match');
  assert.equal(filterPalette(rows, 'bq')[0].id, 'C', 'word starts');
  assert.deepEqual(filterPalette(rows, 'zzz'), []);
  assert.equal(filterPalette(rows, 'edit')[0].id, 'B', 'group name is searched');
  assert.equal(filterPalette(rows, 'film')[0].id, 'A', 'label beats description ("Cut the film")');
  assert.ok(fuzzyScore('Filming', 'filming') > fuzzyScore('Filming', 'fmg'));
  assert.equal(fuzzyScore('Filming', 'xyz'), -1);
});

test('Ctrl K opens the palette everywhere including the Edit page (split moved to Ctrl B)', () => {
  const ev = { key: 'k', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false };
  assert.equal(shouldOpenPalette(ev, 'DASHBOARD'), true);
  assert.equal(shouldOpenPalette({ ...ev, ctrlKey: false, metaKey: true }, 'PROJECT'), true);
  assert.equal(shouldOpenPalette(ev, 'EDIT'), true);
  assert.equal(shouldOpenPalette({ ...ev, ctrlKey: false }, 'DASHBOARD'), false);
  assert.equal(shouldOpenPalette({ ...ev, shiftKey: true }, 'DASHBOARD'), false);
  assert.equal(shouldOpenPalette({ ...ev, defaultPrevented: true }, 'DASHBOARD'), false);
});

test('the single sidebar component keeps the Studio Agent hooks and is used for layout single', () => {
  const sidebar = readFileSync(new URL('../components/SingleSidebar.tsx', import.meta.url), 'utf8');
  assert.match(sidebar, /data-studio-action=\{`workspace:\$\{id\.toLowerCase\(\)\}`\}/);
  assert.match(sidebar, /workspace-group:/);
  const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
  assert.match(app, /designLayout === 'single' \? SingleSidebar/);
});

test('the find box shows its Ctrl K hint only where Ctrl K opens the palette', () => {
  const sidebar = readFileSync(new URL('../components/SingleSidebar.tsx', import.meta.url), 'utf8');
  assert.match(sidebar, /keyOpensPalette \? <kbd>Ctrl K<\/kbd> : null/);
  assert.match(sidebar, /shouldOpenPalette\(\{ key: 'k'/);
});

test('every workspace id belongs to exactly one of the 6 Calm Modes or System footer', () => {
  const placed = [...CALM_MODES.flatMap((m) => [...m.ids]), ...CALM_SYSTEM_IDS];
  assert.equal(new Set(placed).size, placed.length, 'no duplicate workspace id across modes');
  assert.equal(CALM_MODES.length, 6);
  for (const item of all) {
    assert.ok(placed.includes(item.id), `workspace ${item.id} missing from CALM_MODES / CALM_SYSTEM_IDS`);
  }
  assert.equal(calmModeForWorkspace('IMAGE_GEN'), 'create');
  assert.equal(calmModeForWorkspace('EDIT'), 'post');
  assert.equal(calmModeForWorkspace('EXPORT'), 'ship');
});
