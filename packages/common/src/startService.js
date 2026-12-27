'use strict';

const { createLogger } = require('./logger');
const { createApp } = require('./http/createApp');
const { registerGracefulShutdown } = require('./shutdown');

// Common boot sequence for every service.
// `setup` opens the service's connections and returns its health checks and routes.
async function startService({ config, setup }) {
  const logger = createLogger({
    service: config.SERVICE_NAME,
    level: config.LOG_LEVEL,
    pretty: config.NODE_ENV === 'development',
  });
  const state = { shuttingDown: false };
  const hooks = [];
  let server = null;

  // registered before connecting so Ctrl+C during startup still cleans up
  const shutdown = registerGracefulShutdown({
    getServer: () => server,
    logger,
    state,
    hooks,
    timeoutMs: config.SHUTDOWN_TIMEOUT_MS,
  });

  const onShutdown = (name, fn) => hooks.push({ name, fn });
  const { checks, routes, jsonBody } =
    (setup && (await setup({ config, logger, onShutdown }))) || {};

  const app = createApp({ service: config.SERVICE_NAME, logger, state, checks, routes, jsonBody });

  server = app.listen(config.PORT, () => {
    logger.info({ port: config.PORT, env: config.NODE_ENV }, `${config.SERVICE_NAME} listening`);
  });

  // must be longer than the proxy's idle timeout (nginx/ALB ~60s), otherwise random 502s
  server.keepAliveTimeout = 65000;
  server.headersTimeout = 66000;

  return { app, server, logger, state, shutdown };
}

module.exports = { startService };