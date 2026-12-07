import { invokeHost } from '@songloft/lynx-plugin-sdk'

type Reply<T> = { ok: boolean; data?: T; error?: string }
type AudioEffectsState = {
  playbackId: string | null
  supported: {
    equalizer?: { presets: string[]; bands?: { count: 10; min: -12; max: 12 } }
    rotation?: { rate: [number, number]; depth: [number, number] }
    dynamics?: { presets: string[] }
    texture?: { presets: string[] }
    surround?: { presets: string[] }
  }
  applied: Record<string, unknown> | null
}

const info = await invokeHost('host', 'getInfo') as Reply<{ capabilities: string[] }>
if (!info.ok || !info.data?.capabilities.includes('player.audioEffects'))
  throw new Error('host has no audioEffects')

const state = await invokeHost('player', 'getAudioEffects') as Reply<AudioEffectsState>
const playbackId = state.data?.playbackId
if (!state.ok || !playbackId || !state.data?.supported.equalizer?.bands ||
    !state.data.supported.rotation) throw new Error('custom EQ or rotation is unavailable')

const applied = await invokeHost('player', 'applyAudioEffects', {
  playbackId,
  effects: {
    equalizer: { bands: [1, -1, 0.5, 2.5, 3, 2, 0, 0, 0, 0] },
    rotation: { rateHz: 0.16, depth: 0.9 },
  },
}) as Reply<Record<string, unknown>>
if (!applied.ok || !applied.data) throw new Error(applied.error ?? 'curve was not applied')
await invokeHost('player', 'clearAudioEffects', { playbackId })
