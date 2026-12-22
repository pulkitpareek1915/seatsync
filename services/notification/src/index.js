'use strict';

const config = require('./config');
const { startService, createMongo, createRedis } = require('@seatsync/common');
const registerRoutes = require('./routes');

startService({
  config,
  setup: async ({ logger, onShutdown }) => {
    const mongo = createMongo({ uri: config.MONGO_URI, logger });
    onShutdown('mongo', mongo.close);
    const redis = createRedis({ url: config.REDIS_URL, logger });
    onShutdown('redis', redis.close);

    return {
      checks: { mongo: mongo.check, redis: redis.check },
      routes: (app) => registerRoutes(app),
    };
  },
}).catch((err) => {
  console.error('Failed to start notification-service:', err);
  process.exit(1);
});