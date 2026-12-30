'use strict';

const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const {
  withTransaction,
  PG_UNIQUE_VIOLATION,
  ConflictError,
  UnauthorizedError,
  NotFoundError,
} = require('@seatsync/common');
const users = require('../repositories/user.repository');
const refreshTokens = require('../repositories/refreshToken.repository');
const { createTokenService, hashToken } = require('./token.service');

function createAuthService({ pool, blacklist, config, logger }) {
  const tokens = createTokenService(config);

  // Compared against when the email doesn't exist, so "unknown email" and
  // "wrong password" take the same time and attackers can't tell them apart
  const dummyHash = bcrypt.hashSync('not-a-real-password', config.BCRYPT_ROUNDS);

  async function issueTokens(db, user, { familyId = crypto.randomUUID(), meta = {} } = {}) {
    const refresh = tokens.generateRefreshToken();
    const row = await refreshTokens.insert(db, {
      userId: user.id,
      tokenHash: refresh.hash,
      familyId,
      expiresAt: refresh.expiresAt,
      userAgent: meta.userAgent,
      ip: meta.ip,
    });
    return {
      accessToken: tokens.signAccessToken(user),
      refreshToken: refresh.token,
      refreshExpiresAt: refresh.expiresAt,
      refreshTokenId: row.id,
    };
  }

  async function register({ email, password, name, role }, meta) {
    const passwordHash = await bcrypt.hash(password, config.BCRYPT_ROUNDS);
    try {
      return await withTransaction(pool, async (client) => {
        const user = await users.create(client, { email, passwordHash, name, role });
        const issued = await issueTokens(client, user, { meta });
        return { user, ...issued };
      });
    } catch (err) {
      // no "check then insert": two signups at once would both pass the check.
      // The unique index decides, and we translate its error.
      if (err.code === PG_UNIQUE_VIOLATION) {
        throw new ConflictError('An account with this email already exists');
      }
      throw err;
    }
  }

  async function login({ email, password }, meta) {
    const found = await users.findByEmailWithPassword(pool, email);
    const ok = await bcrypt.compare(password, found ? found.password_hash : dummyHash);
    if (!found || !ok) {
      // same message for both cases, so the response doesn't reveal which emails exist
      throw new UnauthorizedError('Invalid email or password');
    }

    const { password_hash: _ignored, ...user } = found;
    const issued = await issueTokens(pool, user, { meta });
    return { user, ...issued };
  }

  // Rotation: every refresh gives a NEW refresh token and kills the old one.
  // If an old (already used) token shows up again, someone copied it, so we
  // revoke the whole family and force a fresh login.
  async function refresh(rawToken, meta) {
    if (!rawToken) throw new UnauthorizedError('Missing refresh token');

    const outcome = await withTransaction(pool, async (client) => {
      const current = await refreshTokens.findByHashForUpdate(client, hashToken(rawToken));
      if (!current) return { error: 'Invalid refresh token' };

      if (current.revoked_at) {
        const revoked = await refreshTokens.revokeFamily(client, current.family_id);
        logger.warn(
          { userId: current.user_id, familyId: current.family_id, revoked },
          'refresh token reuse detected, family revoked'
        );
        return { error: 'Refresh token reuse detected, please log in again' };
      }

      if (current.expires_at < new Date()) return { error: 'Refresh token expired' };

      const user = { id: current.user_id, role: current.role };
      const issued = await issueTokens(client, user, { familyId: current.family_id, meta });
      await refreshTokens.markRotated(client, current.id, issued.refreshTokenId);
      return { issued };
    });

    // thrown after COMMIT, otherwise the family revoke above would be rolled back
    if (outcome.error) throw new UnauthorizedError(outcome.error);
    return outcome.issued;
  }

  // Kills the access token right now. Without this it would keep working
  // until it expires (up to 15 min) because JWTs are checked by signature only.
  async function revokeAccessToken(accessToken) {
    const payload = tokens.decodeAccessToken(accessToken);
    if (payload) await blacklist.revoke(payload.jti, payload.exp);
  }

  async function logout({ refreshToken, accessToken }) {
    if (refreshToken) {
      await withTransaction(pool, async (client) => {
        const current = await refreshTokens.findByHashForUpdate(client, hashToken(refreshToken));
        if (current) await refreshTokens.revokeFamily(client, current.family_id);
      });
    }
    await revokeAccessToken(accessToken);
  }

  // other devices' access tokens still live up to 15 min: we only know the jti
  // of the token used for this request
    // the jti blacklist only knows this device's token, so we also set a
  // per-user "revoked before now" time that kills every device's token at once
  async function logoutAll(userId) {
    await refreshTokens.revokeAllForUser(pool, userId);
    await blacklist.revokeAllForUser(userId);
  }

  async function getUser(id) {
    const user = await users.findById(pool, id);
    if (!user) throw new NotFoundError('User not found');
    return user;
  }

   async function changeRole(id, role) {
    const user = await users.updateRole(pool, id, role);
    if (!user) throw new NotFoundError('User not found');
    // old tokens still say the old role: kill them all, the user logs in again
    // and gets a token with the new role
    await refreshTokens.revokeAllForUser(pool, id);
    await blacklist.revokeAllForUser(id);
    return user;
  }

  return { register, login, refresh, logout, logoutAll, getUser, changeRole };
}

module.exports = { createAuthService };