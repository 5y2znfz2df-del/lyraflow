import { useEffect, useMemo, useRef, useState } from 'react';
import { useLibrary } from '../state/library';
import { store } from '../state/store';
import { formatTime } from '../data/library';
import { Icon } from './Icons';

export function SearchPalette() {
  const { tracks, albums } = useLibrary();
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return tracks.slice(0, 8);
    return tracks
      .filter((t) => `${t.title} ${t.artist} ${t.album}`.toLowerCase().includes(q))
      .slice(0, 20);
  }, [query, tracks]);

  const albumHits = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return albums.filter((a) => `${a.title} ${a.artist}`.toLowerCase().includes(q)).slice(0, 4);
  }, [query, albums]);

  const play = (index: number) => {
    const track = results[index];
    if (!track) return;
    store.playTrack(track.id);
    store.set({ searchOpen: false });
  };

  return (
    <div className="modal-scrim modal-scrim--top" role="dialog" aria-modal="true" aria-label="搜索" onClick={() => store.set({ searchOpen: false })}>
      <div className="palette glass" onClick={(e) => e.stopPropagation()}>
        <div className="palette-input">
          <Icon name="search" size={18} />
          <input
            ref={inputRef}
            value={query}
            placeholder="搜索歌曲、专辑、歌手…"
            onChange={(e) => {
              setQuery(e.target.value);
              setCursor(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setCursor((c) => Math.min(results.length - 1, c + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setCursor((c) => Math.max(0, c - 1));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                play(cursor);
              } else if (e.key === 'Escape') {
                store.set({ searchOpen: false });
              }
            }}
          />
          <kbd>ESC</kbd>
        </div>

        <div className="palette-results">
          {results.map((track, index) => (
            <button
              key={track.id}
              type="button"
              className={`palette-row ${index === cursor ? 'is-active' : ''}`}
              onMouseEnter={() => setCursor(index)}
              onClick={() => play(index)}
            >
              <img src={track.cover} alt="" />
              <span className="palette-main">
                <strong>{track.title}</strong>
                <span>
                  {track.artist} · {track.album}
                </span>
              </span>
              <span className="palette-meta">{formatTime(track.duration)}</span>
            </button>
          ))}
          {results.length === 0 && <p className="empty-hint">没有匹配的歌曲</p>}
        </div>

        {albumHits.length > 0 && (
          <div className="palette-albums">
            <span className="palette-label">专辑</span>
            {albumHits.map((album) => (
              <button
                key={album.id}
                type="button"
                className="palette-chip"
                onClick={() => {
                  store.openAlbum(album.id);
                  store.set({ searchOpen: false });
                }}
              >
                <img src={album.cover} alt="" />
                {album.title}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
