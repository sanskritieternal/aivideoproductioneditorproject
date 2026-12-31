#!/usr/bin/env node
/**
 * Opens every sidebar page in a headless Chrome against a running dev server and measures what a
 * design audit looks for: controls nobody can scroll to, cut-off content, low text contrast, small
 * click targets, controls without a name, and how many button looks a page mixes. Also saves a
 * screenshot per page, theme and window size.
 *
 *   STUDIO_URL=http://localhost:5173/studio.html node scripts/audit-ui-pages.mjs
 *   AUDIT_ONLY=guide,mcp   AUDIT_OUT=docs/ui-audit/results/pages
 *   AUDIT_OPEN=1         also opens every folded drawer (and measures again) and every menu, and reports menus that are cut off or covered; =drawers skips the menus
 *   AUDIT_SETDESIGN=1      fills the Set Design page with a small animated set (objects, keys, a group) and opens its timeline before measuring (APP-718)
 *   AUDIT_PROJECT=1        also opens a small seeded project (the desktop file calls are stubbed in the page) and audits every
 *                          step of the Project work page, Publishing included (APP-817). Results are named project-step-<n>-<name>.
 *   AUDIT_SERIES=1         makes a small series through the page, adds a person to its Cast, opens every fold and audits every step of the
 *                          Series builder (plan 108). Results are named series-step-<id>.
 *   AUDIT_EDITCACHE=1      opens a seeded project with a two-clip timeline (a crossfade transition, one heavy clip) before the
 *                          normal pages are audited, so the Edit page (and its render-cache bar) has something to show (APP-712).
 */
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const BASE_URL = process.env.STUDIO_URL || 'http://localhost:5173/studio.html';
const OUT_DIR = resolve(process.cwd(), process.env.AUDIT_OUT || 'docs/ui-audit/results/pages');
const SHOT_DIR = resolve(OUT_DIR, 'screenshots');
const ONLY = (process.env.AUDIT_ONLY || '').split(',').map((v) => v.trim()).filter(Boolean);
// AUDIT_SIZES=1920x1080,1280x720 measures other windows; a 1920 screen at 150% is a 1280 window.
const SIZES = process.env.AUDIT_SIZES
  ? process.env.AUDIT_SIZES.split(',').map((v) => { const [width, height] = v.split('x').map(Number); return { id: String(width), width, height }; })
  : [
  { id: 'large', width: 1600, height: 1000 },
  { id: 'small', width: 1024, height: 700 },
  ];
const THEMES = ['dark', 'light'];
const STYLE = process.env.AUDIT_STYLE || '';
const WITH_PROJECT = process.env.AUDIT_PROJECT === '1';
const WITH_SETDESIGN = process.env.AUDIT_SETDESIGN === '1';
const WITH_EDITCACHE = process.env.AUDIT_EDITCACHE === '1';
const WITH_SERIES = process.env.AUDIT_SERIES === '1';
const WITH_OPEN = Boolean(process.env.AUDIT_OPEN);
const PROJECT_PATH = 'C:/films/audit';

/** Runs in the page: a tiny project behind window.electron, so the Project work steps have something to show.
 *  With `withTimeline`, the project also carries a two-clip timeline (a crossfade transition, one heavy clip) so the
 *  Edit page's media bin, timeline and render-cache bar (APP-712) have something to show, and a stub playbackCache. */
const stubProject = ({ path, withTimeline }) => {
  const story = { title: 'Audit film', publishDetails: { titles: [], description: 'A short film used for the page audit.', tags: ['audit'], settings: {} }, publishPlan: { platforms: { youtube: { chosen: true } } } };
  const references = [
    { id: 'r1', type: 'character', name: 'Pip', description: 'A young fox.', prompt: 'A young fox' },
    { id: 'r2', type: 'character', name: 'Narrator', description: 'An unseen woman.', voiceOnly: true },
    { id: 'r3', type: 'environment', name: 'Village gate', description: 'A wooden gate.', prompt: 'A gate' },
    { id: 'r4', type: 'prop', name: 'Lantern', description: 'A paper lantern.', prompt: 'A lantern' },
  ];
  const shotPrompts = [1, 2, 3].map((shot) => ({ shot, scene: shot, description: 'Pip looks at the moon.', prompt: 'A fox looks at the moon', narration: 'Pip looked up.', characters: ['Pip'], environment: 'Village gate' }));
  const enc = (value) => new TextEncoder().encode(JSON.stringify(value));
  const mediaUrl = 'data:video/mp4;base64,AAAA';
  const mediaItems = withTimeline ? [
    { id: 'm1', name: 'Clip A', type: 'video', url: mediaUrl, source: 'upload', duration: 5 },
    { id: 'm2', name: 'Clip B', type: 'video', url: mediaUrl, source: 'upload', duration: 5 },
  ] : [];
  const timelineClips = withTimeline ? [
    { id: 'c1', mediaId: 'm1', trackId: 'v1', start: 0, end: 4, speed: 1, sourceIn: 0, sourceOut: 4, transitionOut: { type: 'crossfade', duration: 1 } },
    { id: 'c2', mediaId: 'm2', trackId: 'v1', start: 4, end: 9, speed: 1, sourceIn: 0, sourceOut: 5, fxStack: { effects: [{ id: 'e1', type: 'warmth' }] }, chromaKey: { color: '#00ff00', tolerance: 0.3 } },
  ] : [];
  const timelineTracks = withTimeline ? [{ id: 'v1', type: 'video' }, { id: 'a1', type: 'audio' }] : [];
  window.electron = {
    project: {
      readProjectFile: async ({ relativePath }) => (relativePath === 'project.json' ? enc({ version: 1, storyBible: story }) : null),
      writeProjectFile: async () => ({ ok: true }),
      loadProject: async () => ({ project: { version: 1, storyBible: story, mediaItems, references, shotPrompts, projectHub: { references, shotPrompts }, timelineClips, timelineTracks }, recoveredFromBackup: false }),
      probeFolder: async () => ({ exists: true }),
      statProject: async () => ({ exists: true, mtimeMs: Date.now(), size: 10 }),
    },
    publishFiles: {
      pickVideo: async () => null,
      copyIntoProject: async () => ({ ok: true, bytes: 0 }),
      writePackage: async () => ({ ok: true, files: [], video: null, kept: [] }),
    },
    analysisTools: { probeVideo: async () => ({ ok: true, duration: 60, width: 1920, height: 1080, fps: 25 }) },
    ...(withTimeline ? {
      playbackCache: {
        list: async () => ({ ok: true, dir: 'C:\\cache', files: [], totalBytes: 0, limitBytes: 10 * 1024 * 1024 * 1024 }),
        reserve: async () => ({ ok: true, path: 'C:\\cache\\x.mp4.part' }),
        commit: async () => ({ ok: true, bytes: 0, removed: [] }),
        remove: async () => ({ ok: true, removed: 0 }),
        clear: async () => ({ ok: true, removed: 0 }),
        setLimit: async (bytes) => ({ ok: true, limitBytes: bytes }),
        touch: async () => ({ ok: true, touched: 0 }),
        render: {
          start: async () => ({ ok: true, id: 'r1' }),
          frame: async () => ({ ok: true, frames: 1 }),
          finish: async () => ({ ok: true, frames: 1, bytes: 1, removed: [] }),
          cancel: async () => ({ ok: true, cancelled: true }),
        },
      },
    } : {}),
  };
  void path;
};

/** Runs in the page: an animated set with a group, the timeline open, one key selected. */
const seedSetDesign = async () => {
  const bus = window.__avpeSetDesignBus;
  if (!bus) return;
  bus.run('object.add_primitive', { primitive: 'box', name: 'Crate', location: [0, 0, 0.5] });
  bus.run('object.add_primitive', { primitive: 'sphere', name: 'Ball', location: [2, 0, 0.5] });
  bus.run('animation.set_keys', { object: 'Crate', keys: [{ time: 0, location: [0, 0, 0.5], rotation: [0, 0, 0], scale: [1, 1, 1] }, { time: 1.5, location: [3, 0, 0.5], easing: 'linear' }, { time: 3, rotation: [0, 0, 90] }] });
  bus.run('animation.set_keys', { object: 'Ball', keys: [{ time: 0.5, location: [2, 0, 0.5] }, { time: 2.5, location: [2, 3, 0.5] }] });
  bus.run('select.set', { objects: ['Crate', 'Ball'] });
  bus.run('group.create', { name: 'Props' });
  bus.run('select.set', { objects: ['Crate'] });
};

mkdirSync(SHOT_DIR, { recursive: true });

/** Opens each menu in turn and reports those a person could not read whole: outside the window, or under something else. */
const auditMenus = async (page) => {
  const toggles = page.locator('.app-main-surface :is(details:not([open]) > summary, [aria-haspopup]:not([disabled]))');
  const count = Math.min(await toggles.count(), 40);
  const found = [];
  let opened = 0;
  for (let i = 0; i < count; i += 1) {
    const toggle = toggles.nth(i);
    if (!await toggle.isVisible().catch(() => false)) continue;
    await page.evaluate(() => { window.__seen = new Set([...document.body.querySelectorAll('*')].filter((el) => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden')); });
    const name = ((await toggle.getAttribute('aria-label')) || (await toggle.innerText().catch(() => '')) || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    try { await toggle.scrollIntoViewIfNeeded({ timeout: 1000 }); await toggle.click({ timeout: 1500 }); } catch { continue; }
    await page.waitForTimeout(250);
    const bad = await page.evaluate(() => {
      const popups = [...document.body.querySelectorAll('*')].filter((el) => {
        if (window.__seen.has(el) || !el.getClientRects().length) return false;
        const s = getComputedStyle(el);
        return (s.position === 'absolute' || s.position === 'fixed') && el.offsetWidth > 80 && el.offsetHeight > 40 && s.visibility !== 'hidden';
      });
      const top = popups.filter((el) => !popups.some((other) => other !== el && other.contains(el)));
      return top.map((el) => {
        const r = el.getBoundingClientRect();
        const outside = r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || (r.bottom > innerHeight + 1 && getComputedStyle(el).position === 'fixed');
        const points = [[r.left + 6, r.top + 6], [r.right - 6, r.top + 6], [r.left + 6, Math.min(r.bottom, innerHeight) - 6], [r.right - 6, Math.min(r.bottom, innerHeight) - 6]];
        const covered = points.filter(([x, y]) => x >= 0 && y >= 0 && x < innerWidth && y < innerHeight && !el.contains(document.elementFromPoint(x, y))).length;
        return outside || covered ? { cls: String(el.className).slice(0, 80), outside, covered, box: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)] } : null;
      }).filter(Boolean);
    });
    opened += 1;
    if (bad.length) found.push({ menu: name, ...bad[0] });
    await page.keyboard.press('Escape').catch(() => {});
    await toggle.click({ timeout: 800 }).catch(() => {});
    await page.waitForTimeout(100);
  }
  return { menusOpened: opened, badMenus: found.length, badMenuSample: found.slice(0, 6) };
};

/** Menus first, then every drawer unfolded and the page measured again, so what is folded away is audited too. */
const auditOpen = async (page) => {
  const menus = process.env.AUDIT_OPEN === 'drawers' ? {} : await auditMenus(page);
  await page.evaluate(() => { document.querySelectorAll('.app-main-surface details:not([open])').forEach((d) => { if (!/menu/i.test(d.className)) d.open = true; }); });
  await page.waitForTimeout(400);
  const unfolded = await page.evaluate(measure);
  return { ...menus, unfolded };
};

/** Runs in the page. */
const measure = () => {
  const main = document.querySelector('.app-main-surface') || document.querySelector('main') || document.body;
  // CSS opacity does not inherit into a child's own computed style: a hover-reveal overlay (opacity 0 until
  // :hover) renders its text invisible, but getComputedStyle(text).opacity still reports the text's own 1.
  // Walking the ancestor chain up to `main` catches that (and any other ancestor faded the same way).
  const ancestorHidden = (el) => {
    for (let node = el; node && node !== main.parentElement; node = node.parentElement) {
      const s = getComputedStyle(node);
      if (Number(s.opacity) <= 0.05 || s.visibility === 'hidden' || s.display === 'none') return true;
    }
    return false;
  };
  const visible = (el) => {
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const folded = el.closest('details:not([open])');
    if (folded && el.closest('summary')?.parentElement !== folded) return false;
    return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0.05 && !ancestorHidden(el);
  };
  const label = (el) => {
    const text = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('title') || el.getAttribute('placeholder') || '').trim().replace(/\s+/g, ' ');
    const cls = typeof el.className === 'string' ? el.className.split(/\s+/).slice(0, 3).join('.') : '';
    return `${el.tagName.toLowerCase()}${cls ? '.' + cls : ''} "${text.slice(0, 40)}"`;
  };
  const mainRect = main.getBoundingClientRect();
  const controls = [...main.querySelectorAll('button, input, select, textarea, a[href]')].filter(visible);

  // A control below (or right of) the visible area is unreachable when no ancestor can scroll to it.
  const canScroll = (el, axis) => {
    for (let node = el.parentElement; node && node !== document.documentElement; node = node.parentElement) {
      const s = getComputedStyle(node);
      const overflow = axis === 'y' ? s.overflowY : s.overflowX;
      const extra = axis === 'y' ? node.scrollHeight - node.clientHeight : node.scrollWidth - node.clientWidth;
      if ((overflow === 'auto' || overflow === 'scroll') && extra > 1) return true;
    }
    return false;
  };
  const unreachable = controls.filter((el) => {
    const r = el.getBoundingClientRect();
    return (r.top >= mainRect.bottom - 2 && !canScroll(el, 'y')) || (r.right >= mainRect.right + 8 && !canScroll(el, 'x'));
  });

  const clipped = [...main.querySelectorAll('*')].filter((el) => {
    const s = getComputedStyle(el);
    return (s.overflowY === 'hidden' || s.overflowY === 'clip') && el.clientHeight > 120 && el.scrollHeight - el.clientHeight > 60
      && !el.querySelector('canvas, video') && visible(el);
  });

  const parse = (value) => {
    const m = /rgba?\(([^)]+)\)/.exec(value);
    if (!m) return null;
    const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  };
  const over = (top, under) => ({
    r: top.r * top.a + under.r * (1 - top.a), g: top.g * top.a + under.g * (1 - top.a), b: top.b * top.a + under.b * (1 - top.a), a: 1,
  });
  /** Effective background, or null where a gradient or picture makes a number meaningless. */
  const background = (el) => {
    const layers = [];
    for (let node = el; node; node = node.parentElement) {
      const s = getComputedStyle(node);
      // A tick mark 1px wide is not the background of the label hanging beside it.
      if (node !== el && node.getBoundingClientRect().width <= 2) continue;
      if (s.backgroundImage !== 'none' && node !== document.body && node !== document.documentElement) return null;
      const c = parse(s.backgroundColor);
      if (c && c.a > 0) { layers.push(c); if (c.a >= 0.99) break; }
    }
    let colour = parse(getComputedStyle(document.body).backgroundColor) || { r: 255, g: 255, b: 255, a: 1 };
    for (let i = layers.length - 1; i >= 0; i -= 1) colour = over(layers[i], colour);
    return colour;
  };
  const lum = ({ r, g, b }) => {
    const f = (v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const lowContrast = [];
  for (const el of main.querySelectorAll('*')) {
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 1);
    if (!own || !visible(el) || el.closest('[disabled], [aria-disabled="true"], option')) continue;
    const s = getComputedStyle(el);
    const fg = parse(s.color);
    const bg = background(el);
    if (!fg || !bg) continue;
    const a = lum(over(fg, bg));
    const b = lum(bg);
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const large = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.66 && Number(s.fontWeight) >= 700);
    if (ratio < (large ? 3 : 4.5)) lowContrast.push({ el: label(el), ratio: Math.round(ratio * 100) / 100 });
  }

  const buttons = controls.filter((el) => el.tagName === 'BUTTON');
  const looks = new Set(buttons.map((el) => {
    const s = getComputedStyle(el);
    return [s.backgroundColor, s.borderRadius, s.fontSize, s.borderTopColor].join('|');
  }));
  const small = buttons.filter((el) => { const r = el.getBoundingClientRect(); return r.height < 22 || r.width < 22; });
  const unnamed = controls.filter((el) => {
    if (el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.getAttribute('title')) return false;
    if (el.tagName === 'BUTTON' || el.tagName === 'A') return !el.textContent.trim();
    if (el.type === 'hidden') return false;
    return !el.closest('label') && !(el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)) && !el.getAttribute('placeholder');
  });
  const sample = (list) => list.slice(0, 5).map(label);

  // Spacing faults a number can find: words drawn over other words, boxes squeezed to a sliver, words cut off.
  const shown = (el, r) => [[r.left + 2, r.top + r.height / 2], [r.left + r.width / 2, r.top + r.height / 2], [r.right - 2, r.top + r.height / 2]]
    .some(([x, y]) => { const hit = document.elementFromPoint(x, y); return hit && (hit === el || el.contains(hit) || hit.contains(el)); });
  const words = [];
  const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement;
    if (!node.textContent.trim() || !el || el.closest('option, svg, canvas, video') || !visible(el)) continue;
    const range = document.createRange(); range.selectNodeContents(node);
    for (const full of range.getClientRects()) {
      // Words shortened with dots, or scrolled out of their box, are only as wide as what is painted.
      let { left, top, right, bottom } = full;
      for (let box = el; box && box !== main; box = box.parentElement) {
        const s = getComputedStyle(box);
        if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
        const c = box.getBoundingClientRect();
        left = Math.max(left, c.left); top = Math.max(top, c.top); right = Math.min(right, c.right); bottom = Math.min(bottom, c.bottom);
      }
      const r = { left, top, right, bottom, width: right - left, height: bottom - top };
      if (r.width > 3 && r.height > 3 && shown(el, r)) words.push({ el, r });
    }
  }
  const overlaps = [];
  for (let i = 0; i < words.length; i += 1) for (let j = i + 1; j < words.length; j += 1) {
    const a = words[i], b = words[j];
    if (a.el === b.el || a.el.contains(b.el) || b.el.contains(a.el)) continue;
    const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
    const y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
    if (x > 3 && y > 4) overlaps.push(`${label(a.el)} over ${label(b.el)}`);
  }
  const squashed = [...main.querySelectorAll('*')].filter((el) => {
    const s = getComputedStyle(el);
    return /auto|scroll|hidden/.test(s.overflowY) && el.clientHeight > 0 && el.clientHeight < 56 && el.scrollHeight > el.clientHeight * 2
      && el.querySelector('button, input, select, textarea') && visible(el);
  });
  const cut = [...main.querySelectorAll('button, label, h1, h2, h3, h4, th, summary')].filter((el) => {
    const s = getComputedStyle(el);
    return visible(el) && el.textContent.trim() && el.scrollWidth - el.clientWidth > 4 && s.overflowX !== 'visible' && s.textOverflow !== 'ellipsis' && !/auto|scroll/.test(s.overflowX);
  });
  return {
    overlaps: overlaps.length, overlapSample: overlaps.slice(0, 5),
    squashed: squashed.length, squashedSample: squashed.slice(0, 4).map((el) => `${label(el)} (${el.clientHeight}/${el.scrollHeight}px)`),
    cut: cut.length, cutSample: sample(cut),
    controls: controls.length,
    unreachable: unreachable.length, unreachableSample: sample(unreachable),
    clipped: clipped.length, clippedSample: clipped.slice(0, 5).map((el) => `${label(el)} (+${el.scrollHeight - el.clientHeight}px)`),
    lowContrast: lowContrast.length, lowContrastSample: lowContrast.sort((a, b) => a.ratio - b.ratio).slice(0, 6),
    buttons: buttons.length, buttonLooks: looks.size,
    primaryButtons: main.querySelectorAll('.app-primary').length,
    smallTargets: small.length, smallSample: sample(small),
    unnamed: unnamed.length, unnamedSample: sample(unnamed),
    sideScroll: main.scrollWidth - main.clientWidth > 4,
    textLength: main.textContent.trim().length,
  };
};

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const results = [];
let pages = ONLY;

for (const size of SIZES) {
  for (const theme of THEMES) {
    const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, colorScheme: theme });
    await context.addInitScript(({ selectedTheme, style, recent }) => {
      localStorage.setItem('ui_theme_v1', selectedTheme);
      localStorage.setItem('studio_onboarding_completed_v1', 'true');
      localStorage.setItem('ui_mode_v1', 'pro');
      localStorage.setItem('studio_sidebar_collapsed_v1', 'false');
      localStorage.setItem('recent_projects_v1', recent);
      if (style) localStorage.setItem('ui_style_v1', style);
    }, { selectedTheme: theme, style: STYLE, recent: (WITH_PROJECT || WITH_EDITCACHE) ? JSON.stringify([{ path: PROJECT_PATH, name: 'Audit film', lastOpened: new Date().toISOString() }]) : '[]' });
    const page = await context.newPage();
    let errors = [];
    page.on('pageerror', (error) => errors.push(error.message.slice(0, 200)));
    await page.goto(BASE_URL, { waitUntil: 'load', timeout: 240_000 });
    await page.locator('[data-studio-action^="workspace:"]').first().waitFor({ timeout: 240_000 });
    // A dev server whose generated guide pages are out of date asks once per version whether to sync them now; keep working.
    await page.getByRole('button', { name: 'Later' }).first().click({ timeout: 3000 }).catch(() => {});
    if (!pages.length) {
      pages = await page.$$eval('[data-studio-action^="workspace:"]', (els) => [...new Set(els.map((el) => el.getAttribute('data-studio-action').slice('workspace:'.length)))]);
    }
    if (WITH_EDITCACHE) {
      // Loads the project before any page is visited, so the Edit page (and every other page, incidentally) sees a real timeline.
      await page.evaluate(stubProject, { path: PROJECT_PATH, withTimeline: true });
      await page.locator('[data-studio-action="workspace:projects"]').first().dispatchEvent('click');
      await page.getByRole('button', { name: /^\s*Open\s*$/ }).first().click({ timeout: 15_000 }).catch(() => {});
      await page.locator('.pw-steps .pw-step').first().waitFor({ timeout: 30_000 }).catch(() => {});
      // Opening a project can bring the guide-sync question back; dismiss it again before measuring any page.
      await page.getByRole('button', { name: 'Later' }).first().click({ timeout: 3000 }).catch(() => {});
    }
    for (const id of pages) {
      const selector = `[data-studio-action="workspace:${id}"]`;
      if (await page.locator(selector).count() === 0) await page.reload({ waitUntil: 'load' });
      if (await page.locator(selector).count() === 0) { results.push({ page: id, size: size.id, theme, missing: true }); continue; }
      errors = [];
      try {
        await page.locator(selector).first().dispatchEvent('click');
        await page.waitForTimeout(900);
        await page.waitForFunction(() => !/^\s*Opening [^]{0,40}(…|\.\.\.)\s*$/.test(document.querySelector('.app-main-surface')?.textContent || ''), null, { timeout: 90_000 }).catch(() => {});
        if (WITH_SETDESIGN && id === 'set_design') {
          await page.getByRole('button', { name: 'Later' }).first().click({ timeout: 4000 }).catch(() => {});
          await page.evaluate(seedSetDesign);
          const toggle = page.locator('[data-automation-id="setdesign-timeline-toggle"]');
          if (await toggle.count() && await page.locator('[data-automation-id="setdesign-timeline"]').count() === 0) await toggle.first().dispatchEvent('click');
          const expand = page.locator('[data-automation-id^="setdesign-timeline-expand-"]').first();
          if (await expand.count()) await expand.dispatchEvent('click');
          await page.locator('[data-automation-id^="setdesign-timeline-key-"]').first().dispatchEvent('pointerdown', { button: 0, pointerId: 1 }).catch(() => {});
          await page.waitForTimeout(400);
        }
        const data = await page.evaluate(measure);
        await page.screenshot({ path: resolve(SHOT_DIR, `${id}-${theme}-${size.id}.png`) });
        results.push({ page: id, size: size.id, theme, ...data, ...(WITH_OPEN ? await auditOpen(page) : {}), errors: [...errors] });
      } catch (error) {
        results.push({ page: id, size: size.id, theme, failed: String(error).slice(0, 300), errors: [...errors] });
        await page.reload({ waitUntil: 'load' }).catch(() => {});
      }
      process.stdout.write(`${size.id} ${theme} ${id}\n`);
    }
    if (WITH_PROJECT) {
      try {
        await page.evaluate(stubProject, { path: PROJECT_PATH, withTimeline: false });
        await page.locator('[data-studio-action="workspace:projects"]').first().dispatchEvent('click');
        await page.getByRole('button', { name: /^\s*Open\s*$/ }).first().click({ timeout: 15_000 });
        await page.locator('.pw-steps .pw-step').first().waitFor({ timeout: 30_000 });
        const count = await page.locator('.pw-steps .pw-step').count();
        for (let index = 0; index < count; index += 1) {
          errors = [];
          const step = page.locator('.pw-steps .pw-step').nth(index);
          const name = ((await step.locator('.project-hub__phase-label').first().innerText().catch(() => '')) || String(index)).trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || String(index);
          const id = `project-step-${index + 1}-${name}`;
          try {
            await step.click({ timeout: 10_000 });
            await page.waitForTimeout(900);
            const data = await page.evaluate(measure);
            await page.screenshot({ path: resolve(SHOT_DIR, `${id}-${theme}-${size.id}.png`) });
            results.push({ page: id, size: size.id, theme, ...data, ...(WITH_OPEN ? await auditOpen(page) : {}), errors: [...errors] });
          } catch (error) {
            results.push({ page: id, size: size.id, theme, failed: String(error).slice(0, 300), errors: [...errors] });
          }
          process.stdout.write(`${size.id} ${theme} ${id}
`);
        }
      } catch (error) {
        results.push({ page: 'project-steps', size: size.id, theme, failed: String(error).slice(0, 300) });
      }
    }
    if (WITH_SERIES) {
      try {
        await page.locator('[data-studio-action="workspace:series"]').first().dispatchEvent('click');
        await page.waitForTimeout(900);
        await page.getByRole('button', { name: /^\s*New series\s*$/ }).first().click({ timeout: 10_000 }).catch(() => {});
        await page.getByPlaceholder(/Silver Road/).first().fill('Audit series', { timeout: 10_000 });
        await page.getByRole('button', { name: /Create series/ }).first().click({ timeout: 10_000 });
        await page.locator('[role="tab"].ck-setup__chip').first().waitFor({ timeout: 30_000 });
        const tabs = page.locator('[role="tab"].ck-setup__chip');
        const total = await tabs.count();
        for (let index = 0; index < total; index += 1) {
          errors = [];
          const tab = tabs.nth(index);
          const name = ((await tab.innerText().catch(() => '')) || String(index)).trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
          const id = `series-step-${name}`;
          try {
            await tab.click({ timeout: 10_000 });
            await page.waitForTimeout(500);
            // The Cast step: one person, with the Detail fold and every other fold open.
            if (/cast$|^2/.test(name) && !/time/.test(name)) {
              await page.getByRole('button', { name: /Add a person/ }).first().click({ timeout: 5000 }).catch(() => {});
              await page.waitForTimeout(300);
            }
            await page.evaluate(() => { document.querySelectorAll('.app-main-surface details:not([open])').forEach((d) => { if (!/menu/i.test(d.className)) d.open = true; }); });
            await page.waitForTimeout(300);
            const data = await page.evaluate(measure);
            await page.screenshot({ path: resolve(SHOT_DIR, `${id}-${theme}-${size.id}.png`) });
            results.push({ page: id, size: size.id, theme, ...data, errors: [...errors] });
          } catch (error) {
            results.push({ page: id, size: size.id, theme, failed: String(error).slice(0, 300), errors: [...errors] });
          }
          process.stdout.write(`${size.id} ${theme} ${id}\n`);
        }
      } catch (error) {
        results.push({ page: 'series-steps', size: size.id, theme, failed: String(error).slice(0, 300) });
      }
    }
    await context.close();
  }
}
await browser.close();
writeFileSync(resolve(OUT_DIR, 'results.json'), JSON.stringify(results, null, 2));
console.log(`Wrote ${results.length} results to ${OUT_DIR}`);
// A page that never opened was not looked at, so the audit does not pass (audit WP-38).
const unopened = results.filter((entry) => entry.missing || entry.failed);
if (unopened.length) {
  console.error(`FAILED: ${unopened.length} page(s) never opened: ${[...new Set(unopened.map((entry) => `${entry.page} ${entry.theme ?? ''} ${entry.size ?? ''}`.trim()))].join(', ')}`);
  process.exitCode = 1;
}
