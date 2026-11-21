import { describe, expect, it } from 'vitest';
import type { Capability } from '@remote-cockpit/domain';
import {
  annunciator,
  controlLifecycle,
  lifecycleText,
  selectorState,
} from '../models/command-lifecycle';
import { controlsNotice } from '../models/availability';
import { buttonLit, fcuWindows, formatFcuVerticalSpeed, stepCommand } from '../models/fcu';
import { guardFor, serverGuard } from '../models/guard';
import { visiblePages } from '../models/pages';
import { lightOptions } from '../models/panels';
import { formatFrequency, parseFrequency, parseSquawk } from '../models/radio';
import { AUTOFLIGHT, IDENTITY, execution, log, position } from './fixtures';

describe('command lifecycle', () => {
  it('shows the POST in flight, then the latest server entry for the control', () => {
    expect(controlLifecycle(undefined, ['fcu.altitude'], [])).toEqual({
      status: 'idle',
      detail: null,
    });
    expect(controlLifecycle(log(), ['fcu.altitude'], ['fcu.altitude']).status).toBe('pending');
    const failed = execution({
      status: 'failed',
      outcome: { code: 'NO_READBACK', detail: 'No change within 1000 ms.' },
    });
    const older = execution({ id: 'c0', status: 'confirmed' });
    const lifecycle = controlLifecycle(
      log(failed, older),
      ['fcu.altitude', 'fcu.altitude.mode'],
      [],
    );
    expect(lifecycle).toEqual({ status: 'failed', detail: 'No change within 1000 ms.' });
    expect(lifecycleText(lifecycle)).toBe('NOT CONFIRMED: No change within 1000 ms.');
    expect(controlLifecycle(log(failed), ['fcu.heading'], []).status).toBe('idle');
  });

  it('words every state and maps it onto annunciators and switches', () => {
    expect(lifecycleText({ status: 'idle', detail: null })).toBe('');
    expect(lifecycleText({ status: 'pending', detail: null })).toBe('SENDING…');
    expect(lifecycleText({ status: 'confirmed', detail: null })).toBe('CONFIRMED');
    expect(lifecycleText({ status: 'rejected', detail: 'Doors only on the ground.' })).toBe(
      'REFUSED: Doors only on the ground.',
    );
    expect(lifecycleText({ status: 'failed', detail: null })).toBe('NOT CONFIRMED');
    expect(annunciator(true, { status: 'confirmed', detail: null })).toEqual({
      state: 'on',
      lit: true,
    });
    expect(annunciator(false, { status: 'idle', detail: null })).toEqual({
      state: 'off',
      lit: false,
    });
    expect(annunciator(true, { status: 'pending', detail: null }).state).toBe('pending');
    expect(annunciator(true, { status: 'rejected', detail: null })).toEqual({
      state: 'failed',
      lit: true,
    });
    expect(selectorState({ status: 'pending', detail: null })).toBe('pending');
    expect(selectorState({ status: 'failed', detail: null })).toBe('failed');
    expect(selectorState({ status: 'confirmed', detail: null })).toBe('idle');
  });
});

describe('FCU model', () => {
  const p = position({
    indicatedAirspeed: 251.4,
    verticalSpeed: 1840,
    altitudeMsl: 12_004,
    heading: 123.6,
  }).position;

  it('shows the windows like the glareshield', () => {
    const [spd, hdg, alt, vs] = fcuWindows(AUTOFLIGHT, p);
    expect(spd).toMatchObject({ label: 'SPD', display: '---', managed: true, actual: 'IAS 251' });
    expect(hdg).toMatchObject({ label: 'HDG', display: '270', managed: false, actual: null });
    expect(alt).toMatchObject({
      display: '5000',
      accessibleValue: '5000 feet',
      actual: 'ALT 12004',
    });
    expect(vs).toMatchObject({ display: '-----', accessibleValue: 'dashes', actual: 'V/S +1800' });
    const mach = fcuWindows(
      { ...AUTOFLIGHT, speedUnit: 'mach', selectedMach: 0.78, speedManaged: false },
      undefined,
    )[0];
    expect(mach).toMatchObject({
      label: 'MACH',
      display: '.78',
      accessibleValue: 'Mach 0.78',
      actual: null,
    });
    expect(mach?.steps.map((s) => s.label)).toEqual(['−.05', '−.01', '+.01', '+.05']);
    const selected = fcuWindows(
      { ...AUTOFLIGHT, selectedSpeed: 250, selectedHeading: 5, selectedVerticalSpeed: -800 },
      p,
    );
    expect(selected.map((w) => w.display)).toEqual(['250', '005', '5000', '−0800']);
    expect(formatFcuVerticalSpeed(0)).toBe('00');
    expect(formatFcuVerticalSpeed(1500)).toBe('+1500');
  });

  it('turns knobs from the read-back, the pending value, or the current flight value', () => {
    expect(stepCommand('altitude', 1000, AUTOFLIGHT, p, undefined)).toEqual({
      type: 'fcu.setAltitude',
      altitude: 6000,
    });
    const pending = log(execution({ command: { type: 'fcu.setAltitude', altitude: 6000 } }));
    expect(stepCommand('altitude', 1000, AUTOFLIGHT, p, pending)).toEqual({
      type: 'fcu.setAltitude',
      altitude: 7000,
    });
    expect(
      stepCommand('altitude', -1000, { ...AUTOFLIGHT, selectedAltitude: 500 }, p, undefined),
    ).toEqual({
      type: 'fcu.setAltitude',
      altitude: 100,
    });
    expect(
      stepCommand('altitude', 1000, { ...AUTOFLIGHT, selectedAltitude: 48_500 }, p, undefined),
    ).toEqual({
      type: 'fcu.setAltitude',
      altitude: 49_000,
    });
    // ±1000 lands on the 1000 ft grid, as the A32NX rounds to it (recording 2026-11-21: 100 → 1100
    // settled on 1000 and never read back).
    expect(
      stepCommand('altitude', 1000, { ...AUTOFLIGHT, selectedAltitude: 100 }, p, undefined),
    ).toEqual({ type: 'fcu.setAltitude', altitude: 1000 });
    expect(
      stepCommand('altitude', -1000, { ...AUTOFLIGHT, selectedAltitude: 2100 }, p, undefined),
    ).toEqual({ type: 'fcu.setAltitude', altitude: 2000 });
    expect(
      stepCommand('altitude', 100, { ...AUTOFLIGHT, selectedAltitude: 2000 }, p, undefined),
    ).toEqual({ type: 'fcu.setAltitude', altitude: 2100 });
    expect(stepCommand('speed', 10, AUTOFLIGHT, p, undefined)).toEqual({
      type: 'fcu.setSpeed',
      speed: 261,
    });
    expect(stepCommand('speed', -10, { ...AUTOFLIGHT, selectedSpeed: 105 }, p, undefined)).toEqual({
      type: 'fcu.setSpeed',
      speed: 100,
    });
    expect(
      stepCommand(
        'speed',
        0.01,
        { ...AUTOFLIGHT, speedUnit: 'mach', selectedMach: 0.78 },
        p,
        undefined,
      ),
    ).toEqual({
      type: 'fcu.setMach',
      mach: 0.79,
    });
    expect(stepCommand('speed', 0.05, { ...AUTOFLIGHT, speedUnit: 'mach' }, p, undefined)).toEqual({
      type: 'fcu.setMach',
      mach: 0.83,
    });
    expect(
      stepCommand('heading', 10, { ...AUTOFLIGHT, selectedHeading: 355 }, p, undefined),
    ).toEqual({ type: 'fcu.setHeading', heading: 5 });
    expect(
      stepCommand('heading', -1, { ...AUTOFLIGHT, selectedHeading: null }, p, undefined),
    ).toEqual({ type: 'fcu.setHeading', heading: 123 });
    expect(stepCommand('verticalSpeed', -500, AUTOFLIGHT, p, undefined)).toEqual({
      type: 'fcu.setVerticalSpeed',
      verticalSpeed: 1300,
    });
    expect(
      stepCommand(
        'verticalSpeed',
        500,
        { ...AUTOFLIGHT, selectedVerticalSpeed: 5800 },
        p,
        undefined,
      ),
    ).toEqual({
      type: 'fcu.setVerticalSpeed',
      verticalSpeed: 6000,
    });
  });

  it('reads the pushbutton annunciators', () => {
    const lit = ['fd', 'loc', 'ap1', 'ap2', 'athr', 'exped', 'appr'] as const;
    expect(lit.map((b) => buttonLit(AUTOFLIGHT, b))).toEqual([
      true,
      false,
      true,
      false,
      true,
      false,
      false,
    ]);
    expect(
      buttonLit({ ...AUTOFLIGHT, autothrust: 'off', loc: true, appr: true, exped: true }, 'athr'),
    ).toBe(false);
  });
});

describe('radio model', () => {
  it('formats COM with three decimals and NAV with two', () => {
    expect(formatFrequency('com1', 121_805)).toBe('121.805');
    expect(formatFrequency('nav2', 110_300)).toBe('110.30');
  });

  it('parses typed frequencies and squawks with the server rules', () => {
    expect(parseFrequency('com1', '121.5')).toEqual({ ok: true, frequency: 121_500 });
    expect(parseFrequency('com2', ' 118,005 ')).toEqual({ ok: true, frequency: 118_005 });
    expect(parseFrequency('com1', '1218')).toEqual({ ok: true, frequency: 121_800 });
    expect(parseFrequency('nav1', '110.30')).toEqual({ ok: true, frequency: 110_300 });
    const com = parseFrequency('com1', '140.000');
    expect(com.ok ? null : com.message).toMatch(/COM channel/);
    const nav = parseFrequency('nav1', '110.32');
    expect(nav.ok ? null : nav.message).toMatch(/NAV channel/);
    expect(parseFrequency('com1', 'abc')).toMatchObject({ ok: false });
    expect(parseSquawk(' 7000 ')).toEqual({ ok: true, code: '7000' });
    expect(parseSquawk('7800')).toMatchObject({ ok: false });
  });
});

describe('guards, availability and pages', () => {
  it('asks before guarded commands, assuming airborne without a position', () => {
    const off = { type: 'engine.master', engine: 1, on: false } as const;
    expect(guardFor(off, position().position)?.title).toBe('ENG 1 MASTER OFF');
    expect(guardFor(off, undefined)?.title).toBe('ENG 1 MASTER OFF IN FLIGHT');
    expect(
      guardFor({ type: 'ground.parkingBrake', on: true }, position({ groundSpeed: 20 }).position)
        ?.severity,
    ).toBe('warning');
    expect(guardFor({ type: 'fcu.push', knob: 'speed' }, undefined)).toBeNull();
    expect(serverGuard('Confirm to proceed.')).toMatchObject({ title: 'CONFIRMATION REQUIRED' });
  });

  it('explains why controls are not shown', () => {
    const connected = {
      provider: 'mock',
      connection: 'connected',
      transports: {},
      simulatorVersion: 'unknown',
    } as const;
    expect(controlsNotice({ ...connected, provider: 'none' }, undefined)).toMatch(
      /No simulator provider/,
    );
    expect(controlsNotice(undefined, undefined)).toBe('Waiting for the simulator…');
    expect(controlsNotice(connected, null)).toMatch(/Waiting for an aircraft/);
    expect(controlsNotice(connected, { ...IDENTITY, typeId: 'GENERIC', title: 'Cessna 172' })).toBe(
      'No Flight Deck controls for this aircraft (Cessna 172).',
    );
    expect(controlsNotice(connected, IDENTITY)).toMatch(/flight deck state/);
  });

  it('hides pages the aircraft cannot use, keeps STATUS', () => {
    const only = (caps: readonly Capability[]) => (c: Capability) => caps.includes(c);
    expect(visiblePages(only(['radios'])).map((p) => p.label)).toEqual(['RADIO', 'STATUS']);
    expect(visiblePages(() => true)).toHaveLength(6);
    expect(lightOptions('nose').map((o) => o.label)).toEqual(['OFF', 'TAXI', 'T.O.']);
  });
});
