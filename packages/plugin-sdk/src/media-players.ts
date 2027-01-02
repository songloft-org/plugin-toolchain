import type { HTTPRequest, HTTPResponse } from './global';
import type { Router } from './index';

export type MediaPlayerMode = 'order' | 'loop' | 'single' | 'random' | 'singlePlay';
export type MediaPlayerSource =
  | { type: 'song' | 'radio'; song_id: number }
  | { type: 'playlist'; playlist_id: number; song_id?: number }
  | { type: 'queue'; song_ids: number[]; start_index: number };

export interface MediaPlayerPlayRequest {
  request_id: string;
  /** Empty means "only if idle". Recheck just before replacing the queue. */
  expected_session_id?: string;
  source: MediaPlayerSource;
  /** Seconds from the beginning of the first track. */
  position?: number;
  play_mode?: MediaPlayerMode;
}

export interface MediaPlayerPlayResult {
  session_id: string;
  playback_state: 'playing' | 'buffering';
}

export type MediaPlayerAction = { session_id?: string } & (
  | { action: 'play' | 'pause' | 'stop' | 'previous' | 'next' }
  | { action: 'set_volume'; volume: number }
  | { action: 'seek'; position: number }
  | { action: 'set_play_mode'; play_mode: MediaPlayerMode }
  | { action: 'play_at'; session_id: string; queue_revision: number; index: number }
);

export interface MediaPlayerMedia {
  song_id?: number;
  title: string;
  artist: string;
  album: string;
  cover_url: string | null;
  is_live?: boolean;
}

export interface MediaPlayerQueueSummary {
  revision: number;
  current_index: number;
  total: number;
  playlist_id?: number;
}

export interface MediaPlayerQueueQuery {
  offset: number;
  limit: number;
  session_id?: string;
  queue_revision?: number;
}

export interface MediaPlayerQueue extends MediaPlayerQueueSummary {
  session_id: string;
  items: (MediaPlayerMedia & { index: number; duration?: number })[];
}

export interface MediaPlayerDevice {
  /** Stable within this plugin. Do not include credentials. */
  id: string;
  name: string;
  type: 'speaker' | 'group' | 'renderer';
  available: boolean;
  /** Actions currently executable, independently of the accepted input sources. */
  capabilities: (MediaPlayerAction['action'] | 'get_queue')[];
  supported_sources?: MediaPlayerSource['type'][];
  queue_mode?: 'provider';
  session_id?: string;
  queue?: MediaPlayerQueueSummary;
  play_mode?: MediaPlayerMode;
  playback_state: 'idle' | 'playing' | 'paused' | 'buffering';
  media: MediaPlayerMedia | null;
  /** Position and duration are seconds. Volume is in [0, 1]. */
  position: number | null;
  duration: number | null;
  position_updated_at: string | null;
  playback_rate: number | null;
  volume: number | null;
}

export interface MediaPlayerProvider {
  listDevices(): Promise<MediaPlayerDevice[]>;
  control(id: string, command: MediaPlayerAction): Promise<void>;
  play?(id: string, request: MediaPlayerPlayRequest): Promise<MediaPlayerPlayResult>;
  getQueue?(id: string, query: MediaPlayerQueueQuery): Promise<MediaPlayerQueue>;
}

/** Use 404 for a removed target, 409 for stale state and 503 for an unavailable device. */
export class MediaPlayerError extends Error {
  constructor(readonly status: 400 | 404 | 409 | 503 | 504) {
    super('Media player request failed (' + status + ')');
  }
}

function response(value: unknown, statusCode = 200): HTTPResponse {
  return { statusCode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) };
}

// The host validates source IDs, actions and pagination before dispatch. Accept both
// binary QuickJS request bodies and the string form used by older runtimes.
function readBody(req: HTTPRequest): { id: string } & Record<string, unknown> {
  try {
    const raw = req.body;
    if (raw) {
      const text = typeof raw === 'string' ? raw : decodeURIComponent(
        Array.from(raw, byte => '%' + byte.toString(16).padStart(2, '0')).join(''),
      );
      const value = JSON.parse(text);
      if (typeof value?.id === 'string' && value.id) return value;
    }
  } catch { /* reject malformed input without exposing payloads */ }
  throw new MediaPlayerError(400);
}

function id(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

function position(value: unknown): value is number {
  return typeof value === 'number' && value >= 0 && value <= 2147483647;
}

function mode(value: unknown): value is MediaPlayerMode {
  return typeof value === 'string' && ['order', 'loop', 'single', 'random', 'singlePlay'].includes(value);
}

function validSource(value: unknown): value is MediaPlayerSource {
  if (!value || typeof value !== 'object') return false;
  const source = value as Record<string, unknown>;
  switch (source.type) {
    case 'song':
    case 'radio': return id(source.song_id);
    case 'playlist': return id(source.playlist_id) && (source.song_id === undefined || id(source.song_id));
    case 'queue': return Array.isArray(source.song_ids) && source.song_ids.length <= 2000 &&
      source.song_ids.every(id) && typeof source.start_index === 'number' &&
      Number.isInteger(source.start_index) && source.start_index >= 0 && source.start_index < source.song_ids.length;
    default: return false;
  }
}

function validPlay(input: Record<string, unknown>): input is Record<string, unknown> & MediaPlayerPlayRequest {
  return typeof input.request_id === 'string' && !!input.request_id.trim() && validSource(input.source) &&
    (input.position === undefined || position(input.position)) &&
    (input.play_mode === undefined || mode(input.play_mode)) &&
    (input.expected_session_id === undefined || typeof input.expected_session_id === 'string');
}

function validAction(input: Record<string, unknown>): input is Record<string, unknown> & MediaPlayerAction {
  if (input.session_id !== undefined && typeof input.session_id !== 'string') return false;
  switch (input.action) {
    case 'play': case 'pause': case 'stop': case 'previous': case 'next': return true;
    case 'set_volume': return position(input.volume) && input.volume <= 1;
    case 'seek': return position(input.position);
    case 'set_play_mode': return mode(input.play_mode);
    case 'play_at': return !!input.session_id && id(input.queue_revision) && (input.index === 0 || id(input.index));
    default: return false;
  }
}

function validQuery(input: Record<string, unknown>): input is Record<string, unknown> & MediaPlayerQueueQuery {
  return (input.offset === 0 || id(input.offset)) && id(input.limit) && input.limit <= 100 &&
    (input.session_id === undefined || typeof input.session_id === 'string') &&
    (input.queue_revision === undefined || id(input.queue_revision));
}

function internal(handler: (req: HTTPRequest) => Promise<HTTPResponse>) {
  return async (req: HTTPRequest): Promise<HTTPResponse> => {
    if (req.requestId || req.remoteAddr || req.createStream) return { statusCode: 404, body: '' };
    try {
      return await handler(req);
    } catch (error) {
      return response({ error: 'media player request failed' }, error instanceof MediaPlayerError ? error.status : 503);
    }
  };
}

/** Install once per router in onInit. The list and action routes also work on v1 hosts. */
export async function registerMediaPlayerProvider(router: Router, provider: MediaPlayerProvider): Promise<void> {
  const prefix = '/_host/media-players/';
  router.get(prefix + 'list', internal(async () => response({ devices: await provider.listDevices() })));
  router.post(prefix + 'action', internal(async req => {
    const { id, ...action } = readBody(req);
    if (!validAction(action)) throw new MediaPlayerError(400);
    await provider.control(id, action);
    return { statusCode: 204, body: '' };
  }));
  router.post(prefix + 'play', internal(async req => {
    if (!provider.play) throw new MediaPlayerError(409);
    const { id, ...input } = readBody(req);
    if (!validPlay(input)) throw new MediaPlayerError(400);
    return response(await provider.play(id, input));
  }));
  router.post(prefix + 'queue', internal(async req => {
    if (!provider.getQueue) throw new MediaPlayerError(409);
    const { id, ...input } = readBody(req);
    if (!validQuery(input)) throw new MediaPlayerError(400);
    return response(await provider.getQueue(id, input));
  }));
  if (typeof songloft !== 'undefined') await songloft.mediaPlayers?.registerProvider({ protocol_version: 2 });
}
