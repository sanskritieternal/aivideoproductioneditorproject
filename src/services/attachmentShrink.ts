/** A picture kept in the chat: at most 1536 pixels and, when the file is large, as JPEG. A small one stays as it is. */
export const ATTACHMENT_LIMIT = 1_000_000;

export const smallAttachment = async (dataUrl: string | undefined): Promise<string | undefined> => {
  if (!dataUrl || dataUrl.length <= ATTACHMENT_LIMIT) return dataUrl;
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => { image.onload = () => resolve(); image.onerror = () => reject(new Error('unreadable')); image.src = dataUrl; });
    const scale = Math.min(1, 1536 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) return dataUrl;
    context.fillStyle = 'white';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.9);
  } catch {
    return dataUrl;
  }
};
