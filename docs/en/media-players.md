# Provide playback devices

Starting with `@songloft/plugin-sdk` 2.35.0, a server plugin can use `registerMediaPlayerProvider` to expose a speaker, group, or renderer to Lynx. Users can select the device before choosing music from the library. See the [host media player API](https://github.com/songloft-org/songloft/blob/main/docs/en/media-players.md) for the wire protocol.

## Register the provider

Your plugin supplies the `driver` that discovers devices, implements the device protocol and owns playback queues. Use the existing router and keep the rest of your initialization and cleanup logic.

```ts
import {
  createRouter, registerMediaPlayerProvider,
  type MediaPlayerProvider,
} from '@songloft/plugin-sdk';
import { driver } from './driver';

const router = createRouter();
const provider: MediaPlayerProvider = {
  listDevices: () => driver.listDevices(),
  control: (id, command) => driver.control(id, command),
  play: (id, request) => driver.play(id, request),
  getQueue: (id, query) => driver.getQueue(id, query),
};

globalThis.onInit = async () => {
  await registerMediaPlayerProvider(router, provider);
};
globalThis.onHTTPRequest = async req => router.handle(req);
```

The SDK installs internal routes under `/_host/media-players/`. Ordinary HTTP requests cannot call them. Older hosts retain discovery and transport controls. Keep account information, playback credentials and direct media URLs out of public state, device IDs and errors. Registration requires no extra permissions. Declare the appropriate manifest permissions for library, playlist and network access.

## Implement the driver

1. Return `MediaPlayerDevice[]` from `listDevices`. Use a stable plugin-local ID, a readable name and an `available` flag. List the accepted inputs in `supported_sources` using `song`, `radio`, `playlist` and `queue`. Omit this field for control-only devices. Use `capabilities` for actions that can run now. An idle speaker might only accept volume changes while still accepting new playback requests.
2. `play` receives library IDs. Resolve content with `songloft.songs.getById` or paged calls to `songloft.playlists.getSongs`. Keep the order and duplicates of temporary queues. They accept up to 2,000 IDs with a zero-based `start_index`. Preserve the previous session while loading, then recheck device ownership and `expected_session_id` immediately before replacing the queue. An empty string requires an idle target. Retries reuse the same `request_id`. Generate a new `session_id` for each replacement, return `playing` or `buffering` and report that session in subsequent snapshots.
3. Resolve `control` after the device accepts the action. Reject stale sessions. For `play_at`, check `queue_revision` and the zero-based `index`. Volume ranges from 0 to 1. Position, duration and seek offsets use seconds. Omit seek for live streams. The modes are `order`, `loop`, `single`, `random` and `singlePlay`.
4. Set `queue_mode: 'provider'` for provider-managed queues. Publish a `queue` summary with a positive `revision`, `total`, `current_index` and optional library `playlist_id`. Keep the revision when moving to a different track and increment it on insertions, removals and reordering. Advertise `get_queue` only after implementing `getQueue`. Return up to 100 items for the given `offset` and `limit` with absolute indices. The device owns automatic advancement and play recording. Lynx leaves both to the provider.
5. Call `await songloft.mediaPlayers?.notifyChanged?.(id)` after external controls, voice requests, automatic advancement or availability changes. Avoid notifications on progress ticks. When progress is measurable, include a UTC `position_updated_at` and `playback_rate`.

Throw `new MediaPlayerError(404)` for removed targets, 409 for stale state or unsupported actions, 503 for unavailable devices and 504 for timeouts. The SDK hides internal exception details. Test removal, concurrent queue replacement, late responses and wake-up after idle eviction.
