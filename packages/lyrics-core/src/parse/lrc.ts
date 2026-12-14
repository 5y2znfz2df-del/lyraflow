/**
 * LRC / Enhanced LRC（A2）解析器。
 *
 * 支持：
 *   [ti:][ar:][al:][by:][offset:][length:][language:]
 *   [mm:ss.xx] 一行多时间戳（同一句重复）
 *   <mm:ss.xx> 逐字时间标签（A2 / ESLRC）
 *   [mm:ss.xx] 空行（间奏）
 *
 * 不支持（有意为之，避免与盗版歌词格式纠缠）：QQ 的 QRC、酷狗的 KRC、网易的 YRC。
 * 这些是私有加密格式，解析它们既不合法也不稳定；用户可在本地导出为 LRC 后导入。
 */

import { distributeByTokens, detectScript, tokenize } from '../tokenize';
import { parseTimestamp } from '../time';
import type { LyricLine, LyricWord, LyricsDocument, LyricsMeta, ParseOptions } from '../types';

interface RawEntry {
  time: number;
  text: string;
  words: { time: number; text: string }[];
}

const META_RE = /^\[(ti|ar|al|by|offset|length|language|lang|re|ve|au):(.*)\]$/i;
const TIME_TAG_RE = /\[(\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?)\]/g;
const WORD_TAG_RE = /<(\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?)>/g;

export function parseLrc(input: string, options: ParseOptions = {}): LyricsDocument {
  const { bilingual = true, applyOffset = true } = options;
  const raw = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const meta: LyricsMeta = {};
  const entries: RawEntry[] = [];
  let hasWordTags = false;

  for (const rawLine of raw.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;

    // 元数据标签行
    const metaMatch = META_RE.exec(line);
    if (metaMatch) {
      const key = metaMatch[1]!.toLowerCase();
      const value = (metaMatch[2] ?? '').trim();
      if (key === 'offset') {
        const n = Number(value);
        if (Number.isFinite(n)) meta.offsetMs = n;
      } else if (key === 'length') {
        const sec = parseTimestamp(value);
        if (sec !== null) meta.duration = sec;
      } else if (key === 'ti') meta.title = value;
      else if (key === 'ar') meta.artist = value;
      else if (key === 'al') meta.album = value;
      else if (key === 'by') meta.by = value;
      else if (key === 'language' || key === 'lang') meta.language = value;
      else meta[key] = value;
      continue;
    }

    // 收集行首的多个时间标签
    const times: number[] = [];
    TIME_TAG_RE.lastIndex = 0;
    let m: RegExpExecArray | null;
    let bodyStart = 0;
    while ((m = TIME_TAG_RE.exec(line)) !== null) {
      if (m.index !== bodyStart) break; // 时间标签必须连续出现在行首
      const t = parseTimestamp(m[1]!);
      if (t === null) break;
      times.push(t);
      bodyStart = m.index + m[0].length;
    }
    if (times.length === 0) continue;

    const body = line.slice(bodyStart);
    const { text, words } = stripWordTags(body, times[0]!);
    if (words.length > 1) hasWordTags = true;

    for (const time of times) {
      entries.push({ time, text, words: shiftWords(words, time - times[0]!) });
    }
  }

  entries.sort((a, b) => a.time - b.time);
  const offset = applyOffset && meta.offsetMs ? meta.offsetMs / 1000 : 0;

  const lines: LyricLine[] = [];
  for (const entry of entries) {
    const start = Math.max(0, entry.time - offset);
    // 有逐字标签：以词为准；否则整行作为一个词，稍后由 normalize 均分
    const words: LyricWord[] =
      entry.words.length > 1
        ? entry.words.map((w, i) => {
            const next = entry.words[i + 1];
            return {
              text: w.text,
              start: Math.max(0, w.time - offset),
              end: Math.max(0, (next ? next.time : w.time + 1.2) - offset),
            };
          })
        : [{ text: entry.text, start, end: start + Math.max(1.2, 0) }];

    lines.push({
      id: `l${lines.length}`,
      start,
      end: Math.max(start + 0.2, words[words.length - 1]?.end ?? start + 2),
      text: entry.text,
      words,
      lang: options.defaultLanguage ?? detectScript(entry.text),
    });
  }

  const merged = bilingual ? mergeBilingual(lines) : lines;
  const synced = lines.length > 0;

  return {
    lines: merged,
    meta,
    source: hasWordTags ? 'eslrc' : 'lrc',
    wordSynced: hasWordTags,
    synced,
  };
}

/** 去掉 `<mm:ss.xx>` 标签，返回纯文本与逐字片段（片段文本已包含标点）。 */
function stripWordTags(body: string, fallbackStart: number): { text: string; words: { time: number; text: string }[] } {
  const words: { time: number; text: string }[] = [];
  WORD_TAG_RE.lastIndex = 0;
  const matches = [...body.matchAll(WORD_TAG_RE)];
  if (matches.length === 0) {
    return { text: body.trim(), words: [{ time: fallbackStart, text: body.trim() }] };
  }

  let plain = '';
  const lead = body.slice(0, matches[0]!.index ?? 0);
  if (lead.trim()) {
    plain += lead;
    words.push({ time: fallbackStart, text: lead.trim() });
  }
  matches.forEach((match, i) => {
    const time = parseTimestamp(match[1]!) ?? fallbackStart;
    const from = (match.index ?? 0) + match[0].length;
    const to = i + 1 < matches.length ? (matches[i + 1]!.index ?? body.length) : body.length;
    const chunk = body.slice(from, to);
    if (!chunk.trim()) return;
    plain += chunk;
    words.push({ time, text: chunk.trim() });
  });

  return { text: plain.trim(), words };
}

function shiftWords(words: { time: number; text: string }[], delta: number) {
  if (delta === 0) return words;
  return words.map((w) => ({ ...w, time: w.time + delta }));
}

/**
 * 双语合并：同一时间戳（±30ms）的两行，第二行作为第一行的译文。
 * 只在第二行没有独立逐字标签、且文本不同的时候合并，避免误吞重复副歌。
 */
function mergeBilingual(lines: LyricLine[]): LyricLine[] {
  const out: LyricLine[] = [];
  for (const line of lines) {
    const prev = out[out.length - 1];
    const near = prev && Math.abs(prev.start - line.start) < 0.03;
    const comparable = prev && !prev.translation && prev.text && line.text && line.text !== prev.text;
    const prevIsWordSynced = prev ? prev.words.length > 1 : false;
    const lineIsWordSynced = line.words.length > 1;
    if (near && comparable && (!prevIsWordSynced || !lineIsWordSynced)) {
      prev.translation = line.text;
      prev.end = Math.max(prev.end, line.end);
      continue;
    }
    out.push(line);
  }
  // 重新编号，保证 id 稳定且唯一
  return out.map((line, i) => ({ ...line, id: `l${i}` }));
}

/** 纯文本歌词（无时间轴）也走同一模型，只是 synced=false。 */
export function parsePlainLyrics(input: string, options: ParseOptions = {}): LyricsDocument {
  const text = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const rows = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const lines: LyricLine[] = rows.map((row, i) => ({
    id: `l${i}`,
    start: 0,
    end: 0,
    text: row,
    words: [],
    lang: options.defaultLanguage ?? detectScript(row),
  }));

  return { lines, meta: {}, source: 'manual', wordSynced: false, synced: false };
}

export { distributeByTokens, tokenize };
