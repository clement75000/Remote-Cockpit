import type { ChecklistDefinition, ChecklistSet } from '../definition';
import { all, any, atLeast, between, equals, not, oneOf, type StatePredicate } from '../predicate';

/**
 * A320 family normal checklists, cold & dark to securing (FR-OPS-07). Written for simulator use
 * from the usual A320 flows; not an airline or manufacturer document. Items with a sensor tick
 * themselves from the A32NX read-back (FR-OPS-08); the others are checked by the pilot.
 */

const c = (path: string) => `cockpit.${path}`;
const light = (id: string, position: string): StatePredicate =>
  equals(c(`lighting.${id}`), position);
const bothEfis = (mode: string): StatePredicate =>
  all(equals(c('efis.capt.baroMode'), mode), equals(c('efis.fo.baroMode'), mode));
const fuelPumps = (on: boolean): StatePredicate =>
  all(
    ...['l1', 'l2', 'c1', 'c2', 'r1', 'r2'].map((pump) =>
      equals(c(`overhead.fuelPumps.${pump}`), on),
    ),
  );
const adirs = (mode: string): StatePredicate =>
  all(...['ir1', 'ir2', 'ir3'].map((ir) => equals(c(`overhead.adirs.${ir}`), mode)));
const enginesRunning = all(
  equals(c('engines.engine1.state'), 'running'),
  equals(c('engines.engine2.state'), 'running'),
);
/** Transponder codes that mean "not set yet": power-up 2000, VFR conspicuity 1200 and 7000. */
const DEFAULT_SQUAWKS = ['2000', '1200', '7000'];
const flapsUp = equals(c('flightControls.flaps'), '0');
/** Lever and every leg in the position: up and locked, or down and locked (3 green). */
const gear = (down: boolean): StatePredicate =>
  all(
    equals(c('flightControls.landingGear.leverDown'), down),
    ...['nose', 'left', 'right'].map((leg) =>
      equals(c(`flightControls.landingGear.legs.${leg}`), down ? 'down' : 'up'),
    ),
  );
const cabinReady = equals(c('cabinReady'), true);
const spoilersArmed = (armed: boolean) =>
  equals(c('flightControls.speedbrake.groundSpoilersArmed'), armed);

const COLD_AND_DARK: ChecklistDefinition = {
  id: 'cold-and-dark',
  title: 'COLD & DARK',
  phase: 'preflight',
  items: [
    {
      id: 'batteries',
      challenge: 'BAT 1 + 2',
      response: 'AUTO',
      sensor: all(
        equals(c('overhead.batteries.bat1'), true),
        equals(c('overhead.batteries.bat2'), true),
      ),
    },
    {
      id: 'electrical-power',
      challenge: 'EXT PWR or APU',
      response: 'ON',
      sensor: any(equals(c('overhead.externalPower.on'), true), equals(c('apu.available'), true)),
    },
    {
      id: 'apu',
      challenge: 'APU',
      response: 'START (AS RQRD)',
      sensor: equals(c('apu.available'), true),
    },
    {
      id: 'crew-oxygen',
      challenge: 'CREW OXY SUPPLY',
      response: 'ON',
      sensor: equals(c('overhead.crewOxygen'), true),
    },
    { id: 'adirs', challenge: 'ADIRS 1, 2, 3', response: 'NAV', sensor: adirs('nav') },
    {
      id: 'emer-exit',
      challenge: 'EMER EXIT LT',
      response: 'ARM',
      sensor: light('emerExit', 'arm'),
    },
    {
      id: 'no-smoking',
      challenge: 'NO SMOKING',
      response: 'AUTO',
      sensor: light('noSmoking', 'auto'),
    },
    {
      id: 'nav-logo',
      challenge: 'NAV & LOGO LT',
      response: 'ON',
      // Either system: SYS 1 or SYS 2.
      sensor: oneOf(c('lighting.navLogo'), ['sys1', 'sys2']),
    },
  ],
};

const COCKPIT_PREPARATION: ChecklistDefinition = {
  id: 'cockpit-preparation',
  title: 'COCKPIT PREPARATION',
  phase: 'preflight',
  items: [
    { id: 'fuel-pumps', challenge: 'FUEL PUMPS', response: 'ON', sensor: fuelPumps(true) },
    {
      id: 'parking-brake',
      challenge: 'PARKING BRAKE',
      response: 'ON',
      sensor: equals(c('ground.parkingBrake'), true),
    },
    { id: 'fmgs', challenge: 'FMGS (INIT, F-PLN, PERF)', response: 'SET UP' },
    { id: 'baro-ref', challenge: 'BARO REF', response: 'QNH SET', sensor: bothEfis('qnh') },
    {
      id: 'flight-directors',
      challenge: 'FLIGHT DIRECTORS',
      response: 'ON',
      sensor: equals(c('autoflight.flightDirector'), true),
    },
    {
      id: 'fcu-altitude',
      challenge: 'FCU ALTITUDE',
      response: 'INITIAL CLB SET',
      // Cold & dark leaves 100 ft in the window: anything from 1000 ft up has been set.
      sensor: atLeast(c('autoflight.selectedAltitude'), 1000),
    },
    { id: 'seat-belts', challenge: 'SEAT BELTS', response: 'ON', sensor: light('seatBelts', 'on') },
  ],
};

const BEFORE_START: ChecklistDefinition = {
  id: 'before-start',
  title: 'BEFORE START',
  phase: 'preflight',
  items: [
    { id: 'takeoff-data', challenge: 'TAKEOFF DATA (MCDU PERF)', response: 'SET' },
    {
      id: 'transponder',
      challenge: 'TRANSPONDER CODE',
      response: 'SET',
      // Set = no longer a default code (2000 at power-up, 1200 / 7000 VFR conspicuity).
      sensor: not(oneOf(c('radios.transponderCode'), DEFAULT_SQUAWKS)),
    },
    {
      id: 'doors',
      challenge: 'CABIN & CARGO DOORS',
      response: 'CLOSED',
      sensor: all(
        equals(c('ground.doors.main'), 'closed'),
        equals(c('ground.doors.catering'), 'closed'),
        equals(c('ground.doors.cargo'), 'closed'),
      ),
    },
    {
      id: 'ext-power',
      challenge: 'EXT PWR',
      response: 'OFF',
      sensor: equals(c('overhead.externalPower.on'), false),
    },
    {
      id: 'apu-bleed',
      challenge: 'APU BLEED',
      response: 'ON',
      sensor: equals(c('apu.bleed'), true),
    },
    {
      id: 'thrust-levers',
      challenge: 'THRUST LEVERS',
      response: 'IDLE',
      sensor: all(
        between(c('flightControls.thrustLevers.lever1'), -1, 1),
        between(c('flightControls.thrustLevers.lever2'), -1, 1),
      ),
    },
    { id: 'beacon', challenge: 'BEACON', response: 'ON', sensor: light('beacon', 'on') },
    {
      id: 'gear-pins',
      challenge: 'GEAR PINS & COVERS',
      response: 'REMOVED',
      // The A32NX takes its gear pins, covers and chocks away when the beacon comes on.
      sensor: light('beacon', 'on'),
    },
  ],
};

const ENGINE_START: ChecklistDefinition = {
  id: 'engine-start',
  title: 'ENGINE START',
  phase: 'preflight',
  items: [
    { id: 'clearance', challenge: 'PUSHBACK / START CLEARANCE', response: 'OBTAINED' },
    {
      id: 'eng-mode',
      challenge: 'ENG MODE SEL',
      response: 'IGN / START',
      // Back to NORM once both engines run: the item stays done.
      sensor: any(equals(c('engines.mode'), 'ignStart'), enginesRunning),
    },
    {
      id: 'eng2-master',
      challenge: 'ENG 2 MASTER',
      response: 'ON',
      sensor: equals(c('engines.engine2.master'), true),
    },
    {
      id: 'eng2-running',
      challenge: 'ENG 2',
      response: 'STABILISED',
      sensor: equals(c('engines.engine2.state'), 'running'),
    },
    {
      id: 'eng1-master',
      challenge: 'ENG 1 MASTER',
      response: 'ON',
      sensor: equals(c('engines.engine1.master'), true),
    },
    {
      id: 'eng1-running',
      challenge: 'ENG 1',
      response: 'STABILISED',
      sensor: equals(c('engines.engine1.state'), 'running'),
    },
  ],
};

const AFTER_START: ChecklistDefinition = {
  id: 'after-start',
  title: 'AFTER START',
  phase: 'preflight', // read at the gate, before the aircraft moves
  items: [
    {
      id: 'eng-mode',
      challenge: 'ENG MODE SEL',
      response: 'NORM',
      sensor: equals(c('engines.mode'), 'norm'),
    },
    {
      id: 'apu-bleed',
      challenge: 'APU BLEED',
      response: 'OFF',
      sensor: equals(c('apu.bleed'), false),
    },
    {
      id: 'apu-master',
      challenge: 'APU MASTER',
      response: 'OFF',
      sensor: equals(c('apu.master'), false),
    },
    { id: 'anti-ice', challenge: 'ANTI ICE', response: 'AS RQRD' },
    {
      id: 'ground-spoilers',
      challenge: 'GROUND SPOILERS',
      response: 'ARMED',
      sensor: spoilersArmed(true),
    },
    {
      id: 'rudder-trim',
      challenge: 'RUDDER TRIM',
      response: 'ZERO',
      sensor: between(c('flightControls.rudderTrim'), -0.5, 0.5),
    },
    {
      id: 'flaps',
      challenge: 'FLAPS',
      response: 'SET FOR TAKEOFF',
      sensor: oneOf(c('flightControls.flaps'), ['1', '2', '3']),
    },
    { id: 'pitch-trim', challenge: 'PITCH TRIM', response: 'SET FOR TAKEOFF' },
  ],
};

const TAXI: ChecklistDefinition = {
  id: 'taxi',
  title: 'TAXI',
  phase: 'taxiOut',
  items: [
    { id: 'nose-light', challenge: 'NOSE LIGHT', response: 'TAXI', sensor: light('nose', 'taxi') },
    {
      id: 'runway-turnoff',
      challenge: 'RWY TURN OFF LT',
      response: 'ON',
      sensor: light('runwayTurnoff', 'on'),
    },
    {
      id: 'parking-brake',
      challenge: 'PARKING BRAKE',
      response: 'OFF',
      sensor: equals(c('ground.parkingBrake'), false),
    },
    { id: 'brakes', challenge: 'BRAKES', response: 'CHECKED' },
    { id: 'flight-controls', challenge: 'FLIGHT CONTROLS', response: 'CHECKED' },
    {
      id: 'autobrake',
      challenge: 'AUTO BRK',
      response: 'MAX',
      sensor: equals(c('ground.autobrake'), 'max'),
    },
    // PWS on AUTO before the test, so T.O CONFIG checks the configuration the takeoff uses.
    { id: 'pws', challenge: 'PWS', response: 'AUTO', sensor: equals(c('radar.pws'), true) },
    {
      id: 'cabin-ready',
      challenge: 'CABIN',
      response: 'READY',
      // The cabin crew call (overhead CALLS FWD, AFT or ALL) latches CABIN READY in the T.O memo.
      sensor: cabinReady,
    },
    {
      id: 'to-config',
      challenge: 'T.O CONFIG',
      response: 'TEST',
      // T.O CONFIG NORMAL memo: the test passed and the configuration still holds. The cabin must
      // be ready first, so a test run before the cabin call does not count.
      sensor: all(cabinReady, equals(c('toConfigNormal'), true)),
    },
    { id: 'atc-clearance', challenge: 'ATC CLEARANCE', response: 'CONFIRMED' },
  ],
};

const BEFORE_TAKEOFF: ChecklistDefinition = {
  id: 'before-takeoff',
  title: 'BEFORE TAKEOFF',
  phase: 'taxiOut',
  items: [
    { id: 'takeoff-briefing', challenge: 'TAKEOFF BRIEFING', response: 'CONFIRMED' },
    {
      id: 'tcas',
      challenge: 'TCAS',
      response: 'TA / RA',
      sensor: equals(c('radios.tcas.mode'), 'taRa'),
    },
    { id: 'packs', challenge: 'PACKS', response: 'AS RQRD' },
    { id: 'strobe', challenge: 'STROBE LT', response: 'ON', sensor: light('strobe', 'on') },
    {
      id: 'landing-lights',
      challenge: 'LANDING LT',
      response: 'ON',
      sensor: light('landing', 'on'),
    },
    {
      id: 'nose-light',
      challenge: 'NOSE LIGHT',
      response: 'T.O',
      sensor: light('nose', 'takeoff'),
    },
  ],
};

const AFTER_TAKEOFF: ChecklistDefinition = {
  id: 'after-takeoff',
  title: 'AFTER TAKEOFF / CLIMB',
  phase: 'climb',
  items: [
    { id: 'gear', challenge: 'LANDING GEAR', response: 'UP', sensor: gear(false) },
    { id: 'flaps', challenge: 'FLAPS', response: 'RETRACTED', sensor: flapsUp },
    {
      id: 'ground-spoilers',
      challenge: 'GROUND SPOILERS',
      response: 'DISARMED',
      sensor: spoilersArmed(false),
    },
    {
      id: 'packs',
      challenge: 'PACKS 1 + 2',
      response: 'ON',
      sensor: all(equals(c('overhead.packs.pack1'), true), equals(c('overhead.packs.pack2'), true)),
    },
    { id: 'nose-light', challenge: 'NOSE LIGHT', response: 'OFF', sensor: light('nose', 'off') },
    {
      id: 'runway-turnoff',
      challenge: 'RWY TURN OFF LT',
      response: 'OFF',
      sensor: light('runwayTurnoff', 'off'),
    },
    {
      id: 'autopilot',
      challenge: 'AUTOPILOT',
      response: 'ENGAGED',
      sensor: any(equals(c('autoflight.ap1'), true), equals(c('autoflight.ap2'), true)),
    },
    {
      id: 'baro-std',
      challenge: 'BARO REF (TRANSITION)',
      response: 'STD',
      sensor: bothEfis('std'),
    },
  ],
};

const CRUISE: ChecklistDefinition = {
  id: 'cruise',
  title: 'CRUISE',
  phase: 'cruise',
  items: [
    {
      id: 'landing-lights',
      challenge: 'LANDING LT',
      response: 'RETRACTED',
      sensor: light('landing', 'retract'),
    },
    { id: 'baro-std', challenge: 'BARO REF', response: 'STD', sensor: bothEfis('std') },
    { id: 'ecam', challenge: 'ECAM MEMO & SD', response: 'CHECKED' },
    { id: 'fuel', challenge: 'FUEL', response: 'CHECKED' },
    { id: 'seat-belts', challenge: 'SEAT BELTS', response: 'AS RQRD' },
  ],
};

const DESCENT: ChecklistDefinition = {
  id: 'descent',
  title: 'DESCENT',
  phase: 'descent',
  items: [
    { id: 'briefing', challenge: 'APPROACH BRIEFING', response: 'COMPLETED' },
    { id: 'fmgs', challenge: 'ARRIVAL & APPROACH (MCDU)', response: 'PROGRAMMED' },
    { id: 'minimums', challenge: 'MINIMUMS', response: 'SET' },
    {
      id: 'landing-elevation',
      challenge: 'LDG ELEVATION',
      response: 'CHECKED',
      // Normally AUTO (the FMS landing elevation): a knob left out of AUTO is for the pilot.
      sensor: equals(c('overhead.cabinPressure.landingElevation'), null),
    },
    {
      id: 'autobrake',
      challenge: 'AUTO BRK',
      response: 'LO / MED',
      sensor: oneOf(c('ground.autobrake'), ['lo', 'med']),
    },
    { id: 'seat-belts', challenge: 'SEAT BELTS', response: 'ON', sensor: light('seatBelts', 'on') },
  ],
};

const APPROACH: ChecklistDefinition = {
  id: 'approach',
  title: 'APPROACH',
  phase: 'approach',
  items: [
    { id: 'baro-ref', challenge: 'BARO REF', response: 'QNH SET', sensor: bothEfis('qnh') },
    {
      id: 'landing-lights',
      challenge: 'LANDING LT',
      response: 'ON',
      sensor: light('landing', 'on'),
    },
    { id: 'ls', challenge: 'LS', response: 'AS RQRD' },
    { id: 'eng-mode', challenge: 'ENG MODE SEL', response: 'AS RQRD' },
    { id: 'ecam-status', challenge: 'ECAM STATUS', response: 'CHECKED' },
  ],
};

const LANDING: ChecklistDefinition = {
  id: 'landing',
  title: 'LANDING',
  phase: 'landing',
  items: [
    { id: 'gear', challenge: 'LANDING GEAR', response: 'DOWN (3 GREEN)', sensor: gear(true) },
    {
      id: 'flaps',
      challenge: 'FLAPS',
      response: '3 / FULL',
      sensor: oneOf(c('flightControls.flaps'), ['3', 'full']),
    },
    {
      id: 'ground-spoilers',
      challenge: 'GROUND SPOILERS',
      response: 'ARMED',
      sensor: spoilersArmed(true),
    },
    { id: 'cabin', challenge: 'CABIN', response: 'SECURED' },
    { id: 'ecam-memo', challenge: 'ECAM MEMO', response: 'LDG NO BLUE' },
  ],
};

const AFTER_LANDING: ChecklistDefinition = {
  id: 'after-landing',
  title: 'AFTER LANDING',
  phase: 'taxiIn',
  items: [
    {
      id: 'ground-spoilers',
      challenge: 'GROUND SPOILERS',
      response: 'DISARMED',
      sensor: spoilersArmed(false),
    },
    { id: 'flaps', challenge: 'FLAPS', response: 'RETRACTED', sensor: flapsUp },
    {
      id: 'landing-lights',
      challenge: 'LANDING LT',
      response: 'RETRACTED',
      sensor: oneOf(c('lighting.landing'), ['retract', 'off']),
    },
    {
      id: 'strobe',
      challenge: 'STROBE LT',
      response: 'AUTO',
      sensor: oneOf(c('lighting.strobe'), ['auto', 'off']),
    },
    { id: 'nose-light', challenge: 'NOSE LIGHT', response: 'TAXI', sensor: light('nose', 'taxi') },
    { id: 'apu', challenge: 'APU', response: 'START (AS RQRD)' },
    {
      id: 'radar',
      challenge: 'WEATHER RADAR & PWS',
      response: 'OFF',
      sensor: all(equals(c('radar.sys'), 'off'), equals(c('radar.pws'), false)),
    },
  ],
};

const PARKING: ChecklistDefinition = {
  id: 'parking',
  title: 'PARKING',
  phase: 'parked',
  items: [
    {
      id: 'parking-brake',
      challenge: 'PARKING BRAKE',
      response: 'ON',
      sensor: equals(c('ground.parkingBrake'), true),
    },
    {
      id: 'engines',
      challenge: 'ENG 1 + 2 MASTER',
      response: 'OFF',
      sensor: all(
        equals(c('engines.engine1.master'), false),
        equals(c('engines.engine2.master'), false),
      ),
    },
    { id: 'beacon', challenge: 'BEACON', response: 'OFF', sensor: light('beacon', 'off') },
    {
      id: 'seat-belts',
      challenge: 'SEAT BELTS',
      response: 'OFF',
      sensor: light('seatBelts', 'off'),
    },
    { id: 'nose-light', challenge: 'NOSE LIGHT', response: 'OFF', sensor: light('nose', 'off') },
    { id: 'fuel-pumps', challenge: 'FUEL PUMPS', response: 'OFF', sensor: fuelPumps(false) },
    { id: 'apu-bleed', challenge: 'APU BLEED', response: 'AS RQRD' },
  ],
};

const SECURING: ChecklistDefinition = {
  id: 'securing',
  title: 'SECURING THE AIRCRAFT',
  phase: 'parked',
  items: [
    { id: 'adirs', challenge: 'ADIRS 1, 2, 3', response: 'OFF', sensor: adirs('off') },
    {
      id: 'crew-oxygen',
      challenge: 'CREW OXY SUPPLY',
      response: 'OFF',
      sensor: equals(c('overhead.crewOxygen'), false),
    },
    {
      id: 'apu-bleed',
      challenge: 'APU BLEED',
      response: 'OFF',
      sensor: equals(c('apu.bleed'), false),
    },
    {
      id: 'emer-exit',
      challenge: 'EMER EXIT LT',
      response: 'OFF',
      sensor: light('emerExit', 'off'),
    },
    {
      id: 'no-smoking',
      challenge: 'NO SMOKING',
      response: 'OFF',
      sensor: light('noSmoking', 'off'),
    },
    {
      id: 'apu-master',
      challenge: 'APU MASTER',
      response: 'OFF',
      sensor: equals(c('apu.master'), false),
    },
    {
      id: 'batteries',
      challenge: 'BAT 1 + 2',
      response: 'OFF',
      sensor: all(
        equals(c('overhead.batteries.bat1'), false),
        equals(c('overhead.batteries.bat2'), false),
      ),
    },
  ],
};

export const A320_NORMAL_CHECKLISTS: ChecklistSet = {
  id: 'a320-normal',
  title: 'A320 normal checklists',
  checklists: [
    COLD_AND_DARK,
    COCKPIT_PREPARATION,
    BEFORE_START,
    ENGINE_START,
    AFTER_START,
    TAXI,
    BEFORE_TAKEOFF,
    AFTER_TAKEOFF,
    CRUISE,
    DESCENT,
    APPROACH,
    LANDING,
    AFTER_LANDING,
    PARKING,
    SECURING,
  ],
};
