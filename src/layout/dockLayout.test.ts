import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DOCK_LIMITS,
  applyDockPreset,
  hydrateDockLayout,
  sanitizeDockLayout,
  serializeDockLayout,
  toggleDockPanel,
} from './dockLayout.ts';

test('dock layout clamps dimensions, toggles panels, and round-trips JSON safely', () => {
  const clamped = sanitizeDockLayout({ preset: 'review', leftWidthPx: 10, rightWidthPx: 9999, bottomHeightPx: -50 });
  assert.equal(clamped.leftWidthPx, DOCK_LIMITS.minSidePx);
  assert.equal(clamped.rightWidthPx, DOCK_LIMITS.maxSidePx);
  assert.equal(clamped.bottomHeightPx, DOCK_LIMITS.minBottomPx);

  const toggled = toggleDockPanel(applyDockPreset('focus'), 'right');
  assert.equal(toggled.rightOpen, true);
  assert.equal(toggled.leftOpen, false);

  const restored = hydrateDockLayout(serializeDockLayout(toggled));
  assert.deepEqual(restored, toggled);

  assert.deepEqual(hydrateDockLayout('not-json'), applyDockPreset('default'));
});
