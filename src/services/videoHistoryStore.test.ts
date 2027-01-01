import assert from 'node:assert/strict';
import test from 'node:test';
import {
  VIDEO_HISTORY_LIMIT,
  appendVideoHistory,
  clearVideoHistory,
  loadVideoHistory,
  videoHistoryStorageKey,
  type VideoHistoryEntry,
} from './videoHistoryStore.ts';

const makeStore = () => {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
    removeItem: (k: string) => { map.delete(k); },
  };
};

const entry = (n: number, url = `https://example.com/clip-${n}.mp4`): VideoHistoryEntry => ({
  id: `vid-${n}`,
  name: `Clip ${n}`,
  url,
  prompt: `Prompt ${n}`,
  modelId: 'veo-3',
  modelLabel: 'Veo 3',
  aspectRatio: '16:9',
  durationSeconds: 5,
  createdAt: `2027-01-01T00:00:${String(n).padStart(2, '0')}Z`,
});

test('videoHistoryStorageKey scopes by project path, then name, then default', () => {
  assert.equal(videoHistoryStorageKey('F:/proj/a', 'A'), 'video_generation_history_v1:F:/proj/a');
  assert.equal(videoHistoryStorageKey('', 'My Film'), 'video_generation_history_v1:name:My Film');
  assert.equal(videoHistoryStorageKey(null, null), 'video_generation_history_v1');
});

test('appendVideoHistory skips inline data:video URLs, deduplicates, and caps at limit', () => {
  const store = makeStore();
  const key = videoHistoryStorageKey('F:/proj/a');
  let list = appendVideoHistory([], entry(1, 'data:video/mp4;base64,AAAA'), store, key);
  assert.equal(list.length, 0);

  for (let i = 1; i <= VIDEO_HISTORY_LIMIT + 3; i += 1) {
    list = appendVideoHistory(list, entry(i), store, key);
  }
  assert.equal(list.length, VIDEO_HISTORY_LIMIT);
  assert.equal(list[0].id, `vid-${VIDEO_HISTORY_LIMIT + 3}`);
  assert.equal(loadVideoHistory(store, key).length, VIDEO_HISTORY_LIMIT);

  list = appendVideoHistory(list, { ...entry(99, list[2].url), prompt: 'Updated prompt' }, store, key);
  assert.equal(list[0].id, 'vid-99');
  assert.equal(list.length, VIDEO_HISTORY_LIMIT);

  assert.deepEqual(clearVideoHistory(store, key), []);
  assert.deepEqual(loadVideoHistory(store, key), []);
});
