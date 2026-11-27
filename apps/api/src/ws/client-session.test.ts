import { describe, expect, it } from 'vitest';
import { ManualClock, ManualScheduler } from '@remote-cockpit/application/testing';
import type { ServerMessage } from '@remote-cockpit/shared';
import { ClientSession } from './client-session';

const setup = () => {
  const clock = new ManualClock(0);
  const scheduler = new ManualScheduler(clock);
  const sent: ServerMessage[] = [];
  const session = new ClientSession({
    send: (m) => sent.push(m),
    clock,
    scheduler,
    minIntervalMs: { 'aircraft.position': 200 },
  });
  const events = () => sent.flatMap((m) => (m.kind === 'event' ? [m] : []));
  return { clock, scheduler, session, sent, events };
};

describe('ClientSession', () => {
  it('ignores channels the client did not subscribe to', () => {
    const { session, sent } = setup();
    session.publish('aircraft.position', 1);
    expect(sent).toEqual([]);
    expect(session.isSubscribed('aircraft.position')).toBe(false);
  });

  it('sends unthrottled channels immediately with increasing sequence numbers', () => {
    const { session, events } = setup();
    session.subscribe('simulator.connection', 'snap');
    session.publish('simulator.connection', 'a');
    session.publish('simulator.connection', 'b');
    expect(events().map((m) => [m.seq, m.payload])).toEqual([
      [0, 'a'],
      [1, 'b'],
    ]);
  });

  it('throttles to the latest value on the trailing edge', () => {
    const { session, scheduler, clock, events } = setup();
    session.subscribe('aircraft.position', null);
    session.publish('aircraft.position', 1); // t=0, sent
    clock.advance(50);
    session.publish('aircraft.position', 2); // pending
    session.publish('aircraft.position', 3); // replaces 2
    expect(events()).toHaveLength(1);
    scheduler.advance(150); // t=200
    expect(events().map((m) => m.payload)).toEqual([1, 3]);
    clock.advance(300);
    session.publish('aircraft.position', 4); // interval elapsed: immediate
    expect(events()).toHaveLength(3);
  });

  it('drops pending values on unsubscribe and close', () => {
    const { session, scheduler, clock, events } = setup();
    session.subscribe('aircraft.position', null);
    session.publish('aircraft.position', 1);
    clock.advance(10);
    session.publish('aircraft.position', 2);
    session.unsubscribe('aircraft.position');
    scheduler.advance(1_000);
    expect(events()).toHaveLength(1);

    // The scheduler advanced the clock, so the interval has elapsed: 'x' is sent immediately.
    session.subscribe('aircraft.position', null);
    session.publish('aircraft.position', 'x');
    clock.advance(10);
    session.publish('aircraft.position', 3); // pending
    session.close();
    scheduler.advance(1_000);
    expect(events().map((m) => m.payload)).toEqual([1, 'x']);
    expect(scheduler.pending).toBe(0);
  });

  it('builds a lazy payload only when it is sent, never for a replaced one', () => {
    const { session, scheduler, clock, events } = setup();
    const built: number[] = [];
    const lazy = (value: number) => () => {
      built.push(value);
      return value;
    };
    session.publishLazy('aircraft.position', lazy(0)); // not subscribed: never built
    session.subscribe('aircraft.position', null);
    session.publishLazy('aircraft.position', lazy(1)); // sent
    clock.advance(50);
    session.publishLazy('aircraft.position', lazy(2)); // replaced before its turn
    session.publishLazy('aircraft.position', lazy(3));
    expect(built).toEqual([1]);
    scheduler.advance(150);
    expect(built).toEqual([1, 3]);
    expect(events().map((m) => m.payload)).toEqual([1, 3]);
  });
});
