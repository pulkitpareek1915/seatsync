'use strict';

const { loadConfig, z } = require('@seatsync/common');

module.exports = loadConfig({
  DATABASE_URL: z.string().url(),
  PG_POOL_MAX: z.coerce.number().int().positive().default(10),
  // shared with the gateway: logout writes revoked tokens here, the gateway reads them
  REDIS_URL: z.string().startsWith('redis'),

  // HS256 secrets shorter than 32 bytes can be brute-forced
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_ACCESS_TTL: z.string().default('15m'),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(7),

  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),
  // true in production (HTTPS only). false locally because localhost is plain http
  COOKIE_SECURE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
});