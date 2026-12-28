'use strict';

const crypto = require('crypto');
const { TooManyRequestsError } = require('@seatsync/common');

// Sliding window log in a Redis sorted set: one entry per request, scored by
// its timestamp. Runs as a Lua script so "trim, count, add" is one atomic step;
// two gateway replicas can't both read 99 and both let request 100 through.
const SLIDING_WINDOW = `
local key    = KEYS[1]
local now    = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local limit  = tonumber(ARGV[3])

redis.call('ZREMRANGEBYSCORE', key, 0, now - window)
local count = redis.call('ZCARD', key)

if count >= limit then
  local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
  return {0, count, tonumber(oldest[2]) + window - now}
end

redis.call('ZADD', key, now, ARGV[4])
redis.call('PEXPIRE', key, window)
return {1, count + 1, 0}
`;

function createRateLimiter({ redis, name, windowMs, max, logger }) {
  if (!redis.slidingWindow) {
    redis.defineCommand('slidingWindow', { numberOfKeys: 1, lua: SLIDING_WINDOW });
  }

  return async function rateLimit(req, res, next) {
    const key = `ratelimit:${name}:${req.ip}`;
    let allowed, count, retryInMs;
    try {
      // random suffix: two requests in the same millisecond must be two entries
      const member = `${Date.now()}-${crypto.randomUUID()}`;
      [allowed, count, retryInMs] = await redis.slidingWindow(
        key,
        Date.now(),
        windowMs,
        max,
        member
      );
    } catch (err) {
      // fail open: a Redis outage shouldn't take the whole API down with it
      (req.log || logger)?.warn({ err: err.message }, 'rate limiter unavailable, allowing request');
      return next();
    }

    res.setHeader('RateLimit-Limit', max);
    res.setHeader('RateLimit-Remaining', Math.max(0, max - count));

    if (!allowed) {
      const retryAfterSec = Math.max(1, Math.ceil(retryInMs / 1000));
      res.setHeader('Retry-After', retryAfterSec);
      return next(new TooManyRequestsError('Too many requests, slow down', retryAfterSec));
    }
    next();
  };
}

module.exports = { createRateLimiter };