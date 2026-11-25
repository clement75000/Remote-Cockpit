import type { Capability } from '@remote-cockpit/domain';

/**
 * The OVHD section's pages: the A320 overhead in as few groups as fill one tablet screen each
 * without scrolling. Panels keep overhead order inside a group.
 */
export const OVERHEAD_PAGES = [
  {
    id: 'adirs',
    path: 'adirs',
    label: 'FIRE/FUEL',
    title: 'ADIRS, fire, hydraulics and fuel, placed as on the overhead',
    needs: ['overhead', 'engines', 'apu', 'fuelSystem'],
  },
  {
    id: 'elecAir',
    path: 'elec-air',
    label: 'ELEC/AIR',
    title: 'Electrical and air conditioning',
    needs: ['elecSystem', 'bleedSystem'],
  },
  {
    id: 'pressLt',
    path: 'press-lt',
    label: 'PRESS/LT',
    title: 'Oxygen, calls, wipers, anti ice, cabin pressure, lights and APU',
    needs: ['overhead', 'lighting', 'apu'],
  },
] as const satisfies readonly {
  id: string;
  path: string;
  label: string;
  title: string;
  needs: readonly Capability[];
}[];

export type OverheadTab = (typeof OVERHEAD_PAGES)[number]['id'];
