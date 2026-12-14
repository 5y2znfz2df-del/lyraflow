# 项目结构

> 目标：**核心能力可复用、边界清晰、能单人维护**。
> 一句话原则：歌词解析与渲染是「库」，不是「页面」；页面只负责把库拼起来。

---

## 1. 技术选型与理由

| 决策 | 选择 | 放弃的选项 | 理由 |
| --- | --- | --- | --- |
| 桌面壳 | **Tauri 2** | Electron | 安装包 3–10MB vs 90MB+；Rust 侧能直接做文件/音频；WebView2 系统自带 |
| 前端 | **React 19 + TypeScript** | Vue/Svelte | 生态与可维护性；团队熟悉；不引入状态库（40 行 store 够用） |
| 歌词渲染 | **Canvas 2D** | DOM + `background-clip:text`、SVG mask、WebGL | 逐字裁剪填充需要每帧裁剪；DOM 会触发布局抖动；SVG mask 每帧重建更贵；WebGL 留给 v1.0（文字排版成本高） |
| 构建 | **Vite 8** | Webpack | 冷启动 < 1s；原生 ESM；插件生态够用 |
| 测试 | **Vitest**（线程池） | Jest | 与 Vite 同源；无 babel 配置 |
| 状态 | 自研 40 行 external store + `useSyncExternalStore` | zustand/redux | 核心包零框架依赖，未来移动端可复用 |
| 音频（MVP） | **HTMLAudioElement** | 自建 Rust 解码 | 格式交给系统；seek/音量原生；v0.5 换 Rust 解码 |
| 音频（目标） | Rust：symphonia + cpal | — | 无缝播放、音量归一化、DSD |
| 包管理 | **npm workspaces** | pnpm | 环境已有 npm；workspace 链接足够 |
| 许可 | **MIT** | GPL/Apache | 最大化复用（引擎可被闭源项目使用） |

---

## 2. 目录树

```
lyraflow/
├── LICENSE                        MIT
├── README.md                      项目说明与合规声明
├── package.json                   workspaces + 脚本
├── tsconfig.base.json             共享 TS 配置（strict + noUncheckedIndexedAccess）
├── vitest.config.ts               单元测试（threads 池）
├── docs/
│   ├── 01-product-functions.md    产品功能文档
│   ├── 02-mvp-schedule.md         MVP 排期
│   ├── 03-copyright-compliance.md 版权与歌词合规
│   ├── 04-ui-design-reference.md  界面设计参考
│   ├── 05-project-structure.md    本文件
│   └── 06-lyrics-render-engine.md 核心渲染代码说明
│   └── 07-playback-cinema.md      影院 / 浮空播放页设计说明
├── scripts/
│   └── make-icon.mjs              零依赖生成 512×512 PNG 图标
├── packages/
│   ├── lyrics-core/               歌词解析 + 时间轴（零依赖）
│   │   └── src/
│   │       ├── types.ts           数据模型（LyricLine / LyricWord / LyricFrame）
│   │       ├── time.ts            时间解析/格式化/缓动/clamp
│   │       ├── tokenize.ts        分词（中日按字、拉丁按词）与均分
│   │       ├── timeline.ts        归一化、二分查找、frameAt、偏移/缩放
│   │       ├── parse/lrc.ts       LRC / ESLRC（逐字）/ 纯文本 + 双语合并
│   │       ├── parse/ttml.ts      TTML 子集（p/span/ttm:role）
│   │       ├── parse/ttml-time.ts TTML 时间表达式
│   │       ├── parse/subsonic.ts  OpenSubsonic structuredLyrics
│   │       ├── index.ts           loadLyrics / parseAny 等门面
│   │       ├── lyrics.test.ts     11 条用例
│   │       └── parse.test.ts      6 条用例
│   ├── renderer/                  Canvas 渲染（依赖 lyrics-core）
│   │   └── src/
│   │       ├── layout.ts          逐字测量、auto-fit、可见窗口
│   │       ├── spring.ts          临界阻尼弹簧
│   │       ├── renderer.ts        LyricRenderer（5 模式、辉光、译文）
│   │       ├── index.ts
│   │       └── layout.test.ts     6 条用例
│   ├── theme-kit/                 心象主题（颜色科学 + 调色算法）
│   │   └── src/
│   │       ├── color.ts           HEX/HSL/混色/对比度/WCAG
│   │       ├── palette.ts         generateTheme / themeCssVars / 背景渐变
│   │       └── index.ts
│   └── subsonic-client/           Navidrome / OpenSubsonic 客户端
│       └── src/
│           ├── md5.ts             token 鉴权用的 MD5（无依赖）
│           ├── client.ts          ping/专辑/歌单/搜索/stream/lyrics
│           └── index.ts
└── apps/desktop/                  React 应用 + Tauri 壳
    ├── index.html
    ├── vite.config.ts             alias 指向 packages/src
    ├── tsconfig.json
    ├── package.json
    ├── src/
    │   ├── main.tsx
    │   ├── App.tsx                外壳、路由、主题、键盘、深链
    │   ├── state/store.ts         外部 store + 动作（playTrack/next/queue）
    │   ├── state/library.ts       曲库注册表（演示 / 本地 / 服务器混排）
    │   ├── lib/engine.ts          播放引擎（HTMLAudio + 演示时钟 + Analyser）
    │   ├── lib/importer.ts        本地文件夹导入（浏览器 / Tauri）
    │   ├── lib/subsonic.ts        Navidrome 同步、专辑懒加载、歌词转换
    │   ├── lib/persist.ts         设置持久化（localStorage，含降级）
    │   ├── lib/colors.ts          封面取色 + 主题 JSON 导出
    │   ├── lib/covers.ts          SVG 程序化封面
    │   ├── data/library.ts        演示曲库（8 首 / 3 篇原创歌词）
    │   ├── styles/global.css      设计系统（tokens、玻璃、影院布局、动效）
    │   └── components/
    │       ├── Icons.tsx          内联 SVG 图标
    │       ├── Sidebar.tsx
    │       ├── LibraryView.tsx    海报墙 + 聚焦卡 + 曲目表（TrackList）
    │       ├── PlaylistView.tsx   专辑/歌单详情（服务器专辑懒加载）
    │       ├── NowPlaying.tsx     影院/完整播放页 + 自动隐藏
    │       ├── ProgressBar.tsx    拖拽进度条（直接写 DOM）
    │       ├── SettingsDrawer.tsx 布局/模式/字体/背景/主题/偏移
    │       ├── SourceDialog.tsx   本地导入 / Navidrome 连接
    │       ├── QueueDrawer.tsx    播放队列（重排 / 移除 / 清空）
    │       ├── SearchPalette.tsx  ⌘K 搜索面板
    │       ├── ShortcutsDialog.tsx
    │       ├── LyricsImportDialog.tsx
    │       └── Toast.tsx
    └── src-tauri/
        ├── Cargo.toml
        ├── build.rs
        ├── tauri.conf.json        窗口、CSP、打包（NSIS/MSI）
        ├── capabilities/default.json  权限白名单
        ├── icons/icon.png
        └── src/
            ├── main.rs
            └── lib.rs             scan_library / read_text_file / pick_library_folder
```

---

## 3. 依赖图

```
                 ┌───────────────┐
                 │  lyrics-core  │  零依赖（可跑在 Node / 浏览器 / 移动端）
                 └───────┬───────┘
             ┌───────────┴────────────┐
             ▼                        ▼
      ┌─────────────┐          ┌──────────────────┐
      │  renderer   │          │ subsonic-client   │
      │ (Canvas)    │          │ (fetch + md5)     │
      └──────┬──────┘          └────────┬─────────┘
             │                          │
             ▼                          ▼
      ┌─────────────┐            ┌─────────────┐
      │  theme-kit  │            │   desktop   │  React + Tauri
      └─────────────┘            └─────────────┘
```

约束：

- `lyrics-core` **不得** import DOM 或 React（当前满足，CI 可加 ESLint 规则）。
- `renderer` 只依赖 `lyrics-core`，不依赖应用状态。
- 应用层通过 props 把 `LyricsDocument`、`LyricStyle`、`LyricThemeColors` 注入渲染器。

---

## 4. 数据流

```
用户点歌
   │
   ▼
store.playTrack(id) ──► engine.load(track, url?)      （音频/演示时钟）
   │
   ▼
NowPlaying 挂载
   │  ① loadLyrics(text) → LyricsDocument（lyrics-core）
   │  ② new LyricRenderer(canvas, {mode, style, theme, bpm})
   │  ③ setDocument(doc) → layoutDocument()（measure 一次）
   ▼
requestAnimationFrame 循环
   │  t = engine.time
   │  frame = frameAt(doc, t + offset)      ← 二分查找 + 逐字进度
   │  renderer.render({ t, dt, energy })
   │      ├─ spring.step(dt) → 滚动位置
   │      ├─ 遍历可见行 → paintWords()（裁剪 + 渐变）
   │      └─ 译文 / 进度线 / 光池
   ▼
Canvas 像素
```

单一时钟原则：**音频时间是唯一真相**。UI 的进度显示每 100ms 从 `engine.time` 采样一次；歌词渲染每帧直接读，不做插值（HTMLAudio 的 `currentTime` 精度足够，v0.5 用 Rust 时钟时再引入平滑）。

---

## 5. 关键接口

### 5.1 数据模型（`lyrics-core/types.ts`）

```ts
interface LyricWord { text: string; start: number; end: number; confidence?: number }
interface LyricLine {
  id: string; start: number; end: number; text: string;
  translation?: string; romanization?: string; words: LyricWord[];
  speaker?: string; chorus?: boolean; lang?: string;
}
interface LyricsDocument {
  lines: LyricLine[]; meta: LyricsMeta;
  source: 'lrc' | 'eslrc' | 'ttml' | 'subsonic' | 'manual';
  wordSynced: boolean; synced: boolean;
}
```

### 5.2 门面

```ts
loadLyrics(text, format?) : LyricsDocument     // 自动识别 + 归一化
parseLrc(text, opts?)      : LyricsDocument
parseTtml(text)            : LyricsDocument
loadSubsonicLyrics(entry)  : LyricsDocument
frameAt(doc, time)         : LyricFrame
offsetLyrics(doc, seconds) : LyricsDocument
```

### 5.3 渲染器

```ts
new LyricRenderer(canvas, { mode, style, theme, offset, bpm })
renderer.setDocument(doc)
renderer.setOptions({ mode, style, theme, offset, bpm })
renderer.resize()
renderer.render({ time, dt, playing, energy }) : LyricFrame
renderer.activeIndex(time) : number
renderer.lineIndexAtPoint(y) : number
```

### 5.4 主题

```ts
generateTheme({ lyrics, title, artist, bpm, seed }) : Theme
themeCssVars(theme) : Record<string,string>
themeBackdrop(theme) : string
ensureContrast(fg, bg, target) : string
```

### 5.5 Tauri 命令

| 命令 | 入参 | 出参 | 说明 |
| --- | --- | --- | --- |
| `scan_library` | `dir: string, limit?: number` | `{ root, files[], lyrics_found, truncated }` | 只扫用户指定目录，深度 ≤ 4，扩展名白名单 |
| `read_text_file` | `path: string` | `string` | 读取 LRC/TTML（UTF-8 宽松解码） |
| `pick_library_folder` | — | `string \| null` | 原生选目录 |

权限模型：`capabilities/default.json` 只开 `core:default`、`dialog:default`、`opener:default`；**不**开 `fs:*` 通配，文件访问全部走上面三个命令。

---

## 6. 运行与构建

```bash
# 1. 安装依赖（Node ≥ 20）
npm install

# 2. Web 预览（最快的内循环，浏览器打开 http://127.0.0.1:5273）
npm run dev

# 3. 单元测试 / 类型检查 / 构建
npm test
npm run typecheck
npm run build

# 4. 桌面（需要 Rust 1.77+ 与 MSVC 工具链）
npm run desktop:dev
npm run desktop:build      # 产出 NSIS/MSI 安装包

# 5. 图标（修改图标后）
node scripts/make-icon.mjs
```

深链（便于演示/截图）：`/?view=now&track=t1&play=1`。

---

## 7. 测试策略

| 层级 | 工具 | 现状 | 计划 |
| --- | --- | --- | --- |
| 解析器 | Vitest | 17 条（LRC/ESLRC/TTML/Subsonic/时间格式） | 增加到 40 条，覆盖脏数据 |
| 文件名解析 | Vitest | 4 条（艺人 - 标题 / 音轨号 / 回退） | 加多语言与特殊字符 |
| 时间轴 | Vitest | 二分查找、逐字进度、偏移 | 加 10 万行性能基准 |
| 布局/弹簧 | Vitest | auto-fit、可见窗口、弹簧收敛 | 加多语言字体宽度用例 |
| 渲染 | 手工 + 未来 Playwright 截图 | 未自动化 | v0.2 加「固定时间点截图对比」 |
| Rust | `cargo test` | 未覆盖 | 给 `scan_library` 加临时目录用例 |
| E2E | Playwright（计划） | 无 | 启动 → 进全屏 → 播 3 秒 → 断言画面 |

已知限制：渲染层已通过逻辑单测与无头 Edge 截图验证（`shots/`），Tauri/WebView2 真机仍需复核字体与合成表现。
当前共 27 条单测（`npm test`），覆盖解析、时间轴、布局、弹簧、文件名解析。

---

## 8. 打包与发布

- **Windows**：Tauri bundler → NSIS（currentUser 安装）+ MSI；图标 `icons/icon.png`（512×512），正式发布前用 `npx tauri icon` 生成 `.ico` 全尺寸。
- **签名**：MVP 可先不签名（用户需点「仍要运行」）；正式版用代码签名证书（OV/EV）。
- **体积**：前端 ~300KB gzip，安装包目标 < 12MB。
- **CI**：GitHub Actions（windows-latest）：`npm ci` → `typecheck` → `test` → `build` → `tauri build`（tag 触发上传 Release）。
- **自动更新**：v1.0 引入 `tauri-plugin-updater`，签名密钥离线保存。

---

## 9. 扩展点

| 想做的事 | 改哪里 | 注意 |
| --- | --- | --- |
| 新的歌词格式（如 ASS） | `packages/lyrics-core/src/parse/` 新增解析器 + 在 `loadLyrics` 注册 | 保持 `LyricsDocument` 不变 |
| 新的动画模式 | `packages/renderer/src/renderer.ts` 的 `drawLine` / `paintWords` 分支 + `LYRIC_MODES` | 不要改变行高 |
| WebGL 渲染 | 新增 `packages/renderer-webgl`，实现同一 `LyricRenderer` 接口 | 文本排版仍需 measure |
| 云端 AI 主题 | 替换 `generateTheme` 的实现，保持输入输出 | 需显式用户同意（见 `03`） |
| Rust 音频后端 | `src-tauri` 增加 `audio_*` 命令，前端 `engine` 增加 `AudioBackend` 实现 | 单一时钟原则不变 |
| 插件系统 | 新增 `packages/plugin-host`（沙箱 iframe/worker） | 默认关闭；禁止歌词抓取类插件 |
