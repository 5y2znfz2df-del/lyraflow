import { useAppState } from '../state/store';

export function Toast() {
  const { toast } = useAppState();
  return (
    <div className={`toast ${toast ? 'is-visible' : ''}`} role="status" aria-live="polite">
      {toast}
    </div>
  );
}
