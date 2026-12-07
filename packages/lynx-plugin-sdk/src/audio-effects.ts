/** Temporary host audio effects for a plugin's playback session. */
export interface PlaybackAudioEffects {
  /** Equalizer preset, or a fixed 10-band curve in dB (-12..12). */
  equalizer?: { preset: string } | { bands: number[] }
  reverb?: { preset: 'room' | 'hall' | string }
  stereoWidth?: { preset: 'subtle' | 'wide' | string }
  /** Equal-power stereo pan. Hosts without this bit reject the request. */
  rotation?: { rateHz: number; depth: number }
  dynamics?: { preset: 'light' | 'medium' | 'heavy' | string }
  texture?: { preset: 'vinyl' | 'tube' | 'tape' | string }
  surround?: { preset: 'virtual51' | 'cinema' | string }
}

export interface PlaybackAudioEffectsState {
  playbackId: string | null
  supported: {
    equalizer?: {
      presets: string[]
      bands?: { count: 10; min: -12; max: 12 }
    }
    reverb?: { presets: string[] }
    stereoWidth?: { presets: string[] }
    rotation?: { rate: [number, number]; depth: [number, number] }
    dynamics?: { presets: string[] }
    texture?: { presets: string[] }
    surround?: { presets: string[] }
  }
  applied: PlaybackAudioEffects | null
}

export interface ApplyPlaybackAudioEffectsOptions {
  playbackId: string
  effects: PlaybackAudioEffects
}
