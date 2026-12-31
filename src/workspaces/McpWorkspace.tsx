import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { ActionBar } from '../components/calm/CalmParts';
import StudioConnectPanel from '../components/StudioConnectPanel';
import { listStudioToolModules, subscribeStudioToolModules } from '../mcp/toolModules';
import { ASSISTANT_GROUP_ID, buildMcpCatalog, filterMcpCatalog, type McpFlagFilter } from '../services/mcpCatalog';

const FILTERS: Array<{ id: McpFlagFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'read', label: 'Read only' },
  { id: 'writes', label: 'Changes the project' },
  { id: 'paid', label: 'Costs credits' },
  { id: 'destructive', label: 'Deletes' },
];

let moduleRevision = 0;
const subscribe = (listener: () => void) => subscribeStudioToolModules(() => { moduleRevision += 1; listener(); });
const revision = () => moduleRevision;

interface McpWorkspaceProps {
  /** Tools App.tsx publishes outside the modules (assistant and project tools). */
  otherTools: Array<{ name?: string; description?: string }>;
}

/** Connect an agent to the editor, and see every tool it gets. The list is read from the running app. */
const McpWorkspace: React.FC<McpWorkspaceProps> = ({ otherTools }) => {
  const modulesChanged = useSyncExternalStore(subscribe, revision);
  const [query, setQuery] = useState('');
  const [flag, setFlag] = useState<McpFlagFilter>('all');
  const bridge = typeof window !== 'undefined' ? (window as any).electron?.studioTools : undefined;
  const [smallList, setSmallList] = useState(false);
  useEffect(() => { void bridge?.smallList?.().then((value: boolean) => setSmallList(value)); }, [bridge]);
  const catalog = useMemo(
    () => buildMcpCatalog(listStudioToolModules(), otherTools),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [modulesChanged, otherTools.length],
  );
  const shown = useMemo(() => filterMcpCatalog(catalog, query, flag), [catalog, query, flag]);
  const total = catalog.reduce((sum, group) => sum + group.tools.length, 0);
  const matching = shown.reduce((sum, group) => sum + group.tools.length, 0);

  return (
    <div className="app-page-scroll">
      <section className="app-page">
        <ActionBar title="MCP" hint="Connect Claude, Codex or any MCP client to this editor, and see what it can do here." />

        <div className="app-card p-4"><StudioConnectPanel /></div>

        {bridge?.smallList && (
          <label className="app-card p-4 flex items-start gap-3">
            <input type="checkbox" data-testid="mcp-small-list" checked={smallList} onChange={(event) => { void bridge.smallList(event.target.checked).then((value: boolean) => setSmallList(value)); }} />
            <span>
              <strong>Give agents a small tool list</strong>
              <span className="app-page__note block">Agents get a few core tools and find the others when they need them, which saves their memory and cost. Start the agent again after changing this. The list below still shows every tool.</span>
            </span>
          </label>
        )}

        <header className="app-page__head">
          <div>
            <h3 className="app-page__subtitle">Tools</h3>
            <p className="app-page__note">{total} tools in this version{matching !== total ? `, ${matching} shown` : ''}.</p>
          </div>
          <input
            className="app-page__search"
            type="search"
            placeholder="Search tools (for example timeline, voice, export)"
            aria-label="Search tools"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </header>
        <div className="app-filter-row" role="group" aria-label="Kind of tool">
          {FILTERS.map((option) => (
            <button key={option.id} type="button" className={`app-filter${flag === option.id ? ' is-active' : ''}`} aria-pressed={flag === option.id} onClick={() => setFlag(option.id)}>
              {option.label}
            </button>
          ))}
        </div>
        {shown.length === 0 && <p className="app-page__note">No tool matches.</p>}
        {shown.map((group) => (
          <details key={group.id} className="app-card mcp-group" open={Boolean(query.trim()) || undefined}>
            <summary>
              <strong>{group.label}</strong>
              <span className="app-page__note">{group.tools.length} tools{group.id === ASSISTANT_GROUP_ID ? ', not marked by kind' : ''}</span>
            </summary>
            <ul className="mcp-tools">
              {group.tools.map((tool) => (
                <li key={tool.name}>
                  <div className="mcp-tools__name">
                    <code>{tool.name}</code>
                    {tool.writes && <span className="pk-chip pk-chip--accent">changes</span>}
                    {tool.paid && <span className="pk-chip pk-chip--warn">costs credits</span>}
                    {tool.destructive && <span className="pk-chip pk-chip--danger">deletes</span>}
                  </div>
                  <p className="app-page__note">{tool.description}</p>
                </li>
              ))}
            </ul>
          </details>
        ))}
      </section>
    </div>
  );
};

export default McpWorkspace;
