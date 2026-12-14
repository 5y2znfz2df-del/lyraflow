import { findTrack, useLibrary } from '../state/library';
import { store, useAppState } from '../state/store';
import { formatTime } from '../data/library';
import { Icon } from './Icons';

export function QueueDrawer() {
  const state = useAppState();
  const { tracks } = useLibrary();
  const byId = new Map(tracks.map((t) => [t.id, t]));
  const currentId = state.queue[state.index];

  return (
    <aside className="drawer drawer--queue glass" role="dialog" aria-label="播放队列">
      <header className="drawer-head">
        <div>
          <p className="eyebrow">Queue · {state.queue.length} 首</p>
          <h2>播放队列</h2>
        </div>
        <div className="drawer-actions">
          <button
            type="button"
            className="link-btn"
            onClick={() => {
              const current = state.queue[state.index];
              if (!current) return;
              store.set({ queue: [current], index: 0 });
              store.notify('已清空队列，仅保留当前曲目');
            }}
          >
            清空
          </button>
          <button type="button" className="icon-btn" onClick={() => store.set({ queueOpen: false })} aria-label="关闭">
            <Icon name="close" />
          </button>
        </div>
      </header>

      <div className="queue-list">
        {state.queue.map((id, index) => {
          const track = byId.get(id) ?? findTrack(id);
          if (!track) return null;
          const isCurrent = id === currentId;
          return (
            <div key={`${id}-${index}`} className={`queue-row ${isCurrent ? 'is-current' : ''}`}>
              <span className="queue-index">{String(index + 1).padStart(2, '0')}</span>
              <img src={track.cover} alt="" />
              <button
                type="button"
                className="queue-main"
                onClick={() => {
                  store.jumpTo(index);
                  store.set({ view: 'now' });
                }}
              >
                <strong>{track.title}</strong>
                <span>
                  {track.artist} · {formatTime(track.duration)}
                </span>
              </button>
              <div className="queue-actions">
                <button type="button" onClick={() => store.moveInQueue(index, index - 1)} disabled={index === 0} aria-label="上移">
                  ↑
                </button>
                <button
                  type="button"
                  onClick={() => store.moveInQueue(index, index + 1)}
                  disabled={index === state.queue.length - 1}
                  aria-label="下移"
                >
                  ↓
                </button>
                <button type="button" onClick={() => store.removeFromQueue(index)} aria-label="移除">
                  <Icon name="close" size={14} />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <p className="setting-footnote">队列顺序即播放顺序；移除当前曲目会自动播放下一首。</p>
    </aside>
  );
}
