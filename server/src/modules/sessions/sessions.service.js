import crypto from 'node:crypto';
import { pool } from '../../db.js';

// CREATE SESSION
export async function createStudySession(groupId, userId, title) {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Confirm the creator still belongs to the group
    const memberResult = await client.query(
      `SELECT 1 FROM group_members
       WHERE group_id = $1 AND user_id = $2
       FOR SHARE`,
      [groupId, userId]
    );

    if (memberResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return { status: 'not_found' };
    }

    let session;

    // Retry in the unlikely event of a join-code collision
    for (let attempt = 0; attempt < 3; attempt++) {
      const joinCode = crypto.randomBytes(6)
        .toString('hex')
        .toUpperCase();

      const result = await client.query(
        `INSERT INTO study_sessions
         (group_id, created_by, title, join_code)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (join_code) DO NOTHING
         RETURNING *`,
        [groupId, userId, title, joinCode]
      );

      if (result.rows.length > 0) {
        session = result.rows[0];
        break;
      }
    }

    if (!session) {
      throw new Error('Unable to generate unique session code');
    }

    // Automatically add creator as a participant
    await client.query(
      `INSERT INTO session_participants
       (session_id, user_id)
       VALUES ($1, $2)`,
      [session.id, userId]
    );

    await client.query('COMMIT');

    return { status: 'created', session };

  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

// LIST GROUP SESSIONS
export async function getGroupSessions(groupId) {
  const result = await pool.query(
    `SELECT
       s.id,
       s.title,
       s.status,
       s.join_code,
       s.created_by,
       s.started_at,
       s.ended_at,
       COUNT(sp.user_id)::integer AS active_participants
     FROM study_sessions s
     LEFT JOIN session_participants sp
       ON sp.session_id = s.id
       AND sp.left_at IS NULL
     WHERE s.group_id = $1
     GROUP BY s.id
     ORDER BY s.started_at DESC`,
    [groupId]
  );

  return result.rows;
}

// Lock the session and check group membership
async function lockAccessibleSession(client, sessionId, userId) {
  const result = await client.query(
    `SELECT s.id, s.status, s.group_id
      FROM study_sessions s
      JOIN group_members gm ON gm.group_id = s.group_id
      WHERE s.id = $1 AND gm.user_id = $2
      FOR UPDATE OF s`,
    [sessionId, userId]
  );

  return result.rows[0] ?? null;
}

// JOIN SESSION
export async function joinStudySession(sessionId, userId) {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const session = await lockAccessibleSession(
      client, sessionId, userId
    );

    if (!session) {
      await client.query('ROLLBACK');
      return { status: 'not_found' };
    }

    if (session.status !== 'active') {
      await client.query('ROLLBACK');
      return { status: 'ended' };
    }

    const result = await client.query(
      `INSERT INTO session_participants
       (session_id, user_id)
       VALUES ($1, $2)
       ON CONFLICT (session_id, user_id)
       DO UPDATE SET
         joined_at = NOW(),
         left_at = NULL
       WHERE session_participants.left_at IS NOT NULL
       RETURNING *`,
      [sessionId, userId]
    );

    await client.query('COMMIT');

    if (result.rows.length === 0) {
      return { status: 'already_joined' };
    }

    return { status: 'joined', participant: result.rows[0], groupId: session.group_id };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

// LEAVE SESSION
export async function leaveStudySession(sessionId, userId) {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const session = await lockAccessibleSession(
      client, sessionId, userId
    );

    if (!session) {
      await client.query('ROLLBACK');
      return { status: 'not_found' };
    }

    const result = await client.query(
      `UPDATE session_participants
       SET left_at = NOW()
       WHERE session_id = $1
         AND user_id = $2
         AND left_at IS NULL
       RETURNING *`,
      [sessionId, userId]
    );

    await client.query('COMMIT');

    if (result.rows.length === 0) {
      return { status: 'not_joined' };
    }

    return { status: 'left', groupId: session.group_id };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

// VIEW ACTIVE PARTICIPANTS
export async function getSessionParticipants(sessionId, userId) {
  // Ensure the requester belongs to the session's group
  const access = await pool.query(
    `SELECT 1
     FROM study_sessions s
     JOIN group_members gm ON gm.group_id = s.group_id
     WHERE s.id = $1 AND gm.user_id = $2`,
    [sessionId, userId]
  );

  if (access.rows.length === 0) {
    return null;
  }

  const result = await pool.query(
    `SELECT
       u.id,
       u.display_name,
       sp.joined_at
     FROM session_participants sp
     JOIN users u ON u.id = sp.user_id
     WHERE sp.session_id = $1
       AND sp.left_at IS NULL
     ORDER BY sp.joined_at ASC`,
    [sessionId]
  );

  return result.rows;
}

export async function endStudySession(sessionId, userId) {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Lock the session and check group membership
    const result = await client.query(
      `SELECT
         s.id,
         s.created_by,
         s.status,
         gm.role
       FROM study_sessions s
       JOIN group_members gm
         ON gm.group_id = s.group_id
       WHERE s.id = $1 AND gm.user_id = $2
       FOR UPDATE OF s`,
      [sessionId, userId]
    );

    const session = result.rows[0];

    if (!session) {
      await client.query('ROLLBACK');
      return { status: 'not_found' };
    }

    // Only the creator or group owner can end it
    if (
      session.created_by !== userId &&
      session.role !== 'owner'
    ) {
      await client.query('ROLLBACK');
      return { status: 'forbidden' };
    }

    if (session.status === 'ended') {
      await client.query('ROLLBACK');
      return { status: 'already_ended' };
    }

    // End the session
    const updated = await client.query(
      `UPDATE study_sessions
       SET status = 'ended',
           ended_at = GREATEST(clock_timestamp(), started_at)
       WHERE id = $1
       RETURNING id, title, status, started_at, ended_at`,
      [sessionId]
    );

    const endedSession = updated.rows[0];

    // Mark all active participants as having left
    await client.query(
      `UPDATE session_participants
       SET left_at = GREATEST($2::timestamptz, joined_at)
       WHERE session_id = $1
         AND left_at IS NULL`,
      [sessionId, endedSession.ended_at]
    );

    await client.query('COMMIT');

    return { status: 'ended', session: endedSession, groupId: session.group_id };

  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}