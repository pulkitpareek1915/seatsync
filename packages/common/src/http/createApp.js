'use strict';

const express = require('express');
const pinoHttp = require('pino-http');
const { HEADER, getOrCreateRequestId } = require('./requestId');
const { createHealthRouter } = require('./health');
const { notFoundHandler, errorHandler } = require('../errors');

// jsonBody: false for the gateway, which must pass the raw body through to the services
function createApp({ service, logger, checks, state, routes, jsonBody = true }) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1); // behind nginx

  app.use(
    pinoHttp({
      logger,
      genReqId: (req, res) => {
        const id = getOrCreateRequestId(req);
        res.setHeader(HEADER, id);
        return id;
      },
      autoLogging: { ignore: (req) => req.url.startsWith('/health') },
      customLogLevel: (_req, res, err) => {
        if (err || res.statusCode >= 500) return 'error';
        if (res.statusCode >= 400) return 'warn';
        return 'info';
      },
    })
  );
  if (jsonBody) app.use(express.json({ limit: '100kb' }));

  app.use(createHealthRouter({ service, checks, state }));
  if (routes) routes(app);

  // these two must stay last
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };