'use strict';

const { loadConfig, z } = require('@seatsync/common');

module.exports = loadConfig({
  MONGO_URI: z.string().startsWith('mongodb'),
  REDIS_URL: z.string().startsWith('redis'),
  // same secret as auth: this service verifies tokens itself (defense in depth)
  JWT_ACCESS_SECRET: z.string().min(32),
  // how long a cached event list/detail may be served before re-reading Mongo
  CACHE_TTL_SEC: z.coerce.number().int().positive().default(60),
});