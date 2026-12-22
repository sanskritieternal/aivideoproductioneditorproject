// Which channel is chosen on the Topics page. Kept in local storage when the browser allows, so the next film starts from the same channel.
const KEY = 'script_generator_current_channel_v1';

export const getCurrentChannelId = (): string => {
  try { return localStorage.getItem(KEY) ?? ''; } catch { return ''; }
};

export const setCurrentChannelId = (id: string): void => {
  try { if (id) localStorage.setItem(KEY, id); else localStorage.removeItem(KEY); } catch { /* local storage may be blocked */ }
};
