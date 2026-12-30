'use strict';

const config = require('./config');
const { startService, createMongo, createRedis } = require('@seatsync/common');
const { buildEvent } = require('./app');

startService({
  config,
  setup: async ({ logger, onShutdown }) => {
    const mongo = createMongo({ uri: config.MONGO_URI, logger });
    onShutdown('mongo', mongo.close);
    await mongo.ready();

    const redis = createRedis({ url: config.REDIS_URL, logger });
    onShutdown('redis', redis.close);

    const { routes } = await buildEvent({ conn: mongo.conn, redis: redis.client, config, logger });

    return { checks: { mongo: mongo.check, redis: redis.check }, routes };
  },
}).catch((err) => {
  console.error('Failed to start event-service:', err);
  process.exit(1);
});