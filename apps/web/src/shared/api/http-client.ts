import type { z } from 'zod';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/**
 * Typed GET against the backend. Every response is validated with the shared zod contract, so a
 * client/server mismatch surfaces as an explicit error instead of undefined behaviour.
 */
export async function getJson<S extends z.ZodType>(
  path: string,
  schema: S,
  signal?: AbortSignal,
): Promise<z.infer<S>> {
  const init: RequestInit = { headers: { accept: 'application/json' } };
  if (signal) init.signal = signal;
  const response = await fetch(path, init);
  if (!response.ok)
    throw new ApiError(`GET ${path} failed with ${String(response.status)}`, response.status);
  const parsed = schema.safeParse(await response.json());
  if (!parsed.success)
    throw new ApiError(`GET ${path} returned an unexpected payload`, response.status);
  return parsed.data;
}
