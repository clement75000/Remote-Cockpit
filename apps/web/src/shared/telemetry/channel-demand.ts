import { hashKey, type QueryCache } from '@tanstack/react-query';
import type { Channel } from '@remote-cockpit/shared';
import { channelQueryKey } from './bridge';

/** What `trackChannelDemand` drives: the telemetry client's channel set. */
export interface ChannelSubscriber {
  subscribe(channels: readonly Channel[]): void;
  unsubscribe(channels: readonly Channel[]): void;
}

export interface ChannelDemandOptions {
  readonly channels: readonly Channel[];
  /**
   * A channel stays subscribed this long after its last observer leaves, so moving between
   * pages that both show it does not unsubscribe and resubscribe (default 5 s).
   */
  readonly lingerMs?: number;
  readonly timers?: Pick<typeof globalThis, 'setTimeout' | 'clearTimeout'>;
}

const DEFAULT_LINGER_MS = 5_000;

/**
 * Subscribes each channel while at least one mounted component observes its query, and
 * unsubscribes it once none has for `lingerMs`. Every telemetry query is read through `useQuery`,
 * so observers are exactly what is on screen. Returns a function that stops tracking.
 */
export function trackChannelDemand(
  queryCache: QueryCache,
  subscriber: ChannelSubscriber,
  options: ChannelDemandOptions,
): () => void {
  const timers = options.timers ?? globalThis;
  const lingerMs = options.lingerMs ?? DEFAULT_LINGER_MS;
  const byHash = new Map<string, Channel>();
  for (const channel of options.channels) {
    const key = channelQueryKey(channel);
    if (key) byHash.set(hashKey(key), channel);
  }
  const subscribed = new Set<Channel>();
  const releases = new Map<Channel, ReturnType<typeof setTimeout>>();

  const update = (channel: Channel, observers: number): void => {
    if (observers > 0) {
      const release = releases.get(channel);
      if (release !== undefined) timers.clearTimeout(release);
      releases.delete(channel);
      if (subscribed.has(channel)) return;
      subscribed.add(channel);
      subscriber.subscribe([channel]);
      return;
    }
    if (!subscribed.has(channel) || releases.has(channel)) return;
    releases.set(
      channel,
      timers.setTimeout(() => {
        releases.delete(channel);
        subscribed.delete(channel);
        subscriber.unsubscribe([channel]);
      }, lingerMs),
    );
  };

  for (const query of queryCache.getAll()) {
    const channel = byHash.get(query.queryHash);
    if (channel) update(channel, query.getObserversCount());
  }
  const unsubscribeCache = queryCache.subscribe((event) => {
    if (event.type !== 'observerAdded' && event.type !== 'observerRemoved') return;
    const channel = byHash.get(event.query.queryHash);
    if (channel) update(channel, event.query.getObserversCount());
  });

  return () => {
    unsubscribeCache();
    for (const release of releases.values()) timers.clearTimeout(release);
    releases.clear();
  };
}
