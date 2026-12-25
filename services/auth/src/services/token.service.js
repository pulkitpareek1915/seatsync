'use strict';

const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { JWT_ISSUER, JWT_AUDIENCE } = require('@seatsync/common');

function createTokenService(config) {
  function signAccessToken(user) {
    // keep the payload small: it's sent on every request and anyone can decode it
    return jwt.sign({ role: user.role }, config.JWT_ACCESS_SECRET, {
      subject: user.id,
      expiresIn: config.JWT_ACCESS_TTL,
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      algorithm: 'HS256',
    });
  }

  // Refresh tokens are random strings, not JWTs: they only mean something to
  // this service, and we must be able to revoke them by deleting a DB row
  function generateRefreshToken() {
    const token = crypto.randomBytes(32).toString('base64url');
    return { token, hash: hashToken(token), expiresAt: refreshExpiry() };
  }

  function refreshExpiry() {
    return new Date(Date.now() + config.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);
  }

  return { signAccessToken, generateRefreshToken };
}

// sha256 is enough here (unlike passwords) because the token is already 256 random bits
function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

module.exports = { createTokenService, hashToken };