/**
 * 应用状态：不引入 zustand/redux，用 40 行实现一个够用的外部 store。
 * 目的：核心逻辑（歌词引擎、渲染器）保持零框架依赖，方便复用到未来移动端。
 *
 * 曲库不在这里（见 state/library.ts）：曲库变化少、播放状态变化多，分开渲染更省。
 */

import { useSyncExternalStore } from 'react';
import type { LyricMode, LyricStyle } from '@lyraflow/renderer';
import { DEFAULT_STYLE } from '@lyraflow/renderer';
import type { SubsonicConfig } from '@lyraflow/subsonic-client';
import { findTrack, getLibrary } from './library';
import { loadSettings, type DockStyle } from '../lib/persist';
import type { Track } from '../data/library';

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
  blur: number;
  grain: number;
  reducedMotion: boolean;
  /** 播放页控制条：影院（极简胶囊）/ 完整 */
  dockStyle: DockStyle;
  /** 自定义背景图（data URL） */
  backgroundImage: string | null;
  /** 从封面取色的手动主题（hex）；null 表示用歌词推导 */
  coverTheme: string | null;
  settingsOpen: boolean;
  sourceOpen: boolean;
  queueOpen: boolean;
  searchOpen: boolean;
  shortcutsOpen: boolean;
  sourceKind: SourceKind;
  subsonic: SubsonicConfig | null;
  subsonicStatus: 'idle' | 'checking' | 'ok' | 'error';
  subsonicError: string | null;
  /** 本地导入的歌词覆盖（trackId -> 文本） */
  lyricOverrides: Record<string, string>;
  /** 本地音频 URL（trackId -> blob url / convertFileSrc） */
  audioUrls: Record<string, string>;
  toast: string | null;
}

const persisted = typeof localStorage !== 'undefined' ? loadSettings() : null;

const initialState: AppState = {
  view: 'library',
  playlistId: null,
  spotlightAlbumId: 'a1',
  queue: getLibrary().tracks.map((t) => t.id),
  index: 0,
  playing: false,
  volume: persisted?.volume ?? 0.8,
  mode: persisted?.mode ?? 'drift',
  style: { ...DEFAULT_STYLE, ...(persisted?.style ?? {}) },
  themeVariant: persisted?.themeVariant ?? 0,
  offset: persisted?.offset ?? 0,
  blur: persisted?.blur ?? 30,
  grain: persisted?.grain ?? 0.05,
  reducedMotion: persisted?.reducedMotion ?? false,
  dockStyle: persisted?.dockStyle ?? 'cinema',
  backgroundImage: persisted?.backgroundImage ?? null,
  coverTheme: persisted?.coverTheme ?? null,
  settingsOpen: false,
  sourceOpen: false,
  queueOpen: false,
  searchOpen: false,
  shortcutsOpen: false,
  sourceKind: 'demo',
  subsonic: persisted?.subsonic
    ? { baseUrl: persisted.subsonic.baseUrl, username: persisted.subsonic.username, password: '' }
    : null,
  subsonicStatus: 'idle',
  subsonicError: null,
  lyricOverrides: {},
  audioUrls: {},
  toast: null,
};

// 恢复上次播放的曲目（存在时才生效）
if (persisted?.lastTrackId) {
  const idx = initialState.queue.indexOf(persisted.lastTrackId);
  if (idx >= 0) initialState.index = idx;
}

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
    return findTrack(this.state.queue[this.state.index] ?? '');
  }

  /** 播放某首；不在队列里就追加到当前曲目之后。 */
  playTrack(trackId: string, options: { openNowPlaying?: boolean } = {}): void {
    if (!findTrack(trackId)) return;
    const existing = this.state.queue.indexOf(trackId);
    if (existing >= 0) {
      this.set({ index: existing, playing: true, ...(options.openNowPlaying === false ? {} : { view: 'now' as View }) });
      return;
    }
    const queue = [...this.state.queue];
    queue.splice(this.state.index + 1, 0, trackId);
    this.set({ queue, index: this.state.index + 1, playing: true, ...(options.openNowPlaying === false ? {} : { view: 'now' as View }) });
  }

  /** 用一组曲目替换队列并从第一首开始。 */
  playCollection(trackIds: string[], options: { openNowPlaying?: boolean } = {}): void {
    const valid = trackIds.filter((id) => findTrack(id));
    if (valid.length === 0) return;
    this.set({
      queue: valid,
      index: 0,
      playing: true,
      ...(options.openNowPlaying === false ? {} : { view: 'now' as View }),
    });
  }

  playPlaylist(playlistId: string): void {
    const playlist = getLibrary().playlists.find((p) => p.id === playlistId);
    if (!playlist) return;
    this.set({ playlistId });
    this.playCollection(playlist.trackIds);
  }

  next(): void {
    const { queue, index } = this.state;
    if (queue.length === 0) return;
    for (let step = 1; step <= queue.length; step += 1) {
      const candidate = (index + step) % queue.length;
      if (findTrack(queue[candidate] ?? '')) {
        this.set({ index: candidate, playing: true });
        return;
      }
    }
  }

  prev(): void {
    const { queue, index } = this.state;
    if (queue.length === 0) return;
    for (let step = 1; step <= queue.length; step += 1) {
      const candidate = (index - step + queue.length * 2) % queue.length;
      if (findTrack(queue[candidate] ?? '')) {
        this.set({ index: candidate, playing: true });
        return;
      }
    }
  }

  /** 队列操作：立刻播放 / 下一首播放 / 移除 / 上移下移。 */
  jumpTo(index: number): void {
    if (index < 0 || index >= this.state.queue.length) return;
    this.set({ index, playing: true });
  }

  enqueueNext(trackId: string): void {
    if (!findTrack(trackId)) return;
    const queue = this.state.queue.filter((id) => id !== trackId);
    queue.splice(this.state.index + 1, 0, trackId);
    this.set({ queue });
  }

  removeFromQueue(index: number): void {
    const queue = [...this.state.queue];
    if (index < 0 || index >= queue.length) return;
    queue.splice(index, 1);
    const nextIndex = Math.min(this.state.index, Math.max(0, queue.length - 1));
    this.set({ queue, index: nextIndex });
  }

  moveInQueue(from: number, to: number): void {
    const queue = [...this.state.queue];
    if (from < 0 || from >= queue.length || to < 0 || to >= queue.length) return;
    const [item] = queue.splice(from, 1);
    if (!item) return;
    queue.splice(to, 0, item);
    let index = this.state.index;
    if (index === from) index = to;
    else if (from < index && to >= index) index -= 1;
    else if (from > index && to <= index) index += 1;
    this.set({ queue, index });
  }

  openAlbum(albumId: string): void {
    this.set({ playlistId: albumId, view: 'playlist' });
  }

  patchStyle(patch: Partial<LyricStyle>): void {
    this.set({ style: { ...this.state.style, ...patch } });
  }

  cycleMode(): void {
    const modes: LyricMode[] = ['flow', 'float', 'chorus', 'mindscape', 'minimal', 'drift'];
    const i = modes.indexOf(this.state.mode);
    this.set({ mode: modes[(i + 1) % modes.length]! });
  }
}

export const store = new Store();

export function useAppState(): AppState {
  return useSyncExternalStore(store.subscribe, () => store.snapshot, () => store.snapshot);
}
