import { loadLyrics } from '@lyraflow/lyrics-core';
import { albums, formatTime, trackById, tracksWithCovers } from '../data/library';
import { store, useAppState } from '../state/store';
import { Icon } from './Icons';

const BADGE_LABEL: Record<string, string> = {
  eslrc: '逐字',
  lrc: '行级',
  ttml: 'TTML',
};

function badgesFor(trackId: string) {
  const track = trackById.get(trackId);
  if (!track?.lyrics) return [{ text: '待补歌词', tone: 'muted' as const }];
  const doc = loadLyrics(track.lyrics);
  const badges: { text: string; tone: 'accent' | 'muted' | 'plain' }[] = [
    { text: BADGE_LABEL[track.lyricsFormat ?? 'lrc'] ?? '行级', tone: 'accent' },
  ];
  if (doc.lines.some((l) => l.translation)) badges.push({ text: '双语', tone: 'plain' });
  return badges;
}

export function TrackList({ trackIds, showAlbum = true }: { trackIds: string[]; showAlbum?: boolean }) {
  const state = useAppState();
  const currentId = state.queue[state.index];

  return (
    <div className="track-list">
      <div className={`track-row track-row--head ${showAlbum ? '' : 'no-album'}`}>
        <span className="col-index">#</span>
        <span />
        <span className="col-title">曲目</span>
        {showAlbum && <span className="col-album">专辑</span>}
        <span className="col-badges" />
        <span className="col-time">时长</span>
      </div>
      {trackIds.map((id, i) => {
        const track = trackById.get(id);
        if (!track) return null;
        const isCurrent = id === currentId;
        const badges = badgesFor(id);
        return (
          <button
            key={id}
            type="button"
            className={`track-row ${isCurrent ? 'is-current' : ''}`}
            onClick={() => {
              store.set({ queue: trackIds, index: i });
              store.playTrack(id);
            }}
          >
            <span className="col-index">
              <span className="index-num">{String(i + 1).padStart(2, '0')}</span>
              <span className="index-play">
                <Icon name={isCurrent && state.playing ? 'pause' : 'play'} size={14} />
              </span>
            </span>
            <img className="track-cover" src={track.cover} alt="" loading="lazy" />
            <span className="col-title">
              <span className="track-title">{track.title}</span>
              <span className="track-artist">{track.artist}</span>
            </span>
            {showAlbum && <span className="col-album">{track.album}</span>}
            <span className="col-badges">
              {badges.map((b) => (
                <em key={`${b.text}-${b.tone}`} className={`badge badge--${b.tone}`}>
                  {b.text}
                </em>
              ))}
            </span>
            <span className="col-time">{formatTime(track.duration)}</span>
          </button>
        );
      })}
    </div>
  );
}

export function LibraryView() {
  const state = useAppState();

  return (
    <div className="view">
      <header className="view-head">
        <div>
          <p className="eyebrow">Library · 本地优先</p>
          <h1>发现</h1>
        </div>
        <div className="head-actions">
          <label className="search">
            <Icon name="search" size={18} />
            <input placeholder="搜索歌曲、专辑、歌手" aria-label="搜索" />
            <kbd>⌘K</kbd>
          </label>
          <button type="button" className="icon-btn" onClick={() => store.set({ sourceOpen: true })} title="添加音源">
            <Icon name="plus" />
          </button>
        </div>
      </header>

      <section className="spotlight glass">
        <img className="spotlight-cover" src={albums[0]!.cover} alt={`${albums[0]!.title} 封面`} />
        <div className="spotlight-body">
          <p className="eyebrow">本周聚焦 · {albums[0]!.year}</p>
          <h2>{albums[0]!.title}</h2>
          <p className="spotlight-artist">{albums[0]!.artist}</p>
          <p className="spotlight-desc">{albums[0]!.description}</p>
          <div className="spotlight-meta">
            <span>全部逐字</span>
            <span>双语对照</span>
            <span>92 BPM</span>
          </div>
          <div className="spotlight-actions">
            <button type="button" className="btn btn--primary" onClick={() => store.playPlaylist('p1')}>
              <Icon name="play" size={16} />
              开始聆听
            </button>
            <button type="button" className="btn btn--ghost" onClick={() => store.openAlbum(albums[0]!.id)}>
              查看专辑
            </button>
          </div>
        </div>
        <div className="spotlight-lyric" aria-hidden="true">
          <span className="sl-label">LYRICS · 逐字同步</span>
          <p className="sl-line sl-line--lit">夜航 夜航 别问我去哪里</p>
          <p className="sl-line">月光是唯一的坐标</p>
          <p className="sl-line sl-line--dim">把昨天留在岸</p>
          <div className="sl-meta">
            <span>流光</span>
            <span>92 BPM</span>
          </div>
        </div>
        <div className="spotlight-glow" aria-hidden="true" />
      </section>

      <section className="block">
        <div className="block-head">
          <h3>最近添加</h3>
          <button type="button" className="link-btn" onClick={() => store.set({ sourceOpen: true })}>
            管理资料库
          </button>
        </div>
        <div className="poster-grid">
          {albums.map((album) => (
            <button key={album.id} type="button" className="poster" onClick={() => store.openAlbum(album.id)}>
              <span className="poster-art">
                <img src={album.cover} alt={`${album.title} 封面`} loading="lazy" />
                <span className="poster-play">
                  <Icon name="play" size={18} />
                </span>
              </span>
              <span className="poster-title">{album.title}</span>
              <span className="poster-meta">
                {album.artist} · {album.year}
              </span>
            </button>
          ))}
        </div>
      </section>

      <section className="block">
        <div className="block-head">
          <h3>全部歌曲</h3>
          <span className="block-hint">{tracksWithCovers.length} 首 · 演示曲库（原创歌词）</span>
        </div>
        <TrackList trackIds={tracksWithCovers.map((t) => t.id)} />
      </section>

      <footer className="view-foot">
        <span>
          {state.sourceKind === 'demo'
            ? '演示曲库：不含任何第三方音频或版权歌词'
            : state.sourceKind === 'local'
              ? '本地文件：仅在本机播放'
              : 'Navidrome：音频流由你的服务器提供'}
        </span>
        <span>MIT License · LyraFlow 0.1.0</span>
      </footer>
    </div>
  );
}
