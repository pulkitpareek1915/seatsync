'use strict';

const config = require('./config');
const { startService, createPgPool, createRedis } = require('@seatsync/common');
const { buildAuth } = require('./app');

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

    const { routes } = await buildAuth({ pool: pg.pool, redis: redis.client, config, logger });

    return {
      checks: { postgres: pg.check, redis: redis.check },
      routes,
    };
  },
}).catch((err) => {
  console.error('Failed to start auth-service:', err);
  process.exit(1);
});