/** "23 Dec 2026": the same date form on every computer (plan 106, W9). */
export const formatDay = (at: string | number | Date): string => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export const formatDayTime = (at: string | number | Date): string => `${formatDay(at)}, ${new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
