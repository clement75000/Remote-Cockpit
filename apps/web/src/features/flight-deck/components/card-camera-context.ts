import { createContext, useContext } from 'react';

/**
 * Whether cards show their own camera views. A page that holds one camera shortcut for all its
 * cards (the OVHD section) turns it off, so cards fall back to the page's.
 */
export const CardCameraContext = createContext(true);

export function useCardCameraDefault(): boolean {
  return useContext(CardCameraContext);
}
