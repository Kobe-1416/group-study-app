import { pool } from '../../db.js';
import { save, remove } from '../../storage.js';
import { PDFDocument } from 'pdf-lib';

async function countPdfPages(buffer) {
  try {
    const pdf = await PDFDocument.load(buffer, { ignoreEncryption: true });
    return pdf.getPageCount();
  } catch {
    return null;
  }
}

export async function createDocument({
  groupId, userId, title, originalFilename, fileSizeBytes, fileBuffer,
}) {
  const storageKey = await save(fileBuffer);
  const pageCount = await countPdfPages(fileBuffer);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const result = await client.query(
      `INSERT INTO documents
        (group_id, uploaded_by, title, original_filename,
          storage_key, mime_type, file_size_bytes, page_count)
      VALUES ($1, $2, $3, $4, $5, 'application/pdf', $6, $7)
      RETURNING id, group_id, uploaded_by, title, original_filename,
                storage_key, mime_type, file_size_bytes, page_count, uploaded_at`,
      [groupId, userId, title, originalFilename, storageKey, fileSizeBytes, pageCount]
    );

    await client.query('COMMIT');
    return result.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    await remove(storageKey);
    throw error;
  } finally {
    client.release();
  }
}

export async function getDocumentForDownload(documentId, userId) {
  const result = await pool.query(
    `SELECT d.id, d.storage_key, d.original_filename, d.mime_type
     FROM documents d
     JOIN group_members gm
       ON gm.group_id = d.group_id AND gm.user_id = $2
     WHERE d.id = $1`,
    [documentId, userId]
  );
  return result.rows[0] ?? null;
}

export async function listGroupDocuments(groupId) {
  const result = await pool.query(
    `SELECT
       d.id, d.title, d.original_filename, d.mime_type,
       d.file_size_bytes, d.page_count, d.uploaded_at,
       u.id AS uploaded_by_id,
       u.display_name AS uploaded_by_name
     FROM documents d
     JOIN users u ON u.id = d.uploaded_by
     WHERE d.group_id = $1
     ORDER BY d.uploaded_at DESC`,
    [groupId]
  );
  return result.rows;
}

export async function attachDocumentToSession(sessionId, documentId, userId) {
  const check = await pool.query(
    `SELECT
       (gm.user_id IS NOT NULL) AS is_member
     FROM study_sessions s
     JOIN documents d ON d.group_id = s.group_id
     LEFT JOIN group_members gm
       ON gm.group_id = s.group_id AND gm.user_id = $3
     WHERE s.id = $1 AND d.id = $2`,
    [sessionId, documentId, userId]
  );

  if (check.rows.length === 0) return { status: 'not_found' };
  if (!check.rows[0].is_member) return { status: 'forbidden' };

  const result = await pool.query(
    `INSERT INTO session_documents (session_id, document_id)
     VALUES ($1, $2)
     ON CONFLICT (session_id, document_id) DO NOTHING
     RETURNING session_id, document_id, added_at`,
    [sessionId, documentId]
  );

  if (result.rows.length === 0) return { status: 'already_attached' };
  return { status: 'attached', link: result.rows[0] };
}

export async function listSessionDocuments(sessionId, userId) {
  const access = await pool.query(
    `SELECT 1 FROM study_sessions s
     JOIN group_members gm ON gm.group_id = s.group_id AND gm.user_id = $2
     WHERE s.id = $1`,
    [sessionId, userId]
  );
  if (access.rows.length === 0) return { status: 'not_found' };

  const result = await pool.query(
    `SELECT d.id, d.title, d.original_filename, d.mime_type,
            d.file_size_bytes, d.page_count, d.uploaded_at,
            u.id AS uploaded_by_id,
            u.display_name AS uploaded_by_name,
            sd.added_at
     FROM session_documents sd
     JOIN documents d ON d.id = sd.document_id
     JOIN users u ON u.id = d.uploaded_by
     WHERE sd.session_id = $1
     ORDER BY sd.added_at DESC`,
    [sessionId]
  );
  return { status: 'ok', documents: result.rows };
}

export async function detachDocumentFromSession(sessionId, documentId, userId) {
  const access = await pool.query(
    `SELECT 1 FROM study_sessions s
     JOIN group_members gm ON gm.group_id = s.group_id AND gm.user_id = $2
     WHERE s.id = $1`,
    [sessionId, userId]
  );
  if (access.rows.length === 0) return { status: 'not_found' };

  const result = await pool.query(
    `DELETE FROM session_documents
     WHERE session_id = $1 AND document_id = $2
     RETURNING session_id, document_id`,
    [sessionId, documentId]
  );
  if (result.rows.length === 0) return { status: 'not_attached' };
  return { status: 'detached' };
}