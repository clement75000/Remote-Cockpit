/** Minimal `fetch` signature, so tests can inject a fake without DOM or undici types. */
export type FetchLike = (
  url: string,
  init: { readonly signal: AbortSignal },
) => Promise<{ readonly ok: boolean }>;

export interface SimBridgeClientOptions {
  /** e.g. `http://127.0.0.1:8380` (SimBridge default port). */
  readonly baseUrl: string;
  readonly fetch?: FetchLike;
  readonly timeoutMs?: number;
}

/**
 * Client for the FlyByWire SimBridge local server. Phase 1 only checks availability; the MCDU,
 * SimBrief and terrain interfaces are added by the phases that use them.
 */
export class SimBridgeClient {
  private readonly fetch: FetchLike;
  private readonly healthUrl: string;

  constructor(private readonly options: SimBridgeClientOptions) {
    this.fetch = options.fetch ?? ((url, init) => fetch(url, init));
    this.healthUrl = new URL('/health', options.baseUrl).toString();
  }

  /** `true` when SimBridge answers its health endpoint with a 2xx within the timeout. */
  async isAvailable(): Promise<boolean> {
    try {
      const response = await this.fetch(this.healthUrl, {
        signal: AbortSignal.timeout(this.options.timeoutMs ?? 2_000),
      });
      return response.ok;
    } catch {
      return false;
    }
  }
}
