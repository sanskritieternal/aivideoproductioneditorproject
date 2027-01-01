/**
 * Pure Smart Fill gap-analysis & prompt-building helpers extracted from App.tsx (PKG-06).
 * No React / DOM dependencies.
 */

export type SmartFillStyle = 'bridge' | 'cutaway' | 'montage' | 'atmosphere';

export type SmartFillGap = {
  id: string;
  trackId: string;
  trackLabel: string;
  start: number;
  end: number;
  duration: number;
  prevLabel: string;
  nextLabel: string;
};

export const SMART_FILL_MIN_GAP_SECONDS = 0.5;

export const SMART_FILL_STYLE_OPTIONS: Array<{ value: SmartFillStyle; label: string; guidance: string }> = [
  {
    value: 'bridge',
    label: 'Bridge Scene',
    guidance: 'Show a connective shot that naturally carries the viewer from the previous setup into the next one.',
  },
  {
    value: 'cutaway',
    label: 'Cutaway Insert',
    guidance: 'Use a motivated insert, reaction, or detail shot that supports the surrounding action without breaking continuity.',
  },
  {
    value: 'montage',
    label: 'Montage Insert',
    guidance: 'Create a punchy editorial insert with clear motion and visual rhythm that still matches the sequence tone.',
  },
  {
    value: 'atmosphere',
    label: 'Atmosphere / B-roll',
    guidance: 'Focus on environmental mood, texture, and scene-setting details while preserving the story world.',
  },
];

export const formatSmartFillTimecode = (seconds: number): string => {
  const totalTenths = Math.max(0, Math.round(seconds * 10));
  const mins = Math.floor(totalTenths / 600);
  const secs = Math.floor((totalTenths % 600) / 10);
  const tenths = totalTenths % 10;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
};

export const summarizeSmartFillText = (value: string | null | undefined, fallback: string, maxLength = 96): string => {
  const compact = (value || '').replace(/\s+/g, ' ').trim();
  if (!compact) return fallback;
  if (compact.length <= maxLength) return compact;
  return `${compact.slice(0, maxLength - 3).trimEnd()}...`;
};

export const buildSmartFillGapLabel = (gap: SmartFillGap): string =>
  `${gap.trackLabel} | ${formatSmartFillTimecode(gap.start)}-${formatSmartFillTimecode(gap.end)} | ${gap.duration.toFixed(1)}s | ${gap.prevLabel} -> ${gap.nextLabel}`;

export const buildSmartFillPrompt = (opts: {
  gap: SmartFillGap;
  fillStyle: SmartFillStyle;
  projectTitle?: string;
  projectLogline?: string;
  styleNotes?: string;
}): string => {
  const style = SMART_FILL_STYLE_OPTIONS.find((option) => option.value === opts.fillStyle) || SMART_FILL_STYLE_OPTIONS[0];
  const promptParts = [
    `Create a cinematic ${style.label.toLowerCase()} that fills an editorial gap in a timeline.`,
    `Target duration: about ${opts.gap.duration.toFixed(1)} seconds.`,
    `Previous shot context: ${opts.gap.prevLabel}.`,
    `Next shot context: ${opts.gap.nextLabel}.`,
    opts.projectTitle ? `Project title: ${summarizeSmartFillText(opts.projectTitle, '', 80)}.` : '',
    opts.projectLogline ? `Story context: ${summarizeSmartFillText(opts.projectLogline, '', 180)}.` : '',
    opts.styleNotes ? `Visual direction: ${summarizeSmartFillText(opts.styleNotes, '', 220)}.` : '',
    style.guidance,
    'Maintain continuity in subject, lighting, geography, and screen direction.',
    'Make it editorially useful and production-ready. No captions, subtitles, logos, or on-screen text.',
  ];
  return promptParts.filter(Boolean).join(' ');
};
