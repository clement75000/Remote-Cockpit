import { useEffect } from 'react';
import { useLocation } from 'react-router';
import {
  captureEvent,
  currentRoute,
  errorEvent,
  nowIso,
  setCaptureRecording,
} from '../../../shared/diagnostics/client-capture';
import { WEB_COMMIT } from '../../../shared/diagnostics/build-info';
import { usePreferencesStore } from '../../../shared/state/preferences-store';
import { contextEvent } from '../models/device-context';
import { describeTap } from '../models/tap-target';
import { flushCapturedEvents } from './capture-sender';
import { useRecordingStatus } from './use-recording';

const FLUSH_MS = 2_000;

/** What this device and its app are, now. */
export function deviceContext() {
  return contextEvent(nowIso(), {
    userAgent: navigator.userAgent,
    width: window.innerWidth,
    height: window.innerHeight,
    pixelRatio: window.devicePixelRatio,
    webCommit: WEB_COMMIT,
    preferences: usePreferencesStore.getState(),
  });
}

/**
 * Mounted once in the shell. Always keeps the errors this device meets; while the server records
 * a problem, also sends what the pilot taps, the pages they open, the API calls and the
 * telemetry link's state, every 2 s (ADR-0023).
 */
export function useClientCapture(): void {
  const recording = useRecordingStatus().data?.state === 'recording';
  const { pathname } = useLocation();

  useEffect(() => {
    const onError = (event: ErrorEvent) => {
      captureEvent(errorEvent('window', event.error ?? event.message));
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      captureEvent(errorEvent('promise', event.reason));
    };
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
    };
  }, []);

  useEffect(() => {
    setCaptureRecording(recording);
    if (!recording) return;
    captureEvent(deviceContext());
    // Capture phase: the tap is seen before the control reacts (and even if it stops it).
    const onClick = (event: MouseEvent) => {
      const tap = describeTap(event.target);
      if (tap) captureEvent({ t: nowIso(), type: 'click', ...tap, route: currentRoute() });
    };
    document.addEventListener('click', onClick, true);
    const timer = window.setInterval(() => void flushCapturedEvents(), FLUSH_MS);
    return () => {
      document.removeEventListener('click', onClick, true);
      window.clearInterval(timer);
      void flushCapturedEvents();
    };
  }, [recording]);

  useEffect(() => {
    if (recording) captureEvent({ t: nowIso(), type: 'route', route: pathname.slice(0, 200) });
  }, [pathname, recording]);
}
