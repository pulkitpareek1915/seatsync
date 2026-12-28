'use strict';

const path = require('path');
const { runMigrations, createTokenBlacklist } = require('@seatsync/common');
const { createAuthService } = require('./services/auth.service');
const { createAuthController } = require('./controllers/auth.controller');
const registerRoutes = require('./routes');

const MIGRATIONS_DIR = path.join(__dirname, '..', 'migrations');

// Wires repositories -> service -> controller -> routes.
// Kept apart from index.js so tests can build the app without starting a server.
async function buildAuth({ pool, redis, config, logger }) {
  await runMigrations({ pool, dir: MIGRATIONS_DIR, logger });
  const blacklist = createTokenBlacklist(redis);
  const authService = createAuthService({ pool, blacklist, config, logger });
  const controller = createAuthController({ authService, config });
  return { routes: (app) => registerRoutes(app, { controller, config, blacklist }) };
}

module.exports = { buildAuth };