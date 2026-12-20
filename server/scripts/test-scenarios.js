import assert from 'node:assert/strict';
import { getDb } from '../src/db/database.js';
import { seedDatabase } from '../src/db/seed.js';
import { cancelPickupTask, claimPickupTask, updateDeliveryStatus } from '../src/services/allocation.js';
import { evaluateActiveDeliveriesForShelter, findAlternativeShelters } from '../src/services/shelterNeeds.js';

console.log('=== BLANKET RUN Automated Verification Suite ===\n');

// Reset to clean deterministic demo data
seedDatabase({ reset: true });
const db = getDb();

// 1. Verify exact demo data counts
const counts = {
  collection_points: db.prepare('SELECT COUNT(*) c FROM collection_points').get().c,
  shelters: db.prepare('SELECT COUNT(*) c FROM shelters').get().c,
  volunteers: db.prepare("SELECT COUNT(*) c FROM users WHERE role = 'volunteer'").get().c,
  donations: db.prepare('SELECT COUNT(*) c FROM donations').get().c,
  deliveries: db.prepare('SELECT COUNT(*) c FROM deliveries').get().c
};
console.log('1) Demo Data Counts:', counts);
assert.equal(counts.collection_points, 5, 'Expected 5 collection points');
assert.equal(counts.shelters, 8, 'Expected 8 shelters');
assert.equal(counts.volunteers, 15, 'Expected 15 volunteers');
assert.equal(counts.donations, 30, 'Expected 30 donation bundles');
assert.ok(counts.deliveries >= 10, 'Expected multiple active & completed deliveries');
console.log('   PASS: All demo seed counts verified!\n');

// 2. Test Double-Booking Prevention with 2 distinct volunteer accounts
const volA = db.prepare("SELECT * FROM users WHERE email = 'maya@blanketrun.org'").get();
const volB = db.prepare("SELECT * FROM users WHERE email = 'rohan@blanketrun.org'").get();
const availableTask = db.prepare("SELECT * FROM pickup_tasks WHERE status = 'available' LIMIT 1").get();
const invBefore = db.prepare('SELECT * FROM inventory WHERE collection_point_id = ?').get(availableTask.collection_point_id);

console.log(`2) Atomic Double-Booking Test on ${availableTask.task_code} (${availableTask.blankets_qty}B, ${availableTask.jackets_qty}J)`);
let won = 0;
let blocked = 0;
let winner = null;
for (const vol of [volA, volB]) {
  try {
    claimPickupTask({ taskId: availableTask.id, volunteer: vol });
    won += 1;
    winner = vol;
    console.log(`   [WINNER] ${vol.full_name} acquired atomic lock!`);
  } catch (err) {
    assert.equal(err.status, 409, 'Expected 409 Conflict for duplicate claim');
    assert.equal(err.code, 'ALREADY_CLAIMED');
    blocked += 1;
    console.log(`   [BLOCKED 409] ${vol.full_name} rejected -> "${err.message}"`);
  }
}
assert.equal(won, 1, 'Exactly ONE volunteer must succeed');
assert.equal(blocked, 1, 'Second volunteer must be blocked');

const invAfterClaim = db.prepare('SELECT * FROM inventory WHERE collection_point_id = ?').get(availableTask.collection_point_id);
assert.equal(invAfterClaim.available_blankets, invBefore.available_blankets - availableTask.blankets_qty);
assert.equal(invAfterClaim.reserved_blankets, invBefore.reserved_blankets + availableTask.blankets_qty);
console.log('   PASS: Inventory atomically reserved & duplicate claim prevented!\n');

// 3. Test Cancel / Release back to available inventory
console.log('3) Testing Cancel & Release back to available inventory...');
cancelPickupTask({ taskId: availableTask.id, actor: winner, reason: 'Automated release check' });
const invAfterCancel = db.prepare('SELECT * FROM inventory WHERE collection_point_id = ?').get(availableTask.collection_point_id);
const taskAfterCancel = db.prepare('SELECT * FROM pickup_tasks WHERE id = ?').get(availableTask.id);
assert.equal(taskAfterCancel.status, 'available');
assert.equal(taskAfterCancel.claimed_by, null);
assert.equal(invAfterCancel.available_blankets, invBefore.available_blankets);
assert.equal(invAfterCancel.reserved_blankets, invBefore.reserved_blankets);
console.log('   PASS: Task released & inventory fully restored!\n');

// 4. Test Volunteer B can now claim and complete full delivery lifecycle (claimed -> picked_up -> in_transit -> delivered)
console.log('4) Testing full claim -> picked_up -> in_transit -> delivered lifecycle...');
const claim2 = claimPickupTask({ taskId: availableTask.id, volunteer: volB });
const shelterBefore = db.prepare('SELECT * FROM shelter_requirements WHERE shelter_id = ?').get(availableTask.target_shelter_id);
updateDeliveryStatus({ taskId: availableTask.id, nextStatus: 'picked_up', actor: volB });
updateDeliveryStatus({ taskId: availableTask.id, nextStatus: 'in_transit', actor: volB });
updateDeliveryStatus({ taskId: availableTask.id, nextStatus: 'delivered', actor: volB, proofNotes: 'Test handover complete.' });
const shelterAfter = db.prepare('SELECT * FROM shelter_requirements WHERE shelter_id = ?').get(availableTask.target_shelter_id);
assert.equal(shelterAfter.available_blankets, shelterBefore.available_blankets + availableTask.blankets_qty);
assert.equal(shelterAfter.available_jackets, shelterBefore.available_jackets + availableTask.jackets_qty);
console.log(`   PASS: Delivery ${claim2.delivery_id} completed and shelter stock increased by +${availableTask.blankets_qty}B / +${availableTask.jackets_qty}J!\n`);

// 5. Test Smart Shelter Need Change & Over-Delivery Prevention + Alternative Suggestion
console.log('5) Testing Smart Shelter Need Change & Over-Delivery Guard...');
const activeDel = db.prepare("SELECT d.*, t.id AS task_id FROM deliveries d JOIN pickup_tasks t ON t.id = d.pickup_task_id WHERE d.status = 'in_transit' LIMIT 1").get();
const activeVol = db.prepare('SELECT * FROM users WHERE id = ?').get(activeDel.volunteer_id);

// Reduce shelter requirement so the incoming delivery exceeds remaining shortage
db.prepare('UPDATE shelter_requirements SET required_blankets = available_blankets + 5, required_jackets = available_jackets + 2 WHERE shelter_id = ?').run(activeDel.shelter_id);
const alerts = evaluateActiveDeliveriesForShelter(db, activeDel.shelter_id);
assert.ok(alerts.length >= 1, 'Expected over-delivery alert after shelter requirement drop');
console.log(`   Alert triggered for ${alerts[0].task_code}: excess ${alerts[0].excess_blankets}B / ${alerts[0].excess_jackets}J`);
assert.ok(alerts[0].alternatives.length >= 1, 'Expected nearby alternative shelter recommendations');
console.log(`   Top alternative shelter: ${alerts[0].alternatives[0].name} (${alerts[0].alternatives[0].distance_km} km)`);

let overBlocked = false;
try {
  updateDeliveryStatus({ taskId: activeDel.task_id, nextStatus: 'delivered', actor: activeVol });
} catch (err) {
  assert.equal(err.code, 'OVER_DELIVERY_PREVENTED');
  overBlocked = true;
  console.log(`   [OVER-DELIVERY BLOCKED] "${err.message}"`);
}
assert.equal(overBlocked, true, 'Over-delivery must be prevented!');

const altDirect = findAlternativeShelters(db, {
  originLat: 12.9784,
  originLng: 77.6408,
  excludeShelterId: activeDel.shelter_id,
  blanketsQty: 20,
  jacketsQty: 10
});
assert.ok(altDirect.length > 0);
console.log('   PASS: Dynamic shortage recalculation, over-delivery prevention, and alternative suggestions verified!\n');

// Restore clean demo seed so user starts fresh with rich populated dashboard
seedDatabase({ reset: true });
console.log('=== ALL 5 VERIFICATION SUITES PASSED === (Demo database restored to clean seeded state)');
