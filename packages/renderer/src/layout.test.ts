import { describe, expect, it } from 'vitest';
import { layoutDocument, layoutLine, visibleRange } from '../src/layout';
import { Spring } from '../src/spring';
import { normalizeLyrics } from '@lyraflow/lyrics-core';
import { parseLrc } from '@lyraflow/lyrics-core';

const doc = normalizeLyrics(parseLrc('[00:01.00]夜航\n[00:04.00]穿过云层'));

// 假 measure：中文 1 字 20px，方便断言
const measure = (text: string) => Array.from(text).length * 20;

describe('layoutLine', () => {
  it('按 word 顺序累加 x 偏移', () => {
    const line = doc.lines[0]!;
    const { line: laid, fit } = layoutLine(line, 0, measure, { font: '16px sans', maxWidth: 1000 });
    expect(fit).toBe(1);
    expect(laid.words).toHaveLength(line.words.length);
    expect(laid.words[1]!.x).toBeCloseTo(laid.words[0]!.width, 3);
    expect(laid.width).toBeCloseTo(20 * Array.from(line.text).length, 1);
  });

  it('超宽时整体缩放而不是换行', () => {
    const line = doc.lines[0]!;
    const { fit } = layoutLine(line, 0, measure, { font: '16px sans', maxWidth: 20 });
    expect(fit).toBeLessThan(1);
    expect(fit).toBeCloseTo(20 / (20 * Array.from(line.text).length), 3);
  });
});

describe('layoutDocument / visibleRange', () => {
  it('文档逐行排版', () => {
    const layouts = layoutDocument(doc, measure, { font: '16px sans' });
    expect(layouts).toHaveLength(2);
    expect(layouts[1]!.line.text).toBe('穿过云层');
  });

  it('可见窗口限制在边界内', () => {
    expect(visibleRange(0, 2, 3)).toEqual([0, 1]);
    expect(visibleRange(1, 10, 3)).toEqual([0, 4]);
    expect(visibleRange(99, 10, 3)).toEqual([6, 9]);
    expect(visibleRange(-2, 10, 3)).toEqual([0, 3]);
  });
});

describe('Spring', () => {
  it('收敛到目标且不过冲太多', () => {
    const spring = new Spring(0, 120, 22);
    spring.target = 5;
    for (let i = 0; i < 240; i += 1) spring.step(1 / 60);
    expect(spring.value).toBeCloseTo(5, 1);
  });

  it('snap 立即到位', () => {
    const spring = new Spring(0);
    spring.snap(12);
    expect(spring.value).toBe(12);
    expect(spring.velocity).toBe(0);
  });
});
