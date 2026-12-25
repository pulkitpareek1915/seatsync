'use strict';

// Jest globalSetup: makes sure a separate test database exists, so tests
// never touch the data you use with `npm run dev`.
const { Client } = require('pg');

module.exports = async () => {
  const url = new URL(
    process.env.TEST_DATABASE_URL || 'postgres://seatsync:seatsync@localhost:5432/auth_db_test'
  );
  const dbName = url.pathname.slice(1);
  process.env.TEST_DATABASE_URL = url.toString();

  url.pathname = '/postgres';
  const admin = new Client({ connectionString: url.toString() });
  await admin.connect();
  const { rowCount } = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName]);
  if (!rowCount) await admin.query(`CREATE DATABASE "${dbName}"`);
  await admin.end();
};