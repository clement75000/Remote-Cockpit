/** Cancels a scheduled callback. Calling it more than once is harmless. */
export type Cancel = () => void;

/**
 * Timer port. Injected so retry/backoff and sampling logic is deterministic in tests
 * (see `ManualScheduler` in `@remote-cockpit/application/testing`).
 */
export interface Scheduler {
  setTimeout(callback: () => void, delayMs: number): Cancel;
  setInterval(callback: () => void, periodMs: number): Cancel;
}
