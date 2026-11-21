import type { NetworkSourceError } from '@remote-cockpit/application';
import { err, ok, type Result } from '@remote-cockpit/shared';

/** Shared HTTP options of the VATSIM adapters. */
export interface VatsimHttpOptions {
  /** Injectable for tests; Node's fetch by default. */
  readonly fetch?: typeof fetch;
  /** Names the software only, never the user (public services ask clients to identify). */
  readonly userAgent?: string;
  readonly timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = 20_000;

/** GET with a timeout; a non-2xx answer is `unavailable` (404: `notFound`). */
async function get(
  url: string,
  accept: string,
  options: VatsimHttpOptions,
): Promise<Result<Response, NetworkSourceError>> {
  try {
    const response = await (options.fetch ?? fetch)(url, {
      headers: { accept, ...(options.userAgent ? { 'user-agent': options.userAgent } : {}) },
      signal: AbortSignal.timeout(options.timeoutMs ?? DEFAULT_TIMEOUT_MS),
    });
    if (response.status === 404) return err({ kind: 'notFound' });
    if (!response.ok)
      return err({
        kind: 'unavailable',
        reason: `VATSIM answered HTTP ${String(response.status)}`,
      });
    return ok(response);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return err({ kind: 'unavailable', reason: `VATSIM unreachable (${reason})` });
  }
}

const unreadable = err({
  kind: 'invalidData',
  reason: 'VATSIM sent an unreadable answer',
} as const);

export async function getJson(
  url: string,
  options: VatsimHttpOptions,
): Promise<Result<unknown, NetworkSourceError>> {
  const response = await get(url, 'application/json', options);
  if (!response.ok) return response;
  try {
    const value: unknown = await response.value.json();
    return ok(value);
  } catch {
    return unreadable;
  }
}

export async function getText(
  url: string,
  options: VatsimHttpOptions,
): Promise<Result<string, NetworkSourceError>> {
  const response = await get(url, 'text/plain', options);
  if (!response.ok) return response;
  try {
    return ok(await response.value.text());
  } catch {
    return unreadable;
  }
}
