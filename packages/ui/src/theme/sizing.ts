/**
 * Touch target minimums (NFR-05, docs/architecture/09-design-system.md §12.3).
 * Flight controls are larger to tolerate turbulence-like hand movement and gloved use in home cockpits.
 */
export const touchTarget = {
  standard: '48px',
  flightControl: '64px',
  gap: '8px',
} as const;
