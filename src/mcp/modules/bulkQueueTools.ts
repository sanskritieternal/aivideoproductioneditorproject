/**
 * Agent tools for the Bulk queue page: add prompts (one per line, CSV or a ScriptFlow export),
 * read the table, change or remove rows, set the defaults, and run, pause, resume or stop the
 * queue. bulk_queue_run spends provider credits and needs confirm: true; it starts the run and
 * returns at once (poll bulk_queue_get for progress).
 */
import { registerStudioToolModule, str, type StudioTool } from '../toolModules.ts';
import { describeSpendStatus } from '../../services/spendGuard.ts';
import { CONFIRM_PROP, confirmSpending, requireConfirm } from '../paidGuard.ts';
import {
  MAX_CONCURRENCY, addBulkPrompts, getBulkQueue, parsePromptImport, requeueRows, setBulkQueue, summarizeRows,
  type BulkKind, type BulkRow, type BulkSettings, type ImportFormat, type ImportedPrompt,
} from '../../services/bulkQueue.ts';
import { allBulkRoutes, getBulkRoute, normalizeImportedRoutes, resolveBulkRouteId } from '../../services/bulkQueueRoutes.ts';
import { getBulkRunProgress, getBulkRunState, holdBulkRow, pauseBulkQueue, releaseBulkRow, resumeBulkQueue, runBulkQueue, stopBulkQueue, stopBulkRow } from '../../services/bulkQueueRunner.ts';

const KINDS: BulkKind[] = ['video', 'image'];
const kindOf = (value: unknown): BulkKind | undefined => (KINDS.includes(value as BulkKind) ? value as BulkKind : undefined);
const stringList = (value: unknown) => (Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : undefined);

const rowView = (row: BulkRow) => ({
  id: row.id, number: row.number, prompt: row.prompt, kind: row.kind, route: row.route, aspectRatio: row.aspectRatio,
  seconds: row.kind === 'video' ? row.seconds : undefined, status: row.status, error: row.error, attempts: row.attempts,
  fileName: row.fileName, mediaId: row.mediaId,
});

const overview = () => {
  const { rows, settings } = getBulkQueue();
  return { run: getBulkRunState(), progress: getBulkRunProgress() || undefined, counts: summarizeRows(rows), settings };
};

/** Picks the rows a call names: ids, row numbers, or a status. Nothing named = none. */
const pick = (rows: BulkRow[], args: Record<string, unknown>) => {
  const ids = stringList(args.ids);
  const numbers = Array.isArray(args.numbers) ? args.numbers.filter((n): n is number => typeof n === 'number') : undefined;
  const status = typeof args.status === 'string' ? args.status : undefined;
  return rows.filter((row) => (ids?.includes(row.id)) || (numbers?.includes(row.number)) || (status && (status === 'all' || row.status === status)));
};

const tools: StudioTool[] = [
  {
    name: 'spend_guard_status',
    description: 'Reads the spending limits the user set (paid items per run and per session) and how many paid items have been started this session. Read-only: only the user changes the limits, in the Bulk queue page. Check it before starting a large paid batch.',
    parameters: { type: 'object', properties: {} },
    handler: async () => ({ ...describeSpendStatus() }),
  },
  {
    name: 'bulk_queue_get',
    description: 'Reads the Bulk queue: run state (idle, running, paused, stopping), counts, default settings and the rows (number, prompt, kind, route, aspect, length, status, error, result file name and media id). Pass includeRoutes: true to list the models (routes) a row can use and whether each is set up.',
    parameters: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: ['queued', 'running', 'done', 'error'], description: 'Only rows with this status' },
        limit: { type: 'number', minimum: 1, maximum: 1000, description: 'Default 100' },
        includeRoutes: { type: 'boolean' },
      },
    },
    handler: async (args) => {
      const { rows } = getBulkQueue();
      const filtered = typeof args.status === 'string' ? rows.filter((row) => row.status === args.status) : rows;
      const limit = typeof args.limit === 'number' ? Math.round(args.limit) : 100;
      return {
        ...overview(),
        rows: filtered.slice(0, limit).map(rowView),
        ...(args.includeRoutes ? { routes: allBulkRoutes().map((route) => ({ id: route.id, kind: route.kind, label: route.label, aspectRatios: route.aspectRatios(), durations: route.durations(), notReady: route.unavailableReason() || undefined })) } : {}),
      };
    },
  },
  {
    name: 'bulk_queue_add',
    description: 'Adds prompts to the Bulk queue as new queued rows (numbered after the last row). Give prompts (a list) or text: one prompt per line, CSV with a "prompt" column (optional aspect_ratio, duration, type, model), or a ScriptFlow export (.txt, numbered, .json, .csv). kind, route, aspectRatio and seconds override the page defaults for these rows. Does not run anything.',
    writes: true,
    parameters: {
      type: 'object',
      properties: {
        ...CONFIRM_PROP,
        prompts: { type: 'array', items: { type: 'string' } },
        text: { type: 'string', description: 'Pasted lines, CSV or JSON' },
        format: { type: 'string', enum: ['auto', 'lines', 'csv', 'json'], description: 'Default auto' },
        kind: { type: 'string', enum: KINDS },
        route: { type: 'string', description: 'Route id from bulk_queue_get includeRoutes (for example custom-video, fal:wan-3.0-fal, nano-banana-2)' },
        aspectRatio: { type: 'string', enum: ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9'] },
        seconds: { type: 'number', minimum: 1, maximum: 60 },
      },
    },
    handler: async (args) => {
      const listed: ImportedPrompt[] | undefined = stringList(args.prompts)?.map((prompt) => ({ prompt }));
      const parsed: ImportedPrompt[] = listed ?? parsePromptImport(typeof args.text === 'string' ? args.text : '', (typeof args.format === 'string' ? args.format : 'auto') as ImportFormat);
      const kind = kindOf(args.kind) ?? getBulkQueue().settings.kind;
      const prompts = normalizeImportedRoutes(parsed, kind);
      if (!prompts.length) throw new Error('No prompts found. Pass prompts: [...] or text with one prompt per line.');
      const overrides: Partial<BulkSettings> = { kind };
      if (typeof args.route === 'string') {
        const route = resolveBulkRouteId(args.route, kind);
        if (!route) throw new Error(`"${args.route}" is not a ${kind} route. Call bulk_queue_get with includeRoutes: true.`);
        if (kind === 'video') overrides.videoRoute = route; else overrides.imageRoute = route;
      }
      if (typeof args.aspectRatio === 'string') overrides.aspectRatio = args.aspectRatio;
      if (typeof args.seconds === 'number') overrides.seconds = Math.round(args.seconds);
      // A running queue picks new rows up and generates them (audit F-0140).
      if (getBulkRunState() !== 'idle') await confirmSpending('bulk_queue_add', args, `Adding ${prompts.length} row(s) to a running Bulk queue`);
      const rows = addBulkPrompts(prompts, overrides);
      return { added: rows.length, rows: rows.map(rowView), ...overview() };
    },
  },
  {
    name: 'bulk_queue_update',
    description: 'Changes rows of the Bulk queue, picked by ids, numbers or status ("all" for every row): prompt (one row only), kind, route, aspectRatio, seconds. requeue: true puts failed or finished rows back in the queue. Running rows are not changed.',
    writes: true,
    parameters: {
      type: 'object',
      properties: {
        ...CONFIRM_PROP,
        ids: { type: 'array', items: { type: 'string' } },
        numbers: { type: 'array', items: { type: 'number' } },
        status: { type: 'string', enum: ['queued', 'done', 'error', 'all'] },
        prompt: { type: 'string' },
        kind: { type: 'string', enum: KINDS },
        route: { type: 'string' },
        aspectRatio: { type: 'string', enum: ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9'] },
        seconds: { type: 'number', minimum: 1, maximum: 60 },
        requeue: { type: 'boolean' },
      },
    },
    handler: async (args) => {
      const targets = pick(getBulkQueue().rows, args).filter((row) => row.status !== 'running');
      if (!targets.length) throw new Error('No row matches. Pass ids, numbers or status.');
      if (typeof args.prompt === 'string' && targets.length > 1) throw new Error('A new prompt can be set on one row at a time.');
      if (getBulkRunState() !== 'idle') await confirmSpending('bulk_queue_update', args, `Changing ${targets.length} row(s) of a running Bulk queue`);
      const ids = targets.map((row) => row.id);
      setBulkQueue((previous) => {
        let rows = previous.rows.map((row) => {
          if (!ids.includes(row.id)) return row;
          const kind = kindOf(args.kind) ?? row.kind;
          const route = typeof args.route === 'string' ? resolveBulkRouteId(args.route, kind) : (kind !== row.kind ? (kind === 'video' ? previous.settings.videoRoute : previous.settings.imageRoute) : row.route);
          if (typeof args.route === 'string' && !route) throw new Error(`"${args.route}" is not a ${kind} route.`);
          return {
            ...row, kind, route: route || row.route,
            ...(typeof args.prompt === 'string' && args.prompt.trim() ? { prompt: args.prompt.trim() } : {}),
            ...(typeof args.aspectRatio === 'string' ? { aspectRatio: args.aspectRatio } : {}),
            ...(typeof args.seconds === 'number' ? { seconds: Math.round(args.seconds) } : {}),
          };
        });
        if (args.requeue === true) rows = requeueRows(rows, ids);
        return { ...previous, rows };
      });
      return { updated: ids.length, rows: getBulkQueue().rows.filter((row) => ids.includes(row.id)).map(rowView) };
    },
  },
  {
    name: 'bulk_queue_remove',
    description: 'Removes rows from the Bulk queue by ids, numbers or status ("done" clears finished rows, "all" empties the queue). Running rows stay. Results already in Media are kept.',
    writes: true,
    destructive: true,
    parameters: {
      type: 'object',
      properties: {
        ids: { type: 'array', items: { type: 'string' } },
        numbers: { type: 'array', items: { type: 'number' } },
        status: { type: 'string', enum: ['queued', 'done', 'error', 'all'] },
      },
    },
    handler: async (args) => {
      const ids = pick(getBulkQueue().rows, args).filter((row) => row.status !== 'running').map((row) => row.id);
      setBulkQueue((previous) => ({ ...previous, rows: previous.rows.filter((row) => !ids.includes(row.id)) }));
      return { removed: ids.length, ...overview() };
    },
  },
  {
    name: 'bulk_queue_set',
    description: 'Sets the Bulk queue defaults: kind and route for new rows, aspectRatio, seconds, concurrency (rows at a time, 1–6) and placeOnTimeline (finished results appended to the Timeline in row order).',
    writes: true,
    parameters: {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: KINDS },
        videoRoute: { type: 'string' },
        imageRoute: { type: 'string' },
        aspectRatio: { type: 'string', enum: ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9'] },
        seconds: { type: 'number', minimum: 1, maximum: 60 },
        concurrency: { type: 'number', minimum: 1, maximum: MAX_CONCURRENCY },
        placeOnTimeline: { type: 'boolean' },
      },
    },
    handler: async (args) => {
      const patch: Partial<BulkSettings> = {};
      if (kindOf(args.kind)) patch.kind = kindOf(args.kind);
      for (const [key, kind] of [['videoRoute', 'video'], ['imageRoute', 'image']] as const) {
        if (typeof args[key] !== 'string') continue;
        const route = resolveBulkRouteId(args[key] as string, kind);
        if (!route) throw new Error(`"${args[key]}" is not a ${kind} route.`);
        patch[key] = route;
      }
      if (typeof args.aspectRatio === 'string') patch.aspectRatio = args.aspectRatio;
      if (typeof args.seconds === 'number') patch.seconds = Math.round(args.seconds);
      if (typeof args.concurrency === 'number') patch.concurrency = Math.round(args.concurrency);
      if (typeof args.placeOnTimeline === 'boolean') patch.placeOnTimeline = args.placeOnTimeline;
      setBulkQueue((previous) => ({ ...previous, settings: { ...previous.settings, ...patch } }));
      return overview();
    },
  },
  {
    name: 'bulk_queue_run',
    description: 'Runs the queued rows of the Bulk queue (or only ids) through their routes, concurrency at a time; results are named 001_<prompt start> and added to Media (and to the Timeline when placeOnTimeline is on). Spends provider credits: tell the user how many rows and which models first, then call with confirm: true. Returns at once; poll bulk_queue_get.',
    writes: true,
    cost: 'paid',
    parameters: {
      type: 'object',
      properties: {
        ids: { type: 'array', items: { type: 'string' } },
        ...CONFIRM_PROP,
      },
    },
    handler: async (args, ctx) => {
      if (getBulkRunState() !== 'idle') throw new Error(`The queue is already ${getBulkRunState()}. Use bulk_queue_control.`);
      const ids = stringList(args.ids);
      const todo = getBulkQueue().rows.filter((row) => row.status === 'queued' && (!ids || ids.includes(row.id)));
      if (!todo.length) throw new Error('Nothing is queued. Add prompts with bulk_queue_add, or requeue failed rows with bulk_queue_update.');
      const routes = [...new Set(todo.map((row) => row.route))];
      for (const id of routes) {
        const route = getBulkRoute(id);
        if (!route) throw new Error(`Rows use the unknown route "${id}". Change it with bulk_queue_update.`);
        const reason = route.unavailableReason();
        if (reason) throw new Error(`${route.label}: ${reason}`);
      }
      requireConfirm(args, `Running ${todo.length} bulk row${todo.length === 1 ? '' : 's'} (${routes.map((id) => getBulkRoute(id)!.label).join(', ')})`);
      void runBulkQueue({ addMedia: (item) => ctx.actions.addMediaItem(item), timeline: ctx }, { ids }).catch(() => undefined);
      return { started: true, rows: todo.length, routes, ...overview() };
    },
  },
  {
    name: 'bulk_queue_control',
    description: 'Pauses, resumes or stops a running Bulk queue. Pause and stop let rows already running finish; stop leaves the rest queued for a later run. One row: stop_row cancels a running row now (the provider may still charge a job it already started; the row goes back to queued), hold_row skips a queued row until release_row; pass the row number.',
    writes: true,
    parameters: {
      type: 'object',
      properties: {
        ...CONFIRM_PROP,
        action: { type: 'string', enum: ['pause', 'resume', 'stop', 'stop_row', 'hold_row', 'release_row'] },
        number: { type: 'number', description: 'Row number, for stop_row, hold_row and release_row.' },
      },
      required: ['action'],
    },
    handler: async (args) => {
      const action = str(args, 'action');
      if (action === 'resume' || (action === 'release_row' && getBulkRunState() !== 'idle')) await confirmSpending('bulk_queue_control', args, 'Letting the Bulk queue generate again');
      if (action === 'pause') pauseBulkQueue();
      else if (action === 'resume') resumeBulkQueue();
      else if (action === 'stop') stopBulkQueue();
      else if (action === 'stop_row' || action === 'hold_row' || action === 'release_row') {
        const number = Number((args as { number?: unknown }).number);
        const row = getBulkQueue().rows.find((entry) => entry.number === number);
        if (!row) throw new Error(`There is no row ${Number.isFinite(number) ? number : '(missing)'}. Pass the row number.`);
        const changed = action === 'stop_row' ? stopBulkRow(row.id) : action === 'hold_row' ? holdBulkRow(row.id) : releaseBulkRow(row.id);
        return { changed, ...overview() };
      }
      else throw new Error('action must be pause, resume, stop, stop_row, hold_row or release_row.');
      return overview();
    },
  },
];

export const BULK_QUEUE_TOOLS = tools;

registerStudioToolModule({ id: 'bulk-queue', label: 'Bulk queue', tools });
