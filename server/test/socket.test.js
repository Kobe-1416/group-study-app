import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import request from 'supertest';
import { io as ioc } from 'socket.io-client';
import { app } from '../src/app.js';
import { pool } from '../src/db.js';
import { initSocket } from '../src/socket.js';
import { resetDb } from './setup.js';
import { PASSWORD } from './helpers.js';

let server, port;

before(async () => {
  server = createServer(app);
  initSocket(server);
  await new Promise((r) => server.listen(0, r));
  port = server.address().port;
});

after(async () => {
  await new Promise((r) => server.close(r));
  await pool.end();
});

async function signupAndLogin(email) {
  const user = { displayName: 'Test User', email, password: PASSWORD };
  await request(app).post('/api/auth/register').send(user);
  const login = await request(app).post('/api/auth/login').send({ email, password: PASSWORD });
  return login.headers['set-cookie'][0].split(';')[0];
}

describe('socket', () => {
  beforeEach(resetDb);

  test('message:created broadcast reaches session room', async () => {
    const cookie = await signupAndLogin('a@test.com');

    const grp = await request(app).post('/api/groups').set('Cookie', cookie).send({ name: 'Group' });
    const groupId = grp.body.group.id;
    const sess = await request(app)
    .post(`/api/groups/${groupId}/sessions`)
    .set('Cookie', cookie)
    .send({ title: 'Session' });
    const sessionId = sess.body.session.id;

    const socket = ioc(`http://localhost:${port}`, {
      extraHeaders: { Cookie: cookie },
      transports: ['websocket'],
    });

    await new Promise((res, rej) => {
      socket.once('connect', res);
      socket.once('connect_error', rej);
    });

    const ack = await new Promise((r) => socket.emit('session:join', sessionId, r));
    assert.deepEqual(ack, { ok: true });

    const msgPromise = new Promise((r) => socket.once('message:created', r));

    await request(app)
      .post(`/api/sessions/${sessionId}/messages`)
      .set('Cookie', cookie)
      .send({ kind: 'chat', body: 'hello world' });

    const received = await msgPromise;
    assert.equal(received.message.body, 'hello world');
    assert.equal(received.message.author_name, 'Test User');

    socket.disconnect();
  });

  test('handshake without cookie is rejected', async () => {
    const socket = ioc(`http://localhost:${port}`, {
      transports: ['websocket'],
      reconnection: false,
    });
    const err = await new Promise((r) => socket.once('connect_error', r));
    assert.match(err.message, /unauthorized/);
    socket.disconnect();
  });
});