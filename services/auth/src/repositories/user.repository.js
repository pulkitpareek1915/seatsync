'use strict';

// Every function takes `db`, which is either the pool or a client inside a
// transaction. That way the service layer decides about transactions, not us.

const PUBLIC_COLUMNS = 'id, email, name, role, created_at';

async function create(db, { email, passwordHash, name, role }) {
  const { rows } = await db.query(
    `INSERT INTO users (email, password_hash, name, role)
     VALUES ($1, $2, $3, $4)
     RETURNING ${PUBLIC_COLUMNS}`,
    [email, passwordHash, name, role]
  );
  return rows[0];
}

async function findByEmailWithPassword(db, email) {
  const { rows } = await db.query(
    `SELECT ${PUBLIC_COLUMNS}, password_hash FROM users WHERE email = $1`,
    [email]
  );
  return rows[0] || null;
}

async function findById(db, id) {
  const { rows } = await db.query(`SELECT ${PUBLIC_COLUMNS} FROM users WHERE id = $1`, [id]);
  return rows[0] || null;
}

async function updateRole(db, id, role) {
  const { rows } = await db.query(
    `UPDATE users SET role = $2, updated_at = now() WHERE id = $1 RETURNING ${PUBLIC_COLUMNS}`,
    [id, role]
  );
  return rows[0] || null;
}

module.exports = { create, findByEmailWithPassword, findById, updateRole };