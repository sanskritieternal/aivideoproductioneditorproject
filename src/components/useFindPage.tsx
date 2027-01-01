import React, { useEffect, useMemo, useState } from 'react';
import CommandPalette from './CommandPalette';
import type { AppSidebarProps } from './AppSidebar';
import { buildPaletteEntries, shouldOpenPalette, type PaletteEntry } from '../config/commandPalette';

/** The find box (Ctrl K) of the other two sidebar layouts, the same one the single sidebar has (plan 106, G8). */
export const useFindPage = ({ nav, activeWorkspace, onSwitch, onOpenProject, onOpenSettings, onOpenPricing, settingsOpen, onCloseSettings }: AppSidebarProps) => {
  const [open, setOpen] = useState(false);
  const entries = useMemo(() => buildPaletteEntries(nav), [nav]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!shouldOpenPalette(event, String(activeWorkspace))) return;
      event.preventDefault();
      setOpen((current) => !current);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeWorkspace]);

  const choose = (entry: PaletteEntry) => {
    setOpen(false);
    if (entry.id === 'action:settings') onOpenSettings?.();
    else if (entry.id === 'action:pricing') onOpenPricing?.();
    else if (entry.id === 'action:project') onOpenProject?.();
    else { if (settingsOpen) onCloseSettings?.(); onSwitch(entry.id as AppSidebarProps['activeWorkspace']); }
  };

  return { show: () => setOpen(true), palette: open ? <CommandPalette entries={entries} onChoose={choose} onClose={() => setOpen(false)} /> : null };
};
