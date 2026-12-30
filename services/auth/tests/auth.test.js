'use strict';

const request = require('supertest');
const pino = require('pino');
const { createApp, createPgPool, createRedis } = require('@seatsync/common');
const { buildAuth } = require('../src/app');

const config = {
  JWT_ACCESS_SECRET: 'test-secret-that-is-at-least-32-characters-long',
  JWT_ACCESS_TTL: '15m',
  REFRESH_TOKEN_TTL_DAYS: 7,
  BCRYPT_ROUNDS: 4, // fast hashing in tests only
  COOKIE_SECURE: false,
};
const logger = pino({ level: 'silent' });

let pg;
let redis;
let app;

beforeAll(async () => {
  pg = createPgPool({ connectionString: process.env.TEST_DATABASE_URL, max: 5 });
  // db 15 so tests never touch the blacklist your dev gateway reads
  redis = createRedis({ url: process.env.TEST_REDIS_URL || 'redis://localhost:6379/15' });
  const { routes } = await buildAuth({ pool: pg.pool, redis: redis.client, config, logger });
  app = createApp({ service: 'auth-test', logger, state: { shuttingDown: false }, routes });
});

beforeEach(async () => {
  await pg.pool.query('TRUNCATE users CASCADE');
  await redis.client.flushdb();
});

afterAll(async () => {
  await pg.close();
  await redis.close();
});

const user = { email: 'Asha@Example.com', password: 'supersecret1', name: 'Asha' };

function refreshCookie(res) {
  return res.headers['set-cookie'].find((c) => c.startsWith('refresh_token='));
}

describe('register', () => {
  it('creates a user, lowercases the email and sets an httpOnly refresh cookie', async () => {
    const res = await request(app).post('/auth/register').send(user);

    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ email: 'asha@example.com', role: 'user' });
    expect(res.body.user.password_hash).toBeUndefined();
    expect(res.body.accessToken).toEqual(expect.any(String));
    expect(refreshCookie(res)).toMatch(/HttpOnly/);
    expect(refreshCookie(res)).toMatch(/SameSite=Strict/);
  });

  it('rejects a duplicate email with 409', async () => {
    await request(app).post('/auth/register').send(user);
    const res = await request(app)
      .post('/auth/register')
      .send({ ...user, email: 'asha@example.com' });
    expect(res.status).toBe(409);
  });

  it('rejects bad input with field-level details', async () => {
    const res = await request(app).post('/auth/register').send({ email: 'x', password: 'short' });
    expect(res.status).toBe(422);
    const fields = res.body.error.details.map((d) => d.field);
    expect(fields).toEqual(expect.arrayContaining(['email', 'password', 'name']));
  });

  it('does not allow signing up as admin', async () => {
    const res = await request(app)
      .post('/auth/register')
      .send({ ...user, role: 'admin' });
    expect(res.status).toBe(422);
  });
});

describe('login and me', () => {
  beforeEach(() => request(app).post('/auth/register').send(user));

  it('returns the same error for wrong password and unknown email', async () => {
    const wrong = await request(app)
      .post('/auth/login')
      .send({ email: user.email, password: 'nope1234' });
    const unknown = await request(app)
      .post('/auth/login')
      .send({ email: 'ghost@x.com', password: 'nope1234' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.error.message).toBe(unknown.body.error.message);
  });

  it('returns the current user with a valid access token', async () => {
    const login = await request(app).post('/auth/login').send(user);
    const me = await request(app)
      .get('/auth/me')
      .set('authorization', `Bearer ${login.body.accessToken}`);
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe('asha@example.com');
  });

  it('rejects a missing or tampered token', async () => {
    expect((await request(app).get('/auth/me')).status).toBe(401);
    const login = await request(app).post('/auth/login').send(user);
    const tampered = login.body.accessToken.slice(0, -2) + 'xx';
    const res = await request(app).get('/auth/me').set('authorization', `Bearer ${tampered}`);
    expect(res.status).toBe(401);
  });
});

describe('refresh token rotation', () => {
  it('issues a new refresh token and invalidates the old one', async () => {
    const reg = await request(app).post('/auth/register').send(user);
    const first = refreshCookie(reg);

    const r1 = await request(app).post('/auth/refresh').set('cookie', first);
    expect(r1.status).toBe(200);
    const second = refreshCookie(r1);
    expect(second).not.toBe(first);

    // the new token works
    const r2 = await request(app).post('/auth/refresh').set('cookie', second);
    expect(r2.status).toBe(200);
  });

  it('revokes the whole family when an old token is reused', async () => {
    const reg = await request(app).post('/auth/register').send(user);
    const stolen = refreshCookie(reg);
    const r1 = await request(app).post('/auth/refresh').set('cookie', stolen);
    const legit = refreshCookie(r1);

    const reuse = await request(app).post('/auth/refresh').set('cookie', stolen);
    expect(reuse.status).toBe(401);
    expect(reuse.body.error.message).toMatch(/reuse/i);

    // the attacker's reuse also kills the latest token, forcing a fresh login
    const after = await request(app).post('/auth/refresh').set('cookie', legit);
    expect(after.status).toBe(401);
  });

  it('logout revokes the refresh token', async () => {
    const reg = await request(app).post('/auth/register').send(user);
    const cookie = refreshCookie(reg);
    expect((await request(app).post('/auth/logout').set('cookie', cookie)).status).toBe(204);
    expect((await request(app).post('/auth/refresh').set('cookie', cookie)).status).toBe(401);
  });
});

describe('access token blacklist', () => {
  it('rejects the old access token right after logout', async () => {
    const reg = await request(app).post('/auth/register').send(user);
    const bearer = `Bearer ${reg.body.accessToken}`;

    expect((await request(app).get('/auth/me').set('authorization', bearer)).status).toBe(200);

    const out = await request(app)
      .post('/auth/logout')
      .set('authorization', bearer)
      .set('cookie', refreshCookie(reg));
    expect(out.status).toBe(204);

    // same token, still inside its 15 minutes, now refused
    const me = await request(app).get('/auth/me').set('authorization', bearer);
    expect(me.status).toBe(401);
    expect(me.body.error.message).toBe('Token revoked');
  });

  it('stores the revoked jti with a TTL no longer than the token life', async () => {
    const reg = await request(app).post('/auth/register').send(user);
    await request(app).post('/auth/logout').set('authorization', `Bearer ${reg.body.accessToken}`);

    const [key] = await redis.client.keys('blacklist:*');
    const ttl = await redis.client.ttl(key);
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(15 * 60);
  });
});

describe('logout from all devices', () => {
  it('kills the access tokens of every device at once', async () => {
    await request(app).post('/auth/register').send(user);
    const laptop = await request(app).post('/auth/login').send(user);
    const phone = await request(app).post('/auth/login').send(user);

    const out = await request(app)
      .post('/auth/logout-all')
      .set('authorization', `Bearer ${laptop.body.accessToken}`);
    expect(out.status).toBe(204);

    for (const device of [laptop, phone]) {
      const me = await request(app)
        .get('/auth/me')
        .set('authorization', `Bearer ${device.body.accessToken}`);
      expect(me.status).toBe(401);
      expect(me.body.error.message).toBe('Token revoked');
    }
  });

  it('still lets the user log in again afterwards', async () => {
    await request(app).post('/auth/register').send(user);
    const laptop = await request(app).post('/auth/login').send(user);
    await request(app)
      .post('/auth/logout-all')
      .set('authorization', `Bearer ${laptop.body.accessToken}`);

    // iat has 1-second precision: a login in the same second as logout-all
    // would still count as "before", so wait for the next second
    await new Promise((r) => setTimeout(r, 1100));

    const again = await request(app).post('/auth/login').send(user);
    const me = await request(app)
      .get('/auth/me')
      .set('authorization', `Bearer ${again.body.accessToken}`);
    expect(me.status).toBe(200);
  });
});

describe('roles', () => {
  it('only an admin can change roles', async () => {
    const target = await request(app).post('/auth/register').send(user);
    const admin = await request(app)
      .post('/auth/register')
      .send({ email: 'boss@example.com', password: 'supersecret1', name: 'Boss' });

    const asUser = await request(app)
      .patch(`/auth/users/${admin.body.user.id}/role`)
      .set('authorization', `Bearer ${target.body.accessToken}`)
      .send({ role: 'admin' });
    expect(asUser.status).toBe(403);

    await pg.pool.query("UPDATE users SET role = 'admin' WHERE email = 'boss@example.com'");
    const login = await request(app)
      .post('/auth/login')
      .send({ email: 'boss@example.com', password: 'supersecret1' });

    const asAdmin = await request(app)
      .patch(`/auth/users/${target.body.user.id}/role`)
      .set('authorization', `Bearer ${login.body.accessToken}`)
      .send({ role: 'organizer' });
    expect(asAdmin.status).toBe(200);
    expect(asAdmin.body.user.role).toBe('organizer');
  });
});