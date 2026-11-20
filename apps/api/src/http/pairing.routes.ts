import type { FastifyPluginAsync } from 'fastify';
import type { PairingService } from '@remote-cockpit/application';
import { assertNever, pairingRequestSchema, type PairingResponse } from '@remote-cockpit/shared';
import { sendProblem } from './problem';

export interface PairingRoutesOptions {
  readonly pairing: PairingService;
}

/** `POST /api/v1/pairing`: exchange the code shown on the sim PC for a device token. */
export const pairingRoutes: FastifyPluginAsync<PairingRoutesOptions> = (server, { pairing }) => {
  server.post('/pairing', async (request, reply) => {
    const body = pairingRequestSchema.safeParse(request.body);
    if (!body.success) {
      return sendProblem(
        reply,
        400,
        'INVALID_REQUEST',
        'Invalid pairing request',
        body.error.issues[0]?.message,
      );
    }
    const result = await pairing.pair(body.data.code, body.data.deviceName);
    if (result.ok) {
      request.log.info(
        { deviceId: result.value.device.id, name: result.value.device.name },
        'device paired',
      );
      const response: PairingResponse = {
        deviceId: result.value.device.id,
        token: result.value.token,
      };
      return reply.send(response);
    }
    switch (result.error.kind) {
      case 'invalidCode':
        return sendProblem(
          reply,
          401,
          'INVALID_PAIRING_CODE',
          'Wrong pairing code',
          'Check the code shown on the simulator PC.',
        );
      case 'expiredCode':
        return sendProblem(
          reply,
          401,
          'EXPIRED_PAIRING_CODE',
          'Pairing code expired',
          'A new code is shown on the simulator PC.',
        );
      default:
        return assertNever(result.error);
    }
  });
  return Promise.resolve();
};
