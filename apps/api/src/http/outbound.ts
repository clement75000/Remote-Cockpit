import type { HttpPostForm } from '@remote-cockpit/maps/providers';
import { API_VERSION } from '../version';

/** Upper bound for an outbound data request; Overpass queries for large airports take ~10 s. */
const OUTBOUND_TIMEOUT_MS = 60_000;

/**
 * Outbound HTTP for data providers (Node's fetch). The User-Agent names the software only, never
 * the user, as public data services ask automated clients to identify themselves.
 */
export const postForm: HttpPostForm = async (url, form) => {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      'user-agent': `remote-cockpit/${API_VERSION}`,
      accept: 'application/json',
    },
    body: new URLSearchParams(form).toString(),
    signal: AbortSignal.timeout(OUTBOUND_TIMEOUT_MS),
  });
  return { status: response.status, json: () => response.json() };
};
