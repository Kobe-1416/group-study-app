import { extractSessionToken, resolveSessionUser } from '../session.js';

export async function requireAuth(req, res, next) {
  try {
    if (!extractSessionToken(req.headers.cookie || '')) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    const resolved = await resolveSessionUser(req.headers.cookie || '');
    if (!resolved) {
      return res.status(401).json({ error: 'Invalid or expired session' });
    }
    req.user = resolved.user;
    req.sessionTokenHash = resolved.tokenHash;
    next();
  } catch (error) {
    next(error);
  }
}