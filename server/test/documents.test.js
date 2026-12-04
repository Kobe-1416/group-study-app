import { test, describe, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { pool } from '../src/db.js';
import { resetDb } from './setup.js';
import {
  makeUser, makeUserAndGroup, makePdfBuffer, uploadDoc, makeSession,
} from './helpers.js';

describe('documents', () => {
  beforeEach(resetDb);
  after(() => pool.end());

  test('uploading a PDF stores it and returns page count', async () => {
    const { agent, groupId } = await makeUserAndGroup('a@test.com');
    const buf = await makePdfBuffer(3);

    const res = await agent
      .post(`/api/groups/${groupId}/documents`)
      .field('title', 'Notes')
      .attach('file', buf, 'notes.pdf');

    assert.equal(res.status, 201);
    assert.equal(res.body.document.page_count, 3);
  });

  test('non-PDF payload is rejected (sniff)', async () => {
    const { agent, groupId } = await makeUserAndGroup('a@test.com');
    const res = await agent
      .post(`/api/groups/${groupId}/documents`)
      .field('title', 'Notes')
      .attach('file', Buffer.from('not a pdf'), 'notes.pdf');

    assert.equal(res.status, 400);
  });

  test('non-member cannot download document', async () => {
    const { agent, groupId } = await makeUserAndGroup('a@test.com');
    const docId = await uploadDoc(agent, groupId);

    const stranger = await makeUser('s@test.com');
    const res = await stranger.get(`/api/documents/${docId}/file`);
    assert.equal(res.status, 404);
  });

  test('cross-group attach is rejected', async () => {
    const { agent: a, groupId: g1 } = await makeUserAndGroup('a@test.com');
    const docId = await uploadDoc(a, g1);

    const { agent: b, groupId: g2 } = await makeUserAndGroup('b@test.com');
    const sessionId = await makeSession(b, g2);

    const res = await b.post(`/api/sessions/${sessionId}/documents/${docId}`);
    assert.equal(res.status, 404);
  });
});