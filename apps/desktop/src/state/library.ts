/**
 * 曲库注册表。
 *
 * 演示曲库是种子数据；用户导入的本地文件夹、Navidrome 专辑都会注册进来。
 * 用独立的 external store 而不是塞进 AppState：曲库变化频率低，
 * 而播放时间/UI 状态变化频率高，分开可以让列表组件只在真正需要时重渲染。
 */

import { useSyncExternalStore } from 'react';
import {
  albums as seedAlbums,
  playlists as seedPlaylists,
  tracksWithCovers as seedTracks,
  type Album,
  type Playlist,
  type Track,
} from '../data/library';

export interface LibrarySnapshot {
  tracks: Track[];
  albums: Album[];
  playlists: Playlist[];
}

const initial: LibrarySnapshot = {
  tracks: seedTracks,
  albums: seedAlbums,
  playlists: seedPlaylists,
};

let snapshot: LibrarySnapshot = initial;
const listeners = new Set<() => void>();

function emit(): void {
  for (const fn of listeners) fn();
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function useLibrary(): LibrarySnapshot {
  return useSyncExternalStore(subscribe, () => snapshot, () => snapshot);
}

export function getLibrary(): LibrarySnapshot {
  return snapshot;
}

export function findTrack(id: string): Track | null {
  return snapshot.tracks.find((t) => t.id === id) ?? null;
}

export function findAlbum(id: string): Album | null {
  return snapshot.albums.find((a) => a.id === id) ?? null;
}

export function findPlaylist(id: string): Playlist | null {
  return snapshot.playlists.find((p) => p.id === id) ?? null;
}

/** 注册（或更新）曲目；同时可挂上一个专辑。 */
export function registerTracks(tracks: Track[], album?: Album): void {
  if (tracks.length === 0 && !album) return;
  const map = new Map(snapshot.tracks.map((t) => [t.id, t]));
  for (const track of tracks) map.set(track.id, track);
  const albums = album
    ? [...snapshot.albums.filter((a) => a.id !== album.id), album]
    : snapshot.albums;
  snapshot = { ...snapshot, tracks: [...map.values()], albums };
  emit();
}

export function registerAlbum(album: Album): void {
  snapshot = { ...snapshot, albums: [...snapshot.albums.filter((a) => a.id !== album.id), album] };
  emit();
}

export function unregisterTrack(id: string): void {
  snapshot = { ...snapshot, tracks: snapshot.tracks.filter((t) => t.id !== id) };
  emit();
}

/** 重置回演示曲库（设置页的「恢复演示曲库」）。 */
export function resetLibrary(): void {
  snapshot = initial;
  emit();
}

export { seedTracks, seedAlbums, seedPlaylists };
