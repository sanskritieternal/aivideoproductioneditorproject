import React, { useEffect, useMemo, useState } from 'react';
import type { AppSidebarProps } from './AppSidebar';
import CommandPalette from './CommandPalette';
import { ChevronRightIcon, ExportIcon, FolderIcon, SearchIcon, SettingsIcon } from './icons';
import { buildPaletteEntries, shouldOpenPalette, type PaletteEntry } from '../config/commandPalette';
import {
  CALM_MODES, CALM_SYSTEM_IDS, SG_FOLDED_KEY, SG_MINI_KEY, SG_PINNED_KEY,
  buildSingleSidebar, calmModeForWorkspace, readStringList, toggleFolded, togglePinned,
  type CalmModeId,
} from '../config/singleSidebarModel';

const load = (key: string): string | null => { try { return window.localStorage.getItem(key); } catch { return null; } };
const save = (key: string, value: string) => { try { window.localStorage.setItem(key, value); } catch { /* storage full or blocked: the choice lasts until the window closes */ } };

/**
 * The single sidebar of the calm style (plan 96, stage 3): the current project on top, a find box (Ctrl K), a Pinned group,
 * foldable groups, and Deliver, Folder and Settings at the bottom. The pages come from `nav`, so Simple, Standard and Pro
 * still decide what is in it. Every page button keeps its `data-studio-action`, even in a folded group (the list is only hidden).
 */
const SingleSidebar: React.FC<AppSidebarProps> = ({ nav, activeWorkspace, onSwitch, collapsed, projectName, projectStatus, onOpenProject, onOpenSettings, onOpenPricing, settingsOpen = false, onCloseSettings }) => {
  const [pinned, setPinned] = useState<string[]>(() => readStringList(load(SG_PINNED_KEY)));
  const [folded, setFolded] = useState<string[]>(() => readStringList(load(SG_FOLDED_KEY)));
  const [miniOwn, setMiniOwn] = useState<boolean>(() => load(SG_MINI_KEY) === 'true');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [activeMode, setActiveMode] = useState<CalmModeId>(() => calmModeForWorkspace(String(activeWorkspace)));
  const mini = miniOwn || collapsed;

  // Keep the 6-mode tab synced when navigating via Ctrl+K, links, or Studio Agent.
  useEffect(() => {
    const id = String(activeWorkspace);
    if (!CALM_SYSTEM_IDS.includes(id)) setActiveMode(calmModeForWorkspace(id));
  }, [activeWorkspace]);

  const groups = useMemo(() => buildSingleSidebar(nav, String(activeWorkspace), pinned, folded), [nav, activeWorkspace, pinned, folded]);
  const modeItemsById = useMemo(() => {
    const map = new Map<string, (typeof nav.items)[number]>();
    for (const item of nav.items) map.set(String(item.id), item);
    return map;
  }, [nav.items]);
  const activeModeDef = useMemo(() => CALM_MODES.find((m) => m.id === activeMode) || CALM_MODES[0], [activeMode]);
  const modeItems = useMemo(
    () => activeModeDef.ids.map((id) => modeItemsById.get(id)).filter((item): item is (typeof nav.items)[number] => Boolean(item)),
    [activeModeDef, modeItemsById],
  );
  const systemItems = useMemo(
    () => CALM_SYSTEM_IDS.map((id) => modeItemsById.get(id)).filter((item): item is (typeof nav.items)[number] => Boolean(item)),
    [modeItemsById],
  );
  const entries = useMemo(() => buildPaletteEntries(nav), [nav]);
  // Ctrl K opens the palette everywhere (Edit clip-split moved to Ctrl B).
  const keyOpensPalette = shouldOpenPalette({ key: 'k', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false }, String(activeWorkspace));
  const hasDeliver = nav.items.some((item) => item.id === 'EXPORT');

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!shouldOpenPalette(event, String(activeWorkspace))) return;
      event.preventDefault();
      setPaletteOpen((open) => !open);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeWorkspace]);

  const go = (id: string) => { if (settingsOpen) onCloseSettings?.(); onSwitch(id as AppSidebarProps['activeWorkspace']); };
  const choose = (entry: PaletteEntry) => {
    setPaletteOpen(false);
    if (entry.id === 'action:settings') onOpenSettings?.();
    else if (entry.id === 'action:pricing') onOpenPricing?.();
    else if (entry.id === 'action:project') onOpenProject?.();
    else go(entry.id);
  };
  const updatePinned = (id: string) => setPinned((current) => { const next = togglePinned(current, id); save(SG_PINNED_KEY, JSON.stringify(next)); return next; });
  const updateFolded = (id: string) => setFolded((current) => { const next = toggleFolded(current, id); save(SG_FOLDED_KEY, JSON.stringify(next)); return next; });
  const toggleMini = () => setMiniOwn((current) => { save(SG_MINI_KEY, String(!current)); return !current; });
  const exportActive = activeWorkspace === 'EXPORT' && !settingsOpen;

  return (
    <nav className={`sg${mini ? ' sg--mini' : ''}`} aria-label="Workspaces">
      <div className="sg__head">
        <button type="button" className="sg__project" onClick={onOpenProject} title={projectName ? `${projectName} · ${projectStatus.label}` : 'Choose a project folder'}>
          <span className="sg__project-icon"><FolderIcon className="w-4 h-4" /><i className={`sg__dot sg__dot--${projectStatus.tone}`} /></span>
          <span className="sg__project-text">
            <span className="sg__over">Current project</span>
            <span className="sg__project-name">{projectName || 'No project folder'}</span>
            <span className="sg__project-status">{projectStatus.label}</span>
          </span>
        </button>
        <button type="button" className="sg__find" onClick={() => setPaletteOpen(true)} title="Find a page or tool (Ctrl K)">
          <SearchIcon className="w-4 h-4" />
          <span className="sg__find-text">Jump to page…</span>
          {keyOpensPalette ? <kbd>Ctrl K</kbd> : null}
        </button>
        <div className="sg__modes" role="tablist" aria-label="Studio modes">
          {CALM_MODES.map((mode) => (
            <button
              key={mode.id}
              type="button"
              role="tab"
              aria-selected={activeMode === mode.id}
              className={`sg__mode${activeMode === mode.id ? ' is-active' : ''}`}
              onClick={() => setActiveMode(mode.id)}
            >
              {mode.label}
            </button>
          ))}
        </div>
      </div>

      <div className="sg__scroll">
        {pinned.length > 0 && groups[0]?.pinned && (
          <section className="sg__group is-open" aria-label="Pinned">
            <div className="sg__group-head sg__group-head--static"><span className="sg__group-name">Pinned</span></div>
            <ul className="sg__list" role="list">
              {groups[0].items.map((item) => {
                const isActive = item.id === activeWorkspace && !settingsOpen;
                const Icon = modeItemsById.get(item.id)?.icon;
                return (
                  <li key={item.id} className="sg__row">
                    <button type="button" className={`sg__item${isActive ? ' is-active' : ''}`} aria-current={isActive ? 'page' : undefined} title={item.description} onClick={() => go(item.id)}>
                      {Icon ? <Icon className="sg__icon" /> : <span className="sg__icon" />}
                      <span className="sg__text">{item.name}</span>
                    </button>
                    <button type="button" className="sg__pin is-on" aria-pressed="true" aria-label={`Unpin ${item.name}`} title="Unpin" onClick={() => updatePinned(item.id)}>★</button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <section className="sg__group is-open" aria-label={activeModeDef.label}>
          <div className="sg__group-head sg__group-head--static">
            <span className="sg__group-name">{activeModeDef.label}</span>
          </div>
          <ul className="sg__list" role="list">
            {modeItems.map((item) => {
              const id = String(item.id);
              const isActive = item.id === activeWorkspace && !settingsOpen;
              const isPinned = pinned.includes(id);
              const Icon = item.icon;
              return (
                <li key={id} className="sg__row">
                  <button
                    type="button"
                    className={`sg__item${isActive ? ' is-active' : ''}`}
                    aria-current={isActive ? 'page' : undefined}
                    title={mini ? `${item.name} · ${item.description}` : item.description}
                    data-studio-action={`workspace:${id.toLowerCase()}`}
                    onClick={() => go(id)}
                  >
                    {Icon ? <Icon className="sg__icon" /> : <span className="sg__icon" />}
                    <span className="sg__text">{item.name}</span>
                  </button>
                  <button
                    type="button"
                    className={`sg__pin${isPinned ? ' is-on' : ''}`}
                    aria-pressed={isPinned}
                    aria-label={isPinned ? `Unpin ${item.name}` : `Pin ${item.name}`}
                    title={isPinned ? 'Unpin' : 'Pin to the top'}
                    onClick={() => updatePinned(id)}
                  >
                    {isPinned ? '★' : '☆'}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        {systemItems.length > 0 && (
          <section className={`sg__group${!folded.includes('SYSTEM') || CALM_SYSTEM_IDS.includes(String(activeWorkspace)) ? ' is-open' : ''}`} aria-label="System & Help">
            <button type="button" className="sg__group-head" aria-expanded={!folded.includes('SYSTEM') || CALM_SYSTEM_IDS.includes(String(activeWorkspace))} onClick={() => updateFolded('SYSTEM')}>
              <ChevronRightIcon className="sg__chev" />
              <span className="sg__group-name">System &amp; Help</span>
            </button>
            <ul className="sg__list" role="list" hidden={folded.includes('SYSTEM') && !CALM_SYSTEM_IDS.includes(String(activeWorkspace)) && !mini}>
              {systemItems.map((item) => {
                const id = String(item.id);
                const isActive = item.id === activeWorkspace && !settingsOpen;
                const Icon = item.icon;
                return (
                  <li key={id} className="sg__row">
                    <button
                      type="button"
                      className={`sg__item${isActive ? ' is-active' : ''}`}
                      aria-current={isActive ? 'page' : undefined}
                      title={mini ? `${item.name} · ${item.description}` : item.description}
                      data-studio-action={`workspace:${id.toLowerCase()}`}
                      onClick={() => go(id)}
                    >
                      {Icon ? <Icon className="sg__icon" /> : <span className="sg__icon" />}
                      <span className="sg__text">{item.name}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {/* Keep hidden automation hooks for every group & workspace outside the active mode so Studio Agent/tests always find them. */}
        <div className="sg__hook" aria-hidden="true">
          {groups.filter((group) => !group.pinned).map((group) => (
            <React.Fragment key={group.id}>
              <button type="button" tabIndex={-1} data-studio-action={`workspace-group:${group.id.toLowerCase()}`} onClick={() => go(group.items[0].id)} />
              {group.items.map((item) => (
                !modeItems.some((m) => String(m.id) === item.id) && !systemItems.some((s) => String(s.id) === item.id) ? (
                  <button key={item.id} type="button" tabIndex={-1} data-studio-action={`workspace:${item.id.toLowerCase()}`} onClick={() => go(item.id)} />
                ) : null
              ))}
            </React.Fragment>
          ))}
        </div>
      </div>

      <div className="sg__foot">
        {hasDeliver && (
          <button type="button" className={`sg__item${exportActive ? ' is-active' : ''}`} aria-current={exportActive ? 'page' : undefined} onClick={() => go('EXPORT')} title="Deliver: export the finished film">
            <ExportIcon className="sg__icon" />
            <span className="sg__text">Deliver</span>
          </button>
        )}
        <button type="button" className="sg__item" onClick={onOpenProject} title="Project folder">
          <FolderIcon className="sg__icon" />
          <span className="sg__text">Folder</span>
        </button>
        <button type="button" className={`sg__item${settingsOpen ? ' is-active' : ''}`} aria-current={settingsOpen ? 'page' : undefined} onClick={onOpenSettings} title="Settings & API keys">
          <SettingsIcon className="sg__icon" />
          <span className="sg__text">Settings</span>
        </button>
        <button type="button" className="sg__item sg__shrink" onClick={toggleMini} aria-pressed={mini} title={mini ? 'Show names' : 'Shrink to icons'}>
          <ChevronRightIcon className="sg__icon sg__shrink-icon" />
          <span className="sg__text">Shrink</span>
        </button>
      </div>

      {paletteOpen && <CommandPalette entries={entries} onChoose={choose} onClose={() => setPaletteOpen(false)} />}
    </nav>
  );
};

export default SingleSidebar;
