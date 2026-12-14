import { useState } from 'react';
import { SubsonicClient } from '@lyraflow/subsonic-client';
import { store, useAppState } from '../state/store';
import { findTrack, getLibrary } from '../state/library';
import { engine } from '../lib/engine';
import { importFromFiles, importFromTauri, isTauri } from '../lib/importer';
import { setSubsonicClient, syncSubsonicLibrary } from '../lib/subsonic';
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
  const [busy, setBusy] = useState(false);

  const track = findTrack(state.queue[state.index] ?? '');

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

  const connectAndSync = async () => {
    setBusy(true);
    try {
      const client = new SubsonicClient({ baseUrl, username, password });
      await client.ping();
      setSubsonicClient({ baseUrl, username, password });
      const count = await syncSubsonicLibrary(40);
      store.set({
        subsonic: { baseUrl, username, password },
        sourceKind: 'subsonic',
        subsonicStatus: 'ok',
        sourceOpen: false,
      });
      store.notify(`已连接 Navidrome，导入 ${count} 张专辑`);
    } catch (error) {
      setStatus('error');
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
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
              选择一个你合法拥有的音乐文件夹。LyraFlow 只读取该目录内的音频与同名 .lrc / .ttml，
              不会扫描其他位置，也不会联网补全信息。
            </p>

            {isTauri() ? (
              <div className="import-grid">
                <button
                  type="button"
                  className="dropzone"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      const result = await importFromTauri();
                      if (result) {
                        store.set({ sourceKind: 'local', sourceOpen: false });
                        store.notify(`已导入 ${result.tracks.length} 首（本地目录）`);
                      }
                    } catch (error) {
                      store.notify(error instanceof Error ? error.message : '导入失败');
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <Icon name="plus" size={22} />
                  <strong>{busy ? '扫描中…' : '选择音乐文件夹'}</strong>
                  <span>桌面端：原生目录选择 + Rust 扫描（含同名歌词/封面）</span>
                </button>
              </div>
            ) : (
              <div className="import-grid">
                <label className="dropzone">
                  <Icon name="plus" size={22} />
                  <strong>选择音乐文件夹</strong>
                  <span>浏览器：webkitdirectory，文件不离开本机</span>
                  <input
                    type="file"
                    multiple
                    webkitdirectory=""
                    onChange={async (e) => {
                      const files = e.target.files;
                      if (!files?.length) return;
                      setBusy(true);
                      try {
                        const result = await importFromFiles(files);
                        if (result) {
                          store.set({ sourceKind: 'local', sourceOpen: false });
                          store.notify(`已导入 ${result.tracks.length} 首（本地文件夹）`);
                        } else {
                          store.notify('没有找到音频文件（mp3/flac/m4a/wav/ogg）');
                        }
                      } finally {
                        setBusy(false);
                      }
                    }}
                  />
                </label>
                <label className="dropzone dropzone--compact">
                  <Icon name="text" size={20} />
                  <strong>只加一首</strong>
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
                      store.notify(`已加载本地音频：${file.name}`);
                    }}
                  />
                </label>
              </div>
            )}

            <ul className="bullet-list">
              <li>文件名按「艺人 - 标题」解析；没有分隔符时用文件夹名当艺人。</li>
              <li>同名 .lrc / .ttml 会自动匹配；封面取 cover/folder/front 图片。</li>
              <li>当前曲库：{getLibrary().tracks.length} 首 / {getLibrary().albums.length} 张专辑。</li>
            </ul>
          </div>
        )}

        {tab === 'navidrome' && (
          <div className="tab-body">
            <p className="modal-note">
              连接你自己的 Navidrome / Airsonic / Gonic。专辑与歌曲列表来自你的服务器，播放走服务器签发的流地址，
              歌词走 OpenSubsonic 的 <code>getLyricsBySongId</code>。LyraFlow 只做客户端。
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
              <button type="button" className="btn btn--primary" disabled={!username || !password || busy} onClick={connectAndSync}>
                {busy ? '同步中…' : '连接并导入专辑'}
              </button>
              {message && <span className={`status status--${status}`}>{message}</span>}
            </div>
            <p className="setting-footnote">
              密码只用于计算 token，不写入磁盘；下次启动需要重新输入。Web 预览需要服务器允许 CORS，
              桌面端后续会走 Rust 代理。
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
