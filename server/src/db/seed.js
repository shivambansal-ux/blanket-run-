import { getDb, runTransaction } from './database.js';
import { hashPassword } from '../utils/crypto.js';
import { calculateDistanceKm, estimateTravelMinutes } from '../utils/geo.js';

function isoDaysAgo(daysAgo, hourOffset = 0) {
  const d = new Date(Date.now() - daysAgo * 86400000 + hourOffset * 3600000);
  return d.toISOString().replace('T', ' ').slice(0, 19);
}

export function seedDatabase({ reset = false } = {}) {
  const db = getDb();

  if (reset) {
    db.exec('PRAGMA foreign_keys = OFF;');
    const tables = [
      'transaction_history',
      'notifications',
      'deliveries',
      'pickup_tasks',
      'shelter_requirements',
      'shelters',
      'inventory',
      'donations',
      'collection_points',
      'users'
    ];
    for (const t of tables) {
      db.exec(`DELETE FROM ${t};`);
    }
    db.exec('PRAGMA foreign_keys = ON;');
  }

  const existing = db.prepare('SELECT COUNT(*) AS cnt FROM users').get();
  if (existing.cnt > 0 && !reset) {
    return { seeded: false, reason: 'Database already populated' };
  }

  const adminPass = hashPassword('Admin@123');
  const volPass = hashPassword('Volunteer@123');
  const shelterPass = hashPassword('Shelter@123');

  runTransaction((tx) => {
    const insertUser = tx.prepare(`
      INSERT INTO users (
        id, email, password_hash, full_name, phone, role, avatar_color,
        is_active, location_sharing_enabled, current_lat, current_lng, location_updated_at,
        assigned_shelter_id, completed_deliveries_count, is_sample_data, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, 1, ?)
    `);

    // Admin
    insertUser.run(
      'usr-admin-01', 'admin@blanketrun.org', adminPass, 'Aarav Mehta', '+91 98450 10001',
      'admin', '#3B82F6', 0, null, null, null, null, 0, isoDaysAgo(25)
    );

    // 15 Volunteers (first two are featured demo accounts for double-booking testing!)
    const volunteers = [
      ['usr-vol-01', 'maya@blanketrun.org', 'Maya Sharma', '+91 98450 20001', '#14B8A6', 1, 12.9765, 77.6012, 14],
      ['usr-vol-02', 'rohan@blanketrun.org', 'Rohan Nair', '+91 98450 20002', '#F97316', 1, 12.9592, 77.6380, 11],
      ['usr-vol-03', 'ananya@blanketrun.org', 'Ananya Rao', '+91 98450 20003', '#60A5FA', 1, 12.9345, 77.6190, 9],
      ['usr-vol-04', 'kabir@blanketrun.org', 'Kabir Verma', '+91 98450 20004', '#2DD4BF', 0, null, null, 8],
      ['usr-vol-05', 'priya@blanketrun.org', 'Priya Iyer', '+91 98450 20005', '#FB923C', 1, 12.9920, 77.5715, 13],
      ['usr-vol-06', 'dev@blanketrun.org', 'Dev Kulkarni', '+91 98450 20006', '#38BDF8', 0, null, null, 7],
      ['usr-vol-07', 'zoya@blanketrun.org', 'Zoya Khan', '+91 98450 20007', '#34D399', 1, 12.9685, 77.5420, 10],
      ['usr-vol-08', 'arjun@blanketrun.org', 'Arjun Menon', '+91 98450 20008', '#818CF8', 0, null, null, 6],
      ['usr-vol-09', 'sneha@blanketrun.org', 'Sneha Patel', '+91 98450 20009', '#F472B6', 0, null, null, 5],
      ['usr-vol-10', 'vikram@blanketrun.org', 'Vikram Joshi', '+91 98450 20010', '#FBBF24', 0, null, null, 12],
      ['usr-vol-11', 'isha@blanketrun.org', 'Isha Deshmukh', '+91 98450 20011', '#22D3EE', 0, null, null, 4],
      ['usr-vol-12', 'neel@blanketrun.org', 'Neel Banerjee', '+91 98450 20012', '#A78BFA', 0, null, null, 9],
      ['usr-vol-13', 'tara@blanketrun.org', 'Tara Singh', '+91 98450 20013', '#4ADE80', 0, null, null, 6],
      ['usr-vol-14', 'siddharth@blanketrun.org', 'Siddharth Gowda', '+91 98450 20014', '#FB7185', 0, null, null, 8],
      ['usr-vol-15', 'diya@blanketrun.org', 'Diya Reddy', '+91 98450 20015', '#3B82F6', 0, null, null, 10]
    ];

    volunteers.forEach(([id, email, name, phone, color, sharing, lat, lng, count], idx) => {
      insertUser.run(
        id, email, volPass, name, phone, 'volunteer', color,
        sharing, lat, lng, sharing ? isoDaysAgo(0, -1) : null, null, count, isoDaysAgo(24 - (idx % 12))
      );
    });

    // 5 Collection Points
    const collectionPoints = [
      ['cp-01', 'Central Civic Hub', 'CP-IND', '14 MG Road, Indiranagar', 'Bengaluru', 12.9784, 77.6408, 'Meera Krishnan', '+91 80 4120 1101', '08:00 - 21:00', 350, 'active'],
      ['cp-02', 'Koramangala Care Depot', 'CP-KOR', '80 Feet Road, Block 4, Koramangala', 'Bengaluru', 12.9352, 77.6245, 'Raghav Shetty', '+91 80 4120 1102', '07:30 - 20:00', 300, 'active'],
      ['cp-03', 'Malleshwaram North Center', 'CP-MAL', '8th Cross, Sampige Road', 'Bengaluru', 13.0031, 77.5643, 'Lakshmi Narayanan', '+91 80 4120 1103', '09:00 - 19:30', 250, 'active'],
      ['cp-04', 'Jayanagar Relief Point', 'CP-JAY', '11th Main, 4th Block, Jayanagar', 'Bengaluru', 12.9299, 77.5824, 'Harish Bhat', '+91 80 4120 1104', '08:00 - 20:00', 280, 'active'],
      ['cp-05', 'Whitefield Community Drive', 'CP-WHF', 'ITPL Main Road, Brookefield', 'Bengaluru', 12.9698, 77.7100, 'Nandini Rao', '+91 80 4120 1105', '09:00 - 21:00', 220, 'active']
    ];

    const insertCP = tx.prepare(`
      INSERT INTO collection_points (
        id, name, code, address, city, latitude, longitude, contact_person, contact_phone,
        operating_hours, capacity_items, status, is_sample_data, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `);

    collectionPoints.forEach((cp, idx) => {
      insertCP.run(...cp, isoDaysAgo(22 - idx));
    });

    // 8 Shelters
    const shelters = [
      // [id, name, code, address, city, lat, lng, contact, phone, cap, curr, reqB, reqJ, availB, availJ, priority, notes]
      ['sh-01', 'Hope Harbor Night Shelter', 'SH-01', '22 Tannery Road, Frazer Town', 'Bengaluru', 12.9998, 77.6147, 'Rev. Thomas Joseph', '+91 80 2551 0101', 140, 128, 120, 75, 42, 24, 'critical', 'Sudden cold wave intake: 18 elderly residents arrived tonight.'],
      ['sh-02', 'Majestic Transit Refuge', 'SH-02', 'Subedar Chatram Road, Gandhi Nagar', 'Bengaluru', 12.9767, 77.5713, 'Sunita Kamath', '+91 80 2551 0102', 180, 162, 150, 95, 58, 35, 'critical', 'Peak winter occupancy. Urgent wool blankets and XL jackets needed.'],
      ['sh-03', 'Shanti Nilaya Women & Kids', 'SH-03', '5th Main, Ejipura', 'Bengaluru', 12.9422, 77.6288, 'Fatima Begum', '+91 80 2551 0103', 100, 88, 85, 60, 50, 32, 'medium', 'Children sizes (6-12) jackets especially helpful.'],
      ['sh-04', 'Kaveri Elders Sanctuary', 'SH-04', '18th Cross, Vijayanagar', 'Bengaluru', 12.9716, 77.5305, 'Dr. Ramesh Pai', '+91 80 2551 0104', 90, 76, 70, 45, 52, 31, 'medium', 'Thermal blankets preferred for senior wing.'],
      ['sh-05', 'Warmth Bridge Center', 'SH-05', 'Bannerghatta Main Road, BTM', 'Bengaluru', 12.9166, 77.6101, 'Kiran Gowda', '+91 80 2551 0105', 120, 98, 95, 65, 38, 22, 'critical', 'Heavy demand following temporary camp relocation.'],
      ['sh-06', 'Sunrise Family Shelter', 'SH-06', 'Old Airport Road, HAL', 'Bengaluru', 12.9591, 77.6690, 'Kavitha Sundaram', '+91 80 2551 0106', 85, 64, 60, 40, 50, 34, 'normal', 'Stocked well for next 48 hours.'],
      ['sh-07', 'Lotus Street Care Home', 'SH-07', 'JP Nagar 2nd Phase', 'Bengaluru', 12.9063, 77.5857, 'Prakash Hegde', '+91 80 2551 0107', 75, 58, 55, 35, 38, 24, 'medium', 'Moderate shortfall in men’s windproof jackets.'],
      ['sh-08', 'Dawn Haven Hostel', 'SH-08', 'Marathahalli Bridge Road', 'Bengaluru', 12.9569, 77.7011, 'Josephine Mary', '+91 80 2551 0108', 80, 54, 50, 30, 46, 28, 'normal', 'Near full coverage. Can accept minimal top-up.']
    ];

    const insertShelter = tx.prepare(`
      INSERT INTO shelters (
        id, name, code, address, city, latitude, longitude, contact_person, contact_phone,
        capacity_residents, current_residents, manager_id, is_sample_data, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `);

    const insertReq = tx.prepare(`
      INSERT INTO shelter_requirements (
        id, shelter_id, required_blankets, required_jackets, available_blankets, available_jackets,
        priority_level, notes, updated_by, version, last_updated
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `);

    // Shelter Managers (create after shelters exist or update manager_id after)
    shelters.forEach((s, idx) => {
      insertShelter.run(
        s[0], s[1], s[2], s[3], s[4], s[5], s[6], s[7], s[8], s[9], s[10], null, isoDaysAgo(21 - idx)
      );
    });

    const managers = [
      ['usr-mgr-01', 'shelter@blanketrun.org', 'Rev. Thomas Joseph', '+91 80 2551 0101', '#EF4444', 'sh-01'],
      ['usr-mgr-02', 'majestic.mgr@blanketrun.org', 'Sunita Kamath', '+91 80 2551 0102', '#F97316', 'sh-02'],
      ['usr-mgr-03', 'btm.mgr@blanketrun.org', 'Kiran Gowda', '+91 80 2551 0105', '#14B8A6', 'sh-05']
    ];

    managers.forEach(([id, email, name, phone, color, shelterId]) => {
      insertUser.run(
        id, email, shelterPass, name, phone, 'shelter_manager', color,
        0, null, null, null, shelterId, 0, isoDaysAgo(20)
      );
      tx.prepare('UPDATE shelters SET manager_id = ? WHERE id = ?').run(id, shelterId);
    });

    shelters.forEach((s, idx) => {
      const updatedBy = idx === 0 ? 'usr-mgr-01' : idx === 1 ? 'usr-mgr-02' : idx === 4 ? 'usr-mgr-03' : 'usr-admin-01';
      insertReq.run(
        `req-${s[0]}`, s[0], s[11], s[12], s[13], s[14], s[15], s[16], updatedBy, isoDaysAgo(0, -(idx + 1))
      );
    });

    // 30 Donation Bundles across 5 collection points
    // Mix: 12 available, 4 claimed, 2 picked_up, 2 in_transit, 10 delivered
    const donationBundles = [
      // AVAILABLE (12 bundles — ready for real-time claiming & double-booking testing!)
      ['don-01', 'BN-1001', 'cp-01', 'Indiranagar Runners Club', 24, 14, 'new', 'available', 'sh-01', 'critical', 0],
      ['don-02', 'BN-1002', 'cp-02', 'Koramangala Tech Collective', 18, 12, 'good', 'available', 'sh-05', 'critical', 0],
      ['don-03', 'BN-1003', 'cp-03', 'Malleshwaram Women Forum', 20, 10, 'new', 'available', 'sh-02', 'critical', 0],
      ['don-04', 'BN-1004', 'cp-04', 'Jayanagar Rotary Chapter', 15, 11, 'good', 'available', 'sh-05', 'critical', 1],
      ['don-05', 'BN-1005', 'cp-05', 'Brookefield Residents Assoc.', 16, 8, 'good', 'available', 'sh-01', 'medium', 1],
      ['don-06', 'BN-1006', 'cp-01', 'Infosys Volunteer Circle', 22, 16, 'new', 'available', 'sh-02', 'critical', 1],
      ['don-07', 'BN-1007', 'cp-02', 'HSR Green Hands', 12, 10, 'fair', 'available', 'sh-03', 'medium', 1],
      ['don-08', 'BN-1008', 'cp-03', 'Orion Alumni Drive', 14, 9, 'good', 'available', 'sh-04', 'medium', 2],
      ['don-09', 'BN-1009', 'cp-04', 'South Bangalore Book Club', 10, 8, 'good', 'available', 'sh-07', 'medium', 2],
      ['don-10', 'BN-1010', 'cp-05', 'Whitefield Winter Angels', 18, 12, 'new', 'available', 'sh-06', 'normal', 2],
      ['don-11', 'BN-1011', 'cp-01', 'Anonymous Donor', 12, 6, 'good', 'available', 'sh-03', 'medium', 2],
      ['don-12', 'BN-1012', 'cp-02', 'St. John Medical Staff', 20, 15, 'new', 'available', 'sh-02', 'critical', 0],

      // CLAIMED (4 active claims)
      ['don-13', 'BN-1013', 'cp-01', 'Domlur Youth Group', 16, 10, 'good', 'reserved', 'sh-01', 'critical', 0, 'claimed', 'usr-vol-01'],
      ['don-14', 'BN-1014', 'cp-03', 'Yeshwanthpur Traders Guild', 14, 9, 'good', 'reserved', 'sh-02', 'critical', 1, 'claimed', 'usr-vol-03'],
      ['don-15', 'BN-1015', 'cp-04', 'Basavanagudi Heritage Trust', 12, 7, 'good', 'reserved', 'sh-07', 'medium', 1, 'claimed', 'usr-vol-04'],
      ['don-16', 'BN-1016', 'cp-05', 'EPIP Campus Drive', 15, 10, 'new', 'reserved', 'sh-06', 'normal', 1, 'claimed', 'usr-vol-06'],

      // PICKED UP (2)
      ['don-17', 'BN-1017', 'cp-02', 'BTM Community Kitchen', 18, 11, 'good', 'picked_up', 'sh-05', 'critical', 0, 'picked_up', 'usr-vol-02'],
      ['don-18', 'BN-1018', 'cp-03', 'Sadashivanagar Civic Group', 15, 12, 'new', 'picked_up', 'sh-04', 'medium', 0, 'picked_up', 'usr-vol-05'],

      // IN TRANSIT (2)
      ['don-19', 'BN-1019', 'cp-01', 'Ulsoor Lake Walkers', 20, 14, 'good', 'picked_up', 'sh-01', 'critical', 0, 'in_transit', 'usr-vol-07'],
      ['don-20', 'BN-1020', 'cp-04', 'Jayanagar 3rd Block Seniors', 16, 8, 'good', 'picked_up', 'sh-05', 'critical', 0, 'in_transit', 'usr-vol-01'],

      // DELIVERED (10 completed across the last 7 days for rich charts!)
      ['don-21', 'BN-1021', 'cp-01', 'MG Road Bankers Guild', 25, 15, 'new', 'delivered', 'sh-01', 'critical', 1, 'delivered', 'usr-vol-01'],
      ['don-22', 'BN-1022', 'cp-02', 'Sony Signal Volunteers', 18, 12, 'good', 'delivered', 'sh-03', 'medium', 1, 'delivered', 'usr-vol-02'],
      ['don-23', 'BN-1023', 'cp-03', 'IISc Student Welfare', 22, 14, 'new', 'delivered', 'sh-02', 'critical', 2, 'delivered', 'usr-vol-05'],
      ['don-24', 'BN-1024', 'cp-04', 'VV Puram Food Street Guild', 16, 10, 'good', 'delivered', 'sh-07', 'medium', 2, 'delivered', 'usr-vol-10'],
      ['don-25', 'BN-1025', 'cp-05', 'Varthur Lake Collective', 14, 9, 'good', 'delivered', 'sh-08', 'normal', 3, 'delivered', 'usr-vol-12'],
      ['don-26', 'BN-1026', 'cp-01', 'Lavelle Road Boutique Drive', 20, 18, 'new', 'delivered', 'sh-02', 'critical', 3, 'delivered', 'usr-vol-15'],
      ['don-27', 'BN-1027', 'cp-02', 'Christ Campus NSS', 24, 16, 'good', 'delivered', 'sh-05', 'critical', 4, 'delivered', 'usr-vol-03'],
      ['don-28', 'BN-1028', 'cp-03', 'Rajajinagar Youth Club', 15, 11, 'fair', 'delivered', 'sh-04', 'medium', 5, 'delivered', 'usr-vol-07'],
      ['don-29', 'BN-1029', 'cp-04', 'Jayanagar Medical Assoc.', 19, 13, 'new', 'delivered', 'sh-01', 'critical', 5, 'delivered', 'usr-vol-14'],
      ['don-30', 'BN-1030', 'cp-05', 'Kundalahalli IT Volunteers', 16, 12, 'good', 'delivered', 'sh-06', 'normal', 6, 'delivered', 'usr-vol-08']
    ];

    const cpMap = Object.fromEntries(collectionPoints.map((c) => [c[0], { lat: c[5], lng: c[6], name: c[1] }]));
    const shMap = Object.fromEntries(shelters.map((s) => [s[0], { lat: s[5], lng: s[6], name: s[1] }]));

    const inventoryTotals = {};
    for (const cp of collectionPoints) {
      inventoryTotals[cp[0]] = {
        available_blankets: 0,
        available_jackets: 0,
        reserved_blankets: 0,
        reserved_jackets: 0,
        total_collected_blankets: 0,
        total_collected_jackets: 0
      };
    }

    const insertDonation = tx.prepare(`
      INSERT INTO donations (
        id, bundle_code, collection_point_id, donor_name, donor_phone,
        blankets_qty, jackets_qty, condition, status, notes, recorded_by, is_sample_data, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'usr-admin-01', 1, ?, ?)
    `);

    const insertTask = tx.prepare(`
      INSERT INTO pickup_tasks (
        id, task_code, donation_id, collection_point_id, target_shelter_id,
        blankets_qty, jackets_qty, priority_level, status, claimed_by, claimed_at,
        picked_up_at, completed_at, lock_version, instructions, is_sample_data, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `);

    const insertDelivery = tx.prepare(`
      INSERT INTO deliveries (
        id, pickup_task_id, volunteer_id, collection_point_id, shelter_id, original_shelter_id,
        blankets_planned, jackets_planned, blankets_delivered, jackets_delivered,
        distance_km, estimated_minutes, status, confirmed_by_shelter, confirmed_by, confirmed_at,
        proof_notes, started_at, delivered_at, is_sample_data, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `);

    donationBundles.forEach((b, idx) => {
      const [id, code, cpId, donor, bQty, jQty, condition, donStatus, targetSh, priority, daysAgo, taskStatusArg, volId] = b;
      const taskStatus = taskStatusArg || 'available';
      const createdAt = isoDaysAgo(daysAgo, -(idx % 8));
      const updatedAt = isoDaysAgo(Math.max(0, daysAgo - 1), -(idx % 4));

      insertDonation.run(
        id, code, cpId, donor, `+91 98800 ${String(1000 + idx)}`,
        bQty, jQty, condition, donStatus,
        taskStatus === 'available' ? 'Packaged and sealed at front desk for immediate pickup.' : `Assigned to route for ${shMap[targetSh].name}.`,
        createdAt, updatedAt
      );

      // Update inventory aggregates cleanly
      const inv = inventoryTotals[cpId];
      inv.total_collected_blankets += bQty;
      inv.total_collected_jackets += jQty;
      if (taskStatus === 'available') {
        inv.available_blankets += bQty;
        inv.available_jackets += jQty;
      } else if (['claimed', 'picked_up', 'in_transit'].includes(taskStatus)) {
        inv.reserved_blankets += bQty;
        inv.reserved_jackets += jQty;
      }

      const taskId = `tsk-${String(idx + 1).padStart(2, '0')}`;
      const taskCode = `PK-${2001 + idx}`;
      const claimedAt = volId ? isoDaysAgo(daysAgo, -2) : null;
      const pickedUpAt = ['picked_up', 'in_transit', 'delivered'].includes(taskStatus) ? isoDaysAgo(daysAgo, -1) : null;
      const completedAt = taskStatus === 'delivered' ? isoDaysAgo(daysAgo, 0) : null;
      const lockVersion = volId ? (taskStatus === 'delivered' ? 4 : taskStatus === 'in_transit' ? 3 : taskStatus === 'picked_up' ? 2 : 1) : 0;

      insertTask.run(
        taskId, taskCode, id, cpId, targetSh, bQty, jQty, priority, taskStatus,
        volId || null, claimedAt, pickedUpAt, completedAt, lockVersion,
        `Handle with care. Call ${cpMap[cpId].name} reception 10 min before arrival.`,
        createdAt, updatedAt
      );

      if (volId) {
        const dist = calculateDistanceKm(cpMap[cpId].lat, cpMap[cpId].lng, shMap[targetSh].lat, shMap[targetSh].lng);
        const eta = estimateTravelMinutes(dist);
        const isDelivered = taskStatus === 'delivered';
        const shelterMgr = targetSh === 'sh-01' ? 'usr-mgr-01' : targetSh === 'sh-02' ? 'usr-mgr-02' : targetSh === 'sh-05' ? 'usr-mgr-03' : 'usr-admin-01';

        insertDelivery.run(
          `del-${String(idx + 1).padStart(2, '0')}`,
          taskId,
          volId,
          cpId,
          targetSh,
          targetSh,
          bQty,
          jQty,
          isDelivered ? bQty : 0,
          isDelivered ? jQty : 0,
          dist,
          eta,
          taskStatus,
          isDelivered ? 1 : 0,
          isDelivered ? shelterMgr : null,
          isDelivered ? completedAt : null,
          isDelivered ? 'Received in good condition and logged into shelter ledger.' : null,
          claimedAt,
          completedAt,
          updatedAt
        );
      }
    });

    const insertInv = tx.prepare(`
      INSERT INTO inventory (
        id, collection_point_id, available_blankets, available_jackets,
        reserved_blankets, reserved_jackets, total_collected_blankets, total_collected_jackets,
        low_stock_threshold, last_updated
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 18, ?)
    `);

    collectionPoints.forEach((cp, idx) => {
      const inv = inventoryTotals[cp[0]];
      insertInv.run(
        `inv-${cp[0]}`, cp[0],
        inv.available_blankets, inv.available_jackets,
        inv.reserved_blankets, inv.reserved_jackets,
        inv.total_collected_blankets, inv.total_collected_jackets,
        isoDaysAgo(0, -idx)
      );
    });

    // Seed Notifications
    const insertNotif = tx.prepare(`
      INSERT INTO notifications (id, user_id, role_target, type, title, message, entity_type, entity_id, is_read, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const notifs = [
      ['ntf-01', null, 'admin', 'urgent', 'Critical Shortage Alert', 'Hope Harbor Night Shelter needs 78 more blankets and 51 jackets tonight.', 'shelter', 'sh-01', 0, isoDaysAgo(0, -1)],
      ['ntf-02', null, 'volunteer', 'urgent', 'High-Priority Pickups Available', '4 critical donation bundles are waiting for immediate volunteer dispatch.', 'pickup_task', 'tsk-01', 0, isoDaysAgo(0, -2)],
      ['ntf-03', 'usr-vol-01', null, 'info', 'Active Route Reminder', 'Bundle PK-2020 (16 blankets, 8 jackets) is in transit to Warmth Bridge Center.', 'delivery', 'del-20', 0, isoDaysAgo(0, -1)],
      ['ntf-04', 'usr-vol-02', null, 'shelter_change', 'Shelter Demand Monitoring', 'Warmth Bridge Center reported high cold-wave occupancy. Confirm exact drop count before arrival.', 'shelter', 'sh-05', 0, isoDaysAgo(0, -3)],
      ['ntf-05', 'usr-mgr-01', null, 'info', 'Incoming Delivery En Route', 'Zoya Khan is in transit with 20 blankets & 14 jackets (ETA ~18 mins).', 'delivery', 'del-19', 0, isoDaysAgo(0, -1)],
      ['ntf-06', null, 'admin', 'success', 'Batch Delivery Confirmed', 'MG Road Bankers Guild bundle (25 blankets, 15 jackets) confirmed received by Hope Harbor.', 'delivery', 'del-21', 1, isoDaysAgo(1, -2)]
    ];
    notifs.forEach((n) => insertNotif.run(...n));

    // Seed Transaction History (Audit Log)
    const insertTx = tx.prepare(`
      INSERT INTO transaction_history (id, action, entity_type, entity_id, actor_id, actor_name, actor_role, summary, details, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const history = [
      ['tx-01', 'DELIVERY_CONFIRMED', 'delivery', 'del-21', 'usr-mgr-01', 'Rev. Thomas Joseph', 'shelter_manager', 'Confirmed receipt of BN-1021 (25 blankets, 15 jackets) at Hope Harbor', JSON.stringify({ bundle: 'BN-1021', blankets: 25, jackets: 15 }), isoDaysAgo(1, -1)],
      ['tx-02', 'PICKUP_CLAIMED', 'pickup_task', 'tsk-13', 'usr-vol-01', 'Maya Sharma', 'volunteer', 'Maya Sharma claimed bundle PK-2013 (16 blankets, 10 jackets)', JSON.stringify({ task_code: 'PK-2013', lock_version: 1 }), isoDaysAgo(0, -4)],
      ['tx-03', 'STATUS_UPDATED', 'delivery', 'del-17', 'usr-vol-02', 'Rohan Nair', 'volunteer', 'Rohan Nair marked PK-2017 as Picked Up from Koramangala Care Depot', JSON.stringify({ from: 'claimed', to: 'picked_up' }), isoDaysAgo(0, -3)],
      ['tx-04', 'STATUS_UPDATED', 'delivery', 'del-19', 'usr-vol-07', 'Zoya Khan', 'volunteer', 'Zoya Khan marked PK-2019 as In Transit to Hope Harbor Night Shelter', JSON.stringify({ from: 'picked_up', to: 'in_transit' }), isoDaysAgo(0, -2)],
      ['tx-05', 'SHELTER_NEED_UPDATED', 'shelter', 'sh-01', 'usr-mgr-01', 'Rev. Thomas Joseph', 'shelter_manager', 'Hope Harbor Night Shelter priority escalated to CRITICAL (120 blankets, 75 jackets)', JSON.stringify({ priority: 'critical', required_blankets: 120, required_jackets: 75 }), isoDaysAgo(0, -2)],
      ['tx-06', 'DONATION_ADDED', 'donation', 'don-12', 'usr-admin-01', 'Aarav Mehta', 'admin', 'Added donation bundle BN-1012 (20 blankets, 15 jackets) at Koramangala Care Depot', JSON.stringify({ donor: 'St. John Medical Staff', blankets: 20, jackets: 15 }), isoDaysAgo(0, -1)],
      ['tx-07', 'SYSTEM_SEEDED', 'system', 'demo', 'usr-admin-01', 'System Seed', 'admin', 'Sample dataset initialized: 5 collection points, 8 shelters, 15 volunteers, 30 bundles', JSON.stringify({ is_sample_data: true }), isoDaysAgo(0, -1)]
    ];
    history.forEach((h) => insertTx.run(...h));
  });

  return { seeded: true };
}

// Allow direct CLI execution: node src/db/seed.js --reset
if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  const reset = process.argv.includes('--reset');
  const result = seedDatabase({ reset });
  console.log(result.seeded ? 'BLANKET RUN sample data seeded successfully.' : result.reason);
}
