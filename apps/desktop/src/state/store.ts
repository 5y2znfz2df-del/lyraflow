/**
 * 应用状态：不引入 zustand/redux，用 40 行实现一个够用的外部 store。
 * 目的：核心逻辑（歌词引擎、渲染器）保持零框架依赖，方便复用到未来移动端。
 */

import { useSyncExternalStore } from 'react';
import type { LyricMode, LyricStyle } from '@lyraflow/renderer';
import { DEFAULT_STYLE } from '@lyraflow/renderer';
import type { SubsonicConfig } from '@lyraflow/subsonic-client';
import { playlists, trackById, tracksWithCovers, albumById, type Track } from '../data/library';

export type View = 'library' | 'playlist' | 'now';
export type SourceKind = 'demo' | 'local' | 'subsonic';

export interface AppState {
  view: View;
  playlistId: string | null;
  spotlightAlbumId: string;
  queue: string[];
  index: number;
  playing: boolean;
  volume: number;
  mode: LyricMode;
  style: LyricStyle;
  /** 主题变体：0 = AI 自动，1..3 = 同歌曲的其它氛围 */
  themeVariant: number;
  /** 歌词对齐偏移（秒），正数 = 歌词延后 */
  offset: number;
  /** 背景模糊与颗粒 */
  blur: number;
  grain: number;
  reducedMotion: boolean;
  settingsOpen: boolean;
  sourceOpen: boolean;
  sourceKind: SourceKind;
  subsonic: SubsonicConfig | null;
  subsonicStatus: 'idle' | 'checking' | 'ok' | 'error';
  subsonicError: string | null;
  /** 本地导入的歌词覆盖（trackId -> 文本） */
  lyricOverrides: Record<string, string>;
  /** 本地音频 URL（trackId -> blob url） */
  audioUrls: Record<string, string>;
  toast: string | null;
}

const initialState: AppState = {
  view: 'library',
  playlistId: null,
  spotlightAlbumId: 'a1',
  queue: tracksWithCovers.map((t) => t.id),
  index: 0,
  playing: false,
  volume: 0.8,
  mode: 'flow',
  style: { ...DEFAULT_STYLE },
  themeVariant: 0,
  offset: 0,
  blur: 30,
  grain: 0.05,
  reducedMotion: false,
  settingsOpen: false,
  sourceOpen: false,
  sourceKind: 'demo',
  subsonic: null,
  subsonicStatus: 'idle',
  subsonicError: null,
  lyricOverrides: {},
  audioUrls: {},
  toast: null,
};

class Store {
  private state: AppState = initialState;
  private listeners = new Set<() => void>();
  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  get snapshot(): AppState {
    return this.state;
  }

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  set(patch: Partial<AppState> | ((s: AppState) => Partial<AppState>)): void {
    const next = typeof patch === 'function' ? patch(this.state) : patch;
    this.state = { ...this.state, ...next };
    for (const fn of this.listeners) fn();
  }

  notify(message: string): void {
    this.set({ toast: message });
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.set({ toast: null }), 2600);
  }

  currentTrack(): Track | null {
    return trackById.get(this.state.queue[this.state.index] ?? '') ?? null;
  }

  playTrack(trackId: string, options: { openNowPlaying?: boolean } = {}): void {
    const existing = this.state.queue.indexOf(trackId);
    const queue = existing >= 0 ? this.state.queue : [...this.state.queue, trackId];
    const index = existing >= 0 ? existing : queue.length - 1;
    this.set({ queue, index, playing: true, ...(options.openNowPlaying === false ? {} : { view: 'now' as View }) });
  }

  playPlaylist(playlistId: string): void {
    const playlist = playlists.find((p) => p.id === playlistId);
    if (!playlist || playlist.trackIds.length === 0) return;
    this.set({ queue: [...playlist.trackIds], index: 0, playing: true, playlistId, view: 'now' });
  }

  next(): void {
    const { queue, index } = this.state;
    if (queue.length === 0) return;
    this.set({ index: (index + 1) % queue.length, playing: true });
  }

  prev(): void {
    const { queue, index } = this.state;
    if (queue.length === 0) return;
    this.set({ index: (index - 1 + queue.length) % queue.length, playing: true });
  }

  openAlbum(albumId: string): void {
    const album = albumById.get(albumId);
    if (!album) return;
    this.set({ playlistId: albumId, view: 'playlist' });
  }

  patchStyle(patch: Partial<LyricStyle>): void {
    this.set({ style: { ...this.state.style, ...patch } });
  }
}

export const store = new Store();

export function useAppState(): AppState {
  return useSyncExternalStore(store.subscribe, () => store.snapshot, () => store.snapshot);
}
