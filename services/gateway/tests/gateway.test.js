'use strict';

const express = require('express');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const pino = require('pino');
const crypto = require('crypto');
const {
  createApp,
  createRedis,
  createTokenBlacklist,
  JWT_ISSUER,
  JWT_AUDIENCE,
} = require('@seatsync/common');
const { buildGateway } = require('../src/app');

const SECRET = 'test-secret-that-is-at-least-32-characters-long';
const logger = pino({ level: 'silent' });

let redis;
let upstream;
let upstreamUrl;
let app;

// A fake "service" that echoes what it received, so we can see what the gateway forwarded.
function startUpstream() {
  const svc = express();
  svc.use(express.json());
  svc.all('*', (req, res) =>
    res.json({
      method: req.method,
      path: req.originalUrl,
      body: req.body,
      requestId: req.get('x-request-id'),
      authorization: req.get('authorization') || null,
    })
  );
  return new Promise((resolve) => {
    const server = svc.listen(0, () => resolve(server));
  });
}

function sign(payload = {}, opts = {}) {
  return jwt.sign({ role: 'user', ...payload }, SECRET, {
    subject: 'user-1',
    expiresIn: '15m',
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
    jwtid: crypto.randomUUID(),
    ...opts,
  });
}

function buildApp(overrides = {}) {
  const config = {
    JWT_ACCESS_SECRET: SECRET,
    AUTH_SERVICE_URL: upstreamUrl,
    EVENT_SERVICE_URL: upstreamUrl,
    BOOKING_SERVICE_URL: upstreamUrl,
    // nothing listens on port 1, so this one is "down"
    PAYMENT_SERVICE_URL: 'http://127.0.0.1:1',
    PROXY_TIMEOUT_MS: 2000,
    CORS_ORIGINS: ['http://localhost:5173'],
    RATE_LIMIT_WINDOW_MS: 60000,
    RATE_LIMIT_MAX: 100,
    AUTH_RATE_LIMIT_MAX: 3,
    ...overrides,
  };
  const { routes, jsonBody } = buildGateway({ config, redis: redis.client, logger });
  return createApp({
    service: 'gateway-test',
    logger,
    state: { shuttingDown: false },
    routes,
    jsonBody,
  });
}

beforeAll(async () => {
  redis = createRedis({ url: process.env.TEST_REDIS_URL || 'redis://localhost:6379/15' });
  upstream = await startUpstream();
  upstreamUrl = `http://127.0.0.1:${upstream.address().port}`;
});

beforeEach(async () => {
  await redis.client.flushdb();
  app = buildApp();
});

afterAll(async () => {
  await redis.close();
  await new Promise((r) => upstream.close(r));
});

describe('routing', () => {
  it('forwards path, body and request id to the right service', async () => {
    const res = await request(app)
      .post('/auth/login')
      .set('x-request-id', 'trace-me-123')
      .send({ email: 'a@b.com', password: 'x' });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      method: 'POST',
      path: '/auth/login',
      body: { email: 'a@b.com', password: 'x' },
      requestId: 'trace-me-123',
    });
  });

  it('returns 502 when a service is down', async () => {
    const res = await request(app).get('/payments/123').set('authorization', `Bearer ${sign()}`);
    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe('BAD_GATEWAY');
  });

  it('returns 404 for unknown paths without calling any service', async () => {
    expect((await request(app).get('/nope')).status).toBe(404);
  });
});

describe('auth at the edge', () => {
  it('blocks protected routes without a token', async () => {
    const res = await request(app).get('/bookings');
    expect(res.status).toBe(401);
  });

  it('lets public routes through without a token', async () => {
    expect((await request(app).get('/events')).status).toBe(200);
  });

  it('rejects a bad token even on public routes', async () => {
    const res = await request(app).get('/events').set('authorization', 'Bearer not.a.jwt');
    expect(res.status).toBe(401);
  });

  it('passes a valid token through to the service', async () => {
    const token = sign();
    const res = await request(app).get('/bookings').set('authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.authorization).toBe(`Bearer ${token}`);
  });

  it('rejects a blacklisted token immediately', async () => {
    const token = sign();
    const { jti, exp } = jwt.decode(token);
    await createTokenBlacklist(redis.client).revoke(jti, exp);

    const res = await request(app).get('/bookings').set('authorization', `Bearer ${token}`);
    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe('Token revoked');
  });
});

describe('rate limiting', () => {
  it('returns 429 with Retry-After once the auth limit is used up', async () => {
    const statuses = [];
    for (let i = 0; i < 4; i++) {
      statuses.push((await request(app).post('/auth/login').send({})).status);
    }
    expect(statuses).toEqual([200, 200, 200, 429]);

    const blocked = await request(app).post('/auth/login').send({});
    expect(blocked.headers['retry-after']).toBeDefined();
    expect(blocked.headers['ratelimit-remaining']).toBe('0');
  });

  it('counts each client IP separately', async () => {
    for (let i = 0; i < 3; i++) {
      await request(app).post('/auth/login').set('x-forwarded-for', '1.1.1.1').send({});
    }
    const other = await request(app).post('/auth/login').set('x-forwarded-for', '2.2.2.2').send({});
    expect(other.status).toBe(200);
  });

  it('shares the count across gateway replicas (same Redis)', async () => {
    const replicaB = buildApp();
    await request(app).post('/auth/login').send({});
    await request(replicaB).post('/auth/login').send({});
    await request(app).post('/auth/login').send({});
    expect((await request(replicaB).post('/auth/login').send({})).status).toBe(429);
  });
});

describe('security headers', () => {
  it('sets helmet headers and allows only known origins', async () => {
    const ok = await request(app).get('/events').set('origin', 'http://localhost:5173');
    expect(ok.headers['x-content-type-options']).toBe('nosniff');
    expect(ok.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(ok.headers['access-control-allow-credentials']).toBe('true');

    const evil = await request(app).get('/events').set('origin', 'https://evil.example');
    expect(evil.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('serves the API docs', async () => {
    const res = await request(app).get('/docs/openapi.json');
    expect(res.status).toBe(200);
    expect(res.body.paths['/auth/login']).toBeDefined();
  });
});