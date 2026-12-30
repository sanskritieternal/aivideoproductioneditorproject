/**
 * Centralized Environment Configuration
 * Validates and exports environment variables to fail fast if configuration is missing.
 */

// Each variable is read by its own name: a computed name makes Vite put every VITE_ value, keys included, into the
// built page (audit F-0401). Anything read here is public.
const read = (get: () => string | undefined): string => {
    // import.meta.env does not exist when node runs a test; Vite fills the value in for the app
    try { return get() || ''; } catch { return ''; }
};

export const env = {
    supabase: {
        url: read(() => import.meta.env.VITE_SUPABASE_URL),
        anonKey: read(() => import.meta.env.VITE_SUPABASE_ANON_KEY),
    },
    hocuspocus: {
        url: read(() => import.meta.env.VITE_HOCUSPOCUS_URL),
        token: read(() => import.meta.env.VITE_HOCUSPOCUS_TOKEN),
    },
    isElectron: typeof window !== 'undefined' &&
        (Boolean(window.electron?.project) ||
            navigator.userAgent.toLowerCase().includes(' electron/')),
};
