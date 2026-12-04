import { test, describe, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { pool } from '../src/db.js';
import { resetDb } from './setup.js';
import {
  makeUser, makeUserAndGroup, joinGroup, uploadDoc, makeSession,
} from './helpers.js';

describe('progress', () => {
  beforeEach(resetDb);
  after(() => pool.end());

  test('furthest_page never regresses; out-of-range rejected', async () => {
    const { agent, groupId } = await makeUserAndGroup('a@test.com');
    const docId = await uploadDoc(agent, groupId, 'Notes', 5);
    const sessionId = await makeSession(agent, groupId);
    await agent.post(`/api/sessions/${sessionId}/documents/${docId}`);

    const p1 = await agent.put(`/api/sessions/${sessionId}/documents/${docId}/progress`).send({ currentPage: 2 });
    assert.equal(p1.body.progress.current_page, 2);
    assert.equal(p1.body.progress.furthest_page, 2);

    const p2 = await agent.put(`/api/sessions/${sessionId}/documents/${docId}/progress`).send({ currentPage: 1 });
    assert.equal(p2.body.progress.current_page, 1);
    assert.equal(p2.body.progress.furthest_page, 2);

    const p3 = await agent.put(`/api/sessions/${sessionId}/documents/${docId}/progress`).send({ currentPage: 6 });
    assert.equal(p3.status, 400);
  });

  test('non-participant cannot update progress', async () => {
    const { agent: owner, groupId, joinCode } = await makeUserAndGroup('o@test.com');
    const docId = await uploadDoc(owner, groupId);
    const sessionId = await makeSession(owner, groupId);
    await owner.post(`/api/sessions/${sessionId}/documents/${docId}`);

    const member = await makeUser('m@test.com');
    await joinGroup(member, joinCode);

    const res = await member
      .put(`/api/sessions/${sessionId}/documents/${docId}/progress`)
      .send({ currentPage: 1 });
    assert.equal(res.status, 403);
  });
});