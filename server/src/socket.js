import { Server } from 'socket.io';
import { pool } from './db.js';
import { resolveSessionUser } from './session.js';

let io = null;
const sessionRoom = (id) => `session:${id}`;
const userRoom = (id) => `user:${id}`;
const groupRoom = (id) => `group:${id}`;

export function initSocket(httpServer) {
  io = new Server(httpServer, {
    cors: {
      origin: [
        'https://academic-warriors-seven.vercel.app',
      ],
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const resolved = await resolveSessionUser(socket.handshake.headers.cookie || '');
      if (!resolved) return next(new Error('unauthorized'));
      socket.data.userId = resolved.user.id;
      next();
    } catch (e) { next(e); }
  });

  io.on('connection', (socket) => {
    const userId = socket.data.userId;
    socket.join(userRoom(userId));

    socket.on('session:join', async (sessionId, ack) => {
      try {
        const status = await validateJoin(sessionId, userId);
        if (status !== 'ok') return ack?.({ error: status });
        await socket.join(sessionRoom(sessionId));
        ack?.({ ok: true });
      } catch { ack?.({ error: 'server_error' }); }
    });

    socket.on('session:leave', async (sessionId, ack) => {
      await socket.leave(sessionRoom(sessionId));
      ack?.({ ok: true });
    });

    socket.on('group:join', async (groupId, ack) => {
      try {
        const r = await pool.query(
          `SELECT 1 FROM group_members WHERE group_id = $1 AND user_id = $2`,
          [groupId, userId]
        );
        if (r.rows.length === 0) return ack?.({ error: 'forbidden' });
        await socket.join(groupRoom(groupId));
        ack?.({ ok: true });
      } catch { ack?.({ error: 'server_error' }); }
    });

    socket.on('group:leave', async (groupId, ack) => {
      await socket.leave(groupRoom(groupId));
      ack?.({ ok: true });
    });
  });

  return io;
}

async function validateJoin(sessionId, userId) {
  const r = await pool.query(
    `SELECT s.status, sp.user_id AS participant_id, sp.left_at,
            EXISTS (SELECT 1 FROM group_members gm
                    WHERE gm.group_id = s.group_id AND gm.user_id = $2) AS is_member
     FROM study_sessions s
     LEFT JOIN session_participants sp ON sp.session_id = s.id AND sp.user_id = $2
     WHERE s.id = $1`,
    [sessionId, userId]
  );
  if (r.rows.length === 0) return 'not_found';
  const row = r.rows[0];
  if (!row.is_member) return 'forbidden';
  if (row.status !== 'active') return 'session_not_active';
  if (!row.participant_id || row.left_at !== null) return 'not_participating';
  return 'ok';
}

export function emitMessage(sessionId, message) {
  io?.to(sessionRoom(sessionId)).emit('message:created', { message });
}

export function emitProgress(sessionId, payload) {
  io?.to(sessionRoom(sessionId)).emit('progress:updated', payload);
}

export function emitParticipantUpdate(sessionId, groupId, payload) {
  io?.to(sessionRoom(sessionId)).to(groupRoom(groupId)).emit('session:participant_update', {
    sessionId,
    groupId,
    ...payload,
  });
}

export function emitDocumentUpdate(sessionId, payload) {
  io?.to(sessionRoom(sessionId)).emit('session:document_update', {
    sessionId,
    ...payload,
  });
}

export function emitSessionCreated(groupId, session) {
  io?.to(groupRoom(groupId)).emit('group:session_created', { groupId, session });
}

export function emitDocumentUploaded(groupId, document) {
  io?.to(groupRoom(groupId)).emit('group:document_uploaded', { groupId, document });
}

export function emitMemberJoined(groupId, member) {
  io?.to(groupRoom(groupId)).emit('group:member_joined', { groupId, member });
}

export function kickUser(sessionId, userId) {
  if (!io) return;
  const sockets = io.sockets.adapter.rooms.get(userRoom(userId));
  if (sockets) {
    for (const sid of sockets) io.sockets.sockets.get(sid)?.leave(sessionRoom(sessionId));
  }
  io.to(userRoom(userId)).emit('session:left', { sessionId });
}

export function endRoom(sessionId, groupId) {
  if (!io) return;
  if (groupId) {
    io.to(sessionRoom(sessionId)).to(groupRoom(groupId))
      .emit('session:ended', { sessionId, groupId });
  } else {
    io.to(sessionRoom(sessionId)).emit('session:ended', { sessionId });
  }
  io.in(sessionRoom(sessionId)).socketsLeave(sessionRoom(sessionId));
}