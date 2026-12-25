'use strict';

// One-off: promote an existing user to admin, because nobody can sign up as admin.
//   npm run make-admin -w @seatsync/auth -- someone@example.com
const config = require('../src/config');
const { createPgPool } = require('@seatsync/common');

async function main() {
  const email = (process.argv[2] || '').trim().toLowerCase();
  if (!email) {
    console.error('Usage: npm run make-admin -w @seatsync/auth -- <email>');
    process.exit(1);
  }

  const pg = createPgPool({ connectionString: config.DATABASE_URL, max: 1 });
  try {
    const { rows } = await pg.pool.query(
      "UPDATE users SET role = 'admin', updated_at = now() WHERE email = $1 RETURNING id, email, role",
      [email]
    );
    if (!rows.length) {
      console.error(`No user with email ${email}. Register first.`);
      process.exitCode = 1;
    } else {
      console.log('Promoted:', rows[0]);
    }
  } finally {
    await pg.close();
  }
}

main();