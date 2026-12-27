import { describe, expect, it } from 'vitest';
import type { Capability } from '@remote-cockpit/domain';
import {
  annunciator,
  controlLifecycle,
  lifecycleText,
  selectorState,
  settledIds,
} from '../models/command-lifecycle';
import { formatLandingElevation, landingElevationAfter } from '../models/atc';
import { controlsNotice } from '../models/availability';
import {
  buttonLit,
  fcuSegmentText,
  fcuWindows,
  formatFcuFlightPathAngle,
  formatFcuVerticalSpeed,
  stepCommand,
} from '../models/fcu';
import { guardFor, serverGuard } from '../models/guard';
import { visiblePages } from '../models/pages';
import { pushbackView, speedText, steerText, tugFactor } from '../models/pushback';
import { lightOptions } from '../models/panels';
import { formatFrequency, parseFrequency, parseSquawk } from '../models/radio';
import {
  baroAfter,
  brightnessAfter,
  baroSegmentText,
  formatBaro,
  ndFilterAfter,
  parseBaro,
  simQnhSetting,
} from '../models/efis';
import {
  angleAtFraction,
  detentAt,
  leverFraction,
  nextDetent,
  snapLever,
  formatLever,
  formatLeverPercent,
  leverPercent,
  formatPitchTrim,
  formatRudderTrim,
  nudgedAngle,
  parsePitchTrim,
  pitchTrimAfter,
  rudderTrimAfter,
  speedbrakeStep,
} from '../models/flight-controls';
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

  it('does not replay a failure that had settled before the page opened', () => {
    const failed = execution({ id: 'c1', status: 'failed' });
    const past = settledIds(log(failed));
    expect(controlLifecycle(log(failed), ['fcu.altitude'], [], past).status).toBe('idle');
    const newer = execution({ id: 'c2', status: 'failed' });
    expect(controlLifecycle(log(newer, failed), ['fcu.altitude'], [], past).status).toBe('failed');
    expect(settledIds(log(execution({ id: 'c3', status: 'pending' }))).size).toBe(0);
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
    indicatedAltitude: 12_004,
    heading: 123.6,
  }).position;

  it('shows the windows like the glareshield', () => {
    const [spd, hdg, alt, vs] = fcuWindows(AUTOFLIGHT, p);
    expect(spd).toMatchObject({ label: 'SPD', display: '---', managed: true, actual: 'IAS 251' });
    expect(hdg).toMatchObject({ label: 'HDG', display: '270', managed: false, selected: true });
    expect(hdg?.actual).toMatch(/^HDG \d{3}$/);
    expect(spd?.legends).toEqual([
      { label: 'SPD', active: true },
      { label: 'MACH', active: false },
    ]);
    expect([spd?.pushHint, spd?.pullHint]).toEqual(['MNGD', 'SEL']);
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
    // The LCD writes the V/S hundreds as small "oo", as the aircraft's FCU does.
    expect(selected.map(fcuSegmentText)).toEqual(['250', '005', '5000', '−08oo']);
    expect(fcuSegmentText({ label: 'V/S', display: '00', value: 0 })).toBe('00oo');
    expect(fcuSegmentText({ label: 'V/S', display: '-----', value: null })).toBe('-----');
  });

  it('shows and turns a flight path angle in TRK-FPA mode (#159)', () => {
    const fpa = { ...AUTOFLIGHT, trkFpa: true, selectedFlightPathAngle: -3 };
    const flying = position({ groundSpeed: 140, verticalSpeed: -743 }).position;
    const window = fcuWindows(fpa, flying)[3];
    expect(window).toMatchObject({
      knob: 'verticalSpeed',
      label: 'FPA',
      accessibleLabel: 'Selected flight path angle',
      display: '−3.0',
      accessibleValue: '−3.0 degrees',
      selected: true,
      value: -3,
      actual: 'FPA −3.0',
    });
    expect(window?.steps.map((s) => s.label)).toEqual(['−.5', '−.1', '+.1', '+.5']);
    if (!window) throw new Error('no FPA window');
    expect(fcuSegmentText(window)).toBe('−3.0');
    expect(formatFcuFlightPathAngle(0)).toBe('0.0');
    expect(formatFcuFlightPathAngle(2.5)).toBe('+2.5');
    // Dashed: nothing selected. Too slow for a meaningful angle: dashes there too.
    expect(
      fcuWindows({ ...fpa, selectedFlightPathAngle: null }, position({}).position)[3],
    ).toMatchObject({
      display: '-----',
      accessibleValue: 'dashes',
      value: null,
      actual: 'FPA ---',
    });

    const turn = (delta: number, selected: number | null, justSent: number | null = null) =>
      stepCommand(
        'verticalSpeed',
        delta,
        { ...fpa, selectedFlightPathAngle: selected },
        flying,
        undefined,
        justSent,
      );
    const angle = (flightPathAngle: number) => ({
      type: 'fcu.setFlightPathAngle',
      flightPathAngle,
    });
    expect(turn(0.1, -3)).toEqual(angle(-2.9));
    expect(turn(-0.1, 0.3)).toEqual(angle(0.2));
    expect(turn(0.1, -0.1)).toEqual(angle(0));
    expect(turn(0.5, 9.8)).toEqual(angle(9.9));
    expect(turn(-0.5, -9.8)).toEqual(angle(-9.9));
    // Dashed: from the angle being flown. Auto-repeat: from the angle just sent.
    expect(turn(-0.5, null)).toEqual(angle(-3.5));
    expect(turn(0.1, -3, -2.9)).toEqual(angle(-2.8));
    // A V/S still pending from before the mode change is not an angle.
    const pendingVs = log(
      execution({ command: { type: 'fcu.setVerticalSpeed', verticalSpeed: 1500 } }),
    );
    expect(stepCommand('verticalSpeed', 0.1, fpa, flying, pendingVs)).toEqual(angle(-2.9));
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

  it('hides pages the aircraft cannot use', () => {
    const only = (caps: readonly Capability[]) => (c: Capability) => caps.includes(c);
    expect(visiblePages(only(['radios'])).map((p) => p.label)).toEqual(['RADIO']);
    // LIGHTS moved to the overhead (OVHD › PRESS/LT), ENG into F/CTL beside the landing gear.
    expect(visiblePages(() => true)).toHaveLength(6);
    expect(visiblePages(only(['camera'])).map((p) => p.label)).toEqual(['VIEWS']);
    // The overhead is its own section now (OVERHEAD_PAGES), no longer a flight deck page.
    expect(visiblePages(only(['fuelSystem']))).toEqual([]);
    expect(visiblePages(only(['brakes', 'doors'])).map((p) => p.label)).toEqual(['SERVICES']);
    expect(visiblePages(only(['groundServices'])).map((p) => p.label)).toEqual(['SERVICES']);
    expect(lightOptions('nose').map((o) => o.label)).toEqual(['OFF', 'TAXI', 'T.O.']);
    expect(lightOptions('navLogo').map((o) => o.label)).toEqual(['OFF', '1', '2']);
  });
});

describe('EFIS entries', () => {
  it('turns the baro knob one detent in the unit shown, within range', () => {
    expect(baroAfter(1013.2, 'hPa', 1)).toBe(1014);
    expect(baroAfter(1013.21, 'inHg', -1)).toBeCloseTo(29.91 * 33.8639, 6);
    expect(baroAfter(1100, 'hPa', 1)).toBe(1100);
    expect(baroAfter(null, 'hPa', 1)).toBeNull();
  });

  it('shows the baro window in its unit, STD when standard', () => {
    expect(formatBaro(null, 'hPa')).toBe('STD');
    expect(baroSegmentText(true, 1013, '1013')).toBe('Std');
    expect(baroSegmentText(false, null, 'STD')).toBe('----');
    expect(baroSegmentText(false, 1013, '1013')).toBe('1013');
    expect(formatBaro(1013.2, 'hPa')).toBe('1013');
    expect(formatBaro(1013.21, 'inHg')).toBe('29.92');
  });

  it('parses QNH in hPa or inHg into hPa, inside the A320 range', () => {
    expect(parseBaro('1018', 'hPa')).toEqual({ ok: true, pressure: 1018 });
    const inHg = parseBaro('29.92', 'inHg');
    expect(inHg.ok && Math.round(inHg.pressure * 10) / 10).toBe(1013.2);
    expect(parseBaro('2992', 'inHg')).toEqual(inHg);
    expect(parseBaro('29.92', 'hPa')).toMatchObject({ ok: false });
    expect(parseBaro('1013', 'inHg')).toMatchObject({ ok: false });
    const low = parseBaro('700', 'hPa');
    expect(!low.ok && low.message).toMatch(/745/);
  });

  it('turns brightness in whole percent, within 0-100 %', () => {
    expect(brightnessAfter(42.4, 10)).toBe(52);
    expect(brightnessAfter(95, 10)).toBe(100);
    expect(brightnessAfter(4, -10)).toBe(0);
  });
});

describe('flight controls', () => {
  it('names the lever detents and the angles between them', () => {
    expect(detentAt(25.3)).toBe('climb');
    expect(detentAt(12)).toBeNull();
    expect(formatLever(-20)).toBe('MAX REV');
    expect(formatLever(12.5)).toBe('12.5°');
  });

  it('nudges the levers without crossing idle into reverse', () => {
    expect(nudgedAngle(0, -2.5)).toBe(0);
    expect(nudgedAngle(25, 2.5)).toBe(27.5);
    expect(nudgedAngle(44, 2.5)).toBe(45);
    expect(nudgedAngle(-6, 2.5)).toBe(-6);
    expect(nudgedAngle(-6, -2.5)).toBe(-7.5);
  });

  it('reads the speed brake marks and formats the trims', () => {
    expect(speedbrakeStep(49)).toBe('50');
    expect(speedbrakeStep(40)).toBeNull();
    expect(formatPitchTrim(1.24)).toBe('1.2 UP');
    expect(formatPitchTrim(-0.5)).toBe('0.5 DN');
    expect(formatPitchTrim(0.02)).toBe('0.0');
    expect(formatRudderTrim(-2.3)).toBe('L 2.3');
    expect(formatRudderTrim(0.5)).toBe('R 0.5');
    expect(pitchTrimAfter(13.2, 0.5)).toBe(13.5);
    expect(rudderTrimAfter(-19.8, -0.5)).toBe(-20);
  });

  it('parses a takeoff trim as the MCDU writes it', () => {
    expect(parsePitchTrim('1.2UP')).toEqual({ ok: true, angle: 1.2 });
    expect(parsePitchTrim('up 1.2')).toEqual({ ok: true, angle: 1.2 });
    expect(parsePitchTrim('0.5 DN')).toEqual({ ok: true, angle: -0.5 });
    expect(parsePitchTrim('-0.5')).toEqual({ ok: true, angle: -0.5 });
    expect(parsePitchTrim('UP1.2DN')).toMatchObject({ ok: false });
    expect(parsePitchTrim('14UP')).toMatchObject({ ok: false });
    expect(parsePitchTrim('abc')).toMatchObject({ ok: false });
  });
});

describe('thrust quadrant', () => {
  it('maps lever angles to the track and back', () => {
    expect(leverFraction(45)).toBe(0);
    expect(leverFraction(-20)).toBe(1);
    expect(angleAtFraction(leverFraction(25))).toBeCloseTo(25);
    expect(angleAtFraction(-0.5)).toBe(45);
    expect(angleAtFraction(2)).toBe(-20);
  });

  it('drops a dragged lever into a near detent, never between IDLE and REV IDLE', () => {
    expect(snapLever(26.8)).toBe(25);
    expect(snapLever(30.3)).toBe(30.5);
    expect(snapLever(-2.5)).toBe(0);
    expect(snapLever(-3.5)).toBe(-6);
    expect(snapLever(-12.2)).toBe(-12);
  });

  it('finds the next detent up or down, staying at the end stops', () => {
    expect(nextDetent(25, 1)).toBe(35);
    expect(nextDetent(12, -1)).toBe(0);
    expect(nextDetent(45, 1)).toBe(45);
    expect(nextDetent(-20, -1)).toBe(-20);
  });
});

describe('lever percent', () => {
  it('counts the forward travel from idle to TOGA, and reverse as negative', () => {
    expect(leverPercent(0)).toBe(0);
    expect(leverPercent(45)).toBe(100);
    expect(leverPercent(0.45)).toBe(1);
    expect(leverPercent(-20)).toBe(-100);
    expect(formatLeverPercent(22.5)).toBe('50%');
    expect(formatLeverPercent(-10)).toBe('REV 50%');
  });
});

describe('LDG ELEV knob', () => {
  it('steps the landing elevation through AUTO at the bottom', () => {
    expect(landingElevationAfter(null, 1)).toBe(-2000);
    expect(landingElevationAfter(null, -1)).toBeNull();
    expect(landingElevationAfter(-2000, -1)).toBeNull();
    expect(landingElevationAfter(1500, 1)).toBe(2000);
    expect(landingElevationAfter(14_000, 1)).toBe(14_000);
    expect(formatLandingElevation(null)).toBe('AUTO');
    expect(formatLandingElevation(1500)).toBe('1500 ft');
  });
});

describe('ndFilterAfter', () => {
  it('toggles the lit overlay off and replaces another one', () => {
    expect(ndFilterAfter('none', 'wpt')).toBe('wpt');
    expect(ndFilterAfter('wpt', 'wpt')).toBe('none');
    expect(ndFilterAfter('wpt', 'ndb')).toBe('ndb');
  });
});

describe('simQnhSetting', () => {
  it('rounds the simulator pressure to what the baro window shows', () => {
    expect(simQnhSetting(1021.6, 'hPa')).toBe(1022);
    expect(simQnhSetting(1013.25, 'inHg')).toBeCloseTo(29.92 * 33.8639, 6);
  });
  it('is null while unknown or out of range', () => {
    expect(simQnhSetting(null, 'hPa')).toBeNull();
    expect(simQnhSetting(Number.NaN, 'hPa')).toBeNull();
    expect(simQnhSetting(600, 'hPa')).toBeNull();
  });
});

describe('pushback model', () => {
  const inputs = {
    called: false,
    status: 'none',
    speedFactor: 0,
    parkingBrake: true,
  } as const;

  it('tells the pilot what to do next and drives only an attached tug', () => {
    expect(pushbackView(inputs)).toMatchObject({
      tug: 'release',
      tugNote: 'NO TUG',
      canDrive: false,
    });
    expect(pushbackView({ ...inputs, called: true, status: 'inTransit' }).notice).toMatch(
      /driving up/,
    );
    expect(pushbackView({ ...inputs, status: 'inTransit' }).notice).toMatch(/leaving/);
    const attached = { ...inputs, called: true, status: 'attached' } as const;
    expect(pushbackView(attached)).toMatchObject({ tug: 'call', canDrive: true });
    expect(pushbackView({ ...attached, speedFactor: -0.3 }).notice).toMatch(/parking brake/);
    expect(pushbackView({ ...attached, parkingBrake: false, speedFactor: -0.3 }).notice).toMatch(
      /STOP/,
    );
  });

  it('writes the factors for the pilot and snaps slider values', () => {
    expect(speedText(0)).toBe('STOP');
    expect(speedText(-0.4)).toBe('BACK 40 %');
    expect(speedText(0.004)).toBe('STOP');
    expect(steerText(0.25)).toBe('RIGHT 25 %');
    expect(steerText(-1)).toBe('LEFT 100 %');
    expect(steerText(0)).toBe('STRAIGHT');
    expect(tugFactor(0.30000000000000004)).toBe(0.3);
    expect(tugFactor(-1.4)).toBe(-1);
  });
});
