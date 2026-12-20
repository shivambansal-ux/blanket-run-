import { Router } from 'express';
import { getDb, runTransaction } from '../db/database.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { generateCode, generateId } from '../utils/crypto.js';
import { createNotification, logTransaction } from '../services/notifications.js';
import { broadcastEvent } from '../services/realtime.js';

const router = Router();

function getStockStatus(availTotal, lowThreshold, capacity) {
  if (availTotal <= 0) return 'empty';
  if (availTotal <= lowThreshold) return 'low';
  if (capacity && availTotal >= capacity * 0.85) return 'high';
  return 'optimal';
}

// Get all collection points with live inventory
router.get('/collection-points', requireAuth, (req, res) => {
  const db = getDb();
  const rows = db.prepare(`
    SELECT
      cp.*,
      i.available_blankets,
      i.available_jackets,
      i.reserved_blankets,
      i.reserved_jackets,
      i.total_collected_blankets,
      i.total_collected_jackets,
      i.low_stock_threshold,
      i.last_updated AS stock_updated_at,
      (SELECT COUNT(*) FROM pickup_tasks t WHERE t.collection_point_id = cp.id AND t.status = 'available') AS available_bundles_count
    FROM collection_points cp
    JOIN inventory i ON i.collection_point_id = cp.id
    ORDER BY cp.name ASC
  `).all();

  const data = rows.map((r) => {
    const availableTotal = r.available_blankets + r.available_jackets;
    const reservedTotal = r.reserved_blankets + r.reserved_jackets;
    return {
      ...r,
      is_sample_data: Boolean(r.is_sample_data),
      available_total: availableTotal,
      reserved_total: reservedTotal,
      utilization_percent: Math.min(100, Math.round(((availableTotal + reservedTotal) / r.capacity_items) * 100)),
      stock_status: getStockStatus(availableTotal, r.low_stock_threshold, r.capacity_items)
    };
  });

  res.json({ collection_points: data });
});

// Create a new collection point (Admin)
router.post('/collection-points', requireAuth, requireRole('admin'), (req, res) => {
  const { name, address, city = 'Bengaluru', latitude, longitude, contact_person, contact_phone, operating_hours = '08:00 - 20:00', capacity_items = 250 } = req.body || {};
  if (!name || !address) {
    return res.status(400).json({ error: 'Collection point name and address are required.' });
  }

  const lat = Number(latitude ?? 12.9716 + (Math.random() - 0.5) * 0.04);
  const lng = Number(longitude ?? 77.5946 + (Math.random() - 0.5) * 0.04);
  const id = generateId('cp');
  const code = generateCode('CP');

  runTransaction((db) => {
    db.prepare(`
      INSERT INTO collection_points (id, name, code, address, city, latitude, longitude, contact_person, contact_phone, operating_hours, capacity_items, status, is_sample_data)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', 0)
    `).run(id, String(name).trim(), code, String(address).trim(), city, lat, lng, contact_person || null, contact_phone || null, operating_hours, Number(capacity_items) || 250);

    db.prepare(`
      INSERT INTO inventory (id, collection_point_id, available_blankets, available_jackets, reserved_blankets, reserved_jackets, total_collected_blankets, total_collected_jackets)
      VALUES (?, ?, 0, 0, 0, 0, 0, 0)
    `).run(generateId('inv'), id);

    logTransaction(db, {
      action: 'COLLECTION_POINT_ADDED',
      entityType: 'collection_point',
      entityId: id,
      actor: req.user,
      summary: `Created collection point ${name} (${code})`
    });
  });

  broadcastEvent('inventory_updated', { action: 'collection_point_added', id });
  res.status(201).json({ id, code, message: 'Collection point created.' });
});

// Direct stock adjustment (Admin)
router.patch('/collection-points/:id/stock', requireAuth, requireRole('admin'), (req, res) => {
  const { available_blankets, available_jackets, low_stock_threshold } = req.body || {};
  const bQty = Number(available_blankets);
  const jQty = Number(available_jackets);

  if (Number.isNaN(bQty) || Number.isNaN(jQty) || bQty < 0 || jQty < 0) {
    return res.status(400).json({ error: 'Blankets and jackets quantities must be non-negative numbers.' });
  }

  const db = getDb();
  const cp = db.prepare('SELECT * FROM collection_points WHERE id = ?').get(req.params.id);
  if (!cp) return res.status(404).json({ error: 'Collection point not found.' });

  runTransaction((tx) => {
    const prev = tx.prepare('SELECT * FROM inventory WHERE collection_point_id = ?').get(cp.id);
    const deltaB = bQty - prev.available_blankets;
    const deltaJ = jQty - prev.available_jackets;

    tx.prepare(`
      UPDATE inventory
      SET
        available_blankets = ?,
        available_jackets = ?,
        total_collected_blankets = MAX(0, total_collected_blankets + ?),
        total_collected_jackets = MAX(0, total_collected_jackets + ?),
        low_stock_threshold = COALESCE(?, low_stock_threshold),
        last_updated = datetime('now')
      WHERE collection_point_id = ?
    `).run(bQty, jQty, Math.max(0, deltaB), Math.max(0, deltaJ), low_stock_threshold ?? null, cp.id);

    logTransaction(tx, {
      action: 'STOCK_ADJUSTED',
      entityType: 'inventory',
      entityId: cp.id,
      actor: req.user,
      summary: `Adjusted stock at ${cp.name}: blankets ${prev.available_blankets}→${bQty}, jackets ${prev.available_jackets}→${jQty}`,
      details: { prev_blankets: prev.available_blankets, new_blankets: bQty, prev_jackets: prev.available_jackets, new_jackets: jQty }
    });
  });

  broadcastEvent('inventory_updated', { action: 'stock_adjusted', collection_point_id: cp.id });
  broadcastEvent('dashboard_updated', { reason: 'stock_adjusted' });

  res.json({ message: 'Stock updated successfully.' });
});

// Get donations history with filters
router.get('/donations', requireAuth, (req, res) => {
  const db = getDb();
  const { collection_point_id, status, search } = req.query;

  let sql = `
    SELECT
      d.*,
      cp.name AS collection_point_name,
      cp.code AS collection_point_code,
      u.full_name AS recorded_by_name,
      t.id AS task_id,
      t.task_code,
      t.status AS task_status,
      t.priority_level
    FROM donations d
    JOIN collection_points cp ON cp.id = d.collection_point_id
    LEFT JOIN users u ON u.id = d.recorded_by
    LEFT JOIN pickup_tasks t ON t.donation_id = d.id
    WHERE 1=1
  `;
  const params = [];

  if (collection_point_id && collection_point_id !== 'all') {
    sql += ` AND d.collection_point_id = ?`;
    params.push(collection_point_id);
  }
  if (status && status !== 'all') {
    sql += ` AND d.status = ?`;
    params.push(status);
  }
  if (search) {
    sql += ` AND (d.bundle_code LIKE ? OR d.donor_name LIKE ? OR cp.name LIKE ?)`;
    const like = `%${search}%`;
    params.push(like, like, like);
  }

  sql += ` ORDER BY d.created_at DESC`;
  const rows = db.prepare(sql).all(...params).map((r) => ({ ...r, is_sample_data: Boolean(r.is_sample_data) }));
  res.json({ donations: rows });
});

// Add new donation bundle -> automatically increments inventory AND spawns an available pickup_task!
router.post('/donations', requireAuth, requireRole('admin'), (req, res) => {
  const {
    collection_point_id,
    donor_name = 'Anonymous Donor',
    donor_phone,
    blankets_qty = 0,
    jackets_qty = 0,
    condition = 'good',
    priority_level = 'medium',
    target_shelter_id = null,
    notes = ''
  } = req.body || {};

  const bQty = Number(blankets_qty);
  const jQty = Number(jackets_qty);

  if (!collection_point_id) return res.status(400).json({ error: 'Collection point is required.' });
  if (Number.isNaN(bQty) || Number.isNaN(jQty) || bQty < 0 || jQty < 0 || bQty + jQty <= 0) {
    return res.status(400).json({ error: 'Enter at least 1 blanket or jacket.' });
  }

  const db = getDb();
  const cp = db.prepare('SELECT * FROM collection_points WHERE id = ?').get(collection_point_id);
  if (!cp) return res.status(404).json({ error: 'Collection point not found.' });

  const donationId = generateId('don');
  const bundleCode = generateCode('BN');
  const taskId = generateId('tsk');
  const taskCode = generateCode('PK');

  runTransaction((tx) => {
    // Pick highest-need shelter if not explicitly provided
    let resolvedShelterId = target_shelter_id;
    if (!resolvedShelterId) {
      const topShelter = tx.prepare(`
        SELECT shelter_id FROM shelter_requirements
        ORDER BY
          CASE priority_level WHEN 'critical' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END,
          ((required_blankets - available_blankets) + (required_jackets - available_jackets)) DESC
        LIMIT 1
      `).get();
      resolvedShelterId = topShelter?.shelter_id || null;
    }

    tx.prepare(`
      INSERT INTO donations (id, bundle_code, collection_point_id, donor_name, donor_phone, blankets_qty, jackets_qty, condition, status, notes, recorded_by, is_sample_data)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'available', ?, ?, 0)
    `).run(donationId, bundleCode, cp.id, String(donor_name).trim(), donor_phone || null, bQty, jQty, condition, notes, req.user.id);

    tx.prepare(`
      UPDATE inventory
      SET
        available_blankets = available_blankets + ?,
        available_jackets = available_jackets + ?,
        total_collected_blankets = total_collected_blankets + ?,
        total_collected_jackets = total_collected_jackets + ?,
        last_updated = datetime('now')
      WHERE collection_point_id = ?
    `).run(bQty, jQty, bQty, jQty, cp.id);

    tx.prepare(`
      INSERT INTO pickup_tasks (id, task_code, donation_id, collection_point_id, target_shelter_id, blankets_qty, jackets_qty, priority_level, status, instructions, is_sample_data)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'available', ?, 0)
    `).run(taskId, taskCode, donationId, cp.id, resolvedShelterId, bQty, jQty, priority_level, `Pick up sealed bundle ${bundleCode} from ${cp.name}.`);

    logTransaction(tx, {
      action: 'DONATION_ADDED',
      entityType: 'donation',
      entityId: donationId,
      actor: req.user,
      summary: `Logged bundle ${bundleCode} (${bQty} blankets, ${jQty} jackets) at ${cp.name} and published pickup ${taskCode}`,
      details: { bundle_code: bundleCode, task_code: taskCode, blankets: bQty, jackets: jQty }
    });

    createNotification(tx, {
      roleTarget: 'volunteer',
      type: priority_level === 'critical' ? 'urgent' : 'info',
      title: `New Pickup Available: ${taskCode}`,
      message: `${bQty} blankets & ${jQty} jackets ready at ${cp.name}. Claim now before it's taken!`,
      entityType: 'pickup_task',
      entityId: taskId
    });
  });

  broadcastEvent('inventory_updated', { action: 'donation_added', collection_point_id: cp.id });
  broadcastEvent('pickup_updated', { action: 'created', task_id: taskId, task_code: taskCode });
  broadcastEvent('dashboard_updated', { reason: 'donation_added' });

  res.status(201).json({ id: donationId, bundle_code: bundleCode, task_id: taskId, task_code: taskCode });
});

// Remove incorrect donation entry (only if not yet delivered/picked_up)
router.delete('/donations/:id', requireAuth, requireRole('admin'), (req, res) => {
  const db = getDb();
  const donation = db.prepare('SELECT * FROM donations WHERE id = ?').get(req.params.id);
  if (!donation) return res.status(404).json({ error: 'Donation entry not found.' });
  if (donation.status !== 'available') {
    return res.status(409).json({
      error: `Cannot delete bundle in '${donation.status}' status. Cancel or release the active pickup task first.`
    });
  }

  runTransaction((tx) => {
    tx.prepare(`
      UPDATE inventory
      SET
        available_blankets = MAX(0, available_blankets - ?),
        available_jackets = MAX(0, available_jackets - ?),
        total_collected_blankets = MAX(0, total_collected_blankets - ?),
        total_collected_jackets = MAX(0, total_collected_jackets - ?),
        last_updated = datetime('now')
      WHERE collection_point_id = ?
    `).run(donation.blankets_qty, donation.jackets_qty, donation.blankets_qty, donation.jackets_qty, donation.collection_point_id);

    tx.prepare('DELETE FROM pickup_tasks WHERE donation_id = ?').run(donation.id);
    tx.prepare('DELETE FROM donations WHERE id = ?').run(donation.id);

    logTransaction(tx, {
      action: 'DONATION_REMOVED',
      entityType: 'donation',
      entityId: donation.id,
      actor: req.user,
      summary: `Removed incorrect donation entry ${donation.bundle_code} (${donation.blankets_qty} blankets, ${donation.jackets_qty} jackets)`
    });
  });

  broadcastEvent('inventory_updated', { action: 'donation_removed' });
  broadcastEvent('pickup_updated', { action: 'removed' });
  broadcastEvent('dashboard_updated', { reason: 'donation_removed' });

  res.json({ message: 'Donation entry removed and inventory reconciled.' });
});

export default router;
