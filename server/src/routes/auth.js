import { Router } from 'express';
import { getDb } from '../db/database.js';
import { generateId, hashPassword, signToken, verifyPassword } from '../utils/crypto.js';
import { requireAuth, sanitizeUser } from '../middleware/auth.js';
import { logTransaction } from '../services/notifications.js';
import { env } from '../config/env.js';

const router = Router();

const DEMO_COLORS = ['#14B8A6', '#3B82F6', '#F97316', '#38BDF8', '#2DD4BF', '#818CF8', '#FB923C'];

router.get('/mode', (req, res) => {
  res.json({
    mode: env.isSupabaseConfigured ? 'supabase' : 'local_sqlite_sse',
    realtime: env.isSupabaseConfigured ? 'supabase_realtime' : 'sse',
    transactions: env.isSupabaseConfigured ? 'postgres_rpc_for_update' : 'sqlite_begin_immediate'
  });
});

// Safe demo accounts list for quick login UI (clearly labeled as sample accounts)
router.get('/demo-accounts', (req, res) => {
  const db = getDb();
  const rows = db.prepare(`
    SELECT u.id, u.email, u.full_name, u.role, u.avatar_color, u.assigned_shelter_id, s.name AS shelter_name
    FROM users u
    LEFT JOIN shelters s ON s.id = u.assigned_shelter_id
    WHERE u.email IN ('admin@blanketrun.org', 'maya@blanketrun.org', 'rohan@blanketrun.org', 'shelter@blanketrun.org')
    ORDER BY CASE u.role WHEN 'admin' THEN 1 WHEN 'volunteer' THEN 2 ELSE 3 END, u.email ASC
  `).all();

  const passwordHints = {
    'admin@blanketrun.org': 'Admin@123',
    'maya@blanketrun.org': 'Volunteer@123',
    'rohan@blanketrun.org': 'Volunteer@123',
    'shelter@blanketrun.org': 'Shelter@123'
  };

  res.json({
    accounts: rows.map((r) => ({ ...r, demo_password: passwordHints[r.email] }))
  });
});

router.post('/register', (req, res) => {
  const { email, password, full_name, phone, role = 'volunteer' } = req.body || {};

  if (!email || !password || !full_name) {
    return res.status(400).json({ error: 'Full name, email, and password are required.' });
  }
  const normalizedEmail = String(email).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    return res.status(400).json({ error: 'Please provide a valid email address.' });
  }
  if (String(password).length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }
  // Self-registration defaults to volunteer; shelter_manager allowed for demo convenience, never admin
  const safeRole = role === 'shelter_manager' ? 'shelter_manager' : 'volunteer';

  const db = getDb();
  const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
  if (exists) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  const id = generateId('usr');
  const passwordHash = hashPassword(String(password));
  const color = DEMO_COLORS[Math.floor(Math.random() * DEMO_COLORS.length)];

  db.prepare(`
    INSERT INTO users (id, email, password_hash, full_name, phone, role, avatar_color, is_active, is_sample_data)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0)
  `).run(id, normalizedEmail, passwordHash, String(full_name).trim(), phone ? String(phone).trim() : null, safeRole, color);

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  logTransaction(db, {
    action: 'USER_REGISTERED',
    entityType: 'user',
    entityId: id,
    actor: user,
    summary: `New ${safeRole} registered: ${user.full_name} (${user.email})`
  });

  const token = signToken({ sub: user.id, role: user.role, email: user.email });
  res.status(201).json({ token, user: sanitizeUser(user) });
});

router.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(normalizedEmail);

  if (!user || !verifyPassword(String(password), user.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }
  if (!user.is_active) {
    return res.status(403).json({ error: 'This account has been deactivated. Contact an administrator.' });
  }

  const token = signToken({ sub: user.id, role: user.role, email: user.email });
  res.json({ token, user: sanitizeUser(user) });
});

router.get('/me', requireAuth, (req, res) => {
  const db = getDb();
  let assignedShelter = null;
  if (req.user.assigned_shelter_id) {
    assignedShelter = db.prepare('SELECT id, name, code, address FROM shelters WHERE id = ?').get(req.user.assigned_shelter_id);
  }
  res.json({ user: { ...req.safeUser, assigned_shelter: assignedShelter } });
});

router.patch('/location', requireAuth, (req, res) => {
  const { enabled, lat, lng } = req.body || {};
  const db = getDb();

  if (!enabled) {
    db.prepare(`
      UPDATE users
      SET location_sharing_enabled = 0, updated_at = datetime('now')
      WHERE id = ?
    `).run(req.user.id);
    return res.json({ location_sharing_enabled: false });
  }

  const latitude = Number(lat);
  const longitude = Number(lng);
  if (Number.isNaN(latitude) || Number.isNaN(longitude)) {
    return res.status(400).json({ error: 'Valid latitude and longitude are required when enabling location sharing.' });
  }

  db.prepare(`
    UPDATE users
    SET location_sharing_enabled = 1, current_lat = ?, current_lng = ?, location_updated_at = datetime('now'), updated_at = datetime('now')
    WHERE id = ?
  `).run(latitude, longitude, req.user.id);

  res.json({ location_sharing_enabled: true, lat: latitude, lng: longitude });
});

export default router;
