import { Icon } from './Icons';
import { playlists } from '../data/library';
import { store, useAppState } from '../state/store';

export function Sidebar() {
  const state = useAppState();

  return (
    <aside className="rail">
      <div className="rail-brand">
        <div className="brand-mark" aria-hidden="true">
          <span>L</span>
        </div>
        <div className="brand-text">
          <strong>LyraFlow</strong>
          <span>immersive lyrics</span>
        </div>
      </div>

      <nav className="rail-nav">
        <button
          type="button"
          className={`rail-item ${state.view === 'library' ? 'is-active' : ''}`}
          onClick={() => store.set({ view: 'library', playlistId: null })}
        >
          <Icon name="disc" />
          <span>发现</span>
        </button>
        <button type="button" className="rail-item" onClick={() => store.notify('「我喜欢的」在 v0.2 接入（需本地索引）')}>
          <Icon name="heart" />
          <span>我喜欢的</span>
        </button>
        <button type="button" className="rail-item" onClick={() => store.notify('队列功能在 MVP · 第 3 周（见 docs/02）')}>
          <Icon name="queue" />
          <span>播放队列</span>
        </button>
      </nav>

      <div className="rail-section">
        <div className="rail-label">歌单</div>
        {playlists.map((playlist) => (
          <button
            key={playlist.id}
            type="button"
            className={`rail-item rail-item--playlist ${state.playlistId === playlist.id ? 'is-active' : ''}`}
            onClick={() => store.set({ view: 'playlist', playlistId: playlist.id })}
          >
            <img src={playlist.cover} alt="" />
            <span>{playlist.name}</span>
          </button>
        ))}
      </div>

      <div className="rail-section rail-section--grow">
        <div className="rail-note">
          <span>演示曲库</span>
          <strong>8 首 · 3 篇逐字歌词</strong>
          <em>不含任何第三方音频或版权歌词</em>
        </div>
      </div>

      <div className="rail-foot">
        <button type="button" className="rail-item rail-item--small" onClick={() => store.set({ sourceOpen: true })}>
          <Icon name="cloud" size={18} />
          <span>音源</span>
        </button>
        <button type="button" className="rail-item rail-item--small" onClick={() => store.set({ settingsOpen: true })}>
          <Icon name="sliders" size={18} />
          <span>外观</span>
        </button>
        <div className="rail-meta">
          MIT · v0.1.0
          <br />
          本地优先 · 不抓取音频
        </div>
      </div>
    </aside>
  );
}
