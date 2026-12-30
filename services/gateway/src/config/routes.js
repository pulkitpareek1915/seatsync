'use strict';

// One line per backend service. The gateway only decides "who may pass and
// where to send it". Business rules (e.g. only organizers create events)
// stay inside each service.
//   auth: 'required' -> no valid token, no entry (401 at the edge)
//         'optional' -> public, but if a token is sent it must be valid
module.exports = (config) => [
  { prefix: '/auth', target: config.AUTH_SERVICE_URL, auth: 'optional' },
  { prefix: '/events', target: config.EVENT_SERVICE_URL, auth: 'optional' },
  { prefix: '/venues', target: config.EVENT_SERVICE_URL, auth: 'optional' },
  { prefix: '/shows', target: config.EVENT_SERVICE_URL, auth: 'optional' },
  { prefix: '/bookings', target: config.BOOKING_SERVICE_URL, auth: 'required' },
  { prefix: '/payments', target: config.PAYMENT_SERVICE_URL, auth: 'required' },
];