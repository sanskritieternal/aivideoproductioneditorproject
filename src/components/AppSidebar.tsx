import React, { useState } from 'react';
import type { Workspace } from '../types';
import type { UIMode } from '../config/uiModes';
import type { ResolvedWorkspaceNav } from '../config/workspaceNav';
import { FolderIcon, SearchIcon, SettingsIcon } from './icons';
import { useFindPage } from './useFindPage';
import { SG_FOLDED_KEY, readStringList, toggleFolded } from '../config/singleSidebarModel';

export type SidebarProjectStatus = {
  label: string;
  tone: 'ready' | 'busy' | 'attention';
};

export interface AppSidebarProps {
  nav: ResolvedWorkspaceNav;
  activeWorkspace: Workspace;
  onSwitch: (workspace: Workspace) => void;
  uiMode: UIMode;
  collapsed: boolean;
  projectName?: string | null;
  projectStatus: SidebarProjectStatus;
  onOpenProject?: () => void;
  onOpenSettings?: () => void;
  onOpenPricing?: () => void;
  /** Settings has its own list of sections, so the sidebar drops its page list while Settings is open (the rail layout) and marks the Settings button. */
  settingsOpen?: boolean;
  /** Closes Settings; used when a group of the rail is chosen while Settings is open. */
  onCloseSettings?: () => void;
}

/**
 * macOS-style source list: grouped rows, quiet section labels, a single
 * tinted selection. Collapses to an icon rail so the canvas gets the room.
 */
const AppSidebar: React.FC<AppSidebarProps> = (props) => {
  const { nav, activeWorkspace, onSwitch, collapsed, projectName, projectStatus, onOpenProject, onOpenSettings } = props;
  const find = useFindPage(props);
  const [folded, setFolded] = useState<string[]>(() => { try { return readStringList(window.localStorage.getItem(SG_FOLDED_KEY)); } catch { return []; } });
  const fold = (id: string) => setFolded((current) => {
    const next = toggleFolded(current, id);
    try { window.localStorage.setItem(SG_FOLDED_KEY, JSON.stringify(next)); } catch { /* lasts until the window closes */ }
    return next;
  });
  return (
    <nav
      className={`app-sidebar ${collapsed ? 'app-sidebar--collapsed' : ''}`}
      aria-label="Workspaces"
    >
      <div className="app-sidebar__scroll">
        <button type="button" className="app-sidebar__item app-sidebar__find" onClick={find.show} title="Find a page or tool (Ctrl K)">
          <SearchIcon className="app-sidebar__icon" />
          <span className="app-sidebar__text">Find a page or tool…</span>
        </button>
        {nav.groups.map((group) => {
          const groupActive = group.items.some((item) => item.id === activeWorkspace);
          return (
            <section
              key={group.id}
              className={`app-sidebar__group ${groupActive ? 'app-sidebar__group--active' : ''}`}
              aria-label={group.name}
            >
              <button type="button" className="app-sidebar__label" title={group.description} aria-expanded={collapsed || groupActive || !folded.includes(group.id)} onClick={() => { if (!collapsed && !groupActive) fold(group.id); }}>
                <span>{group.name}</span>
              </button>
              {/* The open page's group never folds; a folded list is hidden, not removed, so the agent still finds its buttons. */}
              <ul className="app-sidebar__list" role="list" hidden={!collapsed && !groupActive && folded.includes(group.id)}>
                {group.items.map((item) => {
                  const isActive = item.id === activeWorkspace;
                  const Icon = item.icon;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => onSwitch(item.id)}
                        data-studio-action={`workspace:${String(item.id).toLowerCase()}`}
                        aria-current={isActive ? 'page' : undefined}
                        title={collapsed ? `${item.name} · ${item.description}` : item.description}
                        className={`app-sidebar__item ${isActive ? 'app-sidebar__item--active' : ''}`}
                      >
                        <Icon className="app-sidebar__icon" />
                        <span className="app-sidebar__text">{item.name}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {/* Keep a group-level hook for the Studio Agent automation. */}
              <button
                type="button"
                className="app-sidebar__group-hook"
                tabIndex={-1}
                aria-hidden="true"
                data-studio-action={`workspace-group:${group.id.toLowerCase()}`}
                onClick={() => onSwitch(group.items[0].id)}
              />
            </section>
          );
        })}
      </div>

      <div className="app-sidebar__footer">
        <button
          type="button"
          className="app-sidebar__project"
          onClick={onOpenProject}
          title={projectName ? `${projectName} · ${projectStatus.label}` : 'Choose a project folder'}
        >
          <span className="app-sidebar__project-icon">
            <FolderIcon className="w-4 h-4" />
          </span>
          <span className="app-sidebar__project-text">
            <span className="app-sidebar__project-name">{projectName || 'No project folder'}</span>
            <span className={`app-sidebar__project-status app-sidebar__project-status--${projectStatus.tone}`}>
              <span className="app-sidebar__project-dot" />
              {projectStatus.label}
            </span>
          </span>
        </button>
        <button
          type="button"
          className="app-sidebar__item app-sidebar__item--utility"
          onClick={onOpenSettings}
          title="Settings & API keys"
        >
          <SettingsIcon className="app-sidebar__icon" />
          <span className="app-sidebar__text">Settings</span>
        </button>
      </div>
      {find.palette}
    </nav>
  );
};

export default AppSidebar;
