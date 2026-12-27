import test from 'node:test';
import assert from 'node:assert/strict';
import { describeClipFailure, shortClipAddress } from './clipPlayback.ts';

test('each browser reason is put in words and the address is kept short', () => {
  assert.match(describeClipFailure({ code: 3 }, 'file:///F:/film/media/videos/shot_01_video.mp4'), /damaged or cut short.*shot_01_video\.mp4/);
  assert.match(describeClipFailure({ code: 4, message: 'DEMUXER_ERROR' }, 'file:///x.mp4'), /not reachable or the format is not supported \(DEMUXER_ERROR\)/);
  assert.match(describeClipFailure(null, 'file:///x.mp4'), /gave no reason/);
});

test('a blob or data address is named, not printed, and a query string is dropped', () => {
  assert.equal(shortClipAddress('blob:http://localhost/1234-abcd'), 'blob: address (made in this session)');
  assert.equal(shortClipAddress('data:video/mp4;base64,AAAA'), 'data: address');
  assert.equal(shortClipAddress('https://host/x.mp4?token=secret'), 'https://host/x.mp4');
});
