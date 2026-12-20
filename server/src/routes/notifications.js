import { Router } from 'express';
import { getDb } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/', requireAuth, (req, res) => {
  const db = getDb();
  const rows = db.prepare(`
    SELECT * FROM notifications
    WHERE user_id = ?
       OR (user_id IS NULL AND (role_target = 'all' OR role_target = ? OR ? = 'admin'))
    ORDER BY created_at DESC
    LIMIT 40
  `).all(req.user.id, req.user.role, req.user.role);

  const unreadCount = rows.filter((n) => !n.is_read).length;
  res.json({
    notifications: rows.map((n) => ({ ...n, is_read: Boolean(n.is_read) })),
    unread_count: unreadCount
  });
});

router.patch('/:id/read', requireAuth, (req, res) => {
  const db = getDb();
  db.prepare(`UPDATE notifications SET is_read = 1 WHERE id = ?`).run(req.params.id);
  res.json({ ok: true });
});

router.post('/mark-all-read', requireAuth, (req, res) => {
  const db = getDb();
  db.prepare(`
    UPDATE notifications
    SET is_read = 1
    WHERE user_id = ? OR (user_id IS NULL AND (role_target = 'all' OR role_target = ? OR ? = 'admin'))
  `).run(req.user.id, req.user.role, req.user.role);
  res.json({ ok: true });
});

export default router;
