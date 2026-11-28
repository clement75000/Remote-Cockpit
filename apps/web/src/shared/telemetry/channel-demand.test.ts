import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryObserver } from '@tanstack/react-query';
import type { Channel } from '@remote-cockpit/shared';
import { queryKeys } from '../api/query-keys';
import { trackChannelDemand } from './channel-demand';

const setup = () => {
  const queryClient = new QueryClient();
  const calls: [string, readonly Channel[]][] = [];
  const subscriber = {
    subscribe: (channels: readonly Channel[]) => calls.push(['subscribe', channels]),
    unsubscribe: (channels: readonly Channel[]) => calls.push(['unsubscribe', channels]),
  };
  /** One mounted component reading a query (what `useQuery` does). */
  const observe = (queryKey: readonly unknown[]) => {
    const observer = new QueryObserver(queryClient, {
      queryKey,
      queryFn: () => null,
      staleTime: Infinity,
    });
    return observer.subscribe(() => undefined);
  };
  return { queryClient, calls, subscriber, observe };
};

describe('trackChannelDemand', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('subscribes a channel while its query is observed, then releases it after the linger', () => {
    const { queryClient, calls, subscriber, observe } = setup();
    const stop = trackChannelDemand(queryClient.getQueryCache(), subscriber, {
      channels: ['aircraft.systems', 'traffic'],
      lingerMs: 1_000,
    });
    const leave1 = observe(queryKeys.systems());
    const leave2 = observe(queryKeys.systems()); // a second card on the same page
    expect(calls).toEqual([['subscribe', ['aircraft.systems']]]);
    leave1();
    leave2();
    vi.advanceTimersByTime(999);
    expect(calls).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(calls.at(-1)).toEqual(['unsubscribe', ['aircraft.systems']]);
    stop();
  });

  it('keeps the channel when another page shows it within the linger', () => {
    const { queryClient, calls, subscriber, observe } = setup();
    const stop = trackChannelDemand(queryClient.getQueryCache(), subscriber, {
      channels: ['aircraft.systems'],
      lingerMs: 1_000,
    });
    observe(queryKeys.systems())();
    vi.advanceTimersByTime(500);
    const leave = observe(queryKeys.systems());
    vi.advanceTimersByTime(5_000);
    expect(calls).toEqual([['subscribe', ['aircraft.systems']]]);
    leave();
    stop();
  });

  it('picks up queries already observed and ignores channels it does not track', () => {
    const { queryClient, calls, subscriber, observe } = setup();
    const leave = observe(queryKeys.traffic());
    observe(queryKeys.autoflight());
    const stop = trackChannelDemand(queryClient.getQueryCache(), subscriber, {
      channels: ['traffic'],
    });
    expect(calls).toEqual([['subscribe', ['traffic']]]);
    stop();
    leave();
    vi.advanceTimersByTime(60_000);
    expect(calls).toHaveLength(1); // stopped: no more changes
  });
});
