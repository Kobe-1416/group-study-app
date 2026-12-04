import { test, describe, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { pool } from '../src/db.js';
import { resetDb } from './setup.js';
import { makeUser, makeUserAndGroup, joinGroup, makeSession } from './helpers.js';

describe('sessions', () => {
  beforeEach(resetDb);
  after(() => pool.end());

  test('create session auto-adds creator as participant', async () => {
    const { agent, groupId } = await makeUserAndGroup('a@test.com');
    const create = await agent.post(`/api/groups/${groupId}/sessions`).send({ title: 'Week 1' });
    assert.equal(create.status, 201);

    const parts = await agent.get(`/api/sessions/${create.body.session.id}/participants`);
    assert.equal(parts.body.participants.length, 1);
    assert.equal(parts.body.participants[0].display_name, 'Test User');
  });

  test('second group member can join active session', async () => {
    const { agent: owner, groupId, joinCode } = await makeUserAndGroup('o@test.com');
    const sessionId = await makeSession(owner, groupId);
    const member = await makeUser('m@test.com');
    await joinGroup(member, joinCode);

    const join = await member.post(`/api/sessions/${sessionId}/join`);
    assert.equal(join.status, 201);

    const parts = await owner.get(`/api/sessions/${sessionId}/participants`);
    assert.equal(parts.body.participants.length, 2);
  });

  test('leaving marks participant inactive', async () => {
    const { agent, groupId } = await makeUserAndGroup('a@test.com');
    const sessionId = await makeSession(agent, groupId);

    const leave = await agent.post(`/api/sessions/${sessionId}/leave`);
    assert.equal(leave.status, 200);

    const parts = await agent.get(`/api/sessions/${sessionId}/participants`);
    assert.equal(parts.body.participants.length, 0);
  });

  test('creator can end session', async () => {
    const { agent, groupId } = await makeUserAndGroup('a@test.com');
    const sessionId = await makeSession(agent, groupId);

    const end = await agent.post(`/api/sessions/${sessionId}/end`);
    assert.equal(end.status, 200);
    assert.equal(end.body.session.status, 'ended');
  });

  test('ordinary member cannot end another user\'s session', async () => {
    const { agent: owner, groupId, joinCode } = await makeUserAndGroup('o@test.com');
    const sessionId = await makeSession(owner, groupId);
    const member = await makeUser('m@test.com');
    await joinGroup(member, joinCode);

    const end = await member.post(`/api/sessions/${sessionId}/end`);
    assert.equal(end.status, 403);
  });

  test('joining an ended session returns 409', async () => {
    const { agent, groupId, joinCode } = await makeUserAndGroup('o@test.com');
    const sessionId = await makeSession(agent, groupId);
    await agent.post(`/api/sessions/${sessionId}/end`);

    const member = await makeUser('m@test.com');
    await joinGroup(member, joinCode);

    const join = await member.post(`/api/sessions/${sessionId}/join`);
    assert.equal(join.status, 409);
  });
});