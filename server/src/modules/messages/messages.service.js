import { pool } from '../../db.js';

async function isGroupMember(sessionId, userId) {
  const r = await pool.query(
    `SELECT 1 FROM study_sessions s
     JOIN group_members gm ON gm.group_id = s.group_id
     WHERE s.id = $1 AND gm.user_id = $2`,
    [sessionId, userId]
  );
  return r.rows.length > 0;
}

export async function postMessage(sessionId, userId, body) {
  if (!(await isGroupMember(sessionId, userId))) return { status: 'not_found' };

  const p = await pool.query(
    `SELECT left_at FROM session_participants
     WHERE session_id = $1 AND user_id = $2`,
    [sessionId, userId]
  );
  if (p.rows.length === 0 || p.rows[0].left_at !== null) {
    return { status: 'not_participating' };
  }

  const r = await pool.query(
    `INSERT INTO messages (session_id, author_id, kind, body)
     VALUES ($1, $2, 'chat', $3)
     RETURNING id, session_id, author_id, kind, body, created_at`,
    [sessionId, userId, body]
  );
  return { status: 'ok', message: r.rows[0] };
}

export async function getMessages(sessionId, userId, limit, before) {
  if (!(await isGroupMember(sessionId, userId))) return { status: 'not_found' };

  let cursorCreatedAt = null;
  let cursorId = null;
  if (before) {
    const c = await pool.query(
      `SELECT created_at, id FROM messages
       WHERE session_id = $1 AND id = $2`,
      [sessionId, before]
    );
    if (c.rows.length === 0) return { status: 'invalid_cursor' };
    cursorCreatedAt = c.rows[0].created_at;
    cursorId = c.rows[0].id;
  }

  const r = await pool.query(
    `SELECT m.id, m.session_id, m.author_id,
            u.display_name AS author_name,
            m.kind, m.body, m.created_at
     FROM messages m
     JOIN users u ON u.id = m.author_id
     WHERE m.session_id = $1
       AND (
         $2::timestamptz IS NULL
         OR (m.created_at, m.id) < ($2::timestamptz, $3::uuid)
       )
     ORDER BY m.created_at DESC, m.id DESC
     LIMIT $4`,
    [sessionId, cursorCreatedAt, cursorId, limit]
  );

  const messages = r.rows;
  const nextCursor =
    messages.length === limit ? messages[messages.length - 1].id : null;

  return { status: 'ok', messages, nextCursor };
}