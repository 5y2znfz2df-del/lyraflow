/**
 * W3C TTML / Apple 歌词 TTML 解析（子集实现）。
 *
 * 支持：
 *   <p begin="00:00:12.34" end="00:00:15.00">text</p>
 *   <span begin="..." end="...">word</span>      逐字
 *   ttm:role="x-translation"                     译文行
 *   begin="12.3s" / "12.3" / "00:00:12:15"（帧）  多种时间写法
 *
 * 不做完整 XML 校验：歌词文件普遍是「浏览器导出的可容忍 XML」，
 * 这里用轻量正则 + 栈扫描，遇到结构异常时退化为按 <p> 切分。
 */

import { parseTtmlTime } from './ttml-time';
import { detectScript } from '../tokenize';
import type { LyricLine, LyricWord, LyricsDocument, LyricsMeta } from '../types';

interface PBlock {
  begin: number;
  end: number;
  text: string;
  words: LyricWord[];
  translation?: string;
  speaker?: string;
}

const ATTR_RE = (name: string) => new RegExp(`${name}\\s*=\\s*"([^"]*)"`, 'i');

export function parseTtml(input: string): LyricsDocument {
  const xml = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const meta: LyricsMeta = {};
  const title = /<tt[^>]*\bxml:lang="([^"]+)"/i.exec(xml)?.[1];
  if (title) meta.language = title;

  const blocks = extractParagraphs(xml);
  const lines: LyricLine[] = blocks
    .filter((b) => b.text.length > 0 || b.words.length > 0)
    .sort((a, b) => a.begin - b.begin)
    .map((b, i) => {
      const words: LyricWord[] =
        b.words.length > 0
          ? b.words
          : [{ text: b.text, start: b.begin, end: Math.max(b.begin + 0.2, b.end) }];
      return {
        id: `l${i}`,
        start: b.begin,
        end: Math.max(b.begin + 0.2, b.end),
        text: b.text,
        ...(b.translation ? { translation: b.translation } : {}),
        words,
        ...(b.speaker ? { speaker: b.speaker } : {}),
        lang: detectScript(b.text),
      };
    });

  const wordSynced = lines.some((l) => l.words.length > 1 && l.words[1]!.start > l.words[0]!.start);
  return { lines, meta, source: 'ttml', wordSynced, synced: lines.length > 0 };
}

function extractParagraphs(xml: string): PBlock[] {
  // 先按 <p ...> ... </p> 粗切，再在块内解析 span / div 译文
  const result: PBlock[] = [];
  const pRe = /<p\b([^>]*)>([\s\S]*?)<\/p>/gi;
  let m: RegExpExecArray | null;
  while ((m = pRe.exec(xml)) !== null) {
    const attrs = m[1] ?? '';
    const inner = m[2] ?? '';
    const begin = readTime(attrs, 'begin');
    if (begin === null) continue;
    const end = readTime(attrs, 'end') ?? readTime(attrs, 'dur');

    const speaker = ATTR_RE('ttm:agent').exec(attrs)?.[1];
    const role = ATTR_RE('ttm:role').exec(attrs)?.[1] ?? '';

    const parsed = parseSpanContent(inner, begin);
    let block: PBlock = {
      begin,
      end: end ?? (parsed.words[parsed.words.length - 1]?.end ?? begin + 3),
      text: parsed.text,
      words: parsed.words,
      ...(speaker ? { speaker } : {}),
    };

    if (/translation/i.test(role) && result.length > 0) {
      const prev = result[result.length - 1]!;
      prev.translation = parsed.text;
      prev.end = Math.max(prev.end, block.end);
      continue;
    }
    if (block.end <= block.begin) block.end = block.begin + 2;
    result.push(block);
  }

  if (result.length === 0) {
    // 退化：没有 <p>，把整个文档按行当作静态歌词
    const textOnly = xml.replace(/<[^>]+>/g, '\n').split('\n').map((s) => s.trim()).filter(Boolean);
    textOnly.forEach((t, i) => result.push({ begin: i * 4, end: i * 4 + 3.5, text: t, words: [] }));
  }
  return result;
}

function readTime(attrs: string, name: string): number | null {
  const raw = new RegExp(`${name}\\s*=\\s*"([^"]*)"`, 'i').exec(attrs)?.[1];
  if (!raw) return null;
  return parseTtmlTime(raw);
}

function parseSpanContent(inner: string, pBegin: number): { text: string; words: LyricWord[] } {
  const spanRe = /<span\b([^>]*)>([\s\S]*?)<\/span>/gi;
  const words: LyricWord[] = [];
  let plain = '';
  let cursor = 0;
  let m: RegExpExecArray | null;

  while ((m = spanRe.exec(inner)) !== null) {
    const before = stripTags(inner.slice(cursor, m.index));
    if (before) plain += before;
    const attrs = m[1] ?? '';
    const begin = readTime(attrs, 'begin') ?? pBegin;
    const end = readTime(attrs, 'end');
    const text = stripTags(m[2] ?? '');
    plain += text;
    if (text) {
      words.push({ text, start: begin, end: end ?? begin + 0.4 });
    }
    cursor = m.index + m[0].length;
  }

  const tail = stripTags(inner.slice(cursor));
  if (tail) plain += tail;

  // 填补 span 之间的空隙，使 end 连续
  const normalized = words.map((w, i) => {
    const next = words[i + 1];
    return { ...w, end: Math.max(w.end, next ? Math.max(w.start, next.start) : w.end) };
  });

  return { text: plain.trim(), words: normalized };
}

function stripTags(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
