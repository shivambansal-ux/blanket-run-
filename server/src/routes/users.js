import { Router } from 'express';
import { getDb } from '../db/database.js';
import { requireAuth, requireRole, sanitizeUser } from '../middleware/auth.js';
import { logTransaction } from '../services/notifications.js';

const router = Router();

router.get('/', requireAuth, requireRole('admin'), (req, res) => {
  const db = getDb();
  const { role, search } = req.query;

  let sql = `
    SELECT u.*, s.name AS shelter_name,
      (SELECT COUNT(*) FROM deliveries d WHERE d.volunteer_id = u.id AND d.status IN ('claimed', 'picked_up', 'in_transit')) AS active_deliveries
    FROM users u
    LEFT JOIN shelters s ON s.id = u.assigned_shelter_id
    WHERE 1=1
  `;
  const params = [];

  if (role && role !== 'all') {
    sql += ` AND u.role = ?`;
    params.push(role);
  }
  if (search) {
    sql += ` AND (u.full_name LIKE ? OR u.email LIKE ?)`;
    params.push(`%${search}%`, `%${search}%`);
  }

  sql += ` ORDER BY CASE u.role WHEN 'admin' THEN 1 WHEN 'shelter_manager' THEN 2 ELSE 3 END, u.completed_deliveries_count DESC`;
  const users = db.prepare(sql).all(...params).map(sanitizeUser);
  res.json({ users });
});

router.patch('/:id', requireAuth, requireRole('admin'), (req, res) => {
  const { role, is_active } = req.body || {};
  const db = getDb();
  const target = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!target) return res.status(404).json({ error: 'User not found.' });

  const newRole = ['admin', 'volunteer', 'shelter_manager'].includes(role) ? role : target.role;
  const newActive = typeof is_active === 'boolean' ? (is_active ? 1 : 0) : target.is_active;

  db.prepare(`UPDATE users SET role = ?, is_active = ?, updated_at = datetime('now') WHERE id = ?`)
    .run(newRole, newActive, target.id);

  logTransaction(db, {
    action: 'USER_UPDATED',
    entityType: 'user',
    entityId: target.id,
    actor: req.user,
    summary: `Updated user ${target.full_name}: role=${newRole}, active=${Boolean(newActive)}`
  });

  res.json({ user: sanitizeUser(db.prepare('SELECT * FROM users WHERE id = ?').get(target.id)) });
});

export default router;
