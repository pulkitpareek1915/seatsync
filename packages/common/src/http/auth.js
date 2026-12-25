'use strict';

const jwt = require('jsonwebtoken');
const { UnauthorizedError, ForbiddenError } = require('../errors');

const ISSUER = 'seatsync-auth';
const AUDIENCE = 'seatsync';

// Verifies the access token on every request. Each service checks it itself
// (not only the gateway), so a request that skips the gateway still gets rejected.
function requireAuth({ secret }) {
  return (req, _res, next) => {
    const header = req.headers.authorization || '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) {
      return next(new UnauthorizedError('Missing bearer token'));
    }

    try {
      // pin the algorithm so a token signed with "none" or another alg is refused
      const payload = jwt.verify(token, secret, {
        algorithms: ['HS256'],
        issuer: ISSUER,
        audience: AUDIENCE,
      });
      req.user = { id: payload.sub, role: payload.role };
      next();
    } catch (err) {
      const message =
        err.name === 'TokenExpiredError' ? 'Access token expired' : 'Invalid access token';
      next(new UnauthorizedError(message));
    }
  };
}

function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user) return next(new UnauthorizedError());
    if (!roles.includes(req.user.role)) return next(new ForbiddenError());
    next();
  };
}

module.exports = { requireAuth, requireRole, JWT_ISSUER: ISSUER, JWT_AUDIENCE: AUDIENCE };