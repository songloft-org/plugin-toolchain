import assert from 'node:assert/strict';
import test from 'node:test';
import { createRouter, MediaPlayerError, registerMediaPlayerProvider } from '../dist/index.js';

const request = (router, path, body, overrides) => router.handle({
  method: path === 'list' ? 'GET' : 'POST',
  path: '/_host/media-players/' + path, body, ...overrides,
});

test('v2 provider preserves UTF-8 IDs, queue order, zeroes and v1 controls', async t => {
  const router = createRouter();
  const calls = [];
  globalThis.songloft = { mediaPlayers: { registerProvider: async opts => calls.push(opts) } };
  t.after(() => { delete globalThis.songloft; });
  const id = '客厅';
  const result = { session_id: 's', playback_state: 'playing' };
  await registerMediaPlayerProvider(router, {
    async listDevices() { return [{ id }]; },
    async play(...args) { calls.push(args); return result; },
    async control(...args) { calls.push(args); },
    async getQueue(...args) { calls.push(args); return { items: [] }; },
  });
  const input = { request_id: 'r', source: { type: 'queue', song_ids: [3, 4, 3], start_index: 0 } };
  const action = { action: 'set_volume', volume: 0 };
  const query = { offset: 0, limit: 2, session_id: 's', queue_revision: 1 };
  const bytes = new TextEncoder().encode(JSON.stringify({ id, ...input }));
  assert.deepEqual(JSON.parse((await request(router, 'list')).body), { devices: [{ id }] });
  assert.deepEqual(JSON.parse((await request(router, 'play', bytes)).body), result);
  assert.equal((await request(router, 'action', JSON.stringify({ id, ...action }))).statusCode, 204);
  assert.deepEqual(JSON.parse((await request(router, 'queue', JSON.stringify({ id, ...query }))).body), { items: [] });
  assert.deepEqual(calls, [{ protocol_version: 2 }, [id, input], [id, action], [id, query]]);
});

test('legacy provider rejects external calls and unsupported methods, sanitizes exceptions', async () => {
  const router = createRouter();
  await registerMediaPlayerProvider(router, {
    async listDevices() { throw new Error('private data'); },
    async control() { throw new MediaPlayerError(409); },
  });
  const failure = await request(router, 'list');
  assert.equal(failure.statusCode, 503);
  assert.doesNotMatch(failure.body, /private data/);
  assert.equal((await request(router, 'list', null, { requestId: 'external' })).statusCode, 404);
  assert.equal((await request(router, 'action', '{')).statusCode, 400);
  assert.equal((await request(router, 'action', '{"id":"a","action":"play"}')).statusCode, 409);
  assert.equal((await request(router, 'play', '{}')).statusCode, 409);
  assert.equal((await request(router, 'queue', '{}')).statusCode, 409);
});

test('malformed actions, sources and page ranges cannot reach the provider', async () => {
  const router = createRouter();
  let calls = 0;
  async function unexpected() { calls++; }
  await registerMediaPlayerProvider(router, {
    listDevices: unexpected, control: unexpected, play: unexpected, getQueue: unexpected,
  });
  for (const [route, inputs] of [
    ['action', [
      { action: 'pause', session_id: 123 }, { action: 'set_volume', volume: 2 },
      { action: 'set_volume', volume: null }, { action: 'seek', position: -1 },
      { action: 'play_at', index: 0, queue_revision: 1 }, { action: 'set_play_mode', play_mode: 'other' },
      { action: 'unknown' },
    ]],
    ['queue', [{ offset: -1, limit: 10 }, { offset: 0, limit: 101 }, { offset: 0, limit: 1, queue_revision: -1 }]],
    ['play', [
      { type: 'song', song_id: -1 }, { type: 'playlist', playlist_id: 0 },
      { type: 'queue', song_ids: [1, 2], start_index: 2 },
      { type: 'queue', song_ids: Array(2001).fill(1), start_index: 0 },
      { type: 'radio', song_id: 'bad' }, { type: 'url', url: 'https://example.test' },
    ].map(source => ({ source, request_id: 'example' }))],
  ]) {
    for (const input of inputs) {
      assert.equal((await request(router, route, JSON.stringify({ id: 'a', ...input }))).statusCode, 400);
    }
  }
  for (const marker of [{ remoteAddr: '127.0.0.1' }, { createStream: () => {} }]) {
    assert.equal((await request(router, 'list', undefined, marker)).statusCode, 404);
  }
  assert.equal(calls, 0);
});
