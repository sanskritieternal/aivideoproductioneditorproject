/** Typing letter by letter into the real pages (audit WP-30). React is the small stand-in of scripts/lib/miniReact.mjs. */
import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
// @ts-ignore test helper without types
import { loadComponent } from '../../scripts/lib/bundleForTest.mjs';
import { createRun } from '../scriptgen/brief.ts';
import { newSeries } from '../series/series.ts';
import { DEFAULT_FRAME_RULES } from '../scriptgen/types.ts';

const storage = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => { storage.set(key, value); }, removeItem: (key: string) => { storage.delete(key); } },
});

test('F-0070: step 6 takes spaces, commas and new lines typed key by key', async () => {
  const { ExtrasStep, mount, createElement } = await loadComponent('src/workspaces/script-generator/ExtrasStep.tsx');
  let run = createRun('Why kites fly', 'General', 'step-by-step', { niches: [], structures: [], styles: [], frameRules: DEFAULT_FRAME_RULES });
  run = { ...run, brief: { ...run.brief, extras: 'youtube' } };
  const library = { niches: [], structures: [], styles: [], extras: [], music: [], runs: [], settings: { frameRules: DEFAULT_FRAME_RULES } };
  let page: ReturnType<typeof mount>;
  const element = () => createElement(ExtrasStep, { run, library, commit: (next: unknown) => { run = typeof next === 'function' ? (next as (old: typeof run) => typeof run)(run) : next as typeof run; page?.render(element()); } });
  page = mount(element());

  page.type('Tags', 'kids cartoon, moon lantern');
  assert.equal(page.value('Tags'), 'kids cartoon, moon lantern');
  assert.deepEqual(run.extras!.youtube!.tags, ['kids cartoon', 'moon lantern']);

  page.type('Hashtags', '#Kids #Cartoon lamp');
  assert.equal(page.value('Hashtags'), '#Kids #Cartoon lamp');
  assert.deepEqual(run.extras!.youtube!.hashtags, ['#Kids', '#Cartoon', '#lamp']);
  page.blur('Hashtags');
  assert.equal(page.value('Hashtags'), '#Kids #Cartoon #lamp', 'tidied only on leaving');

  page.type('Covers', 'A silent bell\nA sparrow nest');
  assert.equal(page.value('Covers'), 'A silent bell\nA sparrow nest');
  assert.deepEqual(run.extras!.youtube!.covers, ['A silent bell', 'A sparrow nest']);

  page.type('To decide by hand', 'Check music\nPick thumbnail');
  assert.deepEqual(run.extras!.youtube!.byHand, ['Check music', 'Pick thumbnail']);

  // A list written from outside (an AI draft) is shown, and can be typed on.
  run = { ...run, extras: { youtube: { ...run.extras!.youtube!, tags: ['lantern'] } } };
  page.render(element());
  page.type('Tags', ', new tag');
  assert.deepEqual(run.extras!.youtube!.tags, ['lantern', 'new tag']);
});

test('F-0070: the answers of an extra section take a new line', async () => {
  const { ExtraSectionEditor, mount, createElement } = await loadComponent('src/workspaces/script-generator/ExtraSectionEditor.tsx');
  let section = { name: 'Mood', kind: 'choice', rules: '', choices: [] as string[] };
  let page: ReturnType<typeof mount>;
  const element = () => createElement(ExtraSectionEditor, { section, index: 0, total: 1, onChange: (next: typeof section) => { section = next; page?.render(element()); }, onRemove: () => {}, onMove: () => {} });
  page = mount(element());
  page.type('Section 1 answers', 'very calm\nvery loud');
  assert.deepEqual(section.choices, ['very calm', 'very loud']);
});

test('F-0017: the campaign boxes keep the spaces while typing and the saved words are clean', async () => {
  const { CampaignPanel, mount, createElement } = await loadComponent('src/brand/CampaignPanel.tsx');
  const { normalizeCampaigns } = await import('../brand/campaign.ts');
  let saved: unknown = [];
  let page: ReturnType<typeof mount>;
  const kit = { id: 'kit-1', name: 'Copper', logos: [] };
  const element = () => createElement(CampaignPanel, { kit, saved, mediaItems: [], onChange: (change: (old: unknown) => unknown) => { saved = change(saved); page?.render(element()); }, onAddGeneratedMedia: () => {}, onExportDesign: () => {}, onOpenDesign: () => {} });
  page = mount(element());
  const byText = (text: string) => (node: { tag: string; props: { children?: unknown } }) => node.tag === 'button' && node.props.children === text;
  page.act(() => page.find(byText('Write the plan myself')).props.onClick());
  const labelled = (label: string) => () => page.find((node: { tag: string; children: unknown[] }) => node.tag === 'label' && node.children[0] === label).children.find((child: unknown) => typeof child !== 'string') as { props: Record<string, any> };
  const typeInto = (label: string, text: string) => {
    for (const key of text) { const box = labelled(label)(); page.act(() => box.props.onChange({ target: { value: box.props.value + key } })); }
  };
  const first = () => normalizeCampaigns(saved)[0].items[0];

  typeInto('Headline', 'Summer sale ');
  assert.equal(labelled('Headline')().props.value, 'Summer sale ');
  assert.equal(first().words.headline, 'Summer sale', 'the saved words read without the space at the end');
  typeInto('Headline', 'now');
  assert.equal(first().words.headline, 'Summer sale now');
  typeInto('Line', 'a red bottle');
  assert.equal(first().words.line, 'a red bottle');
  typeInto('Button', 'Buy it ');
  page.act(() => labelled('Button')().props.onBlur({}));
  assert.equal(labelled('Button')().props.value, 'Buy it', 'tidied on leaving');
  typeInto('What the picture shows', 'a red bottle on sand');
  assert.equal(first().picture, 'a red bottle on sand');
});

type Entry = ReturnType<typeof newSeries>;
/** A series store that answers only when the test lets it, as the real one does late. */
const slowSeries = (series: Entry) => {
  const queue: Array<() => void> = [];
  const state = { series, saves: 0 };
  const change = (work: (old: Entry) => Entry) => new Promise<Entry>((done) => { queue.push(() => { state.series = work(state.series); state.saves += 1; done(state.series); }); });
  const answer = async () => { for (const step of queue.splice(0)) step(); await Promise.resolve(); };
  return { state, change, answer };
};

test('F-0079: the World book keeps every letter and the cursor place, saves after a pause and when left', async () => {
  const { WorldStep, mount, createElement } = await loadComponent('src/series/WorldStep.tsx');
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const one = slowSeries(newSeries('One'));
    const two = slowSeries(newSeries('Two'));
    let shown = one;
    const element = () => createElement(WorldStep, { series: shown.state.series, change: shown.change, goTo: () => {} });
    const page = mount(element());
    const conflict = (node: { tag: string; props: { placeholder?: string } }) => node.props.placeholder === 'What is the major power struggle or existential threat?';

    page.type(conflict, 'two kings fight');
    assert.equal(page.value(conflict), 'two kings fight');
    assert.equal(one.state.saves, 0, 'not saved at every key');
    page.type(conflict, 'old ', 4);
    assert.equal(page.value(conflict), 'two old kings fight', 'a word put into the middle');

    mock.timers.tick(700);
    page.type(conflict, ' on');
    await one.answer();
    page.render(element());
    assert.equal(page.value(conflict), 'two old kings fight on', 'the late answer does not put the old text back');
    assert.equal(one.state.series.worldbook.coreConflict, 'two old kings fight');

    // Something else saved another field meanwhile: it is kept.
    await Promise.all([one.change((entry) => ({ ...entry, worldbook: { ...entry.worldbook, notes: 'kept' } })), one.answer()]);
    // Another series is opened before the pause is over: the rest goes into the first one only.
    shown = two;
    page.render(element());
    await one.answer();
    assert.equal(one.state.series.worldbook.coreConflict, 'two old kings fight on');
    assert.equal(one.state.series.worldbook.notes, 'kept');
    assert.equal(two.state.saves, 0);
    assert.equal(page.value(conflict), '');

    page.type(conflict, 'last key');
    page.unmount();
    await two.answer();
    assert.equal(two.state.series.worldbook.coreConflict, 'last key', 'leaving the page saves the last keystroke');
  } finally { mock.timers.reset(); }
});

test('F-0079: the Setup boxes keep the typed text while the store is slow', async () => {
  const { SetupStep, mount, createElement } = await loadComponent('src/series/SetupStep.tsx');
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const store = slowSeries(newSeries('One'));
    const element = () => createElement(SetupStep, { series: store.state.series, change: store.change });
    const page = mount(element());
    const folder = (node: { props: { placeholder?: string } }) => node.props.placeholder === 'Chosen when you send the first episode';
    const pattern = (node: { props: { placeholder?: string } }) => node.props.placeholder === 'S{season}E{episode} - {title}';

    page.type(folder, 'D:\\My films');
    page.type(pattern, 'Part {episode} ');
    assert.equal(page.value(folder), 'D:\\My films');
    assert.equal(page.value(pattern), 'Part {episode} ');
    page.blur(folder);
    page.blur(pattern);
    page.type('series-setup-episodeMinutes', '12');
    mock.timers.tick(700);
    await store.answer();
    page.render(element());
    assert.equal(store.state.series.folder, 'D:\\My films');
    assert.equal(store.state.series.folderPattern, 'Part {episode} ');
    assert.equal(store.state.series.setup!.episodeMinutes, 12);
    assert.equal(page.value('series-setup-episodeMinutes'), '12');

    page.type(folder, ' 2');
    page.unmount();
    await store.answer();
    assert.equal(store.state.series.folder, 'D:\\My films 2');
  } finally { mock.timers.reset(); }
});

test('F-0265: two and three digit lens values can be typed, and the limits apply on leaving', async () => {
  const { module, mount, createElement } = await loadComponent('src/components/ShotLookPanel.tsx');
  const ShotLookPanel = module.default;
  let shot: Record<string, unknown> = { shot: 1 };
  let page: ReturnType<typeof mount>;
  const element = () => createElement(ShotLookPanel, { shot, onChange: (patch: object) => { shot = { ...shot, ...patch }; page?.render(element()); } });
  page = mount(element());
  const focal = 'Focal length (mm)';
  page.type(focal, '50');
  assert.equal(page.value(focal), '50');
  assert.equal(shot.focalLengthMm, 50);
  page.clear(focal);
  assert.equal(shot.focalLengthMm, undefined);
  page.type(focal, '5');
  assert.equal(shot.focalLengthMm, undefined, 'not yet a lens');
  page.blur(focal);
  assert.equal(shot.focalLengthMm, 8);
  assert.equal(page.value(focal), '8');
  page.type('Focus distance (m)', '0.5');
  assert.equal(shot.focusDistanceM, 0.5);
});

test('F-0138, F-0162, F-0313: a number box keeps what is typed, with limits, decimals and an empty box', async () => {
  const { NumberBox, mount, createElement } = await loadComponent('src/components/DraftBoxes.tsx');
  const box = (props: Record<string, unknown>, start: number) => {
    let value = start;
    let page: ReturnType<typeof mount>;
    const element = () => createElement(NumberBox, { ...props, 'aria-label': 'n', value, onChange: (next: number) => { value = next; page?.render(element()); } });
    page = mount(element());
    page.clear('n');
    return { page, value: () => value };
  };
  const size = box({ min: 2, max: 60 }, 8);
  size.page.type('n', '15');
  assert.equal(size.value(), 15);
  assert.equal(size.page.value('n'), '15');

  const duration = box({ min: 0.04, max: 600, keepOutside: true, format: (entry: number) => entry.toFixed(2) }, 5);
  duration.page.type('n', '15');
  assert.equal(duration.page.value('n'), '15');
  duration.page.blur('n');
  assert.equal(duration.page.value('n'), '15.00');
  duration.page.clear('n');
  duration.page.type('n', '900');
  duration.page.blur('n');
  assert.equal(duration.value(), 900, 'a value past the slider is still taken');

  const score = box({ min: 1, max: 10 }, 5);
  assert.equal(score.value(), 5, 'an empty box saves nothing');
  score.page.type('n', '8');
  assert.equal(score.value(), 8);
  score.page.clear('n');
  score.page.blur('n');
  assert.equal(score.page.value('n'), '8');
});

test('F-0264: tags can be typed in Publish details', async () => {
  const { PublishPanel, mount, createElement } = await loadComponent('src/components/PublishPanel.tsx');
  let bible: Record<string, any> = { publishDetails: { titles: [], description: '', tags: [], settings: {} } };
  let page: ReturnType<typeof mount>;
  const element = () => createElement(PublishPanel, { storyBible: bible, shots: [], chapters: [], setStoryBible: (next: (old: typeof bible) => typeof bible) => { bible = next(bible); page?.render(element()); } });
  page = mount(element());
  page.type('Tags (comma separated)', 'fox, red fox');
  assert.equal(page.value('Tags (comma separated)'), 'fox, red fox');
  assert.deepEqual(bible.publishDetails.tags, ['fox', 'red fox']);
});
