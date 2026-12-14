# 核心歌词同步渲染代码说明

> 读这一篇之前，先看 `packages/lyrics-core` 与 `packages/renderer` 的源码。本文解释**为什么这么写**，以及改哪里会出事。

---

## 1. 分层：一条时间线，三个函数

```
文本 ──parse──► LyricsDocument ──normalize──► 有序行 + 逐字时间
                                      │
                            time ──frameAt──► LyricFrame（活跃行 + 每字进度）
                                      │
                                 render──► Canvas 像素
```

- **parse**：格式相关，输出尽量原始的结构。
- **normalize**：格式无关，补齐 `end`、把行级歌词均分成逐字、排序去重。
- **frameAt**：纯数值，O(log n)，不碰 DOM。
- **render**：唯一碰 Canvas 的地方。

这种切法的好处：解析器可以被测试和替换；渲染器可以被 WebGL 版本替换；时间轴可以在 Node 里跑基准测试。

---

## 2. 解析：LRC 的三个坑

### 2.1 一行多时间戳

```
[00:10.00][00:20.00]副歌
```

同一句在 10s 与 20s 各出现一次。解析时必须展开成两条 `RawEntry`，否则第二段副歌没有歌词。

实现（`parse/lrc.ts`）：用 `TIME_TAG_RE` 从行首连续匹配，只有 `m.index === bodyStart` 才接受，防止把正文里的 `[00:10.00]` 误当时间轴。

### 2.2 逐字标签属于行内文本

```
[00:33.00]<00:33.00>夜<00:33.30>航 <00:33.80>夜
```

`<...>` 是逐字时间，不是 HTML。解析时：

1. 用 `WORD_TAG_RE` 找出所有标签位置；
2. 标签之间的文本是「这个词的文本」，**保留标点与空格**；
3. 拼接时用未 trim 的片段得到整行文本，用 trim 后的片段作为 `word.text`。

坑：如果对每个片段都 `trim()` 再拼接，英文会丢空格（`Hello world` → `Helloworld`）。当前实现里 `plain += chunk`（未 trim），`word.text = chunk.trim()`，两者分开。

### 2.3 最后一个字的结束时间

LRC 不给「行结束」，只给字开始。约定：

```
word[i].end = word[i+1].start         （有下一个字时）
word[last].end = 行 start + 1.2s       （兜底）
line.end = max(最后一个 word.end, start + 0.2)
```

这个 1.2s 是经验值：中文语速约 4–5 字/秒，单字 0.2–0.3s；但最后一个字往往拖长音。`normalize` 之后会用下一行 `start` 或 `maxLineDuration`（默认 8s）再修正一次。

### 2.4 双语合并

社区双语 LRC 的常见写法是同时间戳两行：

```
[00:12.00]城市的灯 沉入海底
[00:12.00]City lights sinking into the sea
```

合并规则（`mergeBilingual`）：

- 时间差 < 30ms；
- 前行没有译文、两行文本不同；
- **至少一行没有逐字标签**（否则两行都可能是原文的不同声部）；
- 合并后 `start` 取前行，`end` 取两者较大值。

不合并的情况：重复副歌（时间不同）、对唱两个声部（时间可能相同但都有逐字标签）。

---

## 3. 归一化：让渲染器「无条件信任」数据

`normalizeLyrics` 做四件事：

1. **排序 + 去重**（同 start 且同文本视为重复）。
2. **补 end**：`end = min(max(line.end, lastWordEnd), nextStart)`，并保证 `end > start + 0.2`。
3. **均分逐字**：没有逐字数据的行，按 token 权重分配时间（`distributeByTokens`）：
   - 中文/日文：每字权重 1；
   - 拉丁：按词，权重 = 字符数（长词占更多时间）；
   - 标点/空格：权重 0，附着到前一个 token。
4. **重编号**：`id = l0, l1...`，保证 React key 与渲染索引一致。

为什么在归一化阶段均分而不是在解析阶段？因为均分需要「下一行的 start」来判断行尾；只有拿到全量行之后才能算。

---

## 4. 时间轴：二分查找与逐字进度

```ts
export function activeLineIndex(lines: LyricLine[], time: number): number {
  let lo = 0, hi = lines.length - 1, ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid]!.start <= time) { ans = mid; lo = mid + 1; }
    else hi = mid - 1;
  }
  return ans;
}
```

约定：返回「最后一个 start ≤ time 的行」。`-1` 表示前奏（还没到第一行）。这样间奏时上一行保持完全点亮，而不是突然空屏。

逐字进度：

```ts
const wordProgress = line.words.map((w) => {
  const d = Math.max(0.03, w.end - w.start);
  return clamp01((time - w.start) / d);
});
```

- `0.03s` 下限防止除零；
- 进度是**线性**的，缓动放在渲染层（`easeOutCubic`）——因为不同动画模式需要不同缓动，时间轴不该替它们做决定。

`frameAt` 还返回 `untilNextLine` 与 `hasNext`，用于渲染器做提前量（例如提前 0.3s 让下一行淡入 10%）。

---

## 5. 布局：measure 是唯一真相

```ts
export function layoutLine(line, index, measure, options) {
  const { font, letterSpacing = 0, maxWidth } = options;
  const words = [];
  let cursor = 0;
  for (const word of line.words) {
    const width = measure(word.text, font)
      + letterSpacing * Math.max(0, Array.from(word.text).length - 1);
    words.push({ text: word.text, width, x: cursor, start: word.start, end: word.end });
    cursor += width;
  }
  const fit = maxWidth && cursor > maxWidth ? maxWidth / cursor : 1;
  return { line: { ...laid, words, width: cursor }, fit };
}
```

设计要点：

- **不换行**：整行超宽时整体缩放（`fit`），而不是折行。折行会让活跃行高度变化，滚动弹簧会抖。
- **字距补偿**：`measureText` 默认不含 letter-spacing，需要按字符数补 `letterSpacing × (n−1)`。注意这只是近似——精确做法是逐字测量后加间距，当前实现已足够（误差 < 0.5px/行）。
- **measure 注入**：测试里用 `(text) => text.length * 20` 的假函数，所以布局逻辑可以在 Node 里跑单测。

渲染时：

```ts
ctx.translate(width / 2, y);
ctx.scale(layout.fit * scale, layout.fit * scale);
ctx.textAlign = 'left';
ctx.textBaseline = 'middle';
```

这样做的好处：所有绘制都使用「行局部坐标」，渐变、裁剪、辉光都无需关心屏幕位置。

---

## 6. 逐字填充：整个项目的核心 20 行

```ts
layout.line.words.forEach((word, index) => {
  const rawProgress = isPast ? 1 : isActive ? (frame.wordProgress[index] ?? 0) : 0;
  const progress = easeOutCubic(clamp01(rawProgress));
  const x = x0 + word.x;

  // 1) 先铺「未唱」底色，保证整句可读
  ctx.fillStyle = theme.idle;
  ctx.fillText(word.text, x, lift);

  if (progress <= 0) return;

  // 2) 裁剪到该字宽度的 progress 比例，再画「已唱」渐变
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, -fontSize, word.width * progress + 0.5, fontSize * 2);
  ctx.clip();
  ctx.fillStyle = gradient;
  ctx.shadowColor = theme.glow;
  ctx.shadowBlur = 14 * glow;
  ctx.fillText(word.text, x, lift);
  ctx.restore();
});
```

关键细节：

1. **两层绘制**：先画底（未唱色），再裁剪画高亮。这比「用 mask 反转」简单，也避免半透明叠加导致的颜色污染。
2. **裁剪宽度 + 0.5px**：抗锯齿边缘会漏出 1px 的底，加 0.5 让过渡更干净（在 DPR 2 下仍然有效）。
3. **上下文垂直范围 `±fontSize`**：覆盖上伸部与下伸部（中文一般在 ±0.9 字号内）。
4. **逐字而不是逐行裁剪**：逐行裁剪只能做「整行从左到右扫过」，逐字裁剪才能对齐演唱节奏，字与字之间可以有停顿。
5. **shadowBlur 只在有进度时设置**，且 `restore()` 会复原，避免辉光污染其他字。

---

## 7. 滚动：为什么用弹簧而不是 CSS

歌词滚动有两个要求：

- 切行要「跟手」，但不能瞬移（瞬移会丢失空间感）；
- 快速 seek 或切歌时要立即到位（不能从第 3 行滑到第 30 行）。

`Spring` 用半隐式欧拉积分：

```ts
const h = Math.min(1/30, Math.max(1/240, dt));
const force = -stiffness * (value - target) - damping * velocity;
velocity += force * h;
value += velocity * h;
```

- `dt` 被夹在 1/240–1/30，防止切后台回来时 `dt=5s` 导致弹飞；
- 参数 130/24 接近临界阻尼：约 400ms 收敛，无可见过冲；
- `snap()` 用于「活跃行索引跳变 > 2」的情况（seek/切歌）。

滚动目标是 `lineIndex + easeOutCubic(lineProgress) * 0.16`：唱到行尾时整行缓缓上移 ~16% 行高，制造「时间在流动」的感觉，但不至于把行推出视野。

---

## 8. 五种模式的实现差异

| 模式 | 改了什么 | 代码位置 |
| --- | --- | --- |
| flow | 渐变随时间偏移色标；行下进度线 | `drawLine` 的 gradient 分支 + 底部条 |
| float | 每字 `translateY = -(1-progress)*7`；活跃行整体上浮 12px | `paintWords` 的 `perWordLift` + `translateY` |
| chorus | 活跃行先画 3 层错位回声（±9px / ±16px，alpha 0.08–0.16） | `drawLine` 的 `mode === 'chorus'` 分支 |
| mindscape | 非活跃行 `ctx.filter = blur(distance*1.6px)`；活跃行正弦微位移 | `drawLine` 的 filter 分支 |
| minimal | 辉光 ×0.2、无渐变偏移、无回声 | `glow` 计算与 gradient 分支 |
| drift | 单行巨型字（×1.85）+ 逐字强调色 + 点阵字块漂浮 + 前后句虚影，完全不走滚动列表 | `drawDriftStage` / `drawGhost` / `drawShard` |

> 浮空模式是 0.2 新增的「影院」路径：`render()` 在检测到 `mode === 'drift'` 后直接调用
> `drawDriftStage` 并返回，不再执行多行滚动与 `drawAura`。它把同一份布局数据放大使用，
> 因此不需要额外的解析或排版通道。完整设计说明见 [`07-playback-cinema.md`](07-playback-cinema.md)。

性能注意：`ctx.filter` 在心象模式下要为每行设置/重置，属于较重的操作。当前限制在 ±3 行且 blur ≤ 4.2px，1440p 下实测仍能 60fps；如果要做更重的景深，应该换成离屏 canvas + 模糊纹理。

---

## 9. 帧循环与时钟

```ts
const loop = (now) => {
  const dt = Math.min(0.06, Math.max(0.001, (now - last) / 1000));
  last = now;
  renderer.render({ time: engine.time, dt, playing: engine.isPlaying, energy: engine.energy() });
  raf = requestAnimationFrame(loop);
};
```

三条规则：

1. **一个 RAF**：不要在组件里开第二个循环做进度条；进度显示用 100ms 节流从同一个时钟采样。
2. **时间为唯一输入**：渲染器不保存播放状态，不自己推进时间。`engine.time` 来自 `HTMLAudioElement.currentTime`（或演示时钟）。
3. **`dt` 夹紧**：标签页切换、系统休眠回来会出现巨大 `dt`，必须夹紧，否则弹簧积分发散。

### 时钟漂移（v0.5 要处理的问题）

HTMLAudio 的 `currentTime` 精度约 1–10ms，够用。换成 Rust 音频后，音频回调时钟与 UI 的 `performance.now()` 会有漂移，需要：

- 以音频回调的采样计数为主时钟；
- 每 500ms 做一次平滑校正（不要每帧硬对齐，会抖）；
- 保留「用户偏移」作为二阶修正。

---

## 10. 性能预算

| 操作 | 预算 | 现状 |
| --- | --- | --- |
| `frameAt` | < 0.2ms | 二分 + 线性逐字，~0.02ms（200 行） |
| 单帧绘制 | < 4ms | 7 行 × 平均 8 字 ≈ 56 次 `fillText`，1440p 约 1.5–3ms |
| 布局 | 每次 resize/字体变化 | ~1ms（200 行） |
| 内存 | < 50MB（渲染层） | 布局对象 + 渐变，无每帧分配 |

优化清单（按收益排序）：

1. 缓存 `font` 字符串与 `measureText` 结果（当前每次 drawLine 重新 set font，成本很低但可缓存）。
2. 关闭 `shadowBlur`（心象/群唱模式下最贵）；用离屏发光贴图替代。
3. 只在 `dirty` 时重排（已实现）。
4. 4K 屏限制 DPR ≤ 2.5（已实现），避免 8K 画布。
5. 静态行（距离 > 3）直接跳过（已实现）。

---

## 11. 调试方法

- **时间轴**：在控制台 `window.__lf = { doc, frameAt }`（v0.2 加），手动 `frameAt(doc, 12.3)` 检查。
- **偏移**：底部 `− 0ms +` 每次 0.1s，找到「字亮起与听到字」重合的位置。
- **掉帧**：Chrome DevTools → Performance → 录制 10s，看 `renderer.render` 是否超过 4ms。
- **解析**：`loadLyrics(text)` 后 `console.table(doc.lines.map(l => ({ start: l.start, text: l.text, words: l.words.length })))`。
- **画布**：临时把 `ctx.strokeRect` 加到 `paintWords` 里检查裁剪范围。

---

## 12. 已知限制与后续

| 限制 | 影响 | 计划 |
| --- | --- | --- |
| 单行不换行 | 超长英文行会被整体缩小 | v0.3 加「双行折行」模式（保持行高固定） |
| 无罗马音渲染 | 日语用户缺拼音/罗马音 | v0.3 在译文位置支持三行布局 |
| `letterSpacing` 近似 | 极端字距下宽度偏差 1–2px | 改为逐字测量累加 |
| 心象模式 blur 在低端 GPU 掉帧 | Win10 老机器 | 自动降级为透明度模糊 |
| 无 WebGL 后端 | 4K 120Hz 下余量不足 | v1.0 评估 WebGL 文本图集 |
| 无逐字编辑器 | 用户只能外部打轴 | v0.4 内置打轴器 |

---

## 13. 最小可运行示例（不用 React）

```ts
import { loadLyrics, frameAt } from '@lyraflow/lyrics-core';
import { LyricRenderer } from '@lyraflow/renderer';

const doc = loadLyrics(document.querySelector('#lrc')!.textContent!);
const canvas = document.querySelector('canvas')!;
const renderer = new LyricRenderer(canvas, {
  mode: 'flow',
  style: DEFAULT_STYLE,
  theme: DEFAULT_THEME,
});
renderer.setDocument(doc);

const audio = document.querySelector('audio')!;
let last = performance.now();
const loop = (now: number) => {
  const dt = (now - last) / 1000;
  last = now;
  renderer.render({ time: audio.currentTime, dt, playing: !audio.paused });
  requestAnimationFrame(loop);
};
requestAnimationFrame(loop);
```

这就是整个产品的核心。其余的 React 组件、播放引擎、主题系统，都是围绕这 15 行代码的服务。
