'use strict';

const { loadConfig, z } = require('@seatsync/common');

module.exports = loadConfig({
  DATABASE_URL: z.string().url(),
  PG_POOL_MAX: z.coerce.number().int().positive().default(10),
  REDIS_URL: z.string().startsWith('redis'),
});