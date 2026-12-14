/**
 * Canvas 2D 歌词渲染器。
 *
 * 为什么是 Canvas 而不是 DOM：
 *   逐字卡拉 OK 需要对每个字做「局部裁剪 + 渐变填充」，DOM 方案要么用几十个
 *   span + background-clip:text（布局抖动、字体渲染不一致），要么用 SVG mask
 *   （每帧重算 mask 更贵）。Canvas 一次绘制、无重排，60fps 稳定，且能直接叠加
 *   模糊、辉光、群唱回声等效果。
 *
 * 性能约定：
 *   - 只在 resize / 字体变化时重排（layoutDirty）；
 *   - 每帧只画活跃行 ±3 行；
 *   - 不创建持久对象（除渐变），避免 GC 抖动。
 */

import {
  activeLineIndex,
  clamp01,
  easeOutCubic,
  frameAt,
  type LyricFrame,
  type LyricsDocument,
} from '@lyraflow/lyrics-core';
import { layoutDocument, visibleRange, type LineLayout } from './layout';
import { Spring } from './spring';

export type LyricMode = 'flow' | 'float' | 'chorus' | 'mindscape' | 'minimal' | 'drift';

export const LYRIC_MODES: { id: LyricMode; name: string; hint: string }[] = [
  { id: 'flow', name: '流光', hint: '渐变光带随逐字进度扫过，默认模式' },
  { id: 'float', name: '浮名', hint: '每个字被唱到时轻轻上浮，留出呼吸感' },
  { id: 'chorus', name: '群唱', hint: '整行叠三层错位回声，副歌与合唱段落更饱满' },
  { id: 'mindscape', name: '心象', hint: '景深式模糊 + 辉光，活跃行清晰、上下文虚化' },
  { id: 'minimal', name: '素读', hint: '关闭一切装饰，只保留逐字高亮' },
  { id: 'drift', name: '浮空', hint: '巨型单行 + 点阵字块漂浮 + 前后句虚影（影院感）' },
];

export interface LyricStyle {
  fontFamily: string;
  fontWeight: number;
  /** 设计稿字号（1440×900 基准），渲染时按舞台缩放 */
  fontSize: number;
  /** 字距，单位 em */
  letterSpacing: number;
  /** 行距倍数 */
  lineHeight: number;
  /** 译文相对字号 */
  translationScale: number;
  /** 行宽上限（占舞台宽度比例） */
  maxWidthRatio: number;
  /** 辉光强度 0..1 */
  glow: number;
  showTranslation: boolean;
}

export interface LyricThemeColors {
  active: string;
  active2: string;
  idle: string;
  translation: string;
  glow: string;
}

export interface LyricRendererOptions {
  mode: LyricMode;
  style: LyricStyle;
  theme: LyricThemeColors;
  /** 用户对齐偏移（秒）：正数 = 歌词延后 */
  offset?: number;
  /** 节拍，用于高亮脉冲 */
  bpm?: number;
}

export interface RenderInput {
  /** 音频播放时间（秒） */
  time: number;
  /** 帧间隔（秒） */
  dt: number;
  playing: boolean;
  /** 0..1，来自 AnalyserNode 的低频能量，可驱动辉光 */
  energy?: number;
  /** 可选：外部已算好的帧，避免重复计算 */
  frame?: LyricFrame;
}

export const DEFAULT_STYLE: LyricStyle = {
  fontFamily: '"Segoe UI Variable Display", "SF Pro Display", "HarmonyOS Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif',
  fontWeight: 640,
  fontSize: 62,
  letterSpacing: 0.015,
  lineHeight: 1.62,
  translationScale: 0.4,
  maxWidthRatio: 0.84,
  glow: 0.55,
  showTranslation: true,
};

export const DEFAULT_THEME: LyricThemeColors = {
  active: '#f7f5ef',
  active2: '#cfd8ff',
  idle: 'rgba(255,255,255,0.30)',
  translation: 'rgba(255,255,255,0.56)',
  glow: '#9fb4ff',
};

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export class LyricRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private doc: LyricsDocument | null = null;
  private options: LyricRendererOptions;

  private layouts: LineLayout[] = [];
  private layoutDirty = true;
  private width = 0;
  private height = 0;
  private dpr = 1;
  private scale = 1;

  private scroll = new Spring(0, 130, 24);
  private lastActiveIndex = -1;
  private lastTime = 0;
  private rafCount = 0;
  private dotPattern: CanvasPattern | null = null;

  constructor(canvas: HTMLCanvasElement, options: LyricRendererOptions) {
    const ctx = canvas.getContext('2d', { alpha: true, desynchronized: true });
    if (!ctx) throw new Error('LyricRenderer: 无法获取 2D context');
    this.canvas = canvas;
    this.ctx = ctx;
    this.options = options;
    this.resize();
  }

  setDocument(doc: LyricsDocument | null): void {
    this.doc = doc;
    this.layoutDirty = true;
    this.lastActiveIndex = -1;
    const first = doc?.lines[0];
    this.scroll.snap(first && this.lastTime > 0 ? 0 : 0);
  }

  setOptions(patch: Partial<LyricRendererOptions>): void {
    const prevStyle = this.options.style;
    const prevMode = this.options.mode;
    const nextStyle = { ...prevStyle, ...(patch.style ?? {}) };
    const fontChanged =
      nextStyle.fontFamily !== prevStyle.fontFamily ||
      nextStyle.fontWeight !== prevStyle.fontWeight ||
      nextStyle.fontSize !== prevStyle.fontSize ||
      nextStyle.letterSpacing !== prevStyle.letterSpacing;
    this.options = {
      ...this.options,
      ...patch,
      style: nextStyle,
      theme: { ...this.options.theme, ...(patch.theme ?? {}) },
    };
    // 浮空模式的字号不同，切模式必须重排
    if (fontChanged || (patch.mode !== undefined && patch.mode !== prevMode)) this.layoutDirty = true;
  }

  get mode(): LyricMode {
    return this.options.mode;
  }

  /** 滚动位置（行下标浮点），UI 可用于调试面板。 */
  get scrollValue(): number {
    return this.scroll.value;
  }

  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const width = Math.max(320, Math.round(rect.width || this.canvas.clientWidth || 1280));
    const height = Math.max(240, Math.round(rect.height || this.canvas.clientHeight || 720));
    this.dpr = clamp(window.devicePixelRatio || 1, 1, 2.5);
    this.width = width;
    this.height = height;
    this.canvas.width = Math.round(width * this.dpr);
    this.canvas.height = Math.round(height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    // 舞台缩放：以 1440×900 为设计基准，字号随窗口线性变化但不无限放大
    this.scale = clamp(Math.min(width / 1440, height / 900), 0.62, 1.5);
    this.layoutDirty = true;
  }

  private fontString(size: number): string {
    return `${this.options.style.fontWeight} ${Math.round(size)}px ${this.options.style.fontFamily}`;
  }

  private measure = (text: string, font: string): number => {
    this.ctx.font = font;
    const ls = this.options.style.letterSpacing * parseFloat(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? '48');
    return this.ctx.measureText(text).width + ls * Math.max(0, Array.from(text).length - 1);
  };

  private relayout(): void {
    if (!this.doc) {
      this.layouts = [];
      this.layoutDirty = false;
      return;
    }
    const style = this.options.style;
    const fontSize = style.fontSize * this.scale * this.driftScale();
    this.layouts = layoutDocument(this.doc, this.measure, {
      font: this.fontString(fontSize),
      letterSpacing: style.letterSpacing * fontSize,
      maxWidth: this.width * (this.options.mode === 'drift' ? 0.92 : style.maxWidthRatio),
    });
    this.layoutDirty = false;
  }

  /** 浮空模式把字号放大到 1.85 倍：单行撑满画面，接近影院字幕的比例。 */
  private driftScale(): number {
    return this.options.mode === 'drift' ? 1.85 : 1;
  }

  /** 主渲染入口：由外部 RAF 驱动，返回本帧时间轴状态。 */
  render(input: RenderInput): LyricFrame {
    const { time, dt } = input;
    this.rafCount += 1;
    if (this.layoutDirty) this.relayout();

    const off = this.options.offset ?? 0;
    const effectiveTime = Math.max(0, time + off);
    const frame = input.frame ?? (this.doc ? frameAt(this.doc, effectiveTime) : null);

    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    if (!this.doc || !frame || this.layouts.length === 0) {
      this.lastTime = time;
      return (
        frame ?? {
          time: effectiveTime,
          lineIndex: -1,
          lineProgress: 0,
          wordProgress: [],
          untilNextLine: Number.POSITIVE_INFINITY,
          hasNext: false,
        }
      );
    }

    // 滚动目标：活跃行 + 行内进度的轻微漂移（唱到一半时缓慢上移）
    const drift = frame.lineIndex >= 0 ? easeOutCubic(clamp01(frame.lineProgress)) * 0.16 : 0;
    const target = Math.max(0, frame.lineIndex + drift);
    this.scroll.target = target;
    const scrollValue = this.scroll.step(dt);
    this.lastTime = time;

    const style = this.options.style;
    const theme = this.options.theme;
    const lineHeightPx = style.fontSize * this.scale * style.lineHeight * this.driftScale();
    const centerY = this.height * 0.5;

    // 首次渲染（进入页面时已在歌曲中段）或大跨度跳转：直接落位，不从第一行滑过来
    if (this.lastActiveIndex < 0 || Math.abs(frame.lineIndex - this.lastActiveIndex) > 2) {
      this.scroll.snap(target);
    }
    this.lastActiveIndex = frame.lineIndex;

    // 浮空模式是「单行影院」：只画当前句 + 前后句虚影 + 漂浮字块
    if (this.options.mode === 'drift') {
      this.drawDriftStage(frame, effectiveTime, centerY, lineHeightPx, input);
      return frame;
    }

    const [from, to] = visibleRange(frame.lineIndex, this.layouts.length, 3);

    // 活跃行背后的柔和光池（先画，作为底层）
    this.drawAura(frame, centerY, scrollValue, lineHeightPx);

    for (let i = to; i >= from; i -= 1) {
      const layout = this.layouts[i];
      if (!layout) continue;
      const y = centerY + (i - scrollValue) * lineHeightPx;
      if (y < -lineHeightPx * 1.5 || y > this.height + lineHeightPx * 1.5) continue;
      this.drawLine(layout, y, i - scrollValue, frame, effectiveTime, input);
    }

    if (style.showTranslation && frame.lineIndex >= 0) {
      const layout = this.layouts[frame.lineIndex];
      const distance = frame.lineIndex - scrollValue;
      // 活跃行还在屏幕外时不画译文，避免译文孤零零漂在底部
      if (layout?.line.translation && Math.abs(distance) < 1.2) {
        const y = centerY + distance * lineHeightPx + lineHeightPx * 0.52;
        this.drawTranslation(layout, y, frame);
      }
    }

    return frame;
  }

  /**
   * 浮空（drift）模式：一次只服务一句歌词。
   *
   * 参考「影院歌词」的做法：
   *   - 当前句用接近满宽的巨型字，逐字填充，当前字用强调色；
   *   - 上一句/下一句以 1.1–1.9 倍字号做成虚影，提供上下文但不抢焦点；
   *   - 若干「点阵字块」在空间里缓慢上浮，制造漂浮感；
   *   - 不使用滚动列表，因此没有行距抖动。
   */
  private drawDriftStage(
    frame: LyricFrame,
    time: number,
    centerY: number,
    lineHeightPx: number,
    input: RenderInput,
  ): void {
    const ctx = this.ctx;
    const theme = this.options.theme;
    const style = this.options.style;
    const idx = frame.lineIndex;
    const fontSize = style.fontSize * this.scale * this.driftScale();
    const weight = Math.max(300, style.fontWeight - 190);
    const energy = clamp01(input.energy ?? 0);
    const pulse = this.beatPulse(time);

    if (idx < 0) {
      this.drawGhost(0, 1.5, 0.05, centerY, fontSize, weight);
      return;
    }
    const layout = this.layouts[idx];
    if (!layout) return;

    // 光池：让巨型字浮在空气里
    const radius = Math.min(this.width * 0.6, layout.line.width * 0.75 + 260);
    const pool = ctx.createRadialGradient(this.width / 2, centerY, 0, this.width / 2, centerY, radius);
    pool.addColorStop(0, this.alpha(theme.glow, 0.05 + 0.03 * pulse + energy * 0.02));
    pool.addColorStop(1, this.alpha(theme.glow, 0));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = pool;
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.restore();

    // 前后句虚影：限制在画面宽度以内，避免边缘出现被硬切的半个字
    this.drawGhost(idx - 1, 1.05, 0.026, centerY - lineHeightPx * 1.32, fontSize, weight);
    this.drawGhost(idx + 1, 1.0, 0.02, centerY + lineHeightPx * 1.12, fontSize, weight);

    // 点阵字块：确定性随机，避免每帧抖动
    this.ensureDotPattern();
    const rnd = mulberry32((idx + 1) * 7919 + 17);
    const chars = Array.from(layout.line.text).filter((c) => c.trim().length > 0);
    if (chars.length > 0) {
      for (let s = 0; s < 8; s += 1) {
        const a = rnd();
        const b = rnd();
        const c = rnd();
        const d = rnd();
        const ch = chars[Math.floor(a * chars.length)] ?? '·';
        const phase = ((time * 0.05 + b) % 1 + 1) % 1;
        const x = this.width * (0.07 + c * 0.86);
        const y = centerY + lineHeightPx * (1.25 - phase * 1.9) + (d - 0.5) * lineHeightPx * 0.6;
        const alpha = Math.sin(Math.PI * phase) * (0.12 + d * 0.16);
        const scale = (0.5 + c * 0.7) * (fontSize / 150);
        const rot = (b - 0.5) * 0.5;
        this.drawShard(ch, x, y, scale, rot, alpha, fontSize);
      }
    }

    // 主行：逐字填充 + 当前字强调色 + 轻微上浮
    let current = -1;
    frame.wordProgress.forEach((p, i) => {
      if (p > 0) current = i;
    });

    ctx.save();
    ctx.translate(this.width / 2, centerY);
    ctx.scale(layout.fit, layout.fit);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `${weight} ${Math.round(fontSize)}px ${style.fontFamily}`;
    const x0 = -layout.line.width / 2;

    layout.line.words.forEach((word, i) => {
      const progress = clamp01(frame.wordProgress[i] ?? 0);
      const isCurrent = i === current;
      const lift = isCurrent ? -5 - Math.sin(time * 2.4 + i) * 1.6 : 0;
      const sx = isCurrent ? 1.05 : 1;

      ctx.save();
      ctx.translate(x0 + word.x, lift);
      ctx.scale(sx, sx);
      ctx.globalAlpha = progress >= 1 ? 1 : 0.88;
      ctx.fillStyle = progress >= 1 ? theme.active : theme.idle;
      ctx.fillText(word.text, 0, 0);

      if (progress > 0) {
        ctx.save();
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.rect(0, -fontSize, word.width * easeOutCubic(progress) + 0.5, fontSize * 2);
        ctx.clip();
        ctx.fillStyle = isCurrent ? theme.active2 : theme.active;
        if (isCurrent || progress < 1) {
          ctx.shadowColor = theme.glow;
          ctx.shadowBlur = 24 * (0.45 + energy) + pulse * 8;
        }
        ctx.fillText(word.text, 0, 0);
        ctx.restore();
      }
      ctx.restore();
    });
    ctx.restore();

    // 译文
    if (style.showTranslation && layout.line.translation) {
      ctx.save();
      ctx.translate(this.width / 2, centerY + lineHeightPx * 0.5);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `${Math.round(fontSize * 0.3)}px ${style.fontFamily}`;
      ctx.globalAlpha = 0.62;
      ctx.fillStyle = theme.translation;
      ctx.fillText(layout.line.translation, 0, 0);
      ctx.restore();
    }
  }

  private drawGhost(index: number, mult: number, alpha: number, y: number, fontSize: number, weight: number): void {
    const layout = this.layouts[index];
    if (!layout) return;
    const ctx = this.ctx;
    // 超长行做宽度钳制：宁可小一点，也不要在屏幕边缘切出半个字
    const natural = layout.line.width * layout.fit * mult;
    const maxW = this.width * 0.9;
    const m = natural > maxW ? maxW / (layout.line.width * layout.fit) : mult;
    ctx.save();
    ctx.translate(this.width / 2, y);
    ctx.scale(m, m);
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${weight} ${Math.round(fontSize)}px ${this.options.style.fontFamily}`;
    if (typeof ctx.filter === 'string') ctx.filter = 'blur(1.8px)';
    ctx.fillStyle = this.options.theme.active;
    ctx.fillText(layout.line.text, 0, 0);
    ctx.restore();
  }

  /** 点阵字块：用点阵 pattern 填充文字，再叠三帧拖影。 */
  private drawShard(text: string, x: number, y: number, scale: number, rot: number, alpha: number, fontSize: number): void {
    const ctx = this.ctx;
    const theme = this.options.theme;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(scale, scale * 0.95);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `600 ${Math.round(fontSize * 1.45)}px ${this.options.style.fontFamily}`;
    ctx.fillStyle = this.dotPattern ?? theme.active;
    ctx.shadowColor = theme.glow;
    for (let t = 0; t < 3; t += 1) {
      ctx.globalAlpha = alpha * (1 - t * 0.32);
      ctx.shadowBlur = (18 - t * 5) * Math.max(0.4, alpha * 3);
      ctx.fillText(text, 0, -t * 9);
    }
    ctx.restore();
  }

  private ensureDotPattern(): void {
    if (this.dotPattern) return;
    const tile = document.createElement('canvas');
    tile.width = 5;
    tile.height = 5;
    const g = tile.getContext('2d');
    if (!g) return;
    g.fillStyle = 'rgba(255,255,255,0.94)';
    g.beginPath();
    g.arc(1.4, 1.4, 1.05, 0, Math.PI * 2);
    g.fill();
    this.dotPattern = this.ctx.createPattern(tile, 'repeat');
  }

  private drawAura(frame: LyricFrame, centerY: number, scrollValue: number, lineHeightPx: number): void {
    if (frame.lineIndex < 0) return;
    const layout = this.layouts[frame.lineIndex];
    if (!layout) return;
    const ctx = this.ctx;
    const theme = this.options.theme;
    const pulse = this.beatPulse(frame.time);
    const radiusX = Math.min(this.width * 0.52, layout.line.width * 0.9 + 220);
    const radiusY = lineHeightPx * (1.5 + pulse * 0.12);
    const y = centerY + (frame.lineIndex - scrollValue) * lineHeightPx;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(this.width / 2, y, 0, this.width / 2, y, radiusX);
    g.addColorStop(0, this.alpha(theme.glow, 0.05 + 0.03 * pulse));
    g.addColorStop(0.55, this.alpha(theme.glow, 0.022));
    g.addColorStop(1, this.alpha(theme.glow, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(this.width / 2, y, radiusX, radiusY, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private beatPulse(time: number): number {
    const bpm = this.options.bpm;
    if (!bpm || bpm < 40) return 0;
    const phase = ((time * bpm) / 60) % 1;
    return Math.pow(1 - phase, 6);
  }

  private drawLine(
    layout: LineLayout,
    y: number,
    distance: number,
    frame: LyricFrame,
    time: number,
    input: RenderInput,
  ): void {
    const ctx = this.ctx;
    const style = this.options.style;
    const theme = this.options.theme;
    const mode = this.options.mode;
    const isActive = layout.line.index === frame.lineIndex;
    const isPast = layout.line.index < frame.lineIndex;

    const absDist = Math.abs(distance);
    if (absDist > 3.4) return;

    const falloff = Math.pow(clamp01(1 - absDist / 3.4), 1.6);
    const baseAlpha = isActive ? 1 : (isPast ? 0.5 : 0.34) * falloff;
    if (baseAlpha <= 0.01) return;

    const scale = isActive ? 1 : 0.9 + 0.1 * falloff;
    const fontSize = style.fontSize * this.scale;
    const font = this.fontString(fontSize);
    const pulse = this.beatPulse(time);
    const energy = clamp01(input.energy ?? 0);

    let translateY = 0;
    let perWordLift = 0;
    if (mode === 'float') {
      perWordLift = 7;
      translateY = isActive ? (1 - easeOutCubic(clamp01(frame.lineProgress))) * 12 : 0;
    }
    if (mode === 'mindscape' && isActive) {
      translateY = Math.sin(time * 0.6) * 1.5;
    }

    ctx.save();
    ctx.translate(this.width / 2, y + translateY);
    ctx.scale(layout.fit * scale, layout.fit * scale);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    // 心象模式：上下文按距离虚化
    const canFilter = typeof ctx.filter === 'string';
    if (mode === 'mindscape' && !isActive && canFilter) {
      ctx.filter = `blur(${clamp(absDist * 1.6, 0.4, 4.2)}px)`;
    }

    // 群唱：先画两层错位回声
    if (mode === 'chorus' && isActive) {
      const echoAlpha = ctx.globalAlpha;
      for (const [dx, dy, a] of [
        [-9, -3, 0.16],
        [9, 3, 0.16],
        [-16, 2, 0.08],
      ] as const) {
        ctx.save();
        ctx.globalAlpha = echoAlpha * a;
        ctx.translate(dx, dy);
        this.paintWords(layout, frame, isActive, isPast, theme, style, 0, 0, font);
        ctx.restore();
      }
    }

    ctx.globalAlpha = baseAlpha;

    // 已唱部分的渐变：横向 + 随模式轻微流动
    const gradient = ctx.createLinearGradient(-layout.line.width / 2, 0, layout.line.width / 2, 0);
    if (mode === 'flow') {
      const shift = (time * 0.06) % 1;
      gradient.addColorStop(0, theme.active);
      gradient.addColorStop(clamp(shift, 0.02, 0.95), this.mix(theme.active, theme.active2, 0.5));
      gradient.addColorStop(1, theme.active2);
    } else {
      gradient.addColorStop(0, theme.active);
      gradient.addColorStop(1, this.mix(theme.active, theme.active2, isActive ? 0.45 : 0.2));
    }

    const glow = (style.glow * (isActive ? 1 : 0.25) + energy * 0.35 + pulse * 0.25) * (mode === 'minimal' ? 0.2 : 1);

    this.paintWords(layout, frame, isActive, isPast, theme, style, gradient, glow, font, perWordLift, pulse);

    // 活跃行下方的细进度线（流光/素读）；有译文时不画，避免与译文重叠
    if (isActive && (mode === 'flow' || mode === 'minimal') && !layout.line.translation) {
      const w = layout.line.width;
      const p = clamp01(frame.lineProgress);
      ctx.globalAlpha = baseAlpha * 0.5;
      ctx.fillStyle = this.alpha(theme.glow, 0.55);
      ctx.beginPath();
      ctx.roundRect(-w / 2, fontSize * 0.92, w, 1.4, 1);
      ctx.fill();
      ctx.globalAlpha = baseAlpha * 0.9;
      ctx.fillStyle = this.alpha(theme.active, 0.85);
      ctx.beginPath();
      ctx.roundRect(-w / 2, fontSize * 0.92, Math.max(2, w * p), 1.4, 1);
      ctx.fill();
    }

    ctx.restore();
  }

  /**
   * 逐字绘制：先铺「未唱」底色，再按每字进度做矩形裁剪 + 渐变填充。
   * 这是卡拉 OK 效果的核心，约 20 行，改动前请先看 docs/06 的说明。
   */
  private paintWords(
    layout: LineLayout,
    frame: LyricFrame,
    isActive: boolean,
    isPast: boolean,
    theme: LyricThemeColors,
    style: LyricStyle,
    gradient: CanvasGradient | 0,
    glow: number,
    font: string,
    perWordLift = 0,
    pulse = 0,
  ): void {
    const ctx = this.ctx;
    const fontSize = style.fontSize * this.scale;
    const x0 = -layout.line.width / 2;
    ctx.font = font;

    layout.line.words.forEach((word, index) => {
      const rawProgress = isPast ? 1 : isActive ? (frame.wordProgress[index] ?? 0) : 0;
      const progress = easeOutCubic(clamp01(rawProgress));
      const lift = perWordLift ? -(1 - progress) * perWordLift : 0;
      const x = x0 + word.x;

      // 1) 未唱底色（低对比，保证整句可读）
      ctx.shadowBlur = 0;
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = theme.idle;
      ctx.fillText(word.text, x, lift);

      if (progress <= 0) return;

      // 2) 已唱部分：裁剪到 word 宽度的 progress 比例
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, -fontSize, word.width * progress + 0.5, fontSize * 2);
      ctx.clip();
      if (gradient) {
        ctx.fillStyle = gradient;
      } else {
        ctx.fillStyle = theme.active;
      }
      if (glow > 0.01) {
        ctx.shadowColor = theme.glow;
        ctx.shadowBlur = 14 * glow * (isActive ? 1 : 0.4) + pulse * 6;
      }
      ctx.fillText(word.text, x, lift);
      ctx.restore();
    });
  }

  private drawTranslation(layout: LineLayout, y: number, frame: LyricFrame): void {
    const ctx = this.ctx;
    const theme = this.options.theme;
    const style = this.options.style;
    const size = style.fontSize * this.scale * style.translationScale;
    const proximity = 1 - clamp01(Math.abs(frame.lineProgress - 0.5) * 0.4);

    ctx.save();
    ctx.translate(this.width / 2, y);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = this.fontString(size);
    ctx.globalAlpha = 0.62 * proximity + 0.18;
    ctx.fillStyle = theme.translation;
    ctx.fillText(layout.line.translation ?? '', 0, 0);
    ctx.restore();
  }

  /** 把 hex/rgba 转成带目标 alpha 的 rgba。 */
  private alpha(color: string, a: number): string {
    if (color.startsWith('rgba(')) {
      const parts = color.slice(5, -1).split(',').map((s) => s.trim());
      return `rgba(${parts[0]}, ${parts[1]}, ${parts[2]}, ${a})`;
    }
    if (color.startsWith('rgb(')) {
      const parts = color.slice(4, -1).split(',').map((s) => s.trim());
      return `rgba(${parts[0]}, ${parts[1]}, ${parts[2]}, ${a})`;
    }
    const hex = color.replace('#', '');
    const full = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex;
    const r = parseInt(full.slice(0, 2), 16);
    const g = parseInt(full.slice(2, 4), 16);
    const b = parseInt(full.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${a})`;
  }

  private mix(a: string, b: string, t: number): string {
    const parse = (c: string) => {
      const hex = c.replace('#', '');
      const full = hex.length === 3 ? hex.split('').map((x) => x + x).join('') : hex;
      return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16)];
    };
    const A = parse(a);
    const B = parse(b);
    const to = (i: number) => Math.round((A[i] ?? 0) + ((B[i] ?? 0) - (A[i] ?? 0)) * t).toString(16).padStart(2, '0');
    return `#${to(0)}${to(1)}${to(2)}`;
  }

  /** 供 UI 的「点击歌词跳转」使用：返回给定屏幕 y 对应的行。 */
  lineIndexAtPoint(y: number): number {
    const style = this.options.style;
    const lineHeightPx = style.fontSize * this.scale * style.lineHeight;
    const centerY = this.height * 0.5;
    const idx = Math.round((y - centerY) / lineHeightPx + this.scroll.value);
    return clamp(idx, 0, Math.max(0, this.layouts.length - 1));
  }

  currentFrame(time: number): LyricFrame {
    if (!this.doc) {
      return { time, lineIndex: -1, lineProgress: 0, wordProgress: [], untilNextLine: Infinity, hasNext: false };
    }
    return frameAt(this.doc, Math.max(0, time + (this.options.offset ?? 0)));
  }

  activeIndex(time: number): number {
    if (!this.doc) return -1;
    return activeLineIndex(this.doc.lines, Math.max(0, time + (this.options.offset ?? 0)));
  }
}

/** 确定性伪随机：漂浮字块的位置只跟行号有关，不随帧抖动。 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

