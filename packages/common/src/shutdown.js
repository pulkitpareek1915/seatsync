'use strict';

// On SIGTERM/SIGINT: report not-ready, stop taking new connections, let in-flight
// requests finish, close resources (last opened, first closed), then exit.
function registerGracefulShutdown({
  getServer = () => null,
  logger,
  state,
  hooks = [],
  timeoutMs = 10000,
}) {
  let started = false;

  async function shutdown(reason, exitCode = 0) {
    if (started) return;
    started = true;
    state.shuttingDown = true;
    logger.info({ reason }, 'shutdown started');

    // don't hang forever if something refuses to close
    const forceExit = setTimeout(() => {
      logger.error({ timeoutMs }, 'shutdown timed out, forcing exit');
      process.exit(1);
    }, timeoutMs);
    forceExit.unref();

    try {
      const server = getServer();
      if (server && server.listening) {
        const closed = new Promise((resolve, reject) =>
          server.close((err) => (err ? reject(err) : resolve()))
        );
        // idle keep-alive sockets would otherwise keep close() waiting
        server.closeIdleConnections?.();
        await closed;
        logger.info('http server closed');
      }

      for (const { name, fn } of [...hooks].reverse()) {
        try {
          await fn();
          logger.info({ hook: name }, 'closed');
        } catch (err) {
          logger.error({ err, hook: name }, 'cleanup hook failed');
          exitCode = 1;
        }
      }
    } catch (err) {
      logger.error({ err }, 'error during shutdown');
      exitCode = 1;
    }

    logger.info({ exitCode }, 'shutdown complete');
    logger.flush?.();
    process.exit(exitCode);
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  // after an unexpected error the process state can't be trusted, so restart clean
  process.on('unhandledRejection', (err) => {
    logger.fatal({ err }, 'unhandledRejection');
    shutdown('unhandledRejection', 1);
  });
  process.on('uncaughtException', (err) => {
    logger.fatal({ err }, 'uncaughtException');
    shutdown('uncaughtException', 1);
  });

  return shutdown;
}

module.exports = { registerGracefulShutdown };