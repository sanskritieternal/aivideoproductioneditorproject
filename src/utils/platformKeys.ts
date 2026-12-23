/** Key names as this computer writes them (plan 106, G10). Text is written with the Mac signs and turned here. */
export const isMacPlatform = (platform: string = typeof navigator === 'undefined' ? '' : navigator.platform || navigator.userAgent): boolean => /Mac|iPhone|iPad/.test(platform);

export const platformKeys = (text: string, mac: boolean = isMacPlatform()): string =>
  mac ? text : text.replace(/⌘\+(?=\w)/g, 'Ctrl+').replace(/⌘\/Ctrl/g, 'Ctrl').replace(/⌘\/⇧/g, 'Ctrl/Shift').replace(/([⇧⌥⌘]+)\s?(?=[^\s,.)·])/g, (run) => [run.includes('⌘') ? 'Ctrl+' : '', run.includes('⌥') ? 'Alt+' : '', run.includes('⇧') ? 'Shift+' : ''].join('')).replace(/⌘/g, 'Ctrl').replace(/⇧/g, 'Shift').replace(/⌥/g, 'Alt');

/** "mod+shift+p" as "Ctrl + Shift + P" (Y6). */
export const shortcutText = (combo: string, mac: boolean = isMacPlatform()): string =>
  combo.split('+').map((part) => part.trim().toLowerCase()).filter(Boolean).map((part) => {
    if (part === 'mod') return mac ? '⌘' : 'Ctrl';
    if (part === 'cmd' || part === 'meta' || part === 'command') return mac ? '⌘' : 'Win';
    if (part === 'ctrl' || part === 'control') return 'Ctrl';
    if (part === 'alt' || part === 'option') return mac ? '⌥' : 'Alt';
    if (part === 'shift') return 'Shift';
    return part.length === 1 ? part.toUpperCase() : part[0].toUpperCase() + part.slice(1);
  }).join(' + ');

/** The keys being pressed, in the stored form; empty while only modifiers are down. */
export const recordShortcut = (event: { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean }): string => {
  if (['Control', 'Shift', 'Alt', 'Meta'].includes(event.key)) return '';
  const key = event.key === ' ' ? 'space' : event.key.toLowerCase();
  return [event.ctrlKey || event.metaKey ? 'mod' : '', event.altKey ? 'alt' : '', event.shiftKey ? 'shift' : '', key].filter(Boolean).join('+');
};
