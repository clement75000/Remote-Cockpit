import type { FastifyReply, FastifyRequest } from 'fastify';
import type { PairedDevice, PairingService } from '@remote-cockpit/application';
import { sendProblem } from './problem';

declare module 'fastify' {
  interface FastifyRequest {
    /** Set by `requireDevice` on authenticated routes. */
    device?: PairedDevice;
  }
}

const BEARER = /^Bearer\s+(\S+)$/i;

export function bearerToken(header: string | undefined): string | null {
  const match = header === undefined ? null : BEARER.exec(header);
  return match?.[1] ?? null;
}

/** `onRequest` hook: every route it guards requires a paired device's bearer token. */
export function requireDevice(pairing: PairingService) {
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const token = bearerToken(request.headers.authorization);
    const device = token === null ? null : await pairing.authenticate(token);
    if (!device) {
      await sendProblem(
        reply,
        401,
        'UNPAIRED_DEVICE',
        'Device not paired',
        'Pair this device first.',
      );
      return;
    }
    request.device = device;
  };
}
