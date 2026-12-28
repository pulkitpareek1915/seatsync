'use strict';

const { createTokenBlacklist } = require('@seatsync/common');
const registerRoutes = require('./routes');

// Kept apart from index.js so tests can build the gateway without a real server.
function buildGateway({ config, redis, logger }) {
  const blacklist = createTokenBlacklist(redis);
  return {
    routes: (app) => registerRoutes(app, { config, redis, blacklist, logger }),
    // the gateway forwards the raw body; parsing it here would leave nothing to forward
    jsonBody: false,
  };
}

module.exports = { buildGateway };