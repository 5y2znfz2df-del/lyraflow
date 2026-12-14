/**
 * 分词：把一行文本切成渲染与时间分配的最小单元。
 * 中文按字切，拉丁文按词切，日文按假名/汉字切，标点附着到前一个 token。
 */

const CJK = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uff66-\uff9f]/;
const PUNCT = /[\s，。！？、；：,.!?;:'"“”‘’（）()\[\]{}—…·~～]/;

export interface Token {
  text: string;
  /** 归一化权重：中文 1，拉丁词按字符数，空格权重 0 */
  weight: number;
}

export function isCjkChar(ch: string): boolean {
  return CJK.test(ch);
}

/** 文本主语言粗判，供字体回退与断行使用。 */
export function detectScript(text: string): 'zh' | 'ja' | 'ko' | 'latin' | 'unknown' {
  if (/[\uac00-\ud7af]/.test(text)) return 'ko';
  if (/[\u3040-\u30ff]/.test(text)) return 'ja';
  if (/[\u4e00-\u9fff]/.test(text)) return 'zh';
  if (/[a-zA-Z]/.test(text)) return 'latin';
  return 'unknown';
}

export function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  let latinBuffer = '';

  const flushLatin = () => {
    if (latinBuffer) {
      tokens.push({ text: latinBuffer, weight: Math.max(1, latinBuffer.length) });
      latinBuffer = '';
    }
  };

  for (const ch of Array.from(text)) {
    if (PUNCT.test(ch)) {
      flushLatin();
      const last = tokens[tokens.length - 1];
      // 标点跟随前一个 token，避免出现孤立的「，」帧
      if (last && ch.trim() !== '') {
        last.text += ch;
      } else if (last) {
        // 空格：不并入，作为可断行位置，权重归 0
        tokens.push({ text: ch, weight: 0 });
      } else {
        tokens.push({ text: ch, weight: 0 });
      }
      continue;
    }
    if (CJK.test(ch)) {
      flushLatin();
      tokens.push({ text: ch, weight: 1 });
      continue;
    }
    latinBuffer += ch;
  }
  flushLatin();
  return tokens;
}

/** 按 token 权重把 [start,end] 均匀切成逐字时间片（无逐字数据时的兜底）。 */
export function distributeByTokens(
  text: string,
  start: number,
  end: number,
  tokens: Token[] = tokenize(text),
): { text: string; start: number; end: number }[] {
  const usable = tokens.filter((t) => t.weight > 0);
  if (usable.length === 0) return [];
  const total = usable.reduce((sum, t) => sum + t.weight, 0) || 1;
  const duration = Math.max(0.05, end - start);

  let cursor = start;
  const out: { text: string; start: number; end: number }[] = [];
  let merged = '';
  let consumed = 0;
  let bucketStart = cursor;

  for (const token of tokens) {
    if (token.weight === 0) {
      merged += token.text;
      continue;
    }
    merged += token.text;
    consumed += token.weight;
    const nextCursor = start + (consumed / total) * duration;
    out.push({ text: merged, start: bucketStart, end: nextCursor });
    bucketStart = nextCursor;
    cursor = nextCursor;
    merged = '';
  }
  if (merged && out.length > 0) {
    const last = out[out.length - 1]!;
    last.text += merged;
  }
  if (out.length > 0) {
    const last = out[out.length - 1]!;
    last.end = Math.max(start + duration, last.start + 0.05);
  }
  return out;
}
