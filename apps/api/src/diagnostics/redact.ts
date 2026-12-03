/**
 * Reports end up in public GitHub issues: nothing that grants access to the app or identifies
 * the pilot's network leaves the PC. Applied to every line before it is written to a recording.
 */
const SECRET_KEYS = new Set(['authorization', 'cookie', 'token', 'password', 'secret']);
const SECRET_QUERY = /([?&](?:token|username|userid|pilotid|key)=)[^&#\s"]*/gi;
/**
 * Addresses of the pilot's own network: private and link-local IPv4. Only these are masked, so
 * dotted version numbers (`Chrome/142.0.0.0`) and `127.0.0.1` ("this PC") stay readable.
 */
const PRIVATE_IPV4 =
  /\b(?:10\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])|192\.168|169\.254)\.\d{1,3}\.\d{1,3}\b/g;

function maskIps(text: string): string {
  return text.replace(PRIVATE_IPV4, 'x.x.x.x');
}

export function redactText(text: string): string {
  return maskIps(text.replace(SECRET_QUERY, '$1[redacted]'));
}

/** A deep copy without secrets: secret keys dropped, IPs and secret query values masked. */
export function redactValue(value: unknown): unknown {
  if (typeof value === 'string') return redactText(value);
  if (Array.isArray(value)) return value.map(redactValue);
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, inner] of Object.entries(value)) {
      if (SECRET_KEYS.has(key.toLowerCase())) continue;
      out[key] =
        key === 'remoteAddress' && typeof inner === 'string'
          ? maskAddress(inner)
          : redactValue(inner);
    }
    return out;
  }
  return value;
}

function maskAddress(address: string): string {
  return /^(?:127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/.test(address) ? 'this-pc' : 'lan';
}

/** One pino line: parsed and redacted when it is JSON, else redacted as text. */
export function redactLogLine(line: string): string {
  try {
    const parsed: unknown = JSON.parse(line);
    return JSON.stringify(redactValue(parsed));
  } catch {
    return redactText(line);
  }
}
