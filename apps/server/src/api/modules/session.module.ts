import { RedisServer } from '../../servers/redis.server.js';
import { redisValueToString } from '../utils/redis.util.js';

/** Key prefix of the session store, see `app.config.ts`. */
const SESSION_PREFIX = 'btree_sess:';

/**
 * Returns the Redis keys of all sessions of the account. Session ids start
 * with `<bee_id>:`, see `idGenerator` in `app.config.ts`.
 */
async function listSessionKeys(beeId: number): Promise<string[]> {
  const keys: string[] = [];
  let cursor = '0';
  let safety = 1000;

  while (safety-- > 0) {
    const result = await RedisServer.client.scan(cursor, {
      MATCH: `${SESSION_PREFIX}${beeId}:*`,
      COUNT: 500,
    });
    if (result.keys.length > 0) {
      keys.push(...result.keys.map((key) => redisValueToString(key)));
    }
    cursor = redisValueToString(result.cursor);
    if (cursor === '0') break;
  }
  return keys;
}

/**
 * Deletes all sessions of the account, except the session with the id
 * `keepSessionId`. Returns the number of deleted sessions.
 */
async function deleteSessions(
  beeId: number,
  keepSessionId?: string,
): Promise<number> {
  const keep = keepSessionId ? `${SESSION_PREFIX}${keepSessionId}` : undefined;
  const keys = (await listSessionKeys(beeId)).filter((key) => key !== keep);
  if (keys.length === 0) return 0;
  return RedisServer.client.del(keys);
}

export { deleteSessions, listSessionKeys };
