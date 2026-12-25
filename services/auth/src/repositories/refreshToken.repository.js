'use strict';

async function insert(db, { userId, tokenHash, familyId, expiresAt, userAgent, ip }) {
  const { rows } = await db.query(
    `INSERT INTO refresh_tokens (user_id, token_hash, family_id, expires_at, user_agent, ip)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id`,
    [userId, tokenHash, familyId, expiresAt, userAgent, ip]
  );
  return rows[0];
}

// FOR UPDATE locks the row until the transaction ends, so two refresh calls
// with the same token can't both succeed
async function findByHashForUpdate(db, tokenHash) {
  const { rows } = await db.query(
    `SELECT rt.*, u.role
       FROM refresh_tokens rt
       JOIN users u ON u.id = rt.user_id
      WHERE rt.token_hash = $1
      FOR UPDATE OF rt`,
    [tokenHash]
  );
  return rows[0] || null;
}

async function markRotated(db, id, replacedBy) {
  await db.query('UPDATE refresh_tokens SET revoked_at = now(), replaced_by = $2 WHERE id = $1', [
    id,
    replacedBy,
  ]);
}

async function revokeFamily(db, familyId) {
  const { rowCount } = await db.query(
    'UPDATE refresh_tokens SET revoked_at = now() WHERE family_id = $1 AND revoked_at IS NULL',
    [familyId]
  );
  return rowCount;
}

async function revokeAllForUser(db, userId) {
  await db.query(
    'UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL',
    [userId]
  );
}

module.exports = { insert, findByHashForUpdate, markRotated, revokeFamily, revokeAllForUser };