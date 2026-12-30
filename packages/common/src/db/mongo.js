'use strict';

const os = require('os');
const mongoose = require('mongoose');

function createMongo({ uri, logger }) {
  // separate connection instead of the global mongoose one, easier to close in tests
  const conn = mongoose.createConnection(uri, {
    serverSelectionTimeoutMS: 5000,
    maxPoolSize: 10,
    // the driver loads 'os' with a dynamic import(), which Jest can't run;
    // handing it over directly makes it work in tests and changes nothing else
    runtimeAdapters: { os },
  });

  conn.on('connected', () => logger?.info('mongo connected'));
  conn.on('error', (err) => logger?.warn({ err: err.message }, 'mongo error'));

  return {
    conn,
    ready: () => conn.asPromise(),
    check: async () => {
      if (conn.readyState !== 1) throw new Error('not connected');
      await conn.db.admin().ping();
    },
    close: () => conn.close(),
  };
}

module.exports = { createMongo };