'use strict';

const pino = require('pino');

function createLogger({
  service,
  level = 'info',
  pretty = process.env.NODE_ENV === 'development',
}) {
  return pino({
    level,
    base: { service },
    timestamp: pino.stdTimeFunctions.isoTime,
    redact: {
      paths: [
        'req.headers.authorization',
        'req.headers.cookie',
        'res.headers["set-cookie"]',
        '*.password',
        '*.refreshToken',
        '*.token',
      ],
      censor: '[REDACTED]',
    },
    // pretty output locally, plain JSON everywhere else
    transport: pretty
      ? { target: 'pino-pretty', options: { colorize: true, translateTime: 'SYS:HH:MM:ss' } }
      : undefined,
  });
}

module.exports = { createLogger };