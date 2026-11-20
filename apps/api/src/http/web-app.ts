import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import fastifyStatic from '@fastify/static';
import { sendProblem } from './problem';

/**
 * Serves the built web app so a tablet only needs one URL (`http://<sim-pc>:4380`). Unknown
 * non-API GET paths fall back to `index.html` for client-side routing.
 * Returns `false` when no build is present (development uses the Vite dev server instead).
 */
export async function registerWebApp(server: FastifyInstance, webDist: string): Promise<boolean> {
  const hasBuild = existsSync(join(webDist, 'index.html'));
  if (hasBuild) await server.register(fastifyStatic, { root: webDist });

  server.setNotFoundHandler((request, reply) => {
    const isApi = request.url.startsWith('/api/') || request.url.startsWith('/ws');
    if (hasBuild && request.method === 'GET' && !isApi) return reply.sendFile('index.html');
    return sendProblem(reply, 404, 'NOT_FOUND', 'Not found', `${request.method} ${request.url}`);
  });
  return hasBuild;
}
