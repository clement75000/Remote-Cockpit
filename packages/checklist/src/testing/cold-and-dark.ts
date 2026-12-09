import {
  degreesTrue,
  feet,
  feetPerMinute,
  knots,
  type CockpitState,
  type PositionState,
} from '@remote-cockpit/domain';
import { coldAndDarkCockpit } from '@remote-cockpit/domain/testing';
import type { SensingState } from '../predicate';

export { coldAndDarkCockpit };

export const parkedPosition = (): PositionState => ({
  position: { lat: 49.0097, lon: 2.5479 },
  altitudeMsl: feet(392),
  indicatedAltitude: feet(392),
  heading: degreesTrue(270),
  track: degreesTrue(270),
  groundSpeed: knots(0),
  indicatedAirspeed: knots(0),
  verticalSpeed: feetPerMinute(0),
  onGround: true,
});

/** Cold & dark, with `change` applied to the cockpit. */
export const sensing = (
  change: (cockpit: CockpitState) => CockpitState = (c) => c,
): SensingState => ({
  cockpit: change(coldAndDarkCockpit()),
  position: parkedPosition(),
});
