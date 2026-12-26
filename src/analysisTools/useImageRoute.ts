import { useEffect, useState } from 'react';
import { readImageRoute, type ImageRoute } from './routes';

/**
 * The picture route right now, kept current. Settings (AI providers, Models) are changed in a dialog of the same window, which fires
 * neither a focus nor a storage event here, so the page reads the settings again every two seconds as well as on focus. The state only changes
 * when the route does, so the tables do not draw again for nothing.
 */
export const useImageRoute = (): ImageRoute => {
  const [route, setRoute] = useState<ImageRoute>(() => readImageRoute());
  useEffect(() => {
    const refresh = () => setRoute((previous) => {
      const next = readImageRoute();
      return JSON.stringify(next) === JSON.stringify(previous) ? previous : next;
    });
    refresh();
    const timer = window.setInterval(refresh, 2000);
    window.addEventListener('focus', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);
  return route;
};
