import { Router } from 'express';
import { getDb } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';
import { enrichShelter } from '../services/shelterNeeds.js';

const router = Router();

router.get('/overview', requireAuth, (req, res) => {
  const db = getDb();

  const collectionPoints = db.prepare(`
    SELECT cp.*, i.available_blankets, i.available_jackets, i.reserved_blankets, i.reserved_jackets,
      (SELECT COUNT(*) FROM pickup_tasks t WHERE t.collection_point_id = cp.id AND t.status = 'available') AS available_bundles
    FROM collection_points cp
    JOIN inventory i ON i.collection_point_id = cp.id
  `).all();

  const shelters = db.prepare(`
    SELECT s.*, r.required_blankets, r.required_jackets, r.available_blankets, r.available_jackets, r.priority_level, r.notes AS requirement_notes
    FROM shelters s
    JOIN shelter_requirements r ON r.shelter_id = s.id
  `).all().map(enrichShelter);

  // Only show volunteers who explicitly enabled location sharing permission!
  const volunteers = db.prepare(`
    SELECT id, full_name, avatar_color, current_lat, current_lng, location_updated_at, completed_deliveries_count
    FROM users
    WHERE role = 'volunteer'
      AND is_active = 1
      AND location_sharing_enabled = 1
      AND current_lat IS NOT NULL
      AND current_lng IS NOT NULL
  `).all();

  // Active delivery routes (collection point -> shelter)
  const activeRoutes = db.prepare(`
    SELECT
      d.id, d.status, d.distance_km, d.estimated_minutes, d.blankets_planned, d.jackets_planned,
      d.rerouted_reason,
      t.task_code, t.priority_level,
      u.full_name AS volunteer_name, u.avatar_color AS volunteer_color,
      cp.name AS cp_name, cp.latitude AS cp_lat, cp.longitude AS cp_lng,
      s.name AS shelter_name, s.latitude AS shelter_lat, s.longitude AS shelter_lng
    FROM deliveries d
    JOIN pickup_tasks t ON t.id = d.pickup_task_id
    JOIN users u ON u.id = d.volunteer_id
    JOIN collection_points cp ON cp.id = d.collection_point_id
    JOIN shelters s ON s.id = d.shelter_id
    WHERE d.status IN ('claimed', 'picked_up', 'in_transit')
  `).all();

  // Also suggested routes for high-priority available tasks
  const suggestedRoutes = db.prepare(`
    SELECT
      t.id, t.task_code, t.priority_level, t.blankets_qty, t.jackets_qty,
      cp.name AS cp_name, cp.latitude AS cp_lat, cp.longitude AS cp_lng,
      s.name AS shelter_name, s.latitude AS shelter_lat, s.longitude AS shelter_lng
    FROM pickup_tasks t
    JOIN collection_points cp ON cp.id = t.collection_point_id
    JOIN shelters s ON s.id = t.target_shelter_id
    WHERE t.status = 'available' AND t.priority_level = 'critical'
  `).all();

  res.json({
    collection_points: collectionPoints,
    shelters,
    volunteers,
    active_routes: activeRoutes,
    suggested_routes: suggestedRoutes
  });
});

export default router;
