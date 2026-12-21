'use strict';

const { Pool } = require('pg');

function createPgPool({ connectionString, max = 10, logger }) {
  const pool = new Pool({
    connectionString,
    max,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  });

  // without this, an idle client dying (e.g. DB restart) crashes the process
  pool.on('error', (err) => logger?.error({ err }, 'postgres pool error'));

  return {
    pool,
    check: () => pool.query('SELECT 1'),
    close: () => pool.end(),
  };
}

module.exports = { createPgPool };