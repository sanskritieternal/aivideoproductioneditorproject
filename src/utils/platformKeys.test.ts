import { test } from 'node:test';
import assert from 'node:assert/strict';
import { platformKeys, recordShortcut, shortcutText } from './platformKeys.ts';

test('Mac key signs read as words on Windows', () => {
  assert.equal(platformKeys('Undo (⌘Z)', false), 'Undo (Ctrl+Z)');
  assert.equal(platformKeys('Redo (⇧⌘Z)', false), 'Redo (Ctrl+Shift+Z)');
  assert.equal(platformKeys('⌘+scroll to zoom', false), 'Ctrl+scroll to zoom');
  assert.equal(platformKeys('⌘/⇧-click', false), 'Ctrl/Shift-click');
  assert.equal(platformKeys('⌥⌘ H', false), 'Ctrl+Alt+H');
  assert.equal(platformKeys('Undo (⌘Z)', true), 'Undo (⌘Z)');
});

test('a stored shortcut reads as keys, and pressed keys store the same way', () => {
  assert.equal(shortcutText('mod+shift+p', false), 'Ctrl + Shift + P');
  assert.equal(shortcutText('', false), '');
  assert.equal(recordShortcut({ key: 'P', ctrlKey: true, metaKey: false, altKey: false, shiftKey: true }), 'mod+shift+p');
  assert.equal(recordShortcut({ key: 'Control', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false }), '');
});
