import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { AppSidebarProps } from './AppSidebar';
import { ClipboardCheckIcon, EditIcon, ExportIcon, FolderIcon, HomeIcon, InfoIcon, ScriptIcon, SettingsIcon, SparklesIcon, WandSparklesIcon, SearchIcon } from './icons';
import { useFindPage } from './useFindPage';
import { hueOfGroup, hueOfPage } from '../config/pageHues';

/** The list sidebar's group icons repeat; on a rail, where the icon carries the meaning, each group has its own. */
const RAIL_ICONS: Record<string, React.FC<{ className?: string }>> = {
  PROJECTS: ScriptIcon, SCRIPT_GENERATOR: WandSparklesIcon, CREATE: SparklesIcon, EDITING: EditIcon, REVIEW: ClipboardCheckIcon, DELIVERY: ExportIcon, HELP: InfoIcon,
};

/**
 * The rail layout of the Vivid style (while Settings is open and the panel is docked, the panel holds the list of Settings sections, which the
 * Settings page puts into the slot "settings-nav-slot"; so there is one sidebar next to the page, as with every other group): one icon per sidebar group, and beside it the pages of the
 * group being looked at. Every page button stays in the document (only hidden), so the Studio Agent's
 * `workspace:` actions work as with the list sidebar. When the sidebar is collapsed or the window is
 * narrow, the panel opens over the page after a click on a group and closes again.
 */
const NARROW = '(max-width: 760px)';
const subscribeNarrow = (listener: () => void) => {
  const query = window.matchMedia(NARROW);
  query.addEventListener('change', listener);
  return () => query.removeEventListener('change', listener);
};
const isNarrow = () => window.matchMedia(NARROW).matches;

const VividSidebar: React.FC<AppSidebarProps> = (props) => {
  const { nav, activeWorkspace, onSwitch, collapsed, projectName, projectStatus, onOpenProject, onOpenSettings, settingsOpen = false, onCloseSettings } = props;
  const find = useFindPage(props);
  const activeGroupId = nav.groups.find((group) => group.items.some((item) => item.id === activeWorkspace))?.id;
  const [shownId, setShownId] = useState(activeGroupId);
  const narrow = useSyncExternalStore(subscribeNarrow, isNarrow, () => false);
  const docked = !collapsed && !narrow;
  const [flyout, setFlyout] = useState(false);
  const root = useRef<HTMLElement>(null);
  useEffect(() => { setShownId(activeGroupId); setFlyout(false); }, [activeGroupId, activeWorkspace]);
  useEffect(() => {
    if (!flyout) return undefined;
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setFlyout(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setFlyout(false); };
    window.addEventListener('pointerdown', outside);
    window.addEventListener('keydown', escape);
    return () => { window.removeEventListener('pointerdown', outside); window.removeEventListener('keydown', escape); };
  }, [flyout]);
  const shown = nav.groups.find((group) => group.id === shownId) ?? nav.groups[0];
  const hasHome = nav.items.some((item) => item.id === 'DASHBOARD');

  return (
    <nav ref={root} className="vside" aria-label="Workspaces">
      <div className="vrail">
        <button type="button" className="vrail__item" onClick={find.show} title="Find a page or tool (Ctrl K)">
          <span className="vrail__icon"><SearchIcon className="w-5 h-5" /></span>
          <span>Find</span>
        </button>
        {hasHome && (
          <button type="button" className={`vrail__item${activeWorkspace === 'DASHBOARD' && !settingsOpen ? ' is-active' : ''}`} onClick={() => { if (settingsOpen) onCloseSettings?.(); onSwitch('DASHBOARD'); }} title="Home: the dashboard">
            <span className="vrail__icon"><HomeIcon className="w-5 h-5" /></span>
            <span>Home</span>
          </button>
        )}
        {nav.groups.map((group) => {
          const Icon = RAIL_ICONS[group.id] ?? group.icon;
          const active = !settingsOpen && group.id === shown?.id && activeWorkspace !== 'DASHBOARD';
          return (
            <button
              key={group.id}
              type="button"
              className={`vrail__item h-${hueOfGroup(group.id)}${active ? ' is-active' : ''}`}
              title={`${group.name}: ${group.description}`}
              data-studio-action={`workspace-group:${group.id.toLowerCase()}`}
              onClick={() => {
                if (settingsOpen) onCloseSettings?.();
                setShownId(group.id);
                if (!docked) { setFlyout(!(flyout && shownId === group.id)); return; }
                if (activeWorkspace === 'DASHBOARD') onSwitch((group.items.find((item) => item.id !== 'DASHBOARD') ?? group.items[0]).id);
              }}
            >
              <span className="vrail__icon"><Icon className="w-5 h-5" /></span>
              <span className="vrail__label">{group.name}</span>
            </button>
          );
        })}
        <span className="vrail__grow" />
        <button type="button" className="vrail__item" onClick={onOpenProject} title={projectName ? `${projectName} · ${projectStatus.label}` : 'Choose a project folder'}>
          <span className="vrail__icon"><FolderIcon className="w-5 h-5" /><i className={`vrail__dot vrail__dot--${projectStatus.tone}`} /></span>
          <span>Folder</span>
        </button>
        <button type="button" className={`vrail__item${settingsOpen ? ' is-active' : ''}`} aria-current={settingsOpen ? 'page' : undefined} onClick={onOpenSettings} title="Settings & API keys">
          <span className="vrail__icon"><SettingsIcon className="w-5 h-5" /></span>
          <span>Settings</span>
        </button>
      </div>
      <div className={`vpanel${docked ? '' : ' vpanel--over'}${settingsOpen && docked ? ' vpanel--settings' : ''}`} hidden={!docked && !flyout}>
        {settingsOpen && docked && <div id="settings-nav-slot" className="vpanel__settings" />}
        {nav.groups.map((group) => (
          <section key={group.id} className="vpanel__group" aria-label={group.name} hidden={(settingsOpen && docked) || group.id !== shown?.id}>
            <h3>{group.name}</h3>
            <ul role="list">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = item.id === activeWorkspace;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      className={`vpanel__item${isActive ? ' is-active' : ''}`}
                      aria-current={isActive ? 'page' : undefined}
                      title={item.description}
                      data-studio-action={`workspace:${String(item.id).toLowerCase()}`}
                      onClick={() => { setFlyout(false); onSwitch(item.id); }}
                    >
                      <span className={`vtile vtile--sm h-${hueOfPage(item.id, group.id)}`}><Icon className="w-4 h-4" /></span>
                      <span>{item.name}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      {find.palette}
    </nav>
  );
};

export default VividSidebar;
