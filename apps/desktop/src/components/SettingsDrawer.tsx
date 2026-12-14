import { LYRIC_MODES } from '@lyraflow/renderer';
import type { Theme } from '@lyraflow/theme-kit';
import { themeCssVars } from '@lyraflow/theme-kit';
import { store, useAppState } from '../state/store';
import { Icon } from './Icons';

const FONT_PRESETS = [
  { name: '系统无衬线', family: '"Segoe UI Variable Display", "SF Pro Display", "PingFang SC", "Microsoft YaHei", sans-serif' },
  { name: '思源黑体 / HarmonyOS', family: '"HarmonyOS Sans SC", "Source Han Sans SC", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif' },
  { name: '霞鹜文楷', family: '"LXGW WenKai", "Kaiti SC", "STKaiti", serif' },
  { name: '宋体 / 衬线', family: '"Songti SC", "Noto Serif CJK SC", "SimSun", Georgia, serif' },
];

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="setting-row">
      <span className="setting-label">
        {label}
        {hint && <em>{hint}</em>}
      </span>
      {children}
    </label>
  );
}

function Range({
  value,
  min,
  max,
  step,
  onChange,
  format,
}: {
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
}) {
  return (
    <span className="range-wrap">
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <span className="range-value">{format ? format(value) : value}</span>
    </span>
  );
}

export function SettingsDrawer({ theme, variant }: { theme: Theme; variant: number }) {
  const state = useAppState();
  const style = state.style;

  return (
    <aside className="drawer glass" role="dialog" aria-label="外观与动画设置">
      <header className="drawer-head">
        <div>
          <p className="eyebrow">Appearance</p>
          <h2>外观与动画</h2>
        </div>
        <button type="button" className="icon-btn" onClick={() => store.set({ settingsOpen: false })} aria-label="关闭设置">
          <Icon name="close" />
        </button>
      </header>

      <div className="drawer-scroll">
        <section className="setting-block">
          <h3>动画模式</h3>
          <div className="mode-list">
            {LYRIC_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                className={`mode-card ${state.mode === m.id ? 'is-active' : ''}`}
                onClick={() => store.set({ mode: m.id })}
              >
                <strong>{m.name}</strong>
                <span>{m.hint}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="setting-block">
          <h3>字体与排版</h3>
          <Row label="字体系">
            <select
              className="select"
              value={FONT_PRESETS.findIndex((f) => f.family === style.fontFamily)}
              onChange={(e) => store.patchStyle({ fontFamily: FONT_PRESETS[Number(e.target.value)]!.family })}
            >
              {FONT_PRESETS.map((f, i) => (
                <option key={f.name} value={i}>
                  {f.name}
                </option>
              ))}
            </select>
          </Row>
          <Row label="字重" hint={`${style.fontWeight}`}>
            <Range value={style.fontWeight} min={200} max={900} step={10} onChange={(v) => store.patchStyle({ fontWeight: v })} />
          </Row>
          <Row label="字号" hint={`${style.fontSize}px`}>
            <Range value={style.fontSize} min={36} max={92} step={1} onChange={(v) => store.patchStyle({ fontSize: v })} />
          </Row>
          <Row label="字距" hint={`${style.letterSpacing.toFixed(3)}em`}>
            <Range
              value={style.letterSpacing}
              min={-0.02}
              max={0.12}
              step={0.005}
              onChange={(v) => store.patchStyle({ letterSpacing: v })}
              format={(v) => v.toFixed(3)}
            />
          </Row>
          <Row label="行距" hint={`${style.lineHeight.toFixed(2)}×`}>
            <Range value={style.lineHeight} min={1.15} max={2.2} step={0.01} onChange={(v) => store.patchStyle({ lineHeight: v })} />
          </Row>
          <Row label="行宽" hint={`${Math.round(style.maxWidthRatio * 100)}%`}>
            <Range value={style.maxWidthRatio} min={0.5} max={0.96} step={0.01} onChange={(v) => store.patchStyle({ maxWidthRatio: v })} />
          </Row>
          <Row label="辉光" hint={`${Math.round(style.glow * 100)}`}>
            <Range value={style.glow} min={0} max={1} step={0.01} onChange={(v) => store.patchStyle({ glow: v })} />
          </Row>
          <Row label="双语译文">
            <button
              type="button"
              className={`toggle ${style.showTranslation ? 'is-on' : ''}`}
              onClick={() => store.patchStyle({ showTranslation: !style.showTranslation })}
              aria-pressed={style.showTranslation}
            >
              <span />
            </button>
          </Row>
        </section>

        <section className="setting-block">
          <h3>氛围与背景</h3>
          <div className="swatches">
            {[0, 1, 2, 3].map((v) => (
              <button
                key={v}
                type="button"
                className={`swatch ${variant === v ? 'is-active' : ''}`}
                style={
                  {
                    '--sw1': v === variant ? theme.colors.accent : '#3a3f47',
                    '--sw2': v === variant ? theme.colors.accent2 : '#252a31',
                  } as React.CSSProperties
                }
                onClick={() => store.set({ themeVariant: v })}
                aria-label={`主题 ${v + 1}`}
              >
                <span />
              </button>
            ))}
          </div>
          <Row label="背景模糊" hint={`${state.blur}px`}>
            <Range value={state.blur} min={0} max={64} step={1} onChange={(v) => store.set({ blur: v })} />
          </Row>
          <Row label="颗粒噪点" hint={`${Math.round(state.grain * 100)}%`}>
            <Range value={state.grain} min={0} max={0.12} step={0.002} onChange={(v) => store.set({ grain: v })} format={(v) => `${Math.round(v * 100)}%`} />
          </Row>
        </section>

        <section className="setting-block">
          <h3>歌词对齐</h3>
          <Row label="偏移" hint={`${(state.offset * 1000).toFixed(0)}ms`}>
            <Range
              value={state.offset}
              min={-3}
              max={3}
              step={0.05}
              onChange={(v) => store.set({ offset: v })}
              format={(v) => `${(v * 1000).toFixed(0)}ms`}
            />
          </Row>
          <Row label="减少动态效果">
            <button
              type="button"
              className={`toggle ${state.reducedMotion ? 'is-on' : ''}`}
              onClick={() => store.set({ reducedMotion: !state.reducedMotion })}
              aria-pressed={state.reducedMotion}
            >
              <span />
            </button>
          </Row>
        </section>

        <section className="setting-block">
          <h3>当前主题</h3>
          <div className="theme-card" style={themeCssVars(theme) as React.CSSProperties}>
            <div className="theme-preview" />
            <div>
              <strong>{theme.name}</strong>
              <span>
                {theme.origin === 'auto' ? '心象引擎 · 本地算法' : '手动'} · {theme.mood.join(' / ')} · {theme.bpm ?? '—'} BPM
              </span>
            </div>
          </div>
          <p className="setting-footnote">
            主题由歌词文本、曲风关键词与 BPM 推导，离线运行。接入云端模型时接口不变（见 docs/06）。
          </p>
        </section>
      </div>
    </aside>
  );
}
