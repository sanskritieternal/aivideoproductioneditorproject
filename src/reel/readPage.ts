/** The desktop app reads the page in its main process (a plain browser request is blocked, and the request bridge only serves provider hosts). */
export const fetchPage = async (url: string): Promise<string> => {
  const bridge = window.electron?.reel?.readPage;
  if (bridge) {
    const result = await bridge({ url });
    if (!result.ok || typeof result.text !== 'string') throw new Error(result.error || 'The page could not be read.');
    return result.text;
  }
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.text();
};
