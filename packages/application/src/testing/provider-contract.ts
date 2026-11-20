import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ISimulatorProvider, ProviderEvent } from '../ports';

/**
 * Behavioural contract every `ISimulatorProvider` must satisfy. Mock, Test and SimBridge
 * providers all run this suite, which keeps the Mock honest with respect to the real provider.
 *
 * `createProvider` must return a provider whose simulator side is reachable (for real providers
 * that means a fake transport in the test environment).
 */
export function describeSimulatorProviderContract(
  name: string,
  createProvider: () => ISimulatorProvider,
): void {
  describe(`ISimulatorProvider contract: ${name}`, () => {
    let provider: ISimulatorProvider;

    beforeEach(() => {
      provider = createProvider();
    });

    afterEach(async () => {
      await provider.disconnect();
    });

    it('starts disconnected', () => {
      expect(provider.status().connection).toBe('disconnected');
    });

    it('connects and reports a connected or degraded status', async () => {
      const result = await provider.connect();
      expect(result.ok).toBe(true);
      expect(['connected', 'degraded']).toContain(provider.status().connection);
    });

    it('announces connection changes as events, ending in the reported status', async () => {
      const events: ProviderEvent[] = [];
      provider.onEvent((event) => events.push(event));
      await provider.connect();
      const statuses = events.flatMap((e) =>
        e.type === 'simulator.connectionChanged' ? [e.status] : [],
      );
      expect(statuses.length).toBeGreaterThan(0);
      expect(statuses.at(-1)).toBe(provider.status().connection);
    });

    it('stops delivering events after unsubscribe', async () => {
      const events: ProviderEvent[] = [];
      const unsubscribe = provider.onEvent((event) => events.push(event));
      unsubscribe();
      await provider.connect();
      expect(events).toHaveLength(0);
    });

    it('returns to disconnected after disconnect', async () => {
      await provider.connect();
      await provider.disconnect();
      expect(provider.status().connection).toBe('disconnected');
    });

    it('honours an already-aborted signal without connecting', async () => {
      const controller = new AbortController();
      controller.abort();
      const result = await provider.connect(controller.signal);
      expect(result).toEqual({ ok: false, error: { kind: 'aborted' } });
      expect(provider.status().connection).toBe('disconnected');
    });
  });
}
