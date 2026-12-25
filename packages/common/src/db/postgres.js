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

// Runs fn inside BEGIN/COMMIT on one client. Any throw rolls everything back.
async function withTransaction(pool, fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

// Postgres error codes we react to
const PG_UNIQUE_VIOLATION = '23505';

module.exports = { createPgPool, withTransaction, PG_UNIQUE_VIOLATION };