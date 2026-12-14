import { loadLyrics } from '@lyraflow/lyrics-core';
import { store, useAppState } from '../state/store';
import { useLibrary } from '../state/library';
import { formatTime } from '../data/library';
import type { Track } from '../data/library';
import { Icon } from './Icons';

const BADGE_LABEL: Record<string, string> = {
  eslrc: '逐字',
  lrc: '行级',
  ttml: 'TTML',
};

function badgesFor(track: Track) {
  if (!track.lyrics) return [{ text: '待补歌词', tone: 'muted' as const }];
  const doc = loadLyrics(track.lyrics);
  const badges: { text: string; tone: 'accent' | 'muted' | 'plain' }[] = [
    { text: BADGE_LABEL[track.lyricsFormat ?? 'lrc'] ?? '行级', tone: 'accent' },
  ];
  if (doc.lines.some((l) => l.translation)) badges.push({ text: '双语', tone: 'plain' });
  if (track.source === 'subsonic') badges.push({ text: '服务器', tone: 'plain' });
  if (track.source === 'local') badges.push({ text: '本地', tone: 'plain' });
  return badges;
}

export function TrackList({ trackIds, showAlbum = true }: { trackIds: string[]; showAlbum?: boolean }) {
  const state = useAppState();
  const { tracks } = useLibrary();
  const currentId = state.queue[state.index];
  const byId = new Map(tracks.map((t) => [t.id, t]));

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
        const track = byId.get(id);
        if (!track) return null;
        const isCurrent = id === currentId;
        const badges = badgesFor(track);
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
  const { albums, tracks } = useLibrary();
  const spotlight = albums.find((a) => a.id === state.spotlightAlbumId) ?? albums[0];

  return (
    <div className="view">
      <header className="view-head">
        <div>
          <p className="eyebrow">Library · 本地优先</p>
          <h1>发现</h1>
        </div>
        <div className="head-actions">
          <button type="button" className="search" onClick={() => store.set({ searchOpen: true })}>
            <Icon name="search" size={18} />
            <span className="search-placeholder">搜索歌曲、专辑、歌手</span>
            <kbd>⌘K</kbd>
          </button>
          <button type="button" className="icon-btn" onClick={() => store.set({ sourceOpen: true })} title="添加音源">
            <Icon name="plus" />
          </button>
        </div>
      </header>

      {spotlight && (
        <section className="spotlight glass">
          <img className="spotlight-cover" src={spotlight.cover} alt={`${spotlight.title} 封面`} />
          <div className="spotlight-body">
            <p className="eyebrow">本周聚焦 · {spotlight.year}</p>
            <h2>{spotlight.title}</h2>
            <p className="spotlight-artist">{spotlight.artist}</p>
            <p className="spotlight-desc">{spotlight.description}</p>
            <div className="spotlight-meta">
              <span>逐字同步</span>
              <span>双语对照</span>
              <span>{state.mode === 'drift' ? '浮空模式' : '流光模式'}</span>
            </div>
            <div className="spotlight-actions">
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => {
                  const ids = spotlight.trackIds.filter((id) => tracks.some((t) => t.id === id));
                  if (ids.length) store.playCollection(ids);
                }}
              >
                <Icon name="play" size={16} />
                开始聆听
              </button>
              <button type="button" className="btn btn--ghost" onClick={() => store.openAlbum(spotlight.id)}>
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
              <span>浮空</span>
              <span>92 BPM</span>
            </div>
          </div>
          <div className="spotlight-glow" aria-hidden="true" />
        </section>
      )}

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
          <span className="block-hint">
            {tracks.length} 首 · {state.sourceKind === 'demo' ? '演示曲库（原创歌词）' : state.sourceKind === 'local' ? '本地导入' : 'Navidrome'}
          </span>
        </div>
        <TrackList trackIds={tracks.map((t) => t.id)} />
      </section>

      <footer className="view-foot">
        <span>
          {state.sourceKind === 'demo'
            ? '演示曲库：不含任何第三方音频或版权歌词'
            : state.sourceKind === 'local'
              ? '本地文件：仅在本机播放'
              : 'Navidrome：音频流由你的服务器提供'}
        </span>
        <span>MIT License · LyraFlow 0.2.0</span>
      </footer>
    </div>
  );
}
