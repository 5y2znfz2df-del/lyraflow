import { store } from '../state/store';
import { Icon } from './Icons';

const SHORTCUTS: { keys: string; action: string }[] = [
  { keys: 'Space', action: '播放 / 暂停' },
  { keys: '← / →', action: '快退 / 快进 5 秒' },
  { keys: '↑ / ↓', action: '音量（完整控制条下）' },
  { keys: 'M', action: '切换动画模式（流光 → 浮空）' },
  { keys: 'Q', action: '打开播放队列' },
  { keys: '⌘K / Ctrl+K', action: '搜索' },
  { keys: '?', action: '显示 / 关闭本面板' },
  { keys: 'Esc', action: '关闭面板 / 返回发现' },
];

export function ShortcutsDialog() {
  return (
    <div className="modal-scrim" role="dialog" aria-modal="true" aria-label="快捷键" onClick={() => store.set({ shortcutsOpen: false })}>
      <div className="modal modal--narrow glass" onClick={(e) => e.stopPropagation()}>
        <header className="modal-head">
          <div>
            <p className="eyebrow">Keyboard</p>
            <h2>快捷键</h2>
          </div>
          <button type="button" className="icon-btn" onClick={() => store.set({ shortcutsOpen: false })} aria-label="关闭">
            <Icon name="close" />
          </button>
        </header>
        <ul className="shortcut-list">
          {SHORTCUTS.map((item) => (
            <li key={item.keys}>
              <kbd>{item.keys}</kbd>
              <span>{item.action}</span>
            </li>
          ))}
        </ul>
        <p className="setting-footnote">影院模式下控件会自动隐藏，移动鼠标即可唤出；点击画面可直接暂停。</p>
      </div>
    </div>
  );
}
