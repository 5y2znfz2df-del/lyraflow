import { loadLyrics, lyricStats } from '@lyraflow/lyrics-core';
import { useMemo, useState } from 'react';
import { store } from '../state/store';
import { Icon } from './Icons';

const SAMPLE = `[00:00.00]把你的 LRC 粘贴到这里
[00:03.50]<00:03.50>逐<00:03.90>字<00:04.30>标<00:04.70>签<00:05.10>长<00:05.50>这<00:05.90>样
[00:03.50]Word-level tags look like this`;

export function LyricsImportDialog({ trackId, onClose }: { trackId: string; onClose: () => void }) {
  const [text, setText] = useState('');
  const stats = useMemo(() => {
    if (!text.trim()) return null;
    try {
      const doc = loadLyrics(text);
      return { doc, ...lyricStats(doc) };
    } catch {
      return null;
    }
  }, [text]);

  return (
    <div className="modal-scrim" role="dialog" aria-modal="true" aria-label="导入歌词" onClick={onClose}>
      <div className="modal glass" onClick={(e) => e.stopPropagation()}>
        <header className="modal-head">
          <div>
            <p className="eyebrow">Lyrics · 仅本地处理</p>
            <h2>导入歌词</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="关闭">
            <Icon name="close" />
          </button>
        </header>

        <p className="modal-note">
          支持 LRC / Enhanced LRC（逐字）/ TTML。文件只在本机解析，不会上传，也不会从歌词站抓取。
        </p>

        <textarea
          className="lyrics-input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={SAMPLE}
          spellCheck={false}
          rows={12}
        />

        <div className="modal-row">
          <label className="file-btn">
            <Icon name="text" size={16} />
            选择 .lrc / .ttml 文件
            <input
              type="file"
              accept=".lrc,.txt,.ttml,.xml,text/plain"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                setText(await file.text());
              }}
            />
          </label>
          {stats && (
            <span className="modal-stats">
              {stats.lines} 行 · 逐字 {stats.wordSyncedLines} 行 · 译文 {stats.translatedLines} 行
            </span>
          )}
        </div>

        <footer className="modal-foot">
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            取消
          </button>
          <button
            type="button"
            className="btn btn--primary"
            disabled={!text.trim()}
            onClick={() => {
              if (!text.trim()) return;
              store.set({ lyricOverrides: { ...store.snapshot.lyricOverrides, [trackId]: text } });
              store.notify('歌词已更新（仅本次会话）');
              onClose();
            }}
          >
            应用歌词
          </button>
        </footer>
      </div>
    </div>
  );
}
