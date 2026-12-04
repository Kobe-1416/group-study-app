import { test, describe, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app } from '../src/app.js';
import { resetDb } from './setup.js';
import { pool } from '../src/db.js';
import { agent } from 'supertest';

describe('auth', () => {
  beforeEach(resetDb);
  after(() => pool.end());   // close the pool so the test process exits

  test('registers a new user', async () => {
    // ARRANGE: (nothing — the endpoint creates the state)
    // ACT:
    const res = await request(app)
      .post('/api/auth/register')
      .send({ displayName: 'Test', email: 'a@b.com', password: 'SecretPass123!' });

    // ASSERT:
    assert.equal(res.status, 201);
    assert.equal(res.body.user.email, 'a@b.com');
    assert.equal(res.body.user.password_hash, undefined); // never leak the hash
  });

  test('registering the same email twice returns 409', async () => {

    const payload = { displayName: 'Test1', email: 'a1@b.com', password: 'SecretPass123' };

    const res = await request(app)
    .post('/api/auth/register')
    .send(payload);
    assert.equal(res.status, 201);

    const res1 = await request(app)
    .post('/api/auth/register')
    .send(payload);

    assert.equal(res1.status, 409);
    assert.equal(res1.body.error, 'Email already registered');
  });

  test('login + me: authenticated after login', async () => {
    const payload = { displayName: 'Test', email: 'x@y.com', password: 'SecretPass123!' };

    // ARRANGE: register a user (fresh DB per beforeEach)
    const reg = await request(app).post('/api/auth/register').send(payload);
    assert.equal(reg.status, 201);

    // ACT: login via agent (cookie jar)
    const a = agent(app);
    const login = await a.post('/api/auth/login').send({
        email: payload.email,
        password: payload.password,
    });
    assert.equal(login.status, 200);

    // ACT: call /me via the same agent — cookie flows automatically
    const me = await a.get('/api/auth/me');

    // ASSERT
    assert.equal(me.status, 200);
    assert.equal(me.body.user.email, payload.email);
    });

    test('me without login returns 401', async () => {
    const me = await request(app).get('/api/auth/me');
    assert.equal(me.status, 401);
    });
});