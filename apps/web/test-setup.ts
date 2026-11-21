import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

// Vitest runs without globals, so Testing Library cannot register its automatic cleanup.
afterEach(cleanup);

// jsdom has no ResizeObserver; Fluent components (e.g. MessageBar) require one.
class ResizeObserverStub {
  observe(): void {
    // no-op: layout never changes in jsdom
  }
  unobserve(): void {
    // no-op
  }
  disconnect(): void {
    // no-op
  }
}
if (!Reflect.has(globalThis, 'ResizeObserver')) {
  Reflect.set(globalThis, 'ResizeObserver', ResizeObserverStub);
}

// jsdom does not scroll: elements have no scrollIntoView.
if (!Reflect.has(Element.prototype, 'scrollIntoView')) {
  Reflect.set(Element.prototype, 'scrollIntoView', () => undefined);
}
