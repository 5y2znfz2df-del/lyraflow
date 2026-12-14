import { loadLyrics, type LyricsDocument } from '@lyraflow/lyrics-core';
import { LYRIC_MODES, LyricRenderer, type LyricMode } from '@lyraflow/renderer';
import type { Theme } from '@lyraflow/theme-kit';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { trackById } from '../data/library';
import { engine } from '../lib/engine';
import { store, useAppState } from '../state/store';
import { Icon } from './Icons';
import { ProgressBar } from './ProgressBar';
import { LyricsImportDialog } from './LyricsImportDialog';

export function NowPlaying({ theme }: { theme: Theme }) {
  const state = useAppState();
  const track = trackById.get(state.queue[state.index] ?? '') ?? null;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<LyricRenderer | null>(null);
  const [doc, setDoc] = useState<LyricsDocument | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [volumeOpen, setVolumeOpen] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState(false);

  const colors = useMemo(
    () => ({
      active: theme.colors.lyricActive,
      active2: theme.colors.accent,
      idle: theme.colors.lyricIdle,
      translation: theme.colors.lyricTranslation,
      glow: theme.colors.glow,
    }),
    [theme],
  );

  useEffect(() => {
    if (!track) {
      setDoc(null);
      return;
    }
    const text = state.lyricOverrides[track.id] ?? track.lyrics;
    setDoc(text ? loadLyrics(text) : null);
  }, [track, state.lyricOverrides]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = new LyricRenderer(canvas, {
      mode: state.mode,
      style: state.style,
      theme: colors,
      offset: state.offset,
      bpm: track?.bpm,
    });
    rendererRef.current = renderer;
    renderer.setDocument(doc);
    renderer.resize();

    let last = performance.now();
    let raf = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.06, Math.max(0.001, (now - last) / 1000));
      last = now;
      renderer.render({
        time: engine.time,
        dt,
        playing: engine.isPlaying,
        energy: Math.max(0, Math.min(1, engine.energy())),
      });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    const ro = new ResizeObserver(() => renderer.resize());
    ro.observe(canvas);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      rendererRef.current = null;
    };
    // doc / track 变化时重建渲染器（重排一次），其它参数走 setOptions
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, track?.id]);

  useEffect(() => {
    rendererRef.current?.setOptions({
      mode: state.mode,
      style: state.style,
      theme: colors,
      offset: state.offset,
      bpm: track?.bpm,
    });
  }, [state.mode, state.style, state.offset, colors, track?.bpm]);

  const toggle = useCallback(() => {
    engine.toggle();
    store.set({ playing: engine.isPlaying });
  }, []);

  const stats = useMemo(() => {
    if (!doc) return null;
    return {
      lines: doc.lines.length,
      wordSynced: doc.lines.filter((l) => l.words.length > 1).length,
      translated: doc.lines.filter((l) => l.translation).length,
      mode: doc.source,
    };
  }, [doc]);

  if (!track) return null;

  return (
    <section className="now" aria-label="全屏播放">
      <header className="now-top">
        <button type="button" className="icon-btn" onClick={() => store.set({ view: 'library' })} aria-label="返回">
          <Icon name="back" />
        </button>
        <div className="now-meta">
          <strong>{track.title}</strong>
          <span>
            {track.artist} · {track.album}
          </span>
        </div>
        <div className="now-chips">
          <span className="chip chip--accent">{doc?.wordSynced ? '逐字' : doc ? '行级' : '无歌词'}</span>
          {stats && stats.translated > 0 && <span className="chip">双语</span>}
          {track.bpm && <span className="chip">{track.bpm} BPM</span>}
          <span className="chip chip--ghost">
            {doc?.source === 'ttml' ? 'TTML' : doc?.source === 'eslrc' ? 'ESLRC' : 'LRC'}
          </span>
          <button type="button" className="chip chip--action" onClick={() => setImportOpen(true)}>
            {doc ? '替换歌词' : '导入歌词'}
          </button>
        </div>
      </header>

      <div className="now-stage">
        <canvas ref={canvasRef} className="lyric-canvas" onClick={toggle} />
        {!doc && (
          <div className="lyrics-empty">
            <p className="eyebrow">No lyrics yet</p>
            <h2>这首还没有歌词</h2>
            <p>LyraFlow 不会从第三方歌词站抓取。请导入你自己的 LRC / TTML，或连接已授权歌词的 Navidrome。</p>
            <button type="button" className="btn btn--primary" onClick={() => setImportOpen(true)}>
              导入歌词文件
            </button>
          </div>
        )}
        <div className="stage-hint">点击歌词暂停 · 空格播放 / 暂停 · ← → 快退快进</div>
        <div className="stage-fade" aria-hidden="true" />
      </div>

      <footer className="now-dock glass">
        <div className="dock-progress">
          <ProgressBar
            value={0}
            max={engine.duration || track.duration}
            liveTime={() => engine.time}
            onSeek={(t) => engine.seek(t)}
          />
        </div>

        <div className="dock-controls">
          <div className="dock-side">
            <button
              type="button"
              className={`icon-btn icon-btn--small ${shuffle ? 'is-on' : ''}`}
              onClick={() => {
                setShuffle((v) => !v);
                store.notify(shuffle ? '已关闭随机播放' : '随机播放（MVP 第 3 周接入）');
              }}
              aria-label="随机播放"
            >
              <Icon name="shuffle" size={18} />
            </button>
            <div className="volume-wrap">
              <button
                type="button"
                className="icon-btn icon-btn--small"
                onClick={() => setVolumeOpen((v) => !v)}
                aria-label="音量"
              >
                <Icon name={state.volume === 0 ? 'mute' : 'volume'} size={18} />
              </button>
              {volumeOpen && (
                <div className="volume-pop glass">
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={state.volume}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      engine.setVolume(v);
                      store.set({ volume: v });
                    }}
                    aria-label="音量滑块"
                  />
                  <span>{Math.round(state.volume * 100)}</span>
                </div>
              )}
            </div>
          </div>

          <div className="dock-transport">
            <button type="button" className="icon-btn" onClick={() => store.prev()} aria-label="上一首">
              <Icon name="prev" size={22} />
            </button>
            <button type="button" className="play-btn" onClick={toggle} aria-label={state.playing ? '暂停' : '播放'}>
              <Icon name={state.playing ? 'pause' : 'play'} size={26} />
            </button>
            <button type="button" className="icon-btn" onClick={() => store.next()} aria-label="下一首">
              <Icon name="next" size={22} />
            </button>
          </div>

          <div className="dock-side dock-side--end">
            <button
              type="button"
              className={`icon-btn icon-btn--small ${repeat ? 'is-on' : ''}`}
              onClick={() => {
                setRepeat((v) => !v);
                store.notify(repeat ? '已关闭单曲循环' : '单曲循环');
              }}
              aria-label="单曲循环"
            >
              <Icon name="repeat" size={18} />
            </button>
            <button
              type="button"
              className="icon-btn icon-btn--small"
              onClick={() => store.set({ settingsOpen: true })}
              aria-label="动画与外观"
            >
              <Icon name="sliders" size={18} />
            </button>
          </div>
        </div>

        <div className="dock-modes">
          <span className="modes-label">动画</span>
          <div className="mode-pills">
            {LYRIC_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                className={`mode-pill ${state.mode === m.id ? 'is-active' : ''}`}
                title={m.hint}
                onClick={() => store.set({ mode: m.id as LyricMode })}
              >
                {m.name}
              </button>
            ))}
          </div>
          <div className="modes-right">
            <button
              type="button"
              className="mode-pill mode-pill--ghost"
              onClick={() => {
                store.set({ themeVariant: (state.themeVariant + 1) % 4 });
                store.notify('已切换氛围主题（心象引擎 · 本地）');
              }}
              title="换一组配色"
            >
              <Icon name="sparkle" size={15} />
              {state.themeVariant === 0 ? '自动氛围' : `氛围 ${state.themeVariant + 1}`}
            </button>
            <div className="offset-ctl">
              <button
                type="button"
                onClick={() => store.set({ offset: Number((state.offset - 0.1).toFixed(2)) })}
                aria-label="歌词提前"
              >
                −
              </button>
              <span>{(state.offset * 1000).toFixed(0)}ms</span>
              <button
                type="button"
                onClick={() => store.set({ offset: Number((state.offset + 0.1).toFixed(2)) })}
                aria-label="歌词延后"
              >
                +
              </button>
            </div>
          </div>
        </div>
      </footer>

      {importOpen && <LyricsImportDialog trackId={track.id} onClose={() => setImportOpen(false)} />}
    </section>
  );
}
