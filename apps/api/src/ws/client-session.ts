import type { Cancel, Clock, Scheduler } from '@remote-cockpit/application';
import { WS_PROTOCOL_VERSION, type Channel, type ServerMessage } from '@remote-cockpit/shared';

/** Minimum interval between messages per channel; channels not listed are sent immediately. */
export const CHANNEL_MIN_INTERVAL_MS: Readonly<Partial<Record<Channel, number>>> = {
  'aircraft.position': 200, // 5 Hz (NFR-02)
  'flightPlan.progress': 1_000, // distances change slowly; 1 Hz is plenty
  'vnav.status': 1_000, // follows the sequencing, 1 Hz
  traffic: 1_000, // the simulator is polled every 2 s anyway
  'aircraft.autoflight': 100, // ≤ 10 Hz (docs §15.2)
  'aircraft.systems': 250, // ≤ 4 Hz
  'aircraft.load': 1_000, // sampled at 1 Hz
};

export interface ClientSessionDeps {
  readonly send: (message: ServerMessage) => void;
  readonly clock: Clock;
  readonly scheduler: Scheduler;
  readonly minIntervalMs?: Readonly<Partial<Record<Channel, number>>>;
}

/**
 * One authenticated WebSocket client: its subscriptions, per-channel sequence numbers and
 * latest-value throttling. A throttled channel never drops the *latest* value: it is sent as soon
 * as the interval allows (trailing edge), so the client always converges on current state.
 */
export class ClientSession {
  private readonly subscriptions = new Set<Channel>();
  private readonly seq = new Map<Channel, number>();
  private readonly lastSentAt = new Map<Channel, number>();
  /** The latest throttled payload per channel, built only when it is sent. */
  private readonly pending = new Map<Channel, () => unknown>();
  private readonly timers = new Map<Channel, Cancel>();
  private readonly minInterval: Readonly<Partial<Record<Channel, number>>>;

  constructor(private readonly deps: ClientSessionDeps) {
    this.minInterval = deps.minIntervalMs ?? CHANNEL_MIN_INTERVAL_MS;
  }

  subscribe(channel: Channel, snapshot: unknown): void {
    this.subscriptions.add(channel);
    this.deps.send({ v: WS_PROTOCOL_VERSION, kind: 'snapshot', channel, payload: snapshot });
  }

  unsubscribe(channel: Channel): void {
    this.subscriptions.delete(channel);
    this.pending.delete(channel);
    this.timers.get(channel)?.();
    this.timers.delete(channel);
  }

  isSubscribed(channel: Channel): boolean {
    return this.subscriptions.has(channel);
  }

  /** Delivers an event if subscribed, respecting the channel's throttle. */
  publish(channel: Channel, payload: unknown): void {
    this.publishLazy(channel, () => payload);
  }

  /**
   * `publish` with a payload built only if it is sent: a throttled channel replaced by a newer
   * value before its turn never pays for building (and serialising) the older one.
   */
  publishLazy(channel: Channel, payload: () => unknown): void {
    if (!this.subscriptions.has(channel)) return;
    const interval = this.minInterval[channel] ?? 0;
    const now = this.deps.clock.now();
    const last = this.lastSentAt.get(channel);
    if (interval === 0 || last === undefined || now - last >= interval) {
      this.sendEvent(channel, payload());
      return;
    }
    this.pending.set(channel, payload);
    if (this.timers.has(channel)) return;
    this.timers.set(
      channel,
      this.deps.scheduler.setTimeout(
        () => {
          this.timers.delete(channel);
          const latest = this.pending.get(channel);
          this.pending.delete(channel);
          if (latest) this.sendEvent(channel, latest());
        },
        interval - (now - last),
      ),
    );
  }

  close(): void {
    for (const cancel of this.timers.values()) cancel();
    this.timers.clear();
    this.pending.clear();
    this.subscriptions.clear();
  }

  private sendEvent(channel: Channel, payload: unknown): void {
    const seq = this.seq.get(channel) ?? 0;
    this.seq.set(channel, seq + 1);
    const now = this.deps.clock.now();
    this.lastSentAt.set(channel, now);
    this.deps.send({
      v: WS_PROTOCOL_VERSION,
      kind: 'event',
      channel,
      seq,
      at: new Date(now).toISOString(),
      payload,
    });
  }
}
