'use strict';

const { createProxyMiddleware } = require('http-proxy-middleware');

// Forwards matching requests to one service, path unchanged:
// GET /auth/me on the gateway -> GET http://auth:4001/auth/me
function createServiceProxy({ prefix, target, timeoutMs, logger }) {
  return createProxyMiddleware({
    target,
    // exact segment match: /auth and /auth/me, but not /authors
    pathFilter: (path) => path === prefix || path.startsWith(`${prefix}/`),
    changeOrigin: true,
    xfwd: true, // adds X-Forwarded-For/Proto so the service sees the real client
    proxyTimeout: timeoutMs, // service took too long
    timeout: timeoutMs, // client connection idle too long
    on: {
      proxyReq(proxyReq, req) {
        // same id in gateway and service logs = one request traced end to end
        proxyReq.setHeader('x-request-id', req.id);
      },
      error(err, req, res) {
        (req.log || logger).error({ err: err.message, target }, 'upstream request failed');
        if (res.headersSent) return res.end();
        res.status(502).json({
          error: {
            code: 'BAD_GATEWAY',
            message: `${prefix.slice(1)} service is unavailable, try again shortly`,
            requestId: req.id,
          },
        });
      },
    },
  });
}

module.exports = { createServiceProxy };