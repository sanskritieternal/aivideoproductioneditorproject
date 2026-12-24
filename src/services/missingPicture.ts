// A picture whose file is gone used to draw as a plain empty box with no reason (APP-1092).
// One listener for the whole app marks it; index.css draws "File missing" on the mark.

const MESSAGE = 'The picture file is missing or cannot be read';
const VIDEO_MESSAGE = 'The video file is missing or cannot be read';

/** Only files from a project on this computer: a web or data picture that fails says nothing about a file. */
export const isLocalPicture = (src: string) => /^file:/i.test(src);

export const markMissingPicture = (event: Event) => {
  const img = event.target as HTMLImageElement | null;
  // A <video> draws nothing for a missing file either.
  if (!img || (img.tagName !== 'IMG' && img.tagName !== 'VIDEO') || !isLocalPicture(img.src)) return;
  const message = img.tagName === 'VIDEO' ? VIDEO_MESSAGE : MESSAGE;
  // The Library cards have their own message (lib-card__media).
  if (img.classList.contains('lib-card__media')) return;
  if (!img.dataset.missing) img.dataset.missingTitle = img.title;
  img.dataset.missing = '1';
  img.title = message;
  img.setAttribute('aria-label', message);
};

/** React keeps the same <img> when a new picture is chosen, so a good load takes the mark off again. */
export const clearMissingPicture = (event: Event) => {
  const img = event.target as HTMLImageElement | null;
  if (!img || (img.tagName !== 'IMG' && img.tagName !== 'VIDEO') || !img.dataset?.missing || img.classList.contains('lib-card__media')) return;
  img.title = img.dataset.missingTitle || '';
  img.removeAttribute('aria-label');
  delete img.dataset.missing;
  delete img.dataset.missingTitle;
};

/** Picture load and error events do not bubble, so they are caught on the way down. */
export const installMissingPictureMarks = (doc: Pick<Document, 'addEventListener'>) => {
  doc.addEventListener('error', markMissingPicture, true);
  doc.addEventListener('load', clearMissingPicture, true);
  doc.addEventListener('loadedmetadata', clearMissingPicture, true);
};
