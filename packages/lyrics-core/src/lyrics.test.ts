import { describe, expect, it } from 'vitest';
import { parseLrc, parsePlainLyrics } from '../src/parse/lrc';
import { formatTimestamp, parseTimestamp } from '../src/time';
import { frameAt, normalizeLyrics, offsetLyrics, activeLineIndex } from '../src/timeline';

const LRC = `[ti:夜航]
[ar:Lyra]
[offset:200]
[00:01.00]第一句
[00:03.50]第二句
[00:06.00]`;

describe('parseTimestamp', () => {
  it('解析 mm:ss.xx / mm:ss.xxx / hh:mm:ss', () => {
    expect(parseTimestamp('00:12.34')).toBeCloseTo(12.34, 3);
    expect(parseTimestamp('01:02.345')).toBeCloseTo(62.345, 3);
    expect(parseTimestamp('01:02:03.500')).toBeCloseTo(3723.5, 3);
    expect(parseTimestamp('12.5s')).toBeCloseTo(12.5, 3);
    expect(parseTimestamp('bad')).toBeNull();
  });

  it('格式化回写', () => {
    expect(formatTimestamp(62.34)).toBe('01:02.34');
    expect(formatTimestamp(0)).toBe('00:00.00');
  });
});

describe('parseLrc', () => {
  it('读取元数据并按 offset 提前显示', () => {
    const doc = parseLrc(LRC);
    expect(doc.meta.title).toBe('夜航');
    expect(doc.meta.artist).toBe('Lyra');
    expect(doc.lines).toHaveLength(3);
    // offset=200ms 表示歌词提前 0.2s
    expect(doc.lines[0]!.start).toBeCloseTo(0.8, 3);
  });

  it('一行多时间戳生成多行', () => {
    const doc = parseLrc('[00:10.00][00:20.00]副歌');
    expect(doc.lines.map((l) => l.start)).toEqual([10, 20]);
  });

  it('解析逐字标签', () => {
    const doc = parseLrc('[00:10.00]<00:10.00>Hello <00:10.60>world<00:11.20>!');
    expect(doc.source).toBe('eslrc');
    expect(doc.wordSynced).toBe(true);
    const words = doc.lines[0]!.words;
    expect(words).toHaveLength(3);
    expect(words[0]!.text).toBe('Hello');
    expect(words[1]!.start).toBeCloseTo(10.6, 3);
    expect(doc.lines[0]!.text).toBe('Hello world!');
  });

  it('双语歌词合并为原文 + 译文', () => {
    const doc = parseLrc('[00:05.00]夜航\n[00:05.00]Night flight\n[00:08.00]下一句');
    expect(doc.lines).toHaveLength(2);
    expect(doc.lines[0]!.translation).toBe('Night flight');
  });

  it('纯文本歌词标记为未同步', () => {
    const doc = parsePlainLyrics('一句\n两句');
    expect(doc.synced).toBe(false);
    expect(doc.lines).toHaveLength(2);
  });
});

describe('timeline', () => {
  const doc = normalizeLyrics(parseLrc(LRC, { applyOffset: false }), { duration: 30 });

  it('二分查找活跃行', () => {
    expect(activeLineIndex(doc.lines, -1)).toBe(-1);
    expect(activeLineIndex(doc.lines, 0.5)).toBe(-1);
    expect(activeLineIndex(doc.lines, 1.2)).toBe(0);
    expect(activeLineIndex(doc.lines, 3.6)).toBe(1);
  });

  it('无逐字数据的行被均分成 word', () => {
    const line = doc.lines[0]!;
    expect(line.words.length).toBeGreaterThan(1);
    expect(line.words[0]!.start).toBeCloseTo(1, 3);
  });

  it('frameAt 给出逐字进度', () => {
    const line = doc.lines[0]!;
    const mid = (line.words[0]!.start + line.words[0]!.end) / 2;
    const frame = frameAt(doc, mid);
    expect(frame.lineIndex).toBe(0);
    expect(frame.wordProgress[0]).toBeGreaterThan(0.2);
    expect(frame.wordProgress[0]).toBeLessThan(0.9);
  });

  it('offsetLyrics 整体平移', () => {
    const shifted = offsetLyrics(doc, 0.5);
    expect(shifted.lines[0]!.start).toBeCloseTo(1.5, 3);
  });
});
