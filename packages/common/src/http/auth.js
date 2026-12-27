'use strict';

const jwt = require('jsonwebtoken');
const { UnauthorizedError, ForbiddenError, ServiceUnavailableError } = require('../errors');

const ISSUER = 'seatsync-auth';
const AUDIENCE = 'seatsync';

function readBearer(req) {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  return scheme === 'Bearer' && token ? token : null;
}

// Verifies the access token. Each service checks it itself (not only the
// gateway), so a request that skips the gateway still gets rejected.
//   isRevoked: optional async (jti) => boolean, backed by the Redis blacklist
//   optional:  no token is fine (public routes), but a bad token is still a 401
function requireAuth({ secret, isRevoked, optional = false }) {
  return async (req, _res, next) => {
    const token = readBearer(req);
    if (!token) {
      return optional ? next() : next(new UnauthorizedError('Missing bearer token'));
    }

    let payload;
    try {
      // pin the algorithm so a token signed with "none" or another alg is refused
      payload = jwt.verify(token, secret, {
        algorithms: ['HS256'],
        issuer: ISSUER,
        audience: AUDIENCE,
      });
    } catch (err) {
      const message =
        err.name === 'TokenExpiredError' ? 'Access token expired' : 'Invalid access token';
      return next(new UnauthorizedError(message));
    }

    if (isRevoked) {
      if (!payload.jti) return next(new UnauthorizedError('Invalid access token'));
      try {
        if (await isRevoked(payload.jti)) return next(new UnauthorizedError('Token revoked'));
      } catch (err) {
        // fail closed: if we can't check the blacklist, we can't trust the token
        req.log?.error({ err }, 'blacklist check failed');
        return next(new ServiceUnavailableError('Auth check unavailable, try again'));
      }
    }

    req.user = { id: payload.sub, role: payload.role, jti: payload.jti, exp: payload.exp };
    next();
  };
}

function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user) return next(new UnauthorizedError());
    if (!roles.includes(req.user.role)) return next(new ForbiddenError());
    next();
  };
}

module.exports = {
  requireAuth,
  requireRole,
  readBearer,
  JWT_ISSUER: ISSUER,
  JWT_AUDIENCE: AUDIENCE,
};