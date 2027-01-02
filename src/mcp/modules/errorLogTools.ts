/**
 * Read-only MCP diagnostics module for the Studio Error Log and Activity Inbox (PKG-20).
 * Never mutates or clears user logs.
 */
import { getErrorLog } from '../../services/errorLog.ts';
import { activityInbox } from '../../core/activityInbox.ts';
import { registerStudioToolModule, type StudioToolModule } from '../toolModules.ts';

export const ERROR_LOG_TOOL_MODULE: StudioToolModule = {
  id: 'error_log',
  label: 'Diagnostics: Error Log',
  tools: [
    {
      name: 'error_log_list',
      description: 'Read recent Studio error log entries (secret-redacted). Optional filter by source and limit (1-100). Read-only.',
      parameters: {
        type: 'object',
        properties: {
          source: { type: 'string', description: 'Optional case-insensitive substring match against entry.source.' },
          limit: { type: 'number', description: 'Maximum entries to return (default 25, max 100).' },
        },
      },
    },
    {
      name: 'error_log_summary',
      description: 'Return counts of recorded Studio errors grouped by source, latest error, and Activity Inbox summary. Read-only.',
      parameters: {
        type: 'object',
        properties: {},
      },
    },
  ],
  async execute(name, args) {
    if (name === 'error_log_list') {
      const sourceFilter = typeof args.source === 'string' ? args.source.trim().toLowerCase() : '';
      const rawLimit = typeof args.limit === 'number' && Number.isFinite(args.limit) ? Math.floor(args.limit) : 25;
      const limit = Math.min(100, Math.max(1, rawLimit));
      const all = getErrorLog();
      const filtered = sourceFilter
        ? all.filter((entry) => entry.source.toLowerCase().includes(sourceFilter))
        : all;
      return { ok: true, total: filtered.length, entries: filtered.slice(0, limit) };
    }
    if (name === 'error_log_summary') {
      const all = getErrorLog();
      const bySource: Record<string, number> = {};
      for (const entry of all) {
        bySource[entry.source] = (bySource[entry.source] || 0) + 1;
      }
      return {
        ok: true,
        total: all.length,
        bySource,
        latest: all[0] ?? null,
        inbox: activityInbox.summary(),
      };
    }
    return undefined;
  },
};

registerStudioToolModule(ERROR_LOG_TOOL_MODULE);
