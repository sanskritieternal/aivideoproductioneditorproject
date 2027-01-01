/**
 * Unified Pre-Delivery QC Gate (PKG-21).
 *
 * Pure aggregator combining findings from export-guard, vision clip review,
 * voice QC, continuity checks, and director review into one delivery verdict.
 */

export type QcDomain = 'export' | 'video' | 'audio' | 'continuity' | 'review' | 'rights';
export type QcSeverity = 'blocker' | 'warning' | 'info';

export type QcFinding = {
  id: string;
  domain: QcDomain;
  severity: QcSeverity;
  message: string;
  targetId?: string;
  suggestedAction?: string;
};

export type QcReport = {
  ready: boolean;
  blockers: QcFinding[];
  warnings: QcFinding[];
  infos: QcFinding[];
  countsByDomain: Record<QcDomain, number>;
  summary: string;
};

const ALL_DOMAINS: readonly QcDomain[] = ['export', 'video', 'audio', 'continuity', 'review', 'rights'];

export function evaluateQcGate(findings: readonly QcFinding[]): QcReport {
  const blockers: QcFinding[] = [];
  const warnings: QcFinding[] = [];
  const infos: QcFinding[] = [];
  const countsByDomain: Record<QcDomain, number> = {
    export: 0,
    video: 0,
    audio: 0,
    continuity: 0,
    review: 0,
    rights: 0,
  };

  const seen = new Set<string>();
  for (const item of findings) {
    if (!item || seen.has(item.id)) continue;
    seen.add(item.id);
    if (ALL_DOMAINS.includes(item.domain)) countsByDomain[item.domain] += 1;
    if (item.severity === 'blocker') blockers.push(item);
    else if (item.severity === 'warning') warnings.push(item);
    else infos.push(item);
  }

  const ready = blockers.length === 0;
  const summary = ready
    ? warnings.length === 0
      ? 'Ready to deliver — no blockers or warnings.'
      : `Ready to deliver with ${warnings.length} warning${warnings.length === 1 ? '' : 's'}.`
    : `Blocked by ${blockers.length} critical issue${blockers.length === 1 ? '' : 's'} (${warnings.length} warning${warnings.length === 1 ? '' : 's'}).`;

  return { ready, blockers, warnings, infos, countsByDomain, summary };
}
