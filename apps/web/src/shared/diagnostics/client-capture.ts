import { create } from 'zustand';
import type { ClientEvent } from '@remote-cockpit/shared';

/** Errors kept while nothing records, for a report made after the fact (a crash screen). */
const MAX_RECENT_ERRORS = 50;
/** Events waiting to be sent; beyond this the oldest are dropped (the server is unreachable). */
const MAX_PENDING = 1_000;

interface CaptureState {
  /** A recording runs on the server: events are queued for it. */
  readonly recording: boolean;
  readonly pending: readonly ClientEvent[];
  readonly recentErrors: readonly ClientEvent[];
}

/**
 * What this device saw, for problem reports (ADR-0023). Fed by the HTTP client, the telemetry
 * link, the global error handlers and the tap listener; sent to the server only while a
 * recording runs. Errors are always kept (the last 50), so a crash can still be reported.
 */
export const useCaptureStore = create<CaptureState>()(() => ({
  recording: false,
  pending: [],
  recentErrors: [],
}));

/** Adds one event: queued while recording; errors are also kept for a later report. */
export function captureEvent(event: ClientEvent): void {
  useCaptureStore.setState((state) => ({
    pending: state.recording ? [...state.pending, event].slice(-MAX_PENDING) : state.pending,
    recentErrors:
      event.type === 'error'
        ? [...state.recentErrors, event].slice(-MAX_RECENT_ERRORS)
        : state.recentErrors,
  }));
}

export function setCaptureRecording(recording: boolean): void {
  useCaptureStore.setState((state) =>
    state.recording === recording ? state : { recording, pending: recording ? state.pending : [] },
  );
}

/** Takes every queued event (to send them). */
export function drainPending(): ClientEvent[] {
  const { pending } = useCaptureStore.getState();
  if (pending.length > 0) useCaptureStore.setState({ pending: [] });
  return [...pending];
}

/** Puts events back at the front of the queue (the send failed). */
export function requeue(events: readonly ClientEvent[]): void {
  useCaptureStore.setState((state) => ({
    pending: state.recording ? [...events, ...state.pending].slice(-MAX_PENDING) : [],
  }));
}

export const nowIso = (): string => new Date().toISOString();

export const currentRoute = (): string =>
  typeof window === 'undefined' ? '' : window.location.pathname;

/** Anything thrown, in words: a string as is, anything else as JSON. */
export function describe(thrown: unknown): string {
  if (thrown instanceof Error) return thrown.message;
  if (typeof thrown === 'string') return thrown;
  if (thrown === undefined || typeof thrown === 'function' || typeof thrown === 'symbol')
    return 'unknown error';
  try {
    return JSON.stringify(thrown);
  } catch {
    return 'unknown error';
  }
}

/** An error from anywhere (window, promise, React), as a capture event. */
export function errorEvent(
  source: 'window' | 'promise' | 'react',
  error: unknown,
  componentStack?: string,
): ClientEvent {
  const message = error instanceof Error ? `${error.name}: ${error.message}` : describe(error);
  const stack = error instanceof Error ? error.stack : undefined;
  return {
    t: nowIso(),
    type: 'error',
    source,
    message: message.slice(0, 1_000),
    ...(stack ? { stack: stack.slice(0, 4_000) } : {}),
    ...(componentStack ? { componentStack: componentStack.slice(0, 4_000) } : {}),
    route: currentRoute().slice(0, 200),
  };
}
