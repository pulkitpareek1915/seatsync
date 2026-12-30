'use strict';

const PREFIX = 'blacklist:';
const USER_PREFIX = 'revoked_before:';
// longer than any access token can live, so the rule outlasts every old token
const USER_REVOKE_TTL_SEC = 24 * 60 * 60;

// Two ways to kill access tokens before they expire, both in Redis:
//   blacklist:<jti>          one token (normal logout)
//   revoked_before:<userId>  every token of a user issued before a moment
//                            (logout-all, role change)
// Keys expire on their own, so neither list grows forever.
function createTokenBlacklist(redis) {
  return {
    async revoke(jti, expiresAtSec) {
      const ttl = expiresAtSec - Math.floor(Date.now() / 1000);
      if (!jti || ttl <= 0) return;
      await redis.set(PREFIX + jti, '1', 'EX', ttl);
    },

    async revokeAllForUser(userId) {
      await redis.set(USER_PREFIX + userId, Date.now(), 'EX', USER_REVOKE_TTL_SEC);
    },

    // takes the verified JWT payload; both keys are read in one round trip
    async isRevoked({ jti, sub, iat }) {
      const [banned, revokedBefore] = await redis.mget(PREFIX + jti, USER_PREFIX + sub);
      if (banned) return true;
      // iat is in seconds, revokedBefore in ms
      return revokedBefore !== null && iat * 1000 < Number(revokedBefore);
    },
  };
}

module.exports = { createTokenBlacklist, BLACKLIST_PREFIX: PREFIX };