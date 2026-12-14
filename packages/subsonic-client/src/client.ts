/**
 * OpenSubsonic（Navidrome / Airsonic / Gonic）客户端。
 *
 * 只做「用户自己的服务器」这一种接口：
 *   - 浏览专辑 / 歌单 / 搜索
 *   - 取流（由 <audio> 直接播放）
 *   - 取结构化歌词（服务器已授权的歌词，见 docs/03 合规边界）
 *
 * 不支持也不计划支持：第三方歌词站点抓取、账号共享、绕过服务器鉴权。
 */

import { md5 } from './md5';
import type { LyricsDocument } from '@lyraflow/lyrics-core';
import { loadLyrics, loadSubsonicLyrics } from '@lyraflow/lyrics-core';

export interface SubsonicConfig {
  baseUrl: string;
  username: string;
  password: string;
  clientName?: string;
  apiVersion?: string;
}

export interface SubsonicSong {
  id: string;
  title: string;
  artist?: string;
  album?: string;
  albumId?: string;
  duration?: number;
  bpm?: number;
  coverArt?: string;
  track?: number;
  year?: number;
}

export interface SubsonicAlbum {
  id: string;
  name: string;
  artist?: string;
  coverArt?: string;
  songCount?: number;
  year?: number;
  songs?: SubsonicSong[];
}

export interface SubsonicPlaylist {
  id: string;
  name: string;
  songCount?: number;
  coverArt?: string;
  songs?: SubsonicSong[];
}

export class SubsonicError extends Error {
  constructor(
    message: string,
    readonly code?: number,
  ) {
    super(message);
    this.name = 'SubsonicError';
  }
}

interface ResponseEnvelope {
  'subsonic-response'?: {
    status: string;
    version?: string;
    error?: { code: number; message: string };
    [key: string]: unknown;
  };
}

const SALT_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

function randomSalt(length = 12): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => SALT_ALPHABET[b % SALT_ALPHABET.length]).join('');
}

export class SubsonicClient {
  private readonly config: Required<SubsonicConfig>;

  constructor(config: SubsonicConfig) {
    this.config = {
      clientName: 'LyraFlow',
      apiVersion: '1.16.1',
      ...config,
      baseUrl: config.baseUrl.replace(/\/+$/, ''),
    };
  }

  /** 鉴权参数：token 认证（不把明文密码放进 URL）。 */
  authParams(): Record<string, string> {
    const salt = randomSalt();
    return {
      u: this.config.username,
      t: md5(this.config.password + salt),
      s: salt,
      v: this.config.apiVersion,
      c: this.config.clientName,
      f: 'json',
    };
  }

  endpointUrl(name: string, params: Record<string, string | number | undefined> = {}): string {
    const url = new URL(`${this.config.baseUrl}/rest/${name}.view`);
    const merged = { ...this.authParams(), ...params };
    for (const [key, value] of Object.entries(merged)) {
      if (value !== undefined) url.searchParams.set(key, String(value));
    }
    return url.toString();
  }

  async request<T = Record<string, unknown>>(
    name: string,
    params: Record<string, string | number | undefined> = {},
  ): Promise<T> {
    let response: Response;
    try {
      response = await fetch(this.endpointUrl(name, params), { headers: { Accept: 'application/json' } });
    } catch (error) {
      throw new SubsonicError(
        `无法连接服务器：${error instanceof Error ? error.message : String(error)}（检查地址、网络与 CORS）`,
      );
    }
    if (!response.ok) throw new SubsonicError(`服务器返回 HTTP ${response.status}`);
    const json = (await response.json()) as ResponseEnvelope;
    const body = json['subsonic-response'];
    if (!body) throw new SubsonicError('响应不是 Subsonic 格式（检查 baseUrl 是否包含 /rest）');
    if (body.status !== 'ok') {
      throw new SubsonicError(body.error?.message ?? '未知错误', body.error?.code);
    }
    return body as T;
  }

  async ping(): Promise<{ ok: true; version?: string }> {
    const body = await this.request<{ status: string; version?: string }>('ping');
    return { ok: true, ...(body.version ? { version: body.version } : {}) };
  }

  async getAlbums(type = 'alphabeticalByName', size = 30, offset = 0): Promise<SubsonicAlbum[]> {
    const body = await this.request<{ albumList2?: { album?: SubsonicAlbum[] } }>('getAlbumList2', { type, size, offset });
    return body.albumList2?.album ?? [];
  }

  async getAlbum(id: string): Promise<SubsonicAlbum | null> {
    const body = await this.request<{ album?: SubsonicAlbum }>('getAlbum', { id });
    return body.album ?? null;
  }

  async getPlaylists(): Promise<SubsonicPlaylist[]> {
    const body = await this.request<{ playlists?: { playlist?: SubsonicPlaylist[] } }>('getPlaylists');
    return body.playlists?.playlist ?? [];
  }

  async getPlaylist(id: string): Promise<SubsonicPlaylist | null> {
    const body = await this.request<{ playlist?: SubsonicPlaylist }>('getPlaylist', { id });
    return body.playlist ?? null;
  }

  async search(query: string, count = 20): Promise<{ songs: SubsonicSong[]; albums: SubsonicAlbum[] }> {
    const body = await this.request<{ searchResult3?: { song?: SubsonicSong[]; album?: SubsonicAlbum[] } }>('search3', {
      query,
      songCount: count,
      albumCount: count / 2,
    });
    return { songs: body.searchResult3?.song ?? [], albums: body.searchResult3?.album ?? [] };
  }

  /** 直链流地址，交给 <audio> 播放；不做二次分发。 */
  streamUrl(id: string, options: { maxBitRate?: number; format?: string } = {}): string {
    return this.endpointUrl('stream', { id, ...options });
  }

  coverArtUrl(id: string, size = 600): string {
    return this.endpointUrl('getCoverArt', { id, size });
  }

  /**
   * 歌词：优先 OpenSubsonic 结构化歌词（getLyricsBySongId），
   * 回退到旧接口 getLyrics（纯文本，可能是 LRC）。
   * 服务器没有歌词时返回 null —— 由 UI 引导用户导入本地 LRC，而不是去抓取。
   */
  async getLyrics(songId: string, meta: { title?: string; artist?: string } = {}): Promise<LyricsDocument | null> {
    try {
      const body = await this.request<{
        lyricsList?: { structuredLyrics?: Parameters<typeof loadSubsonicLyrics>[0][] };
      }>('getLyricsBySongId', { id: songId });
      const list = body.lyricsList?.structuredLyrics ?? [];
      if (list.length > 0) {
        const best = [...list].sort((a, b) => Number(Boolean(b.synced)) - Number(Boolean(a.synced)))[0]!;
        return loadSubsonicLyrics(best);
      }
    } catch {
      // 老服务器没有该接口，继续回退
    }

    try {
      const body = await this.request<{ lyrics?: { value?: string } }>('getLyrics', {
        artist: meta.artist,
        title: meta.title,
      });
      const value = body.lyrics?.value;
      if (value && value.trim()) return loadLyrics(value);
    } catch {
      // ignore
    }
    return null;
  }
}
