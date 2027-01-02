import type { FastifyReply, FastifyRequest } from 'fastify';
import httpErrors from 'http-errors';

import { KyselyServer } from '../../servers/kysely.server.js';
import {
  requireAgentOAuthAccess,
  verifyAgentOAuthAccessToken,
} from '../modules/agent_oauth.module.js';

function getBearerToken(request: FastifyRequest) {
  const [scheme, ...credentialParts] =
    request.headers.authorization?.split(' ') ?? [];
  if (scheme?.toLowerCase() !== 'bearer') {
    return undefined;
  }
  return credentialParts.join(' ').trim();
}

/**
 * Rate limit key per connected b.tree account and company. Requests without a
 * valid token count per IP, so made-up tokens do not get their own limit.
 */
export function chatGptRateLimitKey(request: FastifyRequest) {
  const token = getBearerToken(request);
  if (!token) {
    return request.ip;
  }

  try {
    const { userId, beeId } = verifyAgentOAuthAccessToken(token);
    return `oauth:${userId}:${beeId}`;
  } catch {
    return request.ip;
  }
}

export async function chatGptAuthHook(
  request: FastifyRequest,
  _reply: FastifyReply,
) {
  const path = new URL(request.url, 'http://localhost').pathname;
  if (path.endsWith('/openapi.json') || path.includes('/oauth/')) {
    return;
  }

  const token = getBearerToken(request);
  if (token === undefined) {
    throw httpErrors.Unauthorized(
      'Missing or invalid Authorization header. Expected OAuth bearer token',
    );
  }

  if (!token.startsWith('btree_oauth_')) {
    throw httpErrors.Unauthorized(
      'Invalid OAuth token. Reconnect your b.tree account in ChatGPT.',
    );
  }

  let oauthUser: ReturnType<typeof verifyAgentOAuthAccessToken>;
  try {
    oauthUser = verifyAgentOAuthAccessToken(token);
  } catch {
    throw httpErrors.Unauthorized(
      'Invalid OAuth token. Reconnect your b.tree account in ChatGPT.',
    );
  }

  const rank = await requireAgentOAuthAccess(
    KyselyServer.getInstance().db,
    oauthUser.userId,
    oauthUser.beeId,
  );

  request.session.user = {
    user_id: oauthUser.userId,
    bee_id: oauthUser.beeId,
    rank,
  } as FastifyRequest['session']['user'];
  request.session.agent = true;
}
