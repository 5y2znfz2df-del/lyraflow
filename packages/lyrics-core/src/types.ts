/**
 * LyraFlow · lyrics-core
 * 与 UI 无关的歌词数据模型。所有时间单位均为「秒」，浮点。
 * 设计约束：不可变（immutable）、可序列化、可跨端复用（桌面 / Web / 未来移动端）。
 */

/** 逐字（逐词）时间片。word 是歌词同步的最小单位。 */
export interface LyricWord {
  text: string;
  /** 起始时间（秒） */
  start: number;
  /** 结束时间（秒） */
  end: number;
  /** 可选的置信度，供 AI/自动对齐结果标注，手写歌词留空 */
  confidence?: number;
}

/** 一行歌词。双语/逐字/对唱信息都挂在这一层。 */
export interface LyricLine {
  id: string;
  start: number;
  end: number;
  /** 原文（不含时间标签），保留空格与标点 */
  text: string;
  /** 译文行（双语歌词） */
  translation?: string;
  /** 罗马音 / 拼音（可选） */
  romanization?: string;
  /** 逐字时间片；无逐字数据时由 tokenize + 行时间均分得到 */
  words: LyricWord[];
  /** 演唱者标记（对唱、群唱），如 "A" / "B" / "all" */
  speaker?: string;
  /** 是否属于副歌/合唱段落，渲染器可据此放大或换色 */
  chorus?: boolean;
  /** BCP-47 语言标记，供字体回退与断行策略使用 */
  lang?: string;
}

export interface LyricsMeta {
  title?: string;
  artist?: string;
  album?: string;
  /** 歌词作者 / 制作者 */
  by?: string;
  /** LRC 的 [offset:] 标签，毫秒，正数表示歌词应当提前显示 */
  offsetMs?: number;
  language?: string;
  /** 歌曲总时长（秒），来自 [length:] 或音频探测 */
  duration?: number;
  [key: string]: unknown;
}

export type LyricsSource = 'lrc' | 'eslrc' | 'ttml' | 'subsonic' | 'manual';

export interface LyricsDocument {
  lines: LyricLine[];
  meta: LyricsMeta;
  source: LyricsSource;
  /** 是否存在逐字时间（至少一行包含 >=2 个不同 start 的 word） */
  wordSynced: boolean;
  /** 是否带时间轴；false 表示纯文本歌词，只能做静态展示 */
  synced: boolean;
}

export interface ParseOptions {
  /** 双语歌词：相邻且时间相同的两行合并为原文 + 译文 */
  bilingual?: boolean;
  /** 是否应用 [offset:] 标签，默认 true */
  applyOffset?: boolean;
  /** 无时间标签时的默认语言提示 */
  defaultLanguage?: string;
}

/** 渲染器每帧需要的状态，纯函数计算结果，避免每帧分配新结构以外的副作用。 */
export interface LyricFrame {
  time: number;
  /** 当前活跃行下标，-1 表示第一行之前 */
  lineIndex: number;
  /** 当前行整体进度 0..1 */
  lineProgress: number;
  /** 当前行每个 word 的进度 0..1，与 line.words 对齐 */
  wordProgress: number[];
  /** 距离下一行开始还有多少秒（用于渲染器做提前量） */
  untilNextLine: number;
  /** 当前行之后是否还有内容 */
  hasNext: boolean;
}

export const EMPTY_FRAME: LyricFrame = {
  time: 0,
  lineIndex: -1,
  lineProgress: 0,
  wordProgress: [],
  untilNextLine: Number.POSITIVE_INFINITY,
  hasNext: true,
};
