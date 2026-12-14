/**
 * 时间解析与格式化工具。
 * LRC / TTML / Subsonic 三套时间格式都能落到「秒」这一个表示上。
 */

const TIMESTAMP_RE = /(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?/;

/**
 * 解析 `mm:ss.xx`、`mm:ss:xx`、`hh:mm:ss.xxx`、`12.5s`、`00:00:12.340` 等写法。
 * 返回秒；无法解析返回 null（不要静默变成 0，否则会把歌词全部挤到开头）。
 */
export function parseTimestamp(raw: string): number | null {
  const text = raw.trim().replace(/^\[|\]$/g, '');
  if (!text) return null;

  // `12.5s` / `12s`
  const secondsOnly = /^(\d+(?:\.\d+)?)s$/i.exec(text);
  if (secondsOnly) return Number(secondsOnly[1]);

  const m = TIMESTAMP_RE.exec(text);
  if (!m) return null;

  const hasHours = (text.match(/:/g)?.length ?? 0) >= 2 && /\d{1,3}:\d{1,2}:\d{1,2}/.test(text);
  const parts = text.split(':').map((p) => p.trim());
  if (hasHours && parts.length >= 3) {
    const h = Number(parts[0]);
    const min = Number(parts[1]);
    const sec = Number(String(parts[2]).replace(',', '.'));
    if (!Number.isFinite(h) || !Number.isFinite(min) || !Number.isFinite(sec)) return null;
    return h * 3600 + min * 60 + sec;
  }

  const min = Number(m[1]);
  const sec = Number(m[2]);
  // 小数部分：2 位=厘秒，3 位=毫秒
  let frac = 0;
  if (m[3] !== undefined) frac = Number(`0.${m[3]}`);
  if (!Number.isFinite(min) || !Number.isFinite(sec) || !Number.isFinite(frac)) return null;
  return min * 60 + sec + frac;
}

/** 秒 → `mm:ss.cc`（LRC 常用精度），用于导出与调试。 */
export function formatTimestamp(sec: number, precision: 2 | 3 = 2): string {
  const clamped = Math.max(0, sec);
  const m = Math.floor(clamped / 60);
  const s = clamped - m * 60;
  const digits = precision === 2 ? 2 : 3;
  const unit = 10 ** digits;
  const whole = Math.floor(s);
  const frac = Math.round((s - whole) * unit);
  const carry = frac >= unit ? 1 : 0;
  const ss = String(whole + carry).padStart(2, '0');
  const ff = String(carry ? 0 : frac).padStart(digits, '0');
  return `${String(m).padStart(2, '0')}:${ss}.${ff}`;
}

export const clamp = (v: number, min: number, max: number): number =>
  v < min ? min : v > max ? max : v;

export const clamp01 = (v: number): number => clamp(v, 0, 1);

/** 线性插值，渲染器做平滑用。 */
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** 缓动：逐字高亮的「呼吸感」靠它，默认用 easeOutCubic。 */
export const easeOutCubic = (t: number): number => 1 - (1 - t) ** 3;
export const easeInOutQuad = (t: number): number => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
export const smoothstep = (t: number): number => t * t * (3 - 2 * t);
