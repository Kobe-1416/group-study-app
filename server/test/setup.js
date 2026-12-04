import { pool } from '../src/db.js';

export async function resetDb() {
  // Order doesn't matter — CASCADE handles dependents
  await pool.query(`
    TRUNCATE
      messages,
      reading_progress,
      session_documents,
      documents,
      session_participants,
      study_sessions,
      group_members,
      study_groups,
      auth_sessions,
      users
    RESTART IDENTITY CASCADE
  `);
}