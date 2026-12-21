import { invokeHost } from './bridge.js'

export const host = {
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
