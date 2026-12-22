'use strict';

const path = require('path');
const dotenv = require('dotenv');
const { z } = require('zod');

const baseSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  SERVICE_NAME: z.string().min(1),
  PORT: z.coerce.number().int().positive(),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  SHUTDOWN_TIMEOUT_MS: z.coerce.number().int().positive().default(10000),
});

// Validates env vars at boot so a bad config crashes immediately
// instead of on the first request that needs it.
function loadConfig(shape = {}, opts = {}) {
  // dotenv never overrides vars that are already set, so Docker/Render values win
  if (opts.envFile !== false) {
    dotenv.config({ path: opts.envFile || path.resolve(process.cwd(), '.env') });
  }

  const result = baseSchema.extend(shape).safeParse(opts.env || process.env);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
    // logger isn't available yet (it needs config), so plain console here
    console.error(`Invalid configuration:\n${issues.join('\n')}`);
    throw new Error('Invalid configuration');
  }

  return Object.freeze(result.data);
}

module.exports = { loadConfig, z };