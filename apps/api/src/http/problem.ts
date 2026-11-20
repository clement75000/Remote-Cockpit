import type { FastifyReply } from 'fastify';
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
