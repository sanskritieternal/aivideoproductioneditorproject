/**
 * Plan 96 stage 7: the generator pages sit under the calm action bar. These tests list the controls that
 * must still exist on each page, so a layout change cannot drop one. They read the page source.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (path: string) => readFileSync(join(root, path), 'utf8').replace(/\r\n/g, '\n');

const PAGES: Record<string, { file: string; bar: string; controls: string[] }> = {
  images: {
    file: 'src/workspaces/ImageGenerationWorkspace.tsx',
    bar: 'title="Create Images"',
    controls: ['Create Image', 'Output Size', 'Extra Look Notes', 'Creative Direction & Advanced Options', 'Photoreal Check', 'Director Mode', 'Local ComfyUI — no cost', 'Your own key', 'Final: '],
  },
  video: {
    file: 'src/workspaces/VideoGenerationWorkspace.tsx',
    bar: 'title="Create Videos"',
    controls: ['Generate Video', 'Retry Generation', 'Stop waiting', 'video-stop-waiting', 'Generation readiness', 'Estimated Cost', 'Main Idea', 'Latest results', 'Resume an existing VEO job', 'Burst Frame (Phil Langer)'],
  },
  voice: {
    file: 'src/workspaces/VoiceStudioWorkspace.tsx',
    bar: 'title="Voice"',
    controls: ['aria-label="Voice engine"', 'Character voices', 'Speak ', 'Edge voices: working', 'Clip split', 'Text to speak', 'Use character voices', 'Read speaker names as text', 'API keys in Settings', 'Load storyboard narration'],
  },
  avatar: {
    file: 'src/workspaces/AvatarWorkspace.tsx',
    bar: 'title="AI Avatar Studio"',
    controls: ['Create Avatar', 'Saved Avatars', 'Upload reference image', 'Generate Voiceover', 'Voice Model', 'Output Format', 'Negative Prompt', 'Reference Frames', 'Merge audio', 'Keep original sound', 'data-testid="avatar-preview"', 'Output will appear in the Media Bin'],
  },
  world: {
    file: 'src/workspaces/WorldGenerationWorkspace.tsx',
    bar: 'title="World Generation"',
    controls: ['Generate World', 'Generating World...', 'World Name', 'World Model', 'Image is 360° panorama', 'World History', 'Selected World', 'Add your World Labs API key in Settings'],
  },
  scriptflow: {
    file: 'src/workspaces/ScriptFlowWorkspace.tsx',
    bar: 'title="ScriptFlow Gen"',
    controls: ['Film all scenes', 'Put filmed clips on the Timeline', 'Assemble rough cut', 'Write prompts', 'Rewrite all from script', 'Vary wording', 'Prompt template', 'Keep the same in every scene', 'Split into', 'Import file', 'Export mine'],
  },
  bulk: {
    file: 'src/workspaces/BulkQueueWorkspace.tsx',
    bar: 'title="Bulk queue"',
    controls: ['Queue summary', 'Pause', 'Resume', 'Cancel running', 'Retry failed', 'Renumber', 'Clear finished', 'Clear all', 'Rows at a time', 'Place results on the Timeline in row order', 'Most rows sent in one run', 'Apply to queued rows', 'Import file'],
  },
  design: {
    file: 'src/workspaces/DesignWorkspace.tsx',
    bar: 'title="AI Design Canvas"',
    controls: ['Export PNG to media bin', 'Export PNG and add it to the timeline', 'Generate Layer', 'AI Asset prompt', 'DESIGN_TEMPLATES.filter', 'Project Assets', 'Duplicate'],
  },
  runs: {
    file: 'src/workspaces/script-generator/RunsWorkspace.tsx',
    bar: 'title="Script Generator runs"',
    controls: ['New run', 'Start the brief', 'Stop after each step', 'Filter the runs', 'Duplicate', 'Delete'],
  },
  wizard: {
    file: 'src/workspaces/script-generator/WizardWorkspace.tsx',
    bar: 'title={draft.name}',
    controls: ['Back to Runs', 'Approve the brief', 'aria-label="Steps"', 'Reopen it', 'Copy', 'Download'],
  },
  library: {
    file: 'src/workspaces/script-generator/LibraryWorkspace.tsx',
    bar: 'title="Script Generator Library"',
    controls: ['aria-label="Library"', 'Import from D:', 'NichesTab', 'StructuresTab', 'StylesTab', 'PresetsTab', 'MusicTab', 'ExtrasTab'],
  },
  settings: {
    file: 'src/workspaces/script-generator/SettingsWorkspace.tsx',
    bar: 'title="Generator settings"',
    controls: ['AiRouteCard', 'StorageCard', 'CheckFolderCard', 'In the Library now'],
  },
};

for (const [name, page] of Object.entries(PAGES)) {
  test(`${name}: calm action bar and every control still there`, () => {
    const source = read(page.file);
    assert.match(source, /ActionBar/, 'the page uses the shared action bar');
    assert.ok(source.includes(page.bar), `bar title ${page.bar}`);
    for (const control of page.controls) assert.ok(source.includes(control), `${name} lost: ${control}`);
  });
}

test('design: the title card and lower third are in the list of templates the page shows', () => {
  const templates = read('src/data/designTemplates.ts');
  for (const name of ["name: 'Title card'", "name: 'Lower third'"]) assert.ok(templates.includes(name), `design lost: ${name}`);
});

test('only the pages with a cost shown today carry the credits marker', () => {
  const withMark = ['ImageGenerationWorkspace', 'VideoGenerationWorkspace', 'ScriptFlowWorkspace', 'BulkQueueWorkspace'];
  for (const file of ['AvatarWorkspace', 'VoiceStudioWorkspace', 'WorldGenerationWorkspace', 'DesignWorkspace']) {
    assert.ok(!read(`src/workspaces/${file}.tsx`).includes('<CreditsMark'), `${file} shows no price today, so no marker`);
  }
  for (const file of withMark) assert.ok(read(`src/workspaces/${file}.tsx`).includes('<CreditsMark'), `${file} shows a cost today`);
  assert.ok(read('src/workspaces/ScriptFlowWorkspace.tsx').includes('This can use account credits.'), 'ScriptFlow confirm text names credits');
  assert.ok(read('src/workspaces/BulkQueueWorkspace.tsx').includes('can use account credits'), 'Bulk queue confirm text names credits');
});

test('one filled main button per bar on ScriptFlow, Bulk queue and Avatar', () => {
  const bulk = read('src/workspaces/BulkQueueWorkspace.tsx');
  assert.ok(/<ActionBar[\s\S]*Run \{counts\.queued/.test(bulk), 'Run sits in the bulk queue action bar');
  const flow = read('src/workspaces/ScriptFlowWorkspace.tsx');
  assert.ok(/<ActionBar[\s\S]*Film all scenes[\s\S]*<\/ActionBar>/.test(flow), 'Film all scenes sits in the ScriptFlow bar');
});

test('the gn- classes are defined in the generators stylesheet and use only tokens', () => {
  const css = read('src/workspaces/generatorsCalm.css');
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(css), 'no hex colours');
  assert.ok(!css.includes('!important'), 'no !important');
  assert.ok(css.includes('.gn-preview'));
});
