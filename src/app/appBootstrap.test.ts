import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_STARTUP_PREFERENCES,
  mapProfileToCollaboratorRole,
  parseStartupPreferences,
  resolveStoredTheme,
} from './appBootstrap.ts';

test('resolveStoredTheme collapses legacy themes onto dark or light', () => {
  assert.equal(resolveStoredTheme('light', false), 'light');
  assert.equal(resolveStoredTheme('dark', true), 'dark');
  assert.equal(resolveStoredTheme('studio', false), 'light');
  assert.equal(resolveStoredTheme('cyberpunk', true), 'dark');
  assert.equal(resolveStoredTheme(null, true), 'light');
  assert.equal(resolveStoredTheme(null, false), 'dark');
});

test('parseStartupPreferences validates workspace and falls back on malformed JSON', () => {
  assert.deepEqual(parseStartupPreferences(null), DEFAULT_STARTUP_PREFERENCES);
  assert.deepEqual(parseStartupPreferences('{broken'), DEFAULT_STARTUP_PREFERENCES);
  assert.deepEqual(
    parseStartupPreferences(JSON.stringify({
      startupWorkspace: 'EDIT',
      autoOpenAssistant: true,
      studioAgentMode: 'manual',
      studioAgentApprovalMode: 'every_action',
    })),
    {
      startupWorkspace: 'EDIT',
      autoOpenAssistant: true,
      studioAgentMode: 'manual',
      studioAgentApprovalMode: 'every_action',
    },
  );
});

test('mapProfileToCollaboratorRole grants admin only to director', () => {
  assert.equal(mapProfileToCollaboratorRole('director'), 'admin');
  assert.equal(mapProfileToCollaboratorRole('editor'), 'editor');
  assert.equal(mapProfileToCollaboratorRole(undefined), 'editor');
});
