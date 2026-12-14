import { SubsonicClient } from '@lyraflow/subsonic-client';
import { useState } from 'react';
import { trackById } from '../data/library';
import { engine } from '../lib/engine';
import { store, useAppState } from '../state/store';
import { Icon } from './Icons';

type Tab = 'local' | 'navidrome';

export function SourceDialog() {
  const state = useAppState();
  const [tab, setTab] = useState<Tab>('local');
  const [baseUrl, setBaseUrl] = useState(state.subsonic?.baseUrl ?? 'https://music.example.com');
  const [username, setUsername] = useState(state.subsonic?.username ?? '');
  const [password, setPassword] = useState(state.subsonic?.password ?? '');
  const [status, setStatus] = useState<'idle' | 'checking' | 'ok' | 'error'>('idle');
  const [message, setMessage] = useState<string | null>(null);
  const [localName, setLocalName] = useState<string | null>(null);

  const track = trackById.get(state.queue[state.index] ?? '');

  const testConnection = async () => {
    setStatus('checking');
    setMessage(null);
    try {
      const client = new SubsonicClient({ baseUrl, username, password });
      const pong = await client.ping();
      setStatus('ok');
      setMessage(`已连接 · OpenSubsonic ${pong.version ?? ''}`);
    } catch (error) {
      setStatus('error');
      setMessage(error instanceof Error ? error.message : String(error));
    }
  };

  return (
    <div className="modal-scrim" role="dialog" aria-modal="true" aria-label="音源设置" onClick={() => store.set({ sourceOpen: false })}>
      <div className="modal modal--wide glass" onClick={(e) => e.stopPropagation()}>
        <header className="modal-head">
          <div>
            <p className="eyebrow">Sources · 本地优先</p>
            <h2>音源</h2>
          </div>
          <button type="button" className="icon-btn" onClick={() => store.set({ sourceOpen: false })} aria-label="关闭">
            <Icon name="close" />
          </button>
        </header>

        <div className="tabs">
          <button type="button" className={tab === 'local' ? 'is-active' : ''} onClick={() => setTab('local')}>
            本地文件
          </button>
          <button type="button" className={tab === 'navidrome' ? 'is-active' : ''} onClick={() => setTab('navidrome')}>
            Navidrome / OpenSubsonic
          </button>
        </div>

        {tab === 'local' && (
          <div className="tab-body">
            <p className="modal-note">
              选择你合法拥有的音频文件（mp3 / flac / m4a / wav）。文件只在本机读取，不出现在任何服务器上。
              LyraFlow 不提供、不内置、不抓取任何音频。
            </p>
            <label className="dropzone">
              <Icon name="plus" size={22} />
              <strong>{localName ?? '选择音频文件'}</strong>
              <span>为当前曲目「{track?.title ?? '未选择'}」加载本地音频</span>
              <input
                type="file"
                accept="audio/*"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file || !track) return;
                  const url = URL.createObjectURL(file);
                  const old = state.audioUrls[track.id];
                  if (old) URL.revokeObjectURL(old);
                  store.set({ audioUrls: { ...state.audioUrls, [track.id]: url }, sourceKind: 'local' });
                  engine.load(track, url);
                  setLocalName(file.name);
                  store.notify(`已加载本地音频：${file.name}`);
                }}
              />
            </label>
            <ul className="bullet-list">
              <li>音频与歌词保存在你自己的磁盘上，卸载即清除。</li>
              <li>歌词支持同目录同名 .lrc / .ttml（v0.4 自动匹配，当前用「导入歌词」）。</li>
              <li>不扫描全盘：只选择你点名的文件或目录（Tauri 侧 <code>scan_library</code> 命令）。</li>
            </ul>
          </div>
        )}

        {tab === 'navidrome' && (
          <div className="tab-body">
            <p className="modal-note">
              连接你自己的 Navidrome / Airsonic / Gonic 服务器。流地址由服务器签发，歌词走
              OpenSubsonic 的 <code>getLyricsBySongId</code>。LyraFlow 只做客户端，不缓存、不转分发。
            </p>
            <div className="form-grid">
              <label>
                <span>服务器地址</span>
                <input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://music.example.com" />
              </label>
              <label>
                <span>用户名</span>
                <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="your-name" autoComplete="username" />
              </label>
              <label>
                <span>密码</span>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                />
              </label>
            </div>
            <div className="modal-row">
              <button type="button" className="btn btn--ghost" onClick={testConnection} disabled={status === 'checking'}>
                {status === 'checking' ? '连接中…' : '测试连接'}
              </button>
              <button
                type="button"
                className="btn btn--primary"
                disabled={!username || !password}
                onClick={() => {
                  store.set({
                    subsonic: { baseUrl, username, password },
                    sourceKind: 'subsonic',
                    subsonicStatus: status === 'ok' ? 'ok' : 'idle',
                  });
                  localStorage.setItem('lyraflow.subsonic', JSON.stringify({ baseUrl, username }));
                  store.notify('已保存音源配置（密码不进 localStorage，仅本次会话）');
                  store.set({ sourceOpen: false });
                }}
              >
                保存并启用
              </button>
              {message && <span className={`status status--${status}`}>{message}</span>}
            </div>
            <p className="setting-footnote">
              桌面端（Tauri）通过 Rust 侧代理请求，绕过浏览器 CORS；Web 预览模式需要服务器允许 CORS。
              密码只用于计算 token，不会写入磁盘。
            </p>
          </div>
        )}

        <footer className="modal-foot modal-foot--split">
          <span className="legal">不抓取音频 · 不内置歌词 · 不绕过鉴权</span>
          <button type="button" className="btn btn--ghost" onClick={() => store.set({ sourceOpen: false })}>
            完成
          </button>
        </footer>
      </div>
    </div>
  );
}
