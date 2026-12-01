import { pool } from '../../db.js';
import { save, remove } from '../../storage.js';

export async function createDocument({
  groupId, userId, title, originalFilename, fileSizeBytes, fileBuffer,
}) {
  const storageKey = await save(fileBuffer);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const result = await client.query(
      `INSERT INTO documents
         (group_id, uploaded_by, title, original_filename,
          storage_key, mime_type, file_size_bytes)
       VALUES ($1, $2, $3, $4, $5, 'application/pdf', $6)
       RETURNING id, group_id, uploaded_by, title, original_filename,
                 storage_key, mime_type, file_size_bytes, page_count, uploaded_at`,
      [groupId, userId, title, originalFilename, storageKey, fileSizeBytes]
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