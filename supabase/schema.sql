-- =============================================================================
-- BLANKET RUN – Production PostgreSQL / Supabase Database Schema
-- Every Blanket Counts, Every Delivery Matters.
-- Run this file inside the Supabase SQL Editor to deploy the full schema.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. USERS (Profiles extending auth.users when using Supabase Auth)
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT, -- Unused when Supabase Auth handles passwords
  full_name TEXT NOT NULL,
  phone TEXT,
  role TEXT NOT NULL CHECK (role IN ('admin', 'volunteer', 'shelter_manager')),
  avatar_color TEXT NOT NULL DEFAULT '#3B82F6',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  location_sharing_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  current_lat DOUBLE PRECISION,
  current_lng DOUBLE PRECISION,
  location_updated_at TIMESTAMPTZ,
  assigned_shelter_id UUID,
  completed_deliveries_count INTEGER NOT NULL DEFAULT 0,
  is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. COLLECTION_POINTS
CREATE TABLE IF NOT EXISTS public.collection_points (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  code TEXT UNIQUE NOT NULL,
  address TEXT NOT NULL,
  city TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  contact_person TEXT,
  contact_phone TEXT,
  operating_hours TEXT NOT NULL DEFAULT '08:00 - 20:00',
  capacity_items INTEGER NOT NULL DEFAULT 300 CHECK (capacity_items > 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'full', 'inactive')),
  is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. DONATIONS (Individual donated bundles arriving at collection points)
CREATE TABLE IF NOT EXISTS public.donations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bundle_code TEXT UNIQUE NOT NULL,
  collection_point_id UUID NOT NULL REFERENCES public.collection_points(id) ON DELETE RESTRICT,
  donor_name TEXT NOT NULL DEFAULT 'Anonymous Donor',
  donor_phone TEXT,
  blankets_qty INTEGER NOT NULL DEFAULT 0 CHECK (blankets_qty >= 0),
  jackets_qty INTEGER NOT NULL DEFAULT 0 CHECK (jackets_qty >= 0),
  condition TEXT NOT NULL DEFAULT 'good' CHECK (condition IN ('new', 'good', 'fair')),
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'reserved', 'picked_up', 'delivered', 'cancelled')),
  notes TEXT,
  recorded_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_donation_nonzero CHECK (blankets_qty + jackets_qty > 0)
);

-- 4. INVENTORY (Live stock ledger per collection point)
CREATE TABLE IF NOT EXISTS public.inventory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  collection_point_id UUID UNIQUE NOT NULL REFERENCES public.collection_points(id) ON DELETE CASCADE,
  available_blankets INTEGER NOT NULL DEFAULT 0 CHECK (available_blankets >= 0),
  available_jackets INTEGER NOT NULL DEFAULT 0 CHECK (available_jackets >= 0),
  reserved_blankets INTEGER NOT NULL DEFAULT 0 CHECK (reserved_blankets >= 0),
  reserved_jackets INTEGER NOT NULL DEFAULT 0 CHECK (reserved_jackets >= 0),
  total_collected_blankets INTEGER NOT NULL DEFAULT 0 CHECK (total_collected_blankets >= 0),
  total_collected_jackets INTEGER NOT NULL DEFAULT 0 CHECK (total_collected_jackets >= 0),
  low_stock_threshold INTEGER NOT NULL DEFAULT 15,
  last_updated TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. SHELTERS
CREATE TABLE IF NOT EXISTS public.shelters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  code TEXT UNIQUE NOT NULL,
  address TEXT NOT NULL,
  city TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  contact_person TEXT,
  contact_phone TEXT,
  capacity_residents INTEGER NOT NULL DEFAULT 100 CHECK (capacity_residents > 0),
  current_residents INTEGER NOT NULL DEFAULT 0 CHECK (current_residents >= 0),
  manager_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.users
  DROP CONSTRAINT IF EXISTS fk_users_assigned_shelter;
ALTER TABLE public.users
  ADD CONSTRAINT fk_users_assigned_shelter
  FOREIGN KEY (assigned_shelter_id) REFERENCES public.shelters(id) ON DELETE SET NULL;

-- 6. SHELTER_REQUIREMENTS (Live shelter needs & shortage tracking)
CREATE TABLE IF NOT EXISTS public.shelter_requirements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shelter_id UUID UNIQUE NOT NULL REFERENCES public.shelters(id) ON DELETE CASCADE,
  required_blankets INTEGER NOT NULL DEFAULT 0 CHECK (required_blankets >= 0),
  required_jackets INTEGER NOT NULL DEFAULT 0 CHECK (required_jackets >= 0),
  available_blankets INTEGER NOT NULL DEFAULT 0 CHECK (available_blankets >= 0),
  available_jackets INTEGER NOT NULL DEFAULT 0 CHECK (available_jackets >= 0),
  priority_level TEXT NOT NULL DEFAULT 'normal' CHECK (priority_level IN ('critical', 'medium', 'normal')),
  notes TEXT,
  updated_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  version INTEGER NOT NULL DEFAULT 1,
  last_updated TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. PICKUP_TASKS (One task per donation bundle, atomically claimed)
CREATE TABLE IF NOT EXISTS public.pickup_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_code TEXT UNIQUE NOT NULL,
  donation_id UUID UNIQUE NOT NULL REFERENCES public.donations(id) ON DELETE CASCADE,
  collection_point_id UUID NOT NULL REFERENCES public.collection_points(id) ON DELETE RESTRICT,
  target_shelter_id UUID REFERENCES public.shelters(id) ON DELETE SET NULL,
  blankets_qty INTEGER NOT NULL DEFAULT 0 CHECK (blankets_qty >= 0),
  jackets_qty INTEGER NOT NULL DEFAULT 0 CHECK (jackets_qty >= 0),
  priority_level TEXT NOT NULL DEFAULT 'medium' CHECK (priority_level IN ('critical', 'medium', 'normal')),
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'claimed', 'picked_up', 'in_transit', 'delivered', 'cancelled')),
  claimed_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  claimed_at TIMESTAMPTZ,
  picked_up_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  lock_version INTEGER NOT NULL DEFAULT 0,
  instructions TEXT,
  is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. DELIVERIES (Execution & confirmation record for claimed pickup tasks)
CREATE TABLE IF NOT EXISTS public.deliveries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pickup_task_id UUID UNIQUE NOT NULL REFERENCES public.pickup_tasks(id) ON DELETE CASCADE,
  volunteer_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  collection_point_id UUID NOT NULL REFERENCES public.collection_points(id) ON DELETE RESTRICT,
  shelter_id UUID NOT NULL REFERENCES public.shelters(id) ON DELETE RESTRICT,
  original_shelter_id UUID REFERENCES public.shelters(id) ON DELETE SET NULL,
  blankets_planned INTEGER NOT NULL DEFAULT 0,
  jackets_planned INTEGER NOT NULL DEFAULT 0,
  blankets_delivered INTEGER NOT NULL DEFAULT 0,
  jackets_delivered INTEGER NOT NULL DEFAULT 0,
  distance_km DOUBLE PRECISION NOT NULL DEFAULT 0,
  estimated_minutes INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'claimed' CHECK (status IN ('claimed', 'picked_up', 'in_transit', 'delivered', 'cancelled')),
  rerouted_reason TEXT,
  confirmed_by_shelter BOOLEAN NOT NULL DEFAULT FALSE,
  confirmed_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  confirmed_at TIMESTAMPTZ,
  proof_notes TEXT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  delivered_at TIMESTAMPTZ,
  is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. NOTIFICATIONS
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
  role_target TEXT CHECK (role_target IN ('admin', 'volunteer', 'shelter_manager', 'all')),
  type TEXT NOT NULL CHECK (type IN ('info', 'success', 'warning', 'conflict', 'urgent', 'shelter_change')),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  entity_type TEXT,
  entity_id TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. TRANSACTION_HISTORY (Immutable audit log)
CREATE TABLE IF NOT EXISTS public.transaction_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  actor_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  actor_name TEXT,
  actor_role TEXT,
  summary TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- INDEXES for fast querying & concurrency
CREATE INDEX IF NOT EXISTS idx_donations_collection_point ON public.donations(collection_point_id);
CREATE INDEX IF NOT EXISTS idx_donations_status ON public.donations(status);
CREATE INDEX IF NOT EXISTS idx_pickup_tasks_status ON public.pickup_tasks(status);
CREATE INDEX IF NOT EXISTS idx_pickup_tasks_claimed_by ON public.pickup_tasks(claimed_by);
CREATE INDEX IF NOT EXISTS idx_pickup_tasks_target_shelter ON public.pickup_tasks(target_shelter_id);
CREATE INDEX IF NOT EXISTS idx_deliveries_volunteer ON public.deliveries(volunteer_id);
CREATE INDEX IF NOT EXISTS idx_deliveries_shelter ON public.deliveries(shelter_id);
CREATE INDEX IF NOT EXISTS idx_deliveries_status ON public.deliveries(status);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON public.notifications(user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_transaction_history_created ON public.transaction_history(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_transaction_history_entity ON public.transaction_history(entity_type, entity_id);

-- =============================================================================
-- ATOMIC PICKUP CLAIM RPC (Guarantees zero double-booking under concurrency)
-- =============================================================================
CREATE OR REPLACE FUNCTION public.claim_pickup_task(
  p_task_id UUID,
  p_volunteer_id UUID,
  p_target_shelter_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_task public.pickup_tasks%ROWTYPE;
  v_volunteer public.users%ROWTYPE;
  v_shelter_id UUID;
  v_delivery_id UUID;
  v_inv_updated INTEGER;
BEGIN
  -- Lock the specific task row exclusively (prevents race conditions!)
  SELECT * INTO v_task
  FROM public.pickup_tasks
  WHERE id = p_task_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'NOT_FOUND', 'message', 'Pickup task not found.');
  END IF;

  IF v_task.status <> 'available' THEN
    SELECT full_name INTO v_volunteer.full_name FROM public.users WHERE id = v_task.claimed_by;
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'ALREADY_CLAIMED',
      'claimed_by_name', COALESCE(v_volunteer.full_name, 'another volunteer'),
      'message', format('This bundle was already claimed by %s.', COALESCE(v_volunteer.full_name, 'another volunteer'))
    );
  END IF;

  SELECT * INTO v_volunteer FROM public.users WHERE id = p_volunteer_id;
  IF NOT FOUND OR v_volunteer.role NOT IN ('volunteer', 'admin') THEN
    RETURN jsonb_build_object('ok', false, 'code', 'FORBIDDEN', 'message', 'Only volunteers can claim pickup tasks.');
  END IF;

  v_shelter_id := COALESCE(p_target_shelter_id, v_task.target_shelter_id);

  -- Reserve stock atomically inside inventory
  UPDATE public.inventory
  SET
    available_blankets = available_blankets - v_task.blankets_qty,
    available_jackets = available_jackets - v_task.jackets_qty,
    reserved_blankets = reserved_blankets + v_task.blankets_qty,
    reserved_jackets = reserved_jackets + v_task.jackets_qty,
    last_updated = NOW()
  WHERE collection_point_id = v_task.collection_point_id
    AND available_blankets >= v_task.blankets_qty
    AND available_jackets >= v_task.jackets_qty;

  GET DIAGNOSTICS v_inv_updated = ROW_COUNT;
  IF v_inv_updated = 0 THEN
    RETURN jsonb_build_object('ok', false, 'code', 'INSUFFICIENT_STOCK', 'message', 'Insufficient stock at collection point.');
  END IF;

  -- Claim task
  UPDATE public.pickup_tasks
  SET
    status = 'claimed',
    claimed_by = p_volunteer_id,
    claimed_at = NOW(),
    target_shelter_id = v_shelter_id,
    lock_version = lock_version + 1,
    updated_at = NOW()
  WHERE id = p_task_id;

  -- Reserve donation bundle
  UPDATE public.donations SET status = 'reserved', updated_at = NOW() WHERE id = v_task.donation_id;

  -- Create delivery record
  INSERT INTO public.deliveries (
    pickup_task_id, volunteer_id, collection_point_id, shelter_id, original_shelter_id,
    blankets_planned, jackets_planned, status
  ) VALUES (
    p_task_id, p_volunteer_id, v_task.collection_point_id, v_shelter_id, v_shelter_id,
    v_task.blankets_qty, v_task.jackets_qty, 'claimed'
  ) RETURNING id INTO v_delivery_id;

  -- Log transaction
  INSERT INTO public.transaction_history (action, entity_type, entity_id, actor_id, actor_name, actor_role, summary, details)
  VALUES (
    'PICKUP_CLAIMED', 'pickup_task', p_task_id::TEXT, p_volunteer_id, v_volunteer.full_name, v_volunteer.role,
    format('%s claimed bundle %s (%s blankets, %s jackets)', v_volunteer.full_name, v_task.task_code, v_task.blankets_qty, v_task.jackets_qty),
    jsonb_build_object('delivery_id', v_delivery_id, 'shelter_id', v_shelter_id)
  );

  RETURN jsonb_build_object('ok', true, 'task_id', p_task_id, 'delivery_id', v_delivery_id);
END;
$$;

-- Enable Supabase Realtime on live tables
ALTER PUBLICATION supabase_realtime ADD TABLE
  public.inventory,
  public.shelter_requirements,
  public.pickup_tasks,
  public.deliveries,
  public.notifications;

-- Row Level Security (baseline production policies)
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collection_points ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.donations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shelters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shelter_requirements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pickup_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transaction_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated read collection points" ON public.collection_points FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated read inventory" ON public.inventory FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated read shelters" ON public.shelters FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated read shelter requirements" ON public.shelter_requirements FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated read pickup tasks" ON public.pickup_tasks FOR SELECT TO authenticated USING (true);
CREATE POLICY "Volunteers read own deliveries or admin" ON public.deliveries FOR SELECT TO authenticated
  USING (volunteer_id = auth.uid() OR EXISTS (SELECT 1 FROM public.users u WHERE u.id = auth.uid() AND u.role IN ('admin', 'shelter_manager')));
CREATE POLICY "Users read own notifications" ON public.notifications FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR role_target = 'all');
