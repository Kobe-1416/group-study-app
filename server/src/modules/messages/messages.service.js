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

export async function postMessage(sessionId, userId, data) {
  if (!(await isGroupMember(sessionId, userId))) return { status: 'not_found' };

  const p = await pool.query(
    `SELECT left_at FROM session_participants
     WHERE session_id = $1 AND user_id = $2`,
    [sessionId, userId]
  );
  if (p.rows.length === 0 || p.rows[0].left_at !== null) {
    return { status: 'not_participating' };
  }

  if (data.kind === 'question') {
    const attached = await pool.query(
      `SELECT 1 FROM session_documents
       WHERE session_id = $1 AND document_id = $2`,
      [sessionId, data.documentId]
    );
    if (attached.rows.length === 0) return { status: 'document_not_attached' };

    const r = await pool.query(
      `INSERT INTO messages
         (session_id, author_id, kind, body, document_id, page_number)
       VALUES ($1, $2, 'question', $3, $4, $5)
       RETURNING id, session_id, author_id, kind, body,
                 document_id, page_number, reply_to_message_id, created_at`,
      [sessionId, userId, data.body, data.documentId, data.pageNumber]
    );
    return { status: 'ok', message: r.rows[0] };
  }

  if (data.kind === 'answer') {
    const parent = await pool.query(
      `SELECT kind FROM messages WHERE session_id = $1 AND id = $2`,
      [sessionId, data.replyToMessageId]
    );
    if (parent.rows.length === 0) return { status: 'parent_not_found' };
    if (parent.rows[0].kind !== 'question') return { status: 'parent_not_question' };

    const r = await pool.query(
      `INSERT INTO messages
         (session_id, author_id, kind, body, reply_to_message_id)
       VALUES ($1, $2, 'answer', $3, $4)
       RETURNING id, session_id, author_id, kind, body,
                 document_id, page_number, reply_to_message_id, created_at`,
      [sessionId, userId, data.body, data.replyToMessageId]
    );
    return { status: 'ok', message: r.rows[0] };
  }

  const r = await pool.query(
    `INSERT INTO messages (session_id, author_id, kind, body)
     VALUES ($1, $2, 'chat', $3)
     RETURNING id, session_id, author_id, kind, body,
               document_id, page_number, reply_to_message_id, created_at`,
    [sessionId, userId, data.body]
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
          m.kind, m.body, m.document_id, m.page_number,
          m.reply_to_message_id, m.created_at,
          d.title AS document_title
   FROM messages m
   JOIN users u ON u.id = m.author_id
   LEFT JOIN documents d ON d.id = m.document_id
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