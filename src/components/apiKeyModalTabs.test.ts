import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

// The AI providers page of Settings is split into four tabs (APP-427). The panels all stay mounted and are only
// hidden, so a key typed on one tab is not lost on another and the single Save button still saves everything.
const modal = readFileSync(join(process.cwd(), 'src/components/ApiKeyModal.tsx'), 'utf8').replace(/\r\n/g, '\n');
const css = readFileSync(join(process.cwd(), 'index.css'), 'utf8').replace(/\r\n/g, '\n');

test('AI providers has the five tabs in order, the Overview first', () => {
  const ids = [...modal.matchAll(/\{ id: '(overview|connect|endpoints|defaults|models)', label: '([^']+)', count:/g)].map((m) => `${m[1]}:${m[2]}`);
  assert.deepEqual(ids, ['overview:Overview', 'connect:Connect', 'endpoints:Custom endpoints', 'defaults:Defaults', 'models:Models']);
  assert.match(modal, /type AiProvidersTab = SettingsTab;/);
});

test('every tab has a panel that is hidden, not unmounted, when another tab is chosen', () => {
  for (const id of ['overview', 'connect', 'endpoints', 'defaults', 'models']) {
    assert.match(modal, new RegExp(`id="ai-panel-${id}"[^>]*hidden=\\{aiTab !== '${id}'\\}`), `panel ${id} is not hidden by the tab`);
  }
  assert.doesNotMatch(modal, /aiTab === '[a-z]+' && \(/, 'a panel is rendered only while its tab is open');
  assert.match(css, /\.settings__tabpanel\[hidden\] \{ display: none; \}/);
});

test('the controls the checks and the guide point at sit in the right tab', () => {
  const panel = (id: string) => {
    const start = modal.indexOf(`id="ai-panel-${id}"`);
    assert.ok(start > 0, `panel ${id} missing`);
    const next = modal.indexOf('settings__tabpanel', start + 20);
    return modal.slice(start, next === -1 ? modal.length : next);
  };
  assert.match(panel('overview'), /<AiProvidersOverview/);
  assert.match(modal, /useState<AiProvidersTab>\('overview'\)/, 'the page should open on the Overview');
  assert.match(panel('defaults'), /data-testid="preferred-provider-settings"/);
  assert.match(panel('defaults'), /data-testid="transcription-provider-setting"/);
  assert.match(panel('models'), /data-testid="models-page"/);
  assert.match(panel('connect'), /data-testid="providers-without-card"/);
  assert.match(panel('connect'), /KEY_GROUPS\.map/);
  assert.match(panel('endpoints'), /<CustomEndpointsSection/);
});

test('the tab bar is reachable by an automation id for each tab', () => {
  assert.match(modal, /data-automation-id=\{`settings\.ai\.tab\.\$\{tab\.id\}`\}/);
});

test('Settings has nine sections: Local AI is On this computer and the two agent pages are one Agents page', () => {
  const nav = [...modal.matchAll(/\{ id: '([a-z]+)', label: '([^']+)', hint:/g)].map((m) => `${m[1]}:${m[2]}`);
  assert.deepEqual(nav, ['providers:AI providers', 'local:On this computer', 'agents:Agents', 'cloud:Cloud', 'publishing:Publishing accounts', 'trends:Trend sources', 'shortcuts:Shortcuts', 'startup:Startup', 'autosave:Autosave']);
  assert.doesNotMatch(modal, /section === 'connect'/, 'the Claude & Codex page is a tab of Agents now');
  assert.match(modal, /id="agents-panel-inside"[^>]*hidden=\{agentsTab !== 'inside'\}/, 'the inside tab stays loaded so its agent list does not reload on every switch');
  // Plan 107: the model for each job is chosen on Models only; Agents and On this computer show it and link there.
  assert.match(modal, /<LocalAiSections onOpenModels=\{openModelsTab\} \/>/);
  assert.match(modal, /<ModelsInUse onOpenModels=\{openModelsTab\} \/>/);
  assert.doesNotMatch(modal, /aria-label="Pipeline text provider"/, 'no second place to choose pipeline text');
  assert.doesNotMatch(modal, /aria-label="Picture checks provider"/, 'no second place to choose picture checks');
});

test('the sidebar Local AI entry and the Activity drawer open Settings on On this computer', () => {
  const app = readFileSync(join(process.cwd(), 'src/App.tsx'), 'utf8').replace(/\r\n/g, '\n');
  assert.match(app, /if \(workspace === 'LOCAL_AI'\) \{ openSettingsAt\('local'\); return; \}/);
  assert.match(app, /startsWith\('local-ai\.'\)\) openSettingsAt\('local'\)/);
  assert.match(app, /initialSection=\{settingsSection\}/);
});

test('Local AI has no page of its own: every way to the LOCAL_AI id opens Settings, and the old page is gone', () => {
  const app = readFileSync(join(process.cwd(), 'src/App.tsx'), 'utf8').replace(/\r\n/g, '\n');
  assert.match(app, /if \(next === 'LOCAL_AI'\) \{ openSettingsAt\('local'\); return; \}/, 'the workspace setter redirects, so an agent tool cannot open a blank page');
  assert.doesNotMatch(app, /LocalAiWorkspace/);
  assert.doesNotMatch(app, /case 'LOCAL_AI'/);
  assert.equal(existsSync(join(process.cwd(), 'src/workspaces/LocalAiWorkspace.tsx')), false);
  assert.equal(existsSync(join(process.cwd(), 'src/components/LocalAiSections.tsx')), true);
});

test('the Defaults model pickers list the models the pages can run, not only the Settings presets', () => {
  assert.match(modal, /<ModelPicker entryPoint="image-workspace" media="image" provider=\{aiDefaults\.image\}/);
  assert.match(modal, /<ModelPicker entryPoint="video-workspace" media="video" provider=\{aiDefaults\.video\}/);
  assert.doesNotMatch(modal, /<ModelPicker entryPoint="settings" media="(image|video)"/);
});
