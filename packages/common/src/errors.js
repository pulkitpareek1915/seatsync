'use strict';

// Errors we expect and are fine showing to the client.
// Anything else is treated as a bug and becomes a generic 500.
class AppError extends Error {
  constructor(message, { statusCode = 500, code = 'INTERNAL_ERROR', details } = {}) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

class BadRequestError extends AppError {
  constructor(message = 'Bad request', details) {
    super(message, { statusCode: 400, code: 'BAD_REQUEST', details });
  }
}

class ValidationError extends AppError {
  constructor(details, message = 'Validation failed') {
    super(message, { statusCode: 422, code: 'VALIDATION_ERROR', details });
  }
}

class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required') {
    super(message, { statusCode: 401, code: 'UNAUTHORIZED' });
  }
}

class ForbiddenError extends AppError {
  constructor(message = 'You do not have permission to do this') {
    super(message, { statusCode: 403, code: 'FORBIDDEN' });
  }
}

class NotFoundError extends AppError {
  constructor(message = 'Resource not found') {
    super(message, { statusCode: 404, code: 'NOT_FOUND' });
  }
}

class ConflictError extends AppError {
  constructor(message = 'Conflict', details) {
    super(message, { statusCode: 409, code: 'CONFLICT', details });
  }
}

class TooManyRequestsError extends AppError {
  constructor(message = 'Too many requests', retryAfterSec) {
    super(message, { statusCode: 429, code: 'RATE_LIMITED', details: { retryAfterSec } });
  }
}

class ServiceUnavailableError extends AppError {
  constructor(message = 'Service unavailable') {
    super(message, { statusCode: 503, code: 'SERVICE_UNAVAILABLE' });
  }
}

function notFoundHandler(req, _res, next) {
  next(new NotFoundError(`Route ${req.method} ${req.originalUrl} not found`));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, _next) {
  // body-parser throws this on invalid JSON
  if (err.type === 'entity.parse.failed') {
    err = new BadRequestError('Malformed JSON body');
  }

  const known = err instanceof AppError;
  const statusCode = known ? err.statusCode : 500;
  const log = req.log || console;

  if (statusCode >= 500) {
    log.error({ err }, 'request failed');
  } else {
    log.warn({ err: { code: err.code, message: err.message } }, 'request rejected');
  }

  // never send stack traces or internal messages for unknown errors
  res.status(statusCode).json({
    error: {
      code: known ? err.code : 'INTERNAL_ERROR',
      message: known ? err.message : 'Something went wrong',
      ...(known && err.details !== undefined && { details: err.details }),
      requestId: req.id,
    },
  });
}

module.exports = {
  AppError,
  BadRequestError,
  ValidationError,
  UnauthorizedError,
  ForbiddenError,
  NotFoundError,
  ConflictError,
  TooManyRequestsError,
  ServiceUnavailableError,
  notFoundHandler,
  errorHandler,
};