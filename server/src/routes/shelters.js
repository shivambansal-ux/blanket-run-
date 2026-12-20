import { Router } from 'express';
import { getDb, runTransaction } from '../db/database.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { createNotification, logTransaction } from '../services/notifications.js';
import { broadcastEvent } from '../services/realtime.js';
import {
  computePriority,
  enrichShelter,
  evaluateActiveDeliveriesForShelter,
  findAlternativeShelters
} from '../services/shelterNeeds.js';
import { calculateDistanceKm, estimateTravelMinutes } from '../utils/geo.js';

const router = Router();

// List all shelters with calculated shortage, fulfillment %, priority & active incoming deliveries
router.get('/', requireAuth, (req, res) => {
  const db = getDb();
  const { priority, search } = req.query;

  const rows = db.prepare(`
    SELECT
      s.*,
      r.required_blankets,
      r.required_jackets,
      r.available_blankets,
      r.available_jackets,
      r.priority_level,
      r.notes AS requirement_notes,
      r.version AS requirement_version,
      r.last_updated AS requirement_updated_at,
      u.full_name AS manager_name,
      (SELECT COUNT(*) FROM deliveries d WHERE d.shelter_id = s.id AND d.status IN ('claimed', 'picked_up', 'in_transit')) AS incoming_deliveries_count,
      (SELECT COALESCE(SUM(d.blankets_planned), 0) FROM deliveries d WHERE d.shelter_id = s.id AND d.status IN ('claimed', 'picked_up', 'in_transit')) AS incoming_blankets,
      (SELECT COALESCE(SUM(d.jackets_planned), 0) FROM deliveries d WHERE d.shelter_id = s.id AND d.status IN ('claimed', 'picked_up', 'in_transit')) AS incoming_jackets
    FROM shelters s
    JOIN shelter_requirements r ON r.shelter_id = s.id
    LEFT JOIN users u ON u.id = s.manager_id
    ORDER BY
      CASE r.priority_level WHEN 'critical' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END,
      ((r.required_blankets - r.available_blankets) + (r.required_jackets - r.available_jackets)) DESC
  `).all();

  let data = rows.map((r) => ({ ...enrichShelter(r), is_sample_data: Boolean(r.is_sample_data) }));

  if (priority && priority !== 'all') {
    data = data.filter((s) => s.priority_level === priority);
  }
  if (search) {
    const q = String(search).toLowerCase();
    data = data.filter((s) =>
      s.name.toLowerCase().includes(q) ||
      s.address.toLowerCase().includes(q) ||
      s.code.toLowerCase().includes(q)
    );
  }

  res.json({ shelters: data });
});

// Get single shelter detail + incoming & historical deliveries + nearby alternatives
router.get('/:id', requireAuth, (req, res) => {
  const db = getDb();
  const row = db.prepare(`
    SELECT s.*, r.required_blankets, r.required_jackets, r.available_blankets, r.available_jackets,
      r.priority_level, r.notes AS requirement_notes, r.version AS requirement_version, r.last_updated AS requirement_updated_at
    FROM shelters s
    JOIN shelter_requirements r ON r.shelter_id = s.id
    WHERE s.id = ?
  `).get(req.params.id);

  if (!row) return res.status(404).json({ error: 'Shelter not found.' });

  const shelter = enrichShelter(row);
  const deliveries = db.prepare(`
    SELECT d.*, u.full_name AS volunteer_name, u.phone AS volunteer_phone, cp.name AS collection_point_name, t.task_code, don.bundle_code
    FROM deliveries d
    JOIN users u ON u.id = d.volunteer_id
    JOIN collection_points cp ON cp.id = d.collection_point_id
    JOIN pickup_tasks t ON t.id = d.pickup_task_id
    JOIN donations don ON don.id = t.donation_id
    WHERE d.shelter_id = ?
    ORDER BY
      CASE d.status WHEN 'in_transit' THEN 1 WHEN 'picked_up' THEN 2 WHEN 'claimed' THEN 3 WHEN 'delivered' THEN 4 ELSE 5 END,
      d.updated_at DESC
  `).all(shelter.id);

  const alternatives = findAlternativeShelters(db, {
    originLat: shelter.latitude,
    originLng: shelter.longitude,
    excludeShelterId: shelter.id,
    blanketsQty: 20,
    jacketsQty: 10,
    limit: 3
  });

  res.json({ shelter, deliveries, alternatives });
});

// Recommend alternative nearby shelters for a specific bundle size
router.get('/:id/alternatives', requireAuth, (req, res) => {
  const db = getDb();
  const shelter = db.prepare('SELECT * FROM shelters WHERE id = ?').get(req.params.id);
  if (!shelter) return res.status(404).json({ error: 'Shelter not found.' });

  const blankets = Number(req.query.blankets || 15);
  const jackets = Number(req.query.jackets || 10);

  const alternatives = findAlternativeShelters(db, {
    originLat: shelter.latitude,
    originLng: shelter.longitude,
    excludeShelterId: shelter.id,
    blanketsQty: blankets,
    jacketsQty: jackets,
    limit: 4
  });

  res.json({ alternatives });
});

// SMART SHELTER NEED MANAGEMENT: Update requirements live, recalculate shortages, notify en-route volunteers!
router.patch('/:id/requirements', requireAuth, requireRole('admin', 'shelter_manager'), (req, res) => {
  const db = getDb();
  const shelter = db.prepare('SELECT * FROM shelters WHERE id = ?').get(req.params.id);
  if (!shelter) return res.status(404).json({ error: 'Shelter not found.' });

  if (req.user.role === 'shelter_manager' && req.user.assigned_shelter_id && req.user.assigned_shelter_id !== shelter.id) {
    return res.status(403).json({ error: 'Shelter managers can only update their assigned shelter.' });
  }

  const { required_blankets, required_jackets, available_blankets, available_jackets, priority_level, notes } = req.body || {};

  const result = runTransaction((tx) => {
    const curr = tx.prepare('SELECT * FROM shelter_requirements WHERE shelter_id = ?').get(shelter.id);
    const reqB = required_blankets !== undefined ? Math.max(0, Number(required_blankets)) : curr.required_blankets;
    const reqJ = required_jackets !== undefined ? Math.max(0, Number(required_jackets)) : curr.required_jackets;
    const availB = available_blankets !== undefined ? Math.max(0, Number(available_blankets)) : curr.available_blankets;
    const availJ = available_jackets !== undefined ? Math.max(0, Number(available_jackets)) : curr.available_jackets;

    const autoPriority = computePriority(reqB, reqJ, availB, availJ);
    const finalPriority = ['critical', 'medium', 'normal'].includes(priority_level) ? priority_level : autoPriority;

    tx.prepare(`
      UPDATE shelter_requirements
      SET
        required_blankets = ?,
        required_jackets = ?,
        available_blankets = ?,
        available_jackets = ?,
        priority_level = ?,
        notes = COALESCE(?, notes),
        updated_by = ?,
        version = version + 1,
        last_updated = datetime('now')
      WHERE shelter_id = ?
    `).run(reqB, reqJ, availB, availJ, finalPriority, notes ?? null, req.user.id, shelter.id);

    // Sync priority onto open available tasks pointing at this shelter
    tx.prepare(`
      UPDATE pickup_tasks
      SET priority_level = ?, updated_at = datetime('now')
      WHERE target_shelter_id = ? AND status = 'available'
    `).run(finalPriority, shelter.id);

    const newShortageB = Math.max(0, reqB - availB);
    const newShortageJ = Math.max(0, reqJ - availJ);

    // Check active en-route deliveries for over-delivery / demand reduction!
    const routeAlerts = evaluateActiveDeliveriesForShelter(tx, shelter.id);

    // Notify EVERY active volunteer assigned to this shelter!
    const activeVols = tx.prepare(`
      SELECT DISTINCT d.volunteer_id, d.id AS delivery_id, t.task_code
      FROM deliveries d
      JOIN pickup_tasks t ON t.id = d.pickup_task_id
      WHERE d.shelter_id = ? AND d.status IN ('claimed', 'picked_up', 'in_transit')
    `).all(shelter.id);

    for (const av of activeVols) {
      const alertInfo = routeAlerts.find((a) => a.delivery_id === av.delivery_id);
      if (alertInfo) {
        const altName = alertInfo.alternatives[0]?.name;
        createNotification(tx, {
          userId: av.volunteer_id,
          type: 'shelter_change',
          title: `Route Alert: ${shelter.name} Needs Decreased`,
          message: `${shelter.name} now only needs ${newShortageB} blankets & ${newShortageJ} jackets. Surplus detected for ${av.task_code}${altName ? `. Suggested alternative: ${altName}.` : '.'}`,
          entityType: 'delivery',
          entityId: av.delivery_id
        });
      } else {
        createNotification(tx, {
          userId: av.volunteer_id,
          type: 'shelter_change',
          title: `Shelter Update: ${shelter.name}`,
          message: `Live requirements updated (${finalPriority.toUpperCase()}): remaining shortage is ${newShortageB} blankets & ${newShortageJ} jackets.`,
          entityType: 'shelter',
          entityId: shelter.id
        });
      }
    }

    logTransaction(tx, {
      action: 'SHELTER_NEED_UPDATED',
      entityType: 'shelter',
      entityId: shelter.id,
      actor: req.user,
      summary: `${shelter.name} updated needs → Req: ${reqB}B/${reqJ}J, Avail: ${availB}B/${availJ}J, Shortage: ${newShortageB}B/${newShortageJ}J (${finalPriority.toUpperCase()})`,
      details: {
        prev_req_blankets: curr.required_blankets,
        prev_req_jackets: curr.required_jackets,
        new_req_blankets: reqB,
        new_req_jackets: reqJ,
        shortage_blankets: newShortageB,
        shortage_jackets: newShortageJ,
        priority_level: finalPriority,
        over_delivery_alerts: routeAlerts.length
      }
    });

    const updated = tx.prepare(`
      SELECT s.*, r.required_blankets, r.required_jackets, r.available_blankets, r.available_jackets,
        r.priority_level, r.notes AS requirement_notes, r.version AS requirement_version, r.last_updated AS requirement_updated_at
      FROM shelters s
      JOIN shelter_requirements r ON r.shelter_id = s.id
      WHERE s.id = ?
    `).get(shelter.id);

    return { shelter: enrichShelter(updated), route_alerts: routeAlerts };
  });

  broadcastEvent('shelter_updated', {
    action: 'requirements_updated',
    shelter_id: shelter.id,
    shelter_name: shelter.name,
    shortage_blankets: result.shelter.shortage_blankets,
    shortage_jackets: result.shelter.shortage_jackets,
    priority_level: result.shelter.priority_level,
    route_alerts: result.route_alerts
  });
  broadcastEvent('pickup_updated', { action: 'shelter_needs_changed', shelter_id: shelter.id });
  broadcastEvent('dashboard_updated', { reason: 'shelter_updated' });

  res.json(result);
});

// Reroute an active delivery to an alternative nearby shelter
router.post('/deliveries/:deliveryId/reroute', requireAuth, requireRole('admin', 'volunteer', 'shelter_manager'), (req, res) => {
  const { new_shelter_id, reason = 'Shelter requirements changed en route' } = req.body || {};
  if (!new_shelter_id) return res.status(400).json({ error: 'Target shelter ID is required.' });

  const db = getDb();
  const delivery = db.prepare(`
    SELECT d.*, t.task_code, cp.latitude AS cp_lat, cp.longitude AS cp_lng
    FROM deliveries d
    JOIN pickup_tasks t ON t.id = d.pickup_task_id
    JOIN collection_points cp ON cp.id = d.collection_point_id
    WHERE d.id = ?
  `).get(req.params.deliveryId);

  if (!delivery) return res.status(404).json({ error: 'Delivery not found.' });
  if (!['claimed', 'picked_up', 'in_transit'].includes(delivery.status)) {
    return res.status(409).json({ error: 'Only active deliveries can be rerouted.' });
  }
  if (req.user.role === 'volunteer' && delivery.volunteer_id !== req.user.id) {
    return res.status(403).json({ error: 'You can only reroute your own assigned delivery.' });
  }

  const newShelter = db.prepare('SELECT * FROM shelters WHERE id = ?').get(new_shelter_id);
  const oldShelter = db.prepare('SELECT * FROM shelters WHERE id = ?').get(delivery.shelter_id);
  if (!newShelter) return res.status(404).json({ error: 'Destination shelter not found.' });

  const distKm = calculateDistanceKm(delivery.cp_lat, delivery.cp_lng, newShelter.latitude, newShelter.longitude);
  const etaMinutes = estimateTravelMinutes(distKm);

  runTransaction((tx) => {
    tx.prepare(`
      UPDATE deliveries
      SET shelter_id = ?, distance_km = ?, estimated_minutes = ?, rerouted_reason = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(newShelter.id, distKm, etaMinutes, reason, delivery.id);

    tx.prepare(`
      UPDATE pickup_tasks SET target_shelter_id = ?, updated_at = datetime('now') WHERE id = ?
    `).run(newShelter.id, delivery.pickup_task_id);

    createNotification(tx, {
      userId: delivery.volunteer_id,
      type: 'shelter_change',
      title: `Delivery Rerouted: ${delivery.task_code}`,
      message: `Destination changed from ${oldShelter?.name || 'previous shelter'} → ${newShelter.name} (~${distKm} km).`,
      entityType: 'delivery',
      entityId: delivery.id
    });

    if (newShelter.manager_id) {
      createNotification(tx, {
        userId: newShelter.manager_id,
        type: 'info',
        title: 'Rerouted Delivery Incoming',
        message: `Bundle ${delivery.task_code} (${delivery.blankets_planned}B, ${delivery.jackets_planned}J) was rerouted to ${newShelter.name}.`,
        entityType: 'delivery',
        entityId: delivery.id
      });
    }

    logTransaction(tx, {
      action: 'DELIVERY_REROUTED',
      entityType: 'delivery',
      entityId: delivery.id,
      actor: req.user,
      summary: `Rerouted ${delivery.task_code} from ${oldShelter?.name} → ${newShelter.name} (${reason})`,
      details: { from_shelter_id: delivery.shelter_id, to_shelter_id: newShelter.id, distance_km: distKm }
    });
  });

  broadcastEvent('pickup_updated', { action: 'rerouted', delivery_id: delivery.id, new_shelter_id: newShelter.id });
  broadcastEvent('shelter_updated', { action: 'rerouted', shelter_id: newShelter.id });
  broadcastEvent('dashboard_updated', { reason: 'delivery_rerouted' });

  res.json({ message: `Rerouted to ${newShelter.name}.`, distance_km: distKm, estimated_minutes: etaMinutes });
});

// Shelter Manager confirms received delivery
router.post('/deliveries/:deliveryId/confirm', requireAuth, requireRole('admin', 'shelter_manager'), (req, res) => {
  const { proof_notes = 'Confirmed received and verified at shelter intake.' } = req.body || {};
  const db = getDb();
  const delivery = db.prepare(`
    SELECT d.*, t.task_code, s.name AS shelter_name
    FROM deliveries d
    JOIN pickup_tasks t ON t.id = d.pickup_task_id
    JOIN shelters s ON s.id = d.shelter_id
    WHERE d.id = ?
  `).get(req.params.deliveryId);

  if (!delivery) return res.status(404).json({ error: 'Delivery not found.' });
  if (delivery.status !== 'delivered') {
    return res.status(400).json({ error: 'Delivery must be marked as delivered before confirmation.' });
  }
  if (delivery.confirmed_by_shelter) {
    return res.status(409).json({ error: 'This delivery has already been confirmed.' });
  }

  runTransaction((tx) => {
    tx.prepare(`
      UPDATE deliveries
      SET confirmed_by_shelter = 1, confirmed_by = ?, confirmed_at = datetime('now'), proof_notes = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(req.user.id, proof_notes, delivery.id);

    createNotification(tx, {
      userId: delivery.volunteer_id,
      type: 'success',
      title: `Receipt Confirmed: ${delivery.task_code}`,
      message: `${delivery.shelter_name} verified receiving ${delivery.blankets_delivered} blankets & ${delivery.jackets_delivered} jackets. Thank you!`,
      entityType: 'delivery',
      entityId: delivery.id
    });

    logTransaction(tx, {
      action: 'DELIVERY_CONFIRMED',
      entityType: 'delivery',
      entityId: delivery.id,
      actor: req.user,
      summary: `${req.user.full_name} confirmed receipt of ${delivery.task_code} at ${delivery.shelter_name}`
    });
  });

  broadcastEvent('pickup_updated', { action: 'confirmed', delivery_id: delivery.id });
  broadcastEvent('shelter_updated', { action: 'confirmed', shelter_id: delivery.shelter_id });
  res.json({ message: 'Delivery receipt confirmed!' });
});

export default router;
