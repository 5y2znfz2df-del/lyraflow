import { describe, expect, it } from 'vitest';
import { parseTtml } from '../src/parse/ttml';
import { parseSubsonicStructured } from '../src/parse/subsonic';
import { loadLyrics } from '../src/index';

const TTML = `<?xml version="1.0" encoding="UTF-8"?>
<tt xmlns="http://www.w3.org/ns/ttml" xmlns:ttm="http://www.w3.org/ns/ttml#metadata" xml:lang="ja">
  <body><div>
    <p begin="00:00:05.000" end="00:00:09.000">
      <span begin="00:00:05.000" end="00:00:06.000">夜</span>
      <span begin="00:00:06.000" end="00:00:07.000">を</span>
      <span begin="00:00:07.000" end="00:00:08.200">越えて</span>
    </p>
    <p begin="00:00:10.000" end="00:00:12.000">次の街へ</p>
    <p begin="00:00:10.000" end="00:00:12.000" ttm:role="x-translation">To the next town</p>
  </div></body>
</tt>`;

describe('parseTtml', () => {
  it('解析 p / span 时间与逐字', () => {
    const doc = parseTtml(TTML);
    expect(doc.lines.length).toBe(2);
    expect(doc.lines[0]!.start).toBeCloseTo(5, 3);
    expect(doc.lines[0]!.words.map((w) => w.text)).toEqual(['夜', 'を', '越えて']);
    expect(doc.wordSynced).toBe(true);
    expect(doc.meta.language).toBe('ja');
  });

  it('ttm:role=translation 合并为译文', () => {
    const doc = parseTtml(TTML);
    expect(doc.lines[1]!.translation).toBe('To the next town');
  });
});

describe('parseSubsonicStructured', () => {
  it('毫秒转秒并补行尾', () => {
    const doc = parseSubsonicStructured({
      lang: 'eng',
      synced: true,
      line: [
        { start: 1000, value: 'hello' },
        { start: 3500, value: 'world' },
      ],
    });
    expect(doc.synced).toBe(true);
    expect(doc.lines[0]!.start).toBeCloseTo(1, 3);
    expect(doc.lines[0]!.end).toBeCloseTo(3.5, 3);
  });
});

describe('loadLyrics 自动识别', () => {
  it('识别 LRC', () => {
    const doc = loadLyrics('[00:01.00]你好世界');
    expect(doc.source).toBe('lrc');
    expect(doc.lines[0]!.words.length).toBeGreaterThan(1); // normalize 已均分
  });

  it('识别 TTML', () => {
    const doc = loadLyrics(TTML);
    expect(doc.source).toBe('ttml');
  });

  it('识别纯文本', () => {
    const doc = loadLyrics('just words');
    expect(doc.synced).toBe(false);
  });
});
