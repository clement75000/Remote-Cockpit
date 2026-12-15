import { describe, expect, it } from 'vitest';
import {
  FLIGHT_PHASES,
  feet,
  flightPhaseOrder,
  timestamp,
  type CockpitState,
  volts,
} from '@remote-cockpit/domain';
import {
  A320_NORMAL_CHECKLISTS as A320,
  all,
  any,
  applySensing,
  between,
  checklistProgress,
  dueChecklist,
  equals,
  evaluatePredicate,
  findChecklist,
  itemStatus,
  atLeast,
  newChecklistSession,
  not,
  oneOf,
  predicatePaths,
  readPath,
  withChecklistReset,
  withItemStatus,
  type ChecklistDefinition,
  type ChecklistSession,
} from './index';
import { coldAndDarkCockpit, sensing } from './testing/cold-and-dark';

const session = () => newChecklistSession('flight-1', timestamp(0));

const checklist = (id: string): ChecklistDefinition => {
  const found = findChecklist(A320, id);
  if (!found) throw new Error(`no checklist ${id}`);
  return found;
};

/** Every item of a checklist checked by hand. */
const completed = (base: ChecklistSession, id: string): ChecklistSession =>
  checklist(id).items.reduce((s, item) => withItemStatus(s, id, item.id, 'checked'), base);

const poweredUp = (cockpit: CockpitState): CockpitState => ({
  ...cockpit,
  overhead: {
    ...cockpit.overhead,
    batteries: { bat1: true, bat2: true },
    batteryVoltage: { bat1: volts(28), bat2: volts(27.6) },
    pushbuttons: {
      gen1: true,
      gen2: true,
      apuGen: true,
      busTie: true,
      acEssFeed: true,
      commercial: true,
      galyCab: true,
      hydEng1Pump: true,
      hydEng2Pump: true,
      hydBlueElecPump: true,
      hydYellowElecPump: true,
      hydPtu: true,
      fuelModeSel: true,
      adirsIr1: true,
      adirsIr2: true,
      adirsIr3: true,
      adirsAdr1: true,
      adirsAdr2: true,
      adirsAdr3: true,
      engBleed1: true,
      engBleed2: true,
      hotAir: true,
      ramAir: true,
    },
    lights: {
      batteries: { bat1: { upper: false, lower: false }, bat2: { upper: false, lower: false } },
      fuelPumps: {
        l1: { upper: false, lower: false },
        l2: { upper: false, lower: false },
        c1: { upper: false, lower: false },
        c2: { upper: false, lower: false },
        r1: { upper: false, lower: false },
        r2: { upper: false, lower: false },
      },
      crossfeed: { upper: false, lower: false },
      externalPower: { upper: false, lower: false },
      packs: { pack1: { upper: false, lower: false }, pack2: { upper: false, lower: false } },
      antiIce: {
        wing: { upper: false, lower: false },
        eng1: { upper: false, lower: false },
        eng2: { upper: false, lower: false },
      },
      probeWindowHeat: { upper: false, lower: false },
      crewOxygen: { upper: false, lower: false },
      pressModeSel: { upper: false, lower: false },
      ditching: { upper: false, lower: false },
      pushbuttons: {
        gen1: { upper: false, lower: false },
        gen2: { upper: false, lower: false },
        apuGen: { upper: false, lower: false },
        busTie: { upper: false, lower: false },
        acEssFeed: { upper: false, lower: false },
        commercial: { upper: false, lower: false },
        galyCab: { upper: false, lower: false },
        hydEng1Pump: { upper: false, lower: false },
        hydEng2Pump: { upper: false, lower: false },
        hydBlueElecPump: { upper: false, lower: false },
        hydYellowElecPump: { upper: false, lower: false },
        hydPtu: { upper: false, lower: false },
        fuelModeSel: { upper: false, lower: false },
        adirsIr1: { upper: false, lower: false },
        adirsIr2: { upper: false, lower: false },
        adirsIr3: { upper: false, lower: false },
        adirsAdr1: { upper: false, lower: false },
        adirsAdr2: { upper: false, lower: false },
        adirsAdr3: { upper: false, lower: false },
        engBleed1: { upper: false, lower: false },
        engBleed2: { upper: false, lower: false },
        hotAir: { upper: false, lower: false },
        ramAir: { upper: false, lower: false },
        idg1: { upper: false, lower: false },
        idg2: { upper: false, lower: false },
        adirsOnBat: { upper: false, lower: false },
        apuBleed: { upper: false, lower: false },
      },
    },
    externalPower: { available: true, on: true },
  },
});

describe('A320 normal checklists', () => {
  it('has the 15 normal checklists, cold & dark to securing, in flight order', () => {
    expect(A320.checklists).toHaveLength(15);
    expect(A320.checklists[0]?.id).toBe('cold-and-dark');
    expect(A320.checklists.at(-1)?.id).toBe('securing');
    const orders = A320.checklists.map((definition) => flightPhaseOrder(definition.phase));
    expect(orders).toEqual([...orders].sort((a, b) => a - b));
  });

  it('uses unique checklist ids and unique item ids per checklist', () => {
    const ids = A320.checklists.map((definition) => definition.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const definition of A320.checklists) {
      const itemIds = definition.items.map((item) => item.id);
      expect(new Set(itemIds).size, definition.id).toBe(itemIds.length);
      expect(definition.items.length, definition.id).toBeGreaterThan(0);
    }
  });

  it('only senses paths the aircraft state provides', () => {
    const state = sensing();
    for (const definition of A320.checklists) {
      for (const item of definition.items) {
        if (!item.sensor) continue;
        for (const path of predicatePaths(item.sensor)) {
          expect(readPath(state, path), `${definition.id}/${item.id}: ${path}`).not.toBeUndefined();
        }
        expect(evaluatePredicate(item.sensor, state), `${definition.id}/${item.id}`).not.toBeNull();
      }
    }
  });

  it('senses the TCAS item from the TCAS mode knob: only TA/RA ticks it', () => {
    const sensor = checklist('before-takeoff').items.find((item) => item.id === 'tcas')?.sensor;
    if (!sensor) throw new Error('the TCAS item has no sensor');
    const withTcas = (mode: 'stby' | 'ta' | 'taRa') =>
      sensing((cockpit) => ({
        ...cockpit,
        radios: { ...cockpit.radios, tcas: { ...cockpit.radios.tcas, mode } },
      }));
    expect(evaluatePredicate(sensor, withTcas('stby'))).toBe(false);
    expect(evaluatePredicate(sensor, withTcas('ta'))).toBe(false);
    expect(evaluatePredicate(sensor, withTcas('taRa'))).toBe(true);
  });

  it('senses FCU ALTITUDE once the window leaves the cold & dark 100 ft', () => {
    const sensor = checklist('cockpit-preparation').items.find(
      (item) => item.id === 'fcu-altitude',
    )?.sensor;
    if (!sensor) throw new Error('the FCU ALTITUDE item has no sensor');
    const withAltitude = (selectedAltitude: number) =>
      sensing((cockpit) => ({
        ...cockpit,
        autoflight: { ...cockpit.autoflight, selectedAltitude: feet(selectedAltitude) },
      }));
    expect(evaluatePredicate(sensor, withAltitude(100))).toBe(false);
    expect(evaluatePredicate(sensor, withAltitude(900))).toBe(false);
    expect(evaluatePredicate(sensor, withAltitude(1000))).toBe(true);
    expect(evaluatePredicate(sensor, withAltitude(5000))).toBe(true);
  });

  it('senses TRANSPONDER CODE once the code is no longer a default one', () => {
    const sensor = checklist('before-start').items.find(
      (item) => item.id === 'transponder',
    )?.sensor;
    if (!sensor) throw new Error('the TRANSPONDER item has no sensor');
    const withCode = (transponderCode: string) =>
      sensing((cockpit) => ({ ...cockpit, radios: { ...cockpit.radios, transponderCode } }));
    for (const code of ['2000', '1200', '7000']) {
      expect(evaluatePredicate(sensor, withCode(code)), code).toBe(false);
    }
    expect(evaluatePredicate(sensor, withCode('4721'))).toBe(true);
  });

  it('senses LDG ELEVATION from the knob on AUTO', () => {
    const sensor = checklist('descent').items.find(
      (item) => item.id === 'landing-elevation',
    )?.sensor;
    if (!sensor) throw new Error('the LDG ELEVATION item has no sensor');
    const withElevation = (landingElevation: number | null) =>
      sensing((cockpit) => ({
        ...cockpit,
        overhead: {
          ...cockpit.overhead,
          cabinPressure: {
            ...cockpit.overhead.cabinPressure,
            landingElevation: landingElevation === null ? null : feet(landingElevation),
          },
        },
      }));
    expect(evaluatePredicate(sensor, withElevation(null))).toBe(true);
    expect(evaluatePredicate(sensor, withElevation(1500))).toBe(false);
  });

  it('senses WEATHER RADAR & PWS: ticked only with the radar SYS and PWS both off', () => {
    const sensor = checklist('after-landing').items.find((item) => item.id === 'radar')?.sensor;
    if (!sensor) throw new Error('the radar item has no sensor');
    const withRadar = (sys: 'sys1' | 'off', pws: boolean) =>
      sensing((cockpit) => ({ ...cockpit, radar: { ...cockpit.radar, sys, pws } }));
    expect(evaluatePredicate(sensor, withRadar('sys1', true))).toBe(false);
    expect(evaluatePredicate(sensor, withRadar('off', true))).toBe(false);
    expect(evaluatePredicate(sensor, withRadar('sys1', false))).toBe(false);
    expect(evaluatePredicate(sensor, withRadar('off', false))).toBe(true);
  });

  it('senses GEAR PINS & COVERS from the beacon, after the BEACON line', () => {
    const items = checklist('before-start').items.map((item) => item.id);
    expect(items.indexOf('gear-pins')).toBe(items.indexOf('beacon') + 1);
    const sensor = checklist('before-start').items.find((item) => item.id === 'gear-pins')?.sensor;
    if (!sensor) throw new Error('the GEAR PINS item has no sensor');
    const withBeacon = (beacon: 'off' | 'on') =>
      sensing((cockpit) => ({ ...cockpit, lighting: { ...cockpit.lighting, beacon } }));
    expect(evaluatePredicate(sensor, withBeacon('off'))).toBe(false);
    expect(evaluatePredicate(sensor, withBeacon('on'))).toBe(true);
  });

  it('senses PWS in the TAXI checklist, before T.O CONFIG', () => {
    const items = checklist('taxi').items.map((item) => item.id);
    expect(items.indexOf('pws')).toBeGreaterThanOrEqual(0);
    expect(items.indexOf('pws')).toBeLessThan(items.indexOf('to-config'));
    const sensor = checklist('taxi').items.find((item) => item.id === 'pws')?.sensor;
    if (!sensor) throw new Error('the PWS item has no sensor');
    const withPws = (pws: boolean) =>
      sensing((cockpit) => ({ ...cockpit, radar: { ...cockpit.radar, pws } }));
    expect(evaluatePredicate(sensor, withPws(false))).toBe(false);
    expect(evaluatePredicate(sensor, withPws(true))).toBe(true);
  });

  it('senses CABIN READY in the TAXI checklist, before T.O CONFIG', () => {
    const items = checklist('taxi').items.map((item) => item.id);
    expect(items.indexOf('cabin-ready')).toBeGreaterThanOrEqual(0);
    expect(items.indexOf('cabin-ready')).toBeLessThan(items.indexOf('to-config'));
    expect(checklist('before-takeoff').items.map((item) => item.id)).not.toContain('cabin');
    const sensor = checklist('taxi').items.find((item) => item.id === 'cabin-ready')?.sensor;
    if (!sensor) throw new Error('the CABIN READY item has no sensor');
    const withCabin = (cabinReady: boolean) => sensing((cockpit) => ({ ...cockpit, cabinReady }));
    expect(evaluatePredicate(sensor, withCabin(false))).toBe(false);
    expect(evaluatePredicate(sensor, withCabin(true))).toBe(true);
  });

  it('senses T.O CONFIG from the T.O CONFIG NORMAL memo, once the cabin is ready', () => {
    const sensor = checklist('taxi').items.find((item) => item.id === 'to-config')?.sensor;
    if (!sensor) throw new Error('the T.O CONFIG item has no sensor');
    const withMemo = (toConfigNormal: boolean, cabinReady = true) =>
      sensing((cockpit) => ({ ...cockpit, toConfigNormal, cabinReady }));
    expect(evaluatePredicate(sensor, withMemo(false))).toBe(false);
    expect(evaluatePredicate(sensor, withMemo(true))).toBe(true);
    expect(evaluatePredicate(sensor, withMemo(true, false))).toBe(false);
  });

  it('senses NAV & LOGO LT: ticked on either system, not off', () => {
    const sensor = checklist('cold-and-dark').items.find((item) => item.id === 'nav-logo')?.sensor;
    if (!sensor) throw new Error('the NAV & LOGO item has no sensor');
    const withNavLogo = (navLogo: 'off' | 'sys1' | 'sys2') =>
      sensing((cockpit) => ({ ...cockpit, lighting: { ...cockpit.lighting, navLogo } }));
    expect(evaluatePredicate(sensor, withNavLogo('off'))).toBe(false);
    expect(evaluatePredicate(sensor, withNavLogo('sys1'))).toBe(true);
    expect(evaluatePredicate(sensor, withNavLogo('sys2'))).toBe(true);
  });

  it('senses most items, so a pilot flying the flows has little to tap', () => {
    const items = A320.checklists.flatMap((definition) => definition.items);
    const sensed = items.filter((item) => item.sensor).length;
    expect(sensed / items.length).toBeGreaterThan(0.5);
  });
});

describe('state predicates', () => {
  const state = sensing();

  it('reads plain values at dotted paths, and nothing else', () => {
    expect(readPath(state, 'cockpit.lighting.beacon')).toBe('off');
    expect(readPath(state, 'position.onGround')).toBe(true);
    expect(readPath(state, 'cockpit.efis.capt.baro')).toBeNull();
    expect(readPath(state, 'cockpit.lighting')).toBeUndefined(); // an object, not a value
    expect(readPath(state, 'cockpit.lighting.nope')).toBeUndefined();
    expect(readPath(state, 'cockpit.lighting.beacon.length')).toBeUndefined();
    expect(readPath(state, 'cockpit.constructor')).toBeUndefined();
    expect(readPath(state, '__proto__.polluted')).toBeUndefined();
  });

  it('evaluates equals, oneOf and between', () => {
    expect(evaluatePredicate(equals('cockpit.lighting.beacon', 'off'), state)).toBe(true);
    expect(evaluatePredicate(equals('cockpit.lighting.beacon', 'on'), state)).toBe(false);
    expect(evaluatePredicate(oneOf('cockpit.flightControls.flaps', ['0', '1']), state)).toBe(true);
    expect(evaluatePredicate(oneOf('cockpit.flightControls.flaps', ['3']), state)).toBe(false);
    expect(evaluatePredicate(between('cockpit.flightControls.rudderTrim', -1, 1), state)).toBe(
      true,
    );
    expect(evaluatePredicate(between('cockpit.flightControls.rudderTrim', 1, 2), state)).toBe(
      false,
    );
    expect(
      evaluatePredicate(
        { kind: 'between', path: 'cockpit.flightControls.pitchTrim', min: 0 },
        state,
      ),
    ).toBe(true);
    expect(
      evaluatePredicate(
        { kind: 'between', path: 'cockpit.flightControls.pitchTrim', max: -1 },
        state,
      ),
    ).toBe(false);
  });

  it('cannot tell a value the aircraft does not provide', () => {
    expect(evaluatePredicate(equals('cockpit.hydraulics.green', true), state)).toBeNull();
    expect(evaluatePredicate(oneOf('cockpit.hydraulics.green', [true]), state)).toBeNull();
    expect(evaluatePredicate(between('cockpit.lighting.beacon', 0, 1), state)).toBeNull();
  });

  it('negates with not, unknown staying unknown', () => {
    const yes = equals('cockpit.lighting.beacon', 'off');
    const unknown = equals('cockpit.hydraulics.green', true);
    expect(evaluatePredicate(not(yes), state)).toBe(false);
    expect(evaluatePredicate(not(not(yes)), state)).toBe(true);
    expect(evaluatePredicate(not(unknown), state)).toBeNull();
    expect(predicatePaths(not(yes))).toEqual(['cockpit.lighting.beacon']);
  });

  it('bounds from below only with atLeast', () => {
    const above = atLeast('cockpit.autoflight.selectedAltitude', 50);
    const tooHigh = atLeast('cockpit.autoflight.selectedAltitude', 50_000);
    expect(evaluatePredicate(above, state)).toBe(true);
    expect(evaluatePredicate(tooHigh, state)).toBe(false);
  });

  it('combines with all and any, unknown parts included', () => {
    const yes = equals('cockpit.lighting.beacon', 'off');
    const no = equals('cockpit.lighting.beacon', 'on');
    const unknown = equals('cockpit.hydraulics.green', true);
    expect(evaluatePredicate(all(yes, yes), state)).toBe(true);
    expect(evaluatePredicate(all(yes, no), state)).toBe(false);
    expect(evaluatePredicate(all(unknown, no), state)).toBe(false);
    expect(evaluatePredicate(all(yes, unknown), state)).toBeNull();
    expect(evaluatePredicate(any(no, yes), state)).toBe(true);
    expect(evaluatePredicate(any(no, no), state)).toBe(false);
    expect(evaluatePredicate(any(no, unknown), state)).toBeNull();
    expect(predicatePaths(all(yes, any(no, unknown)))).toEqual([
      'cockpit.lighting.beacon',
      'cockpit.lighting.beacon',
      'cockpit.hydraulics.green',
    ]);
  });
});

describe('checklist session', () => {
  it('stores only items that are not pending', () => {
    const checked = withItemStatus(session(), 'taxi', 'brakes', 'checked');
    expect(itemStatus(checked, 'taxi', 'brakes')).toBe('checked');
    expect(itemStatus(checked, 'taxi', 'flight-controls')).toBe('pending');
    expect(withItemStatus(checked, 'taxi', 'brakes', 'checked')).toBe(checked);
    const unchecked = withItemStatus(checked, 'taxi', 'brakes', 'pending');
    expect(unchecked.progress).toEqual({});
    const two = withItemStatus(checked, 'taxi', 'to-config', 'skipped');
    expect(withItemStatus(two, 'taxi', 'brakes', 'pending').progress).toEqual({
      taxi: { 'to-config': 'skipped' },
    });
  });

  it('counts checked, sensed and skipped items as done', () => {
    let s = withItemStatus(session(), 'cruise', 'landing-lights', 'sensedComplete');
    s = withItemStatus(s, 'cruise', 'baro-std', 'checked');
    s = withItemStatus(s, 'cruise', 'ecam', 'skipped');
    expect(checklistProgress(checklist('cruise'), s)).toEqual({
      done: 3,
      total: 5,
      complete: false,
    });
    s = withItemStatus(
      withItemStatus(s, 'cruise', 'fuel', 'checked'),
      'cruise',
      'seat-belts',
      'checked',
    );
    expect(checklistProgress(checklist('cruise'), s).complete).toBe(true);
  });

  it('resets one checklist and leaves the others', () => {
    const s = completed(completed(session(), 'taxi'), 'cruise');
    const reset = withChecklistReset(s, 'taxi');
    expect(checklistProgress(checklist('taxi'), reset).done).toBe(0);
    expect(checklistProgress(checklist('cruise'), reset).complete).toBe(true);
    expect(withChecklistReset(reset, 'taxi')).toBe(reset);
  });

  it('finds the checklist due in the current phase', () => {
    expect(dueChecklist(A320, session(), null)?.id).toBe('cold-and-dark');
    expect(dueChecklist(A320, session(), 'preflight')?.id).toBe('cold-and-dark');
    expect(dueChecklist(A320, completed(session(), 'cold-and-dark'), 'preflight')?.id).toBe(
      'cockpit-preparation',
    );
    expect(dueChecklist(A320, session(), 'taxiOut')?.id).toBe('taxi');
    // No checklist is read in the take-off itself: the next one is.
    expect(dueChecklist(A320, session(), 'takeoff')?.id).toBe('after-takeoff');
    expect(dueChecklist(A320, session(), 'parked')?.id).toBe('parking');
  });

  it('has nothing due once every remaining checklist is done', () => {
    const done = completed(completed(session(), 'parking'), 'securing');
    expect(dueChecklist(A320, done, 'parked')).toBeNull();
  });

  it('has a checklist due in every phase but the take-off', () => {
    for (const phase of FLIGHT_PHASES) {
      expect(dueChecklist(A320, session(), phase), phase).not.toBeNull();
    }
  });
});

describe('auto-sensing', () => {
  it('ticks the items of the due checklist that the aircraft state satisfies', () => {
    const { session: s, changes } = applySensing(A320, session(), 'preflight', sensing(poweredUp));
    expect(itemStatus(s, 'cold-and-dark', 'batteries')).toBe('sensedComplete');
    expect(itemStatus(s, 'cold-and-dark', 'electrical-power')).toBe('sensedComplete');
    expect(itemStatus(s, 'cold-and-dark', 'adirs')).toBe('pending');
    expect(changes).toEqual([
      { checklistId: 'cold-and-dark', itemId: 'batteries', status: 'sensedComplete' },
      { checklistId: 'cold-and-dark', itemId: 'electrical-power', status: 'sensedComplete' },
    ]);
  });

  it('never senses a checklist that is not due', () => {
    // Cold & dark: APU BLEED OFF and ENG MODE NORM of AFTER START already hold.
    const { session: s } = applySensing(A320, session(), 'preflight', sensing());
    expect(itemStatus(s, 'after-start', 'apu-bleed')).toBe('pending');
    expect(itemStatus(s, 'after-start', 'eng-mode')).toBe('pending');
    expect(itemStatus(s, 'securing', 'batteries')).toBe('pending');
  });

  it('unticks a sensed item that stops holding while its checklist is not complete', () => {
    const on = applySensing(A320, session(), 'preflight', sensing(poweredUp)).session;
    const off = applySensing(A320, on, 'preflight', sensing());
    expect(itemStatus(off.session, 'cold-and-dark', 'batteries')).toBe('pending');
    expect(off.changes).toContainEqual({
      checklistId: 'cold-and-dark',
      itemId: 'batteries',
      status: 'pending',
    });
  });

  it('leaves the items the pilot checked or skipped alone', () => {
    let s = withItemStatus(session(), 'cold-and-dark', 'batteries', 'skipped');
    s = withItemStatus(s, 'cold-and-dark', 'adirs', 'checked');
    const result = applySensing(A320, s, 'preflight', sensing(poweredUp));
    expect(itemStatus(result.session, 'cold-and-dark', 'batteries')).toBe('skipped');
    expect(itemStatus(result.session, 'cold-and-dark', 'adirs')).toBe('checked'); // not NAV
  });

  it('freezes a completed checklist and moves on to the next one due', () => {
    const coldAndDark = checklist('cold-and-dark');
    const manual = coldAndDark.items
      .filter((item) => !item.sensor || item.id === 'apu' || item.id === 'adirs')
      .reduce((s, item) => withItemStatus(s, 'cold-and-dark', item.id, 'checked'), session());
    const ready = sensing((cockpit) => ({
      ...poweredUp(cockpit),
      overhead: { ...poweredUp(cockpit).overhead, crewOxygen: true },
      lighting: {
        ...cockpit.lighting,
        emerExit: 'arm',
        noSmoking: 'auto',
        seatBelts: 'on',
        navLogo: 'sys1',
      },
      ground: { ...cockpit.ground, parkingBrake: true },
    }));
    const first = applySensing(A320, manual, 'preflight', ready).session;
    expect(checklistProgress(coldAndDark, first).complete).toBe(true);
    // The next checklist due sensed in the same pass.
    expect(itemStatus(first, 'cockpit-preparation', 'parking-brake')).toBe('sensedComplete');
    expect(itemStatus(first, 'cockpit-preparation', 'seat-belts')).toBe('sensedComplete');
    // Batteries off again: the completed checklist keeps its ticks.
    const later = applySensing(A320, first, 'preflight', sensing()).session;
    expect(itemStatus(later, 'cold-and-dark', 'batteries')).toBe('sensedComplete');
    expect(itemStatus(later, 'cockpit-preparation', 'seat-belts')).toBe('pending');
  });

  it('stops when nothing is due', () => {
    const done = completed(completed(session(), 'parking'), 'securing');
    expect(applySensing(A320, done, 'parked', sensing())).toEqual({ session: done, changes: [] });
  });

  it('senses the whole remaining sequence when the aircraft already satisfies it', () => {
    // A checklist made only of sensed items that all hold completes and hands over.
    const set = {
      id: 'test',
      title: 'Test',
      checklists: [
        {
          id: 'a',
          title: 'A',
          phase: 'preflight' as const,
          items: [
            {
              id: 'x',
              challenge: 'X',
              response: 'OFF',
              sensor: equals('cockpit.lighting.beacon', 'off'),
            },
          ],
        },
        {
          id: 'b',
          title: 'B',
          phase: 'preflight' as const,
          items: [
            {
              id: 'y',
              challenge: 'Y',
              response: 'OFF',
              sensor: equals('cockpit.lighting.strobe', 'off'),
            },
          ],
        },
      ],
    };
    const result = applySensing(set, session(), 'preflight', sensing());
    expect(result.changes).toHaveLength(2);
    expect(dueChecklist(set, result.session, 'preflight')).toBeNull();
    expect(coldAndDarkCockpit().lighting.beacon).toBe('off');
  });
});
