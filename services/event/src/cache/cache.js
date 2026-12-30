'use strict';

const crypto = require('crypto');

const VERSION_KEY = 'cache:events:version';

// Cache-aside for event reads:
//   read:  try Redis -> on miss read Mongo -> store in Redis with a TTL
//   write: bump a version number, so every old cached entry is skipped at once
//
// Why a version instead of deleting keys: a list like "pune + movies + page 2"
// can contain the changed event, and we can't know every such key. With the
// version in the key name, old entries are simply never read again and expire.
//
// Every Redis error is swallowed: the cache only makes things faster, so if
// Redis is down we read Mongo directly (fail open).
function createCache({ redis, ttlSec, logger }) {
  async function currentVersion() {
    return (await redis.get(VERSION_KEY)) || '0';
  }

  function keyFor(version, name, params) {
    const hash = crypto.createHash('sha1').update(JSON.stringify(params)).digest('hex');
    return `cache:events:v${version}:${name}:${hash}`;
  }

  async function getOrLoad(name, params, load) {
    let key;
    try {
      key = keyFor(await currentVersion(), name, params);
      const hit = await redis.get(key);
      if (hit) return { value: JSON.parse(hit), cache: 'HIT' };
    } catch (err) {
      logger.warn({ err: err.message }, 'cache read failed, using database');
    }

    const value = await load();
    if (key && value !== null) {
      redis.set(key, JSON.stringify(value), 'EX', ttlSec).catch((err) => {
        logger.warn({ err: err.message }, 'cache write failed');
      });
    }
    return { value, cache: 'MISS' };
  }

  async function invalidate() {
    try {
      await redis.incr(VERSION_KEY);
    } catch (err) {
      // worst case readers see stale data until the TTL runs out
      logger.warn({ err: err.message }, 'cache invalidation failed');
    }
  }

  return { getOrLoad, invalidate };
}

module.exports = { createCache };