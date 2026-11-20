import type { Timestamp } from '@remote-cockpit/domain';

/** Time source port: injected so that time-dependent logic is deterministic in tests. */
export interface Clock {
  now(): Timestamp;
}
