'use strict';

const { loadConfig, z } = require('@seatsync/common');

module.exports = loadConfig({
  REDIS_URL: z.string().startsWith('redis'),
});