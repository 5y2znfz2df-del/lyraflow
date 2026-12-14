/**
 * 歌词时间轴引擎。
 *
 * 职责边界：
 *   1. normalize：把任意解析结果整理成「行有序、word 连续、end 单调」的文档；
 *   2. frameAt：给定播放时间，O(log n) 求出活跃行与每个字的进度；
 *   3. 偏移 / 缩放 / 合并：做用户可调的 ±秒对齐（LyraFlow 的手动微调）。
 *
 * 这一层完全不碰 DOM / Canvas，因此可以在测试、Node 端、未来移动端复用。
 */

import { distributeByTokens, tokenize } from './tokenize';
import { clamp01 } from './time';
import type { LyricFrame, LyricLine, LyricsDocument, LyricWord } from './types';

export interface NormalizeOptions {
  /** 歌曲总时长，用于收尾行的 end */
  duration?: number;
  /** 单行最长持续时间，避免间奏时一行亮太久，默认 8s */
  maxLineDuration?: number;
  /** 是否给无逐字数据的行均分 word，默认 true */
  synthesizeWords?: boolean;
}

/** 整理文档：排序、去重、补 end、均分逐字。返回新对象，不修改入参。 */
export function normalizeLyrics(doc: LyricsDocument, options: NormalizeOptions = {}): LyricsDocument {
  const { duration, maxLineDuration = 8, synthesizeWords = true } = options;

  const lines = [...doc.lines]
    .filter((line) => Number.isFinite(line.start))
    .sort((a, b) => a.start - b.start)
    .filter((line, i, arr) => i === 0 || line.start - arr[i - 1]!.start > 0.001 || line.text !== arr[i - 1]!.text);

  const normalized: LyricLine[] = lines.map((line, i) => {
    const next = lines[i + 1];
    const id = `l${i}`;
    let words = line.words ?? [];

    // 行级歌词：按文本均分逐字，得到可用的卡拉 OK 数据
    if (synthesizeWords && words.length <= 1 && line.text && doc.synced) {
      const naturalEnd = next ? next.start : line.start + Math.min(maxLineDuration, duration ? duration - line.start : 4);
      const targetEnd = Math.min(naturalEnd, line.start + maxLineDuration);
      const distributed = distributeByTokens(line.text, line.start, Math.max(line.start + 0.4, targetEnd));
      if (distributed.length > 0) words = distributed.map((w) => ({ text: w.text, start: w.start, end: w.end }));
    }

    if (words.length === 0) {
      words = line.text ? [{ text: line.text, start: line.start, end: line.start + 0.4 }] : [];
    }

    // 保证 word 起点单调、end > start
    let cursor = line.start;
    words = words.map((w, wi) => {
      const start = Math.max(cursor, w.start);
      const end = Math.max(start + 0.05, w.end);
      cursor = start;
      const nextWord = words[wi + 1];
      return { ...w, start, end: nextWord ? Math.min(end, Math.max(start + 0.05, nextWord.start)) : end };
    });

    const lastEnd = words[words.length - 1]?.end ?? line.start + 0.4;
    const hardEnd = next ? next.start : line.start + Math.min(maxLineDuration, duration ? duration - line.start : 4);
    const end = Math.min(Math.max(line.end || 0, lastEnd), Math.max(lastEnd, hardEnd));

    return { ...line, id, words, end: Math.max(end, line.start + 0.2) };
  });

  return {
    ...doc,
    lines: normalized,
    wordSynced: doc.wordSynced || normalized.some((l) => l.words.length > 1),
  };
}

/** 二分查找：最后一个 start <= time 的行下标，-1 表示还没开始。 */
export function activeLineIndex(lines: LyricLine[], time: number): number {
  let lo = 0;
  let hi = lines.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const line = lines[mid]!;
    if (line.start <= time) {
      ans = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return ans;
}

/**
 * 关键帧计算。渲染层每帧调用一次（60fps 下完全可以接受，纯数值运算）。
 * 传入 time 已做用户偏移处理，这里不再处理 offset。
 */
export function frameAt(doc: LyricsDocument, time: number): LyricFrame {
  const lines = doc.lines;
  if (lines.length === 0) {
    return { time, lineIndex: -1, lineProgress: 0, wordProgress: [], untilNextLine: Number.POSITIVE_INFINITY, hasNext: false };
  }

  const index = activeLineIndex(lines, time);
  if (index < 0) {
    const first = lines[0]!;
    return {
      time,
      lineIndex: -1,
      lineProgress: 0,
      wordProgress: [],
      untilNextLine: Math.max(0, first.start - time),
      hasNext: true,
    };
  }

  const line = lines[index]!;
  const next = lines[index + 1];
  const span = Math.max(0.05, line.end - line.start);
  const lineProgress = clamp01((time - line.start) / span);

  const wordProgress = line.words.map((w) => {
    const d = Math.max(0.03, w.end - w.start);
    return clamp01((time - w.start) / d);
  });

  return {
    time,
    lineIndex: index,
    lineProgress,
    wordProgress,
    untilNextLine: next ? Math.max(0, next.start - time) : Number.POSITIVE_INFINITY,
    hasNext: Boolean(next),
  };
}

/** 整体平移（手动对齐：歌词比音频早/晚了几百毫秒）。 */
export function offsetLyrics(doc: LyricsDocument, seconds: number): LyricsDocument {
  const shift = (t: number) => Math.max(0, t + seconds);
  return {
    ...doc,
    lines: doc.lines.map((line) => ({
      ...line,
      start: shift(line.start),
      end: shift(line.end),
      words: line.words.map((w) => ({ ...w, start: shift(w.start), end: shift(w.end) })),
    })),
  };
}

/** 时间轴缩放（应对变速播放/不同母带长度），围绕 anchor 秒缩放。 */
export function scaleLyrics(doc: LyricsDocument, factor: number, anchor = 0): LyricsDocument {
  const map = (t: number) => Math.max(0, anchor + (t - anchor) * factor);
  return {
    ...doc,
    lines: doc.lines.map((line) => ({
      ...line,
      start: map(line.start),
      end: map(line.end),
      words: line.words.map((w) => ({ ...w, start: map(w.start), end: map(w.end) })),
    })),
  };
}

/** 当前应高亮的字下标；无字时返回 -1。 */
export function activeWordIndex(frame: LyricFrame): number {
  for (let i = frame.wordProgress.length - 1; i >= 0; i -= 1) {
    if ((frame.wordProgress[i] ?? 0) > 0) return i;
  }
  return -1;
}

/** 供搜索/分享用：提取纯文本（含译文），不含时间。 */
export function toPlainText(doc: LyricsDocument): string {
  return doc.lines
    .map((line) => (line.translation ? `${line.text}\n${line.translation}` : line.text))
    .join('\n');
}

/** 统计信息：给「歌词质量」卡片用（逐字覆盖率、双语覆盖）。 */
export function lyricStats(doc: LyricsDocument): {
  lines: number;
  wordSyncedLines: number;
  translatedLines: number;
  duration: number;
  wordCoverage: number;
} {
  const lines = doc.lines;
  const wordSyncedLines = lines.filter((l) => l.words.length > 1).length;
  const translatedLines = lines.filter((l) => Boolean(l.translation)).length;
  const last = lines[lines.length - 1];
  return {
    lines: lines.length,
    wordSyncedLines,
    translatedLines,
    duration: last ? last.end : 0,
    wordCoverage: lines.length ? wordSyncedLines / lines.length : 0,
  };
}

/** 重建 word：用于用户在设置里切换「逐字/整行」模式后重新计算。 */
export function resynthesizeWords(doc: LyricsDocument): LyricsDocument {
  return normalizeLyrics(
    {
      ...doc,
      lines: doc.lines.map((line) => ({ ...line, words: line.words.length > 1 ? [] : line.words })),
    },
    { synthesizeWords: true },
  );
}

export function createTokenWord(text: string, start: number, end: number): LyricWord {
  const tokens = tokenize(text);
  const first = tokens[0];
  return { text: first ? tokens.map((t) => t.text).join('') : text, start, end };
}
