import {
  invokeHost,
  type ApplyPlaybackAudioEffectsOptions,
  type PlaybackAudioEffects,
  type PlaybackAudioEffectsState,
} from '@songloft/lynx-plugin-sdk'

const info = await invokeHost('host', 'getInfo')
const capabilities = (info.data as { capabilities: string[] } | undefined)?.capabilities
if (!info.ok || !capabilities?.includes('player.audioEffects'))
  throw new Error('host has no audioEffects')

const reply = await invokeHost('player', 'getAudioEffects')
const state = reply.data as PlaybackAudioEffectsState | undefined
const playbackId = state?.playbackId
if (!reply.ok || !playbackId || !state.supported.equalizer?.bands ||
    !state.supported.rotation) throw new Error('custom EQ or rotation is unavailable')

const options = {
  playbackId,
  effects: {
    equalizer: { bands: [1, -1, 0.5, 2.5, 3, 2, 0, 0, 0, 0] },
    rotation: { rateHz: 0.16, depth: 0.9 },
  },
} satisfies ApplyPlaybackAudioEffectsOptions
const applied = await invokeHost('player', 'applyAudioEffects', options)
const effects = applied.data as PlaybackAudioEffects | null | undefined
if (!applied.ok || !effects?.equalizer?.bands) throw new Error(applied.error ?? 'curve was not applied')
const cleared = await invokeHost('player', 'clearAudioEffects', { playbackId })
if (!cleared.ok) throw new Error(cleared.error ?? 'effects could not be cleared')
