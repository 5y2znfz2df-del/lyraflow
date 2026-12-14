import { useCallback, useEffect, useRef, useState } from 'react';
import { formatTime } from '../data/library';

/**
 * 进度条。
 *
 * 两个设计点：
 *   1. 拖拽时用 pointer capture，松手才 seek，避免拖动过程反复 seek 造成卡顿；
 *   2. 若有 `liveTime`，进度由自己的 rAF 直接写 DOM（不触发 React 重渲染），
 *      保证与歌词画布同一帧、同一时钟，10 次/秒足够。
 */
export function ProgressBar({
  value,
  max,
  onSeek,
  liveTime,
}: {
  value: number;
  max: number;
  onSeek: (seconds: number) => void;
  /** 实时时钟（秒）。提供后每帧自更新，value 仅作为初始值 */
  liveTime?: () => number;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const fillRef = useRef<HTMLDivElement | null>(null);
  const knobRef = useRef<HTMLDivElement | null>(null);
  const currentRef = useRef<HTMLSpanElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [preview, setPreview] = useState(0);
  const draggingRef = useRef(false);

  const ratioOf = useCallback((clientX: number) => {
    const el = ref.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  }, []);

  const paint = useCallback(
    (seconds: number) => {
      const pct = max > 0 ? Math.max(0, Math.min(1, seconds / max)) : 0;
      if (fillRef.current) fillRef.current.style.width = `${pct * 100}%`;
      if (knobRef.current) knobRef.current.style.left = `${pct * 100}%`;
      if (currentRef.current) currentRef.current.textContent = formatTime(seconds);
    },
    [max],
  );

  // 实时时钟：10Hz 直接写 DOM，绕开 React 调度
  useEffect(() => {
    if (!liveTime) {
      paint(value);
      return;
    }
    let raf = 0;
    let last = 0;
    const tick = (now: number) => {
      if (!draggingRef.current && now - last > 100) {
        last = now;
        paint(liveTime());
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [liveTime, paint, value]);

  const shown = dragging ? preview : value;
  const pct = max > 0 ? Math.max(0, Math.min(1, shown / max)) : 0;

  return (
    <div className="progress-row">
      <span className="time" ref={currentRef}>
        {formatTime(shown)}
      </span>
      <div
        ref={ref}
        className={`progress ${dragging ? 'is-dragging' : ''}`}
        role="slider"
        aria-label="播放进度"
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={Math.round(shown)}
        tabIndex={0}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          draggingRef.current = true;
          setDragging(true);
          const t = ratioOf(e.clientX) * max;
          setPreview(t);
          paint(t);
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          const t = ratioOf(e.clientX) * max;
          setPreview(t);
          paint(t);
        }}
        onPointerUp={(e) => {
          if (!draggingRef.current) return;
          const t = ratioOf(e.clientX) * max;
          draggingRef.current = false;
          setDragging(false);
          paint(t);
          onSeek(t);
          e.currentTarget.releasePointerCapture(e.pointerId);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') onSeek(Math.min(max, value + 5));
          if (e.key === 'ArrowLeft') onSeek(Math.max(0, value - 5));
        }}
      >
        <div className="progress-track">
          <div className="progress-fill" ref={fillRef} style={{ width: `${pct * 100}%` }} />
          <div className="progress-knob" ref={knobRef} style={{ left: `${pct * 100}%` }} />
        </div>
      </div>
      <span className="time time--total">{formatTime(max)}</span>
    </div>
  );
}
