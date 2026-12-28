'use strict';

const { loadConfig, z } = require('@seatsync/common');

const url = z.string().url();

module.exports = loadConfig({
  REDIS_URL: z.string().startsWith('redis'),
  // same secret as auth (HS256 is symmetric: whoever verifies can also sign)
  JWT_ACCESS_SECRET: z.string().min(32),

  AUTH_SERVICE_URL: url,
  EVENT_SERVICE_URL: url,
  BOOKING_SERVICE_URL: url,
  PAYMENT_SERVICE_URL: url,
  PROXY_TIMEOUT_MS: z.coerce.number().int().positive().default(10000),

  // comma separated list of frontends allowed to call the API from a browser
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:5173')
    .transform((v) =>
      v
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    ),

  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
  // login/register get a much lower limit: they are what password guessers hit
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(10),
});