import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clearMissingPicture, markMissingPicture } from './missingPicture.ts';

const picture = (src: string, over: Record<string, unknown> = {}) => {
  const attrs: Record<string, string> = {};
  const classes: string[] = (over.classes as string[]) || [];
  return {
    tagName: 'IMG', src, title: '', dataset: {} as Record<string, string>, attrs,
    classList: { contains: (name: string) => classes.includes(name) },
    setAttribute: (name: string, value: string) => { attrs[name] = value; },
    removeAttribute: (name: string) => { delete attrs[name]; },
    ...over,
  };
};
const fire = (handler: (event: Event) => void, target: unknown) => handler({ target } as unknown as Event);

test('a project picture whose file is gone is marked and says why', () => {
  const img = picture('file:///F:/film/media/a.png');
  fire(markMissingPicture, img);
  assert.equal(img.dataset.missing, '1');
  assert.equal(img.title, 'The picture file is missing or cannot be read');
  assert.equal(img.attrs['aria-label'], img.title);
});

test('a new picture in the same box takes the mark off', () => {
  const img = picture('file:///F:/film/media/a.png');
  fire(markMissingPicture, img);
  fire(markMissingPicture, img);
  fire(clearMissingPicture, img);
  assert.equal(img.dataset.missing, undefined);
  assert.equal(img.attrs['aria-label'], undefined);
  assert.equal(img.title, '');
});

test('web pictures and Library cards are left alone', () => {
  for (const target of [picture('https://example.com/a.png'), picture('data:image/png;base64,x'), picture('file:///a.png', { classes: ['lib-card__media'] })]) {
    fire(markMissingPicture, target);
    assert.equal(target.dataset.missing, undefined);
  }
});

test('a video whose file is gone is marked too (APP-1095)', () => {
  const attrs: Record<string, string> = {};
  const video = { tagName: 'VIDEO', src: 'file:///C:/gone.mp4', title: '', dataset: {} as Record<string, string>, classList: { contains: () => false }, setAttribute: (k: string, v: string) => { attrs[k] = v; }, removeAttribute: (k: string) => { delete attrs[k]; } };
  markMissingPicture({ target: video } as unknown as Event);
  assert.equal(video.dataset.missing, '1');
  assert.match(video.title, /video file is missing/);
  clearMissingPicture({ target: video } as unknown as Event);
  assert.equal(video.dataset.missing, undefined);
});
