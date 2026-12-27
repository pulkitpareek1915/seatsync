'use strict';

const PREFIX = 'blacklist:';

// Revoked access tokens, stored in Redis by their jti (unique token id).
// Each key expires when the token itself would have expired, so the list
// never grows: an expired token is rejected by jwt.verify anyway.
function createTokenBlacklist(redis) {
  return {
    async revoke(jti, expiresAtSec) {
      const ttl = expiresAtSec - Math.floor(Date.now() / 1000);
      if (!jti || ttl <= 0) return;
      await redis.set(PREFIX + jti, '1', 'EX', ttl);
    },

    async isRevoked(jti) {
      return (await redis.exists(PREFIX + jti)) === 1;
    },
  };
}

module.exports = { createTokenBlacklist, BLACKLIST_PREFIX: PREFIX };