import { player, host } from '@songloft/client-sdk'

const info = await host.getInfo()
if (!info.capabilities.includes('player.audioEffects')) throw new Error('host has no audioEffects')

const { playbackId, supported } = await player.getAudioEffects()
if (!playbackId || !supported.equalizer?.bands || !supported.rotation) {
  throw new Error('custom EQ or rotation is unavailable')
}
const applied = await player.applyAudioEffects({
  playbackId,
  effects: {
    equalizer: { bands: [1, -1, 0.5, 2.5, 3, 2, 0, 0, 0, 0] },
    rotation: { rateHz: 0.16, depth: 0.9 },
  },
})
if (!applied || !('bands' in (applied.equalizer ?? {}))) throw new Error('curve was not applied')
await player.clearAudioEffects({ playbackId })
