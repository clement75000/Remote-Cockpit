import type { ReactNode } from 'react';
import { usePairingStore } from '../../shared/state/pairing-store';
import { PairingScreen } from './PairingScreen';

/** Shows the pairing screen until this device holds a token. */
export function PairingGate({ children }: { readonly children: ReactNode }) {
  const paired = usePairingStore((state) => state.token !== null);
  return paired ? <>{children}</> : <PairingScreen />;
}
