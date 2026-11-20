import { useMutation } from '@tanstack/react-query';
import { pairingResponseSchema, type PairingRequest } from '@remote-cockpit/shared';
import { postJson } from '../../shared/api/http-client';
import { usePairingStore } from '../../shared/state/pairing-store';

/** Exchanges the pairing code for a device token and stores it. */
export function usePairDevice() {
  const setPairing = usePairingStore((state) => state.setPairing);
  return useMutation({
    mutationFn: (request: PairingRequest) =>
      postJson('/api/v1/pairing', request, pairingResponseSchema),
    onSuccess: (response) => {
      setPairing({ token: response.token, deviceId: response.deviceId });
    },
  });
}
