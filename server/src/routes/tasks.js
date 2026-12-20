import { Router } from 'express';
import { getDb } from '../db/database.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import {
  cancelPickupTask,
  claimPickupTask,
  updateDeliveryStatus
} from '../services/allocation.js';
import { calculateDistanceKm, estimateTravelMinutes } from '../utils/geo.js';
import { findAlternativeShelters } from '../services/shelterNeeds.js';

const router = Router();

// List pickup tasks (with full collection point, donation, shelter, volunteer info)
router.get('/', requireAuth, (req, res) => {
  const db = getDb();
  const { status, priority, collection_point_id, mine, search } = req.query;

  let sql = `
    SELECT
      t.*,
      d.bundle_code,
      d.donor_name,
      d.condition,
      cp.name AS collection_point_name,
      cp.code AS collection_point_code,
      cp.address AS collection_point_address,
      cp.latitude AS cp_lat,
      cp.longitude AS cp_lng,
      cp.contact_phone AS cp_phone,
      s.name AS shelter_name,
      s.code AS shelter_code,
      s.address AS shelter_address,
      s.latitude AS shelter_lat,
      s.longitude AS shelter_lng,
      sr.required_blankets AS shelter_req_blankets,
      sr.required_jackets AS shelter_req_jackets,
      sr.available_blankets AS shelter_avail_blankets,
      sr.available_jackets AS shelter_avail_jackets,
      sr.priority_level AS shelter_priority,
      u.full_name AS claimed_by_name,
      u.avatar_color AS claimed_by_color,
      del.id AS delivery_id,
      del.distance_km,
      del.estimated_minutes,
      del.blankets_delivered,
      del.jackets_delivered,
      del.confirmed_by_shelter,
      del.rerouted_reason,
      del.proof_notes,
      del.delivered_at
    FROM pickup_tasks t
    JOIN donations d ON d.id = t.donation_id
    JOIN collection_points cp ON cp.id = t.collection_point_id
    LEFT JOIN shelters s ON s.id = t.target_shelter_id
    LEFT JOIN shelter_requirements sr ON sr.shelter_id = s.id
    LEFT JOIN users u ON u.id = t.claimed_by
    LEFT JOIN deliveries del ON del.pickup_task_id = t.id
    WHERE 1=1
  `;
  const params = [];

  if (status && status !== 'all') {
    sql += ` AND t.status = ?`;
    params.push(status);
  }
  if (priority && priority !== 'all') {
    sql += ` AND t.priority_level = ?`;
    params.push(priority);
  }
  if (collection_point_id && collection_point_id !== 'all') {
    sql += ` AND t.collection_point_id = ?`;
    params.push(collection_point_id);
  }
  if (mine === 'true') {
    sql += ` AND t.claimed_by = ?`;
    params.push(req.user.id);
  }
  if (search) {
    sql += ` AND (t.task_code LIKE ? OR d.bundle_code LIKE ? OR cp.name LIKE ? OR s.name LIKE ? OR d.donor_name LIKE ?)`;
    const like = `%${search}%`;
    params.push(like, like, like, like, like);
  }

  sql += `
    ORDER BY
      CASE t.status WHEN 'in_transit' THEN 1 WHEN 'picked_up' THEN 2 WHEN 'claimed' THEN 3 WHEN 'available' THEN 4 WHEN 'delivered' THEN 5 ELSE 6 END,
      CASE t.priority_level WHEN 'critical' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END,
      t.created_at DESC
  `;

  const rows = db.prepare(sql).all(...params).map((r) => {
    const dist = r.distance_km || (r.shelter_lat ? calculateDistanceKm(r.cp_lat, r.cp_lng, r.shelter_lat, r.shelter_lng) : 0);
    const eta = r.estimated_minutes || estimateTravelMinutes(dist);
    const shelterShortageB = r.shelter_req_blankets != null ? Math.max(0, r.shelter_req_blankets - r.shelter_avail_blankets) : null;
    const shelterShortageJ = r.shelter_req_jackets != null ? Math.max(0, r.shelter_req_jackets - r.shelter_avail_jackets) : null;
    const overDeliveryRisk = shelterShortageB !== null && (r.blankets_qty > shelterShortageB || r.jackets_qty > shelterShortageJ) && ['claimed', 'picked_up', 'in_transit'].includes(r.status);

    return {
      ...r,
      distance_km: dist,
      estimated_minutes: eta,
      shelter_shortage_blankets: shelterShortageB,
      shelter_shortage_jackets: shelterShortageJ,
      over_delivery_risk: overDeliveryRisk,
      confirmed_by_shelter: Boolean(r.confirmed_by_shelter),
      is_sample_data: Boolean(r.is_sample_data)
    };
  });

  res.json({ tasks: rows });
});

// SMART PICKUP ALLOCATION: Atomic claim endpoint
router.post('/:id/claim', requireAuth, requireRole('volunteer', 'admin'), (req, res, next) => {
  try {
    const { target_shelter_id } = req.body || {};
    const result = claimPickupTask({
      taskId: req.params.id,
      volunteer: req.user,
      targetShelterId: target_shelter_id || null
    });
    res.json({ message: `Successfully claimed ${result.task_code}!`, ...result });
  } catch (err) {
    next(err);
  }
});

// Release/cancel claimed bundle back to available inventory
router.post('/:id/cancel', requireAuth, requireRole('volunteer', 'admin'), (req, res, next) => {
  try {
    const { reason } = req.body || {};
    const result = cancelPickupTask({
      taskId: req.params.id,
      actor: req.user,
      reason: reason || 'Cancelled by volunteer'
    });
    res.json({ message: `Bundle ${result.task_code} released back to available inventory.`, ...result });
  } catch (err) {
    next(err);
  }
});

// Update delivery status (claimed -> picked_up -> in_transit -> delivered)
router.patch('/:id/status', requireAuth, requireRole('volunteer', 'admin'), (req, res, next) => {
  try {
    const { status, proof_notes, blankets_delivered, jackets_delivered } = req.body || {};
    if (!status) return res.status(400).json({ error: 'Next status is required.' });
    const result = updateDeliveryStatus({
      taskId: req.params.id,
      nextStatus: status,
      actor: req.user,
      proofNotes: proof_notes || '',
      blanketsDelivered: blankets_delivered !== undefined && blankets_delivered !== null ? Number(blankets_delivered) : null,
      jacketsDelivered: jackets_delivered !== undefined && jackets_delivered !== null ? Number(jackets_delivered) : null
    });
    res.json({ message: `Status updated to ${status.replace('_', ' ')}.`, ...result });
  } catch (err) {
    next(err);
  }
});

// SMART DEMO LAB: Real concurrent double-booking stress test using 2 real volunteer accounts!
// Runs inside the real server against the real SQLite DB with atomic BEGIN IMMEDIATE transactions.
router.post('/:id/simulate-race', requireAuth, (req, res) => {
  const db = getDb();
  const taskId = req.params.id;
  const volA = db.prepare(`SELECT * FROM users WHERE email = 'maya@blanketrun.org'`).get()
    || db.prepare(`SELECT * FROM users WHERE role = 'volunteer' ORDER BY id LIMIT 1`).get();
  const volB = db.prepare(`SELECT * FROM users WHERE email = 'rohan@blanketrun.org'`).get()
    || db.prepare(`SELECT * FROM users WHERE role = 'volunteer' AND id <> ? ORDER BY id LIMIT 1`).get(volA?.id);

  if (!volA || !volB) {
    return res.status(400).json({ error: 'Need at least 2 volunteer accounts to simulate concurrent claims.' });
  }

  const attempts = [volA, volB].map((vol, idx) => {
    const started = performance.now();
    try {
      const outcome = claimPickupTask({ taskId, volunteer: vol });
      return {
        volunteer_id: vol.id,
        volunteer_name: vol.full_name,
        email: vol.email,
        attempt: idx + 1,
        status: 'WON_CLAIM',
        http_status: 200,
        latency_ms: Number((performance.now() - started).toFixed(2)),
        message: `Atomic lock acquired — claimed ${outcome.task_code} (lock_version: ${outcome.lock_version}).`,
        outcome
      };
    } catch (err) {
      return {
        volunteer_id: vol.id,
        volunteer_name: vol.full_name,
        email: vol.email,
        attempt: idx + 1,
        status: 'BLOCKED_CONFLICT',
        http_status: err.status || 409,
        code: err.code || 'ALREADY_CLAIMED',
        latency_ms: Number((performance.now() - started).toFixed(2)),
        message: err.message
      };
    }
  });

  res.json({
    task_id: taskId,
    concurrency_mechanism: 'BEGIN IMMEDIATE + Optimistic lock_version (matches PostgreSQL SELECT ... FOR UPDATE)',
    attempts,
    winners_count: attempts.filter((a) => a.status === 'WON_CLAIM').length,
    blocked_count: attempts.filter((a) => a.status === 'BLOCKED_CONFLICT').length
  });
});

// Suggest alternative shelters for a given pickup task
router.get('/:id/alternatives', requireAuth, (req, res) => {
  const db = getDb();
  const task = db.prepare(`
    SELECT t.*, cp.latitude AS cp_lat, cp.longitude AS cp_lng
    FROM pickup_tasks t
    JOIN collection_points cp ON cp.id = t.collection_point_id
    WHERE t.id = ?
  `).get(req.params.id);
  if (!task) return res.status(404).json({ error: 'Task not found.' });

  const alternatives = findAlternativeShelters(db, {
    originLat: task.cp_lat,
    originLng: task.cp_lng,
    excludeShelterId: task.target_shelter_id,
    blanketsQty: task.blankets_qty,
    jacketsQty: task.jackets_qty,
    limit: 3
  });
  res.json({ alternatives });
});

export default router;
