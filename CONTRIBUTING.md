# 贡献指南

感谢你愿意参与 LyraFlow。这个项目的第一原则是**合规**，第二是**克制**。

## 1. 绝对不能提交的内容

以下内容一旦出现在 PR / Issue / 附件中，会被直接关闭并删除：

- 任何歌曲的音频文件（mp3/flac/m4a/wav…）
- 任何第三方歌词文本（包括「我手动抄的」「从某某站复制的」）
- 任何专辑封面、艺人照片、厂牌 Logo
- 歌词站 / 音乐平台的 API 地址、签名算法、抓取脚本
- QRC / KRC / YRC 等私有格式的解析代码或样本

需要演示数据？用**你自己写的**歌词文本，或明确标注 CC0 的文本，并在 PR 中声明来源与许可。

## 2. 开发环境

```bash
node --version   # ≥ 20
npm install
npm run dev      # http://127.0.0.1:5273
npm test
npm run typecheck
```

桌面端需要 Rust 1.77+ 与 MSVC Build Tools：

```bash
npm run desktop:dev
```

## 3. 代码约定

- TypeScript strict + `noUncheckedIndexedAccess`：数组访问要显式处理 `undefined`。
- `packages/lyrics-core` 不得引入 DOM / React / 任何运行时依赖。
- 渲染器不得直接读全局状态；参数通过构造器与 `setOptions` 注入。
- 注释用中文，写「为什么」而不是「做了什么」。
- 不要新增 UI 库、图标库、状态库；当前依赖已足够。
- 新增动画模式必须：不改变行高、可关闭（`素读` 作为降级）、有性能预算说明。

## 4. 提交信息

```
feat(lyrics): 支持 TTML 的 ttm:role 译文
fix(renderer): 修正高 DPR 下逐字裁剪漏边
docs(compliance): 补充欧盟 DSM 第 17 条
```

类型：`feat` / `fix` / `perf` / `refactor` / `docs` / `test` / `chore`。
请使用 `git commit -s` 添加 `Signed-off-by`（DCO）。

## 5. 测试要求

- 解析器改动：必须补 `packages/lyrics-core/src/*.test.ts` 用例（含异常输入）。
- 渲染逻辑改动：若能抽成纯函数，优先抽出来测；否则在 PR 中附「改动前后同一时间点的截图」。
- 性能相关：说明改动前后的单帧耗时（DevTools Performance）。

## 6. PR 流程

1. Fork → 分支（`feat/xxx`）。
2. 本地跑 `npm run typecheck && npm test && npm run build`。
3. 填写 PR 模板中的「版权声明」。
4. 至少一名维护者 review；涉及歌词引擎的改动需要两人。

## 7. 报告问题

- Bug：使用 Issue 模板，附系统版本、复现步骤、歌词格式（**不要附版权歌词原文，可用占位文本**）。
- 版权投诉：见 [`docs/03`](docs/03-copyright-compliance.md) 第 10 节。

## 8. 行为准则

保持技术讨论的礼貌与具体。歧视、骚扰、人身攻击一律移除。
