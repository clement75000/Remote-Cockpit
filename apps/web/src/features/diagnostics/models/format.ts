const two = (n: number): string => String(n).padStart(2, '0');

/** `3:07`, `1:02:03`. */
export function formatElapsed(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  const seconds = s % 60;
  return hours > 0
    ? `${String(hours)}:${two(minutes)}:${two(seconds)}`
    : `${String(minutes)}:${two(seconds)}`;
}

/** `512 B`, `12 KB`, `3.4 MB`. */
export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${String(Math.round(bytes))} B`;
  if (bytes < 1024 * 1024) return `${String(Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Seconds a recording has run: from the server's figure, advanced locally between polls. */
export function liveElapsed(
  startedAt: string | null,
  serverSeconds: number,
  running: boolean,
  now: number,
): number {
  if (!running || startedAt === null) return serverSeconds;
  const started = Date.parse(startedAt);
  return Number.isFinite(started) ? Math.max(serverSeconds, (now - started) / 1000) : serverSeconds;
}
