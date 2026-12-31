// Each batch page's latest settings and per-item function, so a background run window can run one item with the same code (plan 109).
import type { UseBatchRunOptions } from '../hooks/useBatchRun';

export const batchPages = new Map<string, () => UseBatchRunOptions>();
