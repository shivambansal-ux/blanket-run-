import { getDb } from '../db/database.js';
import { generateId } from '../utils/crypto.js';
import { broadcastEvent } from './realtime.js';

export function createNotification(dbOrNull, { userId = null, roleTarget = null, type = 'info', title, message, entityType = null, entityId = null }) {
  const db = dbOrNull || getDb();
  const id = generateId('ntf');
  db.prepare(`
    INSERT INTO notifications (id, user_id, role_target, type, title, message, entity_type, entity_id, is_read)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)
  `).run(id, userId, roleTarget, type, title, message, entityType, entityId);

  const notification = db.prepare('SELECT * FROM notifications WHERE id = ?').get(id);

  // Emit outside-safe (even inside transaction it will deliver quickly in local single-node runtime)
  setImmediate(() => {
    broadcastEvent('notification', notification, {
      userId: userId || undefined,
      role: !userId && roleTarget ? roleTarget : undefined
    });
  });

  return notification;
}

export function logTransaction(dbOrNull, { action, entityType, entityId, actor, summary, details = {} }) {
  const db = dbOrNull || getDb();
  const id = generateId('tx');
  db.prepare(`
    INSERT INTO transaction_history (id, action, entity_type, entity_id, actor_id, actor_name, actor_role, summary, details)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    action,
    entityType,
    String(entityId),
    actor?.id || null,
    actor?.full_name || 'System',
    actor?.role || 'system',
    summary,
    JSON.stringify(details)
  );
  return id;
}
