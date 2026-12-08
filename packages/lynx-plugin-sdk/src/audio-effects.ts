/** Temporary host audio effects for a plugin's playback session. */
export interface PlaybackAudioEffects {
  /** Equalizer preset, or a fixed 10-band curve in dB (-12..12). */
  equalizer?: { preset: string; bands?: never } | { preset?: never; bands: number[] }
  reverb?: { preset: string }
  stereoWidth?: { preset: string }
  /** Equal-power stereo pan. Hosts without this bit reject the request. */
  rotation?: { rateHz: number; depth: number }
  dynamics?: { preset: string }
  texture?: { preset: string }
  surround?: { preset: string }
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
