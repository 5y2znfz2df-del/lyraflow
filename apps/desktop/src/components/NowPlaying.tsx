import { loadLyrics, type LyricsDocument } from '@lyraflow/lyrics-core';
import { LYRIC_MODES, LyricRenderer, type LyricMode } from '@lyraflow/renderer';
import type { Theme } from '@lyraflow/theme-kit';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { findTrack } from '../state/library';
import { engine } from '../lib/engine';
import { fetchSubsonicLyrics } from '../lib/subsonic';
import { store, useAppState } from '../state/store';
import { Icon } from './Icons';
import { ProgressBar } from './ProgressBar';
import { LyricsImportDialog } from './LyricsImportDialog';

export function NowPlaying({ theme }: { theme: Theme }) {
  const state = useAppState();
  const track = findTrack(state.queue[state.index] ?? '');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<LyricRenderer | null>(null);
  const [doc, setDoc] = useState<LyricsDocument | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [volumeOpen, setVolumeOpen] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const [uiVisible, setUiVisible] = useState(true);
  const [debugInfo, setDebugInfo] = useState('');
  const cinema = state.dockStyle === 'cinema';
  const isDebug = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('debug');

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

  // 歌词来源：本地覆盖 > 曲目自带 > Navidrome 结构化歌词
  useEffect(() => {
    if (!track) {
      setDoc(null);
      return;
    }
    const text = state.lyricOverrides[track.id] ?? track.lyrics;
    if (text) {
      setDoc(loadLyrics(text));
      return;
    }
    setDoc(null);
    if (track.source === 'subsonic') {
      let cancelled = false;
      void fetchSubsonicLyrics(track)
        .then((remote) => {
          if (cancelled || !remote) return;
          store.set({ lyricOverrides: { ...store.snapshot.lyricOverrides, [track.id]: remote } });
        })
        .catch(() => undefined);
      return () => {
        cancelled = true;
      };
    }
    return undefined;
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

  // 影院模式：播放中 2.6 秒无鼠标移动就隐藏所有控件
  useEffect(() => {
    if (!cinema) {
      setUiVisible(true);
      return undefined;
    }
    if (!state.playing) {
      setUiVisible(true);
      return undefined;
    }
    let timer = 0;
    const reveal = () => {
      setUiVisible(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setUiVisible(false), 2600);
    };
    reveal();
    window.addEventListener('mousemove', reveal);
    window.addEventListener('touchstart', reveal);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('mousemove', reveal);
      window.removeEventListener('touchstart', reveal);
    };
  }, [cinema, state.playing]);

  const toggle = useCallback(() => {
    engine.toggle();
    store.set({ playing: engine.isPlaying });
  }, []);

  // 调试面板：?debug=1 时显示渲染器状态，便于排查「画布空白」这类问题
  useEffect(() => {
    if (!isDebug) return undefined;
    const id = window.setInterval(() => {
      const renderer = rendererRef.current;
      const canvas = canvasRef.current;
      setDebugInfo(
        [
          `mode=${state.mode} dock=${state.dockStyle}`,
          `docLines=${doc?.lines.length ?? 0}`,
          `time=${engine.time.toFixed(2)} idx=${renderer?.activeIndex(engine.time) ?? '-'}`,
          `canvas=${canvas?.width ?? 0}x${canvas?.height ?? 0} css=${Math.round(canvas?.getBoundingClientRect().width ?? 0)}x${Math.round(canvas?.getBoundingClientRect().height ?? 0)}`,
          `scroll=${renderer?.scrollValue.toFixed(2) ?? '-'} dpr=${window.devicePixelRatio}`,
        ].join(' · '),
      );
    }, 400);
    return () => window.clearInterval(id);
  }, [isDebug, doc, state.mode, state.dockStyle]);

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

  const modeName = LYRIC_MODES.find((m) => m.id === state.mode)?.name ?? '流光';
  const chips = (
    <div className="now-chips">
      <span className="chip chip--accent">{doc?.wordSynced ? '逐字' : doc ? '行级' : '无歌词'}</span>
      {stats && stats.translated > 0 && <span className="chip">双语</span>}
      {track.bpm && <span className="chip">{track.bpm} BPM</span>}
      <span className="chip chip--ghost">
        {doc?.source === 'ttml' ? 'TTML' : doc?.source === 'eslrc' ? 'ESLRC' : doc?.source === 'subsonic' ? 'SERVER' : 'LRC'}
      </span>
      <button type="button" className="chip chip--action" onClick={() => setImportOpen(true)}>
        {doc ? '替换歌词' : '导入歌词'}
      </button>
    </div>
  );

  return (
    <section className={`now ${cinema ? 'now--cinema' : ''} ${uiVisible ? 'is-ui-visible' : ''}`} aria-label="全屏播放">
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
        {chips}
      </header>
      {isDebug && <pre className="debug-panel">{debugInfo}</pre>}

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
        <div className="stage-hint">点击歌词暂停 · 空格播放 / 暂停 · ← → 快退快进 · M 切换动画</div>
        <div className="stage-fade" aria-hidden="true" />
      </div>

      {cinema ? (
        <div className="cinema-bottom">
          <div className="cinema-transport glass">
            <button type="button" className="icon-btn icon-btn--small" onClick={() => store.prev()} aria-label="上一首">
              <Icon name="prev" size={18} />
            </button>
            <button type="button" className="cinema-play" onClick={toggle} aria-label={state.playing ? '暂停' : '播放'}>
              <Icon name={state.playing ? 'pause' : 'play'} size={20} />
            </button>
            <button type="button" className="icon-btn icon-btn--small" onClick={() => store.next()} aria-label="下一首">
              <Icon name="next" size={18} />
            </button>
            <span className="cinema-mode-name">
              {modeName}
              {track.bpm ? ` · ${track.bpm} BPM` : ''}
            </span>
          </div>

          <div className="cinema-pill glass">
            <ProgressBar value={0} max={engine.duration || track.duration} liveTime={() => engine.time} onSeek={(t) => engine.seek(t)} />
          </div>

          <button
            type="button"
            className="cinema-gear glass"
            onClick={() => store.set({ settingsOpen: true })}
            aria-label="外观与动画"
          >
            <Icon name="sliders" size={18} />
          </button>
        </div>
      ) : (
        <footer className="now-dock glass">
          <div className="dock-progress">
            <ProgressBar value={0} max={engine.duration || track.duration} liveTime={() => engine.time} onSeek={(t) => engine.seek(t)} />
          </div>

          <div className="dock-controls">
            <div className="dock-side">
              <button
                type="button"
                className={`icon-btn icon-btn--small ${shuffle ? 'is-on' : ''}`}
                onClick={() => {
                  setShuffle((v) => !v);
                  store.notify(shuffle ? '已关闭随机播放' : '随机播放（v0.3 接入）');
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
      )}

      {importOpen && <LyricsImportDialog trackId={track.id} onClose={() => setImportOpen(false)} />}
    </section>
  );
}
