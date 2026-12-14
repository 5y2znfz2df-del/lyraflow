# LyraFlow

**沉浸式歌词播放器 · Immersive, lyric-first music player**

以全屏动态歌词为核心，而不是又一个音乐播放器。本地音频优先，支持 Navidrome / OpenSubsonic，
逐字歌词、双语对照、五种歌词动画、由歌词与 BPM 推导的「心象」氛围主题。

Windows 桌面优先（Tauri 2），核心歌词引擎零依赖、可跨端复用。

`MIT` · `Tauri 2` · `React 19` · `TypeScript` · `Canvas 2D`

---

## 它长什么样

![发现 · 海报墙](shots/library.jpg)

| 全屏歌词（逐字 + 双语） | 外观与动画 |
| --- | --- |
| ![全屏歌词](shots/now.jpg) | ![外观与动画](shots/settings.jpg) |

> 截图来自本仓库实际构建（1600×1000，无头 Edge），使用内置的原创演示歌词与程序化封面。
> 仓库不附带任何音频文件：本地 `npm run dev` 后打开
> `http://127.0.0.1:5273/?view=now&track=t1&t=38.8&play=1` 即可进入全屏歌词页（虚拟时钟驱动）。

## 特性

- **歌词引擎**（`packages/lyrics-core`，零依赖）
  - LRC、Enhanced LRC（`<mm:ss.xx>` 逐字）、TTML 子集、OpenSubsonic 结构化歌词
  - 双语合并、行级歌词自动均分逐字（中文按字 / 英文按词）
  - 二分查找时间轴、±3s 偏移、时间轴缩放
- **渲染器**（`packages/renderer`）
  - Canvas 逐字裁剪 + 渐变填充，单帧 < 4ms
  - 五种模式：流光 / 浮名 / 群唱 / 心象 / 素读
  - 弹簧滚动、节拍脉冲、音频能量驱动、DPR 适配
- **心象主题**（`packages/theme-kit`）
  - 由歌词文本、情绪词、BPM 确定性生成深色低饱和配色
  - WCAG 对比度自动校正（`ensureContrast`）
- **界面**
  - 海报墙 / 专辑 / 歌单 / 全屏歌词 / 外观抽屉 / 音源设置
  - 液态玻璃、颗粒噪点、深色低饱和、Apple 扁平化
  - 11 个可调参数：字体、字重、字号、字距、行距、行宽、辉光、译文、偏移、模糊、颗粒
- **音源**
  - 本地文件（只读用户选择的文件）
  - Navidrome / OpenSubsonic（token 鉴权，密码不落盘）
- **桌面**（`apps/desktop/src-tauri`）
  - Tauri 2 壳 + 三个白名单命令（扫描目录 / 读文本 / 选目录）
  - 明确 CSP 与权限模型

## 不做（写进代码与文档的红线）

- 不提供、不内置、不抓取任何音频或版权歌词。
- 不解析 QRC / KRC / YRC 等私有加密格式。
- 不做歌词站自动匹配、不做音频下载、不绕过 DRM。
- 不做社交、评论、公开歌单分享。

详见 [`docs/03-copyright-compliance.md`](docs/03-copyright-compliance.md)。

## 快速开始

```bash
npm install          # Node ≥ 20
npm run dev          # Web 预览：http://127.0.0.1:5273
npm test             # 单元测试（Vitest）
npm run typecheck    # TS 严格模式
npm run build        # 生产构建

# 桌面端（Rust 1.77+ / MSVC）
npm run desktop:dev
npm run desktop:build
```

导入自己的音频：左侧「音源」→ 本地文件 → 选择文件。
导入自己的歌词：全屏页右上「替换歌词」，粘贴或选择 `.lrc` / `.ttml`。

## 仓库结构

| 路径 | 说明 |
| --- | --- |
| `packages/lyrics-core` | 歌词解析 + 时间轴（零依赖，可跨端） |
| `packages/renderer` | Canvas 歌词渲染器与五种动画模式 |
| `packages/theme-kit` | 颜色科学 + 心象主题生成 |
| `packages/subsonic-client` | Navidrome / OpenSubsonic 客户端 |
| `apps/desktop` | React 应用 + Tauri 桌面壳 |
| `docs/` | 产品、排期、合规、设计、结构、渲染六份文档 |

完整说明见 [`docs/05-project-structure.md`](docs/05-project-structure.md)。

## 文档

1. [产品功能文档](docs/01-product-functions.md)
2. [MVP 排期](docs/02-mvp-schedule.md)
3. [版权与歌词合规风险](docs/03-copyright-compliance.md)
4. [界面设计参考](docs/04-ui-design-reference.md)
5. [项目结构](docs/05-project-structure.md)
6. [核心歌词同步渲染代码说明](docs/06-lyrics-render-engine.md)

## 开发状态

`0.1.0` —— 可运行的原型（MVP 骨架）。已完成：歌词引擎与单测、五种渲染模式、海报墙/歌单/全屏页、
外观抽屉、主题算法、本地文件播放、Subsonic 客户端封装、Tauri 壳。
待完成（见 [MVP 排期](docs/02-mvp-schedule.md)）：目录扫描入库、队列、搜索、设置持久化、Rust 音频管线、安装包签名。

## 贡献

见 [`CONTRIBUTING.md`](CONTRIBUTING.md)。**提交 PR 前请确认不包含任何版权歌词、音频或封面素材。**

## 许可

[MIT](LICENSE) © 2026 LyraFlow contributors

第三方依赖许可：React (MIT)、Tauri (MIT/Apache-2.0)、Vite (MIT)、Vitest (MIT) 等。
本项目不打包任何字体文件，歌词使用系统字体渲染。

## 免责声明

LyraFlow 是本地优先的播放器客户端，不提供、不托管、不搜索、不下载任何音频或歌词内容。
用户播放与导入的内容均来自用户自己的设备或用户自行配置的媒体服务器。
用户应确保对所使用内容拥有合法权利。本项目按 MIT 许可「按原样」提供，不对使用行为承担责任。
