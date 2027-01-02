# 为播放器提供输出设备

从 `@songloft/plugin-sdk` 2.35.0 起，服务端插件可以使用 `registerMediaPlayerProvider` 把单台音箱、设备组或渲染器提供给 Lynx。用户可先选择设备，再从曲库点播。协议细节见[宿主媒体设备 API](https://github.com/songloft-org/songloft/blob/main/docs/media-players.md)。

## 注册

下面的 `driver` 由插件实现，负责发现设备、访问真实协议和保存播放队列。把注册接到已有路由器，保留插件的其他初始化与回收逻辑。

```ts
import {
  createRouter, registerMediaPlayerProvider,
  type MediaPlayerProvider,
} from '@songloft/plugin-sdk';
import { driver } from './driver';

const router = createRouter();
const provider: MediaPlayerProvider = {
  listDevices: () => driver.listDevices(),
  control: (id, command) => driver.control(id, command),
  play: (id, request) => driver.play(id, request),
  getQueue: (id, query) => driver.getQueue(id, query),
};

globalThis.onInit = async () => {
  await registerMediaPlayerProvider(router, provider);
};
globalThis.onHTTPRequest = async req => router.handle(req);
```

SDK 装配 `/_host/media-players/` 下的内部路由，普通 HTTP 请求无法调用。旧宿主仍可使用列举和遥控功能。请勿将设备账号、播放凭据或直连 URL 放入公开状态、设备 ID 或错误消息。注册本身不要求额外权限，读取歌曲、歌单和访问网络仍需各自的 manifest 权限。

## 实现驱动

1. `listDevices` 返回 `MediaPlayerDevice[]`。使用稳定的插件内 ID 和可读名称。设备是否在线由 `available` 表示。用 `supported_sources` 声明可接收的 `song`、`radio`、`playlist`、`queue`，仅遥控设备省略此字段。当前可执行的动作放在 `capabilities`。例如，空闲设备仍可接收新点播，此时可能仅能调音量。
2. `play` 接收曲库 ID。用 `songloft.songs.getById` 或按页读取 `songloft.playlists.getSongs` 获取内容，保留临时队列的顺序和重复项。临时队列最多 2000 首，`start_index` 从 0 开始。加载期间保留原播放任务，提交前再次检查设备归属和 `expected_session_id`，空字符串表示要求空闲。同一次请求重试复用 `request_id`。每次成功替换队列生成新 `session_id`，返回 `playing` 或 `buffering`，并在快照中报告同一会话。
3. `control` 执行实际动作，成功后返回。拒绝过期会话，`play_at` 还需检查 `queue_revision` 和从 0 开始的 `index`。音量为 0 到 1，进度、时长和跳转位置均用秒。直播不提供跳转。播放模式使用 `order`、`loop`、`single`、`random` 或 `singlePlay`。
4. 管理队列的设备声明 `queue_mode: 'provider'`。在 `queue` 中发布正整数 `revision`、`total`、`current_index` 和可选的真实 `playlist_id`。仅切歌保持同一版本，增删或重排时递增。实现 `getQueue` 后再声明 `get_queue`，按 `offset` 与 `limit` 返回最多 100 首，条目使用全局下标。设备负责自动续播及播放记录，客户端不会再排一份续播任务。
5. 外部遥控、语音操作、自动切歌或上下线后，可调用 `await songloft.mediaPlayers?.notifyChanged?.(id)` 通知宿主重新采样。避免每次进度刷新都通知。对于可测量的进度，提供 UTC 时间戳 `position_updated_at` 和 `playback_rate`。

缺失设备抛出 `new MediaPlayerError(404)`，过期状态或不支持的操作用 409，不可用用 503，超时用 504。SDK 会隐藏内部异常详情。请验证设备移除、并发换队列、迟到的响应和插件重新唤醒。
