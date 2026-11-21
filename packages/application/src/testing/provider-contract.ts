import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { expectedReadback, type AircraftCommand, type CockpitState } from '@remote-cockpit/domain';
import type { ISimulatorProvider, ProviderEvent } from '../ports';

export interface ProviderContractOptions {
  /**
   * Brings a connected provider to the point where it knows the aircraft and its cockpit state
   * (for real providers: feed the fake transport a title and a cockpit sample).
   */
  readonly prepareAircraft?: (provider: ISimulatorProvider) => Promise<void> | void;
  /**
   * For providers that simulate the aircraft (Mock): moves simulated time forward. With it, the
   * suite also checks that executed commands are read back in later cockpit samples.
   */
  readonly advance?: (ms: number) => void;
  /** Command used by the execution tests (default: parking brake on). */
  readonly command?: AircraftCommand;
}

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
  options: ProviderContractOptions = {},
): void {
  const command: AircraftCommand = options.command ?? { type: 'ground.parkingBrake', on: true };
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

    it('refuses to execute commands while disconnected', async () => {
      const result = await provider.execute(command);
      expect(result.ok).toBe(false);
    });

    it('takes a command once connected to an aircraft', async () => {
      await provider.connect();
      await options.prepareAircraft?.(provider);
      const result = await provider.execute(command);
      expect(result).toEqual({ ok: true, value: undefined });
    });

    it('stops taking commands after disconnect', async () => {
      await provider.connect();
      await options.prepareAircraft?.(provider);
      await provider.disconnect();
      expect((await provider.execute(command)).ok).toBe(false);
    });

    const advance = options.advance;
    if (advance) {
      it('reads executed commands back in cockpit samples within 1 s', async () => {
        const samples: CockpitState[] = [];
        provider.onEvent((event) => {
          if (event.type === 'aircraft.cockpitSampled') samples.push(event.state);
        });
        await provider.connect();
        await options.prepareAircraft?.(provider);
        const baseline = samples.at(-1);
        expect(baseline).toBeDefined();
        if (!baseline) return;
        await provider.execute(command);
        advance(1_000);
        expect(samples.some(expectedReadback(command, baseline))).toBe(true);
      });
    }
  });
}
