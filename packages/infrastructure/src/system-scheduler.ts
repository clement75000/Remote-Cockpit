import type { Cancel, Clock, Scheduler } from '@remote-cockpit/application';
import { timestamp } from '@remote-cockpit/domain';

/** Real timers. Timers are `unref`'d so they never keep the process alive on their own. */
export const systemScheduler: Scheduler = {
  setTimeout(callback, delayMs): Cancel {
    const handle = setTimeout(callback, delayMs);
    handle.unref();
    return () => {
      clearTimeout(handle);
    };
  },
  setInterval(callback, periodMs): Cancel {
    const handle = setInterval(callback, periodMs);
    handle.unref();
    return () => {
      clearInterval(handle);
    };
  },
};

export const systemClock: Clock = { now: () => timestamp(Date.now()) };
