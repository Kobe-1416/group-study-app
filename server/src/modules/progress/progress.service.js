import { pool } from '../../db.js';

async function checkAccess(sessionId, documentId, userId) {
  const session = await pool.query(
    `SELECT 1 FROM study_sessions s
     JOIN group_members gm ON gm.group_id = s.group_id
     WHERE s.id = $1 AND gm.user_id = $2`,
    [sessionId, userId]
  );
  if (session.rows.length === 0) return 'not_found';

  const attachment = await pool.query(
    `SELECT 1 FROM session_documents
     WHERE session_id = $1 AND document_id = $2`,
    [sessionId, documentId]
  );
  if (attachment.rows.length === 0) return 'document_not_attached';

  return 'ok';
}

export async function upsertProgress(sessionId, documentId, userId, currentPage) {
  const access = await checkAccess(sessionId, documentId, userId);
  if (access !== 'ok') return { status: access };

  const participation = await pool.query(
    `SELECT left_at FROM session_participants
     WHERE session_id = $1 AND user_id = $2`,
    [sessionId, userId]
  );
  if (participation.rows.length === 0 || participation.rows[0].left_at !== null) {
    return { status: 'not_participating' };
  }

  if (currentPage > 0) {
    const doc = await pool.query(
      `SELECT page_count FROM documents WHERE id = $1`,
      [documentId]
    );
    const max = doc.rows[0]?.page_count;
    if (max != null && currentPage > max) return { status: 'page_out_of_range' };
  }

  const result = await pool.query(
    `INSERT INTO reading_progress
       (session_id, document_id, user_id, current_page, furthest_page)
     VALUES ($1, $2, $3, $4, $4)
     ON CONFLICT (session_id, document_id, user_id)
     DO UPDATE SET
       current_page   = EXCLUDED.current_page,
       furthest_page  = GREATEST(reading_progress.furthest_page, EXCLUDED.furthest_page),
       updated_at     = now()
     RETURNING *`,
    [sessionId, documentId, userId, currentPage]
  );
  return { status: 'ok', progress: result.rows[0] };
}

export async function getMyProgress(sessionId, documentId, userId) {
  const access = await checkAccess(sessionId, documentId, userId);
  if (access !== 'ok') return { status: access };

  const result = await pool.query(
    `SELECT * FROM reading_progress
     WHERE session_id = $1 AND document_id = $2 AND user_id = $3`,
    [sessionId, documentId, userId]
  );
  return { status: 'ok', progress: result.rows[0] ?? null };
}

export async function getAllProgress(sessionId, documentId, userId) {
  const access = await checkAccess(sessionId, documentId, userId);
  if (access !== 'ok') return { status: access };

  const result = await pool.query(
    `SELECT rp.user_id, u.display_name,
            rp.current_page, rp.furthest_page, rp.updated_at
     FROM reading_progress rp
     JOIN users u ON u.id = rp.user_id
     WHERE rp.session_id = $1 AND rp.document_id = $2
     ORDER BY rp.furthest_page DESC, rp.updated_at DESC`,
    [sessionId, documentId]
  );
  return { status: 'ok', progress: result.rows };
}