'use strict';

const helmet = require('helmet');
const cors = require('cors');
const { requireAuth } = require('@seatsync/common');
const { createRateLimiter } = require('../middlewares/rateLimiter');
const { createServiceProxy } = require('../proxy/createServiceProxy');
const registerDocs = require('./docs');
const serviceRoutes = require('../config/routes');

// Order matters: every request passes these top to bottom.
module.exports = function registerRoutes(app, { config, redis, blacklist, logger }) {
  app.use(helmet()); // safe default headers (nosniff, frame deny, HSTS, ...)
  app.use(
    cors({
      origin: config.CORS_ORIGINS,
      credentials: true, // lets the browser send the refresh cookie cross-origin
    })
  );

  const limiter = (name, max) =>
    createRateLimiter({ redis, name, windowMs: config.RATE_LIMIT_WINDOW_MS, max, logger });

  app.use(limiter('global', config.RATE_LIMIT_MAX));
  app.use(['/auth/login', '/auth/register'], limiter('auth', config.AUTH_RATE_LIMIT_MAX));

  registerDocs(app);

  for (const route of serviceRoutes(config)) {
    const checkToken = requireAuth({
      secret: config.JWT_ACCESS_SECRET,
      isRevoked: blacklist.isRevoked,
      optional: route.auth === 'optional',
    });
    app.use(route.prefix, checkToken);
    app.use(
      createServiceProxy({
        prefix: route.prefix,
        target: route.target,
        timeoutMs: config.PROXY_TIMEOUT_MS,
        logger,
      })
    );
  }
};