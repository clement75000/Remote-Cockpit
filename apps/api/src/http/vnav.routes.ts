import type { FastifyPluginAsync } from 'fastify';
import type { PairingService, VnavService } from '@remote-cockpit/application';
import { requireDevice } from './auth';

export interface VnavRoutesOptions {
  readonly vnav: Pick<VnavService, 'verticalProfile'>;
  readonly pairing: PairingService;
}

/**
 * Computed vertical profile of the active plan (Phase 6, ADR-0013). `profile: null` comes with
 * the reason (`noPlan`, `noRoute`, `noCruiseAltitude`). Advisory. Requires pairing.
 */
export const vnavRoutes: FastifyPluginAsync<VnavRoutesOptions> = (server, options) => {
  server.addHook('onRequest', requireDevice(options.pairing));
  // The domain profile is the wire format (contract-tested against verticalProfileDtoSchema).
  server.get('/flight-plan/vertical-profile', () => {
    const { profile, unavailable } = options.vnav.verticalProfile();
    return { profile, unavailable };
  });
  return Promise.resolve();
};
