const request = require('supertest');
const pino = require('pino');
const { createApp, ConflictError, asyncHandler } = require('../src');

const logger = pino({ level: 'silent' });

function buildApp(checks = {}, state = { shuttingDown: false }) {
  return createApp({
    service: 'test-svc',
    logger,
    state,
    checks,
    routes: (app) => {
      app.get('/taken', () => {
        throw new ConflictError('Seat A1 is already held', { seatId: 'A1' });
      });
      app.get(
        '/bug',
        asyncHandler(async () => {
          const x = undefined;
          return x.boom; // a bug, should come back as a plain 500
        })
      );
      app.post('/echo', (req, res) => res.json(req.body));
    },
  });
}

describe('error handling', () => {
  it('maps operational errors to their status and code', async () => {
    const res = await request(buildApp()).get('/taken');
    expect(res.status).toBe(409);
    expect(res.body.error).toMatchObject({ code: 'CONFLICT', details: { seatId: 'A1' } });
    expect(res.body.error.requestId).toBeDefined();
  });

  it('hides internals of programmer errors', async () => {
    const res = await request(buildApp()).get('/bug');
    expect(res.status).toBe(500);
    expect(res.body.error).toMatchObject({
      code: 'INTERNAL_ERROR',
      message: 'Something went wrong',
    });
    expect(JSON.stringify(res.body)).not.toMatch(/boom|TypeError/);
  });

  it('returns 404 JSON for unknown routes', async () => {
    const res = await request(buildApp()).get('/nope');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('returns 400 for malformed JSON', async () => {
    const res = await request(buildApp())
      .post('/echo')
      .set('content-type', 'application/json')
      .send('{"bad json');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('BAD_REQUEST');
  });

  it('reuses a valid incoming x-request-id and rejects junk ones', async () => {
    const ok = await request(buildApp()).get('/nope').set('x-request-id', 'abc12345-test');
    expect(ok.headers['x-request-id']).toBe('abc12345-test');
    const junk = await request(buildApp()).get('/nope').set('x-request-id', '<script>');
    expect(junk.headers['x-request-id']).not.toBe('<script>');
  });
});

describe('health checks', () => {
  it('liveness ignores dependencies', async () => {
    const app = buildApp({ db: () => Promise.reject(new Error('down')) });
    const res = await request(app).get('/health/live');
    expect(res.status).toBe(200);
  });

  it('readiness is 503 when a dependency is down', async () => {
    const app = buildApp({
      db: () => Promise.reject(new Error('ECONNREFUSED')),
      cache: async () => {},
    });
    const res = await request(app).get('/health/ready');
    expect(res.status).toBe(503);
    expect(res.body.dependencies.db.status).toBe('down');
    expect(res.body.dependencies.cache.status).toBe('up');
  });

  it('readiness is 503 while shutting down', async () => {
    const res = await request(buildApp({}, { shuttingDown: true })).get('/health/ready');
    expect(res.status).toBe(503);
    expect(res.body.status).toBe('shutting_down');
  });
});