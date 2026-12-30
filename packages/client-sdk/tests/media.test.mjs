import assert from 'node:assert/strict'
import test from 'node:test'
import { host } from '../dist/index.js'

test('only advertise media controls with a complete injected bridge', async t => {
  const capabilities = ['player', 'plugin.nowPlaying']
  const injected = { getInfo: async () => ({ capabilities }) }
  globalThis.window = { SongloftPlugin: { host: injected } }
  t.after(() => { delete globalThis.window })
  assert.deepEqual((await host.getInfo()).capabilities, ['player'])
  const calls = []
  Object.assign(injected, {
    setNowPlaying: data => calls.push(data),
    clearNowPlaying: () => calls.push('clear'),
    onMediaAction: cb => {
      cb({ action: 'seek', position: 3.25 })
      return () => calls.push('off')
    },
  })
  assert.deepEqual((await host.getInfo()).capabilities, capabilities)
  const data = { title: 'Example', playing: true }
  await host.setNowPlaying(data)
  host.onMediaAction(event => calls.push(event.position))()
  await host.clearNowPlaying()
  assert.deepEqual(calls, [data, 3.25, 'off', 'clear'])
})
