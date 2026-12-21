'use strict';

// Express 4 doesn't catch rejected promises, so pass them to next() ourselves
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

module.exports = { asyncHandler };