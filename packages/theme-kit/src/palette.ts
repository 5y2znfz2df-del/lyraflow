/**
 * 主题生成：从歌词文本 + BPM + 情绪词生成「深色低饱和」的氛围配色。
 *
 * 产品里叫「心象主题」，本地算法版本（离线可用、零成本、无 API Key）。
 * 云端 AI 版本走同一输入输出接口，替换 generateTheme 即可，
 * 因此离线算法同时充当 fallback 与单元测试的确定性基线。
 */

import { contrast, ensureContrast, hsl, mix, withAlpha } from './color';

export type MoodTag = 'warm' | 'cool' | 'melancholy' | 'dreamy' | 'intense' | 'serene' | 'nocturnal';

export interface Theme {
  id: string;
  name: string;
  /** 来源：本地算法 / 手动 / 云端 AI */
  origin: 'auto' | 'manual' | 'ai';
  mood: MoodTag[];
  bpm?: number;
  colors: {
    /** 背景三层：最深底色、主氛围色、次氛围色 */
    bg0: string;
    bg1: string;
    bg2: string;
    accent: string;
    accent2: string;
    glow: string;
    /** 歌词：已唱、未唱、译文 */
    lyricActive: string;
    lyricIdle: string;
    lyricTranslation: string;
    surface: string;
    surfaceStrong: string;
    text: string;
    textDim: string;
  };
  /** 颗粒噪点强度 0..1，深色背景下 0.03~0.06 最像胶片 */
  grain: number;
  /** 背景模糊半径（px），液态玻璃底层用 */
  blur: number;
  /** 动效强度 0..1，BPM 越高越明显 */
  energy: number;
}

export interface ThemeInput {
  lyrics?: string;
  title?: string;
  artist?: string;
  bpm?: number;
  seed?: number;
  /** 用户手动指定的基色（如从封面取色），优先于 hash */
  baseColor?: string;
}

const MOOD_RULES: { tag: MoodTag; words: string[]; hue: number; sat: number }[] = [
  { tag: 'nocturnal', words: ['夜', '深夜', '午夜', '星', '月', '梦', 'night', 'moon', 'star', 'midnight'], hue: 232, sat: 0.5 },
  { tag: 'melancholy', words: ['孤', '离', '散', '泪', 'cry', 'alone', 'lost', 'goodbye', 'fade'], hue: 210, sat: 0.32 },
  { tag: 'warm', words: ['暖', '夏', '阳光', '拥抱', 'sun', 'warm', 'summer', 'home', 'smile'], hue: 24, sat: 0.55 },
  { tag: 'dreamy', words: ['梦', '飘', '云', '海', '浮', 'dream', 'float', 'cloud', 'ocean'], hue: 268, sat: 0.45 },
  { tag: 'intense', words: ['燃', '裂', '怒', '跑', 'fire', 'burn', 'run', 'scream', 'fight'], hue: 348, sat: 0.62 },
  { tag: 'serene', words: ['静', '风', '雨', '呼吸', 'calm', 'quiet', 'rain', 'breath', 'slow'], hue: 172, sat: 0.35 },
];

/** xmur3 + mulberry32：确定性随机，AI 主题需要「同一首歌同一个氛围」。 */
export function hashString(input: string): number {
  let h = 1779033703 ^ input.length;
  for (let i = 0; i < input.length; i += 1) {
    h = Math.imul(h ^ input.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^= h >>> 16) >>> 0;
}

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

export function detectMoods(text: string): MoodTag[] {
  const lower = text.toLowerCase();
  const tags = MOOD_RULES.filter((rule) => rule.words.some((w) => lower.includes(w))).map((r) => r.tag);
  return tags.length > 0 ? tags.slice(0, 3) : ['nocturnal'];
}

const THEME_NAMES: Record<MoodTag, string[]> = {
  nocturnal: ['深夜航线', '子夜微光', '零点以后'],
  cool: ['冷杉青', '北纬四十度', '薄冰'],
  melancholy: ['失焦蓝', '回声室', '落叶潮汐'],
  warm: ['琥珀黄昏', '夏末余温', '橘子汽水'],
  dreamy: ['漂浮层', '薄雾霓虹', '梦游者'],
  intense: ['赤焰脉冲', '电流心脏', '燃点'],
  serene: ['雨后天青', '呼吸之间', '静水'],
};

export function generateTheme(input: ThemeInput): Theme {
  const text = `${input.title ?? ''}\n${input.artist ?? ''}\n${input.lyrics ?? ''}`;
  const seed = (input.seed ?? 0) ^ hashString(text || 'lyraflow');
  const rand = mulberry32(seed);
  const moods = detectMoods(text);
  const primaryMood = MOOD_RULES.find((r) => r.tag === (moods[0] ?? 'nocturnal')) ?? MOOD_RULES[0]!;

  const hueJitter = (rand() - 0.5) * 26;
  const baseHue = primaryMood.hue + hueJitter;
  const baseSat = primaryMood.sat + (rand() - 0.5) * 0.08;
  const accent2Hue = baseHue + 38 + rand() * 30;

  const energy = Math.max(0.25, Math.min(1, (input.bpm ? (input.bpm - 60) / 120 : 0.45) + (moods.includes('intense') ? 0.25 : 0)));

  const accent = input.baseColor ?? hsl(baseHue, baseSat * 0.85, 0.64);
  const accent2 = hsl(accent2Hue, baseSat * 0.7, 0.58);

  const bg0 = hsl(baseHue, Math.max(0.18, baseSat * 0.45), 0.055 + rand() * 0.015);
  const bg1 = hsl(baseHue, baseSat * 0.55, 0.11);
  const bg2 = hsl(accent2Hue, baseSat * 0.5, 0.085);

  const glow = hsl(baseHue + 12, Math.min(0.78, baseSat + 0.15), 0.7);
  const surface = withAlpha(mix(bg0, '#ffffff', 0.08), 0.5);
  const surfaceStrong = withAlpha(mix(bg0, '#ffffff', 0.14), 0.72);

  const name = THEME_NAMES[primaryMood.tag][Math.floor(rand() * 3)]!;

  return {
    id: `auto-${primaryMood.tag}-${Math.round(baseHue)}`,
    name,
    origin: 'auto',
    mood: moods,
    ...(input.bpm ? { bpm: input.bpm } : {}),
    colors: {
      bg0,
      bg1,
      bg2,
      accent,
      accent2,
      glow,
      lyricActive: ensureContrast(mix(accent, '#ffffff', 0.72), bg0, 8),
      lyricIdle: withAlpha('#ffffff', 0.34),
      lyricTranslation: withAlpha('#ffffff', 0.58),
      surface,
      surfaceStrong,
      text: ensureContrast('#f6f7f9', bg0, 12),
      textDim: withAlpha('#ffffff', 0.55),
    },
    grain: 0.035 + rand() * 0.02,
    blur: 28 + Math.round(rand() * 18),
    energy,
  };
}

/** 从封面主色生成主题（需先在前端做取色）。 */
export function themeFromColor(hex: string, moods: MoodTag[] = ['nocturnal']): Theme {
  const base = generateTheme({ baseColor: hex, lyrics: moods.join(' ') });
  return {
    ...base,
    origin: 'manual',
    name: '封面取色',
    colors: {
      ...base.colors,
      lyricActive: ensureContrast(mix(hex, '#ffffff', 0.8), base.colors.bg0, 8),
    },
  };
}

/** 把主题转成 CSS 变量，供 DOM 层的液态玻璃使用。 */
export function themeCssVars(theme: Theme): Record<string, string> {
  const c = theme.colors;
  return {
    '--lf-bg-0': c.bg0,
    '--lf-bg-1': c.bg1,
    '--lf-bg-2': c.bg2,
    '--lf-accent': c.accent,
    '--lf-accent-2': c.accent2,
    '--lf-glow': c.glow,
    '--lf-surface': c.surface,
    '--lf-surface-strong': c.surfaceStrong,
    '--lf-text': c.text,
    '--lf-text-dim': c.textDim,
    '--lf-grain': String(theme.grain),
    '--lf-blur': `${theme.blur}px`,
    '--lf-energy': String(theme.energy),
  };
}

/** 背景氛围层：三团径向渐变 + 一张噪点（CSS 侧用 SVG feTurbulence）。 */
export function themeBackdrop(theme: Theme): string {
  const { bg0, bg1, bg2, accent } = theme.colors;
  return [
    `radial-gradient(120% 90% at 18% 10%, ${withAlpha(accent, 0.16)} 0%, transparent 55%)`,
    `radial-gradient(90% 70% at 82% 18%, ${withAlpha(bg2, 0.85)} 0%, transparent 60%)`,
    `radial-gradient(140% 120% at 50% 110%, ${withAlpha(bg1, 0.9)} 0%, transparent 65%)`,
    `linear-gradient(180deg, ${bg0} 0%, ${mix(bg0, bg1, 0.5)} 100%)`,
  ].join(', ');
}

/** 开发期自检：保证正文对比度达标。 */
export function auditTheme(theme: Theme): { ok: boolean; issues: string[] } {
  const issues: string[] = [];
  if (contrast(theme.colors.text, theme.colors.bg0) < 7) issues.push('正文对比度低于 AAA');
  if (contrast(theme.colors.lyricActive, theme.colors.bg0) < 4.5) issues.push('活跃歌词对比度过低');
  return { ok: issues.length === 0, issues };
}
