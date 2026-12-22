'use strict';

const config = require('./config');
const { startService, createPgPool } = require('@seatsync/common');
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

    return {
      checks: { postgres: pg.check },
      routes: (app) => registerRoutes(app),
    };
  },
}).catch((err) => {
  console.error('Failed to start payment-service:', err);
  process.exit(1);
});