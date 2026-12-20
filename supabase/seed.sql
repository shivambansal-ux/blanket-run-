-- =============================================================================
-- BLANKET RUN – Supabase / PostgreSQL Quick Demo Seed
-- Run after supabase/schema.sql inside Supabase SQL Editor.
-- All sample records are flagged with is_sample_data = true.
-- =============================================================================

INSERT INTO public.collection_points (id, name, code, address, city, latitude, longitude, contact_person, contact_phone, operating_hours, capacity_items, status, is_sample_data)
VALUES
  (gen_random_uuid(), 'Central Civic Hub', 'CP-IND', '14 MG Road, Indiranagar', 'Bengaluru', 12.9784, 77.6408, 'Meera Krishnan', '+91 80 4120 1101', '08:00 - 21:00', 350, 'active', true),
  (gen_random_uuid(), 'Koramangala Care Depot', 'CP-KOR', '80 Feet Road, Block 4', 'Bengaluru', 12.9352, 77.6245, 'Raghav Shetty', '+91 80 4120 1102', '07:30 - 20:00', 300, 'active', true),
  (gen_random_uuid(), 'Malleshwaram North Center', 'CP-MAL', '8th Cross, Sampige Road', 'Bengaluru', 13.0031, 77.5643, 'Lakshmi Narayanan', '+91 80 4120 1103', '09:00 - 19:30', 250, 'active', true),
  (gen_random_uuid(), 'Jayanagar Relief Point', 'CP-JAY', '11th Main, 4th Block', 'Bengaluru', 12.9299, 77.5824, 'Harish Bhat', '+91 80 4120 1104', '08:00 - 20:00', 280, 'active', true),
  (gen_random_uuid(), 'Whitefield Community Drive', 'CP-WHF', 'ITPL Main Road, Brookefield', 'Bengaluru', 12.9698, 77.7100, 'Nandini Rao', '+91 80 4120 1105', '09:00 - 21:00', 220, 'active', true)
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.inventory (collection_point_id, available_blankets, available_jackets, reserved_blankets, reserved_jackets, total_collected_blankets, total_collected_jackets)
SELECT id, 45, 30, 15, 10, 80, 55 FROM public.collection_points
ON CONFLICT (collection_point_id) DO NOTHING;

INSERT INTO public.shelters (name, code, address, city, latitude, longitude, contact_person, contact_phone, capacity_residents, current_residents, is_sample_data)
VALUES
  ('Hope Harbor Night Shelter', 'SH-01', '22 Tannery Road, Frazer Town', 'Bengaluru', 12.9998, 77.6147, 'Rev. Thomas Joseph', '+91 80 2551 0101', 140, 128, true),
  ('Majestic Transit Refuge', 'SH-02', 'Subedar Chatram Road', 'Bengaluru', 12.9767, 77.5713, 'Sunita Kamath', '+91 80 2551 0102', 180, 162, true),
  ('Shanti Nilaya Women & Kids', 'SH-03', '5th Main, Ejipura', 'Bengaluru', 12.9422, 77.6288, 'Fatima Begum', '+91 80 2551 0103', 100, 88, true),
  ('Kaveri Elders Sanctuary', 'SH-04', '18th Cross, Vijayanagar', 'Bengaluru', 12.9716, 77.5305, 'Dr. Ramesh Pai', '+91 80 2551 0104', 90, 76, true),
  ('Warmth Bridge Center', 'SH-05', 'Bannerghatta Main Road, BTM', 'Bengaluru', 12.9166, 77.6101, 'Kiran Gowda', '+91 80 2551 0105', 120, 98, true),
  ('Sunrise Family Shelter', 'SH-06', 'Old Airport Road, HAL', 'Bengaluru', 12.9591, 77.6690, 'Kavitha Sundaram', '+91 80 2551 0106', 85, 64, true),
  ('Lotus Street Care Home', 'SH-07', 'JP Nagar 2nd Phase', 'Bengaluru', 12.9063, 77.5857, 'Prakash Hegde', '+91 80 2551 0107', 75, 58, true),
  ('Dawn Haven Hostel', 'SH-08', 'Marathahalli Bridge Road', 'Bengaluru', 12.9569, 77.7011, 'Josephine Mary', '+91 80 2551 0108', 80, 54, true)
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.shelter_requirements (shelter_id, required_blankets, required_jackets, available_blankets, available_jackets, priority_level, notes)
SELECT
  id,
  CASE code WHEN 'SH-01' THEN 120 WHEN 'SH-02' THEN 150 WHEN 'SH-05' THEN 95 ELSE 65 END,
  CASE code WHEN 'SH-01' THEN 75 WHEN 'SH-02' THEN 95 WHEN 'SH-05' THEN 65 ELSE 40 END,
  40, 25,
  CASE WHEN code IN ('SH-01', 'SH-02', 'SH-05') THEN 'critical' WHEN code IN ('SH-03', 'SH-04', 'SH-07') THEN 'medium' ELSE 'normal' END,
  'Initial sample shelter requirement record.'
FROM public.shelters
ON CONFLICT (shelter_id) DO NOTHING;
