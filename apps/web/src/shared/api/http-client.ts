import { z } from 'zod';
import { problemSchema } from '@remote-cockpit/shared';
import { usePairingStore } from '../state/pairing-store';
import { captureEvent, nowIso } from '../diagnostics/client-capture';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
    /** Problem Details `code`, when the server sent one. */
    readonly code: string | null = null,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<S extends z.ZodType>(
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  path: string,
  schema: S,
  options: { readonly body?: unknown; readonly signal?: AbortSignal | undefined } = {},
): Promise<z.infer<S>> {
  const headers: Record<string, string> = { accept: 'application/json' };
  const token = usePairingStore.getState().token;
  if (token) headers.authorization = `Bearer ${token}`;
  // React Query is the client cache; the browser's HTTP cache must never answer for the API
  // (it once kept serving a mock airport after the server switched to real data).
  const init: RequestInit = { method, headers, cache: 'no-store' };
  if (options.body !== undefined) {
    headers['content-type'] = 'application/json';
    init.body = JSON.stringify(options.body);
  }
  if (options.signal) init.signal = options.signal;

  const startedAt = performance.now();
  // Every call goes in a problem recording, but not the recording's own traffic.
  const observed = !path.startsWith('/api/v1/diagnostics/');
  const observe = (status: number | null, code: string | null): void => {
    if (!observed) return;
    captureEvent({
      t: nowIso(),
      type: 'http',
      method,
      path: path.slice(0, 300),
      status,
      ms: Math.round(performance.now() - startedAt),
      ...(code ? { code: code.slice(0, 80) } : {}),
    });
  };
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch (error) {
    observe(null, error instanceof Error ? error.name : null);
    throw error;
  }
  const json: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const problem = problemSchema.safeParse(json);
    const code = problem.success ? problem.data.code : null;
    observe(response.status, code);
    // The server no longer knows this device (revoked or data reset): return to pairing.
    if (code === 'UNPAIRED_DEVICE') usePairingStore.getState().clearPairing();
    const message = problem.success
      ? (problem.data.detail ?? problem.data.title)
      : `${method} ${path} failed with ${String(response.status)}`;
    throw new ApiError(message, response.status, code);
  }
  const parsed = schema.safeParse(json);
  observe(response.status, parsed.success ? null : 'UNEXPECTED_PAYLOAD');
  if (!parsed.success) {
    throw new ApiError(`${method} ${path} returned an unexpected payload`, response.status);
  }
  return parsed.data;
}

/**
 * Typed calls against the backend. Every response is validated with the shared zod contract, so
 * a client/server mismatch surfaces as an explicit error instead of undefined behaviour.
 */
export const getJson = <S extends z.ZodType>(path: string, schema: S, signal?: AbortSignal) =>
  request('GET', path, schema, { signal });

export const postJson = <S extends z.ZodType>(path: string, body: unknown, schema: S) =>
  request('POST', path, schema, { body });

export const putJson = <S extends z.ZodType>(path: string, body: unknown, schema: S) =>
  request('PUT', path, schema, { body });

/** DELETE answered with a body. */
export const deleteJson = <S extends z.ZodType>(path: string, schema: S) =>
  request('DELETE', path, schema);

/** DELETE answered with 204 No Content. */
export const deleteResource = async (path: string): Promise<void> => {
  await request('DELETE', path, z.null());
};
