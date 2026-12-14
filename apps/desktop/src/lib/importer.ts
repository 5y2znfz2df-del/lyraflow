/**
 * 本地曲库导入。
 *
 * 两条路径：
 *   1. 浏览器：<input webkitdirectory> 选文件夹 → File 对象 → blob URL；
 *   2. Tauri：Rust 侧 scan_library 只扫描用户点名的目录 → convertFileSrc 播放。
 *
 * 不做的事：不读全盘、不解析私有加密歌词、不联网补封面。
 * 元数据解析策略：文件名「Artist - Title」优先，其次用文件夹名当专辑、文件名当标题；
 * 封面取同目录 cover/folder/front 图片，找不到就用程序化占位封面。
 */

import { coverSvg } from './covers';
import type { Album, Track } from '../data/library';
import { findTrack, registerTracks } from '../state/library';

const AUDIO_EXT = /\.(mp3|flac|m4a|aac|wav|ogg|opus|wma)$/i;
const LYRIC_EXT = /\.(lrc|ttml|xml)$/i;
const COVER_EXT = /^(cover|folder|front|album|artwork)\.(jpe?g|png|webp)$/i;

const hash = (s: string): string => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
};

export function parseTrackName(fileName: string, folder: string): { artist: string; title: string } {
  const base = fileName.replace(AUDIO_EXT, '').replace(/^\d{1,3}[\s._-]+/, '').trim();
  const sep = base.indexOf(' - ');
  if (sep > 0) {
    return { artist: base.slice(0, sep).trim(), title: base.slice(sep + 3).trim() };
  }
  return { artist: folder || '未知艺人', title: base || fileName };
}

interface TauriFile {
  path: string;
  name: string;
  extension: string;
  lyrics_path: string | null;
  cover_path: string | null;
  size: number;
}

interface TauriBridge {
  core: {
    invoke: <T>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
    convertFileSrc: (path: string) => string;
  };
}

function tauri(): TauriBridge | null {
  const w = window as unknown as { __TAURI__?: TauriBridge };
  return w.__TAURI__ ?? null;
}

export function isTauri(): boolean {
  return tauri() !== null;
}

/** 浏览器路径：从 <input webkitdirectory> 的 FileList 导入。 */
export async function importFromFiles(files: FileList | File[]): Promise<{ tracks: Track[]; album: Album } | null> {
  const list = Array.from(files);
  const audio = list.filter((f) => AUDIO_EXT.test(f.name));
  if (audio.length === 0) return null;

  const relative = (f: File) => (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
  const root = relative(audio[0]!).split('/')[0] ?? '本地音乐';
  const lyricByName = new Map<string, File>();
  const covers: File[] = [];
  for (const f of list) {
    if (LYRIC_EXT.test(f.name)) lyricByName.set(f.name.replace(LYRIC_EXT, '').toLowerCase(), f);
    if (COVER_EXT.test(f.name)) covers.push(f);
  }

  const coverFile = covers[0];
  const coverUrl = coverFile ? URL.createObjectURL(coverFile) : null;
  const albumId = `local-album-${hash(root)}`;
  const tracks: Track[] = [];

  for (const file of audio.sort((a, b) => relative(a).localeCompare(relative(b), 'zh-Hans-CN'))) {
    const dir = relative(file).split('/').slice(0, -1).join('/') || root;
    const { artist, title } = parseTrackName(file.name, dir.split('/').pop() ?? root);
    const lyric = lyricByName.get(file.name.replace(AUDIO_EXT, '').toLowerCase());
    let lyrics: string | undefined;
    if (lyric) lyrics = await lyric.text();

    tracks.push({
      id: `local-${hash(relative(file))}`,
      title,
      artist,
      albumId,
      album: root,
      duration: 0,
      year: new Date().getFullYear(),
      cover: coverUrl ?? coverSvg({ title: root, artist, c1: '#101218', c2: '#243049', c3: '#8fb6ff', motif: 'wave', seed: 7 }),
      source: 'local',
      url: URL.createObjectURL(file),
      audioPath: relative(file),
      ...(lyrics ? { lyrics, lyricsFormat: lyric!.name.endsWith('.ttml') || lyric!.name.endsWith('.xml') ? 'ttml' : 'lrc' } : {}),
    });
  }

  const album: Album = {
    id: albumId,
    title: root,
    artist: tracks[0]?.artist ?? '本地音乐',
    year: new Date().getFullYear(),
    cover: coverUrl ?? tracks[0]!.cover,
    description: `本地文件夹 · ${tracks.length} 首`,
    trackIds: tracks.map((t) => t.id),
    source: 'local',
  };

  registerTracks(tracks, album);
  return { tracks, album };
}

/** Tauri 路径：选目录 → Rust 扫描 → convertFileSrc。 */
export async function importFromTauri(pickedDir?: string): Promise<{ tracks: Track[]; album: Album } | null> {
  const bridge = tauri();
  if (!bridge) return null;

  const dir = pickedDir ?? (await bridge.core.invoke<string | null>('pick_library_folder'));
  if (!dir) return null;

  const scan = await bridge.core.invoke<{ root: string; files: TauriFile[]; truncated: boolean }>('scan_library', {
    dir,
    limit: 2000,
  });
  if (scan.files.length === 0) return null;

  const rootName = dir.split(/[\\/]/).filter(Boolean).pop() ?? '本地音乐';
  const albumId = `local-album-${hash(dir)}`;
  const tracks: Track[] = [];

  for (const file of scan.files) {
    const folder = file.path.split(/[\\/]/).slice(-2, -1)[0] ?? rootName;
    const { artist, title } = parseTrackName(file.name, folder);
    let lyrics: string | undefined;
    if (file.lyrics_path) {
      try {
        lyrics = await bridge.core.invoke<string>('read_text_file', { path: file.lyrics_path });
      } catch {
        lyrics = undefined;
      }
    }
    tracks.push({
      id: `local-${hash(file.path)}`,
      title,
      artist,
      albumId,
      album: rootName,
      duration: 0,
      year: new Date().getFullYear(),
      cover: file.cover_path
        ? bridge.core.convertFileSrc(file.cover_path)
        : coverSvg({ title: rootName, artist, c1: '#101218', c2: '#243049', c3: '#8fb6ff', motif: 'ridge', seed: 11 }),
      source: 'local',
      url: bridge.core.convertFileSrc(file.path),
      audioPath: file.path,
      ...(file.lyrics_path ? { lyricsPath: file.lyrics_path } : {}),
      ...(lyrics ? { lyrics, lyricsFormat: file.lyrics_path?.endsWith('.ttml') ? 'ttml' : 'lrc' } : {}),
    });
  }

  const album: Album = {
    id: albumId,
    title: rootName,
    artist: tracks[0]?.artist ?? '本地音乐',
    year: new Date().getFullYear(),
    cover: tracks[0]!.cover,
    description: `本地目录 · ${tracks.length} 首${scan.truncated ? '（已截断）' : ''}`,
    trackIds: tracks.map((t) => t.id),
    source: 'local',
  };

  registerTracks(tracks, album);
  saveTauriLibrary(dir, scan.files);
  return { tracks, album };
}

/** Tauri 下记住目录与文件清单，下次启动自动恢复（web 端 blob URL 无法跨会话，故不持久化）。 */
const TAURI_LIBRARY_KEY = 'lyraflow.tauriLibrary.v1';

function saveTauriLibrary(root: string, files: TauriFile[]): void {
  try {
    localStorage.setItem(TAURI_LIBRARY_KEY, JSON.stringify({ root, files, savedAt: Date.now() }));
  } catch {
    // ignore
  }
}

export async function restoreTauriLibrary(): Promise<number> {
  const bridge = tauri();
  if (!bridge) return 0;
  let parsed: { root: string; files: TauriFile[] } | null = null;
  try {
    parsed = JSON.parse(localStorage.getItem(TAURI_LIBRARY_KEY) ?? 'null');
  } catch {
    parsed = null;
  }
  if (!parsed?.files?.length) return 0;

  const albumId = `local-album-${hash(parsed.root)}`;
  const rootName = parsed.root.split(/[\\/]/).filter(Boolean).pop() ?? '本地音乐';
  const tracks: Track[] = parsed.files.map((file) => {
    const folder = file.path.split(/[\\/]/).slice(-2, -1)[0] ?? rootName;
    const { artist, title } = parseTrackName(file.name, folder);
    return {
      id: `local-${hash(file.path)}`,
      title,
      artist,
      albumId,
      album: rootName,
      duration: 0,
      year: new Date().getFullYear(),
      cover: file.cover_path
        ? bridge.core.convertFileSrc(file.cover_path)
        : coverSvg({ title: rootName, artist, c1: '#101218', c2: '#243049', c3: '#8fb6ff', motif: 'ridge', seed: 11 }),
      source: 'local',
      url: bridge.core.convertFileSrc(file.path),
      audioPath: file.path,
      ...(file.lyrics_path ? { lyricsPath: file.lyrics_path } : {}),
    };
  });

  registerTracks(tracks, {
    id: albumId,
    title: rootName,
    artist: tracks[0]?.artist ?? '本地音乐',
    year: new Date().getFullYear(),
    cover: tracks[0]!.cover,
    description: `本地目录 · ${tracks.length} 首（已恢复）`,
    trackIds: tracks.map((t) => t.id),
    source: 'local',
  });
  return tracks.length;
}

/** 更新曲目时长（音频 loadedmetadata 后调用）。 */
export function updateTrackDuration(trackId: string, duration: number): void {
  if (!Number.isFinite(duration) || duration <= 0) return;
  const track = findTrack(trackId);
  if (!track || Math.abs(track.duration - duration) < 1) return;
  registerTracks([{ ...track, duration }]);
}
