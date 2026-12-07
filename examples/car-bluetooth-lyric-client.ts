import { host, player } from '@songloft/client-sdk'

/** Minimal WebView plugin: hand a lyric line to the car kit on every tick. */
export async function showCarLyric(line: string): Promise<void> {
  const info = await host.getInfo()
  if (!info.capabilities.includes('player.notificationLyric')) return
  await player.setNotificationLyric({ line, inTitle: true })
}

export async function restoreCarLyric(): Promise<void> {
  await player.clearNotificationLyric()
}
