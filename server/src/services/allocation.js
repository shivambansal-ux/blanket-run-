import { runTransaction } from '../db/database.js';
import { generateId } from '../utils/crypto.js';
import { calculateDistanceKm, estimateTravelMinutes } from '../utils/geo.js';
import { createNotification, logTransaction } from './notifications.js';
import { broadcastEvent } from './realtime.js';
import { computePriority, findAlternativeShelters } from './shelterNeeds.js';

export class AllocationError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

/**
 * SMART PICKUP ALLOCATION — Atomic Transaction Claim
 *
 * Uses SQLite BEGIN IMMEDIATE + conditional UPDATE (status = 'available' AND lock_version = ?)
 * equivalent to PostgreSQL SELECT ... FOR UPDATE in supabase/schema.sql.
 * Guarantees that even when N volunteers hit "Claim" in the exact same millisecond,
 * ONLY ONE succeeds and all others receive 409 Conflict with the winner's name.
 */
export function claimPickupTask({ taskId, volunteer, targetShelterId = null }) {
  const result = runTransaction((db) => {
    const task = db.prepare(`
      SELECT t.*, cp.name AS cp_name, cp.latitude AS cp_lat, cp.longitude AS cp_lng, d.bundle_code
      FROM pickup_tasks t
      JOIN collection_points cp ON cp.id = t.collection_point_id
      JOIN donations d ON d.id = t.donation_id
      WHERE t.id = ?
    `).get(taskId);

    if (!task) {
      throw new AllocationError(404, 'NOT_FOUND', 'Pickup task not found.');
    }

    if (task.status !== 'available') {
      const winner = task.claimed_by
        ? db.prepare('SELECT id, full_name FROM users WHERE id = ?').get(task.claimed_by)
        : null;
      const winnerName = winner?.full_name || 'another volunteer';

      logTransaction(db, {
        action: 'DUPLICATE_CLAIM_BLOCKED',
        entityType: 'pickup_task',
        entityId: task.id,
        actor: volunteer,
        summary: `Prevented duplicate claim on ${task.task_code} by ${volunteer.full_name} (already claimed by ${winnerName})`,
        details: { task_code: task.task_code, claimed_by: winner?.id, attempted_by: volunteer.id }
      });

      createNotification(db, {
        userId: volunteer.id,
        type: 'conflict',
        title: 'Bundle Already Claimed',
        message: `${task.task_code} (${task.bundle_code}) was just claimed by ${winnerName}. Please select another available bundle.`,
        entityType: 'pickup_task',
        entityId: task.id
      });

      throw new AllocationError(
        409,
        'ALREADY_CLAIMED',
        `This bundle was already claimed by ${winnerName}.`,
        {
          task_id: task.id,
          task_code: task.task_code,
          current_status: task.status,
          claimed_by_name: winnerName,
          claimed_at: task.claimed_at
        }
      );
    }

    // Determine target shelter
    let shelterId = targetShelterId || task.target_shelter_id;
    let shelter = null;
    if (shelterId) {
      shelter = db.prepare(`
        SELECT s.*, r.required_blankets, r.required_jackets, r.available_blankets, r.available_jackets, r.priority_level
        FROM shelters s
        JOIN shelter_requirements r ON r.shelter_id = s.id
        WHERE s.id = ?
      `).get(shelterId);
    }
    if (!shelter) {
      const fallback = findAlternativeShelters(db, {
        originLat: task.cp_lat,
        originLng: task.cp_lng,
        blanketsQty: task.blankets_qty,
        jacketsQty: task.jackets_qty,
        limit: 1
      })[0];
      if (!fallback) {
        throw new AllocationError(400, 'NO_SHELTER_TARGET', 'No active shelter with remaining need was found.');
      }
      shelterId = fallback.id;
      shelter = db.prepare('SELECT * FROM shelters WHERE id = ?').get(shelterId);
    }

    // Atomically reserve inventory stock at collection point
    const invUpdate = db.prepare(`
      UPDATE inventory
      SET
        available_blankets = available_blankets - ?,
        available_jackets = available_jackets - ?,
        reserved_blankets = reserved_blankets + ?,
        reserved_jackets = reserved_jackets + ?,
        last_updated = datetime('now')
      WHERE collection_point_id = ?
        AND available_blankets >= ?
        AND available_jackets >= ?
    `).run(
      task.blankets_qty, task.jackets_qty,
      task.blankets_qty, task.jackets_qty,
      task.collection_point_id,
      task.blankets_qty, task.jackets_qty
    );

    if (invUpdate.changes === 0) {
      throw new AllocationError(409, 'INSUFFICIENT_STOCK', 'Collection point inventory is no longer sufficient for this bundle.');
    }

    // Atomic optimistic+serializable state transition
    const taskUpdate = db.prepare(`
      UPDATE pickup_tasks
      SET
        status = 'claimed',
        claimed_by = ?,
        claimed_at = datetime('now'),
        target_shelter_id = ?,
        lock_version = lock_version + 1,
        updated_at = datetime('now')
      WHERE id = ? AND status = 'available' AND lock_version = ?
    `).run(volunteer.id, shelterId, task.id, task.lock_version);

    if (taskUpdate.changes === 0) {
      throw new AllocationError(409, 'ALREADY_CLAIMED', 'This bundle was just claimed by another volunteer.');
    }

    db.prepare(`
      UPDATE donations SET status = 'reserved', updated_at = datetime('now') WHERE id = ?
    `).run(task.donation_id);

    const distKm = calculateDistanceKm(task.cp_lat, task.cp_lng, shelter.latitude, shelter.longitude);
    const etaMinutes = estimateTravelMinutes(distKm);
    const deliveryId = generateId('del');

    // Remove any previously cancelled delivery record for this task so re-claiming works seamlessly
    db.prepare(`DELETE FROM deliveries WHERE pickup_task_id = ? AND status = 'cancelled'`).run(task.id);

    db.prepare(`
      INSERT INTO deliveries (
        id, pickup_task_id, volunteer_id, collection_point_id, shelter_id, original_shelter_id,
        blankets_planned, jackets_planned, blankets_delivered, jackets_delivered,
        distance_km, estimated_minutes, status, started_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, 'claimed', datetime('now'), datetime('now'))
    `).run(
      deliveryId, task.id, volunteer.id, task.collection_point_id, shelterId, shelterId,
      task.blankets_qty, task.jackets_qty, distKm, etaMinutes
    );

    logTransaction(db, {
      action: 'PICKUP_CLAIMED',
      entityType: 'pickup_task',
      entityId: task.id,
      actor: volunteer,
      summary: `${volunteer.full_name} atomically claimed ${task.task_code} (${task.blankets_qty} blankets, ${task.jackets_qty} jackets) for ${shelter.name}`,
      details: {
        task_code: task.task_code,
        bundle_code: task.bundle_code,
        delivery_id: deliveryId,
        shelter_id: shelterId,
        shelter_name: shelter.name,
        lock_version: task.lock_version + 1
      }
    });

    createNotification(db, {
      userId: volunteer.id,
      type: 'success',
      title: `Claimed ${task.task_code}`,
      message: `Pick up ${task.blankets_qty} blankets & ${task.jackets_qty} jackets at ${task.cp_name} and deliver to ${shelter.name} (~${distKm} km).`,
      entityType: 'delivery',
      entityId: deliveryId
    });

    createNotification(db, {
      roleTarget: 'admin',
      type: 'info',
      title: 'Pickup Task Claimed',
      message: `${volunteer.full_name} claimed ${task.task_code} from ${task.cp_name} → ${shelter.name}.`,
      entityType: 'pickup_task',
      entityId: task.id
    });

    if (shelter.manager_id) {
      createNotification(db, {
        userId: shelter.manager_id,
        type: 'info',
        title: 'New Incoming Delivery',
        message: `${volunteer.full_name} is assigned to bring ${task.blankets_qty} blankets & ${task.jackets_qty} jackets to ${shelter.name}.`,
        entityType: 'delivery',
        entityId: deliveryId
      });
    }

    return {
      task_id: task.id,
      task_code: task.task_code,
      delivery_id: deliveryId,
      status: 'claimed',
      lock_version: task.lock_version + 1,
      shelter_name: shelter.name,
      collection_point_name: task.cp_name,
      distance_km: distKm,
      estimated_minutes: etaMinutes
    };
  });

  broadcastEvent('pickup_updated', { action: 'claimed', ...result });
  broadcastEvent('inventory_updated', { action: 'reserved', task_id: taskId });
  broadcastEvent('dashboard_updated', { reason: 'pickup_claimed' });

  return result;
}

/**
 * Release a claimed/picked_up bundle back to available inventory when a volunteer cancels.
 */
export function cancelPickupTask({ taskId, actor, reason = 'Cancelled by volunteer' }) {
  const result = runTransaction((db) => {
    const task = db.prepare(`
      SELECT t.*, cp.name AS cp_name, d.bundle_code
      FROM pickup_tasks t
      JOIN collection_points cp ON cp.id = t.collection_point_id
      JOIN donations d ON d.id = t.donation_id
      WHERE t.id = ?
    `).get(taskId);

    if (!task) throw new AllocationError(404, 'NOT_FOUND', 'Pickup task not found.');
    if (!['claimed', 'picked_up', 'in_transit'].includes(task.status)) {
      throw new AllocationError(400, 'INVALID_STATUS', `Cannot cancel task in '${task.status}' status.`);
    }
    if (actor.role !== 'admin' && task.claimed_by !== actor.id) {
      throw new AllocationError(403, 'FORBIDDEN', 'You can only cancel pickup tasks assigned to you.');
    }

    // Restore reserved stock back to available inventory!
    db.prepare(`
      UPDATE inventory
      SET
        available_blankets = available_blankets + ?,
        available_jackets = available_jackets + ?,
        reserved_blankets = MAX(0, reserved_blankets - ?),
        reserved_jackets = MAX(0, reserved_jackets - ?),
        last_updated = datetime('now')
      WHERE collection_point_id = ?
    `).run(task.blankets_qty, task.jackets_qty, task.blankets_qty, task.jackets_qty, task.collection_point_id);

    // Release task back to available pool immediately
    db.prepare(`
      UPDATE pickup_tasks
      SET
        status = 'available',
        claimed_by = NULL,
        claimed_at = NULL,
        picked_up_at = NULL,
        lock_version = lock_version + 1,
        updated_at = datetime('now')
      WHERE id = ?
    `).run(task.id);

    db.prepare(`UPDATE donations SET status = 'available', updated_at = datetime('now') WHERE id = ?`).run(task.donation_id);

    const delivery = db.prepare('SELECT id, shelter_id FROM deliveries WHERE pickup_task_id = ?').get(task.id);
    if (delivery) {
      db.prepare(`
        UPDATE deliveries
        SET status = 'cancelled', rerouted_reason = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(reason, delivery.id);
    }

    logTransaction(db, {
      action: 'PICKUP_RELEASED',
      entityType: 'pickup_task',
      entityId: task.id,
      actor,
      summary: `${actor.full_name} cancelled ${task.task_code}; bundle released back to available pool at ${task.cp_name}`,
      details: { reason, blankets: task.blankets_qty, jackets: task.jackets_qty, lock_version: task.lock_version + 1 }
    });

    createNotification(db, {
      roleTarget: 'volunteer',
      type: 'warning',
      title: `Bundle Released: ${task.task_code}`,
      message: `${task.blankets_qty} blankets & ${task.jackets_qty} jackets at ${task.cp_name} are available for pickup again.`,
      entityType: 'pickup_task',
      entityId: task.id
    });

    return { task_id: task.id, task_code: task.task_code, status: 'available', released: true };
  });

  broadcastEvent('pickup_updated', { action: 'released', ...result });
  broadcastEvent('inventory_updated', { action: 'released', task_id: taskId });
  broadcastEvent('dashboard_updated', { reason: 'pickup_released' });

  return result;
}

/**
 * Progress delivery status: claimed -> picked_up -> in_transit -> delivered
 * Automatically updates inventory & shelter available stock on delivery (with over-delivery protection!).
 */
export function updateDeliveryStatus({ taskId, nextStatus, actor, proofNotes = '', blanketsDelivered = null, jacketsDelivered = null }) {
  const allowedOrder = {
    claimed: ['picked_up'],
    picked_up: ['in_transit'],
    in_transit: ['delivered']
  };

  const result = runTransaction((db) => {
    const task = db.prepare(`
      SELECT t.*, cp.name AS cp_name, d.bundle_code
      FROM pickup_tasks t
      JOIN collection_points cp ON cp.id = t.collection_point_id
      JOIN donations d ON d.id = t.donation_id
      WHERE t.id = ?
    `).get(taskId);

    if (!task) throw new AllocationError(404, 'NOT_FOUND', 'Pickup task not found.');
    if (actor.role !== 'admin' && task.claimed_by !== actor.id) {
      throw new AllocationError(403, 'FORBIDDEN', 'You can only update your own assigned deliveries.');
    }

    const allowed = allowedOrder[task.status] || [];
    if (!allowed.includes(nextStatus)) {
      throw new AllocationError(400, 'INVALID_TRANSITION', `Cannot transition from '${task.status}' to '${nextStatus}'.`);
    }

    const delivery = db.prepare('SELECT * FROM deliveries WHERE pickup_task_id = ?').get(task.id);
    if (!delivery) throw new AllocationError(404, 'DELIVERY_NOT_FOUND', 'Delivery record not found.');

    if (nextStatus === 'picked_up') {
      db.prepare(`UPDATE pickup_tasks SET status = 'picked_up', picked_up_at = datetime('now'), lock_version = lock_version + 1, updated_at = datetime('now') WHERE id = ?`).run(task.id);
      db.prepare(`UPDATE donations SET status = 'picked_up', updated_at = datetime('now') WHERE id = ?`).run(task.donation_id);
      db.prepare(`UPDATE deliveries SET status = 'picked_up', updated_at = datetime('now') WHERE id = ?`).run(delivery.id);
    } else if (nextStatus === 'in_transit') {
      db.prepare(`UPDATE pickup_tasks SET status = 'in_transit', lock_version = lock_version + 1, updated_at = datetime('now') WHERE id = ?`).run(task.id);
      db.prepare(`UPDATE deliveries SET status = 'in_transit', updated_at = datetime('now') WHERE id = ?`).run(delivery.id);
    } else if (nextStatus === 'delivered') {
      const req = db.prepare('SELECT * FROM shelter_requirements WHERE shelter_id = ?').get(delivery.shelter_id);
      const shelter = db.prepare('SELECT * FROM shelters WHERE id = ?').get(delivery.shelter_id);

      const shortageB = req ? Math.max(0, req.required_blankets - req.available_blankets) : delivery.blankets_planned;
      const shortageJ = req ? Math.max(0, req.required_jackets - req.available_jackets) : delivery.jackets_planned;

      const dropB = blanketsDelivered !== null ? Number(blanketsDelivered) : delivery.blankets_planned;
      const dropJ = jacketsDelivered !== null ? Number(jacketsDelivered) : delivery.jackets_planned;

      if (dropB < 0 || dropJ < 0 || dropB > delivery.blankets_planned || dropJ > delivery.jackets_planned) {
        throw new AllocationError(400, 'INVALID_QTY', 'Delivered quantity must be between 0 and planned bundle quantity.');
      }

      // Over-delivery check: warn/block if delivering beyond shelter shortage (unless admin overrides with partial/exact drop)
      if (req && (dropB > shortageB || dropJ > shortageJ) && actor.role !== 'admin') {
        const alternatives = findAlternativeShelters(db, {
          originLat: shelter.latitude,
          originLng: shelter.longitude,
          excludeShelterId: shelter.id,
          blanketsQty: Math.max(0, dropB - shortageB),
          jacketsQty: Math.max(0, dropJ - shortageJ),
          limit: 3
        });
        throw new AllocationError(
          409,
          'OVER_DELIVERY_PREVENTED',
          `${shelter.name} only needs ${shortageB} blankets and ${shortageJ} jackets now. Adjust drop count or reroute surplus to a nearby shelter.`,
          { shortage_blankets: shortageB, shortage_jackets: shortageJ, alternatives }
        );
      }

      const leftoverB = delivery.blankets_planned - dropB;
      const leftoverJ = delivery.jackets_planned - dropJ;

      // Consume reserved stock; return any undelivered leftover to available stock at collection point
      db.prepare(`
        UPDATE inventory
        SET
          reserved_blankets = MAX(0, reserved_blankets - ?),
          reserved_jackets = MAX(0, reserved_jackets - ?),
          available_blankets = available_blankets + ?,
          available_jackets = available_jackets + ?,
          last_updated = datetime('now')
        WHERE collection_point_id = ?
      `).run(delivery.blankets_planned, delivery.jackets_planned, leftoverB, leftoverJ, delivery.collection_point_id);

      // Update shelter stock & recompute priority
      if (req) {
        const newAvailB = req.available_blankets + dropB;
        const newAvailJ = req.available_jackets + dropJ;
        const newPriority = computePriority(req.required_blankets, req.required_jackets, newAvailB, newAvailJ);
        db.prepare(`
          UPDATE shelter_requirements
          SET available_blankets = ?, available_jackets = ?, priority_level = ?, version = version + 1, last_updated = datetime('now')
          WHERE shelter_id = ?
        `).run(newAvailB, newAvailJ, newPriority, delivery.shelter_id);
      }

      db.prepare(`UPDATE pickup_tasks SET status = 'delivered', completed_at = datetime('now'), lock_version = lock_version + 1, updated_at = datetime('now') WHERE id = ?`).run(task.id);
      db.prepare(`UPDATE donations SET status = 'delivered', updated_at = datetime('now') WHERE id = ?`).run(task.donation_id);
      db.prepare(`
        UPDATE deliveries
        SET status = 'delivered', blankets_delivered = ?, jackets_delivered = ?, proof_notes = ?, delivered_at = datetime('now'), updated_at = datetime('now')
        WHERE id = ?
      `).run(dropB, dropJ, proofNotes || 'Delivered successfully by volunteer.', delivery.id);

      db.prepare(`UPDATE users SET completed_deliveries_count = completed_deliveries_count + 1, updated_at = datetime('now') WHERE id = ?`).run(delivery.volunteer_id);

      if (shelter?.manager_id) {
        createNotification(db, {
          userId: shelter.manager_id,
          type: 'success',
          title: 'Delivery Arrived — Please Confirm',
          message: `${actor.full_name} delivered ${dropB} blankets & ${dropJ} jackets (${task.task_code}) to ${shelter.name}.`,
          entityType: 'delivery',
          entityId: delivery.id
        });
      }
    }

    logTransaction(db, {
      action: nextStatus === 'delivered' ? 'DELIVERY_COMPLETED' : 'STATUS_UPDATED',
      entityType: 'delivery',
      entityId: delivery.id,
      actor,
      summary: `${actor.full_name} moved ${task.task_code} from ${task.status} → ${nextStatus}`,
      details: { task_code: task.task_code, from: task.status, to: nextStatus }
    });

    return { task_id: task.id, delivery_id: delivery.id, status: nextStatus, prev_status: task.status };
  });

  broadcastEvent('pickup_updated', { action: 'status_changed', ...result });
  if (nextStatus === 'delivered') {
    broadcastEvent('inventory_updated', { action: 'delivered', task_id: taskId });
    broadcastEvent('shelter_updated', { action: 'stock_received', task_id: taskId });
  }
  broadcastEvent('dashboard_updated', { reason: `status_${nextStatus}` });

  return result;
}
