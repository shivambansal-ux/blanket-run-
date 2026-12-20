export const SCHEMA_SQL = `
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;
PRAGMA busy_timeout = 5000;

-- 1. USERS
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  phone TEXT,
  role TEXT NOT NULL CHECK (role IN ('admin', 'volunteer', 'shelter_manager')),
  avatar_color TEXT NOT NULL DEFAULT '#3B82F6',
  is_active INTEGER NOT NULL DEFAULT 1,
  location_sharing_enabled INTEGER NOT NULL DEFAULT 0,
  current_lat REAL,
  current_lng REAL,
  location_updated_at TEXT,
  assigned_shelter_id TEXT,
  completed_deliveries_count INTEGER NOT NULL DEFAULT 0,
  is_sample_data INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (assigned_shelter_id) REFERENCES shelters(id) ON DELETE SET NULL
);

-- 2. COLLECTION_POINTS
CREATE TABLE IF NOT EXISTS collection_points (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  code TEXT UNIQUE NOT NULL,
  address TEXT NOT NULL,
  city TEXT NOT NULL,
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  contact_person TEXT,
  contact_phone TEXT,
  operating_hours TEXT NOT NULL DEFAULT '08:00 - 20:00',
  capacity_items INTEGER NOT NULL DEFAULT 300 CHECK (capacity_items > 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'full', 'inactive')),
  is_sample_data INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 3. DONATIONS
CREATE TABLE IF NOT EXISTS donations (
  id TEXT PRIMARY KEY,
  bundle_code TEXT UNIQUE NOT NULL,
  collection_point_id TEXT NOT NULL,
  donor_name TEXT NOT NULL DEFAULT 'Anonymous Donor',
  donor_phone TEXT,
  blankets_qty INTEGER NOT NULL DEFAULT 0 CHECK (blankets_qty >= 0),
  jackets_qty INTEGER NOT NULL DEFAULT 0 CHECK (jackets_qty >= 0),
  condition TEXT NOT NULL DEFAULT 'good' CHECK (condition IN ('new', 'good', 'fair')),
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'reserved', 'picked_up', 'delivered', 'cancelled')),
  notes TEXT,
  recorded_by TEXT,
  is_sample_data INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (blankets_qty + jackets_qty > 0),
  FOREIGN KEY (collection_point_id) REFERENCES collection_points(id) ON DELETE RESTRICT,
  FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE SET NULL
);

-- 4. INVENTORY
CREATE TABLE IF NOT EXISTS inventory (
  id TEXT PRIMARY KEY,
  collection_point_id TEXT UNIQUE NOT NULL,
  available_blankets INTEGER NOT NULL DEFAULT 0 CHECK (available_blankets >= 0),
  available_jackets INTEGER NOT NULL DEFAULT 0 CHECK (available_jackets >= 0),
  reserved_blankets INTEGER NOT NULL DEFAULT 0 CHECK (reserved_blankets >= 0),
  reserved_jackets INTEGER NOT NULL DEFAULT 0 CHECK (reserved_jackets >= 0),
  total_collected_blankets INTEGER NOT NULL DEFAULT 0 CHECK (total_collected_blankets >= 0),
  total_collected_jackets INTEGER NOT NULL DEFAULT 0 CHECK (total_collected_jackets >= 0),
  low_stock_threshold INTEGER NOT NULL DEFAULT 15,
  last_updated TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (collection_point_id) REFERENCES collection_points(id) ON DELETE CASCADE
);

-- 5. SHELTERS
CREATE TABLE IF NOT EXISTS shelters (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  code TEXT UNIQUE NOT NULL,
  address TEXT NOT NULL,
  city TEXT NOT NULL,
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  contact_person TEXT,
  contact_phone TEXT,
  capacity_residents INTEGER NOT NULL DEFAULT 100 CHECK (capacity_residents > 0),
  current_residents INTEGER NOT NULL DEFAULT 0 CHECK (current_residents >= 0),
  manager_id TEXT,
  is_sample_data INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (manager_id) REFERENCES users(id) ON DELETE SET NULL
);

-- 6. SHELTER_REQUIREMENTS
CREATE TABLE IF NOT EXISTS shelter_requirements (
  id TEXT PRIMARY KEY,
  shelter_id TEXT UNIQUE NOT NULL,
  required_blankets INTEGER NOT NULL DEFAULT 0 CHECK (required_blankets >= 0),
  required_jackets INTEGER NOT NULL DEFAULT 0 CHECK (required_jackets >= 0),
  available_blankets INTEGER NOT NULL DEFAULT 0 CHECK (available_blankets >= 0),
  available_jackets INTEGER NOT NULL DEFAULT 0 CHECK (available_jackets >= 0),
  priority_level TEXT NOT NULL DEFAULT 'normal' CHECK (priority_level IN ('critical', 'medium', 'normal')),
  notes TEXT,
  updated_by TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  last_updated TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (shelter_id) REFERENCES shelters(id) ON DELETE CASCADE,
  FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
);

-- 7. PICKUP_TASKS
CREATE TABLE IF NOT EXISTS pickup_tasks (
  id TEXT PRIMARY KEY,
  task_code TEXT UNIQUE NOT NULL,
  donation_id TEXT UNIQUE NOT NULL,
  collection_point_id TEXT NOT NULL,
  target_shelter_id TEXT,
  blankets_qty INTEGER NOT NULL DEFAULT 0 CHECK (blankets_qty >= 0),
  jackets_qty INTEGER NOT NULL DEFAULT 0 CHECK (jackets_qty >= 0),
  priority_level TEXT NOT NULL DEFAULT 'medium' CHECK (priority_level IN ('critical', 'medium', 'normal')),
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'claimed', 'picked_up', 'in_transit', 'delivered', 'cancelled')),
  claimed_by TEXT,
  claimed_at TEXT,
  picked_up_at TEXT,
  completed_at TEXT,
  lock_version INTEGER NOT NULL DEFAULT 0,
  instructions TEXT,
  is_sample_data INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (donation_id) REFERENCES donations(id) ON DELETE CASCADE,
  FOREIGN KEY (collection_point_id) REFERENCES collection_points(id) ON DELETE RESTRICT,
  FOREIGN KEY (target_shelter_id) REFERENCES shelters(id) ON DELETE SET NULL,
  FOREIGN KEY (claimed_by) REFERENCES users(id) ON DELETE SET NULL
);

-- 8. DELIVERIES
CREATE TABLE IF NOT EXISTS deliveries (
  id TEXT PRIMARY KEY,
  pickup_task_id TEXT UNIQUE NOT NULL,
  volunteer_id TEXT NOT NULL,
  collection_point_id TEXT NOT NULL,
  shelter_id TEXT NOT NULL,
  original_shelter_id TEXT,
  blankets_planned INTEGER NOT NULL DEFAULT 0,
  jackets_planned INTEGER NOT NULL DEFAULT 0,
  blankets_delivered INTEGER NOT NULL DEFAULT 0,
  jackets_delivered INTEGER NOT NULL DEFAULT 0,
  distance_km REAL NOT NULL DEFAULT 0,
  estimated_minutes INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'claimed' CHECK (status IN ('claimed', 'picked_up', 'in_transit', 'delivered', 'cancelled')),
  rerouted_reason TEXT,
  confirmed_by_shelter INTEGER NOT NULL DEFAULT 0,
  confirmed_by TEXT,
  confirmed_at TEXT,
  proof_notes TEXT,
  started_at TEXT NOT NULL DEFAULT (datetime('now')),
  delivered_at TEXT,
  is_sample_data INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (pickup_task_id) REFERENCES pickup_tasks(id) ON DELETE CASCADE,
  FOREIGN KEY (volunteer_id) REFERENCES users(id) ON DELETE RESTRICT,
  FOREIGN KEY (collection_point_id) REFERENCES collection_points(id) ON DELETE RESTRICT,
  FOREIGN KEY (shelter_id) REFERENCES shelters(id) ON DELETE RESTRICT,
  FOREIGN KEY (original_shelter_id) REFERENCES shelters(id) ON DELETE SET NULL,
  FOREIGN KEY (confirmed_by) REFERENCES users(id) ON DELETE SET NULL
);

-- 9. NOTIFICATIONS
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  role_target TEXT CHECK (role_target IN ('admin', 'volunteer', 'shelter_manager', 'all')),
  type TEXT NOT NULL CHECK (type IN ('info', 'success', 'warning', 'conflict', 'urgent', 'shelter_change')),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  entity_type TEXT,
  entity_id TEXT,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 10. TRANSACTION_HISTORY
CREATE TABLE IF NOT EXISTS transaction_history (
  id TEXT PRIMARY KEY,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  actor_id TEXT,
  actor_name TEXT,
  actor_role TEXT,
  summary TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE SET NULL
);

-- INDEXES
CREATE INDEX IF NOT EXISTS idx_donations_collection_point ON donations(collection_point_id);
CREATE INDEX IF NOT EXISTS idx_donations_status ON donations(status);
CREATE INDEX IF NOT EXISTS idx_pickup_tasks_status ON pickup_tasks(status);
CREATE INDEX IF NOT EXISTS idx_pickup_tasks_claimed_by ON pickup_tasks(claimed_by);
CREATE INDEX IF NOT EXISTS idx_pickup_tasks_target_shelter ON pickup_tasks(target_shelter_id);
CREATE INDEX IF NOT EXISTS idx_deliveries_volunteer ON deliveries(volunteer_id);
CREATE INDEX IF NOT EXISTS idx_deliveries_shelter ON deliveries(shelter_id);
CREATE INDEX IF NOT EXISTS idx_deliveries_status ON deliveries(status);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_transaction_history_created ON transaction_history(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_transaction_history_entity ON transaction_history(entity_type, entity_id);
`;
