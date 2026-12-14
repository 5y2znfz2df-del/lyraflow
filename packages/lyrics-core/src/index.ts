/**
 * @lyraflow/lyrics-core
 * 歌词解析 + 时间轴引擎（零依赖，可在任何 JS 运行时使用）。
 */

export * from './types';
export * from './time';
export * from './tokenize';
export * from './timeline';
export { parseLrc, parsePlainLyrics } from './parse/lrc';
export { parseTtml } from './parse/ttml';
export { parseTtmlTime } from './parse/ttml-time';
export { parseSubsonicStructured, parseSubsonicPlain } from './parse/subsonic';
export type { SubsonicStructuredLyrics, SubsonicStructuredLine } from './parse/subsonic';

import { normalizeLyrics } from './timeline';
import { parseLrc, parsePlainLyrics } from './parse/lrc';
import { parseTtml } from './parse/ttml';
import { parseSubsonicStructured } from './parse/subsonic';
import type { LyricsDocument, ParseOptions } from './types';

export type LyricsFormat = 'auto' | 'lrc' | 'ttml' | 'plain' | 'subsonic';

/** 自动识别格式并解析 + 归一化。UI 层只需要调这一个函数。 */
export function loadLyrics(input: string, format: LyricsFormat = 'auto'): LyricsDocument {
  const text = input.replace(/^\uFEFF/, '');
  let doc: LyricsDocument;
  if (format === 'ttml' || (format === 'auto' && /<tt\b|<p\b[^>]*begin=/i.test(text))) {
    doc = parseTtml(text);
  } else if (format === 'plain' || (format === 'auto' && !/\[\d{1,3}:\d{1,2}/.test(text))) {
    doc = parsePlainLyrics(text);
  } else {
    doc = parseLrc(text);
  }
  return normalizeLyrics(doc);
}

/** 解析 OpenSubsonic 结构化歌词并归一化。 */
export function loadSubsonicLyrics(entry: Parameters<typeof parseSubsonicStructured>[0]): LyricsDocument {
  return normalizeLyrics(parseSubsonicStructured(entry));
}

/** 便捷导出：给「导入 LRC」对话框用，自动识别 LRC / TTML / 纯文本。 */
export function parseAny(text: string, options: ParseOptions = {}): LyricsDocument {
  const trimmed = text.trim();
  if (!trimmed) return parsePlainLyrics('');
  if (/<tt\b/i.test(trimmed) || /<p\b[^>]*begin=/i.test(trimmed)) {
    return normalizeLyrics(parseTtml(trimmed));
  }
  return normalizeLyrics(parseLrc(trimmed, options));
}
