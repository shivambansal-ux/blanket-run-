import { verifyToken } from '../utils/crypto.js';
import { getDb } from '../db/database.js';

export function sanitizeUser(user) {
  if (!user) return null;
  const { password_hash, ...safe } = user;
  return {
    ...safe,
    is_active: Boolean(safe.is_active),
    location_sharing_enabled: Boolean(safe.location_sharing_enabled),
    is_sample_data: Boolean(safe.is_sample_data)
  };
}

export function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ')
    ? header.slice(7).trim()
    : req.query.token || '';

  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Please log in.' });
  }

  const payload = verifyToken(token);
  if (!payload?.sub) {
    return res.status(401).json({ error: 'Invalid or expired session token.' });
  }

  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE id = ? AND is_active = 1').get(payload.sub);
  if (!user) {
    return res.status(401).json({ error: 'Account not found or deactivated.' });
  }

  req.user = user;
  req.safeUser = sanitizeUser(user);
  next();
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Access denied. Required role: ${roles.join(' or ')}.`
      });
    }
    next();
  };
}
