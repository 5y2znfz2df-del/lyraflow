import { albumById, formatTime, playlistById, trackById, tracksWithCovers } from '../data/library';
import { store, useAppState } from '../state/store';
import { Icon } from './Icons';
import { TrackList } from './LibraryView';

export function PlaylistView() {
  const state = useAppState();
  const album = state.playlistId ? albumById.get(state.playlistId) : undefined;
  const playlist = state.playlistId ? playlistById.get(state.playlistId) : undefined;

  const title = album?.title ?? playlist?.name ?? '播放列表';
  const artist = album?.artist ?? 'LyraFlow 歌单';
  const description = album?.description ?? playlist?.description ?? '';
  const cover = album?.cover ?? playlist?.cover ?? tracksWithCovers[0]!.cover;
  const trackIds = album?.trackIds ?? playlist?.trackIds ?? [];
  const totalSeconds = trackIds.reduce((sum, id) => sum + (trackById.get(id)?.duration ?? 0), 0);

  return (
    <div className="view">
      <header className="playlist-head">
        <img className="playlist-cover" src={cover} alt={`${title} 封面`} />
        <div className="playlist-info">
          <p className="eyebrow">{album ? '专辑' : '歌单'} · {album?.year ?? 2026}</p>
          <h1>{title}</h1>
          <p className="playlist-artist">{artist}</p>
          <p className="playlist-desc">{description}</p>
          <p className="playlist-meta">
            {trackIds.length} 首 · {formatTime(totalSeconds)} · 逐字歌词 {trackIds.filter((id) => trackById.get(id)?.lyricsFormat === 'eslrc').length} 首
          </p>
          <div className="spotlight-actions">
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => {
                store.set({ queue: [...trackIds], index: 0, playing: true, view: 'now' });
              }}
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
        <TrackList trackIds={trackIds} showAlbum={false} />
      </section>

      <footer className="view-foot">
        <span>歌词仅从本地文件或你自建服务器读取</span>
        <span>LyraFlow · 沉浸式歌词播放器</span>
      </footer>
    </div>
  );
}
