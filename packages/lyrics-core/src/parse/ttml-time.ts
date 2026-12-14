/** TTML 时间表达式：`hh:mm:ss.mmm`、`hh:mm:ss:ff`、`12.5s`、`500ms`、`3.2t`(tick)。 */

export function parseTtmlTime(raw: string): number | null {
  const text = raw.trim();
  if (!text) return null;

  const ms = /^(\d+(?:\.\d+)?)ms$/i.exec(text);
  if (ms) return Number(ms[1]) / 1000;

  const sec = /^(\d+(?:\.\d+)?)s$/i.exec(text);
  if (sec) return Number(sec[1]);

  const frames = /^(\d{1,3}):(\d{1,2}):(\d{1,2}):(\d{1,3})$/.exec(text);
  if (frames) {
    const [, h, m, s, f] = frames;
    const fps = 25;
    return Number(h) * 3600 + Number(m) * 60 + Number(s) + Number(f) / fps;
  }

  const clock = /^(\d{1,3}):(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?$/.exec(text);
  if (clock) {
    const [, h, m, s, frac] = clock;
    return Number(h) * 3600 + Number(m) * 60 + Number(s) + (frac ? Number(`0.${frac}`) : 0);
  }

  const short = /^(\d{1,3}):(\d{1,2})(?:[.,](\d{1,3}))?$/.exec(text);
  if (short) {
    const [, m, s, frac] = short;
    return Number(m) * 60 + Number(s) + (frac ? Number(`0.${frac}`) : 0);
  }

  const numeric = Number(text);
  return Number.isFinite(numeric) ? numeric : null;
}
