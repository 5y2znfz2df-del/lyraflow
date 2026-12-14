/**
 * Navidrome / OpenSubsonic 接入层。
 *
 * 只在用户主动连接后工作：
 *   - 把服务器专辑注册进本地曲库（曲目懒加载，避免一次拉几百首）；
 *   - 播放走服务器签发的 stream URL（不下载、不缓存到公网）；
 *   - 歌词走 OpenSubsonic 的 getLyricsBySongId。
 */

import { SubsonicClient, type SubsonicAlbum, type SubsonicSong } from '@lyraflow/subsonic-client';
import type { Album, Track } from '../data/library';
import { registerTracks } from '../state/library';

let client: SubsonicClient | null = null;

export function setSubsonicClient(config: { baseUrl: string; username: string; password: string } | null): void {
  client = config && config.password ? new SubsonicClient(config) : null;
}

export function getSubsonicClient(): SubsonicClient | null {
  return client;
}

const hash = (s: string): string => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
};

function albumToLibrary(album: SubsonicAlbum): Album {
  const c = client;
  return {
    id: `nd-album-${album.id}`,
    title: album.name,
    artist: album.artist ?? 'Unknown',
    year: album.year ?? 0,
    cover: c ? c.coverArtUrl(album.coverArt ?? album.id, 600) : '',
    description: `来自 Navidrome · ${album.songCount ?? '?'} 首`,
    trackIds: [],
    source: 'subsonic',
    serverId: album.id,
  };
}

function songToTrack(song: SubsonicSong, album: Album): Track {
  const c = client;
  return {
    id: `nd-${song.id}`,
    title: song.title,
    artist: song.artist ?? album.artist,
    albumId: album.id,
    album: album.title,
    duration: song.duration ?? 0,
    ...(song.bpm ? { bpm: song.bpm } : {}),
    year: song.year ?? album.year,
    cover: album.cover,
    source: 'subsonic',
    serverId: song.id,
    serverAlbumId: album.serverId ?? '',
    ...(c ? { url: c.streamUrl(song.id) } : {}),
  };
}

/** 拉取专辑列表并注册（不拉歌曲，避免 N+1 请求）。 */
export async function syncSubsonicLibrary(limit = 40): Promise<number> {
  if (!client) throw new Error('尚未连接服务器');
  const albums = await client.getAlbums('alphabeticalByName', limit, 0);
  let count = 0;
  for (const raw of albums) {
    const album = albumToLibrary(raw);
    registerTracks([], album);
    count += 1;
  }
  return count;
}

/** 打开服务器专辑时按需拉取曲目。 */
export async function loadSubsonicAlbum(album: Album): Promise<Track[]> {
  if (!client) throw new Error('尚未连接服务器');
  if (!album.serverId) return [];
  const detail = await client.getAlbum(album.serverId);
  if (!detail?.songs?.length) return [];
  const tracks = detail.songs.map((song) => songToTrack(song, album));
  registerTracks(tracks, { ...album, trackIds: tracks.map((t) => t.id) });
  return tracks;
}

export async function fetchSubsonicLyrics(track: Track): Promise<string | null> {
  if (!client || !track.serverId) return null;
  const doc = await client.getLyrics(track.serverId, { title: track.title, artist: track.artist });
  if (!doc || doc.lines.length === 0) return null;
  // 客户端已经把结构化歌词转成 LyricsDocument；这里序列化回 LRC 以便复用导入通道
  return doc.lines
    .map((line) => {
      const words = line.words.length > 1
        ? line.words
            .map((w) => {
              const mm = String(Math.floor(w.start / 60)).padStart(2, '0');
              const ss = (w.start % 60).toFixed(2).padStart(5, '0');
              return `<${mm}:${ss}>${w.text}`;
            })
            .join('')
        : line.text;
      const mm = String(Math.floor(line.start / 60)).padStart(2, '0');
      const ss = (line.start % 60).toFixed(2).padStart(5, '0');
      const translation = line.translation
        ? `\n[${mm}:${ss}]${line.translation}`
        : '';
      return `[${mm}:${ss}]${words}${translation}`;
    })
    .join('\n');
}

export { hash as libraryHash };
