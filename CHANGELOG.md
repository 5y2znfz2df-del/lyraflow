# Changelog

本项目遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/) 与语义化版本。

## [0.1.0] - 2026-12-13

首个可运行原型（MVP 骨架）。

### Added

- `@lyraflow/lyrics-core`：LRC / Enhanced LRC（逐字）/ TTML 子集 / OpenSubsonic 结构化歌词解析；
  双语合并、行级歌词均分逐字、二分查找时间轴、偏移与缩放；17 条单元测试。
- `@lyraflow/renderer`：Canvas 2D 歌词渲染器；逐字裁剪 + 渐变填充；五种模式
  （流光 / 浮名 / 群唱 / 心象 / 素读）；弹簧滚动；节拍脉冲；DPR 适配；译文行。
- `@lyraflow/theme-kit`：由歌词文本 / 情绪词 / BPM 确定性生成深色低饱和主题；
  WCAG 对比度校正；CSS 变量与背景渐变输出。
- `@lyraflow/subsonic-client`：token 鉴权（MD5）、ping / 专辑 / 歌单 / 搜索 / stream / 歌词。
- 桌面应用：海报墙、专辑/歌单详情、全屏播放、外观抽屉（11 参数）、
  音源设置（本地文件 / Navidrome）、歌词导入对话框、键盘快捷键。
- Tauri 2 桌面壳：`scan_library` / `read_text_file` / `pick_library_folder` 三个白名单命令，
  最小权限 capability 与 CSP。
- 文档六篇：产品功能、MVP 排期、版权与合规、界面设计参考、项目结构、歌词渲染说明。
- MIT License、贡献指南、CI 工作流、PR/Issue 模板。

### Known limitations

- 目录扫描入库、搜索、队列、设置持久化尚未接入 UI（v0.2）。
- 音频播放使用 `HTMLAudioElement`；Rust 解码管线在 v0.5。
- 心象模式的 `ctx.filter` 在低端 GPU 上可能掉帧，暂未做自动降级。
- 仓库不含任何音频与第三方歌词；演示使用虚拟时钟与原创文本。
