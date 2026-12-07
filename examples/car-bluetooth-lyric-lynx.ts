import { invokeHost, player } from '@songloft/lynx-plugin-sdk'

/** Minimal Lynx plugin: hand a lyric line to the car kit on every tick. */
export async function showCarLyric(line: string): Promise<void> {
  const info = await invokeHost('host', 'getInfo')
  const capabilities = (info.data as { capabilities?: string[] } | undefined)?.capabilities ?? []
  if (!capabilities.includes('player.notificationLyric')) return
  await player.setNotificationLyric({ line, inTitle: true })
}

export async function restoreCarLyric(): Promise<void> {
  await player.clearNotificationLyric()
}
