/**
 * 设置持久化（localStorage）。
 *
 * 只存「偏好」，不存密码与音频：
 *   - Navidrome 只保存 baseUrl / username，密码留在内存，重连时再输入；
 *   - 本地音频的 blob URL 不持久化（刷新即失效），Tauri 下用文件路径重新生成；
 *   - 自定义背景图以 data URL 保存，限制 2MB，避免撑爆 localStorage。
 */

import type { LyricMode, LyricStyle } from '@lyraflow/renderer';

const KEY = 'lyraflow.settings.v1';

export type DockStyle = 'cinema' | 'full';

export interface PersistedSettings {
  version: 1;
  mode?: LyricMode;
  style?: LyricStyle;
  themeVariant?: number;
  offset?: number;
  blur?: number;
  grain?: number;
  reducedMotion?: boolean;
  dockStyle?: DockStyle;
  volume?: number;
  backgroundImage?: string | null;
  coverTheme?: string | null;
  subsonic?: { baseUrl: string; username: string } | null;
  lastTrackId?: string;
  updatedAt?: number;
}

export function loadSettings(): PersistedSettings | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedSettings;
    if (parsed.version !== 1) return null;
    return parsed;
  } catch {
    return null;
  }
}

let timer: ReturnType<typeof setTimeout> | null = null;
let pending: PersistedSettings | null = null;

export function saveSettings(patch: Partial<PersistedSettings>): void {
  pending = { ...(pending ?? loadSettings() ?? { version: 1 }), ...patch, updatedAt: Date.now() };
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    if (!pending) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(pending));
    } catch {
      // 配额超限：放弃背景图再试一次
      try {
        const slim = { ...pending, backgroundImage: null };
        localStorage.setItem(KEY, JSON.stringify(slim));
      } catch {
        // 忽略
      }
    }
    timer = null;
  }, 400);
}

export function clearSettings(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}
