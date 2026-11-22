import { describe, expect, it } from 'vitest';
import type { DetectedAircraft, DomainEvent, SimulatorVersion } from '@remote-cockpit/domain';
import { EventBus } from '../events/event-bus';
import { sampleDetectedA32nx } from '../testing/builders';
import { InMemoryCameraShortcutsRepository } from '../testing/camera-fakes';
import { CameraShortcutsService, cameraSetKey } from './camera-shortcuts-service';

function setup(repository = new InMemoryCameraShortcutsRepository()) {
  const eventBus = new EventBus();
  const events: DomainEvent[] = [];
  eventBus.subscribeAll((event) => events.push(event));
  const errors: unknown[] = [];
  const flying: { aircraft: DetectedAircraft | null; version: SimulatorVersion | null } = {
    aircraft: sampleDetectedA32nx(),
    version: 'msfs2024',
  };
  const service = new CameraShortcutsService({
    eventBus,
    repository,
    aircraft: () => flying.aircraft,
    simulatorVersion: () => flying.version,
    onPersistError: (error) => errors.push(error),
  });
  return { service, repository, events, errors, flying };
}

describe('CameraShortcutsService', () => {
  it('keeps one set per aircraft and simulator, and saves every change', async () => {
    const { service, repository, events, flying } = setup();
    await service.ready();
    expect(service.snapshot()).toEqual({ aircraft: 'FBW_A32NX@msfs2024', byCard: {} });
    const set = service.setCard('fcu-page', ['instrument:2', 'instrument:2', 'pilot:2']);
    expect(set.ok && set.value.byCard).toEqual({ 'fcu-page': ['instrument:2', 'pilot:2'] });
    await service.flushed();
    expect(repository.stored).toEqual({
      'FBW_A32NX@msfs2024': { 'fcu-page': ['instrument:2', 'pilot:2'] },
    });
    expect(events).toContainEqual({
      type: 'camera.shortcutsChanged',
      aircraft: 'FBW_A32NX@msfs2024',
    });
    flying.version = 'msfs2020';
    expect(service.snapshot().byCard).toEqual({});
    flying.version = null;
    expect(service.snapshot().aircraft).toBe('FBW_A32NX@unknown');
  });

  it('clears a card with an empty list, and needs an aircraft', async () => {
    const { service, flying } = setup(
      new InMemoryCameraShortcutsRepository({ 'FBW_A32NX@msfs2024': { a: ['mode:drone'] } }),
    );
    await service.ready();
    expect(service.snapshot().byCard).toEqual({ a: ['mode:drone'] });
    const cleared = service.setCard('a', []);
    expect(cleared.ok && cleared.value.byCard).toEqual({});
    flying.aircraft = null;
    expect(service.snapshot()).toEqual({ aircraft: null, byCard: {} });
    expect(service.setCard('a', ['mode:drone'])).toEqual({
      ok: false,
      error: { kind: 'noAircraft' },
    });
  });

  it('reports storage errors and keeps working', async () => {
    const repository = new InMemoryCameraShortcutsRepository();
    repository.failWith = new Error('disk');
    const { service, errors } = setup(repository);
    await service.ready();
    expect(service.setCard('a', ['pilot:1']).ok).toBe(true);
    await service.flushed();
    expect(errors).toHaveLength(2);
    expect(cameraSetKey(sampleDetectedA32nx(), 'msfs2020')).toBe('FBW_A32NX@msfs2020');
  });
});
