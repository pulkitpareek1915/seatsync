'use strict';

const { loadConfig, z } = require('@seatsync/common');

module.exports = loadConfig({
  MONGO_URI: z.string().startsWith('mongodb'),
  REDIS_URL: z.string().startsWith('redis'),
});