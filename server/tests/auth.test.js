import { before, after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';

import { ensureTestDatabase, getApp, getPrisma, resetDatabase, createTestUser } from './helpers/test-app.js';

let app;
let prisma;

before(async () => {
  await ensureTestDatabase();
  app = await getApp();
  prisma = await getPrisma();
  await resetDatabase();
});

after(async () => {
  await prisma.$disconnect();
});

describe('Auth API', () => {
  it('registers a new user and returns a JWT', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Alice', email: 'alice@test.com', password: 'Password1' });

    assert.equal(res.status, 201);
    assert.ok(res.body.token);
    assert.equal(res.body.user.email, 'alice@test.com');
    assert.equal(res.body.user.role, 'USER');
    assert.equal(res.body.user.passwordHash, undefined);
  });

  it('rejects duplicate email registration', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Alice Clone', email: 'alice@test.com', password: 'Password1' });

    assert.equal(res.status, 409);
  });

  it('rejects invalid registration payloads', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'A', email: 'not-an-email', password: 'short' });

    assert.equal(res.status, 400);
    assert.ok(Array.isArray(res.body.details));
  });

  it('logs in with valid credentials', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ name: 'Bob', email: 'bob@test.com', password: 'Password1' });

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'bob@test.com', password: 'Password1' });

    assert.equal(res.status, 200);
    assert.ok(res.body.token);
    assert.equal(res.body.user.email, 'bob@test.com');
  });

  it('rejects wrong password', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'bob@test.com', password: 'WrongPass1' });

    assert.equal(res.status, 401);
  });

  it('rejects unknown email', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ghost@test.com', password: 'Password1' });

    assert.equal(res.status, 401);
  });

  it('GET /me returns the current user with a valid token', async () => {
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: 'bob@test.com', password: 'Password1' });

    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${login.body.token}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.user.email, 'bob@test.com');
  });

  it('GET /me without token returns 401', async () => {
    const res = await request(app).get('/api/auth/me');
    assert.equal(res.status, 401);
  });
});
