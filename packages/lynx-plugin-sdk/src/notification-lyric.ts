/** State of the plugin-owned now-playing lyric line used by Bluetooth car kits. */
export interface NotificationLyricState {
  /** Whether this host can write the system now-playing title/artist. */
  available: boolean
  /** Whether the calling plugin currently owns the line. */
  active: boolean
  /** Current plugin lyric line; null when unowned. */
  line: string | null
  /** Whether the line occupies the title row (false: subtitle/artist row). */
  inTitle: boolean | null
}

export interface SetNotificationLyricOptions {
  /** Lyric line; blank string is treated as null. */
  line: string | null
  /** Put the line in the title row. Defaults to true. */
  inTitle?: boolean
}
