'use strict';

const config = require('./config');
const { startService, createRedis } = require('@seatsync/common');
const { buildGateway } = require('./app');

startService({
  config,
  setup: async ({ logger, onShutdown }) => {
    const redis = createRedis({ url: config.REDIS_URL, logger });
    onShutdown('redis', redis.close);

    const { routes, jsonBody } = buildGateway({ config, redis: redis.client, logger });

    return { checks: { redis: redis.check }, routes, jsonBody };
  },
}).catch((err) => {
  console.error('Failed to start gateway-service:', err);
  process.exit(1);
});