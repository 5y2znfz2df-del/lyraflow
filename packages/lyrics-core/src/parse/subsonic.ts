/**
 * OpenSubsonic / Navidrome 歌词解析。
 *
 * 来源：`getLyricsBySongId`（OpenSubsonic 扩展）——返回 structuredLyrics，
 * 或旧版 `getLyrics` ——返回纯文本（可能内嵌 LRC 时间标签）。
 *
 * 注意：这是「服务器已经把歌词交给客户端」的场景。LyraFlow 不主动从第三方
 * 歌词站抓取，只在用户配置的媒体服务器范围内读取，合规边界见 docs/03。
 */

import { parseLrc } from './lrc';
import { detectScript } from '../tokenize';
import type { LyricLine, LyricsDocument } from '../types';

export interface SubsonicStructuredLine {
  /** 毫秒 */
  start: number;
  value: string;
}

export interface SubsonicStructuredLyrics {
  lang?: string;
  synced?: boolean;
  line: SubsonicStructuredLine[];
  displayArtist?: string;
  displayTitle?: string;
  offset?: number;
}

export function parseSubsonicStructured(entry: SubsonicStructuredLyrics): LyricsDocument {
  const offset = (entry.offset ?? 0) / 1000;
  const sorted = [...entry.line].sort((a, b) => a.start - b.start);
  const lines: LyricLine[] = sorted.map((row, i) => {
    const start = Math.max(0, row.start / 1000 + offset);
    const next = sorted[i + 1];
    const end = next ? Math.max(start + 0.2, next.start / 1000 + offset) : start + 4;
    return {
      id: `l${i}`,
      start,
      end,
      text: row.value,
      // 结构歌词只有行级时间，逐字由 normalize 均分
      words: [],
      lang: entry.lang ?? detectScript(row.value),
    };
  });

  const synced = entry.synced !== false && lines.length > 0;
  return {
    lines: synced ? lines : lines.map((l) => ({ ...l, start: 0, end: 0 })),
    meta: {
      ...(entry.displayTitle ? { title: entry.displayTitle } : {}),
      ...(entry.displayArtist ? { artist: entry.displayArtist } : {}),
      ...(entry.lang ? { language: entry.lang } : {}),
    },
    source: 'subsonic',
    wordSynced: false,
    synced,
  };
}

/** 旧接口：纯文本，可能是 LRC。 */
export function parseSubsonicPlain(text: string): LyricsDocument {
  if (/\[\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?\]/.test(text)) return parseLrc(text);
  return parseLrc(text, { bilingual: false });
}
