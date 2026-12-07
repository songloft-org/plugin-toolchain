import { invokeHost } from './bridge.js'
import type {
  NotificationLyricState,
  SetNotificationLyricOptions,
} from './notification-lyric.js'

async function callPlayer<T>(method: string, params?: Record<string, unknown>): Promise<T> {
  const result = await invokeHost('player', method, params)
  if (!result.ok) throw new Error(result.error || `player.${method} failed`)
  return result.data as T
}

async function openPlayerUi(method: 'openPlayer' | 'openQueue'): Promise<void> {
  const result = await invokeHost('player', method)
  if (!result.ok) throw new Error(result.error || `player.${method} failed`)
}

export const player = {
  /** Open the fullscreen host player for the current song. Check player.openPlayer in host capabilities. */
  openPlayer: () => openPlayerUi('openPlayer'),
  /** Open the host playback queue. Check player.openQueue in host capabilities. */
  openQueue: () => openPlayerUi('openQueue'),
  /** Read the plugin-owned now-playing lyric line (car Bluetooth title). */
  getNotificationLyric: () => callPlayer<NotificationLyricState>('getNotificationLyric'),
  /** Take over the now-playing lyric line until clearNotificationLyric(). */
  setNotificationLyric: (options: SetNotificationLyricOptions) =>
    callPlayer<{ line: string | null; inTitle: boolean }>('setNotificationLyric', {
      line: options.line,
      inTitle: options.inTitle,
    }),
  /** Release the lyric line and restore the host's current line. */
  clearNotificationLyric: () =>
    callPlayer<{ cleared: boolean }>('clearNotificationLyric'),
}
