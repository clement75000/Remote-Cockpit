import { create } from 'zustand';
import type { TaxiRoute } from '@remote-cockpit/maps';

/**
 * The active taxi clearance. Not persisted: a clearance belongs to one taxi, and a stale route
 * reloaded later would be misleading. Cleared explicitly, or replaced by the next clearance.
 */
export interface ActiveTaxiRoute {
  readonly icao: string;
  readonly clearance: string;
  readonly route: TaxiRoute;
}

interface TaxiRouteState {
  readonly active: ActiveTaxiRoute | null;
  setRoute: (active: ActiveTaxiRoute) => void;
  clearRoute: () => void;
}

export const useTaxiRouteStore = create<TaxiRouteState>()((set) => ({
  active: null,
  setRoute: (active) => {
    set({ active });
  },
  clearRoute: () => {
    set({ active: null });
  },
}));
