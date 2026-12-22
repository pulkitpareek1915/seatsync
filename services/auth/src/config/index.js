'use strict';

const { loadConfig, z } = require('@seatsync/common');

module.exports = loadConfig({
  DATABASE_URL: z.string().url(),
  PG_POOL_MAX: z.coerce.number().int().positive().default(10),
});
