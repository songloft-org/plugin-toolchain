import { invokeHost } from './bridge.js'
import { onPush } from './events.js'

/** Playback snapshot. Position and duration are in seconds. */
export interface NowPlaying {
  title: string
  artist?: string
  album?: string
  coverUrl?: string
  duration?: number
  position?: number
  playing: boolean
}

export type MediaAction =
  | { action: 'play' | 'pause' | 'next' | 'previous' }
  | { action: 'seek'; position: number }

export const host = {
  async getInfo(): Promise<{ version: string; platform: string; capabilities: string[] }> {
    const reply = await invokeHost('host', 'getInfo')
    if (!reply.ok) throw new Error(reply.error || 'host information unavailable')
    return reply.data as { version: string; platform: string; capabilities: string[] }
  },

  async setNowPlaying(info: NowPlaying): Promise<void> {
    const reply = await invokeHost('plugin', 'setNowPlaying', { ...info })
    if (!reply.ok) throw new Error(reply.error || 'now playing unavailable')
  },

  async clearNowPlaying(): Promise<void> {
    const reply = await invokeHost('plugin', 'clearNowPlaying')
    if (!reply.ok) throw new Error(reply.error || 'now playing unavailable')
  },

  onMediaAction(handler: (event: MediaAction) => void): () => void {
    return onPush((event, data) => {
      if (event !== 'mediaAction' || typeof data !== 'string') return
      let value: MediaAction
      try { value = JSON.parse(data) } catch { return }
      handler(value)
    })
  },

  /** Request plain text from a tap. The mobile host asks for confirmation. */
  async readClipboard(): Promise<string | null> {
    const reply = await invokeHost('plugin', 'readClipboard', undefined, 60_000)
    return reply.ok && typeof reply.data === 'string' && reply.data.length ? reply.data : null
  },

  /** Download up to 8 MiB and open the system save dialog. */
  async saveFile(url: string, filename: string): Promise<boolean> {
    const reply = await invokeHost('plugin', 'saveFile', { url, filename }, 360_000)
    if (!reply.ok) throw new Error(reply.error || 'saving plugin files is unavailable')
    if (typeof reply.data !== 'boolean') throw new Error('invalid save response')
    return reply.data
  },
}
