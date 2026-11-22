import { useEffect } from 'react';
import { useSimulatorConnection } from '../api/use-telemetry-queries';
import { usePreferencesStore } from '../state/preferences-store';

/** The Screen Wake Lock API, where the browser has it (Safari ≥ 16.4, Chromium). */
const wakeLockApi = (): WakeLock | null =>
  typeof navigator !== 'undefined' && 'wakeLock' in navigator ? navigator.wakeLock : null;

/**
 * Keeps the screen awake while the simulator link is up (docs/architecture/17 §7): a tablet that
 * sleeps during the approach is a workload problem. The browser drops the lock when the page is
 * hidden, so it is taken again when the page comes back.
 */
export function useWakeLock(): void {
  const enabled = usePreferencesStore((state) => state.wakeLock);
  const connected = useSimulatorConnection().data?.connection === 'connected';
  useEffect(() => {
    const api = wakeLockApi();
    if (!enabled || !connected || !api) return;
    let sentinel: WakeLockSentinel | null = null;
    let disposed = false;
    const acquire = () => {
      if (document.visibilityState !== 'visible') return;
      api
        .request('screen')
        .then((lock) => {
          if (disposed) void lock.release();
          else sentinel = lock;
        })
        .catch(() => undefined);
    };
    acquire();
    document.addEventListener('visibilitychange', acquire);
    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', acquire);
      void sentinel?.release();
    };
  }, [enabled, connected]);
}
