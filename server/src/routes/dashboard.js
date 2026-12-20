import { Router } from 'express';
import { getDb } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';
import { enrichShelter } from '../services/shelterNeeds.js';

const router = Router();

// Public impact stats for the Landing Page
router.get('/public-impact', (req, res) => {
  const db = getDb();
  const inv = db.prepare(`
    SELECT
      COALESCE(SUM(total_collected_blankets), 0) AS total_blankets,
      COALESCE(SUM(total_collected_jackets), 0) AS total_jackets,
      COALESCE(SUM(available_blankets + available_jackets), 0) AS available_stock
    FROM inventory
  `).get();

  const vols = db.prepare(`SELECT COUNT(*) AS cnt FROM users WHERE role = 'volunteer' AND is_active = 1`).get();
  const shelters = db.prepare(`SELECT COUNT(*) AS cnt FROM shelters`).get();
  const cp = db.prepare(`SELECT COUNT(*) AS cnt FROM collection_points`).get();
  const delivered = db.prepare(`SELECT COUNT(*) AS cnt FROM deliveries WHERE status = 'delivered'`).get();

  res.json({
    total_blankets: inv.total_blankets,
    total_jackets: inv.total_jackets,
    available_stock: inv.available_stock,
    active_volunteers: vols.cnt,
    shelters_served: shelters.cnt,
    collection_points: cp.cnt,
    completed_deliveries: delivered.cnt,
    is_sample_data: true
  });
});

// Full Admin / Operations Analytics Dashboard
router.get('/stats', requireAuth, (req, res) => {
  const db = getDb();

  const inv = db.prepare(`
    SELECT
      COALESCE(SUM(total_collected_blankets), 0) AS total_blankets_collected,
      COALESCE(SUM(total_collected_jackets), 0) AS total_jackets_collected,
      COALESCE(SUM(available_blankets), 0) AS available_blankets,
      COALESCE(SUM(available_jackets), 0) AS available_jackets,
      COALESCE(SUM(reserved_blankets), 0) AS reserved_blankets,
      COALESCE(SUM(reserved_jackets), 0) AS reserved_jackets
    FROM inventory
  `).get();

  const volunteers = db.prepare(`SELECT COUNT(*) AS cnt FROM users WHERE role = 'volunteer' AND is_active = 1`).get();
  const pendingPickups = db.prepare(`SELECT COUNT(*) AS cnt FROM pickup_tasks WHERE status IN ('available', 'claimed')`).get();
  const inTransit = db.prepare(`SELECT COUNT(*) AS cnt FROM pickup_tasks WHERE status IN ('picked_up', 'in_transit')`).get();
  const completedDeliveries = db.prepare(`SELECT COUNT(*) AS cnt FROM deliveries WHERE status = 'delivered'`).get();
  const availableTasks = db.prepare(`SELECT COUNT(*) AS cnt FROM pickup_tasks WHERE status = 'available'`).get();

  const shelterRows = db.prepare(`
    SELECT s.*, r.required_blankets, r.required_jackets, r.available_blankets, r.available_jackets, r.priority_level, r.notes AS requirement_notes, r.last_updated AS requirement_updated_at
    FROM shelters s
    JOIN shelter_requirements r ON r.shelter_id = s.id
  `).all().map(enrichShelter);

  const urgentShelters = shelterRows
    .filter((s) => s.priority_level === 'critical')
    .sort((a, b) => b.total_shortage - a.total_shortage);

  // Daily donations (last 7 days)
  const dailyMap = new Map();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000);
    const key = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
    dailyMap.set(key, { date: key, label: label.split(',')[0], blankets: 0, jackets: 0, bundles: 0 });
  }

  const recentDonations = db.prepare(`
    SELECT substr(created_at, 1, 10) AS day, SUM(blankets_qty) AS blankets, SUM(jackets_qty) AS jackets, COUNT(*) AS bundles
    FROM donations
    WHERE status <> 'cancelled' AND created_at >= datetime('now', '-7 days')
    GROUP BY day
  `).all();

  for (const row of recentDonations) {
    if (dailyMap.has(row.day)) {
      const entry = dailyMap.get(row.day);
      entry.blankets = row.blankets;
      entry.jackets = row.jackets;
      entry.bundles = row.bundles;
    }
  }

  // Distribution statistics by shelter
  const distributionByShelter = shelterRows
    .map((s) => ({
      id: s.id,
      name: s.name.split(' ').slice(0, 2).join(' '),
      fullName: s.name,
      required: s.total_required,
      available: s.total_available,
      shortage: s.total_shortage,
      priority: s.priority_level
    }))
    .sort((a, b) => b.shortage - a.shortage);

  // Inventory status per collection point
  const inventoryByCP = db.prepare(`
    SELECT
      cp.id,
      cp.name,
      cp.code,
      i.available_blankets,
      i.available_jackets,
      i.reserved_blankets,
      i.reserved_jackets
    FROM collection_points cp
    JOIN inventory i ON i.collection_point_id = cp.id
    ORDER BY cp.name ASC
  `).all().map((row) => ({
    name: row.code,
    fullName: row.name,
    available: row.available_blankets + row.available_jackets,
    reserved: row.reserved_blankets + row.reserved_jackets,
    available_blankets: row.available_blankets,
    available_jackets: row.available_jackets
  }));

  // Volunteer activity leaderboard (top 7)
  const volunteerActivity = db.prepare(`
    SELECT
      u.id,
      u.full_name,
      u.avatar_color,
      u.completed_deliveries_count,
      (SELECT COUNT(*) FROM deliveries d WHERE d.volunteer_id = u.id AND d.status IN ('claimed', 'picked_up', 'in_transit')) AS active_tasks
    FROM users u
    WHERE u.role = 'volunteer'
    ORDER BY u.completed_deliveries_count DESC, active_tasks DESC
    LIMIT 7
  `).all().map((v) => ({
    name: v.full_name.split(' ')[0],
    fullName: v.full_name,
    completed: v.completed_deliveries_count,
    active: v.active_tasks,
    color: v.avatar_color
  }));

  // Recent activity feed
  const recentActivity = db.prepare(`
    SELECT * FROM transaction_history ORDER BY created_at DESC LIMIT 10
  `).all().map((tx) => ({
    ...tx,
    details: JSON.parse(tx.details || '{}')
  }));

  // Status breakdown for pickup tasks
  const taskBreakdown = db.prepare(`
    SELECT status, COUNT(*) AS count FROM pickup_tasks GROUP BY status
  `).all();

  res.json({
    kpis: {
      total_blankets_collected: inv.total_blankets_collected,
      total_jackets_collected: inv.total_jackets_collected,
      available_blankets: inv.available_blankets,
      available_jackets: inv.available_jackets,
      available_stock_total: inv.available_blankets + inv.available_jackets,
      reserved_stock_total: inv.reserved_blankets + inv.reserved_jackets,
      active_volunteers: volunteers.cnt,
      pending_pickups: pendingPickups.cnt,
      available_tasks: availableTasks.cnt,
      in_transit: inTransit.cnt,
      completed_deliveries: completedDeliveries.cnt,
      urgent_shelters_count: urgentShelters.length
    },
    charts: {
      daily_donations: Array.from(dailyMap.values()),
      distribution_by_shelter: distributionByShelter,
      inventory_status: inventoryByCP,
      volunteer_activity: volunteerActivity,
      task_breakdown: taskBreakdown
    },
    urgent_shelters: urgentShelters,
    recent_activity: recentActivity,
    is_sample_data: true
  });
});

// Full searchable transaction history
router.get('/history', requireAuth, (req, res) => {
  const db = getDb();
  const { action, search, limit = 100 } = req.query;

  let sql = `SELECT * FROM transaction_history WHERE 1=1`;
  const params = [];

  if (action && action !== 'all') {
    sql += ` AND action = ?`;
    params.push(action);
  }
  if (search) {
    sql += ` AND (summary LIKE ? OR actor_name LIKE ? OR entity_id LIKE ?)`;
    const like = `%${search}%`;
    params.push(like, like, like);
  }

  sql += ` ORDER BY created_at DESC LIMIT ?`;
  params.push(Math.min(200, Number(limit) || 100));

  const rows = db.prepare(sql).all(...params).map((r) => ({
    ...r,
    details: JSON.parse(r.details || '{}')
  }));

  res.json({ history: rows });
});

export default router;
