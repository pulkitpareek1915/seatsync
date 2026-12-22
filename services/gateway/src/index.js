'use strict';

const config = require('./config');
const { startService, createRedis } = require('@seatsync/common');
const registerRoutes = require('./routes');

startService({
  config,
  setup: async ({ logger, onShutdown }) => {
    const redis = createRedis({ url: config.REDIS_URL, logger });
    onShutdown('redis', redis.close);

    return {
      checks: { redis: redis.check },
      routes: (app) => registerRoutes(app),
    };
  },
}).catch((err) => {
  console.error('Failed to start gateway-service:', err);
  process.exit(1);
});