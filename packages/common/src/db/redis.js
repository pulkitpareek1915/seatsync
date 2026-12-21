'use strict';

const Redis = require('ioredis');

function createRedis({ url, logger, name = 'redis' }) {
  // ioredis reconnects on its own; maxRetriesPerRequest makes commands fail
  // fast while Redis is down instead of queueing forever
  const client = new Redis(url, { maxRetriesPerRequest: 3 });

  client.on('error', (err) => logger?.warn({ err: err.message }, `${name} error`));
  client.on('ready', () => logger?.info(`${name} ready`));

  return {
    client,
    check: async () => {
      const reply = await client.ping();
      if (reply !== 'PONG') throw new Error(`unexpected PING reply: ${reply}`);
    },
    close: () => client.quit(),
  };
}

module.exports = { createRedis };