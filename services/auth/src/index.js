'use strict';

const config = require('./config');
const { startService, createPgPool } = require('@seatsync/common');
const { buildAuth } = require('./app');

startService({
  config,
  setup: async ({ logger, onShutdown }) => {
    const pg = createPgPool({ connectionString: config.DATABASE_URL, max: config.PG_POOL_MAX, logger });
    onShutdown('postgres', pg.close);

    const { routes } = await buildAuth({ pool: pg.pool, config, logger });

    return {
      checks: { postgres: pg.check },
      routes,
    };
  },
}).catch((err) => {
  console.error('Failed to start auth-service:', err);
  process.exit(1);
});