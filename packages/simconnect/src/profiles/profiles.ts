import type { AircraftProfile } from './aircraft-profile';

/** FlyByWire A32NX. Titles seen in the wild: "FlyByWire A320neo (LEAP)", "Airbus A320 Neo FlyByWire". */
export const a32nxProfile: AircraftProfile = {
  typeId: 'FBW_A32NX',
  version: 1,
  verifiedWith: 'FlyByWire A32NX stable 0.12 / development 2026-11',
  matches: (title) =>
    /a32nx/i.test(title) || (/flybywire|\bfbw\b/i.test(title) && /a320/i.test(title)),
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
      'mcdu',
    ]),
  },
};

/** Any aircraft without a dedicated profile: position only, no aircraft-specific modules. */
export const genericProfile: AircraftProfile = {
  typeId: 'GENERIC',
  version: 1,
  verifiedWith: 'MSFS default aircraft',
  matches: () => true,
  capabilities: { aircraftType: 'GENERIC', capabilities: new Set() },
};

/** Ordered most specific first; the generic profile always matches last. */
const PROFILES: readonly AircraftProfile[] = [a32nxProfile];

export function resolveProfile(
  title: string,
  profiles: readonly AircraftProfile[] = PROFILES,
): AircraftProfile {
  return profiles.find((profile) => profile.matches(title)) ?? genericProfile;
}
