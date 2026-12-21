'use strict';

const express = require('express');

const CHECK_TIMEOUT_MS = 2000;

function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`timed out after ${ms}ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// /health/live  -> process is up. Never checks dependencies, otherwise a DB blip
//                  would get every container restarted.
// /health/ready -> dependencies are reachable and we're not shutting down.
function createHealthRouter({ service, checks = {}, state }) {
  const router = express.Router();
  const startedAt = Date.now();

  router.get('/health/live', (_req, res) => {
    res.json({ status: 'ok', service, uptimeSec: Math.round((Date.now() - startedAt) / 1000) });
  });

  router.get('/health/ready', async (_req, res) => {
    if (state.shuttingDown) {
      return res.status(503).json({ status: 'shutting_down', service });
    }

    const results = await Promise.all(
      Object.entries(checks).map(async ([name, check]) => {
        const start = Date.now();
        try {
          await withTimeout(Promise.resolve().then(check), CHECK_TIMEOUT_MS);
          return [name, { status: 'up', latencyMs: Date.now() - start }];
        } catch (err) {
          return [name, { status: 'down', error: err.message }];
        }
      })
    );

    const allUp = results.every(([, r]) => r.status === 'up');
    res.status(allUp ? 200 : 503).json({
      status: allUp ? 'ok' : 'degraded',
      service,
      dependencies: Object.fromEntries(results),
    });
  });

  router.get('/health', (_req, res) => res.redirect(307, '/health/live'));

  return router;
}

module.exports = { createHealthRouter };