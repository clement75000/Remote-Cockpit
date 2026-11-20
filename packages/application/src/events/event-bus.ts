import type { DomainEvent, DomainEventOf, DomainEventType } from '@remote-cockpit/domain';
import type { Unsubscribe } from '../ports';

type Handler<E> = (event: E) => void;

export interface EventBusOptions {
  /** Called when a subscriber throws. One faulty subscriber must never starve the others. */
  readonly onHandlerError?: (error: unknown, event: DomainEvent) => void;
}

/**
 * In-process, synchronous, typed publish/subscribe for domain events.
 * Delivery order equals subscription order. Subscribing/unsubscribing during a publish affects
 * only subsequent publishes.
 */
export class EventBus {
  private readonly handlers = new Map<DomainEventType, Set<Handler<DomainEvent>>>();
  private readonly wildcardHandlers = new Set<Handler<DomainEvent>>();
  private readonly onHandlerError: (error: unknown, event: DomainEvent) => void;

  constructor(options: EventBusOptions = {}) {
    this.onHandlerError = options.onHandlerError ?? (() => undefined);
  }

  publish(event: DomainEvent): void {
    const typed = this.handlers.get(event.type);
    const recipients = [...(typed ?? []), ...this.wildcardHandlers];
    for (const handler of recipients) {
      try {
        handler(event);
      } catch (error) {
        this.onHandlerError(error, event);
      }
    }
  }

  subscribe<T extends DomainEventType>(type: T, handler: Handler<DomainEventOf<T>>): Unsubscribe {
    let set = this.handlers.get(type);
    if (!set) {
      set = new Set();
      this.handlers.set(type, set);
    }
    // Safe widening: `publish` only routes events whose `type` equals `T` to this set.
    const widened = handler as Handler<DomainEvent>;
    set.add(widened);
    return () => {
      set.delete(widened);
    };
  }

  subscribeAll(handler: Handler<DomainEvent>): Unsubscribe {
    this.wildcardHandlers.add(handler);
    return () => {
      this.wildcardHandlers.delete(handler);
    };
  }
}
