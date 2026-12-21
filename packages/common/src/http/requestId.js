'use strict';

const { randomUUID } = require('crypto');

const HEADER = 'x-request-id';
const SAFE_ID = /^[A-Za-z0-9._-]{8,64}$/;

// Reuse the caller's id so one request can be followed across services.
// Junk values are replaced so they can't end up in our logs.
function getOrCreateRequestId(req) {
  const incoming = req.headers[HEADER];
  return typeof incoming === 'string' && SAFE_ID.test(incoming) ? incoming : randomUUID();
}

module.exports = { HEADER, getOrCreateRequestId };