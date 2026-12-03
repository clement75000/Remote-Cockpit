import { z } from 'zod';
import { ApiError, postJson } from '../../../shared/api/http-client';
import {
  drainPending,
  nowIso,
  requeue,
  setCaptureRecording,
} from '../../../shared/diagnostics/client-capture';

const BATCH = 200;

/**
 * Sends what this device saw to the recording. A batch the server refuses because nothing
 * records any more is dropped; one lost to the network goes back in the queue.
 */
export async function flushCapturedEvents(): Promise<void> {
  const events = drainPending();
  for (let i = 0; i < events.length; i += BATCH) {
    const batch = events.slice(i, i + BATCH);
    try {
      await postJson(
        '/api/v1/diagnostics/recording/events',
        { sentAt: nowIso(), events: batch },
        z.null(),
      );
    } catch (error) {
      if (error instanceof ApiError && error.code === 'RECORDING_NOT_ACTIVE') {
        setCaptureRecording(false);
        return;
      }
      requeue(events.slice(i));
      return;
    }
  }
}
