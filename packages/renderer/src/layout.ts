/**
 * 排版层：把歌词文档排成「一行一个宽度 + 每个字的 x 位置」。
 * 纯函数，measure 由调用方注入（Canvas 的 measureText / 测试里的假函数），
 * 这样可以脱离 DOM 做单元测试，也方便未来换 WebGL 实现。
 */

import type { LyricLine, LyricsDocument } from '@lyraflow/lyrics-core';

export interface LaidWord {
  text: string;
  width: number;
  /** 相对行首的 x 偏移 */
  x: number;
  start: number;
  end: number;
}

export interface LaidLine {
  id: string;
  index: number;
  text: string;
  translation?: string;
  romanization?: string;
  words: LaidWord[];
  width: number;
  start: number;
  end: number;
  speaker?: string;
  chorus: boolean;
}

export type MeasureFn = (text: string, font: string) => number;

export interface LayoutOptions {
  /** 主字体（Canvas font 简写） */
  font: string;
  /** 字间距（px），按字符数补偿 measureText 的不足 */
  letterSpacing?: number;
  /** 最大宽度（px），超出则整体缩放（auto-fit，不换行） */
  maxWidth?: number;
}

export interface LineLayout {
  line: LaidLine;
  /** 适配缩放，1 表示不需要缩 */
  fit: number;
}

export function layoutLine(line: LyricLine, index: number, measure: MeasureFn, options: LayoutOptions): LineLayout {
  const { font, letterSpacing = 0, maxWidth } = options;
  const words: LaidWord[] = [];
  let cursor = 0;

  for (const word of line.words) {
    const text = word.text;
    const width = Math.max(0, measure(text, font)) + letterSpacing * Math.max(0, Array.from(text).length - 1);
    words.push({ text, width, x: cursor, start: word.start, end: word.end });
    cursor += width;
  }

  // 没有 word 数据（纯文本）时整行作为一个词
  if (words.length === 0 && line.text) {
    const width = measure(line.text, font);
    words.push({ text: line.text, width, x: 0, start: line.start, end: line.end });
    cursor = width;
  }

  const laid: LaidLine = {
    id: line.id,
    index,
    text: line.text,
    words,
    width: cursor,
    start: line.start,
    end: line.end,
    chorus: Boolean(line.chorus),
    ...(line.translation ? { translation: line.translation } : {}),
    ...(line.romanization ? { romanization: line.romanization } : {}),
    ...(line.speaker ? { speaker: line.speaker } : {}),
  };

  const fit = maxWidth && cursor > maxWidth ? maxWidth / cursor : 1;
  return { line: laid, fit };
}

export function layoutDocument(doc: LyricsDocument, measure: MeasureFn, options: LayoutOptions): LineLayout[] {
  return doc.lines.map((line, i) => layoutLine(line, i, measure, options));
}

/** 可见窗口：活跃行上下各 keep 行，避免每帧遍历整首歌词。 */
export function visibleRange(activeIndex: number, total: number, keep = 3): [number, number] {
  if (total <= 0) return [0, 0];
  const clamped = Math.min(Math.max(activeIndex, 0), total - 1);
  const start = Math.max(0, clamped - keep);
  const end = Math.min(total - 1, clamped + keep);
  return [start, end];
}
