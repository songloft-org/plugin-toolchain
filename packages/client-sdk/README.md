# @songloft/client-sdk

Songloft **客户端 SDK**：让「在 Songloft Flutter 客户端 webview 中打开的插件页面」调用宿主客户端能力——改写正在播放队列、控制播放、订阅播放状态等。

> 与 [`@songloft/plugin-sdk`](../plugin-sdk) 的区别：`plugin-sdk` 面向**服务端 QuickJS 运行时**（`songloft.*` 全局，跑在后端）；本包面向**客户端 webview 页面**（`window.SongloftPlugin.*`，跑在 Flutter 客户端里打开的插件网页中）。

## 适用范围

- ✅ **Songloft Flutter 客户端**（Android / iOS / macOS / Windows / Linux）的 webview 中打开的插件页面
- ✅ **Web 端插件页**（Tab 内嵌页与首页/全屏页均在宿主 iframe 内打开，走 postMessage 桥接）
- ❌ 用户通过「在浏览器中打开」将插件页在**独立新标签**打开时（无宿主父窗口）—— `isClient()` 返回 `false`
- ❌ 服务端 QuickJS 运行时（用 `@songloft/plugin-sdk`）

> 无论走哪条链路，调用前都请用 `isClient()` / `host.isAvailable()` 先检测——不可用时调用会抛错。

运行时能力由宿主客户端注入到 `window.SongloftPlugin`。本包是**类型层 + 便捷封装**：所有调用都委托注入的全局对象，不含独立运行时。因此新能力可能受客户端版本限制，请在 `plugin.json` 设置合适的 `minHostVersion`，并用 `host.getInfo().capabilities` 做能力协商。

## 安装

```bash
npm install @songloft/client-sdk
```

## 用法

```ts
import { player, host, isClient } from '@songloft/client-sdk';

// 调用前先 feature-detect
if (isClient()) {
  // 用歌曲 id 替换正在播放队列并从第 0 首开始播
  await player.setQueue([101, 102, 103], { startIndex: 0 });

  // 追加到队列末尾（不打断当前播放）
  await player.addToQueue([104]);

  // 读取当前状态
  const state = await player.getState();
  console.log(state.current_song?.title, state.is_playing);

  // 订阅播放状态变更（返回取消订阅函数）
  const off = player.onStateChange((s) => {
    console.log('当前第', s.current_index, '首');
  });

  // 能力协商
  const info = await host.getInfo();
  if (info.capabilities.includes('player')) {
    /* ... */
  }
}
```

> 歌曲以 **id** 传入（宿主权威）。插件通过服务端 `songs.create` 创建的远程歌曲已持久化、带 id，可直接入队。

免构建的 vanilla 插件也可直接用注入的全局对象（无需引入本包，仅少了类型提示）：

```html
<script>
  window.SongloftPlugin.player.setQueue([101, 102]);
</script>
```

## API

### `isClient(): boolean`

同步检测当前是否运行在支持原生桥接的 Songloft 客户端 webview 内。

### `host`

- `host.isAvailable(): boolean` —— 同 `isClient()`
- `host.getInfo(): Promise<HostInfo>` —— 宿主版本 / 平台 / 能力列表

### `player`

| 方法 | 说明 |
|------|------|
| `getState()` | 获取播放器状态快照 |
| `setQueue(ids, { startIndex?, sourcePlaylistId? })` | 替换整个队列并播放 |
| `addToQueue(ids)` | 追加到队列末尾（去重，不播放） |
| `insertToQueue(index, id)` | 指定位置插入（不播放） |
| `removeFromQueue(index)` | 移除指定下标 |
| `reorderQueue(oldIndex, newIndex)` | 重排 |
| `clearQueue()` | 清空 |
| `play(id?)` | 播放指定歌曲 / 恢复播放 |
| `pause()` / `togglePlay()` | 暂停 / 切换 |
| `next()` / `prev()` | 下一首 / 上一首 |
| `seek(seconds)` | 跳转进度 |
| `setVolume(0-100)` | 音量 |
| `setPlayMode(mode)` | `order`/`loop`/`single`/`random`/`singlePlay` |
| `playPlaylistById(id)` | 直接播放服务端歌单 |
| `onStateChange(cb)` | 订阅状态变更，返回取消订阅函数 |

完整类型见包内 `.d.ts`（`ClientSong` / `ClientPlayerState` / `HostInfo` / `PlayMode` 等）。

### 打开外链和全屏视频

使用 `host.openExternalUrl(url)` 打开绝对 HTTP(S) 链接，用 `player.openVideo({ id })` 全屏播放曲库视频。先通过 `host.getInfo().capabilities` 检查 `plugin.openUrl` 或 `player.openVideo`。 [宿主接口文档](https://github.com/songloft-org/songloft-player-lynx/blob/main/docs/reference/plugin-client-sdk.md#插件外链和全屏视频)

### 保存插件文件

先通过 `host.getInfo().capabilities` 检查 `plugin.saveFile`，再在用户点击时调用 `await host.saveFile('./api/cover/download', '封面.jpg')`。支持绝对或相对的 HTTP(S) 下载链接，最多 8 MiB。同源请求沿用页面凭据，跨源请求需允许 CORS。保存成功返回 `true`，取消返回 `false`，失败时抛出错误。 [宿主接口文档](https://github.com/songloft-org/songloft/blob/main/docs/js-plugin-development-guide.md#保存文件到手机)

### 粘贴剪贴板文本 / Paste clipboard text

检查 `host.getInfo().capabilities` 是否包含 `plugin.readClipboard`，再在点击回调中调用 `await host.readClipboard()`。Android/iOS 的 Flutter 和 Lynx HTML 插件宿主在用户确认后粘贴文本。取消、剪贴板无文本或能力不可用时返回 `null`。 [宿主接口文档](https://github.com/songloft-org/songloft/blob/main/docs/js-plugin-development-guide.md#从剪贴板粘贴文本)

Check `host.getInfo().capabilities` for `plugin.readClipboard`, then call `await host.readClipboard()` directly in a tap handler. Flutter and Lynx HTML plugin hosts on Android and iOS paste text after the user confirms. Cancellation, missing text, or an unavailable host returns `null`. [Host API documentation](https://github.com/songloft-org/songloft/blob/main/docs/en/js-plugin-development-guide.md#pasting-clipboard-text)

### 打开宿主播放器和队列

先通过 `host.getInfo().capabilities` 检查 `player.openPlayer` 或 `player.openQueue`。调用 `await player.openPlayer()` 打开当前歌曲的全屏播放器，或调用 `await player.openQueue()` 打开宿主队列。活动插件页可独立使用这两个方法。Lynx 和 Flutter 宿主均可通过插件包内的 `static/songloft-ui.json` 声明 `{"ui":{"playerBar":"host"}}` 来显示迷你播放栏。

### 播放音效

通过 `host.getInfo().capabilities` 判断宿主是否提供 `player.audioEffects`。插件发起播放后，用 `player.getAudioEffects()` 读取 `playbackId` 和 `supported`。按宿主报告的预设调用 `player.applyAudioEffects({ playbackId, effects: { equalizer: { preset: 'vocal' } } })`。调用 `player.clearAudioEffects({ playbackId })` 恢复用户设置，当前歌曲继续播放。见 [宿主接口文档](https://github.com/songloft-org/songloft-player-lynx/blob/main/docs/reference/plugin-client-sdk.md#插件播放音效)。

混响预设通过 `effects.reverb` 设置，立体声展宽通过 `effects.stereoWidth` 设置。请从 `supported.reverb.presets` 和 `supported.stereoWidth.presets` 选择当前输出支持的预设。组合音效会为生效的 EQ 预留增益余量，可能降低音量。

新增效果按 `supported` 判断可用性：`equalizer: { bands: number[] }` 是固定 10 段自定义曲线，顺序为 31/62/125/250/500/1k/2k/4k/8k/16k Hz，每段 `-12…12` dB；`rotation: { rateHz, depth }` 为等功率声像旋转，范围 `0.05…2` Hz 与 `0…1`，只接受这两个字段。`dynamics.preset` 选 `light` / `medium` / `heavy`，`texture.preset` 选 `vinyl` / `tube` / `tape`，`surround.preset` 选 `virtual51` / `cinema`。旋转和环绕只适用于立体声输出。查询能力、应用自定义曲线和旋转的完整示例见 [`examples/audio-effects-client.ts`](../../examples/audio-effects-client.ts)。

预设请求仍使用 `equalizer: { preset }`。回读 `applied?.equalizer?.preset` 时处理 `undefined`，因为当前也可能应用了自定义 `bands` 曲线。`preset` 和 `bands` 二选一，预设名以宿主返回的列表为准。

#### 开机自动生效（可选能力）

宿主能力列表含 `player.audioEffectsStartup` 时，可把音效登记为开机任务：调用 `player.applyAudioEffects({ playbackId, effects, persistent: true })`，宿主会在原生写入成功后记住它，之后每次冷启动和播放开始时自动重放，无需打开插件页。取消时用 `player.clearAudioEffects({ playbackId, persistent: false })`，没有播放会话时可传 `{ playbackId: null, persistent: false }` 直接注销；或再次 `applyAudioEffects` 传 `persistent: false`。同一插件只保留最新一条任务；预设非法或原生写入失败不会登记。未声明该能力的旧宿主会忽略 `persistent`，音效仍只作用于当前会话。任务跟随设备本地设置，不跨服务器或账号。

### 车载蓝牙歌词

能力列表含 `player.notificationLyric` 时，插件可临时接管系统「正在播放」标题，让蓝牙车机显示自己的歌词行：`await player.setNotificationLyric({ line, inTitle })`，按进度重复调用即可逐句更新；结束时 `await player.clearNotificationLyric()` 恢复宿主歌词。`await player.getNotificationLyric()` 可读回当前归属。标题同时只归一个插件，插件页不活动后写入会被拒绝。蓝牙没有歌词字段，这里复用歌名字段，车机一次只显示一句。见 [宿主接口文档](https://github.com/songloft-org/songloft-player-lynx/blob/main/docs/reference/plugin-client-sdk.md#插件车载蓝牙歌词)。

### `favorite`

收藏状态同步。插件自己改完收藏（如直接 POST `/playlists/1/songs`）后**必须**调一次——服务端数据是对的，但 Flutter 侧曲库的红心读的是 `FavoriteNotifier` 的内存缓存，不会自动跟着变。

```ts
import { favorite } from '@songloft/client-sdk';

const res = await SongloftPlugin.apiPost('/playlists/1/songs', { song_id: id });
await favorite.refresh(id, res.is_favorited);
```

| 方法 | 说明 |
|------|------|
| `refresh(songId?, isFavorited?)` | 带参 = 增量更新那一首；不带参 = 全量重载 |

> **能带参就带参**：全量重载在曲库上千首时是一次完整往返。

### `invokeHost(ns, method, params?): Promise<unknown>`

通用宿主调用。上面的 `player` / `host` / `favorite` / `getCookies` 都是它的 typed wrapper；公开它是因为宿主分发表在**客户端**侧，可能比服务端那份 `common.js` 更新，插件需要能触达尚未被 wrapper 覆盖的 namespace。

```ts
import { invokeHost } from '@songloft/client-sdk';

await invokeHost('favorite', 'refresh', { songId: 42, isFavorited: true });
```

> **⚠️ 没有 wrapper 那层类型约束**，`ns` / `method` 拼错只会在运行时 reject。**有对应 wrapper 时优先用 wrapper。**
>
> **⚠️ 不要在插件里手写宿主 API 的类型声明。** 用本包导出的 `SongloftPluginGlobal`。曾经有插件自己声明了 `invokeHost?`（当时它只存在于内部句柄 `window.__SongloftInternal`、公开对象里并没有），于是 `SongloftPlugin?.invokeHost?.(...)` 通过了 TS 编译、运行时被可选调用静默吞掉，整个功能一个字节都没发出去（songloft-org/songloft-plugin-miot#86）。

### `getCookies(origin: string): Promise<Record<string, string>>`

读取宿主 WebView Cookie Store 中指定 origin 的 Cookie（含 HttpOnly）。

```ts
import { getCookies } from '@songloft/client-sdk';

const cookies = await getCookies('https://pcyear.5ddd.com');
// { 'os-access-code': '...', 'music-token': '...' }
```

| 参数 | 说明 |
|------|------|
| `origin` | 目标站点 origin，含协议+主机+端口，如 `https://example.com` |

> **⚠️ 仅原生客户端可用**（Android / iOS / macOS / Windows / Linux）。Web 端因浏览器同源策略限制无法读取跨源 Cookie，调用会 reject 并提示平台不支持。使用前建议通过 `host.getInfo()` 检查 `platform !== 'web'`。

## License

Apache-2.0

## 系统媒体控制 / System media controls

Lynx 客户端的 HTML 和 Lynx 插件可以通过 `plugin.nowPlaying` 接入系统媒体控制。HTML 插件使用 `SongloftPlugin.host` 或 `@songloft/client-sdk`，Lynx 插件从 `@songloft/lynx-plugin-sdk` 导入 `host`。先检查能力，旧宿主或缺少 Media Session 的浏览器可能无法使用。

`setNowPlaying` 上报完整状态。必填 `title` 和 `playing`，可选 `artist`、`album`、HTTPS `coverUrl`、`duration` 和 `position`。时间单位为秒，可用小数。直播可省略时长。封面和可用按键取决于系统。插件负责播放，在切歌、暂停、恢复和跳转后重新上报。主播放器播放中或另一插件占用时请求会失败。主播放器开始播放时收回控制。停止或退出时取消订阅并清除会话。

HTML and Lynx plugins in the Lynx client can use `plugin.nowPlaying` for system media controls. HTML plugins use `SongloftPlugin.host` or `@songloft/client-sdk`. Lynx plugins import `host` from `@songloft/lynx-plugin-sdk`. Check capabilities first. Older hosts and browsers without Media Session may lack support.

Send a full snapshot with `setNowPlaying`. Supply `title` and `playing`, plus optional `artist`, `album`, HTTPS `coverUrl`, `duration` and `position`. Times are in seconds and may be fractional. Omit duration for live streams. Artwork and buttons vary by system. The plugin controls playback and reports changes after switching tracks, pausing, resuming or seeking. Requests fail while the main player is playing or another plugin owns the session. Main playback reclaims control. Unsubscribe and clear the session on stop or exit.

```js
async function connectMedia(host, player) {
  if (!(await host.getInfo()).capabilities.includes('plugin.nowPlaying')) return
  const report = () => host.setNowPlaying({
    title: player.title, artist: player.artist, playing: !player.paused,
    duration: Number.isFinite(player.duration) ? player.duration : 0,
    position: player.currentTime,
  })
  await report()
  const off = host.onMediaAction(async event => {
    switch (event.action) {
      case 'play': await player.play(); break
      case 'pause': player.pause(); break
      case 'previous': await player.previous(); break
      case 'next': await player.next(); break
      case 'seek': player.currentTime = event.position; break
    }
    await report()
  })
  return { report, disconnect() { off(); return host.clearNowPlaying() } }
}
```
