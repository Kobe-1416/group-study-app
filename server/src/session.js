import crypto from 'node:crypto';
import { pool } from './db.js';

const TOKEN_RE = /^[a-f0-9]{64}$/;

export function extractSessionToken(cookieHeader = '') {
  const part = cookieHeader.split(';').map(c => c.trim()).find(c => c.startsWith('session='));
  const token = part?.slice('session='.length);
  return token && TOKEN_RE.test(token) ? token : null;
}

export async function resolveSessionUser(cookieHeader) {
  const token = extractSessionToken(cookieHeader);
  if (!token) return null;
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const r = await pool.query(
    `SELECT u.id, u.email, u.display_name
     FROM auth_sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > NOW() AND s.revoked_at IS NULL`,
    [tokenHash]
  );
  return r.rows[0] ? { user: r.rows[0], tokenHash } : null;
}