import { generateTheme, themeBackdrop, themeCssVars, themeFromColor } from '@lyraflow/theme-kit';
import { LYRIC_MODES, type LyricMode } from '@lyraflow/renderer';
import { useEffect, useMemo, useRef } from 'react';
import { engine } from './lib/engine';
import { restoreTauriLibrary, updateTrackDuration } from './lib/importer';
import { saveSettings } from './lib/persist';
import { findTrack } from './state/library';
import { store, useAppState } from './state/store';
import { LibraryView } from './components/LibraryView';
import { PlaylistView } from './components/PlaylistView';
import { NowPlaying } from './components/NowPlaying';
import { Sidebar } from './components/Sidebar';
import { SettingsDrawer } from './components/SettingsDrawer';
import { SourceDialog } from './components/SourceDialog';
import { QueueDrawer } from './components/QueueDrawer';
import { SearchPalette } from './components/SearchPalette';
import { ShortcutsDialog } from './components/ShortcutsDialog';
import { Toast } from './components/Toast';

export default function App() {
  const state = useAppState();
  const track = findTrack(state.queue[state.index] ?? '') ?? null;
  const pendingSeek = useRef<number | null>(null);

  const theme = useMemo(() => {
    if (state.coverTheme) return themeFromColor(state.coverTheme);
    const lyrics = track ? (state.lyricOverrides[track.id] ?? track.lyrics) : undefined;
    return generateTheme({
      lyrics,
      title: track?.title,
      artist: track?.artist,
      bpm: track?.bpm,
      seed: state.themeVariant * 9973,
    });
  }, [track, state.themeVariant, state.lyricOverrides, state.coverTheme]);

  // 切歌：装载音频（本地文件 / 服务器流 / 演示时钟）
  useEffect(() => {
    if (!track) return;
    engine.load(track, track.url ?? state.audioUrls[track.id]);
    engine.onMetadata = (duration) => updateTrackDuration(track.id, duration);
    if (pendingSeek.current !== null) {
      engine.seek(pendingSeek.current);
      pendingSeek.current = null;
    }
    if (store.snapshot.playing) engine.play();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [track?.id]);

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

  // 设置持久化（只存偏好，不存密码）
  useEffect(() => {
    saveSettings({
      mode: state.mode,
      style: state.style,
      themeVariant: state.themeVariant,
      offset: state.offset,
      blur: state.blur,
      grain: state.grain,
      reducedMotion: state.reducedMotion,
      dockStyle: state.dockStyle,
      volume: state.volume,
      backgroundImage: state.backgroundImage,
      coverTheme: state.coverTheme,
      subsonic: state.subsonic ? { baseUrl: state.subsonic.baseUrl, username: state.subsonic.username } : null,
      lastTrackId: track?.id,
    });
  }, [
    state.mode,
    state.style,
    state.themeVariant,
    state.offset,
    state.blur,
    state.grain,
    state.reducedMotion,
    state.dockStyle,
    state.volume,
    state.backgroundImage,
    state.coverTheme,
    state.subsonic,
    track?.id,
  ]);

  // Tauri：恢复上次扫描的本地目录（web 端 blob URL 无法跨会话）
  useEffect(() => {
    void restoreTauriLibrary().then((count) => {
      if (count > 0) store.notify(`已恢复本地曲库：${count} 首`);
    });
  }, []);

  // 键盘
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      const meta = e.ctrlKey || e.metaKey;

      if (meta && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        store.set({ searchOpen: !store.snapshot.searchOpen });
        return;
      }
      if (e.key === '?') {
        store.set({ shortcutsOpen: !store.snapshot.shortcutsOpen });
        return;
      }
      if (meta) return;

      switch (e.code) {
        case 'Space':
          e.preventDefault();
          engine.toggle();
          store.set({ playing: engine.isPlaying });
          break;
        case 'ArrowRight':
          engine.seek(engine.time + 5);
          break;
        case 'ArrowLeft':
          engine.seek(Math.max(0, engine.time - 5));
          break;
        case 'KeyM':
          store.cycleMode();
          store.notify(`动画：${LYRIC_MODES.find((m) => m.id === store.snapshot.mode)?.name ?? ''}`);
          break;
        case 'KeyQ':
          store.set({ queueOpen: !store.snapshot.queueOpen });
          break;
        case 'Escape':
          if (store.snapshot.settingsOpen) store.set({ settingsOpen: false });
          else if (store.snapshot.sourceOpen) store.set({ sourceOpen: false });
          else if (store.snapshot.searchOpen) store.set({ searchOpen: false });
          else if (store.snapshot.queueOpen) store.set({ queueOpen: false });
          else if (store.snapshot.shortcutsOpen) store.set({ shortcutsOpen: false });
          else if (store.snapshot.view === 'now') store.set({ view: 'library' });
          break;
        default:
          break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // 深链：?view=now&track=t1&t=38.8&mode=drift&play=1&panel=settings
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const view = params.get('view');
    const trackId = params.get('track');
    if (trackId && findTrack(trackId)) {
      store.set({ queue: [trackId], index: 0 });
    }
    const t = Number(params.get('t'));
    if (Number.isFinite(t) && t > 0) {
      pendingSeek.current = t;
      engine.seek(t);
    }
    if (view === 'now') store.set({ view: 'now', playing: params.get('play') === '1' });
    if (params.get('panel') === 'settings') store.set({ settingsOpen: true });
    if (params.get('panel') === 'queue') store.set({ queueOpen: true });
    const mode = params.get('mode');
    if (mode && LYRIC_MODES.some((m) => m.id === mode)) store.set({ mode: mode as LyricMode });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cssVars = {
    ...themeCssVars(theme),
    '--lf-blur-user': `${state.blur}px`,
    '--lf-grain-user': String(state.grain),
    background: themeBackdrop(theme),
  } as React.CSSProperties;

  const customBg = state.backgroundImage;

  return (
    <div
      className={`app ${state.reducedMotion ? 'reduce-motion' : ''} ${
        state.view === 'now' && state.dockStyle === 'cinema' ? 'is-cinema' : ''
      }`}
      style={cssVars}
    >
      <div className="backdrop" aria-hidden="true">
        <div
          className={`backdrop-art ${customBg ? 'backdrop-art--custom' : ''}`}
          style={customBg ? { backgroundImage: `url("${customBg}")` } : track ? { backgroundImage: `url("${track.cover}")` } : undefined}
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
      {state.queueOpen && <QueueDrawer />}
      {state.searchOpen && <SearchPalette />}
      {state.shortcutsOpen && <ShortcutsDialog />}
      <Toast />
    </div>
  );
}
