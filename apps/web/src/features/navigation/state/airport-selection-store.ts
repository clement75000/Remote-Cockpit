import { create } from 'zustand';

/**
 * Which airport the diagram shows. `auto` follows the nearest airport while on the ground and
 * keeps it after take-off; `manual` pins an ICAO (e.g. the destination). Not persisted: it
 * belongs to the current flight, and a fresh session should start from the aircraft's position.
 */
export type AirportSelection =
  { readonly mode: 'auto' } | { readonly mode: 'manual'; readonly icao: string };

interface AirportSelectionState {
  readonly selection: AirportSelection;
  selectAirport: (icao: string) => void;
  selectNearest: () => void;
}

export const useAirportSelectionStore = create<AirportSelectionState>()((set) => ({
  selection: { mode: 'auto' },
  selectAirport: (icao) => {
    set({ selection: { mode: 'manual', icao } });
  },
  selectNearest: () => {
    set({ selection: { mode: 'auto' } });
  },
}));
