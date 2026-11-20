import type { FastifyPluginAsync } from 'fastify';
import type { IAircraftStateService, PairingService } from '@remote-cockpit/application';
import type { AircraftIdentityDto, AircraftStateDto } from '@remote-cockpit/shared';
import { requireDevice } from './auth';
import { toAircraftIdentityDto, toAircraftStateDto } from './dto';

export interface AircraftRoutesOptions {
  readonly aircraftState: IAircraftStateService;
  readonly pairing: PairingService;
}

/** Bootstrap snapshots for clients; live updates then arrive over `/ws`. Requires pairing. */
export const aircraftRoutes: FastifyPluginAsync<AircraftRoutesOptions> = (server, options) => {
  server.addHook('onRequest', requireDevice(options.pairing));
  server.get('/aircraft', (): AircraftIdentityDto =>
    toAircraftIdentityDto(options.aircraftState.detectedAircraft()),
  );
  server.get('/aircraft/state', (): AircraftStateDto =>
    toAircraftStateDto(options.aircraftState.current()),
  );
  return Promise.resolve();
};
