import { timestamp, type Timestamp } from '@remote-cockpit/domain';
import type {
  Cancel,
  Clock,
  CryptoPort,
  DeviceRepository,
  PairedDevice,
  Scheduler,
} from '../ports';

/** Clock that only moves when told to. */
export class ManualClock implements Clock {
  private current: number;

  constructor(start = 0) {
    this.current = start;
  }

  now(): Timestamp {
    return timestamp(this.current);
  }

  advance(ms: number): void {
    this.current += ms;
  }
}

interface Timer {
  readonly id: number;
  dueAt: number;
  readonly periodMs: number | null;
  readonly callback: () => void;
}

/**
 * Deterministic scheduler: timers fire only from `advance()`, in due-time order. Pass a
 * `ManualClock` to keep both in step.
 */
export class ManualScheduler implements Scheduler {
  private timers: Timer[] = [];
  private nextId = 0;
  private now = 0;

  constructor(private readonly clock?: ManualClock) {}

  setTimeout(callback: () => void, delayMs: number): Cancel {
    return this.add(callback, delayMs, null);
  }

  setInterval(callback: () => void, periodMs: number): Cancel {
    return this.add(callback, periodMs, periodMs);
  }

  /** Number of timers still scheduled. */
  get pending(): number {
    return this.timers.length;
  }

  advance(ms: number): void {
    const target = this.now + ms;
    for (;;) {
      const next = this.timers
        .filter((timer) => timer.dueAt <= target)
        .sort((a, b) => a.dueAt - b.dueAt || a.id - b.id)[0];
      if (!next) break;
      this.clock?.advance(next.dueAt - this.now);
      this.now = next.dueAt;
      if (next.periodMs === null) this.timers = this.timers.filter((t) => t !== next);
      else next.dueAt += next.periodMs;
      next.callback();
    }
    this.clock?.advance(target - this.now);
    this.now = target;
  }

  private add(callback: () => void, delayMs: number, periodMs: number | null): Cancel {
    const timer: Timer = { id: this.nextId++, dueAt: this.now + delayMs, periodMs, callback };
    this.timers.push(timer);
    return () => {
      this.timers = this.timers.filter((t) => t !== timer);
    };
  }
}

/** Predictable crypto for tests. NOT secure. */
export class FakeCrypto implements CryptoPort {
  private counter = 0;
  private digitsIndex = 0;

  /** `digits` are handed out in order (cycling) by `randomDigits`. */
  constructor(private readonly digits: readonly string[] = []) {}

  randomDigits(length: number): string {
    const index = this.digitsIndex++;
    const next = this.digits[index % Math.max(1, this.digits.length)] ?? String(index);
    return next.padStart(length, '0').slice(0, length);
  }

  randomToken(): string {
    return `token-${String(this.counter++)}`.padEnd(40, 'x');
  }

  randomId(): string {
    return `device-${String(this.counter++)}`;
  }

  sha256(value: string): string {
    return `sha256(${value})`;
  }

  safeEqual(a: string, b: string): boolean {
    return a === b;
  }
}

export class InMemoryDeviceRepository implements DeviceRepository {
  private readonly devices = new Map<string, PairedDevice>();

  findByTokenHash(tokenHash: string): Promise<PairedDevice | null> {
    const found = [...this.devices.values()].find((device) => device.tokenHash === tokenHash);
    return Promise.resolve(found ?? null);
  }

  save(device: PairedDevice): Promise<void> {
    this.devices.set(device.id, device);
    return Promise.resolve();
  }

  list(): Promise<readonly PairedDevice[]> {
    return Promise.resolve([...this.devices.values()]);
  }

  remove(deviceId: string): Promise<void> {
    this.devices.delete(deviceId);
    return Promise.resolve();
  }
}
