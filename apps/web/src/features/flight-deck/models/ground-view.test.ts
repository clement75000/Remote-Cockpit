import { describe, expect, it } from 'vitest';
import { groundViewMarkers, type GroundViewInputs } from './ground-view';

const INPUTS: GroundViewInputs = {
  doors: { main: 'closed', cargo: 'open', catering: 'moving' },
  externalPowerAvailable: false,
  loading: { boardingActive: true, refuelActive: false },
  doorsControllable: true,
  servicesControllable: true,
};

const byId = (inputs: GroundViewInputs, id: string) => {
  const marker = groundViewMarkers(inputs).find((m) => m.id === id);
  if (!marker) throw new Error(`no marker ${id}`);
  return marker;
};

describe('aircraft ground view', () => {
  it('marks every door, vehicle and loading operation, front to back', () => {
    const markers = groundViewMarkers(INPUTS);
    expect(markers.map((m) => m.id)).toEqual([
      'groundService.gpu',
      'groundService.jetway',
      'door.main',
      'door.cargo',
      'groundService.baggage',
      'loading.fuel',
      'loading.boarding',
      'groundService.catering',
      'door.catering',
    ]);
    const rows = markers.map((m) => m.row);
    expect(rows).toEqual([...rows].sort((a, b) => a - b));
  });

  it('keeps the chips on one side far enough apart for a finger', () => {
    for (const side of ['left', 'right'] as const) {
      const rows = groundViewMarkers(INPUTS)
        .filter((m) => m.side === side)
        .map((m) => m.row);
      rows.slice(1).forEach((row, i) => {
        expect(row - (rows[i] ?? 0)).toBeGreaterThanOrEqual(12);
      });
    }
  });

  it('toggles a door, and leaves a moving door alone', () => {
    const main = byId(INPUTS, 'door.main');
    expect(main).toMatchObject({ state: 'CLOSED', tone: 'closed', side: 'left' });
    expect(main.command).toEqual({ type: 'door.set', door: 'main', open: true });
    expect(main.name).toBe('Main door, forward left on the aircraft view: CLOSED. Press to open.');
    const cargo = byId(INPUTS, 'door.cargo');
    expect(cargo).toMatchObject({ state: 'OPEN', tone: 'open', side: 'right' });
    expect(cargo.command).toEqual({ type: 'door.set', door: 'cargo', open: false });
    const catering = byId(INPUTS, 'door.catering');
    expect(catering).toMatchObject({ state: 'MOVING', tone: 'open', command: null });
    expect(catering.target).toBe('door.catering');
  });

  it('calls vehicles, showing only what the simulator reports', () => {
    const gpu = byId(INPUTS, 'groundService.gpu');
    expect(gpu).toMatchObject({ state: 'NOT CONNECTED', tone: 'off' });
    expect(gpu.command).toEqual({ type: 'groundService.toggle', service: 'gpu' });
    expect(byId({ ...INPUTS, externalPowerAvailable: true }, 'groundService.gpu')).toMatchObject({
      state: 'CONNECTED',
      tone: 'closed',
    });
    const bridge = byId(INPUTS, 'groundService.jetway');
    expect(bridge.tone).toBe('off');
    expect(bridge.target).toBe('groundService.jetway');
    expect(bridge.name).toBe(
      'Jet bridge on the aircraft view: not reported by the simulator. Press to call it or send it away.',
    );
  });

  it('shows boarding and refuelling as displays only', () => {
    expect(byId(INPUTS, 'loading.boarding')).toMatchObject({
      state: 'IN PROGRESS',
      tone: 'closed',
      command: null,
    });
    expect(byId(INPUTS, 'loading.fuel')).toMatchObject({ state: 'IDLE', tone: 'off' });
    expect(
      byId({ ...INPUTS, loading: { boardingActive: false, refuelActive: true } }, 'loading.fuel'),
    ).toMatchObject({ state: 'REFUELLING', tone: 'closed' });
    const unreported = groundViewMarkers({ ...INPUTS, loading: null }).map((m) => m.id);
    expect(unreported).not.toContain('loading.fuel');
    expect(unreported).not.toContain('loading.boarding');
  });

  it('sends nothing the aircraft cannot do', () => {
    const fixed = { ...INPUTS, doorsControllable: false, servicesControllable: false };
    for (const marker of groundViewMarkers(fixed)) {
      expect(marker.command).toBeNull();
      expect(marker.target).toBeNull();
      expect(marker.name).not.toMatch(/Press/);
    }
  });
});
