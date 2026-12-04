import { test, describe, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { pool } from '../src/db.js';
import { resetDb } from './setup.js';
import {
  makeUser, makeUserAndGroup, joinGroup, uploadDoc, makeSession,
} from './helpers.js';

describe('messages', () => {
  beforeEach(resetDb);
  after(() => pool.end());

  test('chat message posted, enriched with author, listed', async () => {
    const { agent, groupId } = await makeUserAndGroup('a@test.com');
    const sessionId = await makeSession(agent, groupId);

    const post = await agent.post(`/api/sessions/${sessionId}/messages`).send({ kind: 'chat', body: 'hello' });
    assert.equal(post.status, 201);
    assert.equal(post.body.message.author_name, 'Test User');

    const list = await agent.get(`/api/sessions/${sessionId}/messages`);
    assert.equal(list.body.messages.length, 1);
    assert.equal(list.body.messages[0].body, 'hello');
  });

  test('question requires attached document', async () => {
    const { agent, groupId } = await makeUserAndGroup('a@test.com');
    const docId = await uploadDoc(agent, groupId);
    const sessionId = await makeSession(agent, groupId);
    // note: doc is uploaded but NOT attached

    const res = await agent.post(`/api/sessions/${sessionId}/messages`).send({
      kind: 'question', body: 'Why?', documentId: docId, pageNumber: 1,
    });
    assert.equal(res.status, 404);
  });

  test('answer must target a question, not a chat', async () => {
    const { agent, groupId } = await makeUserAndGroup('a@test.com');
    const sessionId = await makeSession(agent, groupId);

    const chat = await agent.post(`/api/sessions/${sessionId}/messages`).send({ kind: 'chat', body: 'hi' });
    const res = await agent.post(`/api/sessions/${sessionId}/messages`).send({
      kind: 'answer', body: 'x', replyToMessageId: chat.body.message.id,
    });
    assert.equal(res.status, 400);
  });

  test('non-participant cannot post', async () => {
    const { agent: owner, groupId, joinCode } = await makeUserAndGroup('o@test.com');
    const sessionId = await makeSession(owner, groupId);
    const member = await makeUser('m@test.com');
    await joinGroup(member, joinCode);

    const res = await member.post(`/api/sessions/${sessionId}/messages`).send({ kind: 'chat', body: 'hi' });
    assert.equal(res.status, 403);
  });

  test('cursor pagination has no overlap', async () => {
    const { agent, groupId } = await makeUserAndGroup('a@test.com');
    const sessionId = await makeSession(agent, groupId);

    for (let i = 0; i < 5; i++) {
      await agent.post(`/api/sessions/${sessionId}/messages`).send({ kind: 'chat', body: `m${i}` });
    }

    const page1 = await agent.get(`/api/sessions/${sessionId}/messages?limit=2`);
    assert.equal(page1.body.messages.length, 2);
    assert.ok(page1.body.nextCursor);

    const page2 = await agent.get(`/api/sessions/${sessionId}/messages?limit=2&before=${page1.body.nextCursor}`);
    const ids1 = new Set(page1.body.messages.map((m) => m.id));
    assert.equal(page2.body.messages.filter((m) => ids1.has(m.id)).length, 0);
  });
});