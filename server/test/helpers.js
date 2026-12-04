import request, { agent } from 'supertest';
import { app } from '../src/app.js';
import { PDFDocument } from 'pdf-lib';

export const PASSWORD = 'SecretPass123!';

export async function makeUser(email, displayName = 'Test User') {
  const a = agent(app);
  await a.post('/api/auth/register').send({ displayName, email, password: PASSWORD });
  await a.post('/api/auth/login').send({ email, password: PASSWORD });
  return a;
}

export async function makeUserAndGroup(email, groupName = 'Study Group') {
  const a = await makeUser(email);
  const res = await a.post('/api/groups').send({ name: groupName });
  return { agent: a, groupId: res.body.group.id, joinCode: res.body.group.join_code };
}

export function joinGroup(agentInstance, joinCode) {
  return agentInstance.post('/api/groups/join').send({ joinCode });
}

export async function makeSession(ownerAgent, groupId, title = 'Session') {
  const res = await ownerAgent.post(`/api/groups/${groupId}/sessions`).send({ title });
  return res.body.session.id;
}

export async function makePdfBuffer(pages = 1) {
  const pdf = await PDFDocument.create();
  for (let i = 0; i < pages; i++) pdf.addPage();
  return Buffer.from(await pdf.save());
}

export async function uploadDoc(agentInstance, groupId, title = 'Notes', pages = 1) {
  const buf = await makePdfBuffer(pages);
  const res = await agentInstance
    .post(`/api/groups/${groupId}/documents`)
    .field('title', title)
    .attach('file', buf, `${title}.pdf`);
  return res.body.document.id;
}