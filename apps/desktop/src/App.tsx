import { generateTheme, themeBackdrop, themeCssVars } from '@lyraflow/theme-kit';
import { useEffect, useMemo, useRef } from 'react';
import { trackById } from './data/library';
import { engine } from './lib/engine';
import { store, useAppState } from './state/store';
import { LibraryView } from './components/LibraryView';
import { PlaylistView } from './components/PlaylistView';
import { NowPlaying } from './components/NowPlaying';
import { Sidebar } from './components/Sidebar';
import { SettingsDrawer } from './components/SettingsDrawer';
import { SourceDialog } from './components/SourceDialog';
import { Toast } from './components/Toast';

export default function App() {
  const state = useAppState();
  const track = trackById.get(state.queue[state.index] ?? '') ?? null;
  const pendingSeek = useRef<number | null>(null);

  const theme = useMemo(() => {
    const lyrics = track ? (state.lyricOverrides[track.id] ?? track.lyrics) : undefined;
    return generateTheme({
      lyrics,
      title: track?.title,
      artist: track?.artist,
      bpm: track?.bpm,
      seed: state.themeVariant * 9973,
    });
  }, [track, state.themeVariant, state.lyricOverrides]);

  // 切歌：装载音频（本地文件或演示时钟）
  useEffect(() => {
    if (!track) return;
    engine.load(track, state.audioUrls[track.id]);
    if (pendingSeek.current !== null) {
      engine.seek(pendingSeek.current);
      pendingSeek.current = null;
    }
    if (store.snapshot.playing) engine.play();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [track?.id]);

  // 播放状态同步（store 是唯一真相，engine 跟随）
  useEffect(() => {
    if (state.playing) engine.play();
    else engine.pause();
  }, [state.playing]);

  useEffect(() => {
    engine.setVolume(state.volume);
  }, [state.volume]);

  useEffect(() => {
    engine.onEnded = () => store.next();
    return () => {
      engine.onEnded = null;
    };
  }, []);

  // 键盘：空格播放/暂停，← → 快退快进，Esc 返回
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.code === 'Space') {
        e.preventDefault();
        engine.toggle();
        store.set({ playing: engine.isPlaying });
      } else if (e.code === 'ArrowRight') {
        engine.seek(engine.time + 5);
      } else if (e.code === 'ArrowLeft') {
        engine.seek(Math.max(0, engine.time - 5));
      } else if (e.code === 'Escape') {
        if (store.snapshot.settingsOpen) store.set({ settingsOpen: false });
        else if (store.snapshot.sourceOpen) store.set({ sourceOpen: false });
        else if (store.snapshot.view === 'now') store.set({ view: 'library' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // 深链：?view=now&track=t1&t=35&play=1（截图 / 演示用）
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const view = params.get('view');
    const trackId = params.get('track');
    if (trackId && trackById.has(trackId)) {
      store.set({ queue: [trackId], index: 0 });
    }
    const t = Number(params.get('t'));
    if (Number.isFinite(t) && t > 0) {
      pendingSeek.current = t;
      // 同一首歌时上面的装载 effect 不会再跑，直接 seek
      engine.seek(t);
    }
    if (view === 'now') store.set({ view: 'now', playing: params.get('play') === '1' });
    if (params.get('panel') === 'settings') store.set({ settingsOpen: true });
  }, []);

  const cssVars = {
    ...themeCssVars(theme),
    '--lf-blur-user': `${state.blur}px`,
    '--lf-grain-user': String(state.grain),
    background: themeBackdrop(theme),
  } as React.CSSProperties;

  return (
    <div className={`app ${state.reducedMotion ? 'reduce-motion' : ''}`} style={cssVars}>
      <div className="backdrop" aria-hidden="true">
        <div
          className="backdrop-art"
          style={track ? { backgroundImage: `url("${track.cover}")` } : undefined}
        />
        <div className="backdrop-veil" />
        <div className="backdrop-noise" />
        <div className="backdrop-vignette" />
      </div>

      {state.view !== 'now' && (
        <div className="shell">
          <Sidebar />
          <main className="main" key={state.view}>
            {state.view === 'library' ? <LibraryView /> : <PlaylistView />}
          </main>
        </div>
      )}

      {state.view === 'now' && <NowPlaying theme={theme} />}

      {state.settingsOpen && <SettingsDrawer theme={theme} variant={state.themeVariant} />}
      {state.sourceOpen && <SourceDialog />}
      <Toast />
    </div>
  );
}
