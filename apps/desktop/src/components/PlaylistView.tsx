import { useEffect, useState } from 'react';
import { findAlbum, findPlaylist, useLibrary } from '../state/library';
import { loadSubsonicAlbum } from '../lib/subsonic';
import { store, useAppState } from '../state/store';
import { Icon } from './Icons';
import { TrackList } from './LibraryView';
import { formatTime } from '../data/library';

export function PlaylistView() {
  const state = useAppState();
  const { tracks } = useLibrary();
  const album = state.playlistId ? findAlbum(state.playlistId) : null;
  const playlist = state.playlistId ? findPlaylist(state.playlistId) : null;
  const [loading, setLoading] = useState(false);

  // Navidrome 专辑：曲目按需加载，避免一次拉全库
  useEffect(() => {
    if (!album || album.source !== 'subsonic' || album.trackIds.length > 0) return;
    setLoading(true);
    loadSubsonicAlbum(album)
      .catch(() => store.notify('服务器专辑加载失败：检查连接或重新登录'))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [album?.id]);

  const title = album?.title ?? playlist?.name ?? '播放列表';
  const artist = album?.artist ?? 'LyraFlow 歌单';
  const description = album?.description ?? playlist?.description ?? '';
  const cover = album?.cover ?? playlist?.cover ?? '';
  const trackIds = (album?.trackIds ?? playlist?.trackIds ?? []).filter((id) => tracks.some((t) => t.id === id));
  const totalSeconds = trackIds.reduce((sum, id) => sum + (tracks.find((t) => t.id === id)?.duration ?? 0), 0);

  return (
    <div className="view">
      <header className="playlist-head">
        <img className="playlist-cover" src={cover} alt={`${title} 封面`} />
        <div className="playlist-info">
          <p className="eyebrow">
            {album ? '专辑' : '歌单'} · {album?.year || new Date().getFullYear()}
            {album?.source === 'subsonic' ? ' · Navidrome' : ''}
            {album?.source === 'local' ? ' · 本地' : ''}
          </p>
          <h1>{title}</h1>
          <p className="playlist-artist">{artist}</p>
          <p className="playlist-desc">{description}</p>
          <p className="playlist-meta">
            {loading ? '正在从服务器加载曲目…' : `${trackIds.length} 首 · ${formatTime(totalSeconds)}`}
          </p>
          <div className="spotlight-actions">
            <button
              type="button"
              className="btn btn--primary"
              disabled={trackIds.length === 0}
              onClick={() => store.playCollection(trackIds)}
            >
              <Icon name="play" size={16} />
              播放
            </button>
            <button type="button" className="btn btn--ghost" onClick={() => store.set({ view: 'library' })}>
              返回发现
            </button>
          </div>
        </div>
      </header>

      <section className="block">
        {trackIds.length > 0 ? (
          <TrackList trackIds={trackIds} showAlbum={false} />
        ) : (
          <p className="empty-hint">{loading ? '加载中…' : '这里还没有曲目'}</p>
        )}
      </section>

      <footer className="view-foot">
        <span>歌词仅从本地文件或你自建服务器读取</span>
        <span>LyraFlow · 沉浸式歌词播放器</span>
      </footer>
    </div>
  );
}
