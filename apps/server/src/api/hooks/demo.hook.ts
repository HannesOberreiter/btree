import type { FastifyRequest } from 'fastify';
import httpErrors from 'http-errors';

/** Routes that a demo session can call with any method. */
const ALLOWED_ROUTES = new Set([
  'POST /api/v1/charge/batchGet',
  'POST /api/v1/option/:table/batchGet',
]);

/**
 * GET routes that a demo session cannot call:
 * - the session list shows the IP address and user agent of all sessions of
 *   the shared demo account,
 * - the forum login would log a visitor in to the forum as the demo account.
 */
const BLOCKED_ROUTES = new Set([
  'GET /api/v1/user/session',
  'GET /api/v1/user/passkeys',
  'GET /api/v1/auth/discourse',
]);

/**
 * Makes demo sessions read-only: blocks every request that is not a GET,
 * except the allowed routes. Logout and ping are GET routes. All visitors
 * share the demo account, so one visitor must not change it.
 */
export async function demoReadOnly(req: FastifyRequest) {
  if (req.session?.demo !== true) return;
  const method = req.method === 'HEAD' ? 'GET' : req.method;
  const route = `${method} ${req.routeOptions.url ?? ''}`;
  const blocked =
    method === 'GET' ? BLOCKED_ROUTES.has(route) : !ALLOWED_ROUTES.has(route);
  if (blocked)
    throw httpErrors(403, 'Demo session is read-only', {
      code: 'DEMO_READ_ONLY',
    });
}
