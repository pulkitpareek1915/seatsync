'use strict';

const config = require('./config');
const { startService, createPgPool, createRedis } = require('@seatsync/common');
const registerRoutes = require('./routes');

startService({
  config,
  setup: async ({ logger, onShutdown }) => {
    const pg = createPgPool({
      connectionString: config.DATABASE_URL,
      max: config.PG_POOL_MAX,
      logger,
    });
    onShutdown('postgres', pg.close);
    const redis = createRedis({ url: config.REDIS_URL, logger });
    onShutdown('redis', redis.close);

    return {
      checks: { postgres: pg.check, redis: redis.check },
      routes: (app) => registerRoutes(app),
    };
  },
}).catch((err) => {
  console.error('Failed to start booking-service:', err);
  process.exit(1);
});