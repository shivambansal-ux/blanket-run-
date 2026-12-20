import { calculateDistanceKm, estimateTravelMinutes } from '../utils/geo.js';

export function computePriority(requiredBlankets, requiredJackets, availableBlankets, availableJackets) {
  const shortageB = Math.max(0, requiredBlankets - availableBlankets);
  const shortageJ = Math.max(0, requiredJackets - availableJackets);
  const totalReq = requiredBlankets + requiredJackets;
  const totalShortage = shortageB + shortageJ;
  if (totalReq === 0 || totalShortage === 0) return 'normal';
  const ratio = totalShortage / totalReq;
  if (ratio >= 0.45 || totalShortage >= 75) return 'critical';
  if (ratio >= 0.2 || totalShortage >= 30) return 'medium';
  return 'normal';
}

export function enrichShelter(row) {
  const requiredBlankets = row.required_blankets ?? 0;
  const requiredJackets = row.required_jackets ?? 0;
  const availableBlankets = row.available_blankets ?? 0;
  const availableJackets = row.available_jackets ?? 0;
  const shortageBlankets = Math.max(0, requiredBlankets - availableBlankets);
  const shortageJackets = Math.max(0, requiredJackets - availableJackets);
  const totalRequired = requiredBlankets + requiredJackets;
  const totalAvailable = availableBlankets + availableJackets;
  const totalShortage = shortageBlankets + shortageJackets;
  const fulfillmentPercent = totalRequired === 0
    ? 100
    : Math.min(100, Math.round((Math.min(availableBlankets, requiredBlankets) + Math.min(availableJackets, requiredJackets)) / totalRequired * 100));

  return {
    ...row,
    shortage_blankets: shortageBlankets,
    shortage_jackets: shortageJackets,
    total_required: totalRequired,
    total_available: totalAvailable,
    total_shortage: totalShortage,
    fulfillment_percent: fulfillmentPercent,
    computed_priority: computePriority(requiredBlankets, requiredJackets, availableBlankets, availableJackets)
  };
}

/**
 * Find the best alternative nearby shelters that can absorb a bundle without over-delivery.
 */
export function findAlternativeShelters(db, { originLat, originLng, excludeShelterId = null, blanketsQty = 0, jacketsQty = 0, limit = 3 }) {
  const rows = db.prepare(`
    SELECT s.*, r.required_blankets, r.required_jackets, r.available_blankets, r.available_jackets, r.priority_level, r.notes AS requirement_notes, r.last_updated AS requirement_updated_at
    FROM shelters s
    JOIN shelter_requirements r ON r.shelter_id = s.id
    WHERE (? IS NULL OR s.id <> ?)
  `).all(excludeShelterId, excludeShelterId);

  const enriched = rows
    .map(enrichShelter)
    .filter((s) => s.total_shortage > 0)
    .map((s) => {
      const distanceKm = calculateDistanceKm(originLat, originLng, s.latitude, s.longitude);
      const etaMinutes = estimateTravelMinutes(distanceKm);
      const canAbsorbBlankets = Math.min(blanketsQty, s.shortage_blankets);
      const canAbsorbJackets = Math.min(jacketsQty, s.shortage_jackets);
      const wouldOverDeliverBlankets = Math.max(0, blanketsQty - s.shortage_blankets);
      const wouldOverDeliverJackets = Math.max(0, jacketsQty - s.shortage_jackets);
      const priorityWeight = s.priority_level === 'critical' ? 3 : s.priority_level === 'medium' ? 2 : 1;
      const matchScore = Math.round(
        priorityWeight * 30 +
        (canAbsorbBlankets + canAbsorbJackets) * 1.4 -
        distanceKm * 4.5 -
        (wouldOverDeliverBlankets + wouldOverDeliverJackets) * 0.8
      );

      return {
        id: s.id,
        name: s.name,
        code: s.code,
        address: s.address,
        latitude: s.latitude,
        longitude: s.longitude,
        priority_level: s.priority_level,
        shortage_blankets: s.shortage_blankets,
        shortage_jackets: s.shortage_jackets,
        total_shortage: s.total_shortage,
        fulfillment_percent: s.fulfillment_percent,
        distance_km: distanceKm,
        estimated_minutes: etaMinutes,
        recommended_drop_blankets: canAbsorbBlankets,
        recommended_drop_jackets: canAbsorbJackets,
        over_delivery_risk: wouldOverDeliverBlankets > 0 || wouldOverDeliverJackets > 0,
        match_score: matchScore
      };
    })
    .sort((a, b) => b.match_score - a.match_score);

  return enriched.slice(0, limit);
}

/**
 * Evaluate active deliveries targeting a shelter after its requirements change.
 * Detects over-delivery risk and returns suggestions + volunteer alerts.
 */
export function evaluateActiveDeliveriesForShelter(db, shelterId) {
  const shelterRow = db.prepare(`
    SELECT s.*, r.required_blankets, r.required_jackets, r.available_blankets, r.available_jackets, r.priority_level
    FROM shelters s
    JOIN shelter_requirements r ON r.shelter_id = s.id
    WHERE s.id = ?
  `).get(shelterId);
  if (!shelterRow) return [];

  const shelter = enrichShelter(shelterRow);
  const activeDeliveries = db.prepare(`
    SELECT d.*, u.full_name AS volunteer_name, t.task_code, cp.name AS collection_point_name, cp.latitude AS cp_lat, cp.longitude AS cp_lng
    FROM deliveries d
    JOIN users u ON u.id = d.volunteer_id
    JOIN pickup_tasks t ON t.id = d.pickup_task_id
    JOIN collection_points cp ON cp.id = d.collection_point_id
    WHERE d.shelter_id = ? AND d.status IN ('claimed', 'picked_up', 'in_transit')
    ORDER BY d.started_at ASC
  `).all(shelterId);

  let remainingB = shelter.shortage_blankets;
  let remainingJ = shelter.shortage_jackets;
  const alerts = [];

  for (const del of activeDeliveries) {
    const excessB = Math.max(0, del.blankets_planned - remainingB);
    const excessJ = Math.max(0, del.jackets_planned - remainingJ);
    remainingB = Math.max(0, remainingB - del.blankets_planned);
    remainingJ = Math.max(0, remainingJ - del.jackets_planned);

    if (excessB > 0 || excessJ > 0) {
      const alternatives = findAlternativeShelters(db, {
        originLat: shelter.latitude,
        originLng: shelter.longitude,
        excludeShelterId: shelter.id,
        blanketsQty: excessB || del.blankets_planned,
        jacketsQty: excessJ || del.jackets_planned,
        limit: 3
      });

      alerts.push({
        delivery_id: del.id,
        task_code: del.task_code,
        volunteer_id: del.volunteer_id,
        volunteer_name: del.volunteer_name,
        excess_blankets: excessB,
        excess_jackets: excessJ,
        suggested_drop_blankets: Math.max(0, del.blankets_planned - excessB),
        suggested_drop_jackets: Math.max(0, del.jackets_planned - excessJ),
        alternatives
      });
    }
  }

  return alerts;
}
