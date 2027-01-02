// @songloft/plugin-sdk — 全局类型声明
// 该文件由 SDK 包安装后自动生效，为 QuickJS 运行时注入的全局对象提供类型。

// ===== 数据模型 =====

/**
 * 歌曲对象（宿主返回值）。字段名与后端 JSON 一致，为 snake_case；
 * 带 `?` 的字段对应后端 `omitempty`，可能缺省。
 * 注意：这是运行时桥接返回的形态，与创建/更新的输入类型（camelCase）不同。
 */
export interface Song {
  id: number;
  type: 'local' | 'remote' | 'radio';
  title: string;
  artist: string;
  album: string;
  year: number;
  genre: string;
  duration: number;
  file_path: string;
  url: string;
  cover_url: string;
  lyric_remote_url?: string;
  lyric_url?: string;
  file_size: number;
  format: string;
  bit_rate: number;
  sample_rate: number;
  is_live: boolean;
  /** 是否含视频画面（电台直播画面 / 网络视频歌曲；本地由 ffprobe 探测，网络歌曲与电台由插件或用户声明） */
  is_video: boolean;
  plugin_entry_path?: string;
  source_data?: string;
  dedup_key?: string;
  source_url?: string;
  source_cover_url?: string;
  fingerprint?: string;
  fingerprint_duration?: number;
  isrc?: string;
  cue_source_path?: string;
  cue_track_index?: number;
  added_at: string;
  /** Time this song joined the queried playlist; added_at remains library time. */
  playlist_added_at?: string;
  updated_at: string;
  file_modified_at?: string;
}

/**
 * 歌单对象（宿主返回值）。字段名与后端 JSON 一致，为 snake_case。
 * 注意：这是运行时桥接返回的形态，与创建/更新的输入类型（camelCase）不同。
 */
export interface Playlist {
  id: number;
  type: 'normal' | 'radio';
  name: string;
  description: string;
  cover_url: string;
  labels: string[];
  song_count: number;
  created_at: string;
  updated_at: string;
  /** 歌单内歌曲的排序字段：position(默认)/added_at/title/artist/album/duration/updated_at/file_modified_at */
  sort_by: string;
  /** 歌单内歌曲的排序方向：asc(默认)/desc */
  sort_order: string;
}

/** 插件清单（plugin.json） */
export interface PluginManifest {
  name: string;
  version: string;
  description?: string;
  author?: string;
  homepage?: string;
  license?: string;
  entryPath: string;
  main: string;
  minHostVersion?: string;
  /**
   * 客户端渲染插件 UI 所用的引擎。
   * - `"webview"`：系统 WebView（宿主默认）
   * - `"lynx"`：Lynx 原生渲染（ReactLynx 编译为 `.lynx.bundle`，宿主通过 `<frame>` 加载；
   *   同时自动生成 `index.html` + `.web.bundle` 供 WebView 回退）
   * 缺省或空串等同 `"webview"`。宿主不支持声明的引擎时会回退到 WebView。
   */
  renderEngine?: 'webview' | 'lynx';
  permissions: string[];
  /**
   * 无需 JWT 认证的路径前缀列表。
   * 声明后，匹配的请求路径将绕过全局 AuthMiddleware 直接转发给插件处理。
   * 插件需自行实现认证逻辑（如 Subsonic 的 u/t/s 参数验证）。
   * 示例：`["/rest"]` 使 `/api/v1/jsplugin/{entryPath}/rest/*` 无需 JWT。
   */
  publicPaths?: string[];
  /** 插件图标文件名，相对于 static/ 目录（如 "icon.svg"）。构建时自动回写为带 hash 的文件名。 */
  icon?: string;
  updateUrl?: string;
  download_url?: string;
  entryHash: string;
  zipHash: string;
  /**
   * 是否对 static/ 下的 JS/CSS/字体/图片注入内容 hash 到文件名，
   * 并改写 HTML/CSS 中的引用（防止旧缓存）。默认 true。
   * 设为 false 适用于前端已用 Vite/Webpack 等工具自管理 hash 的场景。
   */
  staticHash?: boolean;
}

// ===== HTTP 请求/响应 =====

/** 插件收到的 HTTP 请求 */
export interface HTTPRequest {
  method: string;
  path: string;
  headers: Record<string, string>;
  body: Uint8Array | null;
  query: string;
  /** TCP peer address (host:port); never taken from forwarding headers. Absent on older hosts/internal calls. */
  remoteAddr?: string;
  /** Host-assigned request id. Present on routed requests; absent for InvokeHTTP internal calls. */
  requestId?: string;
  /**
   * Open a streaming response on this request (routed requests only; `undefined` for InvokeHTTP calls).
   *
   * Return the handle from `onHTTPRequest` **immediately** — awaiting the whole write loop inside the
   * handler occupies the plugin's single worker and gets cut off by the call timeout. The host keeps
   * the connection open with chunked transfer while the plugin writes from anywhere else
   * (transcode read loop, TCP callbacks, timers).
   *
   * At most 8 concurrent streaming responses per plugin (503 beyond that); no total lifetime cap;
   * the host answers 504 when `respond()` is not called within 30 s.
   */
  createStream?(options?: { writeTimeoutMs?: number }): HTTPResponseStream;
}

/** Result of `HTTPResponseStream.broadcast()`. */
export interface HTTPBroadcastResult {
  /** Streams the chunk was written to successfully. */
  written: number;
  /** Targets that were skipped or failed (already finished, not opened, unknown id, or a write error). */
  failed: number;
  /** Ids of the failed targets, in request order. */
  failedIds: string[];
}

/** `req.createStream()` 返回的流式响应句柄（方法与 httpServe 的 request 一致）。 */
export interface HTTPResponseStream {
  streamId: string;
  /** Send status line and headers. May be called once; the host flushes them immediately. */
  respond(response?: { status?: number; headers?: Record<string, string> }): Promise<void>;
  /**
   * Write one body chunk (host uses chunked transfer; HEAD writes no body). Must follow `respond()`.
   * Up to 1 MiB per chunk; blocks on slow clients and throws on write timeout.
   * `options.base64: true` forwards a base64 string without re-encoding.
   */
  write(data: string | Uint8Array, options?: { base64?: boolean }): Promise<void>;
  /**
   * Write the same chunk to several streams in one bridge round trip (multi-speaker fanout):
   * the host decodes base64 once and writes every target concurrently, instead of paying one
   * round trip plus one decode per stream.
   *
   * Targets that are already finished, not opened, or unknown are skipped and reported in
   * `failedIds` — one offline speaker never breaks the broadcast for the others. A target whose
   * write fails (client disconnected / write timeout) is ended by the host and gets an
   * `onClose` event, exactly like a failed `write()`.
   */
  broadcast(
    streams: Array<HTTPResponseStream | { streamId: string }>,
    data: string | Uint8Array,
    options?: { base64?: boolean },
  ): Promise<HTTPBroadcastResult>;
  /** Finish the response. */
  end(): Promise<void>;
  /** Abort the response. */
  abort(): Promise<void>;
  /**
   * Called when the host ends the stream: `client disconnected` (a failed write is the only way to
   * notice once headers are sent), `response timeout`, or `plugin unloaded`.
   */
  onClose(handler: (event: { streamId: string; reason: string }) => void | Promise<void>): void;
}

/** serveFile 指令：指示 Go 层直接 serve 文件（绕过 QuickJS string 管道） */
export interface ServeFileDirective {
  /** serve 系统内歌曲（需 songs.read 权限） */
  songId?: number;
  /**
   * serve 文件路径。解析规则：
   * - 不以 "/" 开头 → 相对于插件 data 目录（需 fs 权限）
   * - 以 "/" 开头 → 绝对路径，需在 fs:external 配置的目录内
   * - "music://xxx" → 解析为 music_path 下的路径（需 fs:music 权限）
   */
  filePath?: string;
  /**
   * 从第 N 秒起播（产出 chunked MP3 流，用于不支持 Range 的推流客户端）。
   * 仅 filePath 模式有效；不可用时优雅降级为从头完整提供文件。
   */
  seekSeconds?: number;
  /** 音频总时长秒数（用于 ffmpeg 超时计算）。省略或 0 表示未知（使用 3 小时兜底超时）。 */
  durationSeconds?: number;
}

/** 插件返回的 HTTP 响应 */
export interface HTTPResponse {
  statusCode?: number;
  headers?: Record<string, string>;
  body?: string | Uint8Array;
  /**
   * 指示 Go 层直接 serve 文件（零拷贝，支持 Range 请求和 HTTP 缓存）。
   * 设置此字段时 body 会被忽略。
   */
  serveFile?: ServeFileDirective;
}

// ===== 入站 WebSocket =====

/** 插件收到的 WebSocket upgrade 请求 */
export interface WebSocketRequest {
  method: string;
  path: string;
  headers: Record<string, string>;
  query: string;
  remoteAddr: string;
}

/** 入站 WebSocket 消息事件 */
export interface InboundWebSocketMessageEvent {
  type: 'message';
  target: InboundWebSocket;
  data: string | Uint8Array;
  isBinary: boolean;
}

/** 入站 WebSocket 关闭事件 */
export interface InboundWebSocketCloseEvent {
  type: 'close';
  target: InboundWebSocket;
  code: number;
  reason: string;
  wasClean: boolean;
}

/** 入站 WebSocket 错误事件 */
export interface InboundWebSocketErrorEvent {
  type: 'error';
  target: InboundWebSocket;
  message: string;
}

/** 由 Songloft 托管的入站 WebSocket 连接 */
export interface InboundWebSocket {
  id: string;
  readyState: 0 | 1 | 2 | 3;
  readonly CONNECTING: 0;
  readonly OPEN: 1;
  readonly CLOSING: 2;
  readonly CLOSED: 3;
  onmessage: ((event: InboundWebSocketMessageEvent) => void | Promise<void>) | null;
  onclose: ((event: InboundWebSocketCloseEvent) => void | Promise<void>) | null;
  onerror: ((event: InboundWebSocketErrorEvent) => void | Promise<void>) | null;
  send(data: string | Uint8Array | ArrayBuffer): Promise<void>;
  close(code?: number, reason?: string): Promise<void>;
  onMessage(handler: (event: InboundWebSocketMessageEvent) => void | Promise<void>): void;
  onClose(handler: (event: InboundWebSocketCloseEvent) => void | Promise<void>): void;
  onError(handler: (event: InboundWebSocketErrorEvent) => void | Promise<void>): void;
  addEventListener(type: 'message', handler: (event: InboundWebSocketMessageEvent) => void | Promise<void>): void;
  addEventListener(type: 'close', handler: (event: InboundWebSocketCloseEvent) => void | Promise<void>): void;
  addEventListener(type: 'error', handler: (event: InboundWebSocketErrorEvent) => void | Promise<void>): void;
  removeEventListener(type: 'message', handler: (event: InboundWebSocketMessageEvent) => void | Promise<void>): void;
  removeEventListener(type: 'close', handler: (event: InboundWebSocketCloseEvent) => void | Promise<void>): void;
  removeEventListener(type: 'error', handler: (event: InboundWebSocketErrorEvent) => void | Promise<void>): void;
}

/** Songloft QuickJS WebSocket polyfill 支持的构造参数 */
export interface SongloftWebSocketOptions {
  /** 连接时附加的 HTTP 请求头，用于访问需要鉴权的本地/远端 WebSocket */
  headers?: Record<string, string>;
}

// ===== songloft 全局 API =====

export interface SongloftLog {
  info(msg: string): void;
  warn(msg: string): void;
  error(msg: string): void;
}

// 设计：所有 songloft.* 接口统一返回 Promise，与 fetch 真异步语义一致。
// 调用方必须 await。这样底层 Go 侧可以在 goroutine 中处理桥接调用，
// 而不阻塞 QuickJS 单 VM 锁，是"插件不可用"问题的核心修复点。

export interface SongloftStorage {
  get(key: string): Promise<unknown | null>;
  set(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
  keys(): Promise<string[]>;
}

export interface SongloftPersistentStorage {
  get(key: string): Promise<unknown | null>;
  set(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
  keys(): Promise<string[]>;
}

export interface SongDownloadResult {
  path: string;
  status: string;
  error?: string;
}

/** 自动下载的格式转换规则：歌曲源格式命中 sources 时按 target/quality 转换，顺序即优先级。 */
export interface AutoDownloadRule {
  /** 源格式（扩展名或容器名，如 'mov'、'mp4'、'flac'），大小写不敏感。 */
  sources: string[];
  /** 目标音频格式（mp3/m4a/ogg/flac/wav）。 */
  target: string;
  /** 目标码率（'128'/'192'/'320'）；省略=默认最高质量。 */
  quality?: string;
}

/** 缓存完成后的自动下载配置（插件创建的网络歌曲缓存到本地时触发）。 */
export interface AutoDownloadConfig {
  enabled: boolean;
  /** 目标路径模板（相对 music_path）。 */
  path_template?: string;
  /** 是否把元数据写入下载文件。 */
  embed_metadata?: boolean;
  /** 按歌曲源格式依次匹配的转换规则；省略或为空=保留源格式。 */
  convert_rules?: AutoDownloadRule[];
}

/** 目录整理的单项输入。target_path 为相对 music_path 的路径（含目录和文件名）。 */
export interface OrganizeItem {
  id: number;
  target_path: string;
}

/** 目录整理（execute）的单项结果。status: ok | skip | error（CUE 歌曲为 skip）。 */
export interface OrganizeResult {
  id: number;
  status: string;
  file_path?: string;
  error?: string;
}

/** 目录整理预览（dry-run）的单项结果。status: ok | conflict | skip | error。 */
export interface OrganizePreviewResult {
  id: number;
  old_path?: string;
  new_path?: string;
  status: string;
  error?: string;
}

/** 创建远程歌曲的输入 */
export interface CreateSongInput {
  url?: string;
  title: string;
  artist?: string;
  album?: string;
  coverUrl?: string;
  duration?: number;
  sourceData?: string;
  dedupKey?: string;
  lyric?: string;
  lyricSource?: string;
  lyricRemoteUrl?: string;
  /** 是否含视频画面（视频电台/直播流）；声明后后端按视频歌曲处理 */
  isVideo?: boolean;
}

/** 更新歌曲的可选字段 */
export interface UpdateSongFields {
  title?: string;
  artist?: string;
  album?: string;
  url?: string;
  coverUrl?: string;
  duration?: number;
  /** 是否含视频画面 */
  isVideo?: boolean;
}

export interface SongloftSongs {
  list(options?: { limit?: number; offset?: number }): Promise<Song[]>;
  getById(id: number): Promise<Song | null>;
  search(query: string): Promise<Song[]>;
  download(songId: number, options?: {
    target_dir?: string;
    path_template?: string;
    embed_metadata?: boolean;
    /** 目标音频格式（mp3/m4a/ogg/flac/wav）；省略=保留源格式不转码。
     *  典型用途：将下载源产出的 .mov 等视频容器转成标准音频容器以便刮削。需宿主支持 ffmpeg。 */
    format?: string;
    /** 目标码率（'128'/'192'/'320'）；省略=默认最高质量。format 省略时忽略。 */
    quality?: string;
  }): Promise<SongDownloadResult>;
  /** 批量创建远程歌曲（自动关联到当前插件） */
  /** probeMetadata 默认 true；目录同步可设 false，避免同步时读取音频。 */
  create(songs: CreateSongInput[], options?: { probeMetadata?: boolean }): Promise<Song[]>;
  /** 配置宿主级自动下载，适用于所有插件来源的网络歌曲，需 songs.write 权限。
   *  每次调用替换之前的完整配置，包括其他插件设置的规则。 */
  setAutoDownload(options: AutoDownloadConfig): Promise<void>;
  /** 更新歌曲元数据（仅更新传入的字段） */
  update(id: number, fields: UpdateSongFields): Promise<Song>;
  /** 删除歌曲（含封面和缓存清理） */
  delete(id: number): Promise<void>;
  /** 预览目录整理（dry-run，不落盘；status: ok|conflict|skip|error，CUE 歌曲为 skip；需 songs.read 权限） */
  organizePreview(items: OrganizeItem[]): Promise<OrganizePreviewResult[]>;
  /** 执行目录整理（移动/重命名本地文件，需 songs.write 权限；CUE 跳过，同名冲突报错不覆盖） */
  organize(items: OrganizeItem[]): Promise<OrganizeResult[]>;
  /** 异步刷新指定歌曲的元数据（仅限当前插件创建的歌曲，后台通过 HTTP Range + tag 库/ffprobe 提取；需 songs.write 权限）。
   *  上限 200 首/次，超出截断。非本插件创建的歌曲会被静默跳过。 */
  refreshMetadata(songIds: number[]): Promise<{ accepted: number; skipped: number }>;
}

/** 创建歌单的输入 */
export interface CreatePlaylistInput {
  name: string;
  type?: 'normal' | 'radio';
  description?: string;
  coverUrl?: string;
}

/** 更新歌单的可选字段 */
export interface UpdatePlaylistFields {
  name?: string;
  description?: string;
  coverUrl?: string;
}

/** addSongs 的返回结果 */
export interface AddSongsResult {
  added: number;
  skipped: number;
}

// ===== 标签（songloft.tags） =====

export interface SongTag {
  id: number;
  name: string;
  color: string;
  song_count: number;
  /** 可见歌单数；包含 #562 支持的宿主提供。 */
  playlist_count?: number;
  cover_url?: string;
  created_at: string;
}

export interface SongloftTags {
  /** 列出标签（支持 keyword 搜索、orderBy/order 排序、limit/offset 分页） */
  list(options?: { keyword?: string; orderBy?: string; order?: string; limit?: number; offset?: number }): Promise<SongTag[]>;
  /** 根据 ID 获取标签 */
  getById(id: number): Promise<SongTag | null>;
  /** 创建标签 */
  create(opts: { name: string; color?: string }): Promise<SongTag>;
  /** 更新标签（名称/颜色） */
  update(id: number, fields: { name?: string; color?: string }): Promise<void>;
  /** 删除标签 */
  delete(id: number): Promise<void>;
  /** 获取歌曲关联的所有标签 */
  getSongTags(songId: number): Promise<SongTag[]>;
  /** 歌单与歌曲共享自定义标签；系统 labels 不受影响。 */
  getPlaylistTags(playlistId: number): Promise<SongTag[]>;
  bindPlaylists(tagId: number, playlistIds: number[]): Promise<{ bound: number }>;
  unbindPlaylists(tagId: number, playlistIds: number[]): Promise<{ unbound: number }>;
  /** 批量将歌曲绑定到标签 */
  bindSongs(tagId: number, songIds: number[]): Promise<{ bound: number }>;
  /** 批量解绑歌曲与标签 */
  unbindSongs(tagId: number, songIds: number[]): Promise<{ unbound: number }>;
}

export interface SongloftPlaylists {
  list(): Promise<Playlist[]>;
  getById(id: number): Promise<Playlist | null>;
  /**
   * 获取歌单中的歌曲。`options` 可选 limit/offset 控制分页；sort/order 控制排序
   * （字段同 GET /playlists/{id}/songs：position(默认)/added_at/title/artist/album/duration/updated_at/file_modified_at，
   * order 为 asc(默认)/desc）。不传 options 时返回最多 100000 条，按 position 升序。
   */
  getSongs(playlistId: number, options?: { limit?: number; offset?: number; sort?: string; order?: string }): Promise<Song[]>;
  /** 搜索歌单（按名称关键词） */
  search(query: string, options?: { limit?: number; offset?: number }): Promise<Playlist[]>;
  /** 创建歌单 */
  create(playlist: CreatePlaylistInput): Promise<Playlist>;
  /** 更新歌单（仅更新传入的字段；内置歌单只允许更新封面） */
  update(id: number, fields: UpdatePlaylistFields): Promise<Playlist>;
  /** 删除歌单（内置歌单不可删除） */
  delete(id: number): Promise<void>;
  /** 批量添加歌曲到歌单（类型不兼容或已存在的歌曲计入 skipped） */
  addSongs(playlistId: number, songIds: number[]): Promise<AddSongsResult>;
  /** 批量移除歌单中的歌曲 */
  removeSongs(playlistId: number, songIds: number[]): Promise<void>;
  /** 重排序歌单中的歌曲（songIds 长度必须等于歌单内现有歌曲数） */
  reorder(playlistId: number, songIds: number[]): Promise<void>;
  /** 原子替换普通歌单成员及顺序；空数组清空，重复/无效 ID 或内置歌单拒绝，失败回滚。 */
  replaceSongs(playlistId: number, songIds: number[]): Promise<void>;
}

export interface SongloftComm {
  /** 发送单向消息到另一个插件（Promise 在投递完成时 resolve） */
  send(to: string, action: string, payload: unknown): Promise<void>;
  /** RPC 调用另一个插件并等待响应 */
  call(to: string, action: string, payload: unknown, timeoutMs?: number): Promise<unknown>;
  /** 注册消息处理器（handler 可返回值或 Promise，框架自动 await） */
  onMessage(action: string, handler: (payload: unknown, from: string) => unknown | Promise<unknown>): void;
}

export interface SongloftPlugin {
  /** 获取插件的 JWT Token（用于访问宿主 API） */
  getToken(): Promise<string>;
  /** 获取宿主服务的基础 URL */
  getHostUrl(): Promise<string>;
  /**
   * 获取文件的可访问 URL（含 access_token）。
   * 路径规则同 ServeFileDirective.filePath。
   * 返回的 URL 可直接用于 <audio src="..."> 等场景。
   */
  getFileUrl(filePath: string): Promise<string>;
  /** 获取本机局域网可达的 IPv4 地址列表（排除回环、Docker 虚拟网桥等） */
  getNetworkAddresses(): Promise<string[]>;
}

// ===== 子 JS 环境（songloft.jsenv） =====

/** 子 env 内通过 __go_send 抛出的事件 */
export interface SongloftJSEnvEvent {
  /** 事件名（lx.send 的 eventName） */
  name: string;
  /** 事件 payload，已 JSON.stringify */
  data: string;
}

/** execute / executeWait 的返回值 */
export interface SongloftJSEnvResult {
  /** 最后表达式 toString 的结果 */
  result: string;
  /** 本次执行收集到的事件 */
  events: SongloftJSEnvEvent[];
  /** 执行错误（脚本抛异常 / 超时 / env 不存在等）；正常时为空字符串 */
  error?: string;
}

/** 给 executeParallel 用的单次调用描述 */
export interface SongloftJSEnvCall {
  /** plugin-local env 名（不能含 :: 或 /） */
  name: string;
  /** 待执行 JS 代码 */
  code: string;
  /** 超时（毫秒），默认 30000 */
  timeoutMs?: number;
  /** 等待哪些事件名（命中任一即返回），空数组等价于 execute */
  waitEvents?: string[];
}

/** executeParallel 的返回值；successIndex < 0 表示全部失败 */
export interface SongloftJSEnvParallelResult {
  successIndex: number;
  result?: SongloftJSEnvResult;
  errors: string[];
}

/**
 * 子 JS 环境管理 API。
 * 每个子 env 是独立的 QuickJS VM，与父插件的全局对象完全隔离。
 * 跨 env 真并行（同 env 串行）。
 *
 * 已知约束：
 * - 子 env 默认无 songloft.* 桥接（只用于跑用户脚本，无需访问 storage 等）；
 *   fetch / setTimeout / Buffer / crypto / zlib 都自动可用，fetch 是真异步。
 * - 子 env 没有专用 timer goroutine：setTimeout/setInterval 仅在 executeWait
 *   的 polling loop 内被驱动（够用于 dispatch 流程，不适合 setInterval 后台任务）。
 * - 插件停止/重载时，所有子 env 会按 pluginID 自动回收（DestroyPluginEnvs）。
 *
 * 所有方法都返回 Promise；调用方必须 await。
 */
export interface SongloftJSEnv {
  /** 创建子 JS 环境；name 是 plugin-local，重名时 reject */
  create(name: string, initCode?: string): Promise<string>;
  /** 同步 eval（无 wait），适合纯计算或代码注入 */
  execute(name: string, code: string, timeoutMs?: number): Promise<SongloftJSEnvResult>;
  /** eval + 驱动 Promise/setTimeout 直到 waitEvents 之一到达或超时 */
  executeWait(name: string, code: string, timeoutMs: number, waitEvents: string[]): Promise<SongloftJSEnvResult>;
  /** 多 env 并行竞速；首个非 error 胜出，successIndex<0 表示全部失败 */
  executeParallel(calls: SongloftJSEnvCall[], maxConcurrent?: number): Promise<SongloftJSEnvParallelResult>;
  /** 销毁子 env，best-effort（不存在不报错） */
  destroy(name: string): Promise<void>;
  /** 列出本插件所有子 env（plugin-local name） */
  list(): Promise<string[]>;
}

// ===== 文件系统（songloft.fs） =====

export interface FsStatResult {
  size: number;
  modTime: number;
  isDir: boolean;
}

export interface FsDirEntry {
  name: string;
  isDir: boolean;
}

/** MP3 的 ID3v2 文本字段。至少提供一个非空字段，省略的字段保留原值。 */
export interface FsAudioTagPatch {
  title?: string;
  album?: string;
  /** 发行商，写入标准 TPUB 帧。 */
  publisher?: string;
}

export type FsAudioTagMoveResult =
  | { state: 'moved'; path: string; scanReadyAt: string }
  | { state: 'source_retained'; path: string; sourcePath: string; scanReadyAt?: string; detail: string }
  | {
    state: 'invalid_request' | 'already_indexed' | 'target_exists' | 'source_not_found' |
      'unsupported' | 'source_changed' | 'scan_in_progress' | 'error';
    detail: string;
  };

/**
 * 按路径授权的文件系统 API。
 *
 * 相对路径需要 `fs`，`music://` 路径需要 `fs:music`，
 * 清单中已授权目录的绝对路径需要 `fs:external`。
 *
 * 所有方法都返回 Promise；调用方必须 await。
 */
export interface SongloftFS {
  /** 文本和 Base64 均限制为 10 MiB 原始文件大小。 */
  readFile(path: string, options?: { encoding?: 'utf8' | 'base64' }): Promise<string>;
  /** 写入的原始数据最多 10 MiB，以解码后的字节数计。 */
  writeFile(path: string, data: string, options?: { encoding?: 'utf8' | 'base64' }): Promise<void>;
  /** 限制追加后的文件总大小为 10 MiB。 */
  appendFile(path: string, data: string, options?: { encoding?: 'utf8' | 'base64' }): Promise<void>;
  /**
   * 写入未入库的 MP3 标签并移动文件。需要 fs:music，两个路径均为 music:// 路径。
   * 目标目录须已存在，目标文件名须可用。批量操作完成后，在最晚的 scanReadyAt（UTC）
   * 之后发起增量扫描。source_retained 表示目标已发布，源文件仍需处理。
   */
  writeAudioTags(path: string, tags: FsAudioTagPatch, options: { targetPath: string }): Promise<FsAudioTagMoveResult>;
  readdir(path: string): Promise<FsDirEntry[]>;
  unlink(path: string): Promise<void>;
  exists(path: string): Promise<boolean>;
  mkdir(path: string, options?: { recursive?: boolean }): Promise<void>;
  stat(path: string): Promise<FsStatResult>;
  rename(oldPath: string, newPath: string): Promise<void>;
}

// ===== 外部命令 / 可执行文件管理（songloft.command） =====

export interface CommandExecResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

export interface CommandStreamResult {
  exitCode: number;
  stderr: string;
  /** 退出错误文本；正常退出为空串或缺省。 */
  error?: string;
}

/** A child process with bounded, pull-based stdout and piped stdin. */
export interface CommandStreamProcess {
  processId: string;
  pid: number;
  /** Write one binary chunk. A single write is limited to 64 KiB. */
  write(data: Uint8Array): Promise<void>;
  /** Signal EOF to the child process. */
  closeStdin(): Promise<void>;
  /** Read at most 16 KiB. null means stdout reached EOF. Calls are serialized; use one read loop. */
  readStdout(): Promise<Uint8Array | null>;
  /** Drain stdout to EOF first, then wait for exit status and the bounded stderr tail. */
  wait(): Promise<CommandStreamResult>;
  /** Cancel the process and close its pipes. */
  stop(): Promise<void>;
  /** Stop if still running and release the process handle. */
  close(): Promise<void>;
}

/**
 * 外部命令与可执行文件管理 API。
 *
 * - exec: 一次性运行命令并等待结束（最长 300s）
 * - start/stop/isRunning: 后台进程生命周期管理
 * - spawn: 通过有界二进制管道和长时间运行的子进程交互
 * - download/deleteBin/listBin/exists: 插件 bin/ 目录文件管理
 *
 * program 解析顺序：插件 bin/ 目录 → 系统 PATH。
 * 所有方法都返回 Promise；调用方必须 await。
 */
export interface SongloftCommand {
  exec(program: string, args?: string[], options?: {
    timeout?: number; stdin?: string; env?: Record<string, string>;
  }): Promise<CommandExecResult>;
  start(name: string, program: string, args?: string[], options?: {
    env?: Record<string, string>;
  }): Promise<{ pid: number }>;
  /**
   * Start a piped child process. **Only executables inside the plugin `bin/` directory are
   * accepted** (no PATH lookup and no absolute paths), so a plugin cannot accidentally run a
   * same-named system binary. Note that `command.exec` / `command.start` still resolve PATH,
   * and `command.download` can place any executable into `bin/`.
   * At most four running stream processes per plugin; exited ones no longer consume the quota.
   * At most eight readStdout()/wait() calls may be in flight; extra calls fail fast.
   * For FFmpeg transcoding use {@link SongloftTranscode.openStream} instead of spawning FFmpeg.
   */
  spawn(program: string, args?: string[], options?: {
    env?: Record<string, string>;
  }): Promise<CommandStreamProcess>;
  stop(name: string): Promise<void>;
  isRunning(name: string): Promise<boolean>;
  download(url: string, filename: string, options?: {
    extract?: 'tgz';
    extractTarget?: string;
  }): Promise<void>;
  deleteBin(filename: string): Promise<void>;
  listBin(): Promise<string[]>;
  exists(filename: string): Promise<boolean>;
}

// ===== 播放事件（songloft.events） =====

/** 播放事件中的歌曲信息 */
export interface PlayEventSong {
  id: number;
  title: string;
  artist: string;
}

/** 播放事件数据 */
export interface PlayEvent {
  type: 'play' | 'finish' | 'skip';
  song: PlayEventSong;
  /** 调用来源标识，如 "songloft-player"（官方客户端）、"miot"（小爱音箱插件）等 */
  source: string;
  /** Unix 毫秒时间戳 */
  timestamp: number;
}

/** One committed playlist membership change. Requires playlists.read. */
export interface PlaylistSongsChangeEvent {
  playlistId: number;
  songId: number;
  type: 'add' | 'remove';
  /** Unix milliseconds at commit notification time. */
  timestamp: number;
  /** Metadata snapshot, also available after orphan song cleanup. */
  song: { id: number; title: string; artist: string };
}

/**
 * 事件订阅 API。
 *
 * 插件通过 `songloft.events.onPlayEvent(fn)` 动态订阅播放事件，
 * 通过 `songloft.events.offPlayEvent()` 取消订阅。
 * 可在任意时刻调用（onInit、onHTTPRequest、定时器回调等），
 * 支持设置页面的开关场景。
 *
 * 未订阅的插件不会收到广播。空闲驱逐保留订阅并在下一次事件时唤醒插件；
 * 在 onInit 中恢复处理器。主动取消或禁用插件会移除订阅。
 */
export interface SongloftEvents {
  /** 订阅播放事件 */
  onPlayEvent(handler: (event: PlayEvent) => void | Promise<void>): void;
  /** 取消订阅播放事件 */
  offPlayEvent(): void;
  /** Subscribe to committed add/remove operations (including Favorites, ID 1).
   * Requires playlists.read. One handler per plugin; registration replaces it.
   * Best-effort live delivery, without replay. Reorders emit no event.
   */
  onPlaylistSongsChange(handler: (event: PlaylistSongsChangeEvent) => void | Promise<void>): Promise<void>;
  /** Unsubscribe from playlist membership changes. */
  offPlaylistSongsChange(): Promise<void>;
}

/**
 * 歌词提供者注册（songloft.lyrics）。
 *
 * 插件通过 `songloft.lyrics.registerProvider()` 声明自己是歌词提供者，
 * 之后宿主在歌曲没有歌词时会通过 InvokeHTTP 调用插件的 `/lyric-search` 端点。
 * 插件需自行实现该 HTTP 路由。
 */
export interface SongloftLyrics {
  /** 注册当前插件为歌词提供者 */
  registerProvider(): void;
  /** 取消注册 */
  unregisterProvider(): void;
}

/**
 * 封面提供者注册（songloft.covers）。
 *
 * 插件通过 `songloft.covers.registerProvider()` 声明自己是封面提供者，
 * 之后宿主在歌曲没有封面时会通过 InvokeHTTP 调用插件的 `/cover-search` 端点。
 * 插件需自行实现该 HTTP 路由，返回 JSON `{"cover_url": "https://..."}`.
 */
export interface SongloftCovers {
  /** 注册当前插件为封面提供者 */
  registerProvider(): void;
  /** 取消注册 */
  unregisterProvider(): void;
}

// ===== 网络 socket（songloft.net） =====

/** UDP socket 绑定结果 */
export interface UDPBindResult {
  socketId: string;
  localAddr: string;
}

/** UDP 数据接收事件（Go 侧 readLoop 推送） */
export interface NetDataEvent {
  socketId: string;
  /** base64 编码的原始数据 */
  data: string;
  /** 发送方地址 "ip:port" */
  remoteAddr: string;
  /** 本机接收地址（组播时为组地址）；平台不支持时缺省。多网卡应答需要它判断报文从哪张网卡进来 */
  localAddr?: string;
  /** 接收网卡索引；平台不支持时缺省 */
  ifIndex?: number;
  /** 本 socket 累计因宿主事件队列满而丢弃的数据报数（UDP 无法反压，只能丢弃但必须可见） */
  dropped?: number;
}

/** tcpConnect 的可选参数 */
export interface TCPConnectOptions {
  /** 连接超时（毫秒），默认 10000，上限 60000 */
  timeout?: number;
}

/** TCPSocket.send 的可选参数 */
export interface TCPSendOptions {
  /** 慢客户端写超时（毫秒），0 或省略 = 不超时，上限 60000。fanout 场景必须能放弃卡住的客户端 */
  writeTimeoutMs?: number;
  /** data 已是 base64 字符串时置 true，跳过 SDK 侧 btoa —— 多音箱 fanout 复用同一份编码结果 */
  base64?: boolean;
}

/** TCPSocket.onClose 回调参数 */
export interface TCPCloseEvent {
  socketId: string;
  /** 因宿主事件队列持续满而放弃投递的入站字节数；正常为 0 */
  dropped?: number;
}

/** 连接被拒绝事件（每插件连接配额已满） */
export interface TCPRejectedEvent {
  listenerId: string;
  remoteAddr: string;
  reason: string;
  limit: number;
  /** 该 listener 累计被拒连接数 */
  rejected: number;
}

/** songloft.net.interfaces() 返回的本机网卡 */
export interface NetworkInterface {
  name: string;
  index: number;
  mtu: number;
  up: boolean;
  loopback: boolean;
  multicast: boolean;
  /** CIDR 形式，如 "192.168.1.10/24" */
  addresses: string[];
}

/**
 * 出站 TCP 连接句柄，由 {@link SongloftNet.tcpConnect} 返回。
 *
 * 数据接收复用 UDP 的推送模式：Go 侧 readLoop goroutine 读到数据后，
 * 通过 runtime host event 队列异步推送到 onData 回调。
 *
 * 编码（与 UDP 一致，二进制安全）：send 传原始字符串（SDK 内部 btoa），
 * onData 收到 base64 字符串，需 atob 解码。TCP 是字节流，一次读取可能在
 * 多字节 UTF-8 字符中间截断——务必累积 atob 后的原始字节、跨 chunk 拼接
 * 后再按需 UTF-8 解码，切勿对单个 chunk 直接当完整文本处理。
 */
export interface TCPSocket {
  /** socket 唯一 ID */
  socketId: string;
  /** 本地地址 "ip:port" */
  localAddr: string;
  /** 远端地址 "ip:port" */
  remoteAddr: string;
  /**
   * 发送数据。字符串按字节串处理（每字符码点 0-255），Uint8Array 按原始字节处理，宿主会做 base64 编码；
   * 发送含非 ASCII 的 UTF-8 文本请先转字节串：`unescape(encodeURIComponent(text))`。
   * 单次上限 1 MiB；socket 已关闭时抛错。
   */
  send(data: string | Uint8Array, options?: TCPSendOptions): Promise<void>;
  /** 注册数据接收回调（推送模式）。data 为 base64 编码的原始字节，用 atob() 解码。 */
  onData(handler: (data: string) => void | Promise<void>): void;
  /**
   * 注册连接关闭回调（对端关闭或读错误时触发，主动 close() 不触发）。
   * event.dropped 是宿主因事件队列持续满而放弃的入站字节数（正常为 0）。
   */
  onClose(handler: (event: TCPCloseEvent) => void | Promise<void>): void;
  /** 主动关闭连接（幂等，自动清理回调）。 */
  close(): Promise<void>;
}

/** Inbound IPv4 TCP listener bound to a private, loopback, or link-local address. */
export interface TCPListener {
  listenerId: string;
  /** Bound address, including the assigned port when port 0 was requested. */
  localAddr: string;
  /** Register the accepted-connection callback. Install socket handlers before awaiting. */
  onConnection(handler: (socket: TCPSocket) => void | Promise<void>): void;
  /** Called when the listener stops unexpectedly. */
  onClose(handler: (error: string) => void | Promise<void>): void;
  /** 连接配额已满时宿主拒绝新连接并推送该事件（否则插件只能看到客户端连不上）。 */
  onConnectionRejected(handler: (event: TCPRejectedEvent) => void | Promise<void>): void;
  /** Close the listener and all sockets it accepted. */
  close(): Promise<void>;
}

/** HTTP headers arrive before the body. Values preserve repeated headers. */
export interface HTTPStreamResponse {
  status: number;
  headers: Record<string, string[]>;
}

/** Pull-based byte reader. Needs net permission; the host closes it on unload. */
export interface HTTPStream {
  response: Promise<HTTPStreamResponse>;
  /** Read at most 16 KiB. null means EOF; only one read may be pending. */
  read(): Promise<Uint8Array | null>;
  /** Idempotent; aborts connection setup and pending reads as well as the body. */
  cancel(): Promise<void>;
}

export interface HTTPStreamOptions {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  /** Total connection and body deadline, 100–30000 ms, default 30000. */
  timeoutMs?: number;
}

/** httpServe 的可选参数 */
export interface HTTPServeOptions {
  /** 并发连接上限，默认 8，上限 16；超限连接被拒并推 http_conn_rejected */
  maxConnections?: number;
  /** keep-alive 空闲超时（毫秒），默认 30000 */
  idleTimeoutMs?: number;
  /** 单次响应体写超时（毫秒），默认 10000；慢客户端超时会抛错，插件可丢帧或断开 */
  writeTimeoutMs?: number;
  /** 插件迟迟不 respond() 时的兜底超时（毫秒），默认 30000；超时宿主返回 504 */
  responseTimeoutMs?: number;
}

/** 交给插件处理的入站 HTTP 请求 */
export interface HTTPServerRequest {
  requestId: string;
  method: string;
  path: string;
  query: string;
  headers: Record<string, string>;
  remoteAddr: string;
  /** 请求体（上限 64 KiB）；无请求体时为 null */
  body: Uint8Array | null;
  /** 写状态行与响应头，只能调用一次 */
  respond(response?: { status?: number; headers?: Record<string, string> }): Promise<void>;
  /**
   * 写一块响应体（宿主自动 chunked；HEAD 不写 body）。必须先 respond()。
   * 慢客户端会阻塞（背压），写超时后抛错。options.base64 为 true 时 data 必须是 base64 字符串。
   */
  write(data: string | Uint8Array, options?: { base64?: boolean }): Promise<void>;
  /** 结束响应 */
  end(): Promise<void>;
  /** 强制中止响应 */
  abort(): Promise<void>;
}

/** 入站 HTTP/1.1 服务句柄 */
export interface HTTPServer {
  serverId: string;
  /** 实际绑定地址（端口传 0 时为分配到的端口） */
  localAddr: string;
  /** 注册请求回调；也可在 httpServe 的第二个参数里直接传 */
  onRequest(handler: (request: HTTPServerRequest) => void | Promise<void>): void;
  /** 服务异常停止时触发 */
  onClose(handler: (error: string) => void | Promise<void>): void;
  /** 连接数超限被拒时触发 */
  onConnectionRejected(handler: (event: {
    serverId: string; remoteAddr: string; reason: string; limit: number;
  }) => void | Promise<void>): void;
  /** 关闭服务并结束所有进行中的请求 */
  close(): Promise<void>;
}

// ===== 宿主转码（songloft.transcode） =====

/**
 * 转码流的输入/输出声明。三者都在宿主白名单内：未知取值直接报错，未知字段被忽略
 * （不会透传给 FFmpeg）。插件拿不到任意 FFmpeg 参数。
 */
export interface TranscodeOptions {
  input?: {
    /** auto | mpegts | adts | mp3 | wav | flac | ogg；默认 auto（FFmpeg 自行探测） */
    format?: string;
    /** aac | mp3 | opus | flac | pcm_s16le | pcm_s24le；省略 = 自动识别 */
    codec?: string;
  };
  output?: {
    /** mp3-128k | mp3-192k | mp3-320k；默认 mp3-192k */
    preset?: string;
  };
}

export interface TranscodeResult {
  exitCode: number;
  /** FFmpeg stderr 尾部（最多 64 KiB），用于诊断缺编码器 / 输入不可解码 */
  stderr: string;
  error: string;
}

/** 一条带背压的宿主转码流 */
export interface TranscodeStream {
  streamId: string;
  /** 宿主支持的输出预设列表 */
  presets: string[];
  /**
   * 送入一块输入（≤ 64 KiB）。FFmpeg 消费不过来时阻塞（背压）。
   * 默认必须传 Uint8Array；options.base64 为 true 时改传 base64 字符串
   * （TCP onData 拿到的 base64 可原样转发）。两者混用会在运行时抛错。
   */
  write(data: Uint8Array | string, options?: { base64?: boolean }): Promise<void>;
  /**
   * 读一块输出（≤ 16 KiB）；输出 flush 完返回 null。
   * options.base64 为 true 时返回 base64 字符串，可直接转发给 HTTP / TCP 写调用。
   */
  read(options?: { base64?: boolean }): Promise<Uint8Array | string | null>;
  /** 声明输入 EOF，之后继续 read() 直到 null */
  closeInput(): Promise<void>;
  /** 取退出码与 stderr 尾部；必须在 cancel() 之前调用 */
  result(): Promise<TranscodeResult>;
  /** 立即终止 FFmpeg 并释放预算（幂等） */
  cancel(): Promise<void>;
}

/** 宿主管理的流式音频转码（需要 `transcode` 权限） */
export interface SongloftTranscode {
  /**
   * 打开一条转码流。FFmpeg 路径、命令参数与并发预算由宿主统一管理。
   * 输出固定为 libmp3lame CBR + 48 kHz 立体声 + 关 Xing/ID3 头 + 逐包 flush。
   * 每插件最多 2 条并发流，并与宿主自身的转码流共享全局 4 个槽位（满了直接报错，不排队）。
   * 要求宿主配置了外部 FFmpeg 可执行文件（iOS Bundle 的原生 FFmpeg 不可用）。
   */
  openStream(options?: TranscodeOptions): Promise<TranscodeStream>;
}

/**
 * 网络 socket 与 HTTP 流式 API（UDP + TCP）。
 *
 * UDP 典型用途：SSDP 设备发现（DLNA/UPnP）、mDNS、自定义 UDP 协议。
 * TCP 典型用途：控制本机守护进程（如 MPD 6600 端口的 idle 事件推送）。
 * 数据接收采用推送模式：Go 侧 readLoop goroutine 读取数据后，
 * 通过 runtime host event 队列异步推送到 JS 回调。回调会在当前
 * JS 事件循环中被分发，因此 HTTP handler 正在 await setTimeout/fetch
 * 时也可以收到数据。
 *
 * 安全限制：
 * - 每插件最多 8 个 UDP socket；TCP 连接（出站 + 入站）8 个，listener 单独 4 个且不占连接名额
 * - TCP 出站连接仅允许私有 / 回环 / 链路本地地址
 * - TCP listener 与 HTTP 服务只能绑定具体的私有 / 回环 / 链路本地 IPv4 地址，且需要 `net:listen` 权限
 * - 入站 TCP 数据带背压：宿主事件队列满时停止读 socket（TCP 窗口反压上游），不会丢字节；
 *   连续 30 秒投递不进则关闭连接，onClose 的 event.dropped 给出被放弃的字节数
 * - 插件卸载/休眠时自动关闭所有 socket、listener 与 HTTP 服务
 * - 需要 `net` 权限（入站服务另需 `net:listen`）
 *
 * UDP/TCP 方法返回 Promise；HTTP 流式请求立即返回可取消句柄。
 */
export interface SongloftNet {
  /** Optional on older hosts. HTTP(S), up to 8 live requests per plugin.
   * Uses fetch TLS/redirect rules and a 64 MiB response limit. No automatic SSE
   * parsing or reconnect. Cancel the handle in finally when stopping early.
   */
  httpStream?(url: string, options?: HTTPStreamOptions): HTTPStream;
  /**
   * 创建并绑定 UDP socket。
   * @param options.address 绑定地址，如 ":0"（随机端口）或 "0.0.0.0:1900"
   * @param options.reuseAddress 启用 SO_REUSEADDR（默认 false）。用于共享 SSDP 多播端口；已存在的 socket 也须允许复用，旧宿主会忽略此选项。
   * @param options.reusePort 额外启用 SO_REUSEPORT（Windows 忽略）。mDNS 需要与同机 avahi / Bonjour 共存 5353 端口。
   */
  udpBind(options?: { address?: string; reuseAddress?: boolean; reusePort?: boolean }): Promise<UDPBindResult>;
  /**
   * 发送 UDP 数据。data 为原始字符串（JS 侧自动 btoa 编码传输）。
   * @param addr 目标地址 "host:port"，如 "239.255.255.250:1900"
   * @param interfaceAddress 可选的本机 IPv4 地址，用于选择发送网卡
   * @param options.ttl IP TTL（0 或省略沿用系统默认；mDNS 建议 255，SSDP 建议 4）
   */
  udpSend(socketId: string, data: string, addr: string, interfaceAddress?: string, options?: { ttl?: number }): Promise<void>;
  /** 只读枚举本机网卡；入站监听与组播都应先枚举再选，不要让用户手填 IP。 */
  interfaces(): Promise<NetworkInterface[]>;
  /** 加入 UDP 多播组。未指定地址时加入所有可用网络接口。 */
  udpJoinMulticast(socketId: string, group: string, interfaceAddress?: string): Promise<void>;
  /** 离开 UDP 多播组。未指定地址时离开已加入的所有接口。 */
  udpLeaveMulticast(socketId: string, group: string, interfaceAddress?: string): Promise<void>;
  /** 获取 socket 的本地绑定地址 */
  udpGetLocalAddr(socketId: string): Promise<{ localAddr: string }>;
  /** 关闭 UDP socket（自动清理回调） */
  udpClose(socketId: string): Promise<void>;
  /**
   * 注册数据接收回调（推送模式）。
   * Go 侧 readLoop 收到 UDP 包后自动调用注册的 handler；handler 的
   * Promise 不会阻塞宿主继续分发其他事件，异步错误会写入插件日志。
   * event.data 为 base64 编码，使用 atob() 解码为原始字符串。
   */
  onData(socketId: string, handler: (event: NetDataEvent) => void | Promise<void>): void;
  /**
   * 建立出站 TCP 连接，返回带 send/onData/onClose/close 的 socket 句柄。
   * 仅允许连接私有 / 回环 / 链路本地地址。
   *
   * MPD idle 典型用法（onData 收到 base64，累积字节后按行解码）：
   * ```ts
   * let buf = "";
   * const sock = await songloft.net.tcpConnect("127.0.0.1", 6600, { timeout: 5000 });
   * sock.onData((b64) => {
   *   buf += atob(b64);                 // 累积原始字节，避免跨 chunk 截断
   *   let i;
   *   while ((i = buf.indexOf("\n")) >= 0) {
   *     const line = decodeURIComponent(escape(buf.slice(0, i))); // 字节 → UTF-8 文本
   *     buf = buf.slice(i + 1);
   *     // ...解析 MPD key: value 行...
   *   }
   * });
   * sock.onClose(() => { ...重连... });
   * await sock.send("idle player mixer\n");
   * ```
   */
  tcpConnect(host: string, port: number, options?: TCPConnectOptions): Promise<TCPSocket>;
  /**
   * Listen on a concrete private, loopback, or link-local IPv4 address.
   * Connections (outbound + inbound) share an eight-resource per-plugin quota; listeners
   * have their own quota of four and do not consume connection slots.
   * Requires the `net:listen` permission (not covered by `net`).
   */
  tcpListen(address: string, onConnection: (socket: TCPSocket) => void | Promise<void>): Promise<TCPListener>;
  /**
   * 在受限地址上开一个入站 HTTP/1.1 服务（需要 `net:listen` 权限）。
   *
   * 宿主用标准库解析请求并负责 chunked 传输、HEAD（不写 body）、keep-alive 与超时；
   * 插件只需 respond() → write()* → end()，不必自己解析请求或手写 chunked。
   * 典型用途：音箱拉流、局域网接收端控制。
   */
  httpServe(
    address: string,
    onRequest?: (request: HTTPServerRequest) => void | Promise<void>,
    options?: HTTPServeOptions,
  ): Promise<HTTPServer>;
}

export interface Songloft {
  log: SongloftLog;
  storage: SongloftStorage;
  persistentStorage: SongloftPersistentStorage;
  songs: SongloftSongs;
  playlists: SongloftPlaylists;
  tags: SongloftTags;
  comm: SongloftComm;
  plugin: SongloftPlugin;
  jsenv: SongloftJSEnv;
  command: SongloftCommand;
  fs: SongloftFS;
  events: SongloftEvents;
  lyrics: SongloftLyrics;
  covers: SongloftCovers;
  /** Register this plugin's host-only media player provider on supported hosts. */
  mediaPlayers?: {
    registerProvider(options?: { protocol_version: 2 }): Promise<void>;
    /** Invalidate the shared snapshot after an external change. Older hosts poll. */
    notifyChanged?(deviceId?: string): Promise<void>;
  };
  net: SongloftNet;
  /** 宿主管理的流式音频转码（需要 `transcode` 权限） */
  transcode: SongloftTranscode;
}

export interface SongloftCryptoBuffer {
  _hex: string;
  toString(format?: string): string;
  length?: number;
}

export type SongloftCryptoInput = string | SongloftCryptoBuffer;

export interface SongloftCrypto {
  /** MD5 哈希，输入 UTF-8 字符串，返回 hex 字符串 */
  md5(str: string): string;
  /** SHA1 哈希，输入 UTF-8 字符串，返回 hex 字符串 */
  sha1(str: string): string;
  /** SHA256 哈希，输入任意二进制 Buffer-like 数据，返回 Buffer-like 结果 */
  sha256Bytes(buffer: SongloftCryptoInput): SongloftCryptoBuffer;
  /** RC4 流加密/解密，默认 toString("base64") */
  rc4(key: SongloftCryptoInput, data: SongloftCryptoInput): SongloftCryptoBuffer;
  /** AES 加密，支持 CBC/ECB + PKCS7 padding，默认 toString("base64") */
  aesEncrypt(buffer: SongloftCryptoInput, mode: 'cbc' | 'ecb' | string, key: SongloftCryptoInput, iv?: SongloftCryptoInput): SongloftCryptoBuffer;
  /** AES 解密，支持 CBC/ECB + PKCS7 unpadding；字符串密文默认按 base64 解析 */
  aesDecrypt(buffer: SongloftCryptoInput, mode: 'cbc' | 'ecb' | string, key: SongloftCryptoInput, iv?: SongloftCryptoInput): SongloftCryptoBuffer;
  /** RSA 公钥加密 (PKCS1v15)，默认 toString("base64") */
  rsaEncrypt(buffer: SongloftCryptoInput, publicKeyPEM: string): SongloftCryptoBuffer;
  /** 生成随机字节，默认 toString("hex") */
  randomBytes(size: number): SongloftCryptoBuffer & { length: number };
}

// ===== 全局声明 =====

declare global {
  /** Songloft 插件专属 API 命名空间 */
  const songloft: Songloft;

  /** 插件生命周期：初始化（可返回 Promise，框架会 await） */
  function onInit(): void | Promise<void>;
  /** 插件生命周期：销毁（可返回 Promise，框架会 await） */
  function onDeinit(): void | Promise<void>;
  /**
   * 插件 HTTP 路由处理器。
   * 实现可以是 async function；框架的事件循环会等待返回的 Promise settle 后
   * 再把响应序列化为 HTTP 应答。
   */
  function onHTTPRequest(req: HTTPRequest): HTTPResponse | Promise<HTTPResponse>;
  /**
   * 插件入站 WebSocket 处理器。
   *
   * 当客户端连接 `/api/v1/jsplugin/{entryPath}/...` 并发起 WebSocket upgrade 时调用。
   * 插件需声明 `"websocket"` 权限。handler 应注册 message/close/error 回调后返回，
   * 长连接生命周期由宿主托管。message/close 回调通过 runtime host event 队列分发，
   * 可以在同一插件的其他 async handler await 期间继续到达。
   */
  function onWebSocket(req: WebSocketRequest, socket: InboundWebSocket): void | Promise<void>;
  /**
   * 播放事件回调（通过 songloft.events.onPlayEvent 注册后生效）。
   * 客户端播放完一首歌后由后端广播调用。
   */
  function onPlayEvent(event: PlayEvent): void | Promise<void>;

  // 由 polyfill 注入的标准全局 API（与浏览器/Node 对齐）。
  // fetch 是真异步（Go 侧 goroutine 跑 HTTP，JS 侧通过原生 Promise 等待）。
  function fetch(input: string, init?: RequestInit): Promise<Response>;
  function setTimeout(fn: () => void, ms: number): number;
  function clearTimeout(id: number): void;
  function setInterval(fn: () => void, ms: number): number;
  function clearInterval(id: number): void;

  /** QuickJS 运行时注入的轻量 crypto 工具；与 DOM Crypto 接口做声明合并。 */
  interface Crypto extends SongloftCrypto {}

  // ===== Go 桥接函数（由 QuickJS 运行时注入） =====
  // 注意：__go_fetch_sync 已移除；HTTP 请求统一通过 fetch（真异步）。

  /** 当前时间戳（毫秒） */
  function __go_now_ms(): number;

  /** Buffer.from 桥接: 将 data 按 encoding(utf8/base64/hex/latin1) 转为 hex 内部表示 */
  function __go_buffer_from(data: string, encoding: string): string;

  /** Buffer.toString 桥接: 将 hex 内部表示转为指定编码(utf8/base64/hex/latin1)字符串 */
  function __go_buffer_to_string(dataHex: string, encoding: string): string;

  /** MD5 哈希，输入 UTF-8 字符串，返回 hex 字符串 */
  function __go_crypto_md5(str: string): string;

  /** SHA256 哈希，输入 UTF-8 字符串，返回 hex 字符串 */
  function __go_crypto_sha256(str: string): string;

  /** SHA1 哈希，输入 UTF-8 字符串，返回 hex 字符串 */
  function __go_crypto_sha1(str: string): string;

  /** SHA256 哈希，输入任意二进制 hex，返回 hex 字符串 */
  function __go_crypto_sha256_bytes(dataHex: string): string;

  /** RC4 流加密/解密，keyHex/dataHex 输入，返回 hex 字符串 */
  function __go_crypto_rc4(keyHex: string, dataHex: string): string;

  /** 生成随机字节，返回 hex 字符串 */
  function __go_crypto_random_bytes(size: number): string;

  /** AES 加密 (mode: "cbc"|"ecb", PKCS7 padding)，所有参数和返回值均为 hex */
  function __go_crypto_aes_encrypt(dataHex: string, mode: string, keyHex: string, ivHex: string): string;

  /** AES 解密 (mode: "cbc"|"ecb", PKCS7 unpadding)，所有参数和返回值均为 hex */
  function __go_crypto_aes_decrypt(dataHex: string, mode: string, keyHex: string, ivHex: string): string;

  /** RSA 公钥加密 (PKCS1v15)，dataHex 为 hex 数据，keyPEM 为 PEM 格式公钥，返回 hex */
  function __go_crypto_rsa_encrypt(dataHex: string, keyPEM: string): string;

  /** Zlib 解压，输入输出均为 hex */
  function __go_zlib_inflate(dataHex: string): string;

  /** Zlib 压缩，输入输出均为 hex */
  function __go_zlib_deflate(dataHex: string): string;

  /** Raw DEFLATE 解压（无 zlib 头），输入输出均为 hex，用于 ZIP 文件解析 */
  function __go_raw_inflate(dataHex: string): string;
}

export {};
