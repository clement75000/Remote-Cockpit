import type { FastifyReply } from 'fastify';
import type { z } from 'zod';
import type { IAircraftStateService } from '@remote-cockpit/application';
import type { AircraftTypeId } from '@remote-cockpit/domain';
import type { Problem } from '@remote-cockpit/shared';

/** Sends an RFC 9457 Problem Details response (docs/architecture/11-api-design.md §15.1). */
export function sendProblem(
  reply: FastifyReply,
  status: number,
  code: string,
  title: string,
  detail?: string,
): FastifyReply {
  const problem: Problem = {
    type: `https://remote-cockpit.dev/problems/${code.toLowerCase().replaceAll('_', '-')}`,
    title,
    status,
    code,
    ...(detail === undefined ? {} : { detail }),
  };
  return reply.code(status).type('application/problem+json').send(problem);
}

interface InvalidInput {
  readonly title: string;
  /** Defaults to the first validation message. */
  readonly detail?: string;
  readonly code?: string;
}

/**
 * Parses a request part with its schema; on failure answers `400` and returns `null` (the handler
 * then returns `reply`).
 */
export function parseOr400<S extends z.ZodType>(
  reply: FastifyReply,
  schema: S,
  value: unknown,
  { title, detail, code = 'INVALID_REQUEST' }: InvalidInput,
): z.infer<S> | null {
  const parsed = schema.safeParse(value);
  if (parsed.success) return parsed.data;
  void sendProblem(reply, 400, code, title, detail ?? parsed.error.issues[0]?.message);
  return null;
}

export const sendInvalidIcao = (reply: FastifyReply): FastifyReply =>
  sendProblem(
    reply,
    400,
    'INVALID_ICAO',
    'Invalid ICAO code',
    'Use a four-character ICAO code, e.g. LFPG.',
  );

export const sendNoAircraft = (reply: FastifyReply, detail: string): FastifyReply =>
  sendProblem(reply, 409, 'NO_AIRCRAFT', 'No aircraft', detail);

interface NoData {
  readonly code: string;
  readonly title: string;
  readonly detail: (aircraftType: AircraftTypeId) => string;
}

/**
 * Computes for the requested aircraft type, else the detected one: `409` when there is neither,
 * `404` when the type has no data. `subject` names what is computed, e.g. "loadsheet".
 */
export function computeForAircraft<T>(
  reply: FastifyReply,
  aircraftState: IAircraftStateService,
  requested: AircraftTypeId | undefined,
  compute: (aircraftType: AircraftTypeId) => T | null,
  subject: string,
  noData: NoData,
): T | FastifyReply {
  const aircraftType = requested ?? aircraftState.detectedAircraft()?.identity.typeId;
  if (aircraftType === undefined)
    return sendNoAircraft(
      reply,
      `No aircraft is detected: name the aircraft type of the ${subject}.`,
    );
  return (
    compute(aircraftType) ??
    sendProblem(reply, 404, noData.code, noData.title, noData.detail(aircraftType))
  );
}
