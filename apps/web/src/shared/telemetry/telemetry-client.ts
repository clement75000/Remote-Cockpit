import {
  WS_CLOSE_UNAUTHORIZED,
  WS_PROTOCOL_VERSION,
  serverMessageSchema,
  type Channel,
  type ClientMessage,
  type ServerMessage,
} from '@remote-cockpit/shared';

/** The subset of the browser `WebSocket` the client uses (fakeable in tests). */
export interface SocketLike {
  readonly readyState: number;
  send(data: string): void;
  close(): void;
  onopen: (() => void) | null;
  onmessage: ((event: { readonly data: unknown }) => void) | null;
  onclose: ((event: { readonly code: number }) => void) | null;
}

export type TelemetryStatus = 'connecting' | 'open' | 'closed';

export interface TelemetryClientOptions {
  readonly url: string;
  readonly token: string;
  /** Channels subscribed from the start; `subscribe` / `unsubscribe` change the set later. */
  readonly channels: readonly Channel[];
  readonly onMessage: (message: ServerMessage) => void;
  /** The server rejected the token (WS close 4401): the device must pair again. */
  readonly onUnauthorized: () => void;
  readonly onStatus?: (status: TelemetryStatus) => void;
  readonly createSocket?: (url: string) => SocketLike;
  readonly timers?: Pick<
    typeof globalThis,
    'setTimeout' | 'clearTimeout' | 'setInterval' | 'clearInterval'
  >;
}

const OPEN = 1;
const MIN_BACKOFF_MS = 500;
const MAX_BACKOFF_MS = 8_000;
const PING_INTERVAL_MS = 10_000;

/**
 * WebSocket telemetry client (docs/architecture/11-api-design.md §15.2): authenticates, subscribes,
 * keeps the link alive with pings and reconnects with exponential backoff (0.5 s → 8 s).
 * Every reconnect re-subscribes, and the server answers with fresh snapshots, so no gap
 * bookkeeping is needed for latest-value channels. The channel set can change while connected:
 * a channel nobody shows need not be sent (docs/architecture/12-state-management.md).
 */
export class TelemetryClient {
  private socket: SocketLike | null = null;
  private backoffMs = MIN_BACKOFF_MS;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private stopped = true;
  private pingId = 0;
  private readonly timers: NonNullable<TelemetryClientOptions['timers']>;
  private readonly createSocket: (url: string) => SocketLike;
  private readonly channels: Set<Channel>;

  constructor(private readonly options: TelemetryClientOptions) {
    this.channels = new Set(options.channels);
    this.timers = options.timers ?? globalThis;
    this.createSocket =
      options.createSocket ?? ((url) => new WebSocket(url) as unknown as SocketLike);
  }

  /** Adds channels; the server answers each new one with a snapshot. */
  subscribe(channels: readonly Channel[]): void {
    const added = channels.filter((channel) => !this.channels.has(channel));
    for (const channel of added) this.channels.add(channel);
    if (added.length > 0) this.send({ v: WS_PROTOCOL_VERSION, kind: 'subscribe', channels: added });
  }

  /** Removes channels: the server stops sending them. */
  unsubscribe(channels: readonly Channel[]): void {
    const removed = channels.filter((channel) => this.channels.has(channel));
    for (const channel of removed) this.channels.delete(channel);
    if (removed.length > 0)
      this.send({ v: WS_PROTOCOL_VERSION, kind: 'unsubscribe', channels: removed });
  }

  start(): void {
    if (!this.stopped) return;
    this.stopped = false;
    this.open();
  }

  stop(): void {
    this.stopped = true;
    if (this.reconnectTimer) this.timers.clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    this.stopPing();
    const socket = this.socket;
    this.socket = null;
    socket?.close();
    this.options.onStatus?.('closed');
  }

  private open(): void {
    this.options.onStatus?.('connecting');
    const socket = this.createSocket(this.options.url);
    this.socket = socket;
    socket.onopen = () => {
      this.send({ v: WS_PROTOCOL_VERSION, kind: 'auth', token: this.options.token });
      // The server handles messages in order: this waits for the authentication.
      if (this.channels.size > 0)
        this.send({ v: WS_PROTOCOL_VERSION, kind: 'subscribe', channels: [...this.channels] });
    };
    socket.onmessage = (event) => {
      this.onMessage(event.data);
    };
    socket.onclose = (event) => {
      if (this.socket !== socket) return; // a stale socket from before stop()/reconnect
      this.socket = null;
      this.stopPing();
      this.options.onStatus?.('closed');
      if (event.code === WS_CLOSE_UNAUTHORIZED) {
        this.stopped = true;
        this.options.onUnauthorized();
        return;
      }
      this.scheduleReconnect();
    };
  }

  private onMessage(data: unknown): void {
    if (typeof data !== 'string') return;
    let json: unknown;
    try {
      json = JSON.parse(data);
    } catch {
      return;
    }
    const parsed = serverMessageSchema.safeParse(json);
    if (!parsed.success) return;
    if (parsed.data.kind === 'ready') {
      this.backoffMs = MIN_BACKOFF_MS;
      this.options.onStatus?.('open');
      this.startPing();
    }
    this.options.onMessage(parsed.data);
  }

  private scheduleReconnect(): void {
    if (this.stopped) return;
    const delay = this.backoffMs;
    this.backoffMs = Math.min(this.backoffMs * 2, MAX_BACKOFF_MS);
    this.reconnectTimer = this.timers.setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.stopped) this.open();
    }, delay);
  }

  private startPing(): void {
    this.stopPing();
    this.pingTimer = this.timers.setInterval(() => {
      this.pingId += 1;
      this.send({ v: WS_PROTOCOL_VERSION, kind: 'ping', id: String(this.pingId) });
    }, PING_INTERVAL_MS);
  }

  private stopPing(): void {
    if (this.pingTimer) this.timers.clearInterval(this.pingTimer);
    this.pingTimer = null;
  }

  private send(message: ClientMessage): void {
    if (this.socket?.readyState === OPEN) this.socket.send(JSON.stringify(message));
  }
}
