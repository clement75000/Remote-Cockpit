import type { AircraftProfile } from './aircraft-profile';
import { translateA32nxCommand } from './a32nx/a32nx-commands';
import { A32NX_COCKPIT_SIMVARS, toA32nxCockpitState } from './a32nx/a32nx-cockpit-state';
import { withCamera } from './camera';
import { A32NX_LOAD_VARIABLES, toA32nxLoad } from './a32nx/a32nx-loading';

/**
 * FlyByWire A32NX. Titles seen in the wild: "FlyByWire A320neo (LEAP)", "Airbus A320 Neo FlyByWire";
 * third-party liveries use any title, so the package folder (`FlyByWire_A320_NEO`) also matches.
 */
export const a32nxProfile: AircraftProfile = {
  typeId: 'FBW_A32NX',
  // v2 (Phase 7): flight deck read-back and commands. v3: overhead, EFIS, brakes, displays.
  // v4: NAV & LOGO system 1/2, thrust levers, speed brake, flaps, trims.
  // v5 (Phase 10): boarding and refuelling targets, what is on board, the aircraft's CG.
  // v7: pushback tug (FBW pushback system L-vars, PUSHBACK ATTACHED).
  version: 7,
  verifiedWith: 'FlyByWire A32NX stable 0.12 / development 2026-11',
  matches: ({ title, path }) =>
    /a32nx/i.test(title) ||
    (/flybywire|\bfbw\b/i.test(title) && /a320/i.test(title)) ||
    /flybywire[_ -]?a32(0|nx)/i.test(path),
  capabilities: {
    aircraftType: 'FBW_A32NX',
    capabilities: new Set([
      'fcu',
      'autopilot',
      'lighting',
      'engines',
      'apu',
      'radios',
      'doors',
      'groundServices',
      'pushback',
      'brakes',
      'mcdu',
      'fuelSystem',
      'elecSystem',
      'bleedSystem',
      'overhead',
      'efis',
      'flightControls',
      'boarding',
      'camera',
    ]),
  },
  // v6: simulator cameras.
  cockpit: withCamera({
    variables: A32NX_COCKPIT_SIMVARS,
    toCockpitState: toA32nxCockpitState,
    translate: translateA32nxCommand,
  }),
  load: { variables: A32NX_LOAD_VARIABLES, toAircraftLoad: toA32nxLoad },
};

/** Any aircraft without a dedicated profile: position only, no aircraft-specific modules. */
export const genericProfile: AircraftProfile = {
  typeId: 'GENERIC',
  version: 1,
  verifiedWith: 'MSFS default aircraft',
  matches: () => true,
  capabilities: { aircraftType: 'GENERIC', capabilities: new Set() },
  cockpit: null,
  load: null,
};

/** Ordered most specific first; the generic profile always matches last. */
const PROFILES: readonly AircraftProfile[] = [a32nxProfile];

export function resolveProfile(
  title: string,
  path = '',
  profiles: readonly AircraftProfile[] = PROFILES,
): AircraftProfile {
  return profiles.find((profile) => profile.matches({ title, path })) ?? genericProfile;
}
